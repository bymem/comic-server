using System;

namespace ComicServer.Models.ModelsDal;

/// <summary>A tag on books and series (spec 6.1). Shared by all users; added by users who may edit metadata.</summary>
public class Tag
{
    public Guid Id { get; set; }
    public string Name { get; set; }

    /// <summary>Lower-case name: "Horror" and "horror" are the same tag.</summary>
    public string NormalizedName { get; set; }
}

public class BookTag
{
    public Guid BookId { get; set; }
    public Guid TagId { get; set; }
    public Tag Tag { get; set; }
}

public class SeriesTag
{
    public Guid SeriesId { get; set; }
    public Guid TagId { get; set; }
    public Tag Tag { get; set; }
}
