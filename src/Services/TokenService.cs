using System;
using System.Buffers.Text;
using System.Collections.Generic;
using System.Security.Cryptography;
using System.Text;
using ComicServer.Models.ModelsDal;
using Microsoft.Extensions.Configuration;
using Microsoft.IdentityModel.JsonWebTokens;
using Microsoft.IdentityModel.Tokens;

namespace ComicServer.Services;

/// <summary>
/// Creates the two tokens of a login session:
/// - a short-lived JWT access token, sent with every request (validated without a database hit);
/// - a long-lived random refresh token, stored hashed on the Device row and exchanged for new tokens.
/// </summary>
public class TokenService
{
    public static readonly TimeSpan AccessTokenLifetime = TimeSpan.FromMinutes(15);

    /// <summary>Sliding: every refresh starts a new period, so a device used at least this often stays logged in.</summary>
    public static readonly TimeSpan RefreshTokenLifetime = TimeSpan.FromDays(90);

    private readonly SigningCredentials _signingCredentials;

    public TokenService(IConfiguration configuration)
    {
        var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(configuration["ApplicationSettings:JWTSecret"]));
        _signingCredentials = new SigningCredentials(key, SecurityAlgorithms.HmacSha256);
    }

    public string CreateAccessToken(User user, Guid deviceId, DateTime expiresAt)
    {
        var claims = new Dictionary<string, object>
        {
            [Extensions.ClaimUserId] = user.Id.ToString(),
            [Extensions.ClaimUsername] = user.Username,
            [Extensions.ClaimDeviceId] = deviceId.ToString(),
        };

        if (user.IsAdmin)
        {
            claims[Extensions.ClaimRole] = Extensions.RoleAdmin;
        }

        var descriptor = new SecurityTokenDescriptor
        {
            Claims = claims,
            Expires = expiresAt,
            SigningCredentials = _signingCredentials
        };

        return new JsonWebTokenHandler().CreateToken(descriptor);
    }

    /// <summary>256 random bits, URL-safe.</summary>
    public static string CreateRefreshToken()
    {
        return Base64Url.EncodeToString(RandomNumberGenerator.GetBytes(32));
    }

    /// <summary>Refresh tokens are only stored as a SHA-256 hash, so a database leak can't be used to log in.</summary>
    public static string HashRefreshToken(string refreshToken)
    {
        return Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(refreshToken)));
    }
}
