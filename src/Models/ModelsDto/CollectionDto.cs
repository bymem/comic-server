using System;
using System.Collections.Generic;
using System.ComponentModel.DataAnnotations;

namespace ComicServer.Models.ModelsDto;

/// <summary>The user's favorites or "want to read": series and books, most recently added first.</summary>
public class MarkedItemsDto
{
    public List<SeriesDto> Series { get; set; }
    public List<BookDto> Books { get; set; }
}

/// <summary>A reading list in the overview.</summary>
public class ReadingListDto
{
    public Guid Id { get; set; }
    public string Name { get; set; }
    public int BookCount { get; set; }
    public int FinishedCount { get; set; }

    /// <summary>The first book's cover (in list order) that has one.</summary>
    public ThumbnailDto Cover { get; set; }

    /// <summary>Only when listed with ?bookId=: whether that book is in this list.</summary>
    public bool? ContainsBook { get; set; }

    public DateTime UpdatedAt { get; set; }
}

/// <summary>A reading list with its books in list order.</summary>
public class ReadingListDetailDto
{
    public Guid Id { get; set; }
    public string Name { get; set; }
    public List<BookDto> Books { get; set; }

    /// <summary>"Continue": the first book in list order that isn't finished. Null when all are.</summary>
    public Guid? ContinueBookId { get; set; }
}

public class SaveReadingListRequest
{
    [Required]
    [MaxLength(100)]
    public string Name { get; set; }

    /// <summary>On create only: books to start the list with, in this order.</summary>
    public List<Guid> BookIds { get; set; }
}

public class ReadingListBooksRequest
{
    /// <summary>Add: books appended in this order (books already in the list are skipped). Reorder: every book of the list in its new order.</summary>
    [Required]
    public List<Guid> BookIds { get; set; }
}

public class TagDto
{
    public Guid Id { get; set; }
    public string Name { get; set; }
    public int BookCount { get; set; }
    public int SeriesCount { get; set; }
}

public class SetTagsRequest
{
    /// <summary>The complete set of tag names; new names create tags.</summary>
    [Required]
    public List<string> Names { get; set; }
}

/// <summary>Select mode: add and/or remove tags on many books at once.</summary>
public class ApplyTagsRequest
{
    [Required]
    public List<Guid> BookIds { get; set; }

    public List<string> Add { get; set; } = new();
    public List<string> Remove { get; set; } = new();
}

/// <summary>Admin: rename a tag. A name another tag already has merges this tag into that one.</summary>
public class RenameTagRequest
{
    [Required]
    [MaxLength(50)]
    public string Name { get; set; }
}

/// <summary>Select mode and the long-press menu: one action on many books.</summary>
public class BookBatchRequest
{
    [Required]
    public List<Guid> BookIds { get; set; }

    [Required]
    public BookBatchAction? Action { get; set; }
}
