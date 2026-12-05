using System;

namespace ComicServer.Models.ModelsDal;

/// <summary>
/// A user's mark on a book or a series (exactly one of the two is set). Shared shape of
/// <see cref="Favorite"/> and <see cref="WantToRead"/>, which are separate tables (spec 2.5).
/// </summary>
public abstract class UserMark
{
    public Guid Id { get; set; }
    public Guid UserId { get; set; }
    public Guid? BookId { get; set; }
    public Guid? SeriesId { get; set; }
    public DateTime CreatedAt { get; set; }
}

/// <summary>The heart on a book or series (spec 6.2).</summary>
public class Favorite : UserMark
{
}

/// <summary>"Want to read" on a book or series (spec 6.3).</summary>
public class WantToRead : UserMark
{
}
