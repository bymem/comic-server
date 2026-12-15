using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using ComicServer.Models;
using ComicServer.Models.ModelsDal;
using SharpCompress.Archives;
using SharpCompress.Common;
using UglyToad.PdfPig;

namespace ComicServer.Media;

/// <summary>What the scanner learns from opening a book file.</summary>
public class BookFileInfo
{
    /// <summary>The real format (a .cbz that is really a RAR is reported as Cbr).</summary>
    public BookKind Kind { get; set; }

    public int PageCount { get; set; }
    public BookMetadata Metadata { get; set; }
}

/// <summary>
/// Opens a book file and reads its page count and metadata (spec 3.4–3.5). Throws when the file can't be
/// read; the scanner then stores the book with status Error.
/// </summary>
public static class BookFileReader
{
    public static BookFileInfo ReadFile(string path, BookKind kindFromExtension)
    {
        var info = kindFromExtension switch
        {
            BookKind.Cbz or BookKind.Cbr => ReadArchive(path),
            BookKind.Epub => ReadEpub(path),
            BookKind.Pdf => ReadPdf(path),
            _ => throw new ArgumentOutOfRangeException(nameof(kindFromExtension), kindFromExtension, null)
        };

        ApplyFallbacks(info.Metadata, Path.GetFileNameWithoutExtension(path));
        return info;
    }

    /// <summary>
    /// Metadata from the name alone, for unreadable files.
    /// </summary>
    public static BookMetadata FromName(string path, BookKind kind)
    {
        // Folder names keep everything ("Issue 1.5"); file names lose their extension
        string name = kind == BookKind.ImageFolder ? Path.GetFileName(path) : Path.GetFileNameWithoutExtension(path);
        var metadata = new BookMetadata();
        ApplyFallbacks(metadata, name);
        return metadata;
    }

    /// <summary>
    /// Metadata of an image-folder book: a ComicInfo.xml in the folder (any letter case) if there is one,
    /// with the folder name filling what it leaves out.
    /// </summary>
    public static BookMetadata FromFolder(string path)
    {
        var metadata = new BookMetadata();
        var comicInfo = new DirectoryInfo(path).EnumerateFiles().FirstOrDefault(x => IsComicInfo(x.Name));
        if (comicInfo != null)
        {
            try
            {
                using var stream = comicInfo.OpenRead();
                ComicInfoParser.Parse(stream, metadata);
            }
            catch (System.Xml.XmlException)
            {
                // A broken ComicInfo.xml doesn't make the book unreadable — fall back to the folder name
                metadata = new BookMetadata();
            }
        }

        ApplyFallbacks(metadata, Path.GetFileName(path));
        return metadata;
    }

    public static bool IsComicInfo(string fileName)
    {
        return fileName.Equals("ComicInfo.xml", StringComparison.OrdinalIgnoreCase);
    }

    private static BookFileInfo ReadArchive(string path)
    {
        // Detects the format from the content, not the extension
        using var archive = ArchiveFactory.Open(path);

        var kind = archive.Type switch
        {
            ArchiveType.Zip => BookKind.Cbz,
            ArchiveType.Rar => BookKind.Cbr,
            _ => throw new InvalidDataException($"Unsupported archive type: {archive.Type}.")
        };

        var metadata = new BookMetadata();
        int pageCount = ImageEntries(archive).Count();

        // Prefer the ComicInfo.xml in the archive root
        var comicInfo = UsableEntries(archive)
            .Where(x => IsComicInfo(Path.GetFileName(x.Key)))
            .OrderBy(x => x.Key.Count(c => c == '/' || c == '\\'))
            .FirstOrDefault();

        // An archive without images can't be read as a comic; it belongs in the Problems list
        if (pageCount == 0)
        {
            throw new InvalidDataException("No images found.");
        }

        if (comicInfo != null)
        {
            try
            {
                using var stream = comicInfo.OpenEntryStream();
                ComicInfoParser.Parse(stream, metadata);
            }
            catch (System.Xml.XmlException)
            {
                // A broken ComicInfo.xml doesn't make the book unreadable — fall back to the file name
            }
        }

        return new BookFileInfo { Kind = kind, PageCount = pageCount, Metadata = metadata };
    }

    /// <summary>The page images of an archive (unsorted). Shared with the cover extraction.</summary>
    public static IEnumerable<IArchiveEntry> ImageEntries(IArchive archive)
    {
        return UsableEntries(archive).Where(x => MediaFormats.IsImage(x.Key));
    }

    /// <summary>Files in the archive, without anything inside ignored folders (e.g. __MACOSX/) or hidden files.</summary>
    private static IEnumerable<IArchiveEntry> UsableEntries(IArchive archive)
    {
        return archive.Entries.Where(x => !x.IsDirectory && x.Key != null
                                          && !x.Key.Split('/', '\\').Any(MediaFormats.IsIgnored));
    }

    private static BookFileInfo ReadEpub(string path)
    {
        var metadata = new BookMetadata();
        EpubParser.Parse(path, metadata);
        return new BookFileInfo { Kind = BookKind.Epub, PageCount = 0, Metadata = metadata };
    }

    private static BookFileInfo ReadPdf(string path)
    {
        using var document = PdfDocument.Open(path);
        var metadata = new BookMetadata
        {
            Title = NullIfEmpty(document.Information.Title),
        };

        string author = NullIfEmpty(document.Information.Author);
        if (author != null)
        {
            metadata.Writers = author.Split([';', '&'], StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries).ToList();
        }

        return new BookFileInfo { Kind = BookKind.Pdf, PageCount = document.NumberOfPages, Metadata = metadata };
    }

    /// <summary>
    /// Titles tools write when a book has none (Calibre: "Unknown"); they count as no title. Compared
    /// case-insensitively.
    /// </summary>
    private static readonly HashSet<string> PlaceholderTitles = new(StringComparer.OrdinalIgnoreCase) { "Unknown", "Untitled", "No title" };

    public static bool IsPlaceholderTitle(string title)
    {
        return string.IsNullOrWhiteSpace(title) || PlaceholderTitles.Contains(title.Trim());
    }

    /// <summary>
    /// A file name made readable when it is clearly a slug (no spaces): dashes and underscores become spaces
    /// and the first letter is capitalised ("a-family-secret" → "A family secret"). Other names stay as they are.
    /// </summary>
    public static string TidyName(string name)
    {
        if (name.Contains(' ') || !(name.Contains('-') || name.Contains('_')))
        {
            return name;
        }

        string spaced = string.Join(' ', name.Split(['-', '_'], StringSplitOptions.RemoveEmptyEntries));
        return spaced.Length == 0 ? name : char.ToUpperInvariant(spaced[0]) + spaced[1..];
    }

    /// <summary>File/folder name as title and number source when the file has none; derived sort fields.</summary>
    private static void ApplyFallbacks(BookMetadata metadata, string name)
    {
        if (IsPlaceholderTitle(metadata.Title))
        {
            metadata.Title = null;
        }

        metadata.Title ??= name;
        metadata.Number ??= FileNameParser.ParseNumber(name);
        metadata.SortTitle = metadata.Title;
        metadata.NumberSort = FileNameParser.ToSortNumber(metadata.Number);
    }

    private static string NullIfEmpty(string value)
    {
        return string.IsNullOrWhiteSpace(value) ? null : value.Trim();
    }
}
