using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using ComicServer.Data;
using ComicServer.Models;
using ComicServer.Models.ModelsDal;
using ComicServer.Models.ModelsDto;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace ComicServer.Services;

/// <summary>First-run setup, login, token refresh and logout.</summary>
public class AuthService : ContextService
{
    // Serialises first-run setup so two simultaneous requests can't both create an admin
    private static readonly SemaphoreSlim SetupLock = new(1, 1);

    private static readonly PasswordHasher<User> PasswordHasher = new();

    // Verified against when the username doesn't exist, so a wrong username takes as long as a wrong password
    private static readonly string DummyPasswordHash = PasswordHasher.HashPassword(null, "dummy-password");

    private readonly AppDbContext _db;
    private readonly TokenService _tokenService;

    public AuthService(AppDbContext db, TokenService tokenService)
    {
        _db = db;
        _tokenService = tokenService;
    }

    public async Task<bool> NeedsSetupAsync()
    {
        return !await _db.Users.AnyAsync();
    }

    /// <summary>Creates the first (admin) user and logs them in on this device. Only works while there are no users.</summary>
    public async Task<AuthResponse> SetupAsync(LoginRequest request)
    {
        await SetupLock.WaitAsync();
        try
        {
            if (!await NeedsSetupAsync())
            {
                throw ApiException.Conflict("The server is already set up.");
            }

            var user = new User
            {
                Id = Guid.CreateVersion7(),
                Username = request.Username.Trim(),
                NormalizedUsername = NormalizeUsername(request.Username),
                IsAdmin = true,
                CanDownload = true,
                CanEditMetadata = true,
                CreatedAt = DateTime.UtcNow
            };
            user.PasswordHash = HashPassword(user, request.Password);

            _db.Users.Add(user);
            return await StartSessionAsync(user, request);
        }
        finally
        {
            SetupLock.Release();
        }
    }

    public async Task<AuthResponse> LoginAsync(LoginRequest request)
    {
        string normalized = NormalizeUsername(request.Username);
        var user = await _db.Users.FirstOrDefaultAsync(x => x.NormalizedUsername == normalized);

        if (user == null)
        {
            PasswordHasher.VerifyHashedPassword(null, DummyPasswordHash, request.Password);
            throw ApiException.Unauthorized("Wrong username or password.");
        }

        var result = PasswordHasher.VerifyHashedPassword(user, user.PasswordHash, request.Password);
        if (result == PasswordVerificationResult.Failed)
        {
            throw ApiException.Unauthorized("Wrong username or password.");
        }

        // The hash format/iteration count was upgraded since this password was set
        if (result == PasswordVerificationResult.SuccessRehashNeeded)
        {
            user.PasswordHash = HashPassword(user, request.Password);
        }

        return await StartSessionAsync(user, request);
    }

    // ---------------------------------------------------------------- "Who's reading?" and PINs (spec 5.3)

    /// <summary>"Who's reading?": everyone who logged in on this install with their password and used it within 90 days.</summary>
    public async Task<List<DeviceUserDto>> DeviceUsersAsync(string installId)
    {
        if (string.IsNullOrEmpty(installId))
        {
            return new List<DeviceUserDto>();
        }

        var rememberedSince = DateTime.UtcNow - Device.RememberFor;
        return await _db.Devices.AsNoTracking()
            .Where(x => x.InstallId == installId && x.LastSeenAt > rememberedSince)
            .OrderBy(x => x.User.NormalizedUsername)
            .Select(x => new DeviceUserDto
            {
                Id = x.UserId,
                Username = x.User.Username,
                AvatarUpdatedAt = x.User.AvatarUpdatedAt,
                HasPin = x.User.PinHash != null && !x.PinBlocked
            })
            .ToListAsync();
    }

    /// <summary>
    /// Logs in with the user's PIN. Only on a device that remembers the user (they logged in there with the
    /// password before); the 5th wrong PIN in a row blocks the PIN on that device until the next password login.
    /// </summary>
    public async Task<AuthResponse> PinLoginAsync(PinLoginRequest request)
    {
        var rememberedSince = DateTime.UtcNow - Device.RememberFor;
        var device = await _db.Devices.Include(x => x.User)
            .FirstOrDefaultAsync(x => x.InstallId == request.InstallId && x.UserId == request.UserId && x.LastSeenAt > rememberedSince);

        if (device == null || device.User.PinHash == null || device.PinBlocked)
        {
            throw ApiException.Unauthorized("The PIN can't be used here. Log in with the password.");
        }

        var result = PasswordHasher.VerifyHashedPassword(device.User, device.User.PinHash, request.Pin);
        if (result == PasswordVerificationResult.Failed)
        {
            device.FailedPinAttempts++;
            device.PinBlocked = device.FailedPinAttempts >= PinRules.MaxAttempts;
            await _db.SaveChangesAsync();
            throw ApiException.Unauthorized(device.PinBlocked
                ? "Too many wrong PINs. Log in with the password on this device."
                : $"Wrong PIN. {PinRules.MaxAttempts - device.FailedPinAttempts} tries left.");
        }

        device.FailedPinAttempts = 0;
        device.Platform = request.Platform;
        return await IssueTokensAsync(device.User, device);
    }

    /// <summary>"Remove from this device": the device forgets the user (and logs them out there).</summary>
    public async Task ForgetDeviceUserAsync(ForgetDeviceUserRequest request)
    {
        await _db.Devices.Where(x => x.InstallId == request.InstallId && x.UserId == request.UserId).ExecuteDeleteAsync();
    }

    /// <summary>Sets or changes the user's PIN; it works on every device that remembers them (blocked ones open again).</summary>
    public async Task SetPinAsync(Guid userId, string pin)
    {
        var user = await _db.Users.FirstOrDefaultAsync(x => x.Id == userId) ?? throw ApiException.NotFound("User not found.");
        user.PinHash = PasswordHasher.HashPassword(user, pin);
        await _db.SaveChangesAsync();
        await UnblockPinAsync(userId);
    }

    public async Task RemovePinAsync(Guid userId)
    {
        await _db.Users.Where(x => x.Id == userId).ExecuteUpdateAsync(s => s.SetProperty(x => x.PinHash, (string)null));
        await UnblockPinAsync(userId);
    }

    private async Task UnblockPinAsync(Guid userId)
    {
        await _db.Devices.Where(x => x.UserId == userId)
            .ExecuteUpdateAsync(s => s.SetProperty(x => x.PinBlocked, false).SetProperty(x => x.FailedPinAttempts, 0));
    }

    /// <summary>Exchanges a valid refresh token for a new access + refresh token pair (the old refresh token stops working).</summary>
    public async Task<AuthResponse> RefreshAsync(string refreshToken)
    {
        if (string.IsNullOrEmpty(refreshToken))
        {
            throw ApiException.Unauthorized("Not logged in.");
        }

        string hash = TokenService.HashRefreshToken(refreshToken);
        var device = await _db.Devices.Include(x => x.User).FirstOrDefaultAsync(x => x.RefreshTokenHash == hash);

        if (device == null || device.RefreshTokenExpiresAt < DateTime.UtcNow)
        {
            throw ApiException.Unauthorized("The session has expired or was logged out.");
        }

        return await IssueTokensAsync(device.User, device);
    }

    /// <summary>
    /// Ends a session, found by refresh token (works even when the access token has expired) or else by the
    /// device id in the access token. The device keeps the user on "Who's reading?" (only the token is
    /// cleared); a login without an install id can't be listed there, so its row is deleted. An access token
    /// that was already issued keeps working until it expires (max 15 min).
    /// </summary>
    public async Task LogoutAsync(string refreshToken, Guid? deviceId)
    {
        IQueryable<Device> devices;
        if (!string.IsNullOrEmpty(refreshToken))
        {
            string hash = TokenService.HashRefreshToken(refreshToken);
            devices = _db.Devices.Where(x => x.RefreshTokenHash == hash);
        }
        else if (deviceId != null)
        {
            devices = _db.Devices.Where(x => x.Id == deviceId);
        }
        else
        {
            return;
        }

        await devices.Where(x => x.InstallId == null).ExecuteDeleteAsync();
        await devices.ExecuteUpdateAsync(s => s.SetProperty(x => x.RefreshTokenHash, (string)null));
    }

    public static string NormalizeUsername(string username)
    {
        return username.Trim().ToLowerInvariant();
    }

    public static string HashPassword(User user, string password)
    {
        return PasswordHasher.HashPassword(user, password);
    }

    public static bool VerifyPassword(User user, string password)
    {
        return PasswordHasher.VerifyHashedPassword(user, user.PasswordHash, password) != PasswordVerificationResult.Failed;
    }

    private async Task<AuthResponse> StartSessionAsync(User user, LoginRequest request)
    {
        // Logging in again on the same install continues that device instead of adding another
        var device = string.IsNullOrEmpty(request.InstallId)
            ? null
            : await _db.Devices.FirstOrDefaultAsync(x => x.UserId == user.Id && x.InstallId == request.InstallId);

        if (device == null)
        {
            device = new Device
            {
                Id = Guid.CreateVersion7(),
                UserId = user.Id,
                CreatedAt = DateTime.UtcNow,
                InstallId = string.IsNullOrEmpty(request.InstallId) ? null : request.InstallId
            };
            _db.Devices.Add(device);
        }

        device.Name = request.DeviceName.Trim();
        device.Platform = request.Platform;
        // The password opens a PIN that wrong tries blocked here
        device.FailedPinAttempts = 0;
        device.PinBlocked = false;

        return await IssueTokensAsync(user, device);
    }

    /// <summary>New token pair for the device; saves the new refresh token hash (and any pending changes).</summary>
    private async Task<AuthResponse> IssueTokensAsync(User user, Device device)
    {
        var now = DateTime.UtcNow;
        string refreshToken = TokenService.CreateRefreshToken();
        var accessExpiresAt = now + TokenService.AccessTokenLifetime;

        device.RefreshTokenHash = TokenService.HashRefreshToken(refreshToken);
        device.RefreshTokenExpiresAt = now + TokenService.RefreshTokenLifetime;
        device.LastSeenAt = now;

        await _db.SaveChangesAsync();

        return new AuthResponse
        {
            User = UserService.ToDto(user),
            AccessToken = _tokenService.CreateAccessToken(user, device.Id, accessExpiresAt),
            AccessTokenExpiresAt = accessExpiresAt,
            RefreshToken = refreshToken,
            RefreshTokenExpiresAt = device.RefreshTokenExpiresAt
        };
    }
}
