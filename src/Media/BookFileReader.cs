using System;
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
    /// Metadata from the name alone: for image folders (which have no metadata file) and for unreadable files.
    /// </summary>
    public static BookMetadata FromName(string path, BookKind kind)
    {
        // Folder names keep everything ("Issue 1.5"); file names lose their extension
        string name = kind == BookKind.ImageFolder ? Path.GetFileName(path) : Path.GetFileNameWithoutExtension(path);
        var metadata = new BookMetadata();
        ApplyFallbacks(metadata, name);
        return metadata;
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
        int pageCount = 0;
        IArchiveEntry comicInfo = null;

        foreach (var entry in archive.Entries.Where(x => !x.IsDirectory && x.Key != null))
        {
            // Skip anything inside ignored folders (e.g. __MACOSX/) and hidden files
            string[] parts = entry.Key.Split('/', '\\');
            if (parts.Any(MediaFormats.IsIgnored))
            {
                continue;
            }

            string name = parts[^1];
            if (MediaFormats.IsImage(name))
            {
                pageCount++;
            }
            else if (name.Equals("ComicInfo.xml", StringComparison.OrdinalIgnoreCase)
                     && (comicInfo == null || parts.Length == 1))
            {
                // Prefer the one in the archive root
                comicInfo = entry;
            }
        }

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

    /// <summary>File/folder name as title and number source when the file has none; derived sort fields.</summary>
    private static void ApplyFallbacks(BookMetadata metadata, string name)
    {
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
