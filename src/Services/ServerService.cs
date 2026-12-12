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
using Hangfire;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace ComicServer.Services;

/// <summary>Settings → Server: information about the server, and the server-wide settings (public address, panel detection).</summary>
public class ServerService : ContextService
{
    private const string PublicUrlKey = "PublicUrl";
    private const string PanelModeKey = "PanelDetection";
    private const string PanelCpuKey = "PanelCpuUse";

    private readonly AppDbContext _db;
    private readonly string _configPath;
    private readonly PanelModelService _panelModel;
    private readonly IBackgroundJobClient _backgroundJobs;

    public ServerService(AppDbContext db, IOptions<StorageSettings> storage, PanelModelService panelModel, IBackgroundJobClient backgroundJobs)
    {
        _db = db;
        _configPath = storage.Value.ConfigPath;
        _panelModel = panelModel;
        _backgroundJobs = backgroundJobs;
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

    /// <summary>How panels are found, as saved (Basic and Medium when nothing is).</summary>
    public static async Task<(PanelDetectionMode Mode, PanelCpuUse CpuUse)> PanelSettingsAsync(AppDbContext db)
    {
        var saved = await db.ServerSettings.AsNoTracking()
            .Where(x => x.Key == PanelModeKey || x.Key == PanelCpuKey)
            .ToDictionaryAsync(x => x.Key, x => x.Value);

        var mode = saved.TryGetValue(PanelModeKey, out string modeValue) && Enum.TryParse(modeValue, out PanelDetectionMode parsedMode)
            ? parsedMode
            : PanelDetectionMode.Basic;
        var cpuUse = saved.TryGetValue(PanelCpuKey, out string cpuValue) && Enum.TryParse(cpuValue, out PanelCpuUse parsedCpu)
            ? parsedCpu
            : PanelCpuUse.Medium;
        return (mode, cpuUse);
    }

    public async Task<PanelDetectionDto> PanelDetectionAsync()
    {
        var (mode, cpuUse) = await PanelSettingsAsync(_db);
        return new PanelDetectionDto
        {
            Mode = mode,
            CpuUse = cpuUse,
            ModelState = _panelModel.State,
            ModelError = _panelModel.DownloadError,
            ModelCredits = PanelModelService.Credits
        };
    }

    /// <summary>Saves how panels are found; turning the AI model on downloads it (meanwhile the gutters are used).</summary>
    public async Task<PanelDetectionDto> UpdatePanelDetectionAsync(UpdatePanelDetectionRequest request)
    {
        await SaveSettingAsync(PanelModeKey, request.Mode.ToString());
        await SaveSettingAsync(PanelCpuKey, request.CpuUse.ToString());
        await _db.SaveChangesAsync();

        if (request.Mode != PanelDetectionMode.Basic && _panelModel.State is PanelModelState.NotDownloaded or PanelModelState.Failed)
        {
            _backgroundJobs.Enqueue<PanelModelService>(x => x.DownloadAsync());
        }

        return await PanelDetectionAsync();
    }

    private async Task SaveSettingAsync(string key, string value)
    {
        var setting = await _db.ServerSettings.FirstOrDefaultAsync(x => x.Key == key);
        if (setting == null)
        {
            _db.ServerSettings.Add(new ServerSetting { Key = key, Value = value });
        }
        else
        {
            setting.Value = value;
        }
    }
}
