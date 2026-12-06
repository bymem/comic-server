using System;
using System.ComponentModel.DataAnnotations;

namespace ComicServer.Models.ModelsDto;

/// <summary>Settings → Server (admin): counts, storage and what the server runs on.</summary>
public class ServerInfoDto
{
    public string Version { get; set; }
    public DateTime StartedAt { get; set; }
    public string DotnetVersion { get; set; }
    public string PostgresVersion { get; set; }

    /// <summary>The server's time zone (TZ), used by scheduled scans.</summary>
    public string TimeZone { get; set; }

    public int Libraries { get; set; }
    public int Series { get; set; }
    public int Books { get; set; }
    public int Users { get; set; }

    /// <summary>Total size of the book files (readable books, as last scanned).</summary>
    public long BookBytes { get; set; }

    public long DatabaseBytes { get; set; }

    /// <summary>Covers in the config folder.</summary>
    public long ThumbnailBytes { get; set; }

    /// <summary>Rendered PDF pages kept in the config folder.</summary>
    public long PageCacheBytes { get; set; }

    public long AvatarBytes { get; set; }

    /// <summary>The whole config folder (the above, plus keys and the rest).</summary>
    public long ConfigBytes { get; set; }
}

/// <summary>Server-wide settings every logged-in user may read (the app needs the public address).</summary>
public class ServerSettingsDto
{
    /// <summary>The address readers use from outside, e.g. https://comics.example.com; null = whatever address the browser uses.</summary>
    public string PublicUrl { get; set; }
}

public class UpdateServerSettingsRequest
{
    /// <summary>http(s) address; empty or null clears it.</summary>
    [StringLength(512)]
    public string PublicUrl { get; set; }
}
