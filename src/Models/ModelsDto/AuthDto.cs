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

    /// <summary>The install's random id (kept across logins), so the device can list who logged in here.</summary>
    [StringLength(64)]
    public string InstallId { get; set; }
}

/// <summary>Someone this device remembers (they logged in here with their password), for "Who's reading?".</summary>
public class DeviceUserDto
{
    public Guid Id { get; set; }
    public string Username { get; set; }
    public DateTime? AvatarUpdatedAt { get; set; }

    /// <summary>The PIN works here; otherwise picking the user asks for the password.</summary>
    public bool HasPin { get; set; }
}

/// <summary>"Remove from this device" on "Who's reading?".</summary>
public class ForgetDeviceUserRequest
{
    [Required, StringLength(64, MinimumLength = 16)]
    public string InstallId { get; set; }

    public Guid UserId { get; set; }
}

public class PinLoginRequest
{
    [Required, StringLength(64, MinimumLength = 16)]
    public string InstallId { get; set; }

    public Guid UserId { get; set; }

    [Required, RegularExpression(PinRules.Pattern, ErrorMessage = PinRules.Message)]
    public string Pin { get; set; }

    public DevicePlatform Platform { get; set; }
}

public class SetPinRequest
{
    [Required, RegularExpression(PinRules.Pattern, ErrorMessage = PinRules.Message)]
    public string Pin { get; set; }
}

public static class PinRules
{
    public const string Pattern = @"^\d{4,6}$";
    public const string Message = "A PIN is 4 to 6 digits.";
    public const int MaxAttempts = 5;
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
