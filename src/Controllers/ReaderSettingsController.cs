using System;
using System.Threading.Tasks;
using ComicServer.Models;
using ComicServer.Models.ModelsDto;
using ComicServer.Services;
using Microsoft.AspNetCore.Mvc;

namespace ComicServer.Controllers;

/// <summary>The logged-in user's reader settings for a library, kept per kind of device (phone, tablet, desktop, TV).</summary>
[ApiController]
[Route("api/v1/libraries/{libraryId:guid}/reader-settings")]
public class ReaderSettingsController : ControllerBase
{
    private readonly ReaderPreferenceService _preferences;

    public ReaderSettingsController(ReaderPreferenceService preferences)
    {
        _preferences = preferences;
    }

    /// <summary>Saved settings for this kind of device, else the last ones saved on another, else the library type's defaults.</summary>
    [HttpGet]
    public async Task<ReaderSettingsDto> Get(Guid libraryId, [FromQuery] ReaderDevice device = ReaderDevice.Phone)
    {
        return await _preferences.GetAsync(User.GetUserId(), libraryId, device);
    }

    /// <summary>The defaults for the library's type, whatever is saved (for "reset to defaults").</summary>
    [HttpGet("defaults")]
    public async Task<ReaderSettingsDto> Defaults(Guid libraryId)
    {
        return await _preferences.GetDefaultsAsync(libraryId);
    }

    [HttpPut]
    public async Task<ReaderSettingsDto> Save(Guid libraryId, ReaderSettingsDto settings, [FromQuery] ReaderDevice device = ReaderDevice.Phone)
    {
        return await _preferences.SaveAsync(User.GetUserId(), libraryId, device, settings);
    }
}
