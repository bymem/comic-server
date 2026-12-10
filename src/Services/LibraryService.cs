using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Linq.Expressions;
using System.Threading.Tasks;
using ComicServer.Data;
using ComicServer.Models;
using ComicServer.Models.ModelsDal;
using ComicServer.Models.ModelsDto;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace ComicServer.Services;

/// <summary>Library administration and the folder browser used to pick a library's folder.</summary>
public class LibraryService : ContextService
{
    private static readonly Expression<Func<Library, LibraryDto>> ToDtoExpression = x => new LibraryDto
    {
        Id = x.Id,
        Name = x.Name,
        Path = x.Path,
        Source = x.Source,
        Type = x.Type,
        ScanSchedule = x.ScanSchedule,
        ScanIntervalHours = x.ScanIntervalHours,
        ScanTimeOfDay = x.ScanTimeOfDay,
        ScanDayOfWeek = x.ScanDayOfWeek,
        IsWritable = x.IsWritable,
        CreatedAt = x.CreatedAt,
        LastScannedAt = x.LastScannedAt
    };

    private static readonly Func<Library, LibraryDto> ToDtoCompiled = ToDtoExpression.Compile();

    private readonly AppDbContext _db;
    private readonly ScanScheduleService _scanSchedule;
    private readonly ThumbnailService _thumbnails;
    private readonly string _mediaRoot;

    public LibraryService(AppDbContext db, ScanScheduleService scanSchedule, ThumbnailService thumbnails, IOptions<StorageSettings> storage)
    {
        _db = db;
        _scanSchedule = scanSchedule;
        _thumbnails = thumbnails;
        _mediaRoot = NormalizePath(storage.Value.MediaPath);
    }

    /// <summary>All libraries by name, with counts. Not paged: a server has a handful.</summary>
    public async Task<List<LibraryDto>> ListAsync()
    {
        var libraries = await _db.Libraries.AsNoTracking()
            .OrderBy(x => x.Name)
            .Select(ToDtoExpression)
            .ToListAsync();

        await FillCountsAsync(libraries);
        return libraries;
    }

    public async Task<LibraryDto> GetAsync(Guid id)
    {
        var library = await _db.Libraries.AsNoTracking()
                          .Where(x => x.Id == id)
                          .Select(ToDtoExpression)
                          .FirstOrDefaultAsync()
                      ?? throw ApiException.NotFound("Library not found.");

        await FillCountsAsync([library]);
        return library;
    }

    public async Task<LibraryDto> CreateAsync(CreateLibraryRequest request)
    {
        string path = NormalizePath(request.Path);
        EnsureUnderMediaRoot(path);

        if (!Directory.Exists(path))
        {
            throw ApiException.BadRequest($"The folder '{path}' doesn't exist.");
        }

        // Libraries may not overlap, or the same book would belong to two libraries
        var existingPaths = await _db.Libraries.Select(x => x.Path).ToListAsync();
        string overlapping = existingPaths.FirstOrDefault(x => x == path || IsUnder(path, x) || IsUnder(x, path));
        if (overlapping != null)
        {
            throw ApiException.Conflict($"The folder overlaps with an existing library ('{overlapping}').");
        }

        var library = new Library
        {
            Id = Guid.CreateVersion7(),
            Path = path,
            Source = request.Source,
            IsWritable = IsFolderWritable(path),
            CreatedAt = DateTime.UtcNow
        };
        ApplyEditableFields(library, request);

        _db.Libraries.Add(library);
        await _db.SaveChangesAsync();

        _scanSchedule.Sync(library);
        return ToDtoCompiled(library);
    }

    public async Task<LibraryDto> UpdateAsync(Guid id, UpdateLibraryRequest request)
    {
        var library = await _db.Libraries.FirstOrDefaultAsync(x => x.Id == id)
                      ?? throw ApiException.NotFound("Library not found.");

        ApplyEditableFields(library, request);
        await _db.SaveChangesAsync();

        _scanSchedule.Sync(library);
        return await GetAsync(id);
    }

    /// <summary>Removes the library from the server. Files on disk are never touched.</summary>
    public async Task DeleteAsync(Guid id)
    {
        var bookIds = await _db.Books.IgnoreQueryFilters().Where(x => x.LibraryId == id).Select(x => x.Id).ToListAsync();

        // Series, books and metadata go with it (cascade)
        int deleted = await _db.Libraries.Where(x => x.Id == id).ExecuteDeleteAsync();
        if (deleted == 0)
        {
            throw ApiException.NotFound("Library not found.");
        }

        _scanSchedule.Remove(id);
        _thumbnails.DeleteFiles(bookIds);
    }

    /// <summary>
    /// Lists the sub-folders of a folder under the media root (the media root itself when path is empty),
    /// so a library can be added from the phone without typing a path. Hidden folders are skipped.
    /// </summary>
    public FolderListDto ListFolders(string path)
    {
        string folder = string.IsNullOrWhiteSpace(path) ? _mediaRoot : NormalizePath(path);
        EnsureUnderMediaRoot(folder);

        if (!Directory.Exists(folder))
        {
            throw ApiException.NotFound($"The folder '{folder}' doesn't exist.");
        }

        var folders = new DirectoryInfo(folder)
            .EnumerateDirectories()
            .Where(x => !x.Name.StartsWith('.'))
            .OrderBy(x => x.Name, StringComparer.OrdinalIgnoreCase)
            .Select(x => new FolderDto { Name = x.Name, Path = x.FullName })
            .ToList();

        return new FolderListDto
        {
            Path = folder,
            ParentPath = folder == _mediaRoot ? null : Path.GetDirectoryName(folder),
            Folders = folders
        };
    }

    /// <summary>
    /// Whether the server can create files in the folder (media may be mounted read-only on purpose).
    /// Checked by actually writing a temporary file, since permissions alone don't show a read-only mount.
    /// </summary>
    public static bool IsFolderWritable(string path)
    {
        try
        {
            string testFile = Path.Combine(path, $".comicserver-write-test-{Guid.NewGuid():N}");
            using (new FileStream(testFile, FileMode.CreateNew, FileAccess.Write, FileShare.None, 1, FileOptions.DeleteOnClose))
            {
            }

            return true;
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException)
        {
            return false;
        }
    }

    /// <summary>Series/book counts and missing/error badges, in two grouped queries for all libraries at once.</summary>
    private async Task FillCountsAsync(List<LibraryDto> libraries)
    {
        var ids = libraries.Select(x => x.Id).ToList();

        // Visible books only (the global filters apply)
        var visible = await _db.Books
            .Where(x => ids.Contains(x.LibraryId))
            .GroupBy(x => x.LibraryId)
            .Select(g => new { LibraryId = g.Key, Books = g.Count(), Series = g.Where(b => b.Series.Kind == SeriesKind.Series).Select(b => b.SeriesId).Distinct().Count() })
            .ToDictionaryAsync(x => x.LibraryId);

        var issues = await _db.Books.IgnoreQueryFilters([AppDbContext.BookFilters.Ready])
            .Where(x => ids.Contains(x.LibraryId) && x.Status != BookStatus.Ready)
            .GroupBy(x => new { x.LibraryId, x.Status })
            .Select(g => new { g.Key.LibraryId, g.Key.Status, Count = g.Count() })
            .ToListAsync();

        foreach (var library in libraries)
        {
            if (visible.TryGetValue(library.Id, out var counts))
            {
                library.BookCount = counts.Books;
                library.SeriesCount = counts.Series;
            }

            library.MissingCount = issues.Where(x => x.LibraryId == library.Id && x.Status == BookStatus.Missing).Sum(x => x.Count);
            library.ErrorCount = issues.Where(x => x.LibraryId == library.Id && x.Status == BookStatus.Error).Sum(x => x.Count);
        }
    }

    private static void ApplyEditableFields(Library library, UpdateLibraryRequest request)
    {
        library.Name = request.Name.Trim();
        library.Type = request.Type;
        library.ScanSchedule = request.ScanSchedule;
        library.ScanIntervalHours = request.ScanIntervalHours;
        library.ScanTimeOfDay = request.ScanTimeOfDay;
        library.ScanDayOfWeek = request.ScanDayOfWeek;
    }

    private void EnsureUnderMediaRoot(string path)
    {
        if (path != _mediaRoot && !IsUnder(path, _mediaRoot))
        {
            throw ApiException.BadRequest($"Library folders must be inside '{_mediaRoot}'.");
        }
    }

    /// <summary>Absolute path without "..", duplicate or trailing slashes.</summary>
    private static string NormalizePath(string path)
    {
        string full = Path.GetFullPath(path);
        return full.Length > 1 ? full.TrimEnd(Path.DirectorySeparatorChar) : full;
    }

    /// <summary>True when path is strictly inside parent.</summary>
    private static bool IsUnder(string path, string parent)
    {
        string prefix = parent.EndsWith(Path.DirectorySeparatorChar) ? parent : parent + Path.DirectorySeparatorChar;
        return path.StartsWith(prefix, StringComparison.Ordinal);
    }
}
