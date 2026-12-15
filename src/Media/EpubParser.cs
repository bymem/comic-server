using System;
using System.Collections.Generic;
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
        var (_, package) = ReadPackage(zip);
        var meta = package.Element(Opf + "metadata")
                   ?? throw new InvalidDataException("The EPUB package has no metadata.");

        string First(XName name) => meta.Elements(name).Select(x => x.Value.Trim()).FirstOrDefault(x => x.Length > 0);

        metadata.Title = First(Dc + "title");
        // Series name: Calibre's meta tag (EPUB 2) or EPUB 3's belongs-to-collection
        metadata.FileSeries = meta.Elements(Opf + "meta")
                                  .Where(x => (string)x.Attribute("name") == "calibre:series")
                                  .Select(x => ((string)x.Attribute("content"))?.Trim())
                                  .FirstOrDefault(x => !string.IsNullOrEmpty(x))
                              ?? meta.Elements(Opf + "meta")
                                  .Where(x => (string)x.Attribute("property") == "belongs-to-collection")
                                  .Select(x => x.Value.Trim())
                                  .FirstOrDefault(x => x.Length > 0);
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

    /// <summary>
    /// The cover image's bytes: the EPUB 3 "cover-image" item, else the EPUB 2 &lt;meta name="cover"&gt;,
    /// else the first image in the manifest. Null when the book has no images.
    /// </summary>
    public static byte[] ReadCover(string path)
    {
        using var zip = ZipFile.OpenRead(path);
        var (opfPath, package) = ReadPackage(zip);
        var items = package.Element(Opf + "manifest")?.Elements(Opf + "item").ToList() ?? new List<XElement>();

        string coverId = package.Element(Opf + "metadata")?.Elements(Opf + "meta")
            .Where(x => (string)x.Attribute("name") == "cover")
            .Select(x => (string)x.Attribute("content"))
            .FirstOrDefault();

        var cover = items.FirstOrDefault(x => ((string)x.Attribute("properties"))?.Split(' ').Contains("cover-image") == true)
                    ?? items.FirstOrDefault(x => coverId != null && (string)x.Attribute("id") == coverId && IsImageItem(x))
                    ?? items.FirstOrDefault(IsImageItem);
        if (cover == null)
        {
            return null;
        }

        // Manifest hrefs are relative to the package document and URL-encoded
        string folder = Path.GetDirectoryName(opfPath)?.Replace('\\', '/') ?? "";
        string href = Uri.UnescapeDataString((string)cover.Attribute("href") ?? "");
        string entryPath = NormalizeZipPath(folder.Length > 0 ? $"{folder}/{href}" : href);

        var entry = zip.GetEntry(entryPath);
        if (entry == null)
        {
            return null;
        }

        using var stream = entry.Open();
        using var memory = new MemoryStream();
        stream.CopyTo(memory);
        return memory.ToArray();
    }

    /// <summary>Finds the package document through META-INF/container.xml and loads it.</summary>
    internal static (string OpfPath, XElement Package) ReadPackage(ZipArchive zip)
    {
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
        using (var stream = opfEntry.Open())
        {
            var package = XDocument.Load(stream).Root
                          ?? throw new InvalidDataException("The EPUB package document is empty.");
            return (opfPath, package);
        }
    }

    private static bool IsImageItem(XElement item)
    {
        return ((string)item.Attribute("media-type"))?.StartsWith("image/", StringComparison.Ordinal) == true;
    }

    /// <summary>Resolves "." and ".." segments ("OEBPS/text/../images/c.jpg" → "OEBPS/images/c.jpg").</summary>
    internal static string NormalizeZipPath(string path)
    {
        var parts = new List<string>();
        foreach (string part in path.Split('/'))
        {
            if (part == "..")
            {
                if (parts.Count > 0)
                {
                    parts.RemoveAt(parts.Count - 1);
                }
            }
            else if (part.Length > 0 && part != ".")
            {
                parts.Add(part);
            }
        }

        return string.Join('/', parts);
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
