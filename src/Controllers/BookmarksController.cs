using System;
using System.Collections.Generic;
using System.Threading.Tasks;
using ComicServer.Models.ModelsDto;
using ComicServer.Services;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;

namespace ComicServer.Controllers;

/// <summary>The logged-in user's bookmarks.</summary>
[ApiController]
public class BookmarksController : ControllerBase
{
    private readonly BookmarkService _bookmarks;

    public BookmarksController(BookmarkService bookmarks)
    {
        _bookmarks = bookmarks;
    }

    [HttpGet("api/v1/books/{bookId:guid}/bookmarks")]
    public async Task<List<BookmarkDto>> List(Guid bookId)
    {
        return await _bookmarks.ListAsync(User.GetUserId(), bookId);
    }

    [HttpPost("api/v1/books/{bookId:guid}/bookmarks")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    public async Task<BookmarkDto> Create(Guid bookId, CreateBookmarkRequest request)
    {
        return await _bookmarks.CreateAsync(User.GetUserId(), bookId, request);
    }

    [HttpDelete("api/v1/bookmarks/{id:guid}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> Delete(Guid id)
    {
        await _bookmarks.DeleteAsync(User.GetUserId(), id);
        return NoContent();
    }
}
