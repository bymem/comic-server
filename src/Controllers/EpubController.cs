using System;
using System.Threading.Tasks;
using ComicServer.Services;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Net.Http.Headers;

namespace ComicServer.Controllers;

/// <summary>
/// What Readium's e-book reader loads (spec 4.4). The manifest's links are relative to it:
/// positions.json, and {version}/{path in the EPUB} for the book's own files.
/// </summary>
[ApiController]
[Route("api/v1/books/{id:guid}/epub")]
public class EpubController : ControllerBase
{
    private readonly EpubService _epub;

    public EpubController(EpubService epub)
    {
        _epub = epub;
    }

    /// <summary>Readium Web Publication Manifest: metadata, reading order, resources, table of contents.</summary>
    [HttpGet("manifest.json")]
    [Produces("application/webpub+json")]
    public async Task<ContentResult> Manifest(Guid id)
    {
        return Content(await _epub.ManifestAsync(id), "application/webpub+json");
    }

    /// <summary>Readium positions list: the book split into numbered positions (progress, slider, bookmarks).</summary>
    [HttpGet("positions.json")]
    [Produces("application/vnd.readium.position-list+json")]
    public async Task<ContentResult> Positions(Guid id)
    {
        return Content(await _epub.PositionsAsync(id), "application/vnd.readium.position-list+json");
    }

    /// <summary>A file inside the EPUB (chapter, stylesheet, image, font). Cached for a year when the version is current.</summary>
    [HttpGet("{version:long}/{**path}")]
    [ProducesResponseType(typeof(FileResult), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Resource(Guid id, long version, string path)
    {
        var (data, contentType, current) = await _epub.ReadResourceAsync(id, path ?? "");

        // Replace the API's default no-cache headers (RequestMiddleware)
        Response.Headers.Remove(HeaderNames.Pragma);
        Response.Headers.Remove(HeaderNames.Expires);
        Response.Headers.CacheControl = version == current ? "private, max-age=31536000, immutable" : "private, no-cache";

        // A chapter opened directly (not through the reader) must not run the book's scripts on this site
        Response.Headers.ContentSecurityPolicy = "sandbox";
        Response.Headers.XContentTypeOptions = "nosniff";

        return File(data, contentType, lastModified: null, new EntityTagHeaderValue($"\"{current:x}\""));
    }
}
