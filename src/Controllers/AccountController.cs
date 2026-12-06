using System;
using System.Collections.Generic;
using System.Threading.Tasks;
using ComicServer.Models.ModelsDto;
using ComicServer.Services;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;

namespace ComicServer.Controllers;

/// <summary>The logged-in user's own account and devices.</summary>
[ApiController]
[Route("api/v1/account")]
public class AccountController : ControllerBase
{
    private readonly UserService _userService;
    private readonly AvatarService _avatars;

    public AccountController(UserService userService, AvatarService avatars)
    {
        _userService = userService;
        _avatars = avatars;
    }

    [HttpGet]
    public async Task<UserDto> Get()
    {
        return await _userService.GetAsync(User.GetUserId());
    }

    /// <summary>Changes the own password. All other devices are logged out.</summary>
    [HttpPut("password")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> ChangePassword(ChangePasswordRequest request)
    {
        await _userService.ChangeOwnPasswordAsync(User.GetUserId(), User.GetDeviceId(), request);
        return NoContent();
    }

    /// <summary>Uploads a profile picture (cropped square, 256 px WebP).</summary>
    [HttpPut("avatar")]
    [RequestSizeLimit(20_000_000)]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public async Task<UserDto> SetAvatar(IFormFile file)
    {
        if (file == null || file.Length == 0)
        {
            throw ApiException.BadRequest("Choose a picture.");
        }

        await using (var stream = file.OpenReadStream())
        {
            await _avatars.SaveAsync(User.GetUserId(), stream);
        }

        return await _userService.GetAsync(User.GetUserId());
    }

    /// <summary>Removes the profile picture (back to the initials).</summary>
    [HttpDelete("avatar")]
    public async Task<UserDto> DeleteAvatar()
    {
        await _avatars.DeleteAsync(User.GetUserId());
        return await _userService.GetAsync(User.GetUserId());
    }

    /// <summary>Sets (or changes) the user's PIN. It works on every device that remembers the user.</summary>
    [HttpPut("pin")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> SetPin(SetPinRequest request, [FromServices] AuthService auth)
    {
        await auth.SetPinAsync(User.GetUserId(), request.Pin);
        return NoContent();
    }

    [HttpDelete("pin")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> RemovePin([FromServices] AuthService auth)
    {
        await auth.RemovePinAsync(User.GetUserId());
        return NoContent();
    }

    /// <summary>OPDS settings: whether pages fetched by reader apps count as progress.</summary>
    [HttpPut("opds")]
    public async Task<UserDto> SetOpdsSettings(OpdsSettingsRequest request)
    {
        return await _userService.SetOpdsSettingsAsync(User.GetUserId(), request);
    }

    /// <summary>App passwords for external reader apps (OPDS).</summary>
    [HttpGet("app-passwords")]
    public async Task<List<AppPasswordDto>> ListAppPasswords([FromServices] AppPasswordService appPasswords)
    {
        return await appPasswords.ListAsync(User.GetUserId());
    }

    /// <summary>Makes a new app password; the password is only in this response.</summary>
    [HttpPost("app-passwords")]
    public async Task<CreatedAppPasswordDto> CreateAppPassword(CreateAppPasswordRequest request, [FromServices] AppPasswordService appPasswords)
    {
        return await appPasswords.CreateAsync(User.GetUserId(), request.Name);
    }

    /// <summary>Revokes an app password: the reader app that used it can no longer log in.</summary>
    [HttpDelete("app-passwords/{id:guid}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> DeleteAppPassword(Guid id, [FromServices] AppPasswordService appPasswords)
    {
        await appPasswords.DeleteAsync(User.GetUserId(), id);
        return NoContent();
    }

    /// <summary>Settings → Devices: every device this user is logged in on or that still remembers them.</summary>
    [HttpGet("devices")]
    public async Task<List<DeviceDto>> ListDevices()
    {
        return await _userService.ListDevicesAsync(User.GetUserId(), User.GetDeviceId());
    }

    /// <summary>Removes one of the own devices: logs it out and takes the user off its "Who's reading?".</summary>
    [HttpDelete("devices/{id:guid}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> DeleteDevice(Guid id)
    {
        await _userService.DeleteDeviceAsync(User.GetUserId(), id);
        return NoContent();
    }
}
