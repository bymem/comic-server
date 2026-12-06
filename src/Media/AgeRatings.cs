using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using ComicServer.Data;
using Microsoft.EntityFrameworkCore;

namespace ComicServer.Media;

/// <summary>
/// Age ratings as a minimum age, so they can be compared with a user's age limit (spec 5.6).
/// Files say "Teen", "Mature 17+", "MA15+" …; those become 13, 17, 15.
/// </summary>
public static partial class AgeRatings
{
    /// <summary>Named ratings (ComicInfo's list plus common publisher labels), lower-case.</summary>
    private static readonly Dictionary<string, int> Named = new()
    {
        ["everyone"] = 0,
        ["all ages"] = 0,
        ["g"] = 0,
        ["kids to adults"] = 0,
        ["early childhood"] = 3,
        ["pg"] = 8,
        ["teen"] = 13,
        ["t"] = 13,
        ["t+"] = 13,
        ["m"] = 15,
        ["parental advisory"] = 15,
        ["mature"] = 17,
        ["adult"] = 18,
        ["adults only"] = 18,
        ["explicit content"] = 18
    };

    /// <summary>The choices offered for user limits and series overrides.</summary>
    public static readonly int[] Choices = [0, 3, 6, 8, 10, 13, 15, 17, 18];

    [GeneratedRegex(@"\d{1,2}")]
    private static partial Regex NumberPattern();

    /// <summary>The minimum age for a rating text, or null when it is missing or unknown ("Unknown", "Rating Pending").</summary>
    public static int? ToAge(string rating)
    {
        if (string.IsNullOrWhiteSpace(rating))
        {
            return null;
        }

        string text = rating.Trim().ToLowerInvariant();
        if (Named.TryGetValue(text, out int age))
        {
            return age;
        }

        // "Mature 17+", "MA15+", "R18+", "Everyone 10+", "16"
        var match = NumberPattern().Match(text);
        return match.Success ? int.Parse(match.Value) : null;
    }

    /// <summary>
    /// Sets the books' minimum age from their series' override (or back to the file's rating when the series has none).
    /// Run after a scan and when an override changes; <paramref name="seriesIds"/> null = every series of the library.
    /// </summary>
    public static async Task ApplyAsync(AppDbContext db, Guid libraryId, IReadOnlyCollection<Guid> seriesIds, CancellationToken cancellationToken = default)
    {
        var series = db.Series.IgnoreQueryFilters().Where(x => x.LibraryId == libraryId);
        var books = db.Books.IgnoreQueryFilters().Where(x => x.LibraryId == libraryId);
        if (seriesIds != null)
        {
            series = series.Where(x => seriesIds.Contains(x.Id));
            books = books.Where(x => seriesIds.Contains(x.SeriesId));
        }

        // Few series have an override, so one small update each (EF can't update books from a join)
        var overrides = await series.Where(x => x.AgeRatingOverride != null)
            .Select(x => new { x.Id, Age = x.AgeRatingOverride.Value })
            .ToListAsync(cancellationToken);
        foreach (var item in overrides)
        {
            await db.Books.IgnoreQueryFilters()
                .Where(x => x.SeriesId == item.Id && x.MinimumAge != item.Age)
                .ExecuteUpdateAsync(s => s.SetProperty(x => x.MinimumAge, item.Age), cancellationToken);
        }

        // Everything else follows its file
        var overridden = overrides.Select(x => x.Id).ToList();
        await books
            .Where(x => !overridden.Contains(x.SeriesId) && x.MinimumAge != x.FileMinimumAge)
            .ExecuteUpdateAsync(s => s.SetProperty(x => x.MinimumAge, x => x.FileMinimumAge), cancellationToken);
    }

    /// <summary>
    /// SQL for the migration that adds the columns: fills them for books scanned before (same rules as <see cref="ToAge"/>).
    /// </summary>
    public static string BackfillSql()
    {
        string cases = string.Join(" ", Named.Select(x => $"WHEN '{x.Key.Replace("'", "''")}' THEN {x.Value}"));
        return $$"""
            UPDATE "Books" b SET "FileMinimumAge" = CASE lower(trim(m."AgeRating")) {{cases}}
                ELSE CAST(substring(lower(m."AgeRating") from '\d{1,2}') AS integer) END
            FROM "BookMetadata" m WHERE m."BookId" = b."Id" AND m."AgeRating" IS NOT NULL;
            UPDATE "Books" SET "MinimumAge" = "FileMinimumAge";
            """;
    }
}
