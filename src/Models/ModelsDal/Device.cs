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

    /// <summary>
    /// Random id the browser/app install keeps across logins (spec 5.3). Every user logged in on the same
    /// install shares it, which is how "Who's reading?" finds the PINs of this device. Null for old logins.
    /// </summary>
    public string InstallId { get; set; }

    /// <summary>Hash of this user's PIN on this device; null = no PIN.</summary>
    public string PinHash { get; set; }

    /// <summary>Wrong PINs in a row; the 5th removes the PIN.</summary>
    public int FailedPinAttempts { get; set; }
}
