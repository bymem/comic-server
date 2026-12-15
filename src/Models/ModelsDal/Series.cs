using System;
using System.Collections.Generic;

namespace ComicServer.Models.ModelsDal;

/// <summary>
/// A folder of books (see the library source rules in the spec, Part 3), a folder of folders (Parent),
/// or one loose book (OneShot). Folders nest: ParentId is the folder above, null at the library's top.
/// </summary>
public class Series
{
    public Guid Id { get; set; }
    public Guid LibraryId { get; set; }
    public Library Library { get; set; }

    public SeriesKind Kind { get; set; }

    /// <summary>The Parent series of the folder above; null in the library's top folder.</summary>
    public Guid? ParentId { get; set; }
    public Series Parent { get; set; }
    public List<Series> Children { get; set; } = new();

    /// <summary>The folder name (a one-shot: the book's file or folder name).</summary>
    public string Name { get; set; }

    public string SortName { get; set; }

    /// <summary>Absolute folder path (a one-shot: its book's path). Unique.</summary>
    public string Path { get; set; }

    public string Summary { get; set; }

    /// <summary>Admin's age rating for the whole series (minimum age); wins over the files' ratings. Null = use the files.</summary>
    public int? AgeRatingOverride { get; set; }

    /// <summary>
    /// The book an admin chose for the series' cover. Null = automatic (the first book). A book that is no
    /// longer in the series is ignored, so no foreign key.
    /// </summary>
    public Guid? CoverBookId { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime UpdatedAt { get; set; }

    public List<Book> Books { get; set; } = new();
    public List<SeriesTag> Tags { get; set; } = new();
}
