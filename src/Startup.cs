using System;
using System.Text;
using System.Text.Json.Serialization;
using System.Threading.Tasks;
using ComicServer.Data;
using Hangfire;
using Hangfire.PostgreSql;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.IdentityModel.Tokens;

namespace ComicServer
{
    public class Startup
    {
        public Startup(IConfiguration configuration)
        {
            Configuration = configuration;
        }

        public IConfiguration Configuration { get; }

        // This method gets called by the runtime. Use this method to add services to the container.
        public void ConfigureServices(IServiceCollection services)
        {
            string connectionString = Configuration.GetConnectionString("DatabaseConnection");

            // Postgres via EF Core; the schema is managed by migrations (applied on startup, see Configure)
            services.AddDbContext<AppDbContext>(options => options.UseNpgsql(connectionString));

            // Background jobs (scans, thumbnails) with their state stored in the same Postgres database,
            // so queued and recurring jobs survive restarts. Hangfire creates its own "hangfire" schema.
            services.AddHangfire(config => config
                .UseSimpleAssemblyNameTypeSerializer()
                .UseRecommendedSerializerSettings()
                .UsePostgreSqlStorage(options => options.UseNpgsqlConnection(connectionString)));
            services.AddHangfireServer();

            //Access header
            services.AddSingleton<IHttpContextAccessor, HttpContextAccessor>();

            // System.Text.Json (the default) so the built-in OpenAPI document matches what the API returns.
            // Enums go over the wire as strings, which gives readable string unions in the generated app client.
            services.AddControllers()
                .AddJsonOptions(options =>
                {
                    options.JsonSerializerOptions.Converters.Add(new JsonStringEnumConverter());
                    options.JsonSerializerOptions.DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull;
                });

            // Errors are returned as standard ProblemDetails responses
            services.AddProblemDetails();

            // OpenAPI document at /openapi/v1.json — the app's API client is generated from it
            services.AddOpenApi();

            services.AddCors(o => o.AddPolicy("default", builder =>
            {
                builder.AllowAnyOrigin()
                    .AllowAnyMethod()
                    .AllowAnyHeader();
            }));

            // HS256 needs a key of at least 256 bits; fail on startup instead of on the first login
            string jwtSecret = Configuration["ApplicationSettings:JWTSecret"];
            if (string.IsNullOrEmpty(jwtSecret) || jwtSecret.Length < 32)
            {
                throw new InvalidOperationException("ApplicationSettings:JWTSecret must be set and at least 32 characters long.");
            }

            var jwtKey = Encoding.UTF8.GetBytes(jwtSecret);

            // Jwt Authentication — the web app sends the token as an httpOnly "token" cookie,
            // the native app as a normal Authorization: Bearer header (used when there is no cookie)
            services.AddAuthentication(x =>
                {
                    x.DefaultAuthenticateScheme = JwtBearerDefaults.AuthenticationScheme;
                    x.DefaultChallengeScheme = JwtBearerDefaults.AuthenticationScheme;
                    x.DefaultScheme = JwtBearerDefaults.AuthenticationScheme;
                })
                .AddJwtBearer(x =>
                {
                    x.SaveToken = true;
                    x.TokenValidationParameters = new TokenValidationParameters
                    {
                        ValidateIssuerSigningKey = true,
                        IssuerSigningKey = new SymmetricSecurityKey(jwtKey),
                        ValidateIssuer = false,
                        ValidateAudience = false,
                        ClockSkew = TimeSpan.Zero
                    };
                    x.Events = new JwtBearerEvents
                    {
                        OnMessageReceived = context =>
                        {
                            string cookieToken = context.Request.Cookies["token"];
                            if (!string.IsNullOrEmpty(cookieToken))
                            {
                                context.Token = cookieToken;
                            }

                            return Task.CompletedTask;
                        }
                    };
                });
        }

        // This method gets called by the runtime. Use this method to configure the HTTP request pipeline.
        public void Configure(IApplicationBuilder app, IWebHostEnvironment env)
        {
            // Bring the database schema up to date before anything handles requests
            using (var scope = app.ApplicationServices.CreateScope())
            {
                scope.ServiceProvider.GetRequiredService<AppDbContext>().Database.Migrate();
            }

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
            app.UseDefaultFiles();
            app.UseStaticFiles();

            app.UseMiddleware<RequestMiddleware>();
            app.UseCors("default");
            app.UseRouting();
            app.UseAuthentication();
            app.UseAuthorization();

            app.UseEndpoints(endpoints =>
            {
                endpoints.MapControllers();
                endpoints.MapOpenApi();

                // Unknown API routes are a 404, never the web app's index.html
                endpoints.MapFallback("/api/{**path}", context =>
                {
                    context.Response.StatusCode = StatusCodes.Status404NotFound;
                    return Task.CompletedTask;
                });

                // Everything else is a client-side route of the web app
                endpoints.MapFallbackToFile("index.html");
            });
        }
    }
}
