using System;

namespace ComicServer.Models.ModelsDal;

/// <summary>A user's bookmark in a book (spec 4.8). Image books: a page; EPUB adds a Readium locator later.</summary>
public class Bookmark
{
    public Guid Id { get; set; }
    public Guid UserId { get; set; }
    public Guid BookId { get; set; }

    /// <summary>1-based page.</summary>
    public int Page { get; set; }

    /// <summary>Optional name the user gave it.</summary>
    public string Label { get; set; }

    public DateTime CreatedAt { get; set; }
}
