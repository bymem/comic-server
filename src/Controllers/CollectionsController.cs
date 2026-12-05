using System;
using System.Threading.Tasks;
using ComicServer.Models;
using ComicServer.Models.ModelsDal;
using ComicServer.Models.ModelsDto;
using ComicServer.Services;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;

namespace ComicServer.Controllers;

/// <summary>The logged-in user's favorites and "want to read" (spec 6.2, 6.3).</summary>
[ApiController]
[Route("api/v1")]
public class CollectionsController : ControllerBase
{
    private readonly CollectionService _collections;

    public CollectionsController(CollectionService collections)
    {
        _collections = collections;
    }

    [HttpGet("favorites")]
    public async Task<MarkedItemsDto> Favorites()
    {
        return await _collections.ListAsync<Favorite>(User.GetUserId());
    }

    [HttpGet("want-to-read")]
    public async Task<MarkedItemsDto> WantToRead()
    {
        return await _collections.ListAsync<WantToRead>(User.GetUserId());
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
