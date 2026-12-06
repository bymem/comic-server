using System;
using System.Collections.Generic;

namespace ComicServer.Models.ModelsDal;

/// <summary>A folder of books (see the library source rules in the spec, Part 3).</summary>
public class Series
{
    public Guid Id { get; set; }
    public Guid LibraryId { get; set; }
    public Library Library { get; set; }

    /// <summary>The folder name.</summary>
    public string Name { get; set; }

    public string SortName { get; set; }

    /// <summary>Absolute folder path. Unique.</summary>
    public string Path { get; set; }

    public string Summary { get; set; }

    /// <summary>Admin's age rating for the whole series (minimum age); wins over the files' ratings. Null = use the files.</summary>
    public int? AgeRatingOverride { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime UpdatedAt { get; set; }

    public List<Book> Books { get; set; } = new();
    public List<SeriesTag> Tags { get; set; } = new();
}
