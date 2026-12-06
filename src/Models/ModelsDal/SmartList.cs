using System;

namespace ComicServer.Models.ModelsDal;

/// <summary>A saved filter over the books (spec 6.4), private to its owner. Filter is a SmartListFilterDto as JSON.</summary>
public class SmartList
{
    public Guid Id { get; set; }
    public Guid UserId { get; set; }
    public string Name { get; set; }
    public string Description { get; set; }
    public string Filter { get; set; }
    public SmartListGrouping Grouping { get; set; }
    public SmartListSort SortBy { get; set; }
    public bool SortDescending { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime UpdatedAt { get; set; }
}

/// <summary>A smart list shown as a row on the owner's Home, in Position order.</summary>
public class SmartListPin
{
    public Guid SmartListId { get; set; }
    public Guid UserId { get; set; }
    public int Position { get; set; }
}
