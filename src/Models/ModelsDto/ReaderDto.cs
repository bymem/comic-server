using System;
using System.Collections.Generic;

namespace ComicServer.Models.ModelsDto;

/// <summary>One page of an image-based book (CBZ, CBR, image folder, PDF).</summary>
public class PageDto
{
    /// <summary>1-based.</summary>
    public int Number { get; set; }

    /// <summary>Image size in pixels, so the reader can lay the page out before it loads.</summary>
    public int Width { get; set; }
    public int Height { get; set; }

    /// <summary>Relative to the server URL. Versioned with the file, so it is cached for a year.</summary>
    public string Url { get; set; }
}

/// <summary>The logged-in user's position in a book.</summary>
public class ProgressDto
{
    /// <summary>1-based page.</summary>
    public int Page { get; set; }

    /// <summary>0–100.</summary>
    public double Percentage { get; set; }

    public bool Finished { get; set; }
    public DateTime LastReadAt { get; set; }
}

public class SaveProgressRequest
{
    /// <summary>1-based page the reader is on.</summary>
    public int Page { get; set; }

    /// <summary>Seconds actively read since the last save (the app only counts while in use).</summary>
    public int ElapsedSeconds { get; set; }
}

/// <summary>The books before and after one in its series' reading order (null at either end).</summary>
public class BookNeighborsDto
{
    public BookDto Previous { get; set; }
    public BookDto Next { get; set; }
}
