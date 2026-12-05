using System;
using System.Collections.Generic;
using System.Threading.Tasks;
using ComicServer.Models.ModelsDto;
using ComicServer.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;

namespace ComicServer.Controllers;

/// <summary>Tags on books and series (spec 6.1). Changing them needs "Can edit metadata & tags"; renaming, merging and deleting is for admins.</summary>
[ApiController]
[Route("api/v1")]
public class TagsController : ControllerBase
{
    private readonly TagService _tags;

    public TagsController(TagService tags)
    {
        _tags = tags;
    }

    [HttpGet("tags")]
    public async Task<List<TagDto>> List()
    {
        return await _tags.ListAsync();
    }

    /// <summary>Replaces the book's tags; returns them sorted.</summary>
    [HttpPut("books/{id:guid}/tags")]
    public async Task<List<string>> SetBookTags(Guid id, SetTagsRequest request)
    {
        return await _tags.SetBookTagsAsync(User.GetUserId(), id, request);
    }

    /// <summary>Replaces the series' tags; returns them sorted.</summary>
    [HttpPut("series/{id:guid}/tags")]
    public async Task<List<string>> SetSeriesTags(Guid id, SetTagsRequest request)
    {
        return await _tags.SetSeriesTagsAsync(User.GetUserId(), id, request);
    }

    /// <summary>Select mode: adds and removes tags on many books.</summary>
    [HttpPost("tags/apply")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> Apply(ApplyTagsRequest request)
    {
        await _tags.ApplyAsync(User.GetUserId(), request);
        return NoContent();
    }

    /// <summary>Renames a tag; a name another tag already has merges the two.</summary>
    [HttpPut("tags/{id:guid}")]
    [Authorize(Roles = Extensions.RoleAdmin)]
    public async Task<TagDto> Rename(Guid id, RenameTagRequest request)
    {
        return await _tags.RenameAsync(id, request);
    }

    [HttpDelete("tags/{id:guid}")]
    [Authorize(Roles = Extensions.RoleAdmin)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> Delete(Guid id)
    {
        await _tags.DeleteAsync(id);
        return NoContent();
    }
}
