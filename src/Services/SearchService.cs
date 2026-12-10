using System.Linq;
using System.Threading.Tasks;
using ComicServer.Data;
using ComicServer.Models;
using ComicServer.Models.ModelsDto;
using Microsoft.EntityFrameworkCore;

namespace ComicServer.Services;

/// <summary>
/// Global search: series names and book titles containing the text (case-insensitive).
/// Uses Postgres trigram indexes, so "contains" stays fast on large libraries.
/// </summary>
public class SearchService : ContextService
{
    private readonly AppDbContext _db;
    private readonly SeriesService _seriesService;

    public SearchService(AppDbContext db, SeriesService seriesService)
    {
        _db = db;
        _seriesService = seriesService;
    }

    /// <summary>Up to <paramref name="limit"/> results per group; names that start with the text first.</summary>
    public async Task<SearchResultDto> SearchAsync(System.Guid userId, string text, int limit)
    {
        text = text?.Trim();
        if (string.IsNullOrEmpty(text))
        {
            throw ApiException.BadRequest("Enter something to search for.");
        }

        limit = System.Math.Clamp(limit, 1, 50);

        // Escape LIKE wildcards so "100%" searches for the text itself
        string escaped = text.Replace(@"\", @"\\").Replace("%", @"\%").Replace("_", @"\_");
        string contains = $"%{escaped}%";
        string startsWith = $"{escaped}%";

        // One-shots are found as books (below), not twice
        var series = await _seriesService.Visible()
            .Where(x => x.Kind != SeriesKind.OneShot)
            .Where(x => EF.Functions.ILike(x.Name, contains, @"\"))
            .OrderBy(x => !EF.Functions.ILike(x.Name, startsWith, @"\"))
            .ThenBy(x => x.SortName)
            .ThenBy(x => x.Id)
            .Take(limit)
            .Select(SeriesService.ToRow(_db))
            .Select(x => x.Dto)
            .ToListAsync();

        var books = await _db.Books.AsNoTracking()
            .Where(x => EF.Functions.ILike(x.Metadata.Title, contains, @"\"))
            .OrderBy(x => !EF.Functions.ILike(x.Metadata.Title, startsWith, @"\"))
            .ThenBy(x => x.Metadata.SortTitle)
            .ThenBy(x => x.Id)
            .Take(limit)
            .Select(BookService.ToRow(userId))
            .Select(x => x.Dto)
            .ToListAsync();

        return new SearchResultDto { Series = series, Books = books };
    }
}
