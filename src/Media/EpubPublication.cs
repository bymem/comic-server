using System;
using System.Collections.Generic;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Text.Json.Nodes;
using System.Xml;
using System.Xml.Linq;

namespace ComicServer.Media;

/// <summary>
/// Turns an EPUB into what Readium's web reader opens (spec 4.4): a Readium Web Publication Manifest
/// (reading order, resources, table of contents) and a positions list. Hrefs are relative to the manifest
/// URL and start with the file version, so chapters, images and CSS can be cached for good.
/// </summary>
public sealed class EpubPublication
{
    private static readonly XNamespace Opf = "http://www.idpf.org/2007/opf";
    private static readonly XNamespace Ncx = "http://www.daisy.org/z3986/2005/ncx/";
    private static readonly XNamespace Xhtml = "http://www.w3.org/1999/xhtml";
    private static readonly XNamespace Ops = "http://www.idpf.org/2007/ops";

    /// <summary>One position per this many (compressed) bytes of a chapter, as Readium's own toolkits count.</summary>
    private const int PositionLength = 1024;

    public string ManifestJson { get; private init; }
    public string PositionsJson { get; private init; }
    public int PositionCount { get; private init; }

    /// <summary>Media type of each file listed in the package, by zip entry path.</summary>
    public IReadOnlyDictionary<string, string> MediaTypes { get; private init; }

    public static EpubPublication Build(string path, long version)
    {
        using var zip = ZipFile.OpenRead(path);
        var (opfPath, package) = EpubParser.ReadPackage(zip);
        string opfFolder = Folder(opfPath);
        var meta = package.Element(Opf + "metadata");

        // Package manifest items: id → (zip path, media type, properties)
        var items = (package.Element(Opf + "manifest")?.Elements(Opf + "item") ?? Enumerable.Empty<XElement>())
            .Select(x => new
            {
                Id = (string)x.Attribute("id"),
                Path = Resolve(opfFolder, (string)x.Attribute("href") ?? ""),
                MediaType = (string)x.Attribute("media-type") ?? "application/octet-stream",
                Properties = ((string)x.Attribute("properties") ?? "").Split(' ', StringSplitOptions.RemoveEmptyEntries)
            })
            .Where(x => x.Id != null && x.Path.Length > 0)
            .GroupBy(x => x.Id).Select(x => x.First())
            .ToDictionary(x => x.Id);

        string Href(string entryPath) => $"{version}/" + string.Join('/', entryPath.Split('/').Select(Uri.EscapeDataString));

        var spine = package.Element(Opf + "spine");
        var spineItems = (spine?.Elements(Opf + "itemref") ?? Enumerable.Empty<XElement>())
            .Select(x => items.GetValueOrDefault((string)x.Attribute("idref") ?? ""))
            .Where(x => x != null)
            .ToList();
        if (spineItems.Count == 0)
        {
            throw new InvalidDataException("The EPUB has no chapters.");
        }

        bool fixedLayout = meta?.Elements(Opf + "meta").Any(x => (string)x.Attribute("property") == "rendition:layout" && x.Value.Trim() == "pre-paginated") == true;
        string progression = (string)spine?.Attribute("page-progression-direction") == "rtl" ? "rtl" : "ltr";

        // ---- Table of contents: EPUB 3 navigation document, else EPUB 2 NCX
        var navItem = items.Values.FirstOrDefault(x => x.Properties.Contains("nav"));
        var ncxItem = items.GetValueOrDefault((string)spine?.Attribute("toc") ?? "")
                      ?? items.Values.FirstOrDefault(x => x.MediaType == "application/x-dtbncx+xml");
        var toc = (navItem != null ? ReadNavToc(zip, navItem.Path, Href) : null) ?? (ncxItem != null ? ReadNcxToc(zip, ncxItem.Path, Href) : null) ?? new JsonArray();

        // Chapter titles for the reader's bottom bar: the first TOC entry pointing into each chapter
        var titles = new Dictionary<string, string>();
        void CollectTitles(JsonArray entries)
        {
            foreach (var entry in entries.OfType<JsonObject>())
            {
                titles.TryAdd(((string)entry["href"]).Split('#')[0], (string)entry["title"]);
                if (entry["children"] is JsonArray children)
                {
                    CollectTitles(children);
                }
            }
        }
        CollectTitles(toc);

        // ---- Reading order + positions
        var readingOrder = new JsonArray();
        var positionCounts = new List<(string Href, string MediaType, int Count)>();
        foreach (var item in spineItems)
        {
            string href = Href(item.Path);
            var link = new JsonObject { ["href"] = href, ["type"] = item.MediaType };
            if (titles.TryGetValue(href, out string title))
            {
                link["title"] = title;
            }
            readingOrder.Add(link);

            long length = zip.GetEntry(item.Path)?.CompressedLength ?? PositionLength;
            positionCounts.Add((href, item.MediaType, fixedLayout ? 1 : (int)Math.Max(1, Math.Ceiling(length / (double)PositionLength))));
        }

        int total = positionCounts.Sum(x => x.Count);
        var positions = new JsonArray();
        int number = 1;
        foreach (var (href, mediaType, count) in positionCounts)
        {
            for (int i = 0; i < count; i++, number++)
            {
                positions.Add(new JsonObject
                {
                    ["href"] = href,
                    ["type"] = mediaType,
                    ["locations"] = new JsonObject
                    {
                        ["progression"] = i / (double)count,
                        ["position"] = number,
                        ["totalProgression"] = (number - 1) / (double)total
                    }
                });
            }
        }

        // ---- Everything else in the package (CSS, images, fonts) as resources
        var spinePaths = spineItems.Select(x => x.Path).ToHashSet();
        var resources = new JsonArray();
        foreach (var item in items.Values.Where(x => !spinePaths.Contains(x.Path)))
        {
            var link = new JsonObject { ["href"] = Href(item.Path), ["type"] = item.MediaType };
            if (item.Properties.Length > 0)
            {
                link["rel"] = new JsonArray(item.Properties.Select(x => (JsonNode)(x == "cover-image" ? "cover" : x)).ToArray());
            }
            resources.Add(link);
        }

        string First(XNamespace ns, string name) => meta?.Elements(ns + name).Select(x => x.Value.Trim()).FirstOrDefault(x => x.Length > 0);
        XNamespace dc = "http://purl.org/dc/elements/1.1/";
        var metadata = new JsonObject
        {
            ["@type"] = "http://schema.org/Book",
            ["title"] = First(dc, "title") ?? Path.GetFileNameWithoutExtension(path),
            ["readingProgression"] = progression
        };
        var authors = meta?.Elements(dc + "creator").Select(x => x.Value.Trim()).Where(x => x.Length > 0).Distinct().ToArray() ?? [];
        if (authors.Length > 0)
        {
            metadata["author"] = new JsonArray(authors.Select(x => (JsonNode)x).ToArray());
        }
        if (First(dc, "language") is { } language)
        {
            metadata["language"] = language;
        }
        if (fixedLayout)
        {
            metadata["layout"] = "fixed";
        }

        var manifest = new JsonObject
        {
            ["@context"] = "https://readium.org/webpub-manifest/context.jsonld",
            ["metadata"] = metadata,
            ["links"] = new JsonArray(
                new JsonObject { ["rel"] = "self", ["href"] = "manifest.json", ["type"] = "application/webpub+json" },
                new JsonObject { ["href"] = "positions.json", ["type"] = "application/vnd.readium.position-list+json" }),
            ["readingOrder"] = readingOrder,
            ["resources"] = resources,
            ["toc"] = toc
        };

        return new EpubPublication
        {
            ManifestJson = manifest.ToJsonString(),
            PositionsJson = new JsonObject { ["total"] = total, ["positions"] = positions }.ToJsonString(),
            PositionCount = total,
            MediaTypes = items.Values.GroupBy(x => x.Path).ToDictionary(x => x.Key, x => x.First().MediaType)
        };
    }

    /// <summary>A file inside the EPUB by its zip entry path; null when there is no such file.</summary>
    public static byte[] ReadResource(string path, string entryPath)
    {
        using var zip = ZipFile.OpenRead(path);
        var entry = zip.GetEntry(entryPath);
        if (entry == null || entry.FullName.EndsWith('/'))
        {
            return null;
        }

        using var stream = entry.Open();
        using var memory = new MemoryStream((int)Math.Min(entry.Length, int.MaxValue));
        stream.CopyTo(memory);
        return memory.ToArray();
    }

    /// <summary>EPUB 3 navigation document: the &lt;nav epub:type="toc"&gt; list. Null when missing or unreadable.</summary>
    private static JsonArray ReadNavToc(ZipArchive zip, string navPath, Func<string, string> href)
    {
        var document = LoadXml(zip, navPath);
        var nav = document?.Descendants(Xhtml + "nav").FirstOrDefault(x => ((string)x.Attribute(Ops + "type"))?.Split(' ').Contains("toc") == true)
                  ?? document?.Descendants(Xhtml + "nav").FirstOrDefault();
        var list = nav?.Element(Xhtml + "ol");
        if (list == null)
        {
            return null;
        }

        string folder = Folder(navPath);
        JsonArray Read(XElement ol)
        {
            var entries = new JsonArray();
            foreach (var li in ol.Elements(Xhtml + "li"))
            {
                var label = li.Element(Xhtml + "a") ?? li.Element(Xhtml + "span");
                string target = (string)li.Element(Xhtml + "a")?.Attribute("href");
                var children = li.Element(Xhtml + "ol") is { } sub ? Read(sub) : new JsonArray();
                if (target == null)
                {
                    // A heading without its own link: keep its entries one level up
                    foreach (var child in children.ToList())
                    {
                        children.Remove(child);
                        entries.Add(child);
                    }
                    continue;
                }

                entries.Add(Entry(href, folder, target, Clean(label?.Value), children));
            }
            return entries;
        }

        var toc = Read(list);
        return toc.Count > 0 ? toc : null;
    }

    /// <summary>EPUB 2 NCX navMap. Null when missing or unreadable.</summary>
    private static JsonArray ReadNcxToc(ZipArchive zip, string ncxPath, Func<string, string> href)
    {
        var navMap = LoadXml(zip, ncxPath)?.Root?.Element(Ncx + "navMap");
        if (navMap == null)
        {
            return null;
        }

        string folder = Folder(ncxPath);
        JsonArray Read(XElement parent)
        {
            var entries = new JsonArray();
            foreach (var point in parent.Elements(Ncx + "navPoint"))
            {
                string target = (string)point.Element(Ncx + "content")?.Attribute("src");
                if (target != null)
                {
                    entries.Add(Entry(href, folder, target, Clean(point.Element(Ncx + "navLabel")?.Value), Read(point)));
                }
            }
            return entries;
        }

        var toc = Read(navMap);
        return toc.Count > 0 ? toc : null;
    }

    private static JsonObject Entry(Func<string, string> href, string folder, string target, string title, JsonArray children)
    {
        // "chapter.xhtml#section" → versioned href to the chapter, keeping the fragment
        int hash = target.IndexOf('#');
        string file = hash >= 0 ? target[..hash] : target;
        string fragment = hash >= 0 ? target[hash..] : "";
        var entry = new JsonObject { ["href"] = href(Resolve(folder, file)) + fragment, ["title"] = title ?? "" };
        if (children.Count > 0)
        {
            entry["children"] = children;
        }
        return entry;
    }

    /// <summary>Parses an XML file of the EPUB; null when it isn't well-formed (e.g. HTML entities in a nav document).</summary>
    private static XDocument LoadXml(ZipArchive zip, string entryPath)
    {
        var entry = zip.GetEntry(entryPath);
        if (entry == null)
        {
            return null;
        }

        try
        {
            using var stream = entry.Open();
            using var reader = XmlReader.Create(stream, new XmlReaderSettings { DtdProcessing = DtdProcessing.Ignore, XmlResolver = null });
            return XDocument.Load(reader);
        }
        catch (XmlException)
        {
            return null;
        }
    }

    private static string Clean(string text)
    {
        return text == null ? null : string.Join(' ', text.Split((char[])null, StringSplitOptions.RemoveEmptyEntries));
    }

    private static string Folder(string entryPath)
    {
        int slash = entryPath.LastIndexOf('/');
        return slash >= 0 ? entryPath[..slash] : "";
    }

    /// <summary>A package-relative, URL-encoded href → zip entry path.</summary>
    private static string Resolve(string folder, string href)
    {
        string path = Uri.UnescapeDataString(href);
        return EpubParser.NormalizeZipPath(folder.Length > 0 ? $"{folder}/{path}" : path);
    }
}
