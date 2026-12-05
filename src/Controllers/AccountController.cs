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

    public AccountController(UserService userService)
    {
        _userService = userService;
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

    /// <summary>Settings → Devices: every device this user is logged in on.</summary>
    [HttpGet("devices")]
    public async Task<List<DeviceDto>> ListDevices()
    {
        return await _userService.ListDevicesAsync(User.GetUserId(), User.GetDeviceId());
    }

    /// <summary>Logs one of the own devices out.</summary>
    [HttpDelete("devices/{id:guid}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> DeleteDevice(Guid id)
    {
        await _userService.DeleteDeviceAsync(User.GetUserId(), id);
        return NoContent();
    }
}
