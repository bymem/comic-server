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
        CreatedAt = x.CreatedAt
    };

    private static readonly Func<User, UserDto> ToDtoCompiled = ToDtoExpression.Compile();

    private readonly AppDbContext _db;

    public UserService(AppDbContext db)
    {
        _db = db;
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
            .Select(ToDtoExpression)
            .ToListAsync();
    }

    public async Task<UserDto> GetAsync(Guid id)
    {
        return await _db.Users.AsNoTracking()
                   .Where(x => x.Id == id)
                   .Select(ToDtoExpression)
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
            IsAdmin = request.IsAdmin,
            CanDownload = request.CanDownload,
            CanEditMetadata = request.CanEditMetadata,
            CreatedAt = DateTime.UtcNow
        };
        user.PasswordHash = AuthService.HashPassword(user, request.Password);

        _db.Users.Add(user);
        await _db.SaveChangesAsync();
        return ToDto(user);
    }

    public async Task<UserDto> UpdateAsync(Guid id, UpdateUserRequest request)
    {
        var user = await FindAsync(id);
        string normalized = AuthService.NormalizeUsername(request.Username);
        await EnsureUsernameFreeAsync(normalized, id);

        if (user.IsAdmin && !request.IsAdmin)
        {
            await EnsureAnotherAdminExistsAsync(id, "The last admin can't be demoted.");
        }

        user.Username = request.Username.Trim();
        user.NormalizedUsername = normalized;
        user.IsAdmin = request.IsAdmin;
        user.CanDownload = request.CanDownload;
        user.CanEditMetadata = request.CanEditMetadata;

        await _db.SaveChangesAsync();
        return ToDto(user);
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

    /// <summary>The user's logged-in devices, most recently used first. Not paged: a handful per user.</summary>
    public async Task<List<DeviceDto>> ListDevicesAsync(Guid userId, Guid currentDeviceId)
    {
        return await _db.Devices.AsNoTracking()
            .Where(x => x.UserId == userId)
            .OrderByDescending(x => x.LastSeenAt)
            .Select(x => new DeviceDto
            {
                Id = x.Id,
                Name = x.Name,
                Platform = x.Platform,
                CreatedAt = x.CreatedAt,
                LastSeenAt = x.LastSeenAt,
                IsCurrent = x.Id == currentDeviceId
            })
            .ToListAsync();
    }

    /// <summary>Logs one of the user's own devices out.</summary>
    public async Task DeleteDeviceAsync(Guid userId, Guid deviceId)
    {
        int deleted = await _db.Devices.Where(x => x.Id == deviceId && x.UserId == userId).ExecuteDeleteAsync();
        if (deleted == 0)
        {
            throw ApiException.NotFound("Device not found.");
        }
    }

    // ---------------------------------------------------------------- Helpers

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
