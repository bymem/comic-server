using System;
using System.Collections.Generic;
using System.Threading.Tasks;
using ComicServer.Authentication;
using ComicServer.Models;
using ComicServer.Models.ModelsDto;
using ComicServer.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.ModelBinding;
using Microsoft.AspNetCore.RateLimiting;

namespace ComicServer.Controllers;

/// <summary>First-run setup, login, token refresh and logout.</summary>
[ApiController]
[AllowAnonymous]
[Route("api/v1/auth")]
public class AuthController : ControllerBase
{
    private readonly AuthService _authService;

    public AuthController(AuthService authService)
    {
        _authService = authService;
    }

    /// <summary>Whether the server still needs its first-run setup (no users yet).</summary>
    [HttpGet("setup")]
    public async Task<SetupStatusDto> GetSetupStatus()
    {
        return new SetupStatusDto { NeedsSetup = await _authService.NeedsSetupAsync() };
    }

    /// <summary>Creates the admin account on a fresh server and logs in. Fails once any user exists.</summary>
    [HttpPost("setup")]
    [EnableRateLimiting(Startup.AuthRateLimit)]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<AuthResponse> Setup(LoginRequest request)
    {
        return Respond(await _authService.SetupAsync(request), request.Platform == DevicePlatform.Web);
    }

    [HttpPost("login")]
    [EnableRateLimiting(Startup.AuthRateLimit)]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public async Task<AuthResponse> Login(LoginRequest request)
    {
        return Respond(await _authService.LoginAsync(request), request.Platform == DevicePlatform.Web);
    }

    /// <summary>"Who's reading?": the people who logged in on this device (install) with their password.</summary>
    [HttpGet("device-users")]
    public async Task<List<DeviceUserDto>> DeviceUsers([FromQuery] string installId)
    {
        return await _authService.DeviceUsersAsync(installId);
    }

    /// <summary>"Remove from this device": takes someone off this device's "Who's reading?" (and logs them out here).</summary>
    [HttpPost("forget")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> Forget(ForgetDeviceUserRequest request)
    {
        await _authService.ForgetDeviceUserAsync(request);
        return NoContent();
    }

    /// <summary>Logs in with the user's PIN on a device that remembers them. 5 wrong PINs block it on that device.</summary>
    [HttpPost("pin-login")]
    [EnableRateLimiting(Startup.AuthRateLimit)]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public async Task<AuthResponse> PinLogin(PinLoginRequest request)
    {
        return Respond(await _authService.PinLoginAsync(request), request.Platform == DevicePlatform.Web);
    }

    /// <summary>
    /// Web: drops the login cookies without ending the session, used when a new tab opens on
    /// "Who's reading?" for someone with a PIN. (The app does the same by dropping its stored tokens.)
    /// </summary>
    [HttpPost("leave")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public IActionResult Leave()
    {
        AuthCookies.Clear(HttpContext);
        return NoContent();
    }

    /// <summary>
    /// New token pair from a refresh token: the app sends it in the body, the web as a cookie
    /// (and gets the new tokens as cookies again).
    /// </summary>
    [HttpPost("refresh")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public async Task<AuthResponse> Refresh([FromBody(EmptyBodyBehavior = EmptyBodyBehavior.Allow)] RefreshRequest request)
    {
        string cookieToken = AuthCookies.ReadRefreshToken(HttpContext);
        bool fromCookie = string.IsNullOrEmpty(request?.RefreshToken) && !string.IsNullOrEmpty(cookieToken);

        try
        {
            return Respond(await _authService.RefreshAsync(fromCookie ? cookieToken : request?.RefreshToken), fromCookie);
        }
        catch (ApiException) when (fromCookie)
        {
            // Dead session: drop the cookies so the web app shows the login screen
            AuthCookies.Clear(HttpContext);
            throw;
        }
    }

    /// <summary>
    /// Logs this device out; it still lists the user on "Who's reading?". Send the refresh token (app)
    /// or call with the cookies (web).
    /// </summary>
    [HttpPost("logout")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> Logout([FromBody(EmptyBodyBehavior = EmptyBodyBehavior.Allow)] RefreshRequest request)
    {
        string refreshToken = request?.RefreshToken ?? AuthCookies.ReadRefreshToken(HttpContext);
        var deviceId = User.Identity?.IsAuthenticated == true ? User.GetDeviceId() : (Guid?)null;

        await _authService.LogoutAsync(refreshToken, deviceId);
        AuthCookies.Clear(HttpContext);
        return NoContent();
    }

    private AuthResponse Respond(AuthResponse response, bool useCookies)
    {
        if (useCookies)
        {
            AuthCookies.Write(HttpContext, response);
        }

        return response;
    }
}
