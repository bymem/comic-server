using System;
using System.Collections.Generic;

namespace ComicServer.Models.ModelsDal;

public class User
{
    public Guid Id { get; set; }

    /// <summary>As the user typed it; shown in the UI.</summary>
    public string Username { get; set; }

    /// <summary>Lower-case, trimmed username. Unique — used for login lookups.</summary>
    public string NormalizedUsername { get; set; }

    public string PasswordHash { get; set; }

    /// <summary>Hash of the user's PIN (spec 5.3); null = no PIN. One PIN for every device that remembers the user.</summary>
    public string PinHash { get; set; }

    public bool IsAdmin { get; set; }
    public bool CanDownload { get; set; }
    public bool CanEditMetadata { get; set; }
    public DateTime CreatedAt { get; set; }

    /// <summary>Highest age rating this user sees (e.g. 13 = books rated up to 13+); null = no limit. Ignored for admins.</summary>
    public int? AgeLimit { get; set; }

    /// <summary>With an age limit: also hide books that have no age rating.</summary>
    public bool HideUnrated { get; set; }

    /// <summary>OPDS page streaming moves the reading progress (spec 8.5). Off by default: browsing pages would move it too.</summary>
    public bool OpdsPageProgress { get; set; }

    /// <summary>When the profile picture was last uploaded (the image's cache version); null = initials avatar.</summary>
    public DateTime? AvatarUpdatedAt { get; set; }

    public List<Device> Devices { get; set; } = new();

    /// <summary>Libraries the admin hid from this user.</summary>
    public List<UserHiddenLibrary> HiddenLibraries { get; set; } = new();
}
