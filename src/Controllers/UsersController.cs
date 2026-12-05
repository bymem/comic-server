using System;
using System.Collections.Generic;
using System.Threading.Tasks;
using ComicServer.Models.ModelsDto;
using ComicServer.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;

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
        return await _userService.GetAsync(id);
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
}
