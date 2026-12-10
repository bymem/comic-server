using System;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Threading.Tasks;
using ComicServer.Data;
using ComicServer.Models;
using ComicServer.Models.ModelsDal;
using ComicServer.Models.ModelsDto;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace ComicServer.Services;

/// <summary>Settings → Server: information about the server, and the server-wide settings (public address).</summary>
public class ServerService : ContextService
{
    private const string PublicUrlKey = "PublicUrl";

    private readonly AppDbContext _db;
    private readonly string _configPath;

    public ServerService(AppDbContext db, IOptions<StorageSettings> storage)
    {
        _db = db;
        _configPath = storage.Value.ConfigPath;
    }

    public async Task<ServerInfoDto> InfoAsync()
    {
        var info = new ServerInfoDto
        {
            Version = typeof(ServerService).Assembly.GetName().Version?.ToString(3),
            StartedAt = Process.GetCurrentProcess().StartTime.ToUniversalTime(),
            DotnetVersion = RuntimeInformation.FrameworkDescription,
            TimeZone = TimeZoneInfo.Local.Id,
            Libraries = await _db.Libraries.CountAsync(),
            Series = await _db.Series.CountAsync(x => x.Kind == SeriesKind.Series && x.Books.Any()),
            Books = await _db.Books.CountAsync(),
            Users = await _db.Users.CountAsync(),
            BookBytes = await _db.Books.SumAsync(x => x.SizeBytes),
            PostgresVersion = await _db.Database.SqlQuery<string>($"SELECT current_setting('server_version') AS \"Value\"").SingleAsync(),
            DatabaseBytes = await _db.Database.SqlQuery<long>($"SELECT pg_database_size(current_database()) AS \"Value\"").SingleAsync()
        };

        // Walking the folders reads every file's size: off the request thread, and only when the page is opened
        await Task.Run(() =>
        {
            info.ThumbnailBytes = FolderBytes(Path.Combine(_configPath, "thumbnails"));
            info.PageCacheBytes = FolderBytes(Path.Combine(_configPath, "pages"));
            info.AvatarBytes = FolderBytes(Path.Combine(_configPath, "avatars"));
            info.ConfigBytes = FolderBytes(_configPath);
        });
        return info;
    }

    private static long FolderBytes(string path)
    {
        if (!Directory.Exists(path))
        {
            return 0;
        }

        var options = new EnumerationOptions { RecurseSubdirectories = true, IgnoreInaccessible = true };
        return new DirectoryInfo(path).EnumerateFiles("*", options).Sum(x => x.Length);
    }

    public async Task<ServerSettingsDto> SettingsAsync()
    {
        return new ServerSettingsDto
        {
            PublicUrl = await _db.ServerSettings.Where(x => x.Key == PublicUrlKey).Select(x => x.Value).FirstOrDefaultAsync()
        };
    }

    public async Task<ServerSettingsDto> UpdateSettingsAsync(UpdateServerSettingsRequest request)
    {
        string publicUrl = request.PublicUrl?.Trim();
        if (!string.IsNullOrEmpty(publicUrl))
        {
            if (!Uri.TryCreate(publicUrl, UriKind.Absolute, out var uri)
                || (uri.Scheme != Uri.UriSchemeHttp && uri.Scheme != Uri.UriSchemeHttps)
                || !string.IsNullOrEmpty(uri.Query) || !string.IsNullOrEmpty(uri.Fragment))
            {
                throw ApiException.BadRequest("The address must start with http:// or https://, e.g. https://comics.example.com.");
            }

            publicUrl = uri.GetLeftPart(UriPartial.Path).TrimEnd('/');
        }

        var setting = await _db.ServerSettings.FirstOrDefaultAsync(x => x.Key == PublicUrlKey);
        if (string.IsNullOrEmpty(publicUrl))
        {
            if (setting != null)
            {
                _db.ServerSettings.Remove(setting);
            }
        }
        else if (setting == null)
        {
            _db.ServerSettings.Add(new ServerSetting { Key = PublicUrlKey, Value = publicUrl });
        }
        else
        {
            setting.Value = publicUrl;
        }

        await _db.SaveChangesAsync();
        return await SettingsAsync();
    }
}
