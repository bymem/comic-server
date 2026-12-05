using System;
using System.Collections.Generic;

namespace ComicServer.Models.ModelsDal;

/// <summary>A hand-made, ordered list of books, private to its owner (spec 6.5).</summary>
public class ReadingList
{
    public Guid Id { get; set; }
    public Guid UserId { get; set; }
    public string Name { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime UpdatedAt { get; set; }

    public List<ReadingListItem> Items { get; set; } = new();
}

/// <summary>A book in a reading list; Position orders the list (0-based, no gaps).</summary>
public class ReadingListItem
{
    public Guid Id { get; set; }
    public Guid ListId { get; set; }
    public Guid BookId { get; set; }
    public int Position { get; set; }
}
