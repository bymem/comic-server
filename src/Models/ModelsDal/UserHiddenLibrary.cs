using System;

namespace ComicServer.Models.ModelsDal;

/// <summary>A library the admin hid from a user (spec 5.5): it and its books are hidden everywhere for them.</summary>
public class UserHiddenLibrary
{
    public Guid UserId { get; set; }
    public Guid LibraryId { get; set; }
}
