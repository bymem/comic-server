using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using ComicServer.Data;
using ComicServer.Models;
using ComicServer.Models.ModelsDal;
using ComicServer.Models.ModelsDto;
using Microsoft.EntityFrameworkCore;

namespace ComicServer.Services;

/// <summary>Favorites (spec 6.2) and "want to read" (6.3) on books and series. Private to each user.</summary>
public class CollectionService : ContextService
{
    private readonly AppDbContext _db;
    private readonly SeriesService _series;

    public CollectionService(AppDbContext db, SeriesService series)
    {
        _db = db;
        _series = series;
    }

    /// <summary>Marks a book or series (bookId xor seriesId). Marking twice is fine.</summary>
    public async Task SetAsync<T>(Guid userId, Guid? bookId, Guid? seriesId) where T : UserMark, new()
    {
        bool exists = bookId != null
            ? await _db.Books.AnyAsync(x => x.Id == bookId)
            : await _series.Visible().AnyAsync(x => x.Id == seriesId);
        if (!exists)
        {
            throw ApiException.NotFound(bookId != null ? "Book not found." : "Series not found.");
        }

        if (await Marks<T>(userId, bookId, seriesId).AnyAsync())
        {
            return;
        }

        var mark = _db.Set<T>().Add(new T { UserId = userId, BookId = bookId, SeriesId = seriesId, CreatedAt = DateTime.UtcNow });
        try
        {
            await _db.SaveChangesAsync();
        }
        catch (DbUpdateException)
        {
            // Marked by a request at the same moment (another device): already done
            mark.State = EntityState.Detached;
            if (!await Marks<T>(userId, bookId, seriesId).AnyAsync())
            {
                throw;
            }
        }
    }

    public async Task ClearAsync<T>(Guid userId, Guid? bookId, Guid? seriesId) where T : UserMark
    {
        await Marks<T>(userId, bookId, seriesId).ExecuteDeleteAsync();
    }

    /// <summary>Select mode: marks many books; ones already marked (or unknown) are skipped.</summary>
    public async Task SetManyAsync<T>(Guid userId, List<Guid> bookIds) where T : UserMark, new()
    {
        var now = DateTime.UtcNow;
        var missing = await _db.Books
            .Where(x => bookIds.Contains(x.Id) && !_db.Set<T>().Any(m => m.UserId == userId && m.BookId == x.Id))
            .Select(x => x.Id)
            .ToListAsync();
        _db.Set<T>().AddRange(missing.Select(id => new T { UserId = userId, BookId = id, CreatedAt = now }));
        await _db.SaveChangesAsync();
    }

    public async Task ClearManyAsync<T>(Guid userId, List<Guid> bookIds) where T : UserMark
    {
        await _db.Set<T>().Where(x => x.UserId == userId && x.BookId != null && bookIds.Contains(x.BookId.Value)).ExecuteDeleteAsync();
    }

    /// <summary>The user's marked series and books, most recently marked first. Hidden books and series are left out.</summary>
    public async Task<MarkedItemsDto> ListAsync<T>(Guid userId, MarkSort sort = MarkSort.Added, bool descending = true, BrowseFilter filter = null) where T : UserMark
    {
        var marks = _db.Set<T>().AsNoTracking().Where(x => x.UserId == userId);

        var seriesQuery = from mark in marks
                          join item in _series.Visible() on mark.SeriesId equals item.Id
                          select new { mark.CreatedAt, Series = item };
        var booksQuery = from mark in marks
                         join book in _db.Books on mark.BookId equals book.Id
                         select new { mark.CreatedAt, Book = book };

        // Search and filters: a series matches when any of its books does
        if (!SmartListFilter.IsEmpty(filter))
        {
            var condition = new SmartListFilter(_db, userId).Build(SmartListFilter.FromBrowse(filter));
            var matchingBooks = _db.Books.Where(condition);
            seriesQuery = seriesQuery.Where(x => x.Series.Kind == SeriesKind.Parent
                ? matchingBooks.Any(b => b.LibraryId == x.Series.LibraryId && b.Path.StartsWith(x.Series.Path + "/"))
                : x.Series.Books.AsQueryable().Any(condition));
            var matching = _db.Books.Where(condition).Select(x => x.Id);
            booksQuery = booksQuery.Where(x => matching.Contains(x.Book.Id));
        }

        seriesQuery = (sort, descending) switch
        {
            (MarkSort.Name, false) => seriesQuery.OrderBy(x => x.Series.SortName),
            (MarkSort.Name, true) => seriesQuery.OrderByDescending(x => x.Series.SortName),
            (_, false) => seriesQuery.OrderBy(x => x.CreatedAt),
            _ => seriesQuery.OrderByDescending(x => x.CreatedAt)
        };
        booksQuery = (sort, descending) switch
        {
            (MarkSort.Name, false) => booksQuery.OrderBy(x => x.Book.Metadata.SortTitle),
            (MarkSort.Name, true) => booksQuery.OrderByDescending(x => x.Book.Metadata.SortTitle),
            (_, false) => booksQuery.OrderBy(x => x.CreatedAt),
            _ => booksQuery.OrderByDescending(x => x.CreatedAt)
        };

        var series = await seriesQuery.Select(x => x.Series).Select(SeriesService.ToRow(_db)).Select(x => x.Dto).ToListAsync();
        var books = await booksQuery.Select(x => x.Book).Select(BookService.ToRow(userId)).Select(x => x.Dto).ToListAsync();

        return new MarkedItemsDto { Series = series, Books = books };
    }

    private IQueryable<T> Marks<T>(Guid userId, Guid? bookId, Guid? seriesId) where T : UserMark
    {
        return bookId != null
            ? _db.Set<T>().Where(x => x.UserId == userId && x.BookId == bookId)
            : _db.Set<T>().Where(x => x.UserId == userId && x.SeriesId == seriesId);
    }
}
