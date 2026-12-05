using System;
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
}

public class CreateUserRequest
{
    [Required, StringLength(64, MinimumLength = 1)]
    [RegularExpression(UsernameRules.Pattern, ErrorMessage = UsernameRules.Message)]
    public string Username { get; set; }

    [Required, StringLength(256, MinimumLength = PasswordRules.MinLength)]
    public string Password { get; set; }

    public bool IsAdmin { get; set; }
    public bool CanDownload { get; set; }
    public bool CanEditMetadata { get; set; }
}

public class UpdateUserRequest
{
    [Required, StringLength(64, MinimumLength = 1)]
    [RegularExpression(UsernameRules.Pattern, ErrorMessage = UsernameRules.Message)]
    public string Username { get; set; }

    public bool IsAdmin { get; set; }
    public bool CanDownload { get; set; }
    public bool CanEditMetadata { get; set; }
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
