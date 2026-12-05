using System;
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
            return await StartSessionAsync(user, request.DeviceName, request.Platform);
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

        return await StartSessionAsync(user, request.DeviceName, request.Platform);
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

    private async Task<AuthResponse> StartSessionAsync(User user, string deviceName, DevicePlatform platform)
    {
        var device = new Device
        {
            Id = Guid.CreateVersion7(),
            UserId = user.Id,
            Name = deviceName.Trim(),
            Platform = platform,
            CreatedAt = DateTime.UtcNow
        };
        _db.Devices.Add(device);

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
