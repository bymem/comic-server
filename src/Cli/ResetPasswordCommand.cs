using System;
using System.Linq;
using System.Security.Cryptography;
using System.Threading.Tasks;
using ComicServer.Data;
using ComicServer.Services;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;

namespace ComicServer.Cli;

/// <summary>
/// "reset-password [username]", run inside the container when a password is forgotten (there's no email reset).
/// Without a username it lists the users; with one it sets a new random password, prints it once and logs the user
/// out everywhere. Only someone who can run commands on the server can use it.
/// </summary>
public static class ResetPasswordCommand
{
    public const string Name = "reset-password";

    /// <summary>Runs the command against the configured database (the web server isn't started). Returns the exit code.</summary>
    public static async Task<int> RunAsync(IHost host, string[] args)
    {
        using var scope = host.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();

        if (args.Length < 2)
        {
            var users = await db.Users.AsNoTracking().OrderByDescending(x => x.IsAdmin).ThenBy(x => x.Username)
                .Select(x => new { x.Username, x.IsAdmin })
                .ToListAsync();
            Console.WriteLine($"Usage: dotnet ComicServer.dll {Name} <username>");
            Console.WriteLine();
            Console.WriteLine(users.Count == 0 ? "There are no users yet: open the server to set up the first admin." : "Users:");
            foreach (var user in users)
            {
                Console.WriteLine($"  {user.Username}{(user.IsAdmin ? "  (admin)" : "")}");
            }

            return 1;
        }

        string normalized = AuthService.NormalizeUsername(args[1]);
        var id = await db.Users.Where(x => x.NormalizedUsername == normalized).Select(x => (Guid?)x.Id).FirstOrDefaultAsync();
        if (id == null)
        {
            Console.Error.WriteLine($"No user named \"{args[1]}\". Run \"{Name}\" without a name to list the users.");
            return 1;
        }

        string password = NewPassword();
        await scope.ServiceProvider.GetRequiredService<UserService>().ResetPasswordAsync(id.Value, password);

        Console.WriteLine($"New password for {args[1]}: {password}");
        Console.WriteLine("They are logged out on all devices. Change it in Settings → Account after logging in.");
        return 0;
    }

    /// <summary>16 letters and digits, without look-alikes (0/O, 1/l/I), so it's easy to type.</summary>
    private static string NewPassword()
    {
        const string chars = "abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
        return RandomNumberGenerator.GetString(chars, 16);
    }
}
