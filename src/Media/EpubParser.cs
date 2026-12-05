using System;
using System.Globalization;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Xml.Linq;
using ComicServer.Models.ModelsDal;

namespace ComicServer.Media;

/// <summary>Reads EPUB package (OPF) metadata: title, authors, publisher, language, ISBN, series number.</summary>
public static class EpubParser
{
    private static readonly XNamespace Container = "urn:oasis:names:tc:opendocument:xmlns:container";
    private static readonly XNamespace Dc = "http://purl.org/dc/elements/1.1/";
    private static readonly XNamespace Opf = "http://www.idpf.org/2007/opf";

    public static void Parse(string path, BookMetadata metadata)
    {
        using var zip = ZipFile.OpenRead(path);

        // META-INF/container.xml points at the package document
        var containerEntry = zip.GetEntry("META-INF/container.xml")
                             ?? throw new InvalidDataException("Not an EPUB: META-INF/container.xml is missing.");
        string opfPath;
        using (var stream = containerEntry.Open())
        {
            opfPath = XDocument.Load(stream).Descendants(Container + "rootfile")
                          .Select(x => (string)x.Attribute("full-path"))
                          .FirstOrDefault()
                      ?? throw new InvalidDataException("Not an EPUB: no package document in container.xml.");
        }

        var opfEntry = zip.GetEntry(opfPath)
                       ?? throw new InvalidDataException($"The EPUB package document '{opfPath}' is missing.");
        XElement meta;
        using (var stream = opfEntry.Open())
        {
            meta = XDocument.Load(stream).Root?.Element(Opf + "metadata")
                   ?? throw new InvalidDataException("The EPUB package has no metadata.");
        }

        string First(XName name) => meta.Elements(name).Select(x => x.Value.Trim()).FirstOrDefault(x => x.Length > 0);

        metadata.Title = First(Dc + "title");
        metadata.Summary = First(Dc + "description");
        metadata.Publisher = First(Dc + "publisher");
        metadata.Language = First(Dc + "language");
        metadata.Writers = meta.Elements(Dc + "creator").Select(x => x.Value.Trim()).Where(x => x.Length > 0).Distinct().ToList();
        metadata.Genres = meta.Elements(Dc + "subject").Select(x => x.Value.Trim()).Where(x => x.Length > 0).Distinct().ToList();
        metadata.Isbn = FindIsbn(meta);
        ParseDate(First(Dc + "date"), metadata);

        // Series position: Calibre's meta tag (EPUB 2) or EPUB 3's belongs-to-collection group-position
        metadata.Number = meta.Elements(Opf + "meta")
                              .Where(x => (string)x.Attribute("name") == "calibre:series_index")
                              .Select(x => (string)x.Attribute("content"))
                              .FirstOrDefault()
                          ?? meta.Elements(Opf + "meta")
                              .Where(x => (string)x.Attribute("property") == "group-position")
                              .Select(x => x.Value.Trim())
                              .FirstOrDefault();

        // Calibre writes whole numbers as "2.0"
        if (metadata.Number != null && decimal.TryParse(metadata.Number, NumberStyles.Number, CultureInfo.InvariantCulture, out decimal number))
        {
            metadata.Number = number.ToString("0.##", CultureInfo.InvariantCulture);
        }
    }

    private static string FindIsbn(XElement meta)
    {
        foreach (var identifier in meta.Elements(Dc + "identifier"))
        {
            string value = identifier.Value.Trim();
            bool schemeIsIsbn = identifier.Attributes().Any(x => x.Name.LocalName == "scheme" && x.Value.Equals("ISBN", StringComparison.OrdinalIgnoreCase));

            if (value.StartsWith("urn:isbn:", StringComparison.OrdinalIgnoreCase))
            {
                return value[9..];
            }

            if (schemeIsIsbn)
            {
                return value;
            }
        }

        return null;
    }

    /// <summary>dc:date is "2010", "2010-05", "2010-05-12" or a full timestamp.</summary>
    private static void ParseDate(string value, BookMetadata metadata)
    {
        if (value == null || value.Length < 4 || !int.TryParse(value[..4], out int year) || year < 1)
        {
            return;
        }

        metadata.Year = year;
        if (value.Length >= 7 && int.TryParse(value.AsSpan(5, 2), out int month) && month is >= 1 and <= 12)
        {
            metadata.Month = month;
            if (value.Length >= 10 && int.TryParse(value.AsSpan(8, 2), out int day) && day is >= 1 and <= 31)
            {
                metadata.Day = day;
            }
        }
    }
}
