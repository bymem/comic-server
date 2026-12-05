using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using ComicServer.Data;
using ComicServer.Models;
using ComicServer.Models.ModelsDal;
using ComicServer.Models.ModelsDto;
using Microsoft.EntityFrameworkCore;

namespace ComicServer.Services;

/// <summary>
/// Tags on books and series (spec 6.1). Everyone sees them; users with "Can edit metadata & tags" (and admins)
/// change them; admins rename, merge and delete them. Tags nothing uses any more are removed.
/// </summary>
public class TagService : ContextService
{
    public const int MaxLength = 50;

    private readonly AppDbContext _db;
    private readonly SeriesService _series;

    public TagService(AppDbContext db, SeriesService series)
    {
        _db = db;
        _series = series;
    }

    /// <summary>All tags A–Z with how many visible books and series carry them (for pickers and Settings → Tags).</summary>
    public async Task<List<TagDto>> ListAsync()
    {
        return await _db.Tags.AsNoTracking()
            .OrderBy(x => x.NormalizedName)
            .Select(x => new TagDto
            {
                Id = x.Id,
                Name = x.Name,
                // Through Books/Series, so the global filters leave out hidden books
                BookCount = _db.Books.Count(b => b.Tags.Any(t => t.TagId == x.Id)),
                SeriesCount = _series.Visible().Count(s => s.Tags.Any(t => t.TagId == x.Id))
            })
            .ToListAsync();
    }

    /// <summary>Replaces a book's tags.</summary>
    public async Task<List<string>> SetBookTagsAsync(Guid userId, Guid bookId, SetTagsRequest request)
    {
        await CheckCanEditAsync(userId);
        if (!await _db.Books.AnyAsync(x => x.Id == bookId))
        {
            throw ApiException.NotFound("Book not found.");
        }

        var tags = await FindOrCreateAsync(request.Names);
        var current = await _db.BookTags.Where(x => x.BookId == bookId).ToListAsync();
        _db.BookTags.RemoveRange(current.Where(x => tags.All(t => t.Id != x.TagId)));
        _db.BookTags.AddRange(tags.Where(t => current.All(x => x.TagId != t.Id)).Select(t => new BookTag { BookId = bookId, TagId = t.Id }));
        await _db.SaveChangesAsync();
        await RemoveUnusedAsync();

        return SortedNames(tags);
    }

    /// <summary>Replaces a series' tags.</summary>
    public async Task<List<string>> SetSeriesTagsAsync(Guid userId, Guid seriesId, SetTagsRequest request)
    {
        await CheckCanEditAsync(userId);
        if (!await _series.Visible().AnyAsync(x => x.Id == seriesId))
        {
            throw ApiException.NotFound("Series not found.");
        }

        var tags = await FindOrCreateAsync(request.Names);
        var current = await _db.SeriesTags.Where(x => x.SeriesId == seriesId).ToListAsync();
        _db.SeriesTags.RemoveRange(current.Where(x => tags.All(t => t.Id != x.TagId)));
        _db.SeriesTags.AddRange(tags.Where(t => current.All(x => x.TagId != t.Id)).Select(t => new SeriesTag { SeriesId = seriesId, TagId = t.Id }));
        await _db.SaveChangesAsync();
        await RemoveUnusedAsync();

        return SortedNames(tags);
    }

    /// <summary>Select mode: adds and removes tags on many books; other tags on them stay.</summary>
    public async Task ApplyAsync(Guid userId, ApplyTagsRequest request)
    {
        await CheckCanEditAsync(userId);
        var bookIds = await _db.Books.Where(x => request.BookIds.Contains(x.Id)).Select(x => x.Id).ToListAsync();

        var add = await FindOrCreateAsync(request.Add ?? new List<string>());
        var removeNames = (request.Remove ?? new List<string>()).Select(Normalize).ToList();
        var remove = await _db.Tags.Where(x => removeNames.Contains(x.NormalizedName)).Select(x => x.Id).ToListAsync();

        await _db.BookTags.Where(x => bookIds.Contains(x.BookId) && remove.Contains(x.TagId)).ExecuteDeleteAsync();

        var addIds = add.Select(x => x.Id).Where(x => !remove.Contains(x)).ToList();
        var existing = await _db.BookTags.Where(x => bookIds.Contains(x.BookId) && addIds.Contains(x.TagId))
            .Select(x => new { x.BookId, x.TagId })
            .ToListAsync();
        foreach (var bookId in bookIds)
        {
            foreach (var tagId in addIds.Where(t => !existing.Any(x => x.BookId == bookId && x.TagId == t)))
            {
                _db.BookTags.Add(new BookTag { BookId = bookId, TagId = tagId });
            }
        }

        await _db.SaveChangesAsync();
        await RemoveUnusedAsync();
    }

    /// <summary>Admin: renames a tag; when another tag already has the name, this one is merged into it.</summary>
    public async Task<TagDto> RenameAsync(Guid id, RenameTagRequest request)
    {
        var tag = await _db.Tags.FirstOrDefaultAsync(x => x.Id == id) ?? throw ApiException.NotFound("Tag not found.");
        string name = CleanName(request.Name);
        string normalized = Normalize(name);

        var target = await _db.Tags.FirstOrDefaultAsync(x => x.NormalizedName == normalized && x.Id != id);
        if (target == null)
        {
            tag.Name = name;
            tag.NormalizedName = normalized;
            await _db.SaveChangesAsync();
        }
        else
        {
            // Merge: move the links that the target doesn't have yet, then drop this tag (its other links go with it)
            await using var transaction = await _db.Database.BeginTransactionAsync();
            await _db.BookTags
                .Where(x => x.TagId == id && !_db.BookTags.Any(o => o.TagId == target.Id && o.BookId == x.BookId))
                .ExecuteUpdateAsync(x => x.SetProperty(b => b.TagId, target.Id));
            await _db.SeriesTags
                .Where(x => x.TagId == id && !_db.SeriesTags.Any(o => o.TagId == target.Id && o.SeriesId == x.SeriesId))
                .ExecuteUpdateAsync(x => x.SetProperty(s => s.TagId, target.Id));
            await _db.Tags.Where(x => x.Id == id).ExecuteDeleteAsync();
            await transaction.CommitAsync();
            id = target.Id;
        }

        return (await ListAsync()).First(x => x.Id == id);
    }

    /// <summary>Admin: removes a tag from everything.</summary>
    public async Task DeleteAsync(Guid id)
    {
        if (await _db.Tags.Where(x => x.Id == id).ExecuteDeleteAsync() == 0)
        {
            throw ApiException.NotFound("Tag not found.");
        }
    }

    private async Task CheckCanEditAsync(Guid userId)
    {
        if (!await _db.Users.AnyAsync(x => x.Id == userId && (x.IsAdmin || x.CanEditMetadata)))
        {
            throw ApiException.Forbidden("You don't have permission to edit tags.");
        }
    }

    /// <summary>The tags for these names, creating the new ones. Names that differ only in case are one tag.</summary>
    private async Task<List<Tag>> FindOrCreateAsync(List<string> names)
    {
        var wanted = names.Select(CleanName)
            .GroupBy(Normalize)
            .ToDictionary(x => x.Key, x => x.First());
        var keys = wanted.Keys.ToList();
        var tags = await _db.Tags.Where(x => keys.Contains(x.NormalizedName)).ToListAsync();

        foreach (var (normalized, name) in wanted.Where(x => tags.All(t => t.NormalizedName != x.Key)))
        {
            var tag = new Tag { Id = Guid.CreateVersion7(), Name = name, NormalizedName = normalized };
            _db.Tags.Add(tag);
            tags.Add(tag);
        }

        return tags;
    }

    /// <summary>Tags left on nothing (the last book/series lost them) are dropped, so pickers don't fill up.</summary>
    private async Task RemoveUnusedAsync()
    {
        await _db.Tags
            .Where(x => !_db.BookTags.Any(b => b.TagId == x.Id) && !_db.SeriesTags.Any(s => s.TagId == x.Id))
            .ExecuteDeleteAsync();
    }

    private static List<string> SortedNames(List<Tag> tags)
    {
        return tags.OrderBy(x => x.NormalizedName).Select(x => x.Name).ToList();
    }

    /// <summary>Trimmed, single spaces, 1–50 characters.</summary>
    private static string CleanName(string name)
    {
        string clean = Regex.Replace(name ?? "", @"\s+", " ").Trim();
        if (clean.Length == 0 || clean.Length > MaxLength)
        {
            throw ApiException.BadRequest($"A tag must be 1–{MaxLength} characters.");
        }

        return clean;
    }

    private static string Normalize(string name)
    {
        return CleanName(name).ToLowerInvariant();
    }
}
