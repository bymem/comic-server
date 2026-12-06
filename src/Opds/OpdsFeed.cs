using System;
using System.Collections.Generic;
using System.Linq;
using System.Xml.Linq;
using ComicServer.Models;
using ComicServer.Models.ModelsDto;

namespace ComicServer.Opds;

/// <summary>
/// Builds OPDS 1.2 Atom feeds (spec 8.1) with Page Streaming (PSE) links. Navigation feeds list places to
/// go (libraries, series, lists); acquisition feeds list books with download and page-streaming links.
/// </summary>
public class OpdsFeed
{
    public const string Root = "/opds/v1.2";
    public const string NavigationType = "application/atom+xml;profile=opds-catalog;kind=navigation";
    public const string AcquisitionType = "application/atom+xml;profile=opds-catalog;kind=acquisition";

    private static readonly XNamespace Atom = "http://www.w3.org/2005/Atom";
    private static readonly XNamespace OpdsNs = "http://opds-spec.org/2010/catalog";
    private static readonly XNamespace Pse = "http://vaemendis.net/opds-pse/ns";
    private static readonly XNamespace Dcterms = "http://purl.org/dc/terms/";

    private readonly XElement _feed;

    /// <summary>Extra book details an acquisition entry shows (a BookDto doesn't carry them).</summary>
    public record BookExtras(List<string> Writers, string Summary);

    public OpdsFeed(string id, string title, string selfHref, bool acquisition)
    {
        Acquisition = acquisition;
        _feed = new XElement(Atom + "feed",
            new XAttribute(XNamespace.Xmlns + "opds", OpdsNs),
            new XAttribute(XNamespace.Xmlns + "pse", Pse),
            new XAttribute(XNamespace.Xmlns + "dcterms", Dcterms),
            new XElement(Atom + "id", id),
            new XElement(Atom + "title", title),
            new XElement(Atom + "updated", Timestamp(DateTime.UtcNow)),
            new XElement(Atom + "author", new XElement(Atom + "name", "Comic Server")),
            Link("self", selfHref, Type),
            Link("start", $"{Root}/catalog", NavigationType),
            Link("search", $"{Root}/search.xml", "application/opensearchdescription+xml"));
    }

    public bool Acquisition { get; }
    public string Type => Acquisition ? AcquisitionType : NavigationType;

    /// <summary>The next page of a long list (reader apps follow it when the user scrolls).</summary>
    public void Next(string href)
    {
        _feed.Add(Link("next", href, Type));
    }

    /// <summary>A place to go: libraries, a series, a list.</summary>
    public void AddNavigation(string id, string title, string href, string type, string content = null, Guid? coverBookId = null, DateTime? updated = null)
    {
        var entry = new XElement(Atom + "entry",
            new XElement(Atom + "title", title),
            new XElement(Atom + "id", id),
            new XElement(Atom + "updated", Timestamp(updated ?? DateTime.UtcNow)),
            Link("subsection", href, type));
        if (content != null)
        {
            entry.Add(new XElement(Atom + "content", new XAttribute("type", "text"), content));
        }

        if (coverBookId != null)
        {
            AddCovers(entry, coverBookId.Value);
        }

        _feed.Add(entry);
    }

    public void AddSeries(SeriesDto series)
    {
        AddNavigation($"urn:uuid:{series.Id}", series.Name, $"{Root}/series/{series.Id}", AcquisitionType,
            series.BookCount == 1 ? "1 book" : $"{series.BookCount} books", series.Cover?.BookId, series.CreatedAt);
    }

    /// <summary>
    /// A book: cover, download (only with Can download) and page streaming (image-based books), with the
    /// user's last-read page so reader apps open there (spec 8.5).
    /// </summary>
    public void AddBook(BookDto book, BookExtras extras, bool canDownload)
    {
        string title = string.IsNullOrEmpty(book.Number) || book.Title.Contains(book.Number, StringComparison.OrdinalIgnoreCase)
            ? book.Title
            : $"{book.Title} #{book.Number}";
        var entry = new XElement(Atom + "entry",
            new XElement(Atom + "title", title),
            new XElement(Atom + "id", $"urn:uuid:{book.Id}"),
            new XElement(Atom + "updated", Timestamp(book.Progress?.LastReadAt ?? book.CreatedAt)));

        foreach (string writer in extras?.Writers ?? [])
        {
            entry.Add(new XElement(Atom + "author", new XElement(Atom + "name", writer)));
        }

        string summary = string.Join("\n\n", new[] { book.SeriesName, extras?.Summary }.Where(x => !string.IsNullOrWhiteSpace(x)));
        if (summary.Length > 0)
        {
            entry.Add(new XElement(Atom + "content", new XAttribute("type", "text"), summary));
        }

        if (book.Thumbnail != null)
        {
            AddCovers(entry, book.Id);
        }

        if (canDownload)
        {
            entry.Add(Link("http://opds-spec.org/acquisition", $"{Root}/books/{book.Id}/file", DownloadType(book.Kind)));
        }

        if (book.Kind != BookKind.Epub && book.PageCount > 0)
        {
            // PSE counts pages from 0
            var stream = Link("http://vaemendis.net/opds-pse/stream", $"{Root}/books/{book.Id}/pages/{{pageNumber}}?width={{maxWidth}}", "image/jpeg");
            stream.Add(new XAttribute(Pse + "count", book.PageCount));
            if (book.Progress != null)
            {
                stream.Add(new XAttribute(Pse + "lastRead", book.Progress.Page - 1),
                    new XAttribute(Pse + "lastReadDate", Timestamp(book.Progress.LastReadAt)));
            }

            entry.Add(stream);
        }

        _feed.Add(entry);
    }

    public string ToXml()
    {
        return new XDocument(new XDeclaration("1.0", "utf-8", null), _feed).ToString(SaveOptions.DisableFormatting);
    }

    /// <summary>What a download is served as: CBR and image folders are packed into a CBZ (spec 8.4).</summary>
    public static string DownloadType(BookKind kind)
    {
        return kind switch
        {
            BookKind.Epub => "application/epub+zip",
            BookKind.Pdf => "application/pdf",
            _ => "application/vnd.comicbook+zip"
        };
    }

    /// <summary>OpenSearch description: where reader apps send searches.</summary>
    public static string SearchDescription()
    {
        XNamespace os = "http://a9.com/-/spec/opensearch/1.1/";
        var doc = new XElement(os + "OpenSearchDescription",
            new XElement(os + "ShortName", "Search"),
            new XElement(os + "Description", "Search series and books"),
            new XElement(os + "InputEncoding", "UTF-8"),
            new XElement(os + "OutputEncoding", "UTF-8"),
            new XElement(os + "Url", new XAttribute("type", AcquisitionType), new XAttribute("template", $"{Root}/search?q={{searchTerms}}")));
        return new XDocument(new XDeclaration("1.0", "utf-8", null), doc).ToString(SaveOptions.DisableFormatting);
    }

    private static void AddCovers(XElement entry, Guid bookId)
    {
        entry.Add(Link("http://opds-spec.org/image", $"{Root}/books/{bookId}/cover", "image/jpeg"),
            Link("http://opds-spec.org/image/thumbnail", $"{Root}/books/{bookId}/thumbnail", "image/jpeg"));
    }

    private static XElement Link(string rel, string href, string type)
    {
        return new XElement(Atom + "link", new XAttribute("rel", rel), new XAttribute("href", href), new XAttribute("type", type));
    }

    private static string Timestamp(DateTime value)
    {
        return DateTime.SpecifyKind(value, DateTimeKind.Utc).ToString("yyyy-MM-ddTHH:mm:ssZ");
    }
}
