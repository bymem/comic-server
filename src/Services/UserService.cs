using System;
using System.Collections.Generic;
using System.Linq;
using System.Linq.Expressions;
using System.Threading.Tasks;
using ComicServer.Data;
using ComicServer.Models.ModelsDal;
using ComicServer.Models.ModelsDto;
using Microsoft.EntityFrameworkCore;

namespace ComicServer.Services;

/// <summary>User administration (admin), own account and own devices.</summary>
public class UserService : ContextService
{
    /// <summary>Projection used in queries, so only the needed columns are read.</summary>
    public static readonly Expression<Func<User, UserDto>> ToDtoExpression = x => new UserDto
    {
        Id = x.Id,
        Username = x.Username,
        IsAdmin = x.IsAdmin,
        CanDownload = x.CanDownload,
        CanEditMetadata = x.CanEditMetadata,
        CreatedAt = x.CreatedAt,
        AgeLimit = x.AgeLimit,
        HideUnrated = x.HideUnrated,
        AvatarUpdatedAt = x.AvatarUpdatedAt,
        HasPin = x.PinHash != null,
        OpdsPageProgress = x.OpdsPageProgress
    };

    /// <summary>The admin's view: also which libraries are hidden from the user.</summary>
    private static readonly Expression<Func<User, UserDto>> ToAdminDtoExpression = x => new UserDto
    {
        Id = x.Id,
        Username = x.Username,
        IsAdmin = x.IsAdmin,
        CanDownload = x.CanDownload,
        CanEditMetadata = x.CanEditMetadata,
        CreatedAt = x.CreatedAt,
        AgeLimit = x.AgeLimit,
        HideUnrated = x.HideUnrated,
        AvatarUpdatedAt = x.AvatarUpdatedAt,
        HasPin = x.PinHash != null,
        OpdsPageProgress = x.OpdsPageProgress,
        HiddenLibraryIds = x.HiddenLibraries.Select(h => h.LibraryId).ToList()
    };

    private static readonly Func<User, UserDto> ToDtoCompiled = ToDtoExpression.Compile();

    private readonly AppDbContext _db;
    private readonly AccessService _access;
    private readonly AvatarService _avatars;

    public UserService(AppDbContext db, AccessService access, AvatarService avatars)
    {
        _db = db;
        _access = access;
        _avatars = avatars;
    }

    public static UserDto ToDto(User user)
    {
        return ToDtoCompiled(user);
    }

    // ---------------------------------------------------------------- Admin

    /// <summary>All users. Not paged: user lists on a home server are small.</summary>
    public async Task<List<UserDto>> ListAsync()
    {
        return await _db.Users.AsNoTracking()
            .OrderBy(x => x.NormalizedUsername)
            .Select(ToAdminDtoExpression)
            .ToListAsync();
    }

    /// <summary>One user; <paramref name="forAdmin"/> adds the hidden libraries.</summary>
    public async Task<UserDto> GetAsync(Guid id, bool forAdmin = false)
    {
        return await _db.Users.AsNoTracking()
                   .Where(x => x.Id == id)
                   .Select(forAdmin ? ToAdminDtoExpression : ToDtoExpression)
                   .FirstOrDefaultAsync()
               ?? throw ApiException.NotFound("User not found.");
    }

    public async Task<UserDto> CreateAsync(CreateUserRequest request)
    {
        string normalized = AuthService.NormalizeUsername(request.Username);
        await EnsureUsernameFreeAsync(normalized, null);

        var user = new User
        {
            Id = Guid.CreateVersion7(),
            Username = request.Username.Trim(),
            NormalizedUsername = normalized,
            CreatedAt = DateTime.UtcNow
        };
        user.PasswordHash = AuthService.HashPassword(user, request.Password);
        await ApplySettingsAsync(user, request);

        _db.Users.Add(user);
        await _db.SaveChangesAsync();
        return await GetAsync(user.Id, forAdmin: true);
    }

    public async Task<UserDto> UpdateAsync(Guid id, UpdateUserRequest request)
    {
        var user = await _db.Users.Include(x => x.HiddenLibraries).FirstOrDefaultAsync(x => x.Id == id)
                   ?? throw ApiException.NotFound("User not found.");
        string normalized = AuthService.NormalizeUsername(request.Username);
        await EnsureUsernameFreeAsync(normalized, id);

        if (user.IsAdmin && !request.IsAdmin)
        {
            await EnsureAnotherAdminExistsAsync(id, "The last admin can't be demoted.");
        }

        user.Username = request.Username.Trim();
        user.NormalizedUsername = normalized;
        await ApplySettingsAsync(user, request);

        await _db.SaveChangesAsync();
        _access.Forget(id);
        return await GetAsync(id, forAdmin: true);
    }

    public async Task DeleteAsync(Guid id)
    {
        var user = await FindAsync(id);
        if (user.IsAdmin)
        {
            await EnsureAnotherAdminExistsAsync(id, "The last admin can't be deleted.");
        }

        // Devices are removed by the cascade, which logs the user out everywhere
        _db.Users.Remove(user);
        await _db.SaveChangesAsync();
        _access.Forget(id);
        _avatars.DeleteFile(id);
    }

    /// <summary>Admin sets a new password; the user is logged out on all devices.</summary>
    public async Task ResetPasswordAsync(Guid id, string newPassword)
    {
        var user = await FindAsync(id);
        user.PasswordHash = AuthService.HashPassword(user, newPassword);
        await _db.SaveChangesAsync();

        await _db.Devices.Where(x => x.UserId == id).ExecuteDeleteAsync();
    }

    // ---------------------------------------------------------------- Own account

    /// <summary>Changes the user's own password; all their other devices are logged out.</summary>
    public async Task ChangeOwnPasswordAsync(Guid userId, Guid currentDeviceId, ChangePasswordRequest request)
    {
        var user = await FindAsync(userId);
        if (!AuthService.VerifyPassword(user, request.CurrentPassword))
        {
            throw ApiException.BadRequest("The current password is wrong.");
        }

        user.PasswordHash = AuthService.HashPassword(user, request.NewPassword);
        await _db.SaveChangesAsync();

        await _db.Devices.Where(x => x.UserId == userId && x.Id != currentDeviceId).ExecuteDeleteAsync();
    }

    /// <summary>"Count OPDS page views as progress" (spec 8.5).</summary>
    public async Task<UserDto> SetOpdsSettingsAsync(Guid userId, OpdsSettingsRequest request)
    {
        await _db.Users.Where(x => x.Id == userId).ExecuteUpdateAsync(s => s.SetProperty(x => x.OpdsPageProgress, request.PageProgress));
        return await GetAsync(userId);
    }

    /// <summary>
    /// Devices the user is logged in on or that still remember them, most recently used first.
    /// Not paged: a handful per user.
    /// </summary>
    public async Task<List<DeviceDto>> ListDevicesAsync(Guid userId, Guid currentDeviceId)
    {
        var rememberedSince = DateTime.UtcNow - Device.RememberFor;
        return await _db.Devices.AsNoTracking()
            .Where(x => x.UserId == userId && (x.RefreshTokenHash != null || x.LastSeenAt > rememberedSince))
            .OrderByDescending(x => x.LastSeenAt)
            .Select(x => new DeviceDto
            {
                Id = x.Id,
                Name = x.Name,
                Platform = x.Platform,
                CreatedAt = x.CreatedAt,
                LastSeenAt = x.LastSeenAt,
                IsCurrent = x.Id == currentDeviceId,
                LoggedIn = x.RefreshTokenHash != null && x.RefreshTokenExpiresAt > DateTime.UtcNow
            })
            .ToListAsync();
    }

    /// <summary>Logs one of the user's own devices out and takes the user off its "Who's reading?".</summary>
    public async Task DeleteDeviceAsync(Guid userId, Guid deviceId)
    {
        int deleted = await _db.Devices.Where(x => x.Id == deviceId && x.UserId == userId).ExecuteDeleteAsync();
        if (deleted == 0)
        {
            throw ApiException.NotFound("Device not found.");
        }
    }

    // ---------------------------------------------------------------- Helpers

    /// <summary>Role, toggles and restrictions from the admin's form. Restrictions are kept for admins but not applied.</summary>
    private async Task ApplySettingsAsync(User user, UserSettings settings)
    {
        user.IsAdmin = settings.IsAdmin;
        user.CanDownload = settings.CanDownload;
        user.CanEditMetadata = settings.CanEditMetadata;
        user.AgeLimit = settings.AgeLimit;
        user.HideUnrated = settings.HideUnrated;

        var wanted = (settings.HiddenLibraryIds ?? new List<Guid>()).Distinct().ToList();
        var known = await _db.Libraries.IgnoreQueryFilters().Where(x => wanted.Contains(x.Id)).Select(x => x.Id).ToListAsync();
        if (known.Count != wanted.Count)
        {
            throw ApiException.BadRequest("One of the hidden libraries doesn't exist.");
        }

        user.HiddenLibraries.RemoveAll(x => !known.Contains(x.LibraryId));
        user.HiddenLibraries.AddRange(known.Where(id => user.HiddenLibraries.All(x => x.LibraryId != id))
            .Select(id => new UserHiddenLibrary { UserId = user.Id, LibraryId = id }));
    }

    private async Task<User> FindAsync(Guid id)
    {
        return await _db.Users.FirstOrDefaultAsync(x => x.Id == id)
               ?? throw ApiException.NotFound("User not found.");
    }

    private async Task EnsureUsernameFreeAsync(string normalizedUsername, Guid? exceptUserId)
    {
        bool taken = await _db.Users.AnyAsync(x => x.NormalizedUsername == normalizedUsername && x.Id != exceptUserId);
        if (taken)
        {
            throw ApiException.Conflict("That username is already taken.");
        }
    }

    private async Task EnsureAnotherAdminExistsAsync(Guid userId, string message)
    {
        bool otherAdmin = await _db.Users.AnyAsync(x => x.IsAdmin && x.Id != userId);
        if (!otherAdmin)
        {
            throw ApiException.Conflict(message);
        }
    }
}
