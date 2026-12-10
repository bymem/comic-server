using System;
using System.Threading.Tasks;
using ComicServer.Models;
using ComicServer.Models.ModelsDal;
using ComicServer.Models.ModelsDto;
using ComicServer.Services;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;

namespace ComicServer.Controllers;

/// <summary>The logged-in user's favorites and "want to read" (spec 6.2, 6.3), and actions on many books at once.</summary>
[ApiController]
[Route("api/v1")]
public class CollectionsController : ControllerBase
{
    private readonly CollectionService _collections;
    private readonly ProgressService _progress;

    public CollectionsController(CollectionService collections, ProgressService progress)
    {
        _collections = collections;
        _progress = progress;
    }

    /// <summary>Select mode and the long-press menu (spec 6.6): one action on many books.</summary>
    [HttpPost("books/batch")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> Batch(BookBatchRequest request, [FromServices] DeletionService deletion)
    {
        var userId = User.GetUserId();
        if (request.Action == BookBatchAction.MarkForDeletion && !User.IsInRole(Extensions.RoleAdmin))
        {
            throw ApiException.Forbidden("Only admins can mark books for deletion.");
        }

        var ids = request.BookIds;
        var task = request.Action switch
        {
            BookBatchAction.MarkRead => _progress.MarkReadAsync(userId, ids),
            BookBatchAction.MarkUnread => _progress.MarkUnreadAsync(userId, ids),
            BookBatchAction.Favorite => _collections.SetManyAsync<Favorite>(userId, ids),
            BookBatchAction.Unfavorite => _collections.ClearManyAsync<Favorite>(userId, ids),
            BookBatchAction.WantToRead => _collections.SetManyAsync<WantToRead>(userId, ids),
            BookBatchAction.DontWantToRead => _collections.ClearManyAsync<WantToRead>(userId, ids),
            BookBatchAction.MarkForDeletion => deletion.MarkAsync(userId, ids),
            _ => throw ApiException.BadRequest("Unknown action.")
        };
        await task;
        return NoContent();
    }

    /// <summary>Favorite series and books, newest first by default; optionally searched and filtered.</summary>
    [HttpGet("favorites")]
    public async Task<MarkedItemsDto> Favorites([FromQuery] MarkSort sort = MarkSort.Added, [FromQuery] bool descending = true, [FromQuery] BrowseFilter filter = null)
    {
        return await _collections.ListAsync<Favorite>(User.GetUserId(), sort, descending, filter);
    }

    /// <summary>Series and books to read, newest first by default; optionally searched and filtered.</summary>
    [HttpGet("want-to-read")]
    public async Task<MarkedItemsDto> WantToRead([FromQuery] MarkSort sort = MarkSort.Added, [FromQuery] bool descending = true, [FromQuery] BrowseFilter filter = null)
    {
        return await _collections.ListAsync<WantToRead>(User.GetUserId(), sort, descending, filter);
    }

    [HttpPut("books/{id:guid}/favorite")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> FavoriteBook(Guid id)
    {
        await _collections.SetAsync<Favorite>(User.GetUserId(), id, null);
        return NoContent();
    }

    [HttpDelete("books/{id:guid}/favorite")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> UnfavoriteBook(Guid id)
    {
        await _collections.ClearAsync<Favorite>(User.GetUserId(), id, null);
        return NoContent();
    }

    [HttpPut("series/{id:guid}/favorite")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> FavoriteSeries(Guid id)
    {
        await _collections.SetAsync<Favorite>(User.GetUserId(), null, id);
        return NoContent();
    }

    [HttpDelete("series/{id:guid}/favorite")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> UnfavoriteSeries(Guid id)
    {
        await _collections.ClearAsync<Favorite>(User.GetUserId(), null, id);
        return NoContent();
    }

    [HttpPut("books/{id:guid}/want-to-read")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> WantToReadBook(Guid id)
    {
        await _collections.SetAsync<WantToRead>(User.GetUserId(), id, null);
        return NoContent();
    }

    [HttpDelete("books/{id:guid}/want-to-read")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> DontWantToReadBook(Guid id)
    {
        await _collections.ClearAsync<WantToRead>(User.GetUserId(), id, null);
        return NoContent();
    }

    [HttpPut("series/{id:guid}/want-to-read")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> WantToReadSeries(Guid id)
    {
        await _collections.SetAsync<WantToRead>(User.GetUserId(), null, id);
        return NoContent();
    }

    [HttpDelete("series/{id:guid}/want-to-read")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> DontWantToReadSeries(Guid id)
    {
        await _collections.ClearAsync<WantToRead>(User.GetUserId(), null, id);
        return NoContent();
    }
}
