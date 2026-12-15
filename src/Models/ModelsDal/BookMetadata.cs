using System;
using System.Collections.Generic;

namespace ComicServer.Models.ModelsDal;

/// <summary>
/// Metadata read from the file (ComicInfo.xml, EPUB OPF, PDF info) with the file name as fallback.
/// One row per book. Re-read only when the book's file changes.
/// </summary>
public class BookMetadata
{
    public Guid BookId { get; set; }

    public string Title { get; set; }
    public string SortTitle { get; set; }

    /// <summary>
    /// The series named inside the file (ComicInfo Series, Calibre/EPUB 3 series), if any. Folders decide
    /// which series a book is in; this only names a one-shot that has no title of its own.
    /// </summary>
    public string FileSeries { get; set; }

    /// <summary>As written in the source, e.g. "1", "1.5" or "Annual 1".</summary>
    public string Number { get; set; }

    /// <summary>Numeric part of <see cref="Number"/> for ordering, when there is one.</summary>
    public decimal? NumberSort { get; set; }

    public int? Volume { get; set; }
    public string Summary { get; set; }
    public int? Year { get; set; }
    public int? Month { get; set; }
    public int? Day { get; set; }
    public string Publisher { get; set; }
    public string Imprint { get; set; }

    // Stored as Postgres text[] arrays
    public List<string> Writers { get; set; } = new();
    public List<string> Pencillers { get; set; } = new();
    public List<string> Inkers { get; set; } = new();
    public List<string> Colorists { get; set; } = new();
    public List<string> Letterers { get; set; } = new();
    public List<string> CoverArtists { get; set; } = new();
    public List<string> Editors { get; set; } = new();
    public List<string> Characters { get; set; } = new();
    public List<string> Teams { get; set; } = new();
    public List<string> Genres { get; set; } = new();

    public string Language { get; set; }
    public string AgeRating { get; set; }
    public string Isbn { get; set; }
}
