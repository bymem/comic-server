using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Threading.Tasks;
using ComicServer.Authentication;
using ComicServer.Models;
using ComicServer.Models.ModelsDto;
using ComicServer.Opds;
using ComicServer.Services;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Http.Features;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Net.Http.Headers;

namespace ComicServer.Controllers;

/// <summary>
/// OPDS 1.2 catalogue with page streaming for reader apps (spec Part 8), e.g. KOReader, Panels, Chunky.
/// Login: username + app password (HTTP Basic). The same rules as the app apply: hidden libraries, age
/// limits and flagged books are left out, downloads need "Can download".
/// </summary>
[ApiController]
[Route(OpdsFeed.Root)]
[ApiExplorerSettings(IgnoreApi = true)]
public class OpdsController : ControllerBase
{
    private const int PageSize = 50;

    private readonly OpdsService _opds;
    private readonly BookService _books;
    private readonly SeriesService _series;

    public OpdsController(OpdsService opds, BookService books, SeriesService series)
    {
        _opds = opds;
        _books = books;
        _series = series;
    }

    // ---------------------------------------------------------------- Navigation

    [HttpGet("catalog")]
    public IActionResult Catalog()
    {
        var feed = new OpdsFeed("urn:comicserver:catalog", "Comic Server", $"{OpdsFeed.Root}/catalog", acquisition: false);
        Section(feed, "continue", "Continue reading", "Books you're part-way through", true);
        Section(feed, "recent", "Recently added", "The newest books", true);
        Section(feed, "want-to-read", "Want to read", "Books and series you marked", true);
        Section(feed, "favorites", "Favorites", "Books and series you hearted", true);
        Section(feed, "libraries", "Libraries", "Browse by library and series", false);
        Section(feed, "smart-lists", "Smart lists", "Your smart lists", false);
        Section(feed, "reading-lists", "Reading lists", "Your reading lists", false);
        return Feed(feed);
    }

    [HttpGet("search.xml")]
    public IActionResult SearchDescription()
    {
        return Content(OpdsFeed.SearchDescription(), "application/opensearchdescription+xml; charset=utf-8");
    }

    [HttpGet("libraries")]
    public async Task<IActionResult> Libraries([FromServices] LibraryService libraries)
    {
        var feed = new OpdsFeed("urn:comicserver:libraries", "Libraries", $"{OpdsFeed.Root}/libraries", acquisition: false);
        foreach (var library in await libraries.ListAsync())
        {
            feed.AddNavigation($"urn:uuid:{library.Id}", library.Name, $"{OpdsFeed.Root}/libraries/{library.Id}", OpdsFeed.NavigationType,
                updated: library.CreatedAt);
        }

        return Feed(feed);
    }

    /// <summary>A library's series, by name.</summary>
    [HttpGet("libraries/{id:guid}")]
    public async Task<IActionResult> Library(Guid id, [FromQuery] string after, [FromServices] LibraryService libraries)
    {
        var library = await libraries.GetAsync(id);
        var page = await _series.ListAsync(User.GetUserId(), id, SeriesSort.Name, false, after, PageSize);
        string self = $"{OpdsFeed.Root}/libraries/{id}";
        var feed = new OpdsFeed($"urn:uuid:{id}", library.Name, self, acquisition: false);
        foreach (var series in page.Items)
        {
            feed.AddSeries(series);
        }

        Next(feed, self, page.NextCursor);
        return Feed(feed);
    }

    [HttpGet("smart-lists")]
    public async Task<IActionResult> SmartLists([FromServices] SmartListService smartLists)
    {
        var feed = new OpdsFeed("urn:comicserver:smart-lists", "Smart lists", $"{OpdsFeed.Root}/smart-lists", acquisition: false);
        foreach (var list in await smartLists.ListAsync(User.GetUserId()))
        {
            feed.AddNavigation($"urn:uuid:{list.Id}", list.Name, $"{OpdsFeed.Root}/smart-lists/{list.Id}", OpdsFeed.AcquisitionType, list.Description);
        }

        return Feed(feed);
    }

    [HttpGet("reading-lists")]
    public async Task<IActionResult> ReadingLists([FromServices] ReadingListService readingLists)
    {
        var feed = new OpdsFeed("urn:comicserver:reading-lists", "Reading lists", $"{OpdsFeed.Root}/reading-lists", acquisition: false);
        foreach (var list in await readingLists.ListAsync(User.GetUserId(), null))
        {
            feed.AddNavigation($"urn:uuid:{list.Id}", list.Name, $"{OpdsFeed.Root}/reading-lists/{list.Id}", OpdsFeed.AcquisitionType,
                list.BookCount == 1 ? "1 book" : $"{list.BookCount} books", list.Cover?.BookId, list.UpdatedAt);
        }

        return Feed(feed);
    }

    // ---------------------------------------------------------------- Books

    /// <summary>A series' books in reading order.</summary>
    [HttpGet("series/{id:guid}")]
    public async Task<IActionResult> Series(Guid id, [FromQuery] string after)
    {
        var series = await _series.GetAsync(User.GetUserId(), id);
        var page = await _books.ListAsync(User.GetUserId(), null, id, BookSort.Number, false, after, PageSize);
        string self = $"{OpdsFeed.Root}/series/{id}";
        var feed = await BookFeed($"urn:uuid:{id}", series.Name, self, page.Items);
        Next(feed, self, page.NextCursor);
        return Feed(feed);
    }

    [HttpGet("recent")]
    public async Task<IActionResult> Recent([FromQuery] string after)
    {
        var page = await _books.ListAsync(User.GetUserId(), null, null, BookSort.Added, true, after, PageSize);
        string self = $"{OpdsFeed.Root}/recent";
        var feed = await BookFeed("urn:comicserver:recent", "Recently added", self, page.Items);
        Next(feed, self, page.NextCursor);
        return Feed(feed);
    }

    [HttpGet("continue")]
    public async Task<IActionResult> Continue()
    {
        var books = await _books.ContinueReadingAsync(User.GetUserId(), 50);
        return Feed(await BookFeed("urn:comicserver:continue", "Continue reading", $"{OpdsFeed.Root}/continue", books));
    }

    [HttpGet("want-to-read")]
    public async Task<IActionResult> WantToRead([FromServices] CollectionService collections)
    {
        var marked = await collections.ListAsync<Models.ModelsDal.WantToRead>(User.GetUserId());
        return Feed(await MarkedFeed("urn:comicserver:want-to-read", "Want to read", $"{OpdsFeed.Root}/want-to-read", marked));
    }

    [HttpGet("favorites")]
    public async Task<IActionResult> Favorites([FromServices] CollectionService collections)
    {
        var marked = await collections.ListAsync<Models.ModelsDal.Favorite>(User.GetUserId());
        return Feed(await MarkedFeed("urn:comicserver:favorites", "Favorites", $"{OpdsFeed.Root}/favorites", marked));
    }

    [HttpGet("smart-lists/{id:guid}")]
    public async Task<IActionResult> SmartList(Guid id, [FromQuery] string after, [FromServices] SmartListService smartLists)
    {
        var list = await smartLists.GetAsync(User.GetUserId(), id);
        var page = await smartLists.BooksAsync(User.GetUserId(), id, after, PageSize);
        string self = $"{OpdsFeed.Root}/smart-lists/{id}";
        var feed = await BookFeed($"urn:uuid:{id}", list.Name, self, page.Items.Select(x => x.Book).ToList());
        Next(feed, self, page.NextCursor);
        return Feed(feed);
    }

    [HttpGet("reading-lists/{id:guid}")]
    public async Task<IActionResult> ReadingList(Guid id, [FromServices] ReadingListService readingLists)
    {
        var list = await readingLists.GetAsync(User.GetUserId(), id);
        return Feed(await BookFeed($"urn:uuid:{id}", list.Name, $"{OpdsFeed.Root}/reading-lists/{id}", list.Books));
    }

    /// <summary>Search (OpenSearch): matching series first, then books.</summary>
    [HttpGet("search")]
    public async Task<IActionResult> Search([FromQuery] string q, [FromServices] SearchService search)
    {
        var result = string.IsNullOrWhiteSpace(q)
            ? new SearchResultDto { Series = [], Books = [] }
            : await search.SearchAsync(User.GetUserId(), q, PageSize);
        return Feed(await MarkedFeed("urn:comicserver:search", $"Search: {q}", $"{OpdsFeed.Root}/search?q={Uri.EscapeDataString(q ?? "")}",
            new MarkedItemsDto { Series = result.Series, Books = result.Books }));
    }

    // ---------------------------------------------------------------- Files

    [HttpGet("books/{id:guid}/thumbnail")]
    public Task<IActionResult> Thumbnail(Guid id)
    {
        return Cover(id, ThumbnailSize.Grid);
    }

    [HttpGet("books/{id:guid}/cover")]
    public Task<IActionResult> Cover(Guid id)
    {
        return Cover(id, ThumbnailSize.Detail);
    }

    /// <summary>The book's file (spec 8.4): EPUB, PDF and CBZ as they are; CBR and image folders packed into a CBZ on the fly.</summary>
    [HttpGet("books/{id:guid}/file")]
    public async Task<IActionResult> Download(Guid id)
    {
        if (!(await _opds.UserFlagsAsync(User.GetUserId())).CanDownload)
        {
            throw ApiException.Forbidden("Downloading isn't allowed for this account.");
        }

        var book = await _opds.FindFileAsync(id);
        string type = OpdsFeed.DownloadType(book.Kind);
        if (book.Kind is BookKind.Cbz or BookKind.Epub or BookKind.Pdf)
        {
            return PhysicalFile(book.Path, type, Path.GetFileName(book.Path), enableRangeProcessing: true);
        }

        // Packed while sending: no length known up front, and the zip writer writes synchronously
        string name = string.Concat((book.Title ?? "book").Split(Path.GetInvalidFileNameChars())) + ".cbz";
        Response.ContentType = type;
        Response.Headers[HeaderNames.ContentDisposition] = new ContentDispositionHeaderValue("attachment") { FileNameStar = name }.ToString();
        HttpContext.Features.Get<IHttpBodyControlFeature>().AllowSynchronousIO = true;
        await Task.Run(() => OpdsService.WriteCbz(book, Response.Body));
        return new EmptyResult();
    }

    /// <summary>
    /// Page streaming (PSE): one page, counted from 0. With "Count OPDS page views as progress" on, the page
    /// becomes the user's reading position (spec 8.5). The width hint is ignored: pages come as they are.
    /// </summary>
    [HttpGet("books/{id:guid}/pages/{index:int}")]
    public async Task<IActionResult> Page(Guid id, int index, [FromServices] ReaderService reader, [FromServices] ProgressService progress)
    {
        var (data, contentType, version) = await reader.ReadPageAsync(id, index + 1);
        if ((await _opds.UserFlagsAsync(User.GetUserId())).PageProgress)
        {
            await progress.SaveAsync(User.GetUserId(), null, id, new SaveProgressRequest { Page = index + 1 });
        }

        Response.Headers.Remove(HeaderNames.Pragma);
        Response.Headers.Remove(HeaderNames.Expires);
        Response.Headers.CacheControl = "private, max-age=86400";
        return File(data, contentType, lastModified: null, new EntityTagHeaderValue($"\"{version:x}-{index}\""));
    }

    // ---------------------------------------------------------------- Helpers

    private async Task<IActionResult> Cover(Guid id, ThumbnailSize size)
    {
        var cover = await _opds.CoverJpegAsync(id, size);
        if (cover == null)
        {
            return NotFound();
        }

        Response.Headers.Remove(HeaderNames.Pragma);
        Response.Headers.Remove(HeaderNames.Expires);
        Response.Headers.CacheControl = "private, max-age=86400";
        return File(cover.Value.Data, "image/jpeg", lastModified: null, new EntityTagHeaderValue($"\"{cover.Value.Version.Ticks:x}-{size}\""));
    }

    private static void Section(OpdsFeed feed, string path, string title, string content, bool books)
    {
        feed.AddNavigation($"urn:comicserver:{path}", title, $"{OpdsFeed.Root}/{path}", books ? OpdsFeed.AcquisitionType : OpdsFeed.NavigationType, content);
    }

    private async Task<OpdsFeed> BookFeed(string id, string title, string self, List<BookDto> books)
    {
        var feed = new OpdsFeed(id, title, self, acquisition: true);
        await AddBooks(feed, books);
        return feed;
    }

    /// <summary>Series (as places to go) and books together: Want to read, Favorites, search.</summary>
    private async Task<OpdsFeed> MarkedFeed(string id, string title, string self, MarkedItemsDto items)
    {
        var feed = new OpdsFeed(id, title, self, acquisition: true);
        foreach (var series in items.Series)
        {
            feed.AddSeries(series);
        }

        await AddBooks(feed, items.Books);
        return feed;
    }

    private async Task AddBooks(OpdsFeed feed, List<BookDto> books)
    {
        bool canDownload = (await _opds.UserFlagsAsync(User.GetUserId())).CanDownload;
        var extras = await _opds.ExtrasAsync(books.Select(x => x.Id));
        foreach (var book in books)
        {
            feed.AddBook(book, extras.GetValueOrDefault(book.Id), canDownload);
        }
    }

    private static void Next(OpdsFeed feed, string self, string cursor)
    {
        if (cursor != null)
        {
            feed.Next($"{self}?after={Uri.EscapeDataString(cursor)}");
        }
    }

    private ContentResult Feed(OpdsFeed feed)
    {
        return Content(feed.ToXml(), feed.Type + "; charset=utf-8");
    }
}
