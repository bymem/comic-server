using System;
using System.Collections.Generic;
using System.Threading.Tasks;
using ComicServer.Models.ModelsDto;
using ComicServer.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;

namespace ComicServer.Controllers;

/// <summary>Libraries: everyone can list them; only admins change them or start scans.</summary>
[ApiController]
[Route("api/v1/libraries")]
public class LibrariesController : ControllerBase
{
    private readonly LibraryService _libraryService;
    private readonly JobService _jobService;

    public LibrariesController(LibraryService libraryService, JobService jobService)
    {
        _libraryService = libraryService;
        _jobService = jobService;
    }

    [HttpGet]
    public async Task<List<LibraryDto>> List()
    {
        return await _libraryService.ListAsync();
    }

    [HttpGet("{id:guid}")]
    public async Task<LibraryDto> Get(Guid id)
    {
        return await _libraryService.GetAsync(id);
    }

    [HttpPost]
    [Authorize(Roles = Extensions.RoleAdmin)]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<LibraryDto> Create(CreateLibraryRequest request)
    {
        return await _libraryService.CreateAsync(request);
    }

    [HttpPut("{id:guid}")]
    [Authorize(Roles = Extensions.RoleAdmin)]
    public async Task<LibraryDto> Update(Guid id, UpdateLibraryRequest request)
    {
        return await _libraryService.UpdateAsync(id, request);
    }

    /// <summary>Removes the library from the server. Files on disk are not touched.</summary>
    [HttpDelete("{id:guid}")]
    [Authorize(Roles = Extensions.RoleAdmin)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> Delete(Guid id)
    {
        await _libraryService.DeleteAsync(id);
        return NoContent();
    }

    /// <summary>"Scan now". Returns the queued job (or the one already running) — poll /api/v1/jobs/{id} for progress.</summary>
    [HttpPost("{id:guid}/scan")]
    [Authorize(Roles = Extensions.RoleAdmin)]
    public async Task<JobDto> Scan(Guid id)
    {
        return await _jobService.QueueScanAsync(id);
    }

    /// <summary>Folder browser for picking a library folder. No path = the media root.</summary>
    [HttpGet("folders")]
    [Authorize(Roles = Extensions.RoleAdmin)]
    public FolderListDto ListFolders([FromQuery] string path)
    {
        return _libraryService.ListFolders(path);
    }
}
