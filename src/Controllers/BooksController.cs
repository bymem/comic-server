using System;
using System.Collections.Generic;
using System.Threading.Tasks;
using ComicServer.Models;
using ComicServer.Models.ModelsDto;
using ComicServer.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Net.Http.Headers;

namespace ComicServer.Controllers;

[ApiController]
[Route("api/v1/books")]
public class BooksController : ControllerBase
{
    private readonly BookService _bookService;
    private readonly ThumbnailService _thumbnails;
    private readonly ReaderService _reader;
    private readonly ProgressService _progress;

    public BooksController(BookService bookService, ThumbnailService thumbnails, ReaderService reader, ProgressService progress)
    {
        _bookService = bookService;
        _thumbnails = thumbnails;
        _reader = reader;
        _progress = progress;
    }

    /// <summary>
    /// Books, paged. A series in reading order: ?seriesId=…&amp;sort=Number.
    /// Recently added: ?sort=Added&amp;descending=true.
    /// </summary>
    [HttpGet]
    public async Task<PagedResult<BookDto>> List([FromQuery] Guid? libraryId, [FromQuery] Guid? seriesId, [FromQuery] BookSort sort = BookSort.Number,
        [FromQuery] bool descending = false, [FromQuery] string after = null, [FromQuery] int limit = 50,
        [FromQuery] BrowseFilter filter = null)
    {
        return await _bookService.ListAsync(User.GetUserId(), libraryId, seriesId, sort, descending, after, limit, filter);
    }

    /// <summary>Home's "Continue reading": books the user is part-way through, most recently read first.</summary>
    [HttpGet("continue")]
    public async Task<List<BookDto>> ContinueReading([FromQuery] int limit = 20, [FromQuery] BrowseFilter filter = null)
    {
        return await _bookService.ContinueReadingAsync(User.GetUserId(), limit, filter);
    }

    /// <summary>Home's "On deck": the next unread book in series the user is reading, most recently read series first.</summary>
    [HttpGet("on-deck")]
    public async Task<List<BookDto>> OnDeck([FromQuery] int limit = 20)
    {
        return await _bookService.OnDeckAsync(User.GetUserId(), limit);
    }

    [HttpGet("{id:guid}")]
    public async Task<BookDetailDto> Get(Guid id)
    {
        return await _bookService.GetAsync(User.GetUserId(), User.GetDeviceId(), id);
    }

    /// <summary>The previous and next book in the series (reading order).</summary>
    [HttpGet("{id:guid}/neighbors")]
    public async Task<BookNeighborsDto> Neighbors(Guid id)
    {
        return await _bookService.NeighborsAsync(User.GetUserId(), id);
    }

    /// <summary>The pages of an image-based book (not EPUB) with their sizes and URLs.</summary>
    [HttpGet("{id:guid}/pages")]
    public async Task<List<PageDto>> Pages(Guid id)
    {
        return await _reader.ListPagesAsync(id);
    }

    /// <summary>The panels on the book's pages, for reading panel by panel. Found in the background on the first call: ask again until complete.</summary>
    [HttpGet("{id:guid}/panels")]
    public async Task<BookPanelsDto> Panels(Guid id)
    {
        return await _reader.GetPanelsAsync(id);
    }

    /// <summary>One page image, straight from the file (PDF: rendered WebP). With ?v= it is cached for a year.</summary>
    [HttpGet("{id:guid}/pages/{number:int}")]
    [ProducesResponseType(typeof(FileResult), StatusCodes.Status200OK, "image/jpeg", "image/png", "image/webp", "image/gif")]
    [ProducesResponseType(StatusCodes.Status304NotModified)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Page(Guid id, int number, [FromQuery] long? v = null)
    {
        var (data, contentType, version) = await _reader.ReadPageAsync(id, number);

        // Replace the API's default no-cache headers (RequestMiddleware)
        Response.Headers.Remove(HeaderNames.Pragma);
        Response.Headers.Remove(HeaderNames.Expires);
        Response.Headers.CacheControl = v == version ? "private, max-age=31536000, immutable" : "private, no-cache";

        return File(data, contentType, lastModified: null, new EntityTagHeaderValue($"\"{version:x}-{number}\""));
    }

    /// <summary>A page shrunk for the reader's page strip (WebP). With ?v= it is cached for a year.</summary>
    [HttpGet("{id:guid}/pages/{number:int}/thumbnail")]
    [ProducesResponseType(typeof(FileResult), StatusCodes.Status200OK, "image/webp")]
    [ProducesResponseType(StatusCodes.Status304NotModified)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> PageThumbnail(Guid id, int number, [FromQuery] long? v = null)
    {
        var (data, version) = await _reader.ReadPageThumbnailAsync(id, number);

        // Replace the API's default no-cache headers (RequestMiddleware)
        Response.Headers.Remove(HeaderNames.Pragma);
        Response.Headers.Remove(HeaderNames.Expires);
        Response.Headers.CacheControl = v == version ? "private, max-age=31536000, immutable" : "private, no-cache";

        return File(data, "image/webp", lastModified: null, new EntityTagHeaderValue($"\"{version:x}-{number}-small\""));
    }

    /// <summary>Saves the reader's position (debounced by the app, and when the reader closes).</summary>
    [HttpPut("{id:guid}/progress")]
    public async Task<ProgressDto> SaveProgress(Guid id, SaveProgressRequest request)
    {
        return await _progress.SaveAsync(User.GetUserId(), User.GetDeviceId(), id, request);
    }

    /// <summary>Picks the page used as the book's cover (null = the first page) and makes the cover again.</summary>
    [HttpPut("{id:guid}/cover")]
    [Authorize(Roles = Extensions.RoleAdmin)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> SetCover(Guid id, SetCoverPageRequest request)
    {
        await _thumbnails.SetCoverPageAsync(id, request.Page);
        return NoContent();
    }

    /// <summary>
    /// A book's cover thumbnail (WebP). With ?v= (the version from the book's data) the image is cached
    /// for a year — a new cover gets a new v. Without it the client revalidates with the ETag.
    /// </summary>
    [HttpGet("{id:guid}/thumbnail")]
    [ProducesResponseType(typeof(FileResult), StatusCodes.Status200OK, "image/webp")]
    [ProducesResponseType(StatusCodes.Status304NotModified)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Thumbnail(Guid id, [FromQuery] ThumbnailSize size = ThumbnailSize.Grid, [FromQuery] long? v = null)
    {
        var file = await _thumbnails.FindAsync(id, size, includeMarked: User.IsInRole(Extensions.RoleAdmin));
        if (file == null)
        {
            return NotFound();
        }

        // Replace the API's default no-cache headers (RequestMiddleware)
        Response.Headers.Remove(HeaderNames.Pragma);
        Response.Headers.Remove(HeaderNames.Expires);
        Response.Headers.CacheControl = v != null ? "private, max-age=31536000, immutable" : "private, no-cache";

        var (path, version) = file.Value;
        var etag = new EntityTagHeaderValue($"\"{version.Ticks:x}-{size}\"");

        // PhysicalFile answers If-None-Match / If-Modified-Since with 304 by itself
        return PhysicalFile(path, "image/webp", new DateTimeOffset(version), etag);
    }
}
