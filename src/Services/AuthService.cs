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

    // ---------------------------------------------------------------- PIN login (spec 5.3)

    /// <summary>"Who's reading?": everyone with a PIN on this install whose session is still valid.</summary>
    public async Task<List<PinUserDto>> PinUsersAsync(string installId)
    {
        if (string.IsNullOrEmpty(installId))
        {
            return new List<PinUserDto>();
        }

        return await _db.Devices.AsNoTracking()
            .Where(x => x.InstallId == installId && x.PinHash != null && x.RefreshTokenExpiresAt > DateTime.UtcNow)
            .OrderBy(x => x.User.NormalizedUsername)
            .Select(x => new PinUserDto { Id = x.UserId, Username = x.User.Username, AvatarUpdatedAt = x.User.AvatarUpdatedAt })
            .ToListAsync();
    }

    /// <summary>Logs in with a PIN. It only works on the device (install) it was set on; the 5th wrong PIN removes it.</summary>
    public async Task<AuthResponse> PinLoginAsync(PinLoginRequest request)
    {
        var device = await _db.Devices.Include(x => x.User)
            .FirstOrDefaultAsync(x => x.InstallId == request.InstallId && x.UserId == request.UserId && x.PinHash != null);

        if (device == null || device.RefreshTokenExpiresAt < DateTime.UtcNow)
        {
            throw ApiException.Unauthorized("No PIN is set for this user on this device. Log in with the password.");
        }

        var result = PasswordHasher.VerifyHashedPassword(device.User, device.PinHash, request.Pin);
        if (result == PasswordVerificationResult.Failed)
        {
            device.FailedPinAttempts++;
            bool locked = device.FailedPinAttempts >= PinRules.MaxAttempts;
            if (locked)
            {
                device.PinHash = null;
                device.FailedPinAttempts = 0;
            }

            await _db.SaveChangesAsync();
            throw ApiException.Unauthorized(locked
                ? "Too many wrong PINs. The PIN is turned off; log in with the password."
                : $"Wrong PIN. {PinRules.MaxAttempts - device.FailedPinAttempts} tries left.");
        }

        device.FailedPinAttempts = 0;
        device.Platform = request.Platform;
        return await IssueTokensAsync(device.User, device);
    }

    public async Task SetPinAsync(Guid userId, Guid deviceId, string pin)
    {
        var device = await _db.Devices.Include(x => x.User).FirstOrDefaultAsync(x => x.Id == deviceId && x.UserId == userId)
                     ?? throw ApiException.NotFound("Device not found.");
        if (device.InstallId == null)
        {
            throw ApiException.BadRequest("Log out and in again on this device to set a PIN.");
        }

        device.PinHash = PasswordHasher.HashPassword(device.User, pin);
        device.FailedPinAttempts = 0;
        await _db.SaveChangesAsync();
    }

    public async Task RemovePinAsync(Guid userId, Guid deviceId)
    {
        await _db.Devices.Where(x => x.Id == deviceId && x.UserId == userId)
            .ExecuteUpdateAsync(s => s.SetProperty(x => x.PinHash, (string)null).SetProperty(x => x.FailedPinAttempts, 0));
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
    /// Ends a session by deleting its device row, found by refresh token (works even when the access
    /// token has expired) or else by the device id in the access token. An access token that was already
    /// issued keeps working until it expires (max 15 min).
    /// </summary>
    public async Task LogoutAsync(string refreshToken, Guid? deviceId)
    {
        if (!string.IsNullOrEmpty(refreshToken))
        {
            string hash = TokenService.HashRefreshToken(refreshToken);
            await _db.Devices.Where(x => x.RefreshTokenHash == hash).ExecuteDeleteAsync();
        }
        else if (deviceId != null)
        {
            await _db.Devices.Where(x => x.Id == deviceId).ExecuteDeleteAsync();
        }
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
        // Logging in again on the same install continues that device (and keeps its PIN) instead of adding another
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
        device.FailedPinAttempts = 0;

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
