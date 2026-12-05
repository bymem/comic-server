using System;
using ComicServer.Models.ModelsDto;
using Microsoft.AspNetCore.Http;

namespace ComicServer.Authentication;

/// <summary>
/// The web app's tokens live in httpOnly cookies (scripts can't read them, and image URLs are
/// authenticated automatically). The JWT bearer handler reads the access token from <see cref="AccessTokenCookie"/>.
/// </summary>
public static class AuthCookies
{
    public const string AccessTokenCookie = "token";
    public const string RefreshTokenCookie = "refresh_token";

    // The refresh token is only ever sent to the auth endpoints
    private const string RefreshTokenPath = "/api/v1/auth";

    /// <summary>Moves the tokens from the response body into cookies (the body keeps only the user).</summary>
    public static void Write(HttpContext context, AuthResponse response)
    {
        context.Response.Cookies.Append(AccessTokenCookie, response.AccessToken,
            Options(context, "/", response.AccessTokenExpiresAt));
        context.Response.Cookies.Append(RefreshTokenCookie, response.RefreshToken,
            Options(context, RefreshTokenPath, response.RefreshTokenExpiresAt));

        response.AccessToken = null;
        response.AccessTokenExpiresAt = null;
        response.RefreshToken = null;
        response.RefreshTokenExpiresAt = null;
    }

    public static void Clear(HttpContext context)
    {
        context.Response.Cookies.Delete(AccessTokenCookie, Options(context, "/", null));
        context.Response.Cookies.Delete(RefreshTokenCookie, Options(context, RefreshTokenPath, null));
    }

    public static string ReadRefreshToken(HttpContext context)
    {
        return context.Request.Cookies[RefreshTokenCookie];
    }

    private static CookieOptions Options(HttpContext context, string path, DateTime? expires)
    {
        return new CookieOptions
        {
            HttpOnly = true,
            // HTTPS behind nginx is detected through the forwarded headers (see Startup)
            Secure = context.Request.IsHttps,
            // Lax: sent on normal navigation, not on cross-site POSTs (basic CSRF protection)
            SameSite = SameSiteMode.Lax,
            Path = path,
            Expires = expires
        };
    }
}
