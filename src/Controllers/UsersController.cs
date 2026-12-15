using System;
using System.Collections.Generic;
using System.Threading.Tasks;
using ComicServer.Models.ModelsDto;
using ComicServer.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Net.Http.Headers;

namespace ComicServer.Controllers;

/// <summary>User administration (admin only).</summary>
[ApiController]
[Authorize(Roles = Extensions.RoleAdmin)]
[Route("api/v1/users")]
public class UsersController : ControllerBase
{
    private readonly UserService _userService;

    public UsersController(UserService userService)
    {
        _userService = userService;
    }

    [HttpGet]
    public async Task<List<UserDto>> List()
    {
        return await _userService.ListAsync();
    }

    [HttpGet("{id:guid}")]
    public async Task<UserDto> Get(Guid id)
    {
        return await _userService.GetAsync(id, forAdmin: true);
    }

    /// <summary>
    /// A user's profile picture (WebP). Open to everyone: "Who's reading?" shows it before anyone logs in.
    /// With ?v= (the user's avatarUpdatedAt) it is cached for a year.
    /// </summary>
    [HttpGet("{id:guid}/avatar")]
    [AllowAnonymous]
    [ProducesResponseType(typeof(FileResult), StatusCodes.Status200OK, "image/webp")]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Avatar(Guid id, [FromServices] AvatarService avatars, [FromQuery] string v = null)
    {
        var file = await avatars.FindAsync(id);
        if (file == null)
        {
            return NotFound();
        }

        // Replace the API's default no-cache headers (RequestMiddleware)
        Response.Headers.Remove(HeaderNames.Pragma);
        Response.Headers.Remove(HeaderNames.Expires);
        Response.Headers.CacheControl = v != null ? "public, max-age=31536000, immutable" : "no-cache";

        var (path, version) = file.Value;
        return PhysicalFile(path, "image/webp", new DateTimeOffset(version), new EntityTagHeaderValue($"\"{version.Ticks:x}\""));
    }

    [HttpPost]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<UserDto> Create(CreateUserRequest request)
    {
        return await _userService.CreateAsync(request);
    }

    [HttpPut("{id:guid}")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<UserDto> Update(Guid id, UpdateUserRequest request)
    {
        return await _userService.UpdateAsync(id, request);
    }

    [HttpDelete("{id:guid}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> Delete(Guid id)
    {
        await _userService.DeleteAsync(id);
        return NoContent();
    }

    /// <summary>Sets a new password for the user and logs them out everywhere.</summary>
    [HttpPut("{id:guid}/password")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> ResetPassword(Guid id, ResetPasswordRequest request)
    {
        await _userService.ResetPasswordAsync(id, request.NewPassword);
        return NoContent();
    }

    /// <summary>Removes a user's PIN (forgotten) and unblocks their devices; they sign in with the password and can set a new one.</summary>
    [HttpDelete("{id:guid}/pin")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> RemovePin(Guid id, [FromServices] AuthService auth)
    {
        await _userService.GetAsync(id);
        await auth.RemovePinAsync(id);
        return NoContent();
    }
}
