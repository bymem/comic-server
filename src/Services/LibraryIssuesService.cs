using System;
using System.Buffers.Text;
using System.Linq;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using ComicServer.Data;
using ComicServer.Models;
using ComicServer.Models.ModelsDto;
using Microsoft.EntityFrameworkCore;

namespace ComicServer.Services;

/// <summary>Admin lists of a library's missing and unreadable books (Settings → Libraries → Missing books / Problems).</summary>
public class LibraryIssuesService : ContextService
{
    private readonly AppDbContext _db;
    private readonly LibraryScanner _scanner;
    private readonly ThumbnailService _thumbnails;
    private readonly JobService _jobService;

    public LibraryIssuesService(AppDbContext db, LibraryScanner scanner, ThumbnailService thumbnails, JobService jobService)
    {
        _db = db;
        _scanner = scanner;
        _thumbnails = thumbnails;
        _jobService = jobService;
    }

    /// <summary>Books with the given status (Missing or Error), ordered by path. Cursor = the last path of the previous page.</summary>
    public async Task<PagedResult<LibraryIssueDto>> ListAsync(Guid libraryId, BookStatus status, string after, int limit)
    {
        if (status == BookStatus.Ready)
        {
            throw ApiException.BadRequest("Status must be Missing or Error.");
        }

        limit = Math.Clamp(limit, 1, 100);
        var query = Query(libraryId).Where(x => x.Status == status);

        if (!string.IsNullOrEmpty(after))
        {
            string afterPath = DecodeCursor(after);
            query = query.Where(x => string.Compare(x.Path, afterPath) > 0);
        }

        var items = await query
            .OrderBy(x => x.Path)
            .Take(limit + 1)
            .Select(x => new LibraryIssueDto
            {
                Id = x.Id,
                Path = x.Path,
                Title = x.Metadata.Title,
                SeriesName = x.Series.Name,
                Kind = x.Kind,
                Status = x.Status,
                ErrorMessage = x.ErrorMessage,
                UpdatedAt = x.UpdatedAt
            })
            .ToListAsync();

        string nextCursor = null;
        if (items.Count > limit)
        {
            items.RemoveAt(limit);
            nextCursor = Base64Url.EncodeToString(Encoding.UTF8.GetBytes(items[^1].Path));
        }

        return new PagedResult<LibraryIssueDto> { Items = items, NextCursor = nextCursor };
    }

    /// <summary>
    /// Removes missing books from the server (one, or all of the library's when bookId is null).
    /// Only books that are still missing are removed; if a file came back in the meantime it stays.
    /// </summary>
    public async Task<int> RemoveMissingAsync(Guid libraryId, Guid? bookId)
    {
        var query = Query(libraryId).Where(x => x.Status == BookStatus.Missing);
        if (bookId != null)
        {
            query = query.Where(x => x.Id == bookId);
        }

        var ids = await query.Select(x => x.Id).ToListAsync();
        if (bookId != null && ids.Count == 0)
        {
            throw ApiException.NotFound("Missing book not found.");
        }

        int removed = await query.Where(x => ids.Contains(x.Id)).ExecuteDeleteAsync();
        _thumbnails.DeleteFiles(ids);
        return removed;
    }

    /// <summary>"Rescan this file": re-reads one book right away and returns its new state.</summary>
    public async Task<LibraryIssueDto> RescanAsync(Guid libraryId, Guid bookId, CancellationToken cancellationToken)
    {
        if (!await Query(libraryId).AnyAsync(x => x.Id == bookId, cancellationToken))
        {
            throw ApiException.NotFound("Book not found.");
        }

        await _scanner.RescanBookAsync(bookId, cancellationToken);
        await _jobService.QueueThumbnailsIfNeededAsync(libraryId);

        return await Query(libraryId)
            .Where(x => x.Id == bookId)
            .Select(x => new LibraryIssueDto
            {
                Id = x.Id,
                Path = x.Path,
                Title = x.Metadata.Title,
                SeriesName = x.Series.Name,
                Kind = x.Kind,
                Status = x.Status,
                ErrorMessage = x.ErrorMessage,
                UpdatedAt = x.UpdatedAt
            })
            .FirstAsync(cancellationToken);
    }

    /// <summary>The library's books, including the ones the global filters normally hide.</summary>
    private IQueryable<Models.ModelsDal.Book> Query(Guid libraryId)
    {
        return _db.Books.IgnoreQueryFilters().AsNoTracking().Where(x => x.LibraryId == libraryId);
    }

    private static string DecodeCursor(string cursor)
    {
        try
        {
            return Encoding.UTF8.GetString(Base64Url.DecodeFromChars(cursor));
        }
        catch (FormatException)
        {
            throw ApiException.BadRequest("Invalid cursor.");
        }
    }
}
