using ComicServer.Cli;
using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.Hosting;

namespace ComicServer
{
    public static class Program
    {
        public static int Main(string[] args)
        {
            var host = CreateHostBuilder(args).Build();

            // Command-line tools: run and exit without starting the web server
            if (args.Length > 0 && args[0] == ResetPasswordCommand.Name)
            {
                return ResetPasswordCommand.RunAsync(host, args).GetAwaiter().GetResult();
            }

            host.Run();
            return 0;
        }

        // Public and named CreateHostBuilder so the EF Core tooling (dotnet ef) can find it
        public static IHostBuilder CreateHostBuilder(string[] args)
        {
            return Host.CreateDefaultBuilder(args)
                // No signing key set: use (or make) the one kept in the config folder
                .ConfigureAppConfiguration((_, builder) => SigningSecret.AddTo(builder))
                .ConfigureWebHostDefaults(webBuilder =>
                {
                    webBuilder
                        .UseStartup<Startup>()
                        .UseKestrel(options => { options.Limits.MaxRequestBodySize = 524288000; });
                });
        }
    }
}
