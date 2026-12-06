using System;
using System.Threading.Tasks;
using ComicServer.Models;
using ComicServer.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Net.Http.Headers;

namespace ComicServer.Controllers;

/// <summary>
/// What Readium's e-book reader loads (spec 4.4). The manifest's links are relative to it: positions.json, and
/// {version}/{path in the EPUB} for the book's own files. The reader loads them from {access}/…, where access is
/// the signed pass the manifest response carries in its X-Epub-Access header: Safari doesn't send the login
/// cookie for files a book page loads itself (CSS, images), so those URLs carry their own permission.
/// </summary>
[ApiController]
[Route("api/v1/books/{id:guid}/epub")]
public class EpubController : ControllerBase
{
    private readonly EpubService _epub;
    private readonly AccessService _access;

    public EpubController(EpubService epub, AccessService access)
    {
        _epub = epub;
        _access = access;
    }

    /// <summary>Readium Web Publication Manifest: metadata, reading order, resources, table of contents.</summary>
    [HttpGet("manifest.json")]
    [Produces("application/webpub+json")]
    public async Task<ContentResult> Manifest(Guid id)
    {
        string manifest = await _epub.ManifestAsync(id);
        Response.Headers[AccessHeader] = _epub.CreateAccess(id, User.GetUserId());
        return Content(manifest, "application/webpub+json");
    }

    public const string AccessHeader = "X-Epub-Access";

    /// <summary>Readium positions list: the book split into numbered positions (progress, slider, bookmarks).</summary>
    [HttpGet("positions.json")]
    [Produces("application/vnd.readium.position-list+json")]
    public async Task<ContentResult> Positions(Guid id)
    {
        return Content(await _epub.PositionsAsync(id), "application/vnd.readium.position-list+json");
    }

    /// <summary>The positions list, with the reading pass instead of the login.</summary>
    [HttpGet("{access}/positions.json")]
    [AllowAnonymous]
    [Produces("application/vnd.readium.position-list+json")]
    public async Task<ContentResult> PositionsWithAccess(Guid id, string access)
    {
        await _access.LoadAsync(_epub.CheckAccess(id, access));
        return Content(await _epub.PositionsAsync(id), "application/vnd.readium.position-list+json");
    }

    /// <summary>A file inside the EPUB (chapter, stylesheet, image, font). Cached for a year when the version is current.</summary>
    [HttpGet("{access}/{version:long}/{**path}")]
    [AllowAnonymous]
    [ProducesResponseType(typeof(FileResult), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Resource(Guid id, string access, long version, string path)
    {
        // No login on these requests: apply the pass owner's hidden libraries and age limit
        await _access.LoadAsync(_epub.CheckAccess(id, access));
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
