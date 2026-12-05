using System;
using System.Threading;
using System.Threading.Tasks;
using ComicServer.Models;
using ComicServer.Models.ModelsDto;
using ComicServer.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;

namespace ComicServer.Controllers;

/// <summary>Settings → Libraries → Missing books / Problems (admin).</summary>
[ApiController]
[Authorize(Roles = Extensions.RoleAdmin)]
[Route("api/v1/libraries/{libraryId:guid}")]
public class LibraryIssuesController : ControllerBase
{
    private readonly LibraryIssuesService _issuesService;

    public LibraryIssuesController(LibraryIssuesService issuesService)
    {
        _issuesService = issuesService;
    }

    /// <summary>Missing books (status=Missing) or unreadable files (status=Error), by path.</summary>
    [HttpGet("issues")]
    public async Task<PagedResult<LibraryIssueDto>> List(Guid libraryId, [FromQuery] BookStatus status, [FromQuery] string after, [FromQuery] int limit = 50)
    {
        return await _issuesService.ListAsync(libraryId, status, after, limit);
    }

    /// <summary>"Remove all" missing books of the library. Reading history is kept.</summary>
    [HttpDelete("missing")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> RemoveAllMissing(Guid libraryId)
    {
        await _issuesService.RemoveMissingAsync(libraryId, null);
        return NoContent();
    }

    /// <summary>Removes one missing book.</summary>
    [HttpDelete("missing/{bookId:guid}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> RemoveMissing(Guid libraryId, Guid bookId)
    {
        await _issuesService.RemoveMissingAsync(libraryId, bookId);
        return NoContent();
    }

    /// <summary>"Rescan this file": re-reads one book now and returns its new status.</summary>
    [HttpPost("books/{bookId:guid}/rescan")]
    public async Task<LibraryIssueDto> Rescan(Guid libraryId, Guid bookId, CancellationToken cancellationToken)
    {
        return await _issuesService.RescanAsync(libraryId, bookId, cancellationToken);
    }
}
