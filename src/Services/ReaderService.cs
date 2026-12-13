using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text.Json;
using System.Threading.Tasks;
using ComicServer.Data;
using ComicServer.Media;
using ComicServer.Models;
using ComicServer.Models.ModelsDto;
using Hangfire;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace ComicServer.Services;

/// <summary>
/// Serves the pages of image-based books (CBZ, CBR, image folders, PDF) to the reader.
/// Pages are streamed straight from the file; PDF pages and the small pages for the reader's strip are made
/// once and cached on disk.
/// </summary>
public class ReaderService : ContextService
{
    private readonly AppDbContext _db;
    private readonly IMemoryCache _cache;
    private readonly IBackgroundJobClient _backgroundJobs;
    private readonly PanelModelService _panelModel;
    private readonly ILogger<ReaderService> _logger;
    private readonly string _pageCacheRoot;

    /// <summary>Books whose panels are queued or being found, for the admins' status (lost on a restart, which is fine).</summary>
    private static readonly ConcurrentDictionary<Guid, bool> PanelsQueued = new();

    public ReaderService(AppDbContext db, IMemoryCache cache, IBackgroundJobClient backgroundJobs, PanelModelService panelModel, ILogger<ReaderService> logger, IOptions<StorageSettings> storage)
    {
        _logger = logger;
        _db = db;
        _cache = cache;
        _backgroundJobs = backgroundJobs;
        _panelModel = panelModel;
        _pageCacheRoot = PageCacheRoot(storage.Value);
    }

    /// <summary>Rendered PDF pages and strip pages: config/pages/&lt;last 2 chars of id&gt;/&lt;id&gt;/&lt;version&gt;/&lt;page&gt;[-small].webp</summary>
    public static string PageCacheRoot(StorageSettings storage)
    {
        return Path.Combine(storage.ConfigPath, "pages");
    }

    public static string PageCacheFolder(string root, Guid bookId)
    {
        string id = bookId.ToString("N");
        return Path.Combine(root, id[^2..], id);
    }

    private record BookFile(Guid Id, string Path, BookKind Kind, int PageCount, DateTime FileModifiedAt, int[] PageDimensions)
    {
        /// <summary>Changes with the file; goes into page URLs so they can be cached for good.</summary>
        public long Version => (FileModifiedAt - DateTime.UnixEpoch).Ticks / 10;
    }

    /// <summary>The page list with sizes. Sizes are measured on the first open and stored on the book.</summary>
    public async Task<List<PageDto>> ListPagesAsync(Guid bookId)
    {
        var book = await FindAsync(bookId);
        int[] sizes = book.PageDimensions;

        if (sizes == null || sizes.Length != book.PageCount * 2)
        {
            sizes = await Task.Run(() => BookPages.MeasurePages(book.Path, book.Kind, PageNames(book)));
            if (sizes.Length != book.PageCount * 2)
            {
                // The file changed since the last scan; the next scan corrects the page count
                throw ApiException.Conflict("This book changed on disk. Scan the library, then try again.");
            }

            await _db.Books.Where(x => x.Id == bookId).ExecuteUpdateAsync(x => x.SetProperty(b => b.PageDimensions, sizes));
        }

        QueueStripPages(book);

        return Enumerable.Range(1, book.PageCount)
            .Select(n => new PageDto
            {
                Number = n,
                Width = sizes[(n - 1) * 2],
                Height = sizes[(n - 1) * 2 + 1],
                Url = $"/api/v1/books/{bookId}/pages/{n}?v={book.Version}",
                ThumbnailUrl = $"/api/v1/books/{bookId}/pages/{n}/thumbnail?v={book.Version}"
            })
            .ToList();
    }

    /// <summary>One page's image and the book's version (for caching).</summary>
    public async Task<(byte[] Data, string ContentType, long Version)> ReadPageAsync(Guid bookId, int number)
    {
        var book = await FindAsync(bookId);
        if (number < 1 || number > book.PageCount)
        {
            throw ApiException.NotFound("Page not found.");
        }

        if (book.Kind == BookKind.Pdf)
        {
            return (await RenderPdfPageAsync(book, number), "image/webp", book.Version);
        }

        var (data, contentType) = await Task.Run(() => BookPages.ReadPage(book.Path, book.Kind, PageNames(book), number));
        return (data, contentType, book.Version);
    }

    /// <summary>A page shrunk for the reader's page strip (WebP), made once and kept with the book's cached pages.</summary>
    public async Task<(byte[] Data, long Version)> ReadPageThumbnailAsync(Guid bookId, int number)
    {
        var book = await FindAsync(bookId);
        if (number < 1 || number > book.PageCount)
        {
            throw ApiException.NotFound("Page not found.");
        }

        return (await StripPageAsync(book, number), book.Version);
    }

    /// <summary>
    /// Makes all the book's small pages for the strip, so it shows at once when the reader's controls open.
    /// Queued when a book is opened; pages already made (or asked for by the reader meanwhile) are skipped.
    /// </summary>
    [Queue(JobService.LowPriorityQueue)]
    [AutomaticRetry(Attempts = 0)]
    public async Task MakeStripPagesAsync(Guid bookId)
    {
        var book = await FindAsync(bookId);
        if (book.Kind == BookKind.Pdf)
        {
            for (int number = 1; number <= book.PageCount; number++)
            {
                await StripPageAsync(book, number);
            }

            return;
        }

        // Archives are read once, front to back, instead of opened again for every page
        await Task.Run(() => BookPages.ReadPages(book.Path, book.Kind, PageNames(book),
            number => !File.Exists(CacheFile(book, StripPageName(number))),
            (number, page) =>
            {
                try
                {
                    Store(book, StripPageName(number), CoverImage.CreatePageThumbnail(page));
                }
                catch (InvalidDataException)
                {
                    // An undecodable page is skipped, not the rest of the book; the strip shows it empty
                }
            }));
    }

    /// <summary>Queues <see cref="MakeStripPagesAsync"/> unless the strip is done or already queued (books are reopened often).</summary>
    private void QueueStripPages(BookFile book)
    {
        if (File.Exists(CacheFile(book, StripPageName(book.PageCount))))
        {
            return;
        }

        QueueOnce(("strip", book.Id, book.Version), () => _backgroundJobs.Enqueue<ReaderService>(x => x.MakeStripPagesAsync(book.Id)));
    }

    /// <summary>Queues a book's background job unless it was queued in the last 30 minutes (books are reopened often).</summary>
    private void QueueOnce(object key, Action queue)
    {
        if (_cache.TryGetValue(key, out _))
        {
            return;
        }

        _cache.Set(key, true, new MemoryCacheEntryOptions { Size = 1, AbsoluteExpirationRelativeToNow = TimeSpan.FromMinutes(30) });
        queue();
    }

    /// <summary>The panels found in the book so far; queues finding them when they aren't all there yet.</summary>
    public async Task<BookPanelsDto> GetPanelsAsync(Guid bookId)
    {
        var book = await FindAsync(bookId);
        var (mode, _) = await PanelModeAsync();
        string file = CacheFile(book, PanelsName(mode));
        string partial = CacheFile(book, PartialPanelsName(mode));
        var panels = File.Exists(file) ? JsonSerializer.Deserialize<BookPanelsDto>(await File.ReadAllBytesAsync(file))
            : File.Exists(partial) ? JsonSerializer.Deserialize<BookPanelsDto>(await File.ReadAllBytesAsync(partial))
            : new BookPanelsDto();

        if (!panels.Complete)
        {
            // Someone is reading: its own job, ahead of any pre-scan of the admin's. Counted as finding only when
            // a job is really queued (not when it was queued a moment ago and has finished or failed since)
            QueueOnce(("panels", book.Id, book.Version, mode), () =>
            {
                PanelsQueued.TryAdd(book.Id, true);
                _backgroundJobs.Enqueue<ReaderService>(x => x.DetectPanelsAsync(book.Id));
            });
        }

        return panels;
    }

    /// <summary>
    /// Finds the panels on every page of the book (one pass through the file) and stores them with its cached pages.
    /// What is found so far is stored every few seconds, so the reader can start on the first pages meanwhile.
    /// </summary>
    [AutomaticRetry(Attempts = 0)]
    public async Task DetectPanelsAsync(Guid bookId)
    {
        try
        {
            await DetectBookPanelsAsync(await FindAsync(bookId));
        }
        finally
        {
            PanelsQueued.TryRemove(bookId, out _);
        }
    }

    private async Task DetectBookPanelsAsync(BookFile book)
    {
        var (mode, cpuUse) = await PanelModeAsync();
        var result = new BookPanelsDto();
        var lastStored = DateTime.UtcNow;

        // Stored as partial until all pages are done: only a whole result counts as found
        void StoreResult()
        {
            result.Pages.Sort((a, b) => a.Number.CompareTo(b.Number));
            Store(book, result.Complete ? PanelsName(mode) : PartialPanelsName(mode), JsonSerializer.SerializeToUtf8Bytes(result));
            lastStored = DateTime.UtcNow;
        }

        void Detect(int number, byte[] page)
        {
            PanelLayout found;
            try
            {
                found = DetectPage(page, mode, cpuUse);
            }
            catch (InvalidDataException)
            {
                // An undecodable page is read whole
                found = PanelLayout.None;
            }

            result.Pages.Add(new PagePanelsDto
            {
                Number = number,
                LeftToRight = found.LeftToRight.Select(ToDto).ToList(),
                RightToLeft = found.RightToLeft.Select(ToDto).ToList()
            });
            if ((DateTime.UtcNow - lastStored).TotalSeconds >= 2)
            {
                StoreResult();
            }
        }

        if (book.Kind == BookKind.Pdf)
        {
            for (int number = 1; number <= book.PageCount; number++)
            {
                Detect(number, await RenderPdfPageAsync(book, number));
            }
        }
        else
        {
            await Task.Run(() => BookPages.ReadPages(book.Path, book.Kind, PageNames(book), _ => true, Detect));
        }

        result.Complete = true;
        StoreResult();
        File.Delete(CacheFile(book, PartialPanelsName(mode)));
    }

    /// <summary>
    /// How far finding panels is for a book, a series (with the folders inside it) or a library, with the current
    /// setting; for a single book also how many of its pages have panels.
    /// </summary>
    public async Task<PanelStatusDto> PanelStatusAsync(PanelScopeRequest scope)
    {
        var books = await PanelBooksAsync(scope);
        var (mode, _) = await PanelModeAsync();
        var status = new PanelStatusDto { Books = books.Count };
        foreach (var book in books)
        {
            if (PanelsQueued.ContainsKey(book.Id))
            {
                status.Queued++;
            }
            else if (File.Exists(CacheFile(book, PanelsName(mode))))
            {
                status.Done++;
            }
        }

        if (scope.BookId != null && books.Count == 1 && status.Done == 1)
        {
            var found = JsonSerializer.Deserialize<BookPanelsDto>(await File.ReadAllBytesAsync(CacheFile(books[0], PanelsName(mode))));
            status.Pages = found.Pages.Count;
            status.PagesWithPanels = found.Pages.Count(x => x.LeftToRight.Count > 0);
        }

        return status;
    }

    /// <summary>
    /// An admin's pre-scan: finds the panels of the books not done yet (or of all of them again), one book after
    /// the other in a single low-priority job, so it never takes more than one book's worth of the processor.
    /// </summary>
    public async Task<PanelStatusDto> FindPanelsAsync(PanelScopeRequest scope)
    {
        var books = await PanelBooksAsync(scope);
        var (mode, _) = await PanelModeAsync();
        var queue = new List<Guid>();
        foreach (var book in books)
        {
            if (PanelsQueued.ContainsKey(book.Id))
            {
                continue;
            }

            string file = CacheFile(book, PanelsName(mode));
            if (scope.Again)
            {
                File.Delete(file);
                File.Delete(CacheFile(book, PartialPanelsName(mode)));
            }
            else if (File.Exists(file))
            {
                continue;
            }

            if (PanelsQueued.TryAdd(book.Id, true))
            {
                queue.Add(book.Id);
            }
        }

        if (queue.Count > 0)
        {
            _backgroundJobs.Enqueue<ReaderService>(JobService.LowPriorityQueue, x => x.DetectPanelsForAsync(queue));
        }

        return await PanelStatusAsync(scope);
    }

    /// <summary>The pre-scan job: each book in turn (unless read meanwhile); one that fails is logged and skipped.</summary>
    [AutomaticRetry(Attempts = 0)]
    public async Task DetectPanelsForAsync(List<Guid> bookIds)
    {
        foreach (var bookId in bookIds)
        {
            try
            {
                var (mode, _) = await PanelModeAsync();
                var book = await _db.Books.AsNoTracking().Where(x => x.Id == bookId)
                    .Select(x => new BookFile(x.Id, x.Path, x.Kind, x.PageCount, x.FileModifiedAt, x.PageDimensions))
                    .FirstOrDefaultAsync();
                if (book == null || File.Exists(CacheFile(book, PanelsName(mode))))
                {
                    PanelsQueued.TryRemove(bookId, out _);
                    continue;
                }

                await DetectPanelsAsync(bookId);
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Finding panels failed for book {BookId}", bookId);
            }
        }
    }

    /// <summary>Forgets every book's panels (Settings → Server): they are found again when read or pre-scanned.</summary>
    public void ForgetAllPanels()
    {
        if (!Directory.Exists(_pageCacheRoot))
        {
            return;
        }

        var options = new EnumerationOptions { RecurseSubdirectories = true, IgnoreInaccessible = true };
        foreach (string file in Directory.EnumerateFiles(_pageCacheRoot, "panels-*.json", options))
        {
            File.Delete(file);
        }
    }

    /// <summary>The image books of a book, a series (and the folders inside it) or a library; e-books have no panels.</summary>
    private async Task<List<BookFile>> PanelBooksAsync(PanelScopeRequest scope)
    {
        var query = _db.Books.AsNoTracking().Where(x => x.Kind != BookKind.Epub);
        if (scope.BookId != null)
        {
            query = query.Where(x => x.Id == scope.BookId);
        }
        else if (scope.SeriesId != null)
        {
            var seriesIds = new List<Guid> { scope.SeriesId.Value };
            var level = seriesIds;
            while (level.Count > 0)
            {
                var parents = level;
                level = await _db.Series.Where(x => x.ParentId != null && parents.Contains(x.ParentId.Value)).Select(x => x.Id).ToListAsync();
                seriesIds.AddRange(level);
            }

            query = query.Where(x => seriesIds.Contains(x.SeriesId));
        }
        else if (scope.LibraryId != null)
        {
            query = query.Where(x => x.LibraryId == scope.LibraryId);
        }
        else
        {
            throw ApiException.BadRequest("Pick a book, a series or a library.");
        }

        return await query
            .Select(x => new BookFile(x.Id, x.Path, x.Kind, x.PageCount, x.FileModifiedAt, x.PageDimensions))
            .ToListAsync();
    }

    private static PanelDto ToDto(PanelRect panel)
    {
        return new PanelDto { X = panel.X, Y = panel.Y, Width = panel.Width, Height = panel.Height };
    }

    /// <summary>
    /// The way panels are found now. The AI modes count as Basic until the model is downloaded (and its download is
    /// queued if it isn't on its way), so books read meanwhile are found again once it is there.
    /// </summary>
    private async Task<(PanelDetectionMode Mode, PanelCpuUse CpuUse)> PanelModeAsync()
    {
        var (mode, cpuUse) = await ServerService.PanelSettingsAsync(_db);
        if (mode == PanelDetectionMode.Basic || _panelModel.State == PanelModelState.Ready)
        {
            return (mode, cpuUse);
        }

        if (_panelModel.State is PanelModelState.NotDownloaded or PanelModelState.Failed)
        {
            QueueOnce("panel-model", () => _backgroundJobs.Enqueue<PanelModelService>(x => x.DownloadAsync()));
        }

        return (PanelDetectionMode.Basic, cpuUse);
    }

    /// <summary>One page's panels: along the gutters, by the AI model, or the model where the gutters give none (and the other way round).</summary>
    private PanelLayout DetectPage(byte[] page, PanelDetectionMode mode, PanelCpuUse cpuUse)
    {
        switch (mode)
        {
            case PanelDetectionMode.BasicThenModel:
                var byGutters = PanelDetector.Detect(page);
                return byGutters.LeftToRight.Count > 0 ? byGutters : _panelModel.Detect(page, cpuUse);
            case PanelDetectionMode.Model:
                var byModel = _panelModel.Detect(page, cpuUse);
                return byModel.LeftToRight.Count > 0 ? byModel : PanelDetector.Detect(page);
            default:
                return PanelDetector.Detect(page);
        }
    }

    /// <summary>
    /// Stored with the book's cached pages. The detector's version (and the way and model they were found with) is in
    /// the name, so a better detector or another setting finds them again.
    /// </summary>
    private static string PartialPanelsName(PanelDetectionMode mode)
    {
        return PanelsName(mode).Replace(".json", ".partial.json");
    }

    private static string PanelsName(PanelDetectionMode mode)
    {
        return mode == PanelDetectionMode.Basic
            ? $"panels-{PanelDetector.Version}.json"
            : $"panels-{PanelDetector.Version}-{mode}-{PanelModelService.ModelVersion}.json";
    }

    private static string StripPageName(int number)
    {
        return $"{number}-small.webp";
    }

    private Task<byte[]> StripPageAsync(BookFile book, int number)
    {
        return CachedAsync(book, StripPageName(number), async () =>
        {
            var page = book.Kind == BookKind.Pdf
                ? await RenderPdfPageAsync(book, number)
                : (await Task.Run(() => BookPages.ReadPage(book.Path, book.Kind, PageNames(book), number))).Data;
            return await Task.Run(() => CoverImage.CreatePageThumbnail(page));
        });
    }

    private async Task<BookFile> FindAsync(Guid bookId)
    {
        var book = await _db.Books.AsNoTracking()
                       .Where(x => x.Id == bookId)
                       .Select(x => new BookFile(x.Id, x.Path, x.Kind, x.PageCount, x.FileModifiedAt, x.PageDimensions))
                       .FirstOrDefaultAsync()
                   ?? throw ApiException.NotFound("Book not found.");

        if (book.Kind == BookKind.Epub)
        {
            throw ApiException.BadRequest("EPUB books are read with the e-book reader.");
        }

        return book;
    }

    /// <summary>
    /// Page names in reading order, kept in memory while a book is being read so a page request doesn't
    /// list and sort the whole archive again. The version in the key drops the list when the file changes.
    /// </summary>
    private List<string> PageNames(BookFile book)
    {
        return _cache.GetOrCreate(("pages", book.Id, book.Version), entry =>
        {
            entry.SlidingExpiration = TimeSpan.FromMinutes(30);
            entry.Size = 1;
            return BookPages.ListPages(book.Path, book.Kind);
        });
    }

    private Task<byte[]> RenderPdfPageAsync(BookFile book, int number)
    {
        return CachedAsync(book, $"{number}.webp", () => Task.Run(() => BookPages.ReadPage(book.Path, book.Kind, null, number).Data));
    }

    /// <summary>
    /// A file in the book's page cache (rendered PDF pages, small pages for the strip): read it when it's
    /// there, otherwise make and store it. Files belong to the book's version, so a changed book starts over.
    /// </summary>
    private async Task<byte[]> CachedAsync(BookFile book, string name, Func<Task<byte[]>> make)
    {
        string file = CacheFile(book, name);
        if (File.Exists(file))
        {
            return await File.ReadAllBytesAsync(file);
        }

        var data = await make();
        Store(book, name, data);
        return data;
    }

    private string CacheFile(BookFile book, string name)
    {
        return Path.Combine(PageCacheFolder(_pageCacheRoot, book.Id), book.Version.ToString(), name);
    }

    private void Store(BookFile book, string name, byte[] data)
    {
        string bookFolder = PageCacheFolder(_pageCacheRoot, book.Id);
        string versionFolder = Path.Combine(bookFolder, book.Version.ToString());

        // A new version of the file: what was cached for the old one is useless now
        if (!Directory.Exists(versionFolder) && Directory.Exists(bookFolder))
        {
            Directory.Delete(bookFolder, recursive: true);
        }

        // Via a temporary file, so a half-written page is never served
        Directory.CreateDirectory(versionFolder);
        string file = Path.Combine(versionFolder, name);
        string temp = $"{file}.{Guid.NewGuid():N}.tmp";
        File.WriteAllBytes(temp, data);
        File.Move(temp, file, overwrite: true);
    }
}
