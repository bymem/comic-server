using System;
using System.Collections.Generic;
using System.Linq;
using System.Linq.Expressions;
using System.Threading.Tasks;
using ComicServer.Data;
using ComicServer.Models;
using ComicServer.Models.ModelsDal;
using ComicServer.Models.ModelsDto;
using Microsoft.EntityFrameworkCore;

namespace ComicServer.Services;

/// <summary>Browsing books. Only visible books (Ready, not marked for deletion) are returned — the global filters.</summary>
public class BookService : ContextService
{
    /// <summary>Sort value for books without a number, so they come after the numbered ones.</summary>
    public const decimal NoNumber = 999_999_999m;

    private readonly AppDbContext _db;

    public BookService(AppDbContext db)
    {
        _db = db;
    }

    /// <summary>Sort values of the last book on a page.</summary>
    private record BookCursor(decimal NumberSort, string SortTitle, DateTime CreatedAt, Guid Id);

    /// <summary>The DTO plus the sort keys the cursor needs.</summary>
    public class BookRow
    {
        public BookDto Dto { get; set; }
        public decimal NumberSort { get; set; }
        public string SortTitle { get; set; }
    }

    /// <summary>
    /// Projection shared by lists and search (add .Select(x => x.Dto) when the sort keys aren't needed).
    /// Includes the user's progress (their latest read-through).
    /// </summary>
    public static Expression<Func<Book, BookRow>> ToRow(Guid userId) => x => new BookRow
    {
        NumberSort = x.Metadata.NumberSort ?? NoNumber,
        SortTitle = x.Metadata.SortTitle,
        Dto = new BookDto
        {
            Id = x.Id,
            LibraryId = x.LibraryId,
            SeriesId = x.SeriesId,
            SeriesName = x.Series.Name,
            OneShot = x.Series.Kind == SeriesKind.OneShot,
            Title = x.Metadata.Title,
            Number = x.Metadata.Number,
            Kind = x.Kind,
            PageCount = x.PageCount,
            CreatedAt = x.CreatedAt,
            Thumbnail = x.HasThumbnail
                ? new ThumbnailDto
                {
                    BookId = x.Id,
                    GeneratedAt = x.ThumbnailGeneratedAt.Value,
                    Thumbhash = x.Thumbhash,
                    Width = x.ThumbWidth.Value,
                    Height = x.ThumbHeight.Value
                }
                : null,
            Progress = x.ReadingSessions
                .Where(s => s.UserId == userId)
                .OrderByDescending(s => s.ReadthroughNumber)
                .Select(s => new ProgressDto
                {
                    Page = s.Page,
                    Percentage = s.Percentage,
                    Finished = s.Status == ReadingStatus.Finished,
                    LastReadAt = s.LastReadAt
                })
                .FirstOrDefault()
        }
    };

    /// <summary>
    /// A page of books, optionally limited to a library or a series.
    /// A series in reading order = seriesId + sort Number; Home's "Recently added" = sort Added, descending.
    /// </summary>
    public async Task<PagedResult<BookDto>> ListAsync(Guid userId, Guid? libraryId, Guid? seriesId, BookSort sort, bool descending, string after, int limit,
        BrowseFilter filter = null)
    {
        limit = Math.Clamp(limit, 1, 100);
        var query = _db.Books.AsNoTracking();
        if (libraryId != null)
        {
            query = query.Where(x => x.LibraryId == libraryId);
        }

        // A series' books; a Parent's are every book below its folder (all of its arcs)
        if (seriesId != null)
        {
            var parent = _db.Series.Where(x => x.Id == seriesId && x.Kind == SeriesKind.Parent);
            query = query.Where(x => x.SeriesId == seriesId || parent.Any(p => p.LibraryId == x.LibraryId && x.Path.StartsWith(p.Path + "/")));
        }

        if (!SmartListFilter.IsEmpty(filter))
        {
            query = query.Where(new SmartListFilter(_db, userId).Build(SmartListFilter.FromBrowse(filter)));
        }

        // Keyset paging: continue after the last row's sort values, compared as one row value
        if (!string.IsNullOrEmpty(after))
        {
            var c = Cursor.Decode<BookCursor>(after);
            query = (sort, descending) switch
            {
                (BookSort.Number, false) => query.Where(x => EF.Functions.GreaterThan(
                    ValueTuple.Create(x.Metadata.NumberSort ?? NoNumber, x.Metadata.SortTitle, x.Id), ValueTuple.Create(c.NumberSort, c.SortTitle, c.Id))),
                (BookSort.Number, true) => query.Where(x => EF.Functions.LessThan(
                    ValueTuple.Create(x.Metadata.NumberSort ?? NoNumber, x.Metadata.SortTitle, x.Id), ValueTuple.Create(c.NumberSort, c.SortTitle, c.Id))),
                (BookSort.Title, false) => query.Where(x => EF.Functions.GreaterThan(
                    ValueTuple.Create(x.Metadata.SortTitle, x.Id), ValueTuple.Create(c.SortTitle, c.Id))),
                (BookSort.Title, true) => query.Where(x => EF.Functions.LessThan(
                    ValueTuple.Create(x.Metadata.SortTitle, x.Id), ValueTuple.Create(c.SortTitle, c.Id))),
                (BookSort.Added, false) => query.Where(x => EF.Functions.GreaterThan(
                    ValueTuple.Create(x.CreatedAt, x.Id), ValueTuple.Create(c.CreatedAt, c.Id))),
                _ => query.Where(x => EF.Functions.LessThan(
                    ValueTuple.Create(x.CreatedAt, x.Id), ValueTuple.Create(c.CreatedAt, c.Id)))
            };
        }

        query = (sort, descending) switch
        {
            (BookSort.Number, false) => query.OrderBy(x => x.Metadata.NumberSort ?? NoNumber).ThenBy(x => x.Metadata.SortTitle).ThenBy(x => x.Id),
            (BookSort.Number, true) => query.OrderByDescending(x => x.Metadata.NumberSort ?? NoNumber).ThenByDescending(x => x.Metadata.SortTitle).ThenByDescending(x => x.Id),
            (BookSort.Title, false) => query.OrderBy(x => x.Metadata.SortTitle).ThenBy(x => x.Id),
            (BookSort.Title, true) => query.OrderByDescending(x => x.Metadata.SortTitle).ThenByDescending(x => x.Id),
            (BookSort.Added, false) => query.OrderBy(x => x.CreatedAt).ThenBy(x => x.Id),
            _ => query.OrderByDescending(x => x.CreatedAt).ThenByDescending(x => x.Id)
        };

        var rows = await query.Take(limit + 1).Select(ToRow(userId)).ToListAsync();

        string nextCursor = null;
        if (rows.Count > limit)
        {
            rows.RemoveAt(limit);
            var last = rows[^1];
            nextCursor = Cursor.Encode(new BookCursor(last.NumberSort, last.SortTitle, last.Dto.CreatedAt, last.Dto.Id));
        }

        return new PagedResult<BookDto> { Items = rows.Select(x => x.Dto).ToList(), NextCursor = nextCursor };
    }

    /// <summary>Home's "Continue reading": books the user is part-way through, most recently read first.</summary>
    public async Task<List<BookDto>> ContinueReadingAsync(Guid userId, int limit, BrowseFilter filter = null)
    {
        limit = Math.Clamp(limit, 1, 50);
        var query = _db.Books.AsNoTracking();
        if (!SmartListFilter.IsEmpty(filter))
        {
            query = query.Where(new SmartListFilter(_db, userId).Build(SmartListFilter.FromBrowse(filter)));
        }

        return await query
            .Where(x => x.ReadingSessions.Any(s => s.UserId == userId && s.Status == ReadingStatus.Reading))
            .OrderByDescending(x => x.ReadingSessions.Where(s => s.UserId == userId).Max(s => s.LastReadAt))
            .Take(limit)
            .Select(ToRow(userId))
            .Select(x => x.Dto)
            .ToListAsync();
    }

    /// <summary>
    /// "On deck" (spec 1.4): for each series the user has finished a book in, the first unfinished book after the
    /// last finished one (reading order). Series with a book in progress are left out (that's in Continue reading),
    /// and so are series the user has caught up with.
    /// </summary>
    public async Task<List<BookDto>> OnDeckAsync(Guid userId, int limit)
    {
        limit = Math.Clamp(limit, 1, 50);

        // The user's read-throughs of books they can still see (one user: small enough to sort out here)
        var sessions = await _db.ReadingSessions.AsNoTracking()
            .Where(x => x.UserId == userId && x.Book != null)
            .Select(x => new { BookId = x.BookId.Value, x.Book.SeriesId, x.ReadthroughNumber, x.Status, x.LastReadAt })
            .ToListAsync();
        var latest = sessions.GroupBy(x => x.BookId).Select(g => g.MaxBy(x => x.ReadthroughNumber)).ToList();

        // A few spare series, as some turn out to be caught up
        var seriesIds = latest
            .GroupBy(x => x.SeriesId)
            .Where(g => g.Any(x => x.Status == ReadingStatus.Finished) && g.All(x => x.Status != ReadingStatus.Reading))
            .OrderByDescending(g => g.Max(x => x.LastReadAt))
            .Select(g => g.Key)
            .Take(limit * 2)
            .ToList();
        if (seriesIds.Count == 0)
        {
            return [];
        }

        var finished = latest.Where(x => x.Status == ReadingStatus.Finished).Select(x => x.BookId).ToHashSet();
        var books = await _db.Books.AsNoTracking()
            .Where(x => seriesIds.Contains(x.SeriesId))
            .OrderBy(x => x.Metadata.NumberSort ?? NoNumber).ThenBy(x => x.Metadata.SortTitle).ThenBy(x => x.Id)
            .Select(x => new { x.Id, x.SeriesId })
            .ToListAsync();
        var bySeries = books.GroupBy(x => x.SeriesId).ToDictionary(g => g.Key, g => g.Select(x => x.Id).ToList());

        var nextIds = new List<Guid>();
        foreach (var seriesId in seriesIds)
        {
            var ordered = bySeries.GetValueOrDefault(seriesId) ?? [];
            int lastFinished = ordered.FindLastIndex(finished.Contains);
            var next = ordered.Skip(lastFinished + 1).Where(id => !finished.Contains(id)).Select(id => (Guid?)id).FirstOrDefault();
            if (next != null)
            {
                nextIds.Add(next.Value);
            }

            if (nextIds.Count == limit)
            {
                break;
            }
        }

        var dtos = await _db.Books.AsNoTracking()
            .Where(x => nextIds.Contains(x.Id))
            .Select(ToRow(userId))
            .Select(x => x.Dto)
            .ToDictionaryAsync(x => x.Id);
        return nextIds.Where(dtos.ContainsKey).Select(id => dtos[id]).ToList();
    }

    /// <summary>The previous and next book in the series' reading order (number, then title) — for "next book" in the reader.</summary>
    public async Task<BookNeighborsDto> NeighborsAsync(Guid userId, Guid id)
    {
        var current = await _db.Books.AsNoTracking()
            .Where(x => x.Id == id)
            .Select(x => new { x.SeriesId, NumberSort = x.Metadata.NumberSort ?? NoNumber, x.Metadata.SortTitle })
            .FirstOrDefaultAsync()
            ?? throw ApiException.NotFound("Book not found.");

        var series = _db.Books.AsNoTracking().Where(x => x.SeriesId == current.SeriesId);
        decimal number = current.NumberSort;
        string title = current.SortTitle;

        var next = await series
            .Where(x => EF.Functions.GreaterThan(ValueTuple.Create(x.Metadata.NumberSort ?? NoNumber, x.Metadata.SortTitle, x.Id), ValueTuple.Create(number, title, id)))
            .OrderBy(x => x.Metadata.NumberSort ?? NoNumber).ThenBy(x => x.Metadata.SortTitle).ThenBy(x => x.Id)
            .Select(ToRow(userId)).Select(x => x.Dto)
            .FirstOrDefaultAsync();
        var previous = await series
            .Where(x => EF.Functions.LessThan(ValueTuple.Create(x.Metadata.NumberSort ?? NoNumber, x.Metadata.SortTitle, x.Id), ValueTuple.Create(number, title, id)))
            .OrderByDescending(x => x.Metadata.NumberSort ?? NoNumber).ThenByDescending(x => x.Metadata.SortTitle).ThenByDescending(x => x.Id)
            .Select(ToRow(userId)).Select(x => x.Dto)
            .FirstOrDefaultAsync();

        return new BookNeighborsDto { Previous = previous, Next = next };
    }

    /// <summary>One book with the user's progress. <paramref name="deviceId"/> = the asking device, to tell whether the position came from another one.</summary>
    public async Task<BookDetailDto> GetAsync(Guid userId, Guid deviceId, Guid id)
    {
        var book = await _db.Books.AsNoTracking()
            .Where(x => x.Id == id)
            .Select(x => new BookDetailDto
            {
                Id = x.Id,
                LibraryId = x.LibraryId,
                LibraryName = x.Series.Library.Name,
                LibraryType = x.Series.Library.Type,
                CoverPage = x.CoverPage,
                SeriesId = x.SeriesId,
                SeriesName = x.Series.Name,
                OneShot = x.Series.Kind == SeriesKind.OneShot,
                ParentSeriesId = x.Series.Kind == SeriesKind.OneShot ? x.Series.ParentId : null,
                ParentSeriesName = x.Series.Kind == SeriesKind.OneShot ? x.Series.Parent.Name : null,
                Title = x.Metadata.Title,
                Number = x.Metadata.Number,
                Kind = x.Kind,
                PageCount = x.PageCount,
                CreatedAt = x.CreatedAt,
                UpdatedAt = x.UpdatedAt,
                Thumbnail = x.HasThumbnail
                    ? new ThumbnailDto
                    {
                        BookId = x.Id,
                        GeneratedAt = x.ThumbnailGeneratedAt.Value,
                        Thumbhash = x.Thumbhash,
                        Width = x.ThumbWidth.Value,
                        Height = x.ThumbHeight.Value
                    }
                    : null,
                FileName = x.Path,
                Tags = x.Tags.OrderBy(t => t.Tag.NormalizedName).Select(t => t.Tag.Name).ToList(),
                Favorite = _db.Favorites.Any(f => f.UserId == userId && f.BookId == x.Id),
                WantToRead = _db.WantToRead.Any(f => f.UserId == userId && f.BookId == x.Id),
                SizeBytes = x.SizeBytes,
                Volume = x.Metadata.Volume,
                Summary = x.Metadata.Summary,
                Year = x.Metadata.Year,
                Month = x.Metadata.Month,
                Day = x.Metadata.Day,
                Publisher = x.Metadata.Publisher,
                Imprint = x.Metadata.Imprint,
                Writers = x.Metadata.Writers,
                Pencillers = x.Metadata.Pencillers,
                Inkers = x.Metadata.Inkers,
                Colorists = x.Metadata.Colorists,
                Letterers = x.Metadata.Letterers,
                CoverArtists = x.Metadata.CoverArtists,
                Editors = x.Metadata.Editors,
                Characters = x.Metadata.Characters,
                Teams = x.Metadata.Teams,
                Genres = x.Metadata.Genres,
                Language = x.Metadata.Language,
                AgeRating = x.Metadata.AgeRating,
                Isbn = x.Metadata.Isbn,
                Progress = x.ReadingSessions
                    .Where(s => s.UserId == userId)
                    .OrderByDescending(s => s.ReadthroughNumber)
                    .Select(s => new ProgressDto
                    {
                        Page = s.Page,
                        Percentage = s.Percentage,
                        Finished = s.Status == ReadingStatus.Finished,
                        LastReadAt = s.LastReadAt,
                        Locator = s.Locator,
                        OtherDeviceName = s.DeviceId != null && s.DeviceId != deviceId
                            ? _db.Devices.Where(d => d.Id == s.DeviceId).Select(d => d.Name).FirstOrDefault() ?? "another device"
                            : null
                    })
                    .FirstOrDefault()
            })
            .FirstOrDefaultAsync()
            ?? throw ApiException.NotFound("Book not found.");

        // Only the name is shown; the server's folder layout stays private
        book.FileName = System.IO.Path.GetFileName(book.FileName);
        // As on the series page: catalogue subjects cut to their first part, each once
        book.Genres = book.Genres?
            .Select(SeriesService.CleanGenre)
            .Where(x => x.Length > 0)
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToList();
        return book;
    }
}
