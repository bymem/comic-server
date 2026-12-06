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
        public string SeriesPath { get; init; }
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
                Id = x.Id, SizeBytes = x.SizeBytes, FileModifiedAt = x.FileModifiedAt, Status = x.Status
            }, cancellationToken);

        var removedPaths = (await _db.RemovedBooks.AsNoTracking()
                .Where(x => x.LibraryId == library.Id)
                .Select(x => x.Path)
                .ToListAsync(cancellationToken))
            .ToHashSet();

        var seriesIds = await EnsureSeriesAsync(library, found, cancellationToken);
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
                ? NewBook(library, book, seriesIds[book.SeriesPath])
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

        // Series whose folder has no books left at all (not even missing ones) go away
        await _db.Series.IgnoreQueryFilters()
            .Where(x => x.LibraryId == library.Id && !x.Books.Any())
            .ExecuteDeleteAsync(cancellationToken);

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
            var images = folder.Exists ? ListImages(folder) : new List<FileInfo>();
            if (images.Count == 0)
            {
                book.Status = BookStatus.Missing;
            }
            else
            {
                ApplyFileInfo(book, BookKind.ImageFolder, images.Sum(x => x.Length), NewestWrite(images), images.Count);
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

    /// <summary>Files source: every book file; its folder is its series (the root too, if it has books directly).</summary>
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
                    SeriesPath = folder.FullName,
                    Kind = kind.Value,
                    SizeBytes = file.Length,
                    ModifiedAt = TruncateToMicroseconds(file.LastWriteTimeUtc)
                });
            }
        }

        return books;
    }

    /// <summary>
    /// Image folders source: root / series / issue / images. Only folders at the issue level that directly
    /// contain images are books; images anywhere else (root, series folder, deeper) are skipped and counted.
    /// </summary>
    private static List<FoundBook> FindImageFolderBooks(string root, ScanSummary summary, CancellationToken cancellationToken)
    {
        var books = new List<FoundBook>();
        foreach (var (folder, depth, files) in WalkFolders(root, cancellationToken))
        {
            var images = files.Where(x => MediaFormats.IsImage(x.Name)).ToList();
            if (images.Count == 0)
            {
                continue;
            }

            if (depth != 2)
            {
                summary.SkippedFolders++;
                continue;
            }

            books.Add(new FoundBook
            {
                Path = folder.FullName,
                SeriesPath = folder.Parent.FullName,
                Kind = BookKind.ImageFolder,
                SizeBytes = images.Sum(x => x.Length),
                ModifiedAt = NewestWrite(images),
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

    private static List<FileInfo> ListImages(DirectoryInfo folder)
    {
        return folder.EnumerateFiles()
            .Where(x => !MediaFormats.IsIgnored(x.Name) && MediaFormats.IsImage(x.Name))
            .ToList();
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

    /// <summary>Creates the series rows for new series folders; returns series path → id for all found books.</summary>
    private async Task<Dictionary<string, Guid>> EnsureSeriesAsync(Library library, List<FoundBook> found, CancellationToken cancellationToken)
    {
        var seriesIds = await _db.Series.AsNoTracking()
            .Where(x => x.LibraryId == library.Id)
            .ToDictionaryAsync(x => x.Path, x => x.Id, cancellationToken);

        var now = DateTime.UtcNow;
        foreach (string path in found.Select(x => x.SeriesPath).Distinct().Where(x => !seriesIds.ContainsKey(x)))
        {
            string name = Path.GetFileName(path);
            var series = new Series
            {
                Id = Guid.CreateVersion7(),
                LibraryId = library.Id,
                Name = name,
                SortName = name,
                Path = path,
                CreatedAt = now,
                UpdatedAt = now
            };
            _db.Series.Add(series);
            seriesIds[path] = series.Id;
        }

        await _db.SaveChangesAsync(cancellationToken);
        _db.ChangeTracker.Clear();
        return seriesIds;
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
                metadata = BookFileReader.FromName(book.Path, BookKind.ImageFolder);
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
