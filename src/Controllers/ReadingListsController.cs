using System;
using System.Collections.Generic;
using System.Threading.Tasks;
using ComicServer.Models;
using ComicServer.Models.ModelsDto;
using ComicServer.Services;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;

namespace ComicServer.Controllers;

/// <summary>The logged-in user's reading lists (spec 6.5).</summary>
[ApiController]
[Route("api/v1/reading-lists")]
public class ReadingListsController : ControllerBase
{
    private readonly ReadingListService _lists;

    public ReadingListsController(ReadingListService lists)
    {
        _lists = lists;
    }

    /// <summary>All of the user's lists. ?bookId= adds whether each list holds that book (for "Add to reading list").</summary>
    [HttpGet]
    public async Task<List<ReadingListDto>> List([FromQuery] Guid? bookId = null)
    {
        return await _lists.ListAsync(User.GetUserId(), bookId);
    }

    [HttpPost]
    public async Task<ReadingListDto> Create(SaveReadingListRequest request)
    {
        return await _lists.CreateAsync(User.GetUserId(), request);
    }

    [HttpGet("{id:guid}")]
    public async Task<ReadingListDetailDto> Get(Guid id, [FromQuery] BrowseFilter filter = null)
    {
        return await _lists.GetAsync(User.GetUserId(), id, filter);
    }

    /// <summary>Renames the list (BookIds is ignored).</summary>
    [HttpPut("{id:guid}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> Rename(Guid id, SaveReadingListRequest request)
    {
        await _lists.RenameAsync(User.GetUserId(), id, request);
        return NoContent();
    }

    [HttpDelete("{id:guid}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> Delete(Guid id)
    {
        await _lists.DeleteAsync(User.GetUserId(), id);
        return NoContent();
    }

    [HttpPost("{id:guid}/books")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> AddBooks(Guid id, ReadingListBooksRequest request)
    {
        await _lists.AddBooksAsync(User.GetUserId(), id, request);
        return NoContent();
    }

    [HttpDelete("{id:guid}/books/{bookId:guid}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> RemoveBook(Guid id, Guid bookId)
    {
        await _lists.RemoveBookAsync(User.GetUserId(), id, bookId);
        return NoContent();
    }

    [HttpPut("{id:guid}/order")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> Reorder(Guid id, ReadingListBooksRequest request)
    {
        await _lists.ReorderAsync(User.GetUserId(), id, request);
        return NoContent();
    }
}
