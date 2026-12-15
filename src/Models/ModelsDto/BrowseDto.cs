using System;
using System.Collections.Generic;
using System.Text.Json.Serialization;
using Microsoft.AspNetCore.Mvc;

namespace ComicServer.Models.ModelsDto;

/// <summary>A book's cover thumbnail: URL plus what the app needs to lay out and blur-fill it before it loads.</summary>
public class ThumbnailDto
{
    [JsonIgnore]
    public Guid BookId { get; set; }

    /// <summary>When the thumbnail was generated; the cache version in the URL.</summary>
    [JsonIgnore]
    public DateTime GeneratedAt { get; set; }

    /// <summary>Grid-size image, relative to the server URL. Add "&amp;size=Detail" for the large one. Cached for a year.</summary>
    public string Url => $"/api/v1/books/{BookId}/thumbnail?v={(GeneratedAt - DateTime.UnixEpoch).Ticks / 10}";

    /// <summary>Base64 ThumbHash placeholder.</summary>
    public string Thumbhash { get; set; }

    /// <summary>Size of the grid image.</summary>
    public int Width { get; set; }
    public int Height { get; set; }
}

public class SeriesDto
{
    public Guid Id { get; set; }
    public Guid LibraryId { get; set; }

    /// <summary>Series: a folder of books. Parent: a folder of series, shown like a library. OneShot: one loose book, open it directly.</summary>
    public SeriesKind Kind { get; set; }

    public string Name { get; set; }

    /// <summary>Visible books only; a Parent counts every book below it.</summary>
    public int BookCount { get; set; }

    /// <summary>A Parent's series (and one-shots) directly inside it.</summary>
    public int ChildCount { get; set; }

    /// <summary>A one-shot's book (what tapping it opens).</summary>
    public Guid? BookId { get; set; }

    public DateTime CreatedAt { get; set; }

    /// <summary>The first book's cover (in reading order) that has one; null = show a placeholder.</summary>
    public ThumbnailDto Cover { get; set; }
}

public class SeriesDetailDto : SeriesDto
{
    public string LibraryName { get; set; }

    /// <summary>The Parent folder it's in (breadcrumbs); null in the library's top folder.</summary>
    public Guid? ParentId { get; set; }
    public string ParentName { get; set; }
    public string Summary { get; set; }

    /// <summary>The book an admin chose for the cover; null = automatic.</summary>
    public Guid? CoverBookId { get; set; }

    /// <summary>The admin's age rating for the series (minimum age); null = the files' own ratings.</summary>
    public int? AgeRatingOverride { get; set; }

    public List<string> Tags { get; set; }

    /// <summary>Every genre its books have (from their metadata), each once, the most common first.</summary>
    public List<string> Genres { get; set; }

    /// <summary>The logged-in user's heart and "want to read" on this series.</summary>
    public bool Favorite { get; set; }
    public bool WantToRead { get; set; }

    /// <summary>Books the user has finished (latest read-through); equal to BookCount = all read.</summary>
    public int FinishedCount { get; set; }

    /// <summary>The book the "Continue" button opens; null when every book is finished.</summary>
    public SeriesContinueDto Continue { get; set; }
}

/// <summary>The next book to read in a series: the one being read (last read first), else the first unfinished one.</summary>
public class SeriesContinueDto
{
    public Guid BookId { get; set; }
    public string Title { get; set; }
    public string Number { get; set; }

    /// <summary>The user is part-way through it (Continue), rather than starting it (Read).</summary>
    public bool Started { get; set; }
}

public class BookDto
{
    public Guid Id { get; set; }
    public Guid LibraryId { get; set; }
    public Guid SeriesId { get; set; }
    public string SeriesName { get; set; }

    /// <summary>A loose book (its series is just itself): show no series name with it.</summary>
    public bool OneShot { get; set; }

    public string Title { get; set; }

    /// <summary>As written in the source, e.g. "1", "1.5" or "Annual 1".</summary>
    public string Number { get; set; }

    public BookKind Kind { get; set; }

    /// <summary>0 for EPUB.</summary>
    public int PageCount { get; set; }

    /// <summary>Date added.</summary>
    public DateTime CreatedAt { get; set; }

    /// <summary>Null = no cover (yet).</summary>
    public ThumbnailDto Thumbnail { get; set; }

    /// <summary>The logged-in user's latest read-through; null = never opened.</summary>
    public ProgressDto Progress { get; set; }
}

public class BookDetailDto : BookDto
{
    public string LibraryName { get; set; }

    /// <summary>The page an admin chose as the cover; null = automatic (the first page).</summary>
    public int? CoverPage { get; set; }

    /// <summary>A one-shot inside a Parent folder: that Parent (breadcrumbs); null otherwise.</summary>
    public Guid? ParentSeriesId { get; set; }
    public string ParentSeriesName { get; set; }

    /// <summary>Sets reader defaults (Manga = right to left).</summary>
    public LibraryType LibraryType { get; set; }

    /// <summary>File or folder name (not the full server path).</summary>
    public string FileName { get; set; }

    public List<string> Tags { get; set; }

    /// <summary>The logged-in user's heart and "want to read" on this book.</summary>
    public bool Favorite { get; set; }
    public bool WantToRead { get; set; }

    public long SizeBytes { get; set; }
    public DateTime UpdatedAt { get; set; }

    public int? Volume { get; set; }
    public string Summary { get; set; }
    public int? Year { get; set; }
    public int? Month { get; set; }
    public int? Day { get; set; }
    public string Publisher { get; set; }
    public string Imprint { get; set; }
    public List<string> Writers { get; set; }
    public List<string> Pencillers { get; set; }
    public List<string> Inkers { get; set; }
    public List<string> Colorists { get; set; }
    public List<string> Letterers { get; set; }
    public List<string> CoverArtists { get; set; }
    public List<string> Editors { get; set; }
    public List<string> Characters { get; set; }
    public List<string> Teams { get; set; }
    public List<string> Genres { get; set; }
    public string Language { get; set; }
    public string AgeRating { get; set; }
    public string Isbn { get; set; }
}

/// <summary>Search results grouped by type, best matches (names starting with the text) first.</summary>
public class SearchResultDto
{
    public List<SeriesDto> Series { get; set; }
    public List<BookDto> Books { get; set; }
}

/// <summary>Admin picks a book's cover page; null = automatic (the first page).</summary>
public class SetCoverPageRequest
{
    [System.ComponentModel.DataAnnotations.Range(1, int.MaxValue)]
    public int? Page { get; set; }
}

/// <summary>Admin picks the book whose cover a series shows; null = automatic (the first book).</summary>
public class SetSeriesCoverRequest
{
    public Guid? BookId { get; set; }
}

/// <summary>Admin sets (or clears with null) a series' age rating, as a minimum age.</summary>
public class SetAgeRatingRequest
{
    [System.ComponentModel.DataAnnotations.Range(0, 18)]
    public int? MinimumAge { get; set; }
}

/// <summary>
/// The search and filters of a library, series or book list (the desktop toolbar), bound from the query string
/// with the same names on every list endpoint. Empty = everything. A series matches when any of its books does.
/// </summary>
public class BrowseFilter
{
    /// <summary>Part of a book's title or its series' name, any case.</summary>
    [FromQuery(Name = "search")]
    public string Search { get; set; }

    /// <summary>Any of these reading states (for the signed-in user).</summary>
    [FromQuery(Name = "readingStatus")]
    public List<ReadingState> ReadingStatus { get; set; }

    /// <summary>Any of these genres.</summary>
    [FromQuery(Name = "genres")]
    public List<string> Genres { get; set; }

    /// <summary>Any of these publishers.</summary>
    [FromQuery(Name = "publishers")]
    public List<string> Publishers { get; set; }

    /// <summary>Any of these age ratings.</summary>
    [FromQuery(Name = "ageRatings")]
    public List<string> AgeRatings { get; set; }

    /// <summary>Published in or after this year.</summary>
    [FromQuery(Name = "yearFrom")]
    public int? YearFrom { get; set; }

    /// <summary>Published in or before this year.</summary>
    [FromQuery(Name = "yearTo")]
    public int? YearTo { get; set; }
}
