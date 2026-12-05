using System;
using System.ComponentModel.DataAnnotations;

namespace ComicServer.Models.ModelsDto;

public class SetupStatusDto
{
    /// <summary>True on a fresh server with no users: the app shows the first-run setup.</summary>
    public bool NeedsSetup { get; set; }
}

/// <summary>Login. Also used by first-run setup, which creates the admin with these details and logs in.</summary>
public class LoginRequest
{
    [Required, StringLength(64, MinimumLength = 1)]
    public string Username { get; set; }

    [Required, StringLength(256, MinimumLength = 1)]
    public string Password { get; set; }

    /// <summary>Shown in Settings → Devices, e.g. "iPhone" or "Safari on Mac".</summary>
    [Required, StringLength(128, MinimumLength = 1)]
    public string DeviceName { get; set; }

    /// <summary>Web gets its tokens as httpOnly cookies; every other platform gets them in the response body.</summary>
    public DevicePlatform Platform { get; set; }
}

public class RefreshRequest
{
    /// <summary>The app sends its refresh token here; the web sends it as a cookie and leaves this empty.</summary>
    public string RefreshToken { get; set; }
}

public class AuthResponse
{
    public UserDto User { get; set; }

    // Only filled for the app. The web gets them as httpOnly cookies instead (not readable by scripts).
    public string AccessToken { get; set; }
    public DateTime? AccessTokenExpiresAt { get; set; }
    public string RefreshToken { get; set; }
    public DateTime? RefreshTokenExpiresAt { get; set; }
}
