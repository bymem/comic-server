using System;
using System.Threading.Tasks;
using ComicServer.Models.ModelsDto;
using ComicServer.Services;
using Microsoft.AspNetCore.Mvc;

namespace ComicServer.Controllers;

/// <summary>The logged-in user's reader settings for a library.</summary>
[ApiController]
[Route("api/v1/libraries/{libraryId:guid}/reader-settings")]
public class ReaderSettingsController : ControllerBase
{
    private readonly ReaderPreferenceService _preferences;

    public ReaderSettingsController(ReaderPreferenceService preferences)
    {
        _preferences = preferences;
    }

    /// <summary>Saved settings, or the defaults for the library's type.</summary>
    [HttpGet]
    public async Task<ReaderSettingsDto> Get(Guid libraryId)
    {
        return await _preferences.GetAsync(User.GetUserId(), libraryId);
    }

    /// <summary>The defaults for the library's type, whatever is saved (for "reset to defaults").</summary>
    [HttpGet("defaults")]
    public async Task<ReaderSettingsDto> Defaults(Guid libraryId)
    {
        return await _preferences.GetDefaultsAsync(libraryId);
    }

    [HttpPut]
    public async Task<ReaderSettingsDto> Save(Guid libraryId, ReaderSettingsDto settings)
    {
        return await _preferences.SaveAsync(User.GetUserId(), libraryId, settings);
    }
}
