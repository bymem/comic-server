using System;
using System.IO;
using System.IO.Compression;
using System.Text;
using System.Text.Json.Serialization;
using System.Threading.RateLimiting;
using System.Threading.Tasks;
using ComicServer.Authentication;
using ComicServer.Data;
using ComicServer.Jobs;
using ComicServer.Logging;
using ComicServer.Services;
using Hangfire;
using Hangfire.PostgreSql;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.AspNetCore.ResponseCompression;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Microsoft.IdentityModel.Tokens;

namespace ComicServer
{
    public class Startup
    {
        /// <summary>Rate limit policy for login and setup (per client IP).</summary>
        public const string AuthRateLimit = "auth";

        /// <summary>Picks the login per request: app passwords for /opds, tokens for everything else.</summary>
        private const string LoginScheme = "Login";

        public Startup(IConfiguration configuration)
        {
            Configuration = configuration;
        }

        public IConfiguration Configuration { get; }

        // This method gets called by the runtime. Use this method to add services to the container.
        public void ConfigureServices(IServiceCollection services)
        {
            string connectionString = Configuration.GetConnectionString("DatabaseConnection");

            var storageSection = Configuration.GetSection("StorageSettings");
            services.Configure<StorageSettings>(storageSection);
            var storage = storageSection.Get<StorageSettings>() ?? new StorageSettings();

            // Scoped Services
            services.AddScoped<UserAccess>();
            services.AddScoped<AccessService>();
            services.AddScoped<AvatarService>();
            services.AddScoped<AppPasswordService>();
            services.AddScoped<AuthService>();
            services.AddScoped<UserService>();
            services.AddScoped<LibraryService>();
            services.AddScoped<JobService>();
            services.AddScoped<ScanScheduleService>();
            services.AddScoped<LibraryScanner>();
            services.AddScoped<LibraryIssuesService>();
            services.AddScoped<ThumbnailService>();
            services.AddScoped<SeriesService>();
            services.AddScoped<BookService>();
            services.AddScoped<SearchService>();
            services.AddScoped<OpdsService>();
            services.AddScoped<DeletionService>();
            services.AddScoped<StatsService>();
            services.AddScoped<ServerService>();
            services.AddScoped<ReaderService>();
            services.AddScoped<EpubService>();
            services.AddScoped<ProgressService>();
            services.AddScoped<ReaderPreferenceService>();
            services.AddScoped<BookmarkService>();
            services.AddScoped<CollectionService>();
            services.AddScoped<ReadingListService>();
            services.AddScoped<TagService>();
            services.AddScoped<SmartListService>();
            services.AddScoped<ThumbnailJob>();
            services.AddScoped<ScanJob>();
            services.AddSingleton<TokenService>();
            services.AddSingleton<PanelModelService>();

            // Compress text responses (the web app's code and styles, API JSON): the app's first load drops from
            // ~4.6 MB to ~1 MB. Images are already compressed and aren't in the default list. Fastest levels:
            // nearly the same size for a fraction of the CPU, since API responses are compressed on every request.
            services.AddResponseCompression(options =>
            {
                options.Providers.Add<BrotliCompressionProvider>();
                options.Providers.Add<GzipCompressionProvider>();
            });
            services.Configure<BrotliCompressionProviderOptions>(options => options.Level = CompressionLevel.Fastest);
            services.Configure<GzipCompressionProviderOptions>(options => options.Level = CompressionLevel.Fastest);

            // Small in-process cache (page lists of books being read); size-limited so it can't grow unbounded
            services.AddMemoryCache(options => options.SizeLimit = 500);

            // Postgres via EF Core; the schema is managed by migrations (applied on startup, see Configure)
            services.AddDbContext<AppDbContext>(options => options.UseNpgsql(connectionString));

            // Background jobs (scans, thumbnails) with their state stored in the same Postgres database,
            // so queued and recurring jobs survive restarts. Hangfire creates its own "hangfire" schema.
            services.AddHangfire(config => config
                .UseSimpleAssemblyNameTypeSerializer()
                .UseRecommendedSerializerSettings()
                .UsePostgreSqlStorage(options => options.UseNpgsqlConnection(connectionString)));
            // Queues in priority order: scans first, then thumbnails
            services.AddHangfireServer(options => options.Queues = ["default", JobService.LowPriorityQueue]);

            // Keys for ASP.NET's own encryption, kept in the config volume so they survive container rebuilds
            services.AddDataProtection()
                .PersistKeysToFileSystem(new DirectoryInfo(Path.Combine(storage.ConfigPath, "keys")));

            // Newest log lines in memory for Settings → Logs, next to the console output
            services.AddSingleton<LogBuffer>();
            services.AddSingleton<ILoggerProvider, MemoryLoggerProvider>();

            //Access header
            services.AddSingleton<IHttpContextAccessor, HttpContextAccessor>();

            // System.Text.Json (the default) so the built-in OpenAPI document matches what the API returns.
            // Enums go over the wire as strings, which gives readable string unions in the generated app client.
            services.AddControllers(options => options.Filters.Add<ApiExceptionFilter>())
                .AddJsonOptions(options =>
                {
                    options.JsonSerializerOptions.Converters.Add(new JsonStringEnumConverter());
                    options.JsonSerializerOptions.DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull;
                    options.JsonSerializerOptions.NumberHandling = JsonNumberHandling.Strict;
                });

            // Errors are returned as standard ProblemDetails responses
            services.AddProblemDetails();

            // OpenAPI document at /openapi/v1.json — the app's API client is generated from it.
            // The generator reads these (minimal API) JSON options, not the MVC ones above,
            // so enums must be strings here too or the document would describe them as integers.
            services.ConfigureHttpJsonOptions(options =>
            {
                options.SerializerOptions.Converters.Add(new JsonStringEnumConverter());
                // Numbers are only numbers (the web default also accepts "5"), so the document says integer, not integer|string
                options.SerializerOptions.NumberHandling = JsonNumberHandling.Strict;
            });
            services.AddOpenApi(options =>
            {
                // Operation ids name the app's generated hooks: SeriesController.List -> useSeriesList
                options.AddOperationTransformer((operation, context, _) =>
                {
                    var route = context.Description.ActionDescriptor.RouteValues;
                    operation.OperationId = $"{route["controller"]}{route["action"]}";
                    return Task.CompletedTask;
                });
            });

            services.AddCors(o => o.AddPolicy("default", builder =>
            {
                builder.AllowAnyOrigin()
                    .AllowAnyMethod()
                    .AllowAnyHeader();
            }));

            // The server runs behind nginx: take the client IP and http/https from the X-Forwarded-* headers.
            // The proxy's address isn't fixed on a Docker network, so any sender is trusted.
            services.Configure<ForwardedHeadersOptions>(options =>
            {
                options.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
                options.KnownIPNetworks.Clear();
                options.KnownProxies.Clear();
            });

            // Slows down password guessing: 10 attempts per minute per IP on login/setup.
            // Not on refresh: refresh tokens are random 256-bit values that can't be guessed.
            services.AddRateLimiter(options =>
            {
                options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
                options.AddPolicy(AuthRateLimit, context => RateLimitPartition.GetFixedWindowLimiter(
                    context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
                    _ => new FixedWindowRateLimiterOptions { PermitLimit = 10, Window = TimeSpan.FromMinutes(1) }));
            });

            // HS256 needs a key of at least 256 bits; fail on startup instead of on the first login
            string jwtSecret = Configuration["ApplicationSettings:JWTSecret"];
            if (string.IsNullOrEmpty(jwtSecret) || jwtSecret.Length < 32)
            {
                throw new InvalidOperationException("ApplicationSettings:JWTSecret (JWT_SECRET) must be at least 32 characters long, or left out to use a generated one.");
            }

            var jwtKey = Encoding.UTF8.GetBytes(jwtSecret);

            // Jwt Authentication — the web app sends the token as an httpOnly "token" cookie,
            // the native app as a normal Authorization: Bearer header (used when there is no cookie).
            // OPDS reader apps (everything under /opds) log in with HTTP Basic and an app password instead.
            services.AddAuthentication(x =>
                {
                    x.DefaultAuthenticateScheme = LoginScheme;
                    x.DefaultChallengeScheme = LoginScheme;
                    x.DefaultScheme = LoginScheme;
                })
                .AddPolicyScheme(LoginScheme, null, x =>
                {
                    x.ForwardDefaultSelector = context => context.Request.Path.StartsWithSegments("/opds")
                        ? OpdsAuthenticationHandler.SchemeName
                        : JwtBearerDefaults.AuthenticationScheme;
                })
                .AddScheme<AuthenticationSchemeOptions, OpdsAuthenticationHandler>(OpdsAuthenticationHandler.SchemeName, null)
                .AddJwtBearer(x =>
                {
                    // Keep claim names exactly as TokenService writes them ("sub", "role", …)
                    x.MapInboundClaims = false;
                    x.TokenValidationParameters = new TokenValidationParameters
                    {
                        ValidateIssuerSigningKey = true,
                        IssuerSigningKey = new SymmetricSecurityKey(jwtKey),
                        ValidateIssuer = false,
                        ValidateAudience = false,
                        ClockSkew = TimeSpan.Zero,
                        NameClaimType = Extensions.ClaimUsername,
                        RoleClaimType = Extensions.ClaimRole
                    };
                    x.Events = new JwtBearerEvents
                    {
                        OnMessageReceived = context =>
                        {
                            string cookieToken = context.Request.Cookies[AuthCookies.AccessTokenCookie];
                            if (!string.IsNullOrEmpty(cookieToken))
                            {
                                context.Token = cookieToken;
                            }

                            return Task.CompletedTask;
                        }
                    };
                });

            // Every endpoint requires a logged-in user unless it is marked [AllowAnonymous]
            services.AddAuthorization(options =>
            {
                options.FallbackPolicy = new AuthorizationPolicyBuilder().RequireAuthenticatedUser().Build();
            });
        }

        // This method gets called by the runtime. Use this method to configure the HTTP request pipeline.
        public void Configure(IApplicationBuilder app, IWebHostEnvironment env)
        {
            // Bring the database schema up to date before anything handles requests,
            // then make sure every library's scan schedule is registered with Hangfire
            using (var scope = app.ApplicationServices.CreateScope())
            {
                var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
                db.Database.Migrate();
                scope.ServiceProvider.GetRequiredService<ScanScheduleService>().SyncAll(db);

                // Jobs cut off by the last shutdown would otherwise look busy forever
                int interrupted = scope.ServiceProvider.GetRequiredService<JobService>().FailInterruptedAsync().GetAwaiter().GetResult();
                if (interrupted > 0)
                {
                    scope.ServiceProvider.GetRequiredService<ILogger<Startup>>()
                        .LogWarning("{Count} job(s) were stopped by the restart and marked as failed", interrupted);
                }
            }

            app.UseForwardedHeaders();

            if (env.IsDevelopment())
            {
                app.UseDeveloperExceptionPage();
            }
            else
            {
                app.UseExceptionHandler();
            }

            // Bare error status codes (404, 401, …) get a ProblemDetails body too
            app.UseStatusCodePages();

            // The exported web app (Expo web build) is served from wwwroot
            // The web app (built into wwwroot). Its bundles have a content hash in the name, so they can be
            // cached for good; index.html must not be cached or the browser would keep loading old bundles.
            var webAppFiles = new StaticFileOptions
            {
                OnPrepareResponse = context =>
                {
                    context.Context.Response.Headers.CacheControl = context.Context.Request.Path.StartsWithSegments("/_expo/static")
                        ? "public, max-age=31536000, immutable"
                        : "no-cache";
                }
            };
            app.UseResponseCompression();
            app.UseDefaultFiles();
            app.UseStaticFiles(webAppFiles);

            app.UseMiddleware<RequestMiddleware>();
            app.UseCors("default");
            app.UseRouting();
            app.UseRateLimiter();
            app.UseAuthentication();

            // The logged-in user's hidden libraries and age limit, for the database's global filters
            app.Use(async (context, next) =>
            {
                if (context.User.Identity?.IsAuthenticated == true)
                {
                    await context.RequestServices.GetRequiredService<AccessService>().LoadAsync(context.User.GetUserId());
                }

                await next();
            });
            app.UseAuthorization();

            app.UseEndpoints(endpoints =>
            {
                endpoints.MapControllers();
                endpoints.MapOpenApi().AllowAnonymous();

                // Unknown API and OPDS routes are a 404, never the web app's index.html
                foreach (string pattern in new[] { "/api/{**path}", "/opds/{**path}" })
                {
                    endpoints.MapFallback(pattern, context =>
                    {
                        context.Response.StatusCode = StatusCodes.Status404NotFound;
                        return Task.CompletedTask;
                    }).AllowAnonymous();
                }

                // Any other path is a web app route (e.g. /library): serve the app and let it route
                endpoints.MapFallbackToFile("index.html", webAppFiles).AllowAnonymous();
            });
        }
    }
}
