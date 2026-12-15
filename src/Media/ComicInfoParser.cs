using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Xml.Linq;
using ComicServer.Models.ModelsDal;

namespace ComicServer.Media;

/// <summary>Reads ComicInfo.xml (the de-facto comic metadata format used by ComicRack, Kavita, Komga, Stump, …).</summary>
public static class ComicInfoParser
{
    public static void Parse(Stream stream, BookMetadata metadata)
    {
        var root = XDocument.Load(stream).Root;
        if (root == null)
        {
            return;
        }

        // Element names are matched case-insensitively; files in the wild aren't consistent
        var values = root.Elements()
            .GroupBy(x => x.Name.LocalName, StringComparer.OrdinalIgnoreCase)
            .ToDictionary(x => x.Key, x => x.First().Value.Trim(), StringComparer.OrdinalIgnoreCase);

        string Text(string name) => values.TryGetValue(name, out string value) && value.Length > 0 ? value : null;
        int? Int(string name) => int.TryParse(Text(name), out int value) && value > 0 ? value : null;

        metadata.Title = Text("Title");
        metadata.FileSeries = Text("Series");
        metadata.Number = Text("Number");
        metadata.Volume = Int("Volume");
        metadata.Summary = Text("Summary");
        metadata.Year = Int("Year");
        metadata.Month = Int("Month");
        metadata.Day = Int("Day");
        metadata.Publisher = Text("Publisher");
        metadata.Imprint = Text("Imprint");
        metadata.Writers = List(Text("Writer"));
        metadata.Pencillers = List(Text("Penciller"));
        metadata.Inkers = List(Text("Inker"));
        metadata.Colorists = List(Text("Colorist"));
        metadata.Letterers = List(Text("Letterer"));
        metadata.CoverArtists = List(Text("CoverArtist"));
        metadata.Editors = List(Text("Editor"));
        metadata.Characters = List(Text("Characters"));
        metadata.Teams = List(Text("Teams"));
        metadata.Genres = List(Text("Genre"));
        metadata.Language = Text("LanguageISO");
        metadata.AgeRating = Text("AgeRating") is "Unknown" ? null : Text("AgeRating");
        metadata.Isbn = Text("GTIN");
    }

    /// <summary>ComicInfo lists are comma separated: "Alan Moore, Dave Gibbons".</summary>
    private static List<string> List(string value)
    {
        if (value == null)
        {
            return new List<string>();
        }

        return value.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToList();
    }
}
