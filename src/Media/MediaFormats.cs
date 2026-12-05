using System;
using System.Collections.Generic;
using System.IO;
using ComicServer.Models;

namespace ComicServer.Media;

/// <summary>Which files and folders count as books, pages, or are ignored (spec 3.3).</summary>
public static class MediaFormats
{
    private static readonly HashSet<string> ImageExtensions = new(StringComparer.OrdinalIgnoreCase)
    {
        ".jpg", ".jpeg", ".png", ".webp", ".gif"
    };

    /// <summary>
    /// System/junk names that are always skipped (besides anything starting with "."). The last two are
    /// NAS housekeeping folders (Synology thumbnails / recycle bin) that would otherwise show up as series.
    /// </summary>
    private static readonly HashSet<string> IgnoredNames = new(StringComparer.OrdinalIgnoreCase)
    {
        "__MACOSX", "Thumbs.db", "desktop.ini", "@eaDir", "#recycle"
    };

    public static bool IsIgnored(string name)
    {
        return name.StartsWith('.') || IgnoredNames.Contains(name);
    }

    public static bool IsImage(string fileName)
    {
        return ImageExtensions.Contains(Path.GetExtension(fileName));
    }

    /// <summary>The book kind for a file in a Files library, by extension; null when it isn't a book file.</summary>
    public static BookKind? KindFromExtension(string fileName)
    {
        return Path.GetExtension(fileName).ToLowerInvariant() switch
        {
            ".cbz" or ".zip" => BookKind.Cbz,
            ".cbr" or ".rar" => BookKind.Cbr,
            ".epub" => BookKind.Epub,
            ".pdf" => BookKind.Pdf,
            _ => null
        };
    }
}
