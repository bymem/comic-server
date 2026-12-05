using System;

namespace ComicServer.Models.ModelsDal;

/// <summary>
/// One book: a file (CBZ/CBR/EPUB/PDF) or an image folder. Matched to the disk by path only.
/// Hidden from normal queries unless Ready and not marked for deletion (global query filters in AppDbContext).
/// </summary>
public class Book
{
    public Guid Id { get; set; }
    public Guid LibraryId { get; set; }
    public Guid SeriesId { get; set; }
    public Series Series { get; set; }

    /// <summary>Absolute path of the file or image folder. Unique.</summary>
    public string Path { get; set; }

    /// <summary>The real format, detected from the content (a .cbz that is really a RAR is Cbr).</summary>
    public BookKind Kind { get; set; }

    /// <summary>File size; for image folders the total size of the images.</summary>
    public long SizeBytes { get; set; }

    /// <summary>Number of images; 0 for EPUB (positions come from the e-book reader).</summary>
    public int PageCount { get; set; }

    /// <summary>File modified time; for image folders the newest image's. With SizeBytes, decides whether a scan re-reads the book.</summary>
    public DateTime FileModifiedAt { get; set; }

    public BookStatus Status { get; set; }

    /// <summary>Why the book couldn't be read (Status = Error).</summary>
    public string ErrorMessage { get; set; }

    /// <summary>Date added.</summary>
    public DateTime CreatedAt { get; set; }

    public DateTime UpdatedAt { get; set; }

    /// <summary>Set by an admin; null = visible. Flagged books are hidden for everyone.</summary>
    public DateTime? MarkedForDeletionAt { get; set; }

    public Guid? MarkedForDeletionByUserId { get; set; }

    public BookMetadata Metadata { get; set; }
}
