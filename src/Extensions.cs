using System;
using System.Security.Claims;

namespace ComicServer;

public static class Extensions
{
    // Claim names used in our access tokens (see TokenService). Inbound claim mapping is off,
    // so these arrive exactly as written.
    public const string ClaimUserId = "sub";
    public const string ClaimUsername = "name";
    public const string ClaimRole = "role";
    public const string ClaimDeviceId = "did";
    public const string RoleAdmin = "Admin";

    /// <summary>The logged-in user's id. Only call on authenticated requests.</summary>
    public static Guid GetUserId(this ClaimsPrincipal user)
    {
        return Guid.Parse(user.FindFirstValue(ClaimUserId));
    }

    /// <summary>The device (login session) the request's token belongs to.</summary>
    public static Guid GetDeviceId(this ClaimsPrincipal user)
    {
        return Guid.Parse(user.FindFirstValue(ClaimDeviceId));
    }
}
