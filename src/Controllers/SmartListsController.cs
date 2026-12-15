using System;
using System.Collections.Generic;
using System.Threading.Tasks;
using ComicServer.Models;
using ComicServer.Models.ModelsDto;
using ComicServer.Services;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;

namespace ComicServer.Controllers;

/// <summary>The logged-in user's smart lists (spec 6.4) and which of them are on Home.</summary>
[ApiController]
[Route("api/v1/smart-lists")]
public class SmartListsController : ControllerBase
{
    private readonly SmartListService _lists;

    public SmartListsController(SmartListService lists)
    {
        _lists = lists;
    }

    /// <summary>All of the user's smart lists: pinned ones first, in Home order.</summary>
    [HttpGet]
    public async Task<List<SmartListDto>> List()
    {
        return await _lists.ListAsync(User.GetUserId());
    }

    [HttpPost]
    public async Task<SmartListDto> Create(SaveSmartListRequest request)
    {
        return await _lists.CreateAsync(User.GetUserId(), request);
    }

    [HttpGet("{id:guid}")]
    public async Task<SmartListDto> Get(Guid id)
    {
        return await _lists.GetAsync(User.GetUserId(), id);
    }

    [HttpPut("{id:guid}")]
    public async Task<SmartListDto> Update(Guid id, SaveSmartListRequest request)
    {
        return await _lists.UpdateAsync(User.GetUserId(), id, request);
    }

    [HttpDelete("{id:guid}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> Delete(Guid id)
    {
        await _lists.DeleteAsync(User.GetUserId(), id);
        return NoContent();
    }

    /// <summary>A page of the list's books, grouped and sorted as the list says.</summary>
    [HttpGet("{id:guid}/books")]
    public async Task<SmartListPageDto> Books(Guid id, [FromQuery] string after = null, [FromQuery] int limit = 60, [FromQuery] BrowseFilter filter = null)
    {
        return await _lists.BooksAsync(User.GetUserId(), id, after, limit, filter);
    }

    /// <summary>
    /// Results of a filter that isn't saved: the editor's live preview, and the books with a name tapped on a book
    /// page (a writer, a character, a tag …), page by page and narrowed by the browse filters.
    /// </summary>
    [HttpPost("preview")]
    public async Task<SmartListPageDto> Preview(SmartListQueryRequest request, [FromQuery] string after = null, [FromQuery] int limit = 20, [FromQuery] BrowseFilter filter = null)
    {
        return await _lists.QueryAsync(User.GetUserId(), request, after, limit, filter);
    }

    /// <summary>The lists on Home, in order; others are unpinned.</summary>
    [HttpPut("pins")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> SetPins(SmartListPinsRequest request)
    {
        await _lists.SetPinsAsync(User.GetUserId(), request);
        return NoContent();
    }

    /// <summary>Existing values of a text or list field that contain the search, for the rule editor.</summary>
    [HttpGet("values")]
    public async Task<List<string>> Values([FromQuery] SmartListField field, [FromQuery] string search = null)
    {
        return await _lists.ValuesAsync(field, search);
    }
}
