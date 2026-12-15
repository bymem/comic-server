using System;
using System.Threading.Tasks;
using ComicServer.Models;
using ComicServer.Models.ModelsDto;
using ComicServer.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;

namespace ComicServer.Controllers;

[ApiController]
[Route("api/v1/series")]
public class SeriesController : ControllerBase
{
    private readonly SeriesService _seriesService;

    public SeriesController(SeriesService seriesService)
    {
        _seriesService = seriesService;
    }

    /// <summary>
    /// Series of one library (or all libraries), paged: the top folder's, or with parentId the ones inside that
    /// Parent. Optionally searched and filtered (a series matches when any of its books does).
    /// </summary>
    [HttpGet]
    public async Task<PagedResult<SeriesDto>> List([FromQuery] Guid? libraryId, [FromQuery] SeriesSort sort = SeriesSort.Name,
        [FromQuery] bool descending = false, [FromQuery] string after = null, [FromQuery] int limit = 50,
        [FromQuery] BrowseFilter filter = null, [FromQuery] Guid? parentId = null)
    {
        return await _seriesService.ListAsync(User.GetUserId(), libraryId, sort, descending, after, limit, filter, parentId);
    }

    [HttpGet("{id:guid}")]
    public async Task<SeriesDetailDto> Get(Guid id)
    {
        return await _seriesService.GetAsync(User.GetUserId(), id);
    }

    /// <summary>Marks every book in the series as read.</summary>
    [HttpPut("{id:guid}/read")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> MarkRead(Guid id, [FromServices] ProgressService progress)
    {
        await progress.MarkReadAsync(User.GetUserId(), await _seriesService.BookIdsAsync(id));
        return NoContent();
    }

    /// <summary>Marks every book in the series as unread (their progress is removed; reading stats stay).</summary>
    [HttpDelete("{id:guid}/read")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> MarkUnread(Guid id, [FromServices] ProgressService progress)
    {
        await progress.MarkUnreadAsync(User.GetUserId(), await _seriesService.BookIdsAsync(id));
        return NoContent();
    }

    /// <summary>Marks every book of the series (for a Parent: every book below it) for deletion; Settings → Marked for deletion lists them.</summary>
    [HttpPost("{id:guid}/mark-for-deletion")]
    [Authorize(Roles = Extensions.RoleAdmin)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> MarkForDeletion(Guid id, [FromServices] DeletionService deletion)
    {
        await deletion.MarkAsync(User.GetUserId(), await _seriesService.BookIdsAsync(id));
        return NoContent();
    }

    /// <summary>Picks the book whose cover the series shows; null = automatic (the first book).</summary>
    [HttpPut("{id:guid}/cover")]
    [Authorize(Roles = Extensions.RoleAdmin)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> SetCover(Guid id, SetSeriesCoverRequest request)
    {
        await _seriesService.SetCoverAsync(id, request.BookId);
        return NoContent();
    }

    /// <summary>Sets the series' age rating (wins over the files'); null clears it.</summary>
    [HttpPut("{id:guid}/age-rating")]
    [Authorize(Roles = Extensions.RoleAdmin)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> SetAgeRating(Guid id, SetAgeRatingRequest request)
    {
        await _seriesService.SetAgeRatingAsync(id, request.MinimumAge);
        return NoContent();
    }
}
