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

/// <summary>
/// Reading lists (spec 6.5): hand-made, ordered lists of books, private to their owner. Another user's list
/// is "not found". Hidden books (missing, broken) stay in a list but aren't shown until they come back.
/// </summary>
public class ReadingListService : ContextService
{
    private readonly AppDbContext _db;

    public ReadingListService(AppDbContext db)
    {
        _db = db;
    }

    /// <summary>The user's lists, most recently changed first. With bookId: whether each list holds that book.</summary>
    public async Task<List<ReadingListDto>> ListAsync(Guid userId, Guid? bookId)
    {
        return await _db.ReadingLists.AsNoTracking()
            .Where(x => x.UserId == userId)
            .OrderByDescending(x => x.UpdatedAt)
            .Select(x => new ReadingListDto
            {
                Id = x.Id,
                Name = x.Name,
                UpdatedAt = x.UpdatedAt,
                // Through Books, so the global filter leaves out hidden books
                BookCount = _db.Books.Count(b => x.Items.Any(i => i.BookId == b.Id)),
                FinishedCount = _db.Books.Count(b => x.Items.Any(i => i.BookId == b.Id)
                                                     && b.ReadingSessions.Where(s => s.UserId == userId)
                                                         .OrderByDescending(s => s.ReadthroughNumber)
                                                         .Select(s => s.Status)
                                                         .FirstOrDefault() == ReadingStatus.Finished),
                Cover = (from item in x.Items
                         join b in _db.Books on item.BookId equals b.Id
                         where b.HasThumbnail
                         orderby item.Position
                         select new ThumbnailDto
                         {
                             BookId = b.Id,
                             GeneratedAt = b.ThumbnailGeneratedAt.Value,
                             Thumbhash = b.Thumbhash,
                             Width = b.ThumbWidth.Value,
                             Height = b.ThumbHeight.Value
                         }).FirstOrDefault(),
                ContainsBook = bookId == null ? null : x.Items.Any(i => i.BookId == bookId)
            })
            .ToListAsync();
    }

    /// <summary>The list in its order; `filter` (search and filters) keeps only the matching books, Continue still looks at all of them.</summary>
    public async Task<ReadingListDetailDto> GetAsync(Guid userId, Guid id, BrowseFilter filter = null)
    {
        string name = await _db.ReadingLists.AsNoTracking()
                          .Where(x => x.Id == id && x.UserId == userId)
                          .Select(x => x.Name)
                          .FirstOrDefaultAsync()
                      ?? throw ApiException.NotFound("Reading list not found.");

        var books = await (from item in _db.ReadingListItems
                           join book in _db.Books on item.BookId equals book.Id
                           where item.ListId == id
                           orderby item.Position
                           select book)
            .AsNoTracking()
            .Select(BookService.ToRow(userId)).Select(x => x.Dto)
            .ToListAsync();

        var continueBookId = books.FirstOrDefault(x => x.Progress?.Finished != true)?.Id;
        if (!SmartListFilter.IsEmpty(filter))
        {
            var ids = books.Select(x => x.Id).ToList();
            var matching = await _db.Books.AsNoTracking()
                .Where(x => ids.Contains(x.Id))
                .Where(new SmartListFilter(_db, userId).Build(SmartListFilter.FromBrowse(filter)))
                .Select(x => x.Id)
                .ToListAsync();
            books = books.Where(x => matching.Contains(x.Id)).ToList();
        }

        return new ReadingListDetailDto
        {
            Id = id,
            Name = name,
            Books = books,
            ContinueBookId = continueBookId
        };
    }

    public async Task<ReadingListDto> CreateAsync(Guid userId, SaveReadingListRequest request)
    {
        var now = DateTime.UtcNow;
        var list = new ReadingList { UserId = userId, Name = CleanName(request.Name), CreatedAt = now, UpdatedAt = now };
        _db.ReadingLists.Add(list);
        await AppendAsync(list, request.BookIds ?? new List<Guid>(), existing: new List<ReadingListItem>());
        await _db.SaveChangesAsync();

        return (await ListAsync(userId, null)).First(x => x.Id == list.Id);
    }

    public async Task RenameAsync(Guid userId, Guid id, SaveReadingListRequest request)
    {
        var list = await FindAsync(userId, id);
        list.Name = CleanName(request.Name);
        list.UpdatedAt = DateTime.UtcNow;
        await _db.SaveChangesAsync();
    }

    public async Task DeleteAsync(Guid userId, Guid id)
    {
        if (await _db.ReadingLists.Where(x => x.Id == id && x.UserId == userId).ExecuteDeleteAsync() == 0)
        {
            throw ApiException.NotFound("Reading list not found.");
        }
    }

    /// <summary>Appends books to the end, in the given order; books already in the list are skipped.</summary>
    public async Task AddBooksAsync(Guid userId, Guid id, ReadingListBooksRequest request)
    {
        var list = await FindAsync(userId, id);
        var existing = await _db.ReadingListItems.Where(x => x.ListId == id).ToListAsync();
        await AppendAsync(list, request.BookIds, existing);
        list.UpdatedAt = DateTime.UtcNow;
        await _db.SaveChangesAsync();
    }

    public async Task RemoveBookAsync(Guid userId, Guid id, Guid bookId)
    {
        var list = await FindAsync(userId, id);
        var items = await _db.ReadingListItems.Where(x => x.ListId == id).OrderBy(x => x.Position).ToListAsync();
        var item = items.FirstOrDefault(x => x.BookId == bookId) ?? throw ApiException.NotFound("That book isn't in this list.");

        _db.ReadingListItems.Remove(item);
        items.Remove(item);
        Renumber(items);
        list.UpdatedAt = DateTime.UtcNow;
        await _db.SaveChangesAsync();
    }

    /// <summary>
    /// New order. The request lists the books the user sees; books hidden from the list (missing files) keep
    /// their place relative to the book before them, so they come back where they were.
    /// </summary>
    public async Task ReorderAsync(Guid userId, Guid id, ReadingListBooksRequest request)
    {
        var list = await FindAsync(userId, id);
        var items = await _db.ReadingListItems.Where(x => x.ListId == id).OrderBy(x => x.Position).ToListAsync();
        var byBook = items.ToDictionary(x => x.BookId);

        if (request.BookIds.Count != request.BookIds.Distinct().Count() || request.BookIds.Any(x => !byBook.ContainsKey(x)))
        {
            throw ApiException.BadRequest("The new order must list the books of this list, each once.");
        }

        var given = request.BookIds.ToHashSet();
        var visibleIds = await _db.Books.Where(b => byBook.Keys.Contains(b.Id)).Select(b => b.Id).ToListAsync();
        if (visibleIds.Any(x => !given.Contains(x)))
        {
            throw ApiException.BadRequest("The new order must list every book of this list.");
        }

        // Hidden books follow the book they came after
        var ordered = new List<ReadingListItem>();
        var leading = items.TakeWhile(x => !given.Contains(x.BookId)).ToList();
        ordered.AddRange(leading);
        foreach (var bookId in request.BookIds)
        {
            ordered.Add(byBook[bookId]);
            int index = items.IndexOf(byBook[bookId]);
            ordered.AddRange(items.Skip(index + 1).TakeWhile(x => !given.Contains(x.BookId)));
        }

        Renumber(ordered);
        list.UpdatedAt = DateTime.UtcNow;
        await _db.SaveChangesAsync();
    }

    private async Task AppendAsync(ReadingList list, List<Guid> bookIds, List<ReadingListItem> existing)
    {
        var known = await _db.Books.Where(x => bookIds.Contains(x.Id)).Select(x => x.Id).ToListAsync();
        if (known.Count != bookIds.Distinct().Count())
        {
            throw ApiException.NotFound("Book not found.");
        }

        var present = existing.Select(x => x.BookId).ToHashSet();
        int position = existing.Count == 0 ? 0 : existing.Max(x => x.Position) + 1;
        foreach (var bookId in bookIds.Where(present.Add))
        {
            list.Items.Add(new ReadingListItem { ListId = list.Id, BookId = bookId, Position = position++ });
        }
    }

    private async Task<ReadingList> FindAsync(Guid userId, Guid id)
    {
        return await _db.ReadingLists.FirstOrDefaultAsync(x => x.Id == id && x.UserId == userId)
               ?? throw ApiException.NotFound("Reading list not found.");
    }

    private static void Renumber(List<ReadingListItem> items)
    {
        for (int i = 0; i < items.Count; i++)
        {
            items[i].Position = i;
        }
    }

    private static string CleanName(string name)
    {
        string clean = name?.Trim() ?? "";
        if (clean.Length == 0)
        {
            throw ApiException.BadRequest("Give the list a name.");
        }

        return clean;
    }
}
