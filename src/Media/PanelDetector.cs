using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using SkiaSharp;

namespace ComicServer.Media;

/// <summary>A panel on a page, as fractions (0–1) of the page's width and height.</summary>
public record PanelRect(float X, float Y, float Width, float Height);

/// <summary>A page's panels in reading order, for books read left to right and for books read right to left.</summary>
public record PanelLayout(List<PanelRect> LeftToRight, List<PanelRect> RightToLeft)
{
    public static readonly PanelLayout None = new([], []);
}

/// <summary>
/// Finds the panels on a comic page by its gutters (spec 4.9). The gutter colour is read from the page's edge
/// (light or dark); the page is then cut along gutters that run all the way across it, and each piece again,
/// until no piece can be cut (an XY cut). What's left are the panels. Works on pages with clear straight
/// gutters; slanted, overlapping or borderless layouts stay uncut, and the reader shows such pages whole.
/// Only positions and sizes are found: the reader zooms into the page itself.
/// </summary>
public static class PanelDetector
{
    /// <summary>Goes into the stored results' name: a better detector makes the old results be found again.</summary>
    public const int Version = 1;

    /// <summary>Pages are looked at this wide: plenty for gutters, and quick.</summary>
    private const int WorkWidth = 600;

    /// <summary>Light gutters are at least this bright, dark gutters at most this dark (0–255, JPEG noise allowed).</summary>
    private const int LightGutter = 200;
    private const int DarkGutter = 50;

    /// <summary>Share of the page's edge that must be gutter-coloured for the page to have gutters at all.</summary>
    private const double EdgeShare = 0.6;

    /// <summary>A line across a piece is gutter when this share of it is gutter-coloured (specks and noise allowed).</summary>
    private const double CleanLine = 0.985;

    /// <summary>A gutter is at least this many lines thick (at the work size).</summary>
    private const int MinGutter = 2;

    /// <summary>Smaller pieces are captions, page numbers, sound effects or specks, not panels (share of the page, share of its shorter side).</summary>
    private const double MinAreaShare = 0.015;
    private const double MinSideShare = 0.06;

    /// <summary>More than this many is a page the detector misreads: shown whole instead.</summary>
    private const int MaxPanels = 24;

    /// <summary>The panels of one page in reading order; none when there are none to find.</summary>
    public static PanelLayout Detect(byte[] image)
    {
        using var bitmap = Decode(image);
        if (bitmap == null)
        {
            return PanelLayout.None;
        }

        int width = bitmap.Width;
        int height = bitmap.Height;
        byte[] gray = Grayscale(bitmap);

        // The gutter colour: the page's edge is mostly light (white gutters) or mostly dark (black gutters)
        Func<byte, bool> isGutterColour = GutterColour(gray, width, height);
        if (isGutterColour == null)
        {
            return PanelLayout.None;
        }

        var gutter = new bool[gray.Length];
        for (int i = 0; i < gray.Length; i++)
        {
            gutter[i] = isGutterColour(gray[i]);
        }

        // The cut's order is the reading order: rows top to bottom, and within a row its columns from the side reading starts
        var mask = new Mask(gutter, width);
        var leftToRight = Panels(mask, width, height, rightToLeft: false);
        if (leftToRight.Count == 0)
        {
            return PanelLayout.None;
        }

        return new PanelLayout(leftToRight, Panels(mask, width, height, rightToLeft: true));
    }

    /// <summary>The page cut into panels, in reading order; empty when it isn't a page of panels.</summary>
    private static List<PanelRect> Panels(Mask mask, int width, int height, bool rightToLeft)
    {
        var pieces = new List<SKRectI>();
        Cut(mask, new SKRectI(0, 0, width, height), rightToLeft, pieces);

        var panels = pieces
            .Where(box => box.Width * box.Height >= MinAreaShare * width * height
                          && Math.Min(box.Width, box.Height) >= MinSideShare * Math.Min(width, height))
            .ToList();

        // One piece is the whole page (a splash page); too many is a misread
        if (panels.Count < 2 || panels.Count > MaxPanels)
        {
            return [];
        }

        return panels
            .Select(box => new PanelRect(
                Round(box.Left / (float)width),
                Round(box.Top / (float)height),
                Round(box.Width / (float)width),
                Round(box.Height / (float)height)))
            .ToList();
    }

    /// <summary>Which pixels are gutter-coloured, with a quick test of whole lines.</summary>
    private sealed class Mask(bool[] gutter, int width)
    {
        public bool CleanRow(int y, int left, int right)
        {
            int clean = 0;
            for (int x = left; x < right; x++)
            {
                clean += gutter[y * width + x] ? 1 : 0;
            }

            return clean >= CleanLine * (right - left);
        }

        public bool CleanColumn(int x, int top, int bottom)
        {
            int clean = 0;
            for (int y = top; y < bottom; y++)
            {
                clean += gutter[y * width + x] ? 1 : 0;
            }

            return clean >= CleanLine * (bottom - top);
        }
    }

    /// <summary>
    /// Trims the piece to its content, then cuts it along gutters running all the way across (rows first, then
    /// columns) and does the same with each part. A piece that can't be cut is a panel. Parts are visited in
    /// reading order: columns from the right for books read right to left.
    /// </summary>
    private static void Cut(Mask mask, SKRectI piece, bool rightToLeft, List<SKRectI> panels)
    {
        piece = Trim(mask, piece);
        if (piece.IsEmpty)
        {
            return;
        }

        var parts = Split(piece.Top, piece.Bottom, y => mask.CleanRow(y, piece.Left, piece.Right));
        if (parts.Count > 1)
        {
            foreach (var (from, to) in parts)
            {
                Cut(mask, new SKRectI(piece.Left, from, piece.Right, to), rightToLeft, panels);
            }

            return;
        }

        parts = Split(piece.Left, piece.Right, x => mask.CleanColumn(x, piece.Top, piece.Bottom));
        if (parts.Count > 1)
        {
            if (rightToLeft)
            {
                parts.Reverse();
            }

            foreach (var (from, to) in parts)
            {
                Cut(mask, new SKRectI(from, piece.Top, to, piece.Bottom), rightToLeft, panels);
            }

            return;
        }

        panels.Add(piece);
    }

    /// <summary>The piece without the gutter round its edges; empty when it is all gutter.</summary>
    private static SKRectI Trim(Mask mask, SKRectI piece)
    {
        int top = piece.Top, bottom = piece.Bottom, left = piece.Left, right = piece.Right;
        while (top < bottom && mask.CleanRow(top, left, right))
        {
            top++;
        }

        while (bottom > top && mask.CleanRow(bottom - 1, left, right))
        {
            bottom--;
        }

        while (left < right && mask.CleanColumn(left, top, bottom))
        {
            left++;
        }

        while (right > left && mask.CleanColumn(right - 1, top, bottom))
        {
            right--;
        }

        return top < bottom && left < right ? new SKRectI(left, top, right, bottom) : SKRectI.Empty;
    }

    /// <summary>The stretches between gutters at least <see cref="MinGutter"/> lines thick (the piece's edges are already trimmed).</summary>
    private static List<(int From, int To)> Split(int start, int end, Func<int, bool> clean)
    {
        var parts = new List<(int, int)>();
        int from = start;
        int line = start;
        while (line < end)
        {
            if (!clean(line))
            {
                line++;
                continue;
            }

            int gap = line;
            while (line < end && clean(line))
            {
                line++;
            }

            if (line - gap >= MinGutter)
            {
                parts.Add((from, gap));
                from = line;
            }
        }

        parts.Add((from, end));
        return parts;
    }

    private static float Round(float value)
    {
        return MathF.Round(value, 4);
    }

    /// <summary>Decodes the page at about <see cref="WorkWidth"/> (the decoder shrinks JPEGs on the way).</summary>
    private static SKBitmap Decode(byte[] data)
    {
        if (data == null || data.Length == 0)
        {
            return null;
        }

        using var codec = SKCodec.Create(new SKMemoryStream(data));
        if (codec == null)
        {
            throw new InvalidDataException("The page image can't be decoded.");
        }

        var size = codec.Info.Size;
        if (size.Width > WorkWidth * 2)
        {
            size = codec.GetScaledDimensions(WorkWidth * 2 / (float)size.Width);
        }

        using var decoded = SKBitmap.Decode(codec, new SKImageInfo(size.Width, size.Height, SKColorType.Rgba8888, SKAlphaType.Premul))
                            ?? throw new InvalidDataException("The page image can't be decoded.");
        if (decoded.Width <= WorkWidth)
        {
            return decoded.Copy();
        }

        int height = Math.Max(1, (int)Math.Round(decoded.Height * (WorkWidth / (double)decoded.Width)));
        return decoded.Resize(new SKImageInfo(WorkWidth, height, SKColorType.Rgba8888, SKAlphaType.Premul), new SKSamplingOptions(SKFilterMode.Linear, SKMipmapMode.None));
    }

    private static byte[] Grayscale(SKBitmap bitmap)
    {
        var pixels = bitmap.GetPixelSpan();
        var gray = new byte[bitmap.Width * bitmap.Height];
        for (int i = 0; i < gray.Length; i++)
        {
            int r = pixels[i * 4];
            int g = pixels[i * 4 + 1];
            int b = pixels[i * 4 + 2];
            gray[i] = (byte)((r * 299 + g * 587 + b * 114) / 1000);
        }

        return gray;
    }

    /// <summary>Which pixels count as gutter: light or dark, by what most of the page's outer edge is. Null when it's neither.</summary>
    private static Func<byte, bool> GutterColour(byte[] gray, int width, int height)
    {
        int light = 0;
        int dark = 0;
        int total = 0;
        // The outer 3 pixels all round
        for (int y = 0; y < height; y++)
        {
            for (int x = 0; x < width; x++)
            {
                if (x >= 3 && x < width - 3 && y >= 3 && y < height - 3)
                {
                    x = width - 4;
                    continue;
                }

                byte value = gray[y * width + x];
                light += value >= LightGutter ? 1 : 0;
                dark += value <= DarkGutter ? 1 : 0;
                total++;
            }
        }

        if (light >= EdgeShare * total)
        {
            return value => value >= LightGutter;
        }

        if (dark >= EdgeShare * total)
        {
            return value => value <= DarkGutter;
        }

        return null;
    }
}
