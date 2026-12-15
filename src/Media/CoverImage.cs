using System;
using System.IO;
using System.Linq;
using ComicServer.Models;
using PDFtoImage;
using SharpCompress.Archives;
using SkiaSharp;

namespace ComicServer.Media;

/// <summary>Result of making a book's thumbnails.</summary>
public class ThumbnailResult
{
    /// <summary>Size of the grid thumbnail.</summary>
    public int Width { get; set; }
    public int Height { get; set; }

    public string Thumbhash { get; set; }
}

/// <summary>
/// Finds a book's cover (spec 3.8) and writes the grid + detail WebP thumbnails and the ThumbHash.
/// - comics / image folders: the first image in natural order
/// - EPUB: the declared cover image, else the first image
/// - PDF: the first page, rendered with PDFium
/// An admin can pick another page (not for EPUB); a page the file no longer has falls back to the first.
/// </summary>
public static class CoverImage
{
    public const int GridWidth = 400;
    public const int DetailWidth = 800;
    private const int WebpQuality = 80;

    /// <summary>Width of the small page images in the reader's thumbnail strip.</summary>
    public const int PageThumbnailWidth = 200;

    /// <summary>Writes both thumbnails. Returns null when the book has no usable cover image.</summary>
    public static ThumbnailResult CreateThumbnails(string bookPath, BookKind kind, int? coverPage, string gridPath, string detailPath)
    {
        using var cover = LoadChosenPage(bookPath, kind, coverPage) ?? LoadCover(bookPath, kind);
        if (cover == null)
        {
            return null;
        }

        ThumbnailResult result;
        using (var grid = Resize(cover, GridWidth))
        {
            Save(grid, gridPath);
            result = new ThumbnailResult
            {
                Width = grid.Width,
                Height = grid.Height,
                Thumbhash = Convert.ToBase64String(CreateThumbHash(grid))
            };
        }

        using (var detail = Resize(cover, DetailWidth))
        {
            Save(detail, detailPath);
        }

        return result;
    }

    // ---------------------------------------------------------------- Finding the cover

    /// <summary>
    /// The admin's chosen page, or null when none is chosen or it can't be read (the file changed and no
    /// longer has that page): then the usual cover is used.
    /// </summary>
    private static SKBitmap LoadChosenPage(string bookPath, BookKind kind, int? page)
    {
        if (page is not > 1 || kind == BookKind.Epub)
        {
            return null;
        }

        try
        {
            if (kind == BookKind.Pdf)
            {
                return RenderPdfPage(bookPath, page.Value - 1);
            }

            var pages = BookPages.ListPages(bookPath, kind);
            return page.Value <= pages.Count ? Decode(BookPages.ReadPage(bookPath, kind, pages, page.Value).Data) : null;
        }
        catch (Exception)
        {
            return null;
        }
    }

    private static SKBitmap LoadCover(string bookPath, BookKind kind)
    {
        return kind switch
        {
            BookKind.Cbz or BookKind.Cbr => Decode(ReadFirstArchiveImage(bookPath)),
            BookKind.ImageFolder => Decode(ReadFirstFolderImage(bookPath)),
            BookKind.Epub => Decode(EpubParser.ReadCover(bookPath)),
            BookKind.Pdf => RenderPdfPage(bookPath, 0),
            _ => null
        };
    }

    private static byte[] ReadFirstArchiveImage(string path)
    {
        using var archive = ArchiveFactory.Open(path);
        var first = BookFileReader.ImageEntries(archive).MinBy(x => x.Key, NaturalStringComparer.Instance);
        if (first == null)
        {
            return null;
        }

        using var stream = first.OpenEntryStream();
        using var memory = new MemoryStream();
        stream.CopyTo(memory);
        return memory.ToArray();
    }

    private static byte[] ReadFirstFolderImage(string folder)
    {
        string first = Directory.EnumerateFiles(folder)
            .Where(x => !MediaFormats.IsIgnored(Path.GetFileName(x)) && MediaFormats.IsImage(x))
            .MinBy(x => x, NaturalStringComparer.Instance);
        return first == null ? null : File.ReadAllBytes(first);
    }

    /// <summary>A PDF page (0 = first) rendered at detail width.</summary>
    private static SKBitmap RenderPdfPage(string path, int index)
    {
        // PDFium ships for these platforms only (the server runs on Linux)
        if (OperatingSystem.IsLinux() || OperatingSystem.IsMacOS() || OperatingSystem.IsWindows())
        {
            using var stream = File.OpenRead(path);
            return Conversion.ToImage(stream, page: index, options: new RenderOptions(Width: DetailWidth, WithAspectRatio: true));
        }

        throw new PlatformNotSupportedException("PDF rendering isn't available on this platform.");
    }

    /// <summary>A page shrunk for the reader's thumbnail strip, as WebP.</summary>
    public static byte[] CreatePageThumbnail(byte[] page)
    {
        using var decoded = Decode(page, PageThumbnailWidth) ?? throw new InvalidDataException("The page image is empty.");
        using var small = Resize(decoded, PageThumbnailWidth);
        using var image = SKImage.FromBitmap(small);
        using var data = image.Encode(SKEncodedImageFormat.Webp, WebpQuality);
        return data.ToArray();
    }

    // ---------------------------------------------------------------- Images

    /// <summary>
    /// Decodes an image, letting the decoder shrink it on the way (JPEG can decode at 1/2, 1/4, 1/8 size)
    /// so big pages don't need a full-size decode just to make an 800 px thumbnail.
    /// </summary>
    private static SKBitmap Decode(byte[] data, int maxWidth = DetailWidth)
    {
        if (data == null || data.Length == 0)
        {
            return null;
        }

        using var codec = SKCodec.Create(new SKMemoryStream(data));
        if (codec == null)
        {
            throw new InvalidDataException("The cover image can't be decoded.");
        }

        var size = codec.Info.Size;
        if (size.Width > maxWidth)
        {
            size = codec.GetScaledDimensions(maxWidth / (float)size.Width);
        }

        var info = new SKImageInfo(size.Width, size.Height, SKColorType.Rgba8888, SKAlphaType.Premul);
        return SKBitmap.Decode(codec, info)
               ?? throw new InvalidDataException("The cover image can't be decoded.");
    }

    /// <summary>Scales to the given width (never up), keeping the aspect ratio.</summary>
    private static SKBitmap Resize(SKBitmap source, int width)
    {
        if (source.Width <= width)
        {
            return source.Copy();
        }

        int height = Math.Max(1, (int)Math.Round(source.Height * (width / (double)source.Width)));
        var info = new SKImageInfo(width, height, SKColorType.Rgba8888, SKAlphaType.Premul);
        return source.Resize(info, new SKSamplingOptions(SKCubicResampler.Mitchell))
               ?? throw new InvalidOperationException("Resizing the cover failed.");
    }

    /// <summary>Writes a WebP via a temporary file, so a half-written thumbnail is never served.</summary>
    private static void Save(SKBitmap bitmap, string path)
    {
        Directory.CreateDirectory(Path.GetDirectoryName(path));
        string temp = path + ".tmp";

        using (var image = SKImage.FromBitmap(bitmap))
        using (var data = image.Encode(SKEncodedImageFormat.Webp, WebpQuality))
        using (var file = File.Create(temp))
        {
            data.SaveTo(file);
        }

        File.Move(temp, path, overwrite: true);
    }

    /// <summary>
    /// ThumbHash of the cover shrunk to fit 100×100. The pixels are premultiplied RGBA, which equals the
    /// unpremultiplied RGBA ThumbHash expects for opaque covers (nearly all); for transparent ones the
    /// placeholder is just slightly darker.
    /// </summary>
    private static byte[] CreateThumbHash(SKBitmap cover)
    {
        double scale = Math.Min(1, Math.Min(100.0 / cover.Width, 100.0 / cover.Height));
        int w = Math.Max(1, (int)Math.Round(cover.Width * scale));
        int h = Math.Max(1, (int)Math.Round(cover.Height * scale));

        var info = new SKImageInfo(w, h, SKColorType.Rgba8888, SKAlphaType.Premul);
        using var small = cover.Resize(info, new SKSamplingOptions(SKFilterMode.Linear, SKMipmapMode.None))
                          ?? throw new InvalidOperationException("Resizing the cover failed.");
        return ThumbHash.FromRgba(w, h, small.GetPixelSpan());
    }
}
