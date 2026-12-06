using System;

namespace ComicServer.Models.ModelsDal;

/// <summary>
/// One user on one device (browser or app install). While logged in it holds the refresh token; after
/// logging out the row stays (token cleared) so the device still lists the user on "Who's reading?".
/// Deleting the row logs the device out and forgets the user there.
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

    /// <summary>SHA-256 of the current refresh token (a new token replaces it on every refresh); null = logged out.</summary>
    public string RefreshTokenHash { get; set; }

    public DateTime RefreshTokenExpiresAt { get; set; }

    /// <summary>
    /// Random id the browser/app install keeps across logins (spec 5.3). Every user logged in on the same
    /// install shares it, which is how "Who's reading?" finds the PINs of this device. Null for old logins.
    /// </summary>
    public string InstallId { get; set; }

    /// <summary>Wrong PINs in a row on this device; the 5th blocks the PIN here.</summary>
    public int FailedPinAttempts { get; set; }

    /// <summary>Too many wrong PINs: this device needs the password once before the PIN works here again.</summary>
    public bool PinBlocked { get; set; }

    /// <summary>A device forgets a user who hasn't used it for this long (the same as a session's lifetime).</summary>
    public static readonly TimeSpan RememberFor = TimeSpan.FromDays(90);
}
