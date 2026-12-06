using System;
using System.Collections.Generic;
using System.ComponentModel.DataAnnotations;

namespace ComicServer.Models.ModelsDto;

public class UserDto
{
    public Guid Id { get; set; }
    public string Username { get; set; }
    public bool IsAdmin { get; set; }
    public bool CanDownload { get; set; }
    public bool CanEditMetadata { get; set; }
    public DateTime CreatedAt { get; set; }

    /// <summary>Highest age rating shown (minimum age); null = no limit. Not applied to admins.</summary>
    public int? AgeLimit { get; set; }

    /// <summary>With an age limit: also hide books without a rating.</summary>
    public bool HideUnrated { get; set; }

    /// <summary>Libraries hidden from this user. Only filled for the admin's user screens.</summary>
    public List<Guid> HiddenLibraryIds { get; set; }

    /// <summary>The avatar's version (null = no picture, show initials); the image is at /api/v1/users/{id}/avatar?v=.</summary>
    public DateTime? AvatarUpdatedAt { get; set; }

    /// <summary>The user has a PIN (one for all devices).</summary>
    public bool HasPin { get; set; }

    /// <summary>Pages fetched by OPDS reader apps count as reading progress.</summary>
    public bool OpdsPageProgress { get; set; }
}

public class OpdsSettingsRequest
{
    public bool PageProgress { get; set; }
}

/// <summary>The settings an admin sets for a user, shared by create and update.</summary>
public class UserSettings
{
    public bool IsAdmin { get; set; }
    public bool CanDownload { get; set; }
    public bool CanEditMetadata { get; set; }

    [Range(0, 18)]
    public int? AgeLimit { get; set; }

    public bool HideUnrated { get; set; }

    public List<Guid> HiddenLibraryIds { get; set; } = new();
}

public class CreateUserRequest : UserSettings
{
    [Required, StringLength(64, MinimumLength = 1)]
    [RegularExpression(UsernameRules.Pattern, ErrorMessage = UsernameRules.Message)]
    public string Username { get; set; }

    [Required, StringLength(256, MinimumLength = PasswordRules.MinLength)]
    public string Password { get; set; }
}

public class UpdateUserRequest : UserSettings
{
    [Required, StringLength(64, MinimumLength = 1)]
    [RegularExpression(UsernameRules.Pattern, ErrorMessage = UsernameRules.Message)]
    public string Username { get; set; }
}

/// <summary>Admin sets a new password for a user.</summary>
public class ResetPasswordRequest
{
    [Required, StringLength(256, MinimumLength = PasswordRules.MinLength)]
    public string NewPassword { get; set; }
}

/// <summary>A user changes their own password.</summary>
public class ChangePasswordRequest
{
    [Required]
    public string CurrentPassword { get; set; }

    [Required, StringLength(256, MinimumLength = PasswordRules.MinLength)]
    public string NewPassword { get; set; }
}

public class DeviceDto
{
    public Guid Id { get; set; }
    public string Name { get; set; }
    public DevicePlatform Platform { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime LastSeenAt { get; set; }

    /// <summary>The device making this request.</summary>
    public bool IsCurrent { get; set; }

    /// <summary>Logged in; false = logged out, but the device still lists the user on "Who's reading?".</summary>
    public bool LoggedIn { get; set; }
}

public static class UsernameRules
{
    public const string Pattern = @"^[A-Za-z0-9._-]+$";
    public const string Message = "Usernames may only contain letters, digits, '.', '_' and '-'.";
}

public static class PasswordRules
{
    public const int MinLength = 6;
}

public class AppPasswordDto
{
    public Guid Id { get; set; }
    public string Name { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime? LastUsedAt { get; set; }
}

public class CreateAppPasswordRequest
{
    /// <summary>What it's for, e.g. "Panels on iPhone".</summary>
    [Required, StringLength(64, MinimumLength = 1)]
    public string Name { get; set; }
}

/// <summary>A new app password. The password itself is only shown this once.</summary>
public class CreatedAppPasswordDto
{
    public AppPasswordDto AppPassword { get; set; }
    public string Password { get; set; }
}
