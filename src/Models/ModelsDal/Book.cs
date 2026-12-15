using System;
using System.Collections.Generic;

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

    // ---- Age rating as a minimum age (see AgeRatings), null = unrated

    /// <summary>From the file's own rating (ComicInfo AgeRating).</summary>
    public int? FileMinimumAge { get; set; }

    /// <summary>What age limits compare against: the series' override when it has one, else the file's rating.</summary>
    public int? MinimumAge { get; set; }

    // ---- Thumbnail (files at a fixed path per book id, see ThumbnailService)

    /// <summary>
    /// When the thumbnail was last generated (or attempted). Null = new or changed book that still needs one.
    /// Also the cache version: it goes into the ETag and the image URL.
    /// </summary>
    public DateTime? ThumbnailGeneratedAt { get; set; }

    /// <summary>The page an admin chose as the cover (1 = first). Null = automatic. Not used for EPUB.</summary>
    public int? CoverPage { get; set; }

    /// <summary>False when no cover could be made (the app shows a placeholder).</summary>
    public bool HasThumbnail { get; set; }

    /// <summary>Size of the grid thumbnail, so the app can lay out grids before images load.</summary>
    public int? ThumbWidth { get; set; }
    public int? ThumbHeight { get; set; }

    /// <summary>Tiny base64 placeholder image (ThumbHash) shown while the real thumbnail loads.</summary>
    public string Thumbhash { get; set; }

    /// <summary>
    /// Every page's size as width,height pairs (page 1 first), read from the image headers when the book is
    /// first opened in the reader, so pages are laid out before they load. Null = not measured yet / file changed.
    /// </summary>
    public int[] PageDimensions { get; set; }

    public BookMetadata Metadata { get; set; }

    public List<ReadingSession> ReadingSessions { get; set; }
    public List<BookTag> Tags { get; set; } = new();
}
