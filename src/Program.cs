using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.Hosting;

namespace ComicServer
{
    public static class Program
    {
        public static void Main(string[] args)
        {
            CreateHostBuilder(args).Build().Run();
        }

        // Public and named CreateHostBuilder so the EF Core tooling (dotnet ef) can find it
        public static IHostBuilder CreateHostBuilder(string[] args)
        {
            return Host.CreateDefaultBuilder(args)
                .ConfigureWebHostDefaults(webBuilder =>
                {
                    webBuilder
                        .UseStartup<Startup>()
                        .UseKestrel(options => { options.Limits.MaxRequestBodySize = 524288000; });
                });
        }
    }
}
