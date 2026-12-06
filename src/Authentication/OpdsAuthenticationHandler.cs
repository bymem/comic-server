using System;
using System.Security.Claims;
using System.Text;
using System.Text.Encodings.Web;
using System.Threading.Tasks;
using ComicServer.Services;
using Microsoft.AspNetCore.Authentication;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Microsoft.Net.Http.Headers;

namespace ComicServer.Authentication;

/// <summary>
/// OPDS login (spec 8.2): HTTP Basic with the username and one of the user's app passwords. Used for
/// everything under /opds; reader apps can't do our token login.
/// </summary>
public class OpdsAuthenticationHandler : AuthenticationHandler<AuthenticationSchemeOptions>
{
    public const string SchemeName = "Opds";

    private readonly AppPasswordService _appPasswords;

    public OpdsAuthenticationHandler(IOptionsMonitor<AuthenticationSchemeOptions> options, ILoggerFactory logger, UrlEncoder encoder,
        AppPasswordService appPasswords) : base(options, logger, encoder)
    {
        _appPasswords = appPasswords;
    }

    protected override async Task<AuthenticateResult> HandleAuthenticateAsync()
    {
        string header = Request.Headers.Authorization;
        if (string.IsNullOrEmpty(header) || !header.StartsWith("Basic ", StringComparison.OrdinalIgnoreCase))
        {
            return AuthenticateResult.NoResult();
        }

        string decoded;
        try
        {
            decoded = Encoding.UTF8.GetString(Convert.FromBase64String(header["Basic ".Length..].Trim()));
        }
        catch (FormatException)
        {
            return AuthenticateResult.Fail("Malformed Basic credentials.");
        }

        int colon = decoded.IndexOf(':');
        if (colon < 0)
        {
            return AuthenticateResult.Fail("Malformed Basic credentials.");
        }

        var user = await _appPasswords.VerifyAsync(decoded[..colon], decoded[(colon + 1)..]);
        if (user == null)
        {
            return AuthenticateResult.Fail("Wrong username or app password.");
        }

        var identity = new ClaimsIdentity(SchemeName, Extensions.ClaimUsername, Extensions.ClaimRole);
        identity.AddClaim(new Claim(Extensions.ClaimUserId, user.UserId.ToString()));
        identity.AddClaim(new Claim(Extensions.ClaimUsername, user.Username));
        if (user.IsAdmin)
        {
            identity.AddClaim(new Claim(Extensions.ClaimRole, Extensions.RoleAdmin));
        }

        return AuthenticateResult.Success(new AuthenticationTicket(new ClaimsPrincipal(identity), SchemeName));
    }

    /// <summary>Asks the reader app for the username and password.</summary>
    protected override Task HandleChallengeAsync(AuthenticationProperties properties)
    {
        Response.StatusCode = 401;
        Response.Headers[HeaderNames.WWWAuthenticate] = "Basic realm=\"Comic Server\", charset=\"UTF-8\"";
        return Task.CompletedTask;
    }
}
