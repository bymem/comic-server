using System;

namespace ComicServer.Models.ModelsDal;

/// <summary>
/// One logged-in device (browser or app install). Holds that device's refresh token;
/// deleting the row logs the device out.
/// </summary>
public class Device
{
    public Guid Id { get; set; }
    public Guid UserId { get; set; }
    public User User { get; set; }

    public string Name { get; set; }
    public DevicePlatform Platform { get; set; }
    public DateTime CreatedAt { get; set; }

    /// <summary>Updated on every token refresh (about every 15 minutes while in use).</summary>
    public DateTime LastSeenAt { get; set; }

    /// <summary>SHA-256 of the current refresh token. A new token replaces it on every refresh.</summary>
    public string RefreshTokenHash { get; set; }

    public DateTime RefreshTokenExpiresAt { get; set; }
}
