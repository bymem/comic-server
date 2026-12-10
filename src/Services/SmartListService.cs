using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Threading.Tasks;
using ComicServer.Data;
using ComicServer.Models;
using ComicServer.Models.ModelsDal;
using ComicServer.Models.ModelsDto;
using Microsoft.EntityFrameworkCore;

namespace ComicServer.Services;

/// <summary>
/// Smart lists (spec 6.4): saved filters over the books, private to their owner, with grouping and a sort
/// applied by the server, and pins that put them on Home. Another user's list is "not found".
/// </summary>
public class SmartListService : ContextService
{
    public const int MaxPageSize = 100;

    /// <summary>How filters are stored (jsonb): enums as names, so the stored JSON stays readable.</summary>
    private static readonly JsonSerializerOptions FilterJson = new(JsonSerializerDefaults.Web)
    {
        Converters = { new JsonStringEnumConverter() },
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull
    };

    private readonly AppDbContext _db;

    public SmartListService(AppDbContext db)
    {
        _db = db;
    }

    /// <summary>The user's smart lists: pinned ones first in Home order, then the rest A–Z.</summary>
    public async Task<List<SmartListDto>> ListAsync(Guid userId)
    {
        var rows = await (from list in _db.SmartLists.AsNoTracking()
                          where list.UserId == userId
                          join pin in _db.SmartListPins on list.Id equals pin.SmartListId into pins
                          from pin in pins.DefaultIfEmpty()
                          select new { List = list, Pin = (int?)pin.Position })
            .ToListAsync();

        return rows
            .OrderBy(x => x.Pin ?? int.MaxValue)
            .ThenBy(x => x.List.Name, StringComparer.OrdinalIgnoreCase)
            .Select(x => ToDto(x.List, x.Pin))
            .ToList();
    }

    public async Task<SmartListDto> GetAsync(Guid userId, Guid id)
    {
        var list = await FindAsync(userId, id, tracking: false);
        int? pin = await _db.SmartListPins.Where(x => x.SmartListId == id).Select(x => (int?)x.Position).FirstOrDefaultAsync();
        return ToDto(list, pin);
    }

    public async Task<SmartListDto> CreateAsync(Guid userId, SaveSmartListRequest request)
    {
        var now = DateTime.UtcNow;
        var list = new SmartList { UserId = userId, CreatedAt = now };
        Apply(userId, list, request);
        _db.SmartLists.Add(list);
        await _db.SaveChangesAsync();
        return ToDto(list, null);
    }

    public async Task<SmartListDto> UpdateAsync(Guid userId, Guid id, SaveSmartListRequest request)
    {
        var list = await FindAsync(userId, id, tracking: true);
        Apply(userId, list, request);
        await _db.SaveChangesAsync();
        return await GetAsync(userId, id);
    }

    public async Task DeleteAsync(Guid userId, Guid id)
    {
        if (await _db.SmartLists.Where(x => x.Id == id && x.UserId == userId).ExecuteDeleteAsync() == 0)
        {
            throw ApiException.NotFound("Smart list not found.");
        }
    }

    /// <summary>A page of a saved list's books.</summary>
    /// <summary>A page of the list's books; `filter` (search and filters) narrows them further.</summary>
    public async Task<SmartListPageDto> BooksAsync(Guid userId, Guid id, string after, int limit, BrowseFilter filter = null)
    {
        var list = await FindAsync(userId, id, tracking: false);
        var query = new SmartListQueryRequest
        {
            Filter = Deserialize(list.Filter),
            Grouping = list.Grouping,
            SortBy = list.SortBy,
            SortDescending = list.SortDescending
        };
        return await QueryAsync(userId, query, after, limit, filter);
    }

    /// <summary>
    /// A page of the books matching a filter, grouped and sorted. Offset paging: the order is fully decided by
    /// the server, and books joining or leaving between pages only shift the list a little.
    /// </summary>
    public async Task<SmartListPageDto> QueryAsync(Guid userId, SmartListQueryRequest request, string after, int limit, BrowseFilter filter = null)
    {
        limit = Math.Clamp(limit, 1, MaxPageSize);
        int offset = after == null ? 0 : Cursor.Decode<int>(after);

        var rules = new SmartListFilter(_db, userId);
        var matching = _db.Books.AsNoTracking().Where(rules.Build(request.Filter));
        if (!SmartListFilter.IsEmpty(filter))
        {
            matching = matching.Where(rules.Build(SmartListFilter.FromBrowse(filter)));
        }
        var ordered = Order(matching, request);

        var ids = await ordered.Select(x => x.Id).Skip(offset).Take(limit + 1).ToListAsync();
        bool more = ids.Count > limit;
        if (more)
        {
            ids.RemoveAt(limit);
        }

        var byId = await _db.Books.AsNoTracking()
            .Where(x => ids.Contains(x.Id))
            .Select(BookService.ToRow(userId))
            .ToDictionaryAsync(x => x.Dto.Id, x => x.Dto);
        var libraryNames = request.Grouping == SmartListGrouping.Library
            ? await _db.Libraries.AsNoTracking().ToDictionaryAsync(x => x.Id, x => x.Name)
            : new Dictionary<Guid, string>();

        var items = ids.Where(byId.ContainsKey).Select(id =>
        {
            var book = byId[id];
            return new SmartListItemDto
            {
                Book = book,
                Group = request.Grouping switch
                {
                    SmartListGrouping.Series => book.SeriesName,
                    SmartListGrouping.Library => libraryNames.GetValueOrDefault(book.LibraryId),
                    _ => null
                },
                GroupId = request.Grouping switch
                {
                    SmartListGrouping.Series => book.SeriesId,
                    SmartListGrouping.Library => book.LibraryId,
                    _ => null
                }
            };
        }).ToList();

        return new SmartListPageDto
        {
            Items = items,
            NextCursor = more ? Cursor.Encode(offset + limit) : null,
            Total = offset == 0 ? await matching.CountAsync() : null
        };
    }

    /// <summary>Puts exactly these lists on Home, in this order.</summary>
    public async Task SetPinsAsync(Guid userId, SmartListPinsRequest request)
    {
        var ids = request.SmartListIds.Distinct().ToList();
        var own = await _db.SmartLists.Where(x => x.UserId == userId && ids.Contains(x.Id)).Select(x => x.Id).ToListAsync();
        if (own.Count != ids.Count)
        {
            throw ApiException.NotFound("Smart list not found.");
        }

        await using var transaction = await _db.Database.BeginTransactionAsync();
        await _db.SmartListPins.Where(x => x.UserId == userId).ExecuteDeleteAsync();
        _db.SmartListPins.AddRange(ids.Select((id, index) => new SmartListPin { SmartListId = id, UserId = userId, Position = index }));
        await _db.SaveChangesAsync();
        await transaction.CommitAsync();
    }

    /// <summary>Values that exist for a text or list field, for the rule editor's suggestions (up to 20, A–Z).</summary>
    public async Task<List<string>> ValuesAsync(SmartListField field, string search)
    {
        string pattern = $"%{(search ?? "").Trim().Replace("\\", "\\\\").Replace("%", "\\%").Replace("_", "\\_")}%";
        var metadata = _db.Books.AsNoTracking().Select(x => x.Metadata);

        IQueryable<string> values = field switch
        {
            SmartListField.Tags or SmartListField.SeriesTags => _db.Tags.Select(x => x.Name),
            SmartListField.Genres => metadata.SelectMany(x => x.Genres),
            SmartListField.Writers => metadata.SelectMany(x => x.Writers),
            SmartListField.Pencillers => metadata.SelectMany(x => x.Pencillers),
            SmartListField.Inkers => metadata.SelectMany(x => x.Inkers),
            SmartListField.Colorists => metadata.SelectMany(x => x.Colorists),
            SmartListField.Letterers => metadata.SelectMany(x => x.Letterers),
            SmartListField.CoverArtists => metadata.SelectMany(x => x.CoverArtists),
            SmartListField.Editors => metadata.SelectMany(x => x.Editors),
            SmartListField.Characters => metadata.SelectMany(x => x.Characters),
            SmartListField.Teams => metadata.SelectMany(x => x.Teams),
            SmartListField.Publisher => metadata.Select(x => x.Publisher),
            SmartListField.Imprint => metadata.Select(x => x.Imprint),
            SmartListField.AgeRating => metadata.Select(x => x.AgeRating),
            SmartListField.SeriesName => _db.Books.Select(x => x.Series.Name),
            SmartListField.LibraryName => _db.Libraries.Select(x => x.Name),
            _ => throw ApiException.BadRequest($"{field} has no suggestions.")
        };

        return await values
            .Where(x => x != null && EF.Functions.ILike(x, pattern))
            .Distinct()
            .OrderBy(x => x)
            .Take(20)
            .ToListAsync();
    }

    private static IQueryable<Book> Order(IQueryable<Book> books, SmartListQueryRequest request)
    {
        // Groups A–Z first (by name, then id so same-named series stay apart), then the chosen sort within them
        IOrderedQueryable<Book> ordered = request.Grouping switch
        {
            SmartListGrouping.Series => books.OrderBy(x => x.Series.SortName).ThenBy(x => x.SeriesId),
            SmartListGrouping.Library => books.OrderBy(x => x.Series.Library.Name).ThenBy(x => x.LibraryId),
            _ => books.OrderBy(x => 0)
        };

        bool desc = request.SortDescending;
        // Books without a release date go last either way
        int unknownYear = desc ? -1 : int.MaxValue;
        int unknownPart = desc ? -1 : 13;

        ordered = request.SortBy switch
        {
            SmartListSort.DateAdded => desc ? ordered.ThenByDescending(x => x.CreatedAt) : ordered.ThenBy(x => x.CreatedAt),
            SmartListSort.PageCount => desc ? ordered.ThenByDescending(x => x.PageCount) : ordered.ThenBy(x => x.PageCount),
            SmartListSort.ReleaseDate => desc
                ? ordered.ThenByDescending(x => x.Metadata.Year ?? unknownYear).ThenByDescending(x => x.Metadata.Month ?? unknownPart).ThenByDescending(x => x.Metadata.Day ?? unknownPart)
                : ordered.ThenBy(x => x.Metadata.Year ?? unknownYear).ThenBy(x => x.Metadata.Month ?? unknownPart).ThenBy(x => x.Metadata.Day ?? unknownPart),
            SmartListSort.SeriesNumber => desc
                ? ordered.ThenByDescending(x => x.Series.SortName).ThenByDescending(x => x.Metadata.NumberSort ?? BookService.NoNumber)
                : ordered.ThenBy(x => x.Series.SortName).ThenBy(x => x.Metadata.NumberSort ?? BookService.NoNumber),
            _ => desc ? ordered.ThenByDescending(x => x.Metadata.SortTitle) : ordered.ThenBy(x => x.Metadata.SortTitle)
        };

        return ordered.ThenBy(x => x.Metadata.SortTitle).ThenBy(x => x.Id);
    }

    /// <summary>Validates the filter (by building it) and copies the request onto the list.</summary>
    private void Apply(Guid userId, SmartList list, SaveSmartListRequest request)
    {
        new SmartListFilter(_db, userId).Build(request.Filter);

        string name = request.Name?.Trim();
        if (string.IsNullOrEmpty(name))
        {
            throw ApiException.BadRequest("Give the smart list a name.");
        }

        list.Name = name;
        list.Description = string.IsNullOrWhiteSpace(request.Description) ? null : request.Description.Trim();
        list.Filter = JsonSerializer.Serialize(request.Filter, FilterJson);
        list.Grouping = request.Grouping;
        list.SortBy = request.SortBy;
        list.SortDescending = request.SortDescending;
        list.UpdatedAt = DateTime.UtcNow;
    }

    private async Task<SmartList> FindAsync(Guid userId, Guid id, bool tracking)
    {
        var query = tracking ? _db.SmartLists : _db.SmartLists.AsNoTracking();
        return await query.FirstOrDefaultAsync(x => x.Id == id && x.UserId == userId)
               ?? throw ApiException.NotFound("Smart list not found.");
    }

    private static SmartListDto ToDto(SmartList list, int? pin)
    {
        return new SmartListDto
        {
            Id = list.Id,
            Name = list.Name,
            Description = list.Description,
            Filter = Deserialize(list.Filter),
            Grouping = list.Grouping,
            SortBy = list.SortBy,
            SortDescending = list.SortDescending,
            PinPosition = pin,
            UpdatedAt = list.UpdatedAt
        };
    }

    private static SmartListFilterDto Deserialize(string json)
    {
        return JsonSerializer.Deserialize<SmartListFilterDto>(json, FilterJson) ?? new SmartListFilterDto();
    }
}
