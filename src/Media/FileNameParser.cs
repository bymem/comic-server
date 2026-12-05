using System.Globalization;
using System.Text.RegularExpressions;

namespace ComicServer.Media;

/// <summary>Metadata fallback from a file or folder name, e.g. "Batman (2016) Issue 012 (Digital)" → number 12.</summary>
public static partial class FileNameParser
{
    // (...) and [...] usually hold years, scan groups or quality tags — not the issue number
    [GeneratedRegex(@"\([^)]*\)|\[[^\]]*\]")]
    private static partial Regex BracketsRegex();

    // A number at a word boundary, optionally with a decimal part ("12", "012", "1.5"); the last one wins
    [GeneratedRegex(@"(?<![\p{L}\d.])(\d+(?:\.\d+)?)(?![\p{L}\d])")]
    private static partial Regex NumberRegex();

    [GeneratedRegex(@"^\s*(\d+(?:\.\d+)?)")]
    private static partial Regex LeadingNumberRegex();

    /// <summary>The issue/chapter number in a name, or null.</summary>
    public static string ParseNumber(string name)
    {
        string cleaned = BracketsRegex().Replace(name, " ");
        var matches = NumberRegex().Matches(cleaned);
        if (matches.Count == 0)
        {
            return null;
        }

        // "012" → "12"
        string number = matches[^1].Groups[1].Value.TrimStart('0');
        if (number.Length == 0 || number.StartsWith('.'))
        {
            number = "0" + number;
        }

        return number;
    }

    /// <summary>The numeric value of a number like "1.5" or "12 Annual", for ordering; null when it doesn't start with a number.</summary>
    public static decimal? ToSortNumber(string number)
    {
        if (string.IsNullOrWhiteSpace(number))
        {
            return null;
        }

        var match = LeadingNumberRegex().Match(number);
        if (match.Success && decimal.TryParse(match.Groups[1].Value, NumberStyles.Number, CultureInfo.InvariantCulture, out decimal value))
        {
            return value;
        }

        return null;
    }
}
