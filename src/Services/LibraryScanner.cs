using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using ComicServer.Data;
using ComicServer.Media;
using ComicServer.Models;
using ComicServer.Models.ModelsDal;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace ComicServer.Services;

/// <summary>Thrown when a scan must stop without changing anything (e.g. the library folder is unreachable).</summary>
public class ScanAbortedException : Exception
{
    public ScanAbortedException(string message) : base(message)
    {
    }
}

/// <summary>
/// Brings the database in line with a library's folder (spec Part 3):
/// 1. walk the folder and list the books on disk (size + modified time only, no files opened);
/// 2. compare with the database by path: new → add, changed → re-read, gone → Missing, back → restored;
/// 3. open only the new/changed files to read page count and metadata.
/// One unreadable file never stops the scan; it is stored with status Error.
/// </summary>
public class LibraryScanner : ContextService
{
    // Changes are saved (and progress reported) every this many books
    private const int BatchSize = 50;

    private readonly AppDbContext _db;
    private readonly ILogger<LibraryScanner> _logger;

    /// <summary>Admin age ratings of the library's series (series id → minimum age), read before books are.</summary>
    private Dictionary<Guid, int> _seriesAges = new();

    public LibraryScanner(AppDbContext db, ILogger<LibraryScanner> logger)
    {
        _db = db;
        _logger = logger;
    }

    /// <summary>A book found on disk.</summary>
    private sealed class FoundBook
    {
        public string Path { get; init; }

        /// <summary>The folder the book sits in (an image folder book: the folder above it).</summary>
        public string Folder { get; init; }
        public BookKind Kind { get; init; }
        public long SizeBytes { get; init; }
        public DateTime ModifiedAt { get; init; }

        /// <summary>Image folders only: the number of images (known without opening anything).</summary>
        public int PageCount { get; init; }
    }

    /// <summary>The scan-relevant columns of a book already in the database.</summary>
    private sealed class KnownBook
    {
        public Guid Id { get; init; }
        public long SizeBytes { get; init; }
        public DateTime FileModifiedAt { get; init; }
        public BookStatus Status { get; init; }
        public Guid SeriesId { get; init; }
    }

    /// <summary>A series row the folders call for (see PlanSeries).</summary>
    private sealed class PlannedSeries
    {
        public string Path { get; init; }
        public string Name { get; init; }
        public SeriesKind Kind { get; init; }

        /// <summary>The Parent folder above, null in the library's top folder.</summary>
        public string ParentPath { get; init; }
    }

    /// <param name="reportProgress">Called with (percent, message) while the scan runs.</param>
    public async Task<ScanSummary> ScanAsync(Library library, Func<int, string, Task> reportProgress, CancellationToken cancellationToken)
    {
        var stopwatch = Stopwatch.StartNew();
        var summary = new ScanSummary();

        // ---- 1. What is on disk
        await reportProgress(0, "Looking for books");
        await EnsureRootReachableAsync(library);

        var found = library.Source == LibrarySource.Files
            ? FindFileBooks(library.Path, cancellationToken)
            : FindImageFolderBooks(library.Path, summary, cancellationToken);

        // ---- 2. Compare with the database (all books, including hidden ones)
        var known = await _db.Books.IgnoreQueryFilters().AsNoTracking()
            .Where(x => x.LibraryId == library.Id)
            .ToDictionaryAsync(x => x.Path, x => new KnownBook
            {
                Id = x.Id, SizeBytes = x.SizeBytes, FileModifiedAt = x.FileModifiedAt, Status = x.Status, SeriesId = x.SeriesId
            }, cancellationToken);

        var removedPaths = (await _db.RemovedBooks.AsNoTracking()
                .Where(x => x.LibraryId == library.Id)
                .Select(x => x.Path)
                .ToListAsync(cancellationToken))
            .ToHashSet();

        var (planned, seriesOf) = PlanSeries(library.Path, found);
        var seriesIds = await EnsureSeriesAsync(library, planned, cancellationToken);
        await MoveBooksAsync(found, known, seriesOf, seriesIds, cancellationToken);
        await LoadSeriesAgesAsync(library.Id, cancellationToken);

        var toRead = new List<(FoundBook Book, Guid? ExistingId)>();
        foreach (var book in found.Where(x => !removedPaths.Contains(x.Path)))
        {
            if (!known.TryGetValue(book.Path, out var existing))
            {
                toRead.Add((book, null));
            }
            else if (existing.Status == BookStatus.Missing)
            {
                // Back on disk: re-read it, the file may have changed while it was gone
                summary.Restored++;
                toRead.Add((book, existing.Id));
            }
            else if (existing.SizeBytes != book.SizeBytes || existing.FileModifiedAt != book.ModifiedAt)
            {
                summary.Updated++;
                toRead.Add((book, existing.Id));
            }

            // Unchanged books aren't touched at all (and a book in Error stays so until its file changes)
        }

        var foundPaths = found.Select(x => x.Path).ToHashSet();
        var missingIds = known
            .Where(x => x.Value.Status != BookStatus.Missing && !foundPaths.Contains(x.Key))
            .Select(x => x.Value.Id)
            .ToList();

        if (missingIds.Count > 0)
        {
            summary.Missing = missingIds.Count;
            await _db.Books.IgnoreQueryFilters()
                .Where(x => missingIds.Contains(x.Id))
                .ExecuteUpdateAsync(x => x
                    .SetProperty(b => b.Status, BookStatus.Missing)
                    .SetProperty(b => b.UpdatedAt, DateTime.UtcNow), cancellationToken);
        }

        // ---- 3. Open only new and changed books
        for (int i = 0; i < toRead.Count; i++)
        {
            cancellationToken.ThrowIfCancellationRequested();
            var (book, existingId) = toRead[i];

            var entity = existingId == null
                ? NewBook(library, book, seriesIds[seriesOf[book.Path]])
                : await LoadForUpdateAsync(existingId.Value, cancellationToken);

            if (existingId == null)
            {
                summary.Added++;
            }

            ApplyFileInfo(entity, book.Kind, book.SizeBytes, book.ModifiedAt, book.PageCount);
            if (entity.Status == BookStatus.Error)
            {
                summary.Errors++;
            }

            if ((i + 1) % BatchSize == 0 || i == toRead.Count - 1)
            {
                await _db.SaveChangesAsync(cancellationToken);
                _db.ChangeTracker.Clear();
                await reportProgress((i + 1) * 100 / toRead.Count, $"Reading books ({i + 1} of {toRead.Count})");
            }
        }

        await NameOneShotsAsync(library.Id, cancellationToken);

        // Series with no books left at all (not even missing ones) and no series inside go away; repeated,
        // so a parent whose last child just went goes too (one round per folder level)
        int deleted;
        do
        {
            deleted = await _db.Series.IgnoreQueryFilters()
                .Where(x => x.LibraryId == library.Id && !x.Books.Any() && !x.Children.Any())
                .ExecuteDeleteAsync(cancellationToken);
        }
        while (deleted > 0);

        // Safety net for overrides changed while the scan ran
        await AgeRatings.ApplyAsync(_db, library.Id, null, cancellationToken);

        summary.DurationSeconds = Math.Round(stopwatch.Elapsed.TotalSeconds, 1);
        return summary;
    }

    /// <summary>"Rescan this file" from the Problems list: re-reads one book now, whatever its size/date.</summary>
    public async Task RescanBookAsync(Guid bookId, CancellationToken cancellationToken)
    {
        var book = await LoadForUpdateAsync(bookId, cancellationToken)
                   ?? throw ApiException.NotFound("Book not found.");
        await LoadSeriesAgesAsync(book.LibraryId, cancellationToken);

        if (book.Kind == BookKind.ImageFolder)
        {
            var folder = new DirectoryInfo(book.Path);
            var files = folder.Exists ? folder.EnumerateFiles().ToList() : new List<FileInfo>();
            var images = ListImages(files);
            var tracked = Tracked(images, files);
            if (images.Count == 0)
            {
                book.Status = BookStatus.Missing;
            }
            else
            {
                ApplyFileInfo(book, BookKind.ImageFolder, tracked.Sum(x => x.Length), NewestWrite(tracked), images.Count);
            }
        }
        else
        {
            var file = new FileInfo(book.Path);
            if (!file.Exists)
            {
                book.Status = BookStatus.Missing;
            }
            else
            {
                var kind = MediaFormats.KindFromExtension(file.Name) ?? book.Kind;
                ApplyFileInfo(book, kind, file.Length, TruncateToMicroseconds(file.LastWriteTimeUtc), 0);
            }
        }

        book.UpdatedAt = DateTime.UtcNow;
        await _db.SaveChangesAsync(cancellationToken);
    }

    private async Task LoadSeriesAgesAsync(Guid libraryId, CancellationToken cancellationToken)
    {
        _seriesAges = await _db.Series.IgnoreQueryFilters()
            .Where(x => x.LibraryId == libraryId && x.AgeRatingOverride != null)
            .ToDictionaryAsync(x => x.Id, x => x.AgeRatingOverride.Value, cancellationToken);
    }

    // ---------------------------------------------------------------- Disk

    /// <summary>
    /// Aborts instead of marking every book missing when the folder is gone — or empty while the library
    /// has books, which is what an unmounted NAS share looks like (the mount point exists but is empty).
    /// </summary>
    private async Task EnsureRootReachableAsync(Library library)
    {
        if (!Directory.Exists(library.Path))
        {
            throw new ScanAbortedException($"The library folder '{library.Path}' can't be reached. Nothing was changed.");
        }

        bool isEmpty = !Directory.EnumerateFileSystemEntries(library.Path).Any();
        if (isEmpty && await _db.Books.IgnoreQueryFilters().AnyAsync(x => x.LibraryId == library.Id && x.Status != BookStatus.Missing))
        {
            throw new ScanAbortedException($"The library folder '{library.Path}' is empty — is the drive mounted? Nothing was changed.");
        }
    }

    /// <summary>Files source: every book file, in its folder.</summary>
    private static List<FoundBook> FindFileBooks(string root, CancellationToken cancellationToken)
    {
        var books = new List<FoundBook>();
        foreach (var (folder, _, files) in WalkFolders(root, cancellationToken))
        {
            foreach (var file in files)
            {
                var kind = MediaFormats.KindFromExtension(file.Name);
                if (kind == null)
                {
                    continue;
                }

                books.Add(new FoundBook
                {
                    Path = file.FullName,
                    Folder = folder.FullName,
                    Kind = kind.Value,
                    SizeBytes = file.Length,
                    ModifiedAt = TruncateToMicroseconds(file.LastWriteTimeUtc)
                });
            }
        }

        return books;
    }

    /// <summary>
    /// Image folders source: a folder that directly contains images is a book, in the folder above it (like a
    /// file in its folder). Images in the top folder itself, and folders inside a book, are skipped and counted.
    /// </summary>
    private static List<FoundBook> FindImageFolderBooks(string root, ScanSummary summary, CancellationToken cancellationToken)
    {
        var books = new List<FoundBook>();
        // Book folders so far: a folder below one is part of that book, not a book (parents come before their folders)
        var bookPaths = new HashSet<string>();
        foreach (var (folder, depth, files) in WalkFolders(root, cancellationToken))
        {
            var images = files.Where(x => MediaFormats.IsImage(x.Name)).ToList();
            if (images.Count == 0)
            {
                continue;
            }

            bool insideBook = false;
            for (var above = folder.Parent; above != null && !insideBook; above = above.Parent)
            {
                insideBook = bookPaths.Contains(above.FullName);
            }

            if (depth == 0 || insideBook)
            {
                summary.SkippedFolders++;
                continue;
            }

            bookPaths.Add(folder.FullName);
            var tracked = Tracked(images, files);
            books.Add(new FoundBook
            {
                Path = folder.FullName,
                Folder = folder.Parent.FullName,
                Kind = BookKind.ImageFolder,
                SizeBytes = tracked.Sum(x => x.Length),
                ModifiedAt = NewestWrite(tracked),
                PageCount = images.Count
            });
        }

        return books;
    }

    /// <summary>Every non-ignored folder under root (root = depth 0) with its non-ignored files.</summary>
    private static IEnumerable<(DirectoryInfo Folder, int Depth, List<FileInfo> Files)> WalkFolders(string root, CancellationToken cancellationToken)
    {
        var pending = new Stack<(DirectoryInfo, int)>();
        pending.Push((new DirectoryInfo(root), 0));

        while (pending.Count > 0)
        {
            cancellationToken.ThrowIfCancellationRequested();
            var (folder, depth) = pending.Pop();

            var files = new List<FileInfo>();
            foreach (var entry in folder.EnumerateFileSystemInfos())
            {
                if (MediaFormats.IsIgnored(entry.Name))
                {
                    continue;
                }

                if (entry is DirectoryInfo subFolder)
                {
                    pending.Push((subFolder, depth + 1));
                }
                else if (entry is FileInfo file)
                {
                    files.Add(file);
                }
            }

            yield return (folder, depth, files);
        }
    }

    private static List<FileInfo> ListImages(List<FileInfo> files)
    {
        return files
            .Where(x => !MediaFormats.IsIgnored(x.Name) && MediaFormats.IsImage(x.Name))
            .ToList();
    }

    /// <summary>
    /// The files whose size and time tell if a folder book changed: its images plus a ComicInfo.xml,
    /// so adding or editing one makes the next scan read the book again.
    /// </summary>
    private static List<FileInfo> Tracked(List<FileInfo> images, IEnumerable<FileInfo> files)
    {
        return images.Concat(files.Where(x => BookFileReader.IsComicInfo(x.Name))).ToList();
    }

    private static DateTime NewestWrite(List<FileInfo> files)
    {
        return TruncateToMicroseconds(files.Max(x => x.LastWriteTimeUtc));
    }

    /// <summary>
    /// Postgres stores timestamps with microsecond precision; .NET has 100 ns ticks. Without truncating,
    /// a stored time never equals the file's time again and every scan would re-read every book.
    /// </summary>
    private static DateTime TruncateToMicroseconds(DateTime value)
    {
        return new DateTime(value.Ticks - value.Ticks % 10, DateTimeKind.Utc);
    }

    // ---------------------------------------------------------------- Database

    /// <summary>True when `path` is `folder` itself or anywhere below it.</summary>
    private static bool IsInside(string path, string folder)
    {
        return path == folder || path.StartsWith(folder + System.IO.Path.DirectorySeparatorChar, StringComparison.Ordinal);
    }

    // ---------------------------------------------------------------- Folders → series

    /// <summary>
    /// The folder rules: a book in the top folder is a one-shot; a folder with books and no folders of books
    /// inside is a series; a folder with folders of books inside is a Parent (shown like a library), and its own
    /// loose books are one-shots in it. Returns the series rows needed and, per book path, its series path.
    /// </summary>
    private static (List<PlannedSeries> Planned, Dictionary<string, string> SeriesOf) PlanSeries(string root, List<FoundBook> found)
    {
        // The top folder's own entries may carry a trailing separator ("/comics/"); compare without it
        string Trim(string path) => System.IO.Path.TrimEndingDirectorySeparator(path);
        root = Trim(new DirectoryInfo(root).FullName);
        string ParentOf(string folder)
        {
            string parent = System.IO.Path.GetDirectoryName(folder);
            return parent == root ? null : parent;
        }

        // Every folder below the top that holds books, directly or deeper
        var folders = new HashSet<string>();
        foreach (string folder in found.Select(x => Trim(x.Folder)).Distinct())
        {
            for (string at = folder; at != null && at != root && IsInside(at, root); at = ParentOf(at))
            {
                if (!folders.Add(at))
                {
                    break;
                }
            }
        }

        var parents = folders.Select(ParentOf).Where(x => x != null).ToHashSet();
        var planned = folders.Select(folder => new PlannedSeries
        {
            Path = folder,
            Name = System.IO.Path.GetFileName(folder),
            Kind = parents.Contains(folder) ? SeriesKind.Parent : SeriesKind.Series,
            ParentPath = ParentOf(folder)
        }).ToList();

        var seriesOf = new Dictionary<string, string>();
        foreach (var book in found)
        {
            string folder = Trim(book.Folder);
            bool loose = folder == root || parents.Contains(folder);
            if (!loose)
            {
                seriesOf[book.Path] = folder;
                continue;
            }

            // A one-shot: its own row at the book's path, named after the file (without the extension) until
            // NameOneShotsAsync names it after its book
            seriesOf[book.Path] = book.Path;
            planned.Add(new PlannedSeries
            {
                Path = book.Path,
                Name = book.Kind == BookKind.ImageFolder ? System.IO.Path.GetFileName(book.Path) : System.IO.Path.GetFileNameWithoutExtension(book.Path),
                Kind = SeriesKind.OneShot,
                ParentPath = folder == root ? null : folder
            });
        }

        return (planned, seriesOf);
    }

    /// <summary>
    /// Creates the planned series that are new and brings existing ones in line (kind, parent: a folder can
    /// gain or lose folders inside it); returns series path → id. Rows no longer planned are left for the
    /// clean-up at the end (they may still hold missing books).
    /// </summary>
    private async Task<Dictionary<string, Guid>> EnsureSeriesAsync(Library library, List<PlannedSeries> planned, CancellationToken cancellationToken)
    {
        var existing = await _db.Series.IgnoreQueryFilters()
            .Where(x => x.LibraryId == library.Id)
            .ToDictionaryAsync(x => x.Path, cancellationToken);

        var now = DateTime.UtcNow;
        foreach (var plan in planned.Where(x => !existing.ContainsKey(x.Path)))
        {
            var series = new Series
            {
                Id = Guid.CreateVersion7(),
                LibraryId = library.Id,
                Kind = plan.Kind,
                Name = plan.Name,
                SortName = plan.Name,
                Path = plan.Path,
                CreatedAt = now,
                UpdatedAt = now
            };
            _db.Series.Add(series);
            existing[plan.Path] = series;
        }

        // Links last, when every row has its id
        foreach (var plan in planned)
        {
            var series = existing[plan.Path];
            Guid? parentId = plan.ParentPath == null ? null : existing[plan.ParentPath].Id;
            if (series.Kind != plan.Kind || series.ParentId != parentId)
            {
                series.Kind = plan.Kind;
                series.ParentId = parentId;
                series.UpdatedAt = now;
            }
        }

        await _db.SaveChangesAsync(cancellationToken);
        _db.ChangeTracker.Clear();
        return existing.ToDictionary(x => x.Key, x => x.Value.Id);
    }

    /// <summary>
    /// A one-shot is named after its book: the title inside the file, else the series inside the file with
    /// its number ("Batman 5"), else the file name made readable. Run on every scan from the stored metadata,
    /// so names follow without opening unchanged files again.
    /// </summary>
    private async Task NameOneShotsAsync(Guid libraryId, CancellationToken cancellationToken)
    {
        var oneShots = await _db.Series.IgnoreQueryFilters().AsNoTracking()
            .Where(x => x.LibraryId == libraryId && x.Kind == SeriesKind.OneShot)
            .Select(x => new
            {
                x.Id,
                x.Name,
                x.Path,
                Book = x.Books.Select(b => new { b.Kind, b.Metadata.Title, b.Metadata.FileSeries, b.Metadata.Number }).FirstOrDefault()
            })
            .ToListAsync(cancellationToken);

        var now = DateTime.UtcNow;
        foreach (var oneShot in oneShots.Where(x => x.Book != null))
        {
            string name = OneShotName(oneShot.Path, oneShot.Book.Kind, oneShot.Book.Title, oneShot.Book.FileSeries, oneShot.Book.Number);
            if (name != oneShot.Name)
            {
                await _db.Series.IgnoreQueryFilters()
                    .Where(x => x.Id == oneShot.Id)
                    .ExecuteUpdateAsync(x => x
                        .SetProperty(s => s.Name, name)
                        .SetProperty(s => s.SortName, name)
                        .SetProperty(s => s.UpdatedAt, now), cancellationToken);
            }
        }
    }

    private static string OneShotName(string path, BookKind kind, string title, string fileSeries, string number)
    {
        string fileName = kind == BookKind.ImageFolder ? System.IO.Path.GetFileName(path) : System.IO.Path.GetFileNameWithoutExtension(path);

        // A title equal to the file name is the reader's fallback, not one from the file
        if (!BookFileReader.IsPlaceholderTitle(title) && title != fileName)
        {
            return title.Trim();
        }

        if (!string.IsNullOrWhiteSpace(fileSeries))
        {
            return number == null ? fileSeries.Trim() : $"{fileSeries.Trim()} {number}";
        }

        return BookFileReader.TidyName(fileName);
    }

    /// <summary>Known books whose series changed (e.g. a loose book that was in the old catch-all top-folder series) move to it.</summary>
    private async Task MoveBooksAsync(List<FoundBook> found, Dictionary<string, KnownBook> known, Dictionary<string, string> seriesOf,
        Dictionary<string, Guid> seriesIds, CancellationToken cancellationToken)
    {
        var moves = found
            .Where(x => known.TryGetValue(x.Path, out var book) && book.SeriesId != seriesIds[seriesOf[x.Path]])
            .GroupBy(x => seriesIds[seriesOf[x.Path]], x => known[x.Path].Id);
        foreach (var move in moves)
        {
            var ids = move.ToList();
            await _db.Books.IgnoreQueryFilters()
                .Where(x => ids.Contains(x.Id))
                .ExecuteUpdateAsync(x => x.SetProperty(b => b.SeriesId, move.Key), cancellationToken);
        }
    }

    private Book NewBook(Library library, FoundBook found, Guid seriesId)
    {
        var now = DateTime.UtcNow;
        var book = new Book
        {
            Id = Guid.CreateVersion7(),
            LibraryId = library.Id,
            SeriesId = seriesId,
            Path = found.Path,
            CreatedAt = now,
            UpdatedAt = now
        };
        _db.Books.Add(book);
        return book;
    }

    private async Task<Book> LoadForUpdateAsync(Guid bookId, CancellationToken cancellationToken)
    {
        return await _db.Books.IgnoreQueryFilters()
            .Include(x => x.Metadata)
            .FirstOrDefaultAsync(x => x.Id == bookId, cancellationToken);
    }

    /// <summary>Opens the file (image folders: just the folder name) and stores what it holds; Error status when unreadable.</summary>
    private void ApplyFileInfo(Book book, BookKind kind, long sizeBytes, DateTime modifiedAt, int imageFolderPageCount)
    {
        book.SizeBytes = sizeBytes;
        book.FileModifiedAt = modifiedAt;
        book.UpdatedAt = DateTime.UtcNow;

        // New or changed content: the thumbnail job makes a new cover, the reader measures the pages again
        book.ThumbnailGeneratedAt = null;
        book.PageDimensions = null;

        BookMetadata metadata;
        try
        {
            if (kind == BookKind.ImageFolder)
            {
                book.Kind = BookKind.ImageFolder;
                book.PageCount = imageFolderPageCount;
                metadata = BookFileReader.FromFolder(book.Path);
            }
            else
            {
                var info = BookFileReader.ReadFile(book.Path, kind);
                book.Kind = info.Kind;
                book.PageCount = info.PageCount;
                metadata = info.Metadata;
            }

            book.Status = BookStatus.Ready;
            book.ErrorMessage = null;
        }
        catch (Exception e) when (e is not OperationCanceledException)
        {
            _logger.LogInformation("Can't read {Path}: {Message}", book.Path, e.Message);
            book.Kind = kind;
            book.PageCount = 0;
            book.Status = BookStatus.Error;
            book.ErrorMessage = e.Message;
            metadata = BookFileReader.FromName(book.Path, kind);
        }

        // The series' admin rating wins over the file's
        book.FileMinimumAge = AgeRatings.ToAge(metadata.AgeRating);
        book.MinimumAge = _seriesAges.TryGetValue(book.SeriesId, out int seriesAge) ? seriesAge : book.FileMinimumAge;

        // Replace the old metadata row by copying the new values into it (same primary key)
        if (book.Metadata == null)
        {
            metadata.BookId = book.Id;
            book.Metadata = metadata;
        }
        else
        {
            metadata.BookId = book.Id;
            _db.Entry(book.Metadata).CurrentValues.SetValues(metadata);
        }
    }
}
