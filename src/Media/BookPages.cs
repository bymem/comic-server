using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using ComicServer.Models;
using PDFtoImage;
using SharpCompress.Archives;
using SkiaSharp;

namespace ComicServer.Media;

/// <summary>
/// Reads the pages of image-based books: archive entries / folder images in natural order, and PDF pages
/// rendered to WebP. Page numbers are 1-based. Page order must match the scanner's page count and the cover.
/// </summary>
public static class BookPages
{
    /// <summary>PDF pages are rendered at this resolution (sharp on phones and tablets, ~1240 px wide for A4).</summary>
    public const int PdfDpi = 150;

    /// <summary>Most image headers fit well inside this; only when they don't is the whole image read.</summary>
    private const int HeaderBytes = 256 * 1024;

    /// <summary>
    /// The page names (archive entry keys or folder file paths) in reading order. PDF has no names: null.
    /// </summary>
    public static List<string> ListPages(string path, BookKind kind)
    {
        switch (kind)
        {
            case BookKind.Cbz:
            case BookKind.Cbr:
                using (var archive = ArchiveFactory.Open(path))
                {
                    return BookFileReader.ImageEntries(archive).Select(x => x.Key).Order(NaturalStringComparer.Instance).ToList();
                }
            case BookKind.ImageFolder:
                return Directory.EnumerateFiles(path)
                    .Where(x => !MediaFormats.IsIgnored(Path.GetFileName(x)) && MediaFormats.IsImage(x))
                    .Order(NaturalStringComparer.Instance)
                    .ToList();
            case BookKind.Pdf:
                return null;
            default:
                throw new NotSupportedException($"{kind} books have no pages.");
        }
    }

    /// <summary>
    /// Every page's size as width,height pairs. Archives are read in one pass and only as far as each
    /// image's header; PDF sizes come from the page boxes, scaled to the render resolution.
    /// </summary>
    public static int[] MeasurePages(string path, BookKind kind, List<string> pages)
    {
        if (kind == BookKind.Pdf)
        {
            using var stream = File.OpenRead(path);
            return GetPdfSizes(stream).SelectMany(x => new[] { ToPixels(x.Width), ToPixels(x.Height) }).ToArray();
        }

        var sizes = new int[pages.Count * 2];
        if (kind == BookKind.ImageFolder)
        {
            for (int i = 0; i < pages.Count; i++)
            {
                using var file = File.OpenRead(pages[i]);
                WriteSize(sizes, i, file);
            }

            return sizes;
        }

        var index = pages.Select((key, i) => (key, i)).ToDictionary(x => x.key, x => x.i);
        using var archive = ArchiveFactory.Open(path);
        if (archive.IsSolid)
        {
            // Solid RAR can only be decompressed front to back: one sequential pass
            using var reader = archive.ExtractAllEntries();
            while (reader.MoveToNextEntry())
            {
                if (!reader.Entry.IsDirectory && reader.Entry.Key != null && index.TryGetValue(reader.Entry.Key, out int i))
                {
                    using var entry = reader.OpenEntryStream();
                    WriteSize(sizes, i, entry);
                }
            }

            return sizes;
        }

        // Others have random access: open each page and read only its header
        foreach (var entry in BookFileReader.ImageEntries(archive))
        {
            if (index.TryGetValue(entry.Key, out int i))
            {
                using var stream = entry.OpenEntryStream();
                WriteSize(sizes, i, stream);
            }
        }

        return sizes;
    }

    /// <summary>One page's image bytes and content type. PDF pages are rendered (cache them, see ReaderService).</summary>
    public static (byte[] Data, string ContentType) ReadPage(string path, BookKind kind, List<string> pages, int number)
    {
        if (kind == BookKind.Pdf)
        {
            return (RenderPdfPage(path, number - 1), "image/webp");
        }

        string name = pages[number - 1];
        string contentType = ContentType(name);
        if (kind == BookKind.ImageFolder)
        {
            return (File.ReadAllBytes(name), contentType);
        }

        using var archive = ArchiveFactory.Open(path);
        using var memory = new MemoryStream();
        if (archive.IsSolid)
        {
            // Solid RAR can only be decompressed in order up to the wanted entry
            using var reader = archive.ExtractAllEntries();
            while (reader.MoveToNextEntry())
            {
                if (reader.Entry.Key == name)
                {
                    reader.WriteEntryTo(memory);
                    return (memory.ToArray(), contentType);
                }
            }

            throw new FileNotFoundException($"Page {number} is missing from the archive.");
        }

        var entry = archive.Entries.FirstOrDefault(x => x.Key == name)
                    ?? throw new FileNotFoundException($"Page {number} is missing from the archive.");
        using (var stream = entry.OpenEntryStream())
        {
            stream.CopyTo(memory);
        }

        return (memory.ToArray(), contentType);
    }

    /// <summary>
    /// Hands over every page <paramref name="wanted"/> picks, in one pass over the file: a solid RAR would
    /// otherwise be decompressed from the start again for every page. Not for PDF (render those per page).
    /// </summary>
    public static void ReadPages(string path, BookKind kind, List<string> pages, Func<int, bool> wanted, Action<int, byte[]> read)
    {
        if (kind == BookKind.ImageFolder)
        {
            for (int i = 0; i < pages.Count; i++)
            {
                if (wanted(i + 1))
                {
                    read(i + 1, File.ReadAllBytes(pages[i]));
                }
            }

            return;
        }

        // Entry key → page number
        var numbers = pages.Select((key, i) => (key, i)).ToDictionary(x => x.key, x => x.i + 1);
        using var archive = ArchiveFactory.Open(path);
        if (archive.IsSolid)
        {
            using var reader = archive.ExtractAllEntries();
            while (reader.MoveToNextEntry())
            {
                if (!reader.Entry.IsDirectory && reader.Entry.Key != null && numbers.TryGetValue(reader.Entry.Key, out int number) && wanted(number))
                {
                    using var memory = new MemoryStream();
                    reader.WriteEntryTo(memory);
                    read(number, memory.ToArray());
                }
            }

            return;
        }

        foreach (var entry in BookFileReader.ImageEntries(archive))
        {
            if (numbers.TryGetValue(entry.Key, out int number) && wanted(number))
            {
                using var memory = new MemoryStream();
                using (var stream = entry.OpenEntryStream())
                {
                    stream.CopyTo(memory);
                }

                read(number, memory.ToArray());
            }
        }
    }

    private static string ContentType(string name)
    {
        return Path.GetExtension(name).ToLowerInvariant() switch
        {
            ".png" => "image/png",
            ".webp" => "image/webp",
            ".gif" => "image/gif",
            _ => "image/jpeg"
        };
    }

    /// <summary>Reads just enough of the image to decode its header; the whole image when the header is further in.</summary>
    private static void WriteSize(int[] sizes, int index, Stream stream)
    {
        using var memory = new MemoryStream();
        var buffer = new byte[HeaderBytes];
        int read;
        while (memory.Length < HeaderBytes && (read = stream.Read(buffer, 0, (int)(HeaderBytes - memory.Length))) > 0)
        {
            memory.Write(buffer, 0, read);
        }

        var size = DecodeSize(memory.ToArray());
        if (size == null)
        {
            stream.CopyTo(memory);
            size = DecodeSize(memory.ToArray());
        }

        // An undecodable page still gets a slot (portrait guess) so the reader can show an error there
        var (width, height) = size ?? (1000, 1500);
        sizes[index * 2] = width;
        sizes[index * 2 + 1] = height;
    }

    private static (int Width, int Height)? DecodeSize(byte[] data)
    {
        using var codec = SKCodec.Create(new SKMemoryStream(data));
        if (codec == null || codec.Info.Width <= 0)
        {
            return null;
        }

        // Rotated JPEGs (EXIF) are displayed turned, so their sides swap
        bool rotated = codec.EncodedOrigin is SKEncodedOrigin.LeftTop or SKEncodedOrigin.RightTop or SKEncodedOrigin.RightBottom or SKEncodedOrigin.LeftBottom;
        return rotated ? (codec.Info.Height, codec.Info.Width) : (codec.Info.Width, codec.Info.Height);
    }

    // ---------------------------------------------------------------- PDF (PDFium ships for Linux/macOS/Windows only)

    private static IList<System.Drawing.SizeF> GetPdfSizes(Stream stream)
    {
        if (OperatingSystem.IsLinux() || OperatingSystem.IsMacOS() || OperatingSystem.IsWindows())
        {
            return Conversion.GetPageSizes(stream).ToList();
        }

        throw new PlatformNotSupportedException("PDF rendering isn't available on this platform.");
    }

    private static byte[] RenderPdfPage(string path, int index)
    {
        if (OperatingSystem.IsLinux() || OperatingSystem.IsMacOS() || OperatingSystem.IsWindows())
        {
            using var stream = File.OpenRead(path);
            using var bitmap = Conversion.ToImage(stream, page: index, options: new RenderOptions(Dpi: PdfDpi, WithAnnotations: true));
            using var image = SKImage.FromBitmap(bitmap);
            using var data = image.Encode(SKEncodedImageFormat.Webp, 85);
            return data.ToArray();
        }

        throw new PlatformNotSupportedException("PDF rendering isn't available on this platform.");
    }

    /// <summary>
    /// PDF points (1/72 inch) to pixels at the render resolution. PDFium may round the rendered image 1 px
    /// differently; the reader only uses the sizes for the page's shape, so that doesn't matter.
    /// </summary>
    private static int ToPixels(float points)
    {
        return Math.Max(1, (int)Math.Round(points * PdfDpi / 72.0));
    }
}
