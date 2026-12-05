using System;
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

    /// <summary>Projection shared by lists and search (add .Select(x => x.Dto) when the sort keys aren't needed).</summary>
    public static readonly Expression<Func<Book, BookRow>> ToRow = x => new BookRow
    {
        NumberSort = x.Metadata.NumberSort ?? NoNumber,
        SortTitle = x.Metadata.SortTitle,
        Dto = new BookDto
        {
            Id = x.Id,
            LibraryId = x.LibraryId,
            SeriesId = x.SeriesId,
            SeriesName = x.Series.Name,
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
                : null
        }
    };

    /// <summary>
    /// A page of books, optionally limited to a library or a series.
    /// A series in reading order = seriesId + sort Number; Home's "Recently added" = sort Added, descending.
    /// </summary>
    public async Task<PagedResult<BookDto>> ListAsync(Guid? libraryId, Guid? seriesId, BookSort sort, bool descending, string after, int limit)
    {
        limit = Math.Clamp(limit, 1, 100);
        var query = _db.Books.AsNoTracking();
        if (libraryId != null)
        {
            query = query.Where(x => x.LibraryId == libraryId);
        }

        if (seriesId != null)
        {
            query = query.Where(x => x.SeriesId == seriesId);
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

        var rows = await query.Take(limit + 1).Select(ToRow).ToListAsync();

        string nextCursor = null;
        if (rows.Count > limit)
        {
            rows.RemoveAt(limit);
            var last = rows[^1];
            nextCursor = Cursor.Encode(new BookCursor(last.NumberSort, last.SortTitle, last.Dto.CreatedAt, last.Dto.Id));
        }

        return new PagedResult<BookDto> { Items = rows.Select(x => x.Dto).ToList(), NextCursor = nextCursor };
    }

    public async Task<BookDetailDto> GetAsync(Guid id)
    {
        var book = await _db.Books.AsNoTracking()
            .Where(x => x.Id == id)
            .Select(x => new BookDetailDto
            {
                Id = x.Id,
                LibraryId = x.LibraryId,
                LibraryName = x.Series.Library.Name,
                SeriesId = x.SeriesId,
                SeriesName = x.Series.Name,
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
                Isbn = x.Metadata.Isbn
            })
            .FirstOrDefaultAsync()
            ?? throw ApiException.NotFound("Book not found.");

        // Only the name is shown; the server's folder layout stays private
        book.FileName = System.IO.Path.GetFileName(book.FileName);
        return book;
    }
}
