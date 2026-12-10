using System;
using System.Collections.Generic;
using System.Linq;
using System.Linq.Expressions;
using ComicServer.Data;
using ComicServer.Models;
using ComicServer.Models.ModelsDal;
using ComicServer.Models.ModelsDto;
using Microsoft.EntityFrameworkCore;

namespace ComicServer.Services;

/// <summary>
/// Turns a smart-list filter (spec 6.4) into one database condition on Book, so filtering, sorting and paging
/// all happen in Postgres. Text matching ignores case. Invalid rules throw a 400 that names the rule.
/// </summary>
public class SmartListFilter
{
    public const int MaxGroups = 20;
    public const int MaxRules = 30;

    private const double BytesPerMb = 1024 * 1024;

    private enum FieldType
    {
        Text,
        List,
        Choice,
        Number,
        Date,
        Flag
    }

    private static readonly Dictionary<SmartListField, FieldType> Types = new()
    {
        [SmartListField.FileName] = FieldType.Text,
        [SmartListField.Size] = FieldType.Number,
        [SmartListField.FileType] = FieldType.Choice,
        [SmartListField.DateAdded] = FieldType.Date,
        [SmartListField.DateUpdated] = FieldType.Date,
        [SmartListField.PageCount] = FieldType.Number,
        [SmartListField.Tags] = FieldType.List,
        [SmartListField.ReadingStatus] = FieldType.Choice,
        [SmartListField.Favorite] = FieldType.Flag,
        [SmartListField.WantToRead] = FieldType.Flag,
        [SmartListField.Title] = FieldType.Text,
        [SmartListField.Summary] = FieldType.Text,
        [SmartListField.Genres] = FieldType.List,
        [SmartListField.Writers] = FieldType.List,
        [SmartListField.Pencillers] = FieldType.List,
        [SmartListField.Inkers] = FieldType.List,
        [SmartListField.Colorists] = FieldType.List,
        [SmartListField.Letterers] = FieldType.List,
        [SmartListField.CoverArtists] = FieldType.List,
        [SmartListField.Editors] = FieldType.List,
        [SmartListField.Publisher] = FieldType.Text,
        [SmartListField.Imprint] = FieldType.Text,
        [SmartListField.Characters] = FieldType.List,
        [SmartListField.Teams] = FieldType.List,
        [SmartListField.AgeRating] = FieldType.Text,
        [SmartListField.Year] = FieldType.Number,
        [SmartListField.Month] = FieldType.Number,
        [SmartListField.Day] = FieldType.Number,
        [SmartListField.SeriesName] = FieldType.Text,
        [SmartListField.SeriesTags] = FieldType.List,
        [SmartListField.SeriesFavorite] = FieldType.Flag,
        [SmartListField.SeriesWantToRead] = FieldType.Flag,
        [SmartListField.LibraryName] = FieldType.Text,
    };

    private static readonly SmartListOperator[] TextOperators = [SmartListOperator.Is, SmartListOperator.IsNot, SmartListOperator.Contains, SmartListOperator.DoesNotContain];
    private static readonly SmartListOperator[] ListOperators = [SmartListOperator.AnyOf, SmartListOperator.NoneOf];
    private static readonly SmartListOperator[] FlagOperators = [SmartListOperator.Is, SmartListOperator.IsNot];
    private static readonly SmartListOperator[] RangeOperators =
    [
        SmartListOperator.Equals, SmartListOperator.NotEquals, SmartListOperator.Greater, SmartListOperator.GreaterOrEqual,
        SmartListOperator.Less, SmartListOperator.LessOrEqual, SmartListOperator.Range
    ];

    private readonly AppDbContext _db;
    private readonly Guid _userId;

    public SmartListFilter(AppDbContext db, Guid userId)
    {
        _db = db;
        _userId = userId;
    }

    /// <summary>
    /// The search and filters of a browse list as smart-list rules, all of which must match:
    /// the search in the title or the series name, and any of the chosen values per filter.
    /// </summary>
    public static SmartListFilterDto FromBrowse(BrowseFilter browse)
    {
        var groups = new List<SmartListGroupDto>();
        void AnyOf(params SmartListRuleDto[] rules)
        {
            groups.Add(new SmartListGroupDto { Joiner = SmartListJoiner.Or, Rules = rules.ToList() });
        }

        // Text fields match one value each: "any of" is one Is rule per value
        SmartListRuleDto[] Each(SmartListField field, List<string> values)
        {
            return values.Select(x => new SmartListRuleDto { Field = field, Operator = SmartListOperator.Is, Text = x }).ToArray();
        }

        string search = browse?.Search?.Trim();
        if (!string.IsNullOrEmpty(search))
        {
            AnyOf(
                new SmartListRuleDto { Field = SmartListField.Title, Operator = SmartListOperator.Contains, Text = search },
                new SmartListRuleDto { Field = SmartListField.SeriesName, Operator = SmartListOperator.Contains, Text = search });
        }

        if (browse?.ReadingStatus?.Count > 0)
        {
            AnyOf(new SmartListRuleDto { Field = SmartListField.ReadingStatus, Operator = SmartListOperator.AnyOf, Values = browse.ReadingStatus.Select(x => x.ToString()).ToList() });
        }

        if (browse?.Genres?.Count > 0)
        {
            AnyOf(new SmartListRuleDto { Field = SmartListField.Genres, Operator = SmartListOperator.AnyOf, Values = browse.Genres });
        }

        if (browse?.Publishers?.Count > 0)
        {
            AnyOf(Each(SmartListField.Publisher, browse.Publishers));
        }

        if (browse?.AgeRatings?.Count > 0)
        {
            AnyOf(Each(SmartListField.AgeRating, browse.AgeRatings));
        }

        if (browse?.YearFrom != null)
        {
            AnyOf(new SmartListRuleDto { Field = SmartListField.Year, Operator = SmartListOperator.GreaterOrEqual, Number = browse.YearFrom });
        }

        if (browse?.YearTo != null)
        {
            AnyOf(new SmartListRuleDto { Field = SmartListField.Year, Operator = SmartListOperator.LessOrEqual, Number = browse.YearTo });
        }

        return new SmartListFilterDto { Joiner = SmartListJoiner.And, Groups = groups };
    }

    /// <summary>True when a browse list has nothing to filter by (then it skips the filter).</summary>
    public static bool IsEmpty(BrowseFilter browse)
    {
        return FromBrowse(browse).Groups.Count == 0;
    }

    /// <summary>The condition for the whole filter; no groups = every book.</summary>
    public Expression<Func<Book, bool>> Build(SmartListFilterDto filter)
    {
        var groups = filter?.Groups ?? new List<SmartListGroupDto>();
        if (groups.Count > MaxGroups || groups.Sum(x => x.Rules?.Count ?? 0) > MaxRules)
        {
            throw ApiException.BadRequest($"A smart list can have at most {MaxGroups} groups and {MaxRules} rules.");
        }

        var built = groups.Where(x => x.Rules?.Count > 0).Select(BuildGroup).ToList();
        if (built.Count == 0)
        {
            return x => true;
        }

        return filter.Joiner == SmartListJoiner.Or ? built.Aggregate(Or) : built.Aggregate(And);
    }

    private Expression<Func<Book, bool>> BuildGroup(SmartListGroupDto group, int index)
    {
        var rules = group.Rules.Select((rule, i) => BuildRule(rule, $"Group {index + 1}, rule {i + 1}")).ToList();
        return group.Joiner switch
        {
            SmartListJoiner.Or => rules.Aggregate(Or),
            SmartListJoiner.Not => Not(rules.Aggregate(Or)),
            _ => rules.Aggregate(And)
        };
    }

    private Expression<Func<Book, bool>> BuildRule(SmartListRuleDto rule, string where)
    {
        if (rule.Field == null || rule.Operator == null || !Types.TryGetValue(rule.Field.Value, out var type))
        {
            throw ApiException.BadRequest($"{where}: choose a field and an operator.");
        }

        var field = rule.Field.Value;
        var op = rule.Operator.Value;
        var allowed = type switch
        {
            FieldType.Text => TextOperators,
            FieldType.List or FieldType.Choice => ListOperators,
            FieldType.Flag => FlagOperators,
            _ => RangeOperators
        };
        if (!allowed.Contains(op))
        {
            throw ApiException.BadRequest($"{where}: {op} doesn't work with {field}.");
        }

        return type switch
        {
            FieldType.Text => TextRule(field, op, rule.Text, where),
            FieldType.List => ListRule(field, op, rule.Values, where),
            FieldType.Choice => ChoiceRule(field, op, rule.Values, where),
            FieldType.Number => NumberRule(field, op, rule.Number, rule.NumberTo, where),
            FieldType.Date => DateRule(field, op, rule.Date, rule.DateTo, where),
            _ => FlagRule(field, op, rule.Flag, where)
        };
    }

    // ---------------------------------------------------------------- Text

    private static Expression<Func<Book, bool>> TextRule(SmartListField field, SmartListOperator op, string text, string where)
    {
        string value = text?.Trim();
        if (string.IsNullOrEmpty(value))
        {
            throw ApiException.BadRequest($"{where}: enter a text.");
        }

        string escaped = EscapeLike(value);
        string contains = $"%{escaped}%";

        // File name = the file (or folder) name without its extension, wherever it lies in the library
        if (field == SmartListField.FileName)
        {
            string asFile = $"%/{escaped}.%";
            string asFolder = $"%/{escaped}";
            string atRootFile = $"{escaped}.%";
            Expression<Func<Book, bool>> named = x => EF.Functions.ILike(x.Path, asFile) || EF.Functions.ILike(x.Path, asFolder)
                                                      || EF.Functions.ILike(x.Path, atRootFile) || EF.Functions.ILike(x.Path, escaped);
            Expression<Func<Book, bool>> pathContains = x => EF.Functions.ILike(x.Path, contains);
            return op switch
            {
                SmartListOperator.Is => named,
                SmartListOperator.IsNot => Not(named),
                SmartListOperator.Contains => pathContains,
                _ => Not(pathContains)
            };
        }

        Expression<Func<Book, string>> selector = field switch
        {
            SmartListField.Title => x => x.Metadata.Title,
            SmartListField.Summary => x => x.Metadata.Summary,
            SmartListField.Publisher => x => x.Metadata.Publisher,
            SmartListField.Imprint => x => x.Metadata.Imprint,
            SmartListField.AgeRating => x => x.Metadata.AgeRating,
            SmartListField.SeriesName => x => x.Series.Name,
            _ => x => x.Series.Library.Name
        };

        return op switch
        {
            SmartListOperator.Is => On(selector, s => s != null && EF.Functions.ILike(s, escaped)),
            SmartListOperator.IsNot => On(selector, s => s == null || !EF.Functions.ILike(s, escaped)),
            SmartListOperator.Contains => On(selector, s => s != null && EF.Functions.ILike(s, contains)),
            _ => On(selector, s => s == null || !EF.Functions.ILike(s, contains))
        };
    }

    /// <summary>A text taken literally by ILIKE (its own % and _ don't act as wildcards).</summary>
    private static string EscapeLike(string value)
    {
        return value.Replace("\\", "\\\\").Replace("%", "\\%").Replace("_", "\\_");
    }

    // ---------------------------------------------------------------- Lists (names)

    private static Expression<Func<Book, bool>> ListRule(SmartListField field, SmartListOperator op, List<string> values, string where)
    {
        var lowered = (values ?? new List<string>()).Select(x => x?.Trim().ToLowerInvariant()).Where(x => !string.IsNullOrEmpty(x)).Distinct().ToList();
        if (lowered.Count == 0)
        {
            throw ApiException.BadRequest($"{where}: add at least one value.");
        }

        Expression<Func<Book, bool>> any = field switch
        {
            SmartListField.Tags => x => x.Tags.Any(t => lowered.Contains(t.Tag.NormalizedName)),
            SmartListField.SeriesTags => x => x.Series.Tags.Any(t => lowered.Contains(t.Tag.NormalizedName)),
            SmartListField.Genres => x => x.Metadata.Genres.Any(v => lowered.Contains(v.ToLower())),
            SmartListField.Writers => x => x.Metadata.Writers.Any(v => lowered.Contains(v.ToLower())),
            SmartListField.Pencillers => x => x.Metadata.Pencillers.Any(v => lowered.Contains(v.ToLower())),
            SmartListField.Inkers => x => x.Metadata.Inkers.Any(v => lowered.Contains(v.ToLower())),
            SmartListField.Colorists => x => x.Metadata.Colorists.Any(v => lowered.Contains(v.ToLower())),
            SmartListField.Letterers => x => x.Metadata.Letterers.Any(v => lowered.Contains(v.ToLower())),
            SmartListField.CoverArtists => x => x.Metadata.CoverArtists.Any(v => lowered.Contains(v.ToLower())),
            SmartListField.Editors => x => x.Metadata.Editors.Any(v => lowered.Contains(v.ToLower())),
            SmartListField.Characters => x => x.Metadata.Characters.Any(v => lowered.Contains(v.ToLower())),
            _ => x => x.Metadata.Teams.Any(v => lowered.Contains(v.ToLower()))
        };

        return op == SmartListOperator.AnyOf ? any : Not(any);
    }

    // ---------------------------------------------------------------- Choices (file type, reading status)

    private Expression<Func<Book, bool>> ChoiceRule(SmartListField field, SmartListOperator op, List<string> values, string where)
    {
        Expression<Func<Book, bool>> any;
        if (field == SmartListField.FileType)
        {
            var kinds = Parse<BookKind>(values, where);
            any = x => kinds.Contains(x.Kind);
        }
        else
        {
            var states = Parse<ReadingState>(values, where);
            bool unread = states.Contains(ReadingState.Unread);
            bool reading = states.Contains(ReadingState.Reading);
            bool finished = states.Contains(ReadingState.Finished);
            var userId = _userId;

            // The latest read-through decides: none = unread
            Expression<Func<Book, ReadingStatus?>> latest = x => x.ReadingSessions
                .Where(s => s.UserId == userId)
                .OrderByDescending(s => s.ReadthroughNumber)
                .Select(s => (ReadingStatus?)s.Status)
                .FirstOrDefault();
            any = On(latest, s => (unread && s == null) || (reading && s == ReadingStatus.Reading) || (finished && s == ReadingStatus.Finished));
        }

        return op == SmartListOperator.AnyOf ? any : Not(any);
    }

    private static List<T> Parse<T>(List<string> values, string where) where T : struct, Enum
    {
        var parsed = new List<T>();
        foreach (string value in values ?? new List<string>())
        {
            if (!Enum.TryParse(value, true, out T result))
            {
                throw ApiException.BadRequest($"{where}: unknown value \"{value}\".");
            }

            parsed.Add(result);
        }

        if (parsed.Count == 0)
        {
            throw ApiException.BadRequest($"{where}: choose at least one value.");
        }

        return parsed;
    }

    // ---------------------------------------------------------------- Numbers and dates

    private static Expression<Func<Book, bool>> NumberRule(SmartListField field, SmartListOperator op, double? number, double? numberTo, string where)
    {
        if (number == null || (op == SmartListOperator.Range && numberTo == null))
        {
            throw ApiException.BadRequest($"{where}: enter a number{(op == SmartListOperator.Range ? " for both ends" : "")}.");
        }

        // Size is entered in MB
        double scale = field == SmartListField.Size ? BytesPerMb : 1;
        double a = number.Value * scale;
        double b = (numberTo ?? 0) * scale;
        double low = Math.Min(a, b);
        double high = Math.Max(a, b);

        Expression<Func<Book, double?>> selector = field switch
        {
            SmartListField.Size => x => x.SizeBytes,
            SmartListField.PageCount => x => x.PageCount,
            SmartListField.Year => x => x.Metadata.Year,
            SmartListField.Month => x => x.Metadata.Month,
            _ => x => x.Metadata.Day
        };

        return op switch
        {
            SmartListOperator.Equals => On(selector, v => v == a),
            SmartListOperator.NotEquals => On(selector, v => v == null || v != a),
            SmartListOperator.Greater => On(selector, v => v > a),
            SmartListOperator.GreaterOrEqual => On(selector, v => v >= a),
            SmartListOperator.Less => On(selector, v => v < a),
            SmartListOperator.LessOrEqual => On(selector, v => v <= a),
            _ => On(selector, v => v >= low && v <= high)
        };
    }

    /// <summary>Dates are whole days (UTC): "= 2026-12-01" is any time that day; ranges include both ends.</summary>
    private static Expression<Func<Book, bool>> DateRule(SmartListField field, SmartListOperator op, DateOnly? date, DateOnly? dateTo, string where)
    {
        if (date == null || (op == SmartListOperator.Range && dateTo == null))
        {
            throw ApiException.BadRequest($"{where}: choose a date{(op == SmartListOperator.Range ? " for both ends" : "")}.");
        }

        var first = date.Value;
        var last = op == SmartListOperator.Range ? dateTo.Value : date.Value;
        if (last < first)
        {
            (first, last) = (last, first);
        }

        var start = first.ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc);
        var end = last.AddDays(1).ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc);

        Expression<Func<Book, DateTime>> selector = field == SmartListField.DateAdded ? x => x.CreatedAt : x => x.UpdatedAt;
        return op switch
        {
            SmartListOperator.Equals or SmartListOperator.Range => On(selector, v => v >= start && v < end),
            SmartListOperator.NotEquals => On(selector, v => v < start || v >= end),
            SmartListOperator.Greater => On(selector, v => v >= end),
            SmartListOperator.GreaterOrEqual => On(selector, v => v >= start),
            SmartListOperator.Less => On(selector, v => v < start),
            _ => On(selector, v => v < end)
        };
    }

    // ---------------------------------------------------------------- Yes/no

    private Expression<Func<Book, bool>> FlagRule(SmartListField field, SmartListOperator op, bool? flag, string where)
    {
        if (flag == null)
        {
            throw ApiException.BadRequest($"{where}: choose yes or no.");
        }

        var userId = _userId;
        var favorites = _db.Favorites;
        var wantToRead = _db.WantToRead;
        Expression<Func<Book, bool>> yes = field switch
        {
            SmartListField.Favorite => x => favorites.Any(m => m.UserId == userId && m.BookId == x.Id),
            SmartListField.WantToRead => x => wantToRead.Any(m => m.UserId == userId && m.BookId == x.Id),
            SmartListField.SeriesFavorite => x => favorites.Any(m => m.UserId == userId && m.SeriesId == x.SeriesId),
            _ => x => wantToRead.Any(m => m.UserId == userId && m.SeriesId == x.SeriesId)
        };

        // "is yes" / "is not no" = yes
        return flag.Value == (op == SmartListOperator.Is) ? yes : Not(yes);
    }

    // ---------------------------------------------------------------- Combining conditions

    /// <summary>test(selector(book)) as one condition on Book.</summary>
    private static Expression<Func<Book, bool>> On<T>(Expression<Func<Book, T>> selector, Expression<Func<T, bool>> test)
    {
        var body = new Replace(test.Parameters[0], selector.Body).Visit(test.Body);
        return Expression.Lambda<Func<Book, bool>>(body, selector.Parameters);
    }

    private static Expression<Func<Book, bool>> And(Expression<Func<Book, bool>> a, Expression<Func<Book, bool>> b)
    {
        return Expression.Lambda<Func<Book, bool>>(Expression.AndAlso(a.Body, new Replace(b.Parameters[0], a.Parameters[0]).Visit(b.Body)), a.Parameters);
    }

    private static Expression<Func<Book, bool>> Or(Expression<Func<Book, bool>> a, Expression<Func<Book, bool>> b)
    {
        return Expression.Lambda<Func<Book, bool>>(Expression.OrElse(a.Body, new Replace(b.Parameters[0], a.Parameters[0]).Visit(b.Body)), a.Parameters);
    }

    private static Expression<Func<Book, bool>> Not(Expression<Func<Book, bool>> a)
    {
        return Expression.Lambda<Func<Book, bool>>(Expression.Not(a.Body), a.Parameters);
    }

    /// <summary>Swaps one expression for another (a lambda's parameter for the book or for the selected value).</summary>
    private class Replace : ExpressionVisitor
    {
        private readonly Expression _from;
        private readonly Expression _to;

        public Replace(Expression from, Expression to)
        {
            _from = from;
            _to = to;
        }

        public override Expression Visit(Expression node)
        {
            return node == _from ? _to : base.Visit(node);
        }
    }
}
