using System;

namespace ComicServer.Models.ModelsDal;

/// <summary>
/// A book an admin removed "from the server only": the file stays on disk, and the scanner skips this path
/// so the book doesn't come back.
/// </summary>
public class RemovedBook
{
    public Guid Id { get; set; }
    public Guid LibraryId { get; set; }
    public string Path { get; set; }
    public DateTime RemovedAt { get; set; }
    public Guid? RemovedByUserId { get; set; }
}
