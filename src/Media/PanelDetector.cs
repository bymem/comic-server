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
/// Finds the panels on a comic page by its gutters (spec 4.9): the page is cut along gutters that run all the way
/// across it, and each piece again, until no piece can be cut (an XY cut). What's left are the panels. A gutter
/// line is light or dark (white gutters inside a scan's black frame work too) and may be crossed once by art or a
/// speech balloon. Works on pages with clear straight gutters; slanted, overlapping or borderless layouts and
/// night scenes on black gutters stay uncut, and the reader shows such pages whole.
/// Only positions and sizes are found: the reader zooms into the page itself.
/// </summary>
public static class PanelDetector
{
    /// <summary>Goes into the stored results' name: a better detector makes the old results be found again.</summary>
    public const int Version = 3;

    /// <summary>Pages are looked at this wide: plenty for gutters, and quick.</summary>
    private const int WorkWidth = 600;

    /// <summary>Light gutters are at least this bright, dark gutters at most this dark (0–255, JPEG noise allowed).</summary>
    private const int LightGutter = 200;
    private const int DarkGutter = 50;

    /// <summary>A line across a piece is gutter when this share of it is one gutter colour (specks and noise allowed)...</summary>
    private const double CleanLine = 0.985;

    /// <summary>...or this share, with the rest in one stretch away from its ends (art or a balloon crossing the gutter).</summary>
    private const double CrossedLine = 0.75;

    /// <summary>Gaps up to this many pixels within the crossing stretch still count as one stretch.</summary>
    private const int CrossingGap = 3;

    /// <summary>A gutter is at least this many lines thick (at the work size).</summary>
    private const int MinGutter = 2;

    /// <summary>Smaller pieces are captions, page numbers, sound effects or specks, not panels (share of the page, share of its shorter side).</summary>
    private const double MinAreaShare = 0.015;
    private const double MinSideShare = 0.06;

    /// <summary>
    /// Pieces narrower than this (share of the page's width) are slivers cut off a panel along a line in its art,
    /// not panels: joined to the piece beside them.
    /// </summary>
    private const double SliverShare = 0.15;

    /// <summary>A sliver is beside a piece when they share this much of the sliver's height.</summary>
    private const double BesideShare = 0.8;

    /// <summary>More than this many is a page the detector misreads: shown whole instead.</summary>
    private const int MaxPanels = 24;

    /// <summary>Panels cover at least this share of a comic page; less is a page of text or an ad cut into pieces.</summary>
    private const double MinCoverage = 0.45;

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

        // The cut's order is the reading order: rows top to bottom, and within a row its columns from the side reading starts
        var mask = new Mask(gray, width);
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
        JoinSlivers(panels, width);

        // One piece is the whole page (a splash page); too many, or too little of the page, is a misread
        if (panels.Count < 2 || panels.Count > MaxPanels || panels.Sum(box => (long)box.Width * box.Height) < MinCoverage * width * height)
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

    /// <summary>Joins each sliver to the closest piece left or right of it, in that piece's place in the reading order.</summary>
    private static void JoinSlivers(List<SKRectI> pieces, int width)
    {
        for (int i = 0; i < pieces.Count; i++)
        {
            var sliver = pieces[i];
            if (sliver.Width >= SliverShare * width)
            {
                continue;
            }

            int best = -1;
            int bestDistance = int.MaxValue;
            for (int j = 0; j < pieces.Count; j++)
            {
                var other = pieces[j];
                int shared = Math.Min(sliver.Bottom, other.Bottom) - Math.Max(sliver.Top, other.Top);
                int distance = Math.Max(other.Left - sliver.Right, sliver.Left - other.Right);
                if (j != i && shared >= BesideShare * sliver.Height && distance < bestDistance)
                {
                    best = j;
                    bestDistance = distance;
                }
            }

            if (best < 0)
            {
                continue;
            }

            var target = pieces[best];
            pieces[best] = new SKRectI(
                Math.Min(target.Left, sliver.Left), Math.Min(target.Top, sliver.Top),
                Math.Max(target.Right, sliver.Right), Math.Max(target.Bottom, sliver.Bottom));
            pieces.RemoveAt(i);

            // Start over: the joined piece may now be beside another sliver
            i = -1;
        }
    }

    /// <summary>Tells whether a line across a piece of the page (a row or a column) is gutter.</summary>
    private sealed class Mask(byte[] gray, int width)
    {
        public bool CleanRow(int y, int left, int right)
        {
            return Clean(y * width + left, 1, right - left);
        }

        public bool CleanColumn(int x, int top, int bottom)
        {
            return Clean(top * width + x, width, bottom - top);
        }

        private bool Clean(int start, int step, int count)
        {
            int light = 0;
            int dark = 0;
            for (int i = 0, pixel = start; i < count; i++, pixel += step)
            {
                byte value = gray[pixel];
                if (value >= LightGutter)
                {
                    light++;
                }
                else if (value <= DarkGutter)
                {
                    dark++;
                }
            }

            return IsGutter(start, step, count, light, lightGutter: true) || IsGutter(start, step, count, dark, lightGutter: false);
        }

        private bool IsGutter(int start, int step, int count, int matching, bool lightGutter)
        {
            if (matching >= CleanLine * count)
            {
                return true;
            }

            return matching >= CrossedLine * count && CrossedOnce(start, step, count, lightGutter);
        }

        /// <summary>The pixels that aren't the gutter colour are one stretch, away from both ends of the line.</summary>
        private bool CrossedOnce(int start, int step, int count, bool lightGutter)
        {
            int first = -1;
            int last = -1;
            for (int i = 0, pixel = start; i < count; i++, pixel += step)
            {
                byte value = gray[pixel];
                bool gutterColour = lightGutter ? value >= LightGutter : value <= DarkGutter;
                if (gutterColour)
                {
                    continue;
                }

                if (first < 0)
                {
                    first = i;
                }
                else if (i - last > CrossingGap)
                {
                    return false;
                }

                last = i;
            }

            return first > count * 0.02 && last < count * 0.98;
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

    /// <summary>
    /// Panels found some other way (the AI model) in reading order, the way the cut orders them: split into rows
    /// where no panel spans the gap, each row into columns, and so on; what can't be split goes top to bottom.
    /// </summary>
    public static PanelLayout InReadingOrder(List<PanelRect> panels)
    {
        if (panels.Count == 0)
        {
            return PanelLayout.None;
        }

        return new PanelLayout(Order(panels, rightToLeft: false), Order(panels, rightToLeft: true));
    }

    /// <summary>Panels may overlap their neighbours by this share of the page and still be cut apart.</summary>
    private const float OrderOverlap = 0.02f;

    private static List<PanelRect> Order(List<PanelRect> panels, bool rightToLeft)
    {
        if (panels.Count < 2)
        {
            return panels;
        }

        var rows = Groups(panels, x => x.Y, x => x.Y + x.Height);
        if (rows.Count > 1)
        {
            return rows.SelectMany(row => Order(row, rightToLeft)).ToList();
        }

        var columns = Groups(panels, x => x.X, x => x.X + x.Width);
        if (columns.Count > 1)
        {
            if (rightToLeft)
            {
                columns.Reverse();
            }

            return columns.SelectMany(column => Order(column, rightToLeft)).ToList();
        }

        // Tangled (overlaps, a panel spanning others): rows of panels whose tops are close, each read across
        var tangled = new List<PanelRect>();
        var rest = panels.OrderBy(x => x.Y).ToList();
        while (rest.Count > 0)
        {
            float rowTop = rest[0].Y;
            var row = rest.TakeWhile(x => x.Y <= rowTop + RowTolerance).ToList();
            rest.RemoveRange(0, row.Count);
            tangled.AddRange(row.OrderBy(x => rightToLeft ? -x.X : x.X));
        }

        return tangled;
    }

    /// <summary>Tangled panels whose tops are this close (share of the page) are one row.</summary>
    private const float RowTolerance = 0.08f;

    /// <summary>Panels split where nothing spans the gap along one axis, in order along it.</summary>
    private static List<List<PanelRect>> Groups(List<PanelRect> panels, Func<PanelRect, float> start, Func<PanelRect, float> end)
    {
        var groups = new List<List<PanelRect>>();
        float reach = float.MinValue;
        foreach (var panel in panels.OrderBy(start))
        {
            if (groups.Count == 0 || start(panel) >= reach - OrderOverlap)
            {
                groups.Add([]);
                reach = end(panel);
            }

            groups[^1].Add(panel);
            reach = Math.Max(reach, end(panel));
        }

        return groups;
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
}
