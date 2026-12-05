using System;
using System.Threading.Tasks;
using ComicServer.Models;
using ComicServer.Services;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Net.Http.Headers;

namespace ComicServer.Controllers;

[ApiController]
[Route("api/v1/books")]
public class BooksController : ControllerBase
{
    private readonly ThumbnailService _thumbnails;

    public BooksController(ThumbnailService thumbnails)
    {
        _thumbnails = thumbnails;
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
        var file = await _thumbnails.FindAsync(id, size);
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
