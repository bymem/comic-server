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
    public bool IsAdmin { get; set; }
    public bool CanDownload { get; set; }
    public bool CanEditMetadata { get; set; }
    public DateTime CreatedAt { get; set; }

    public List<Device> Devices { get; set; } = new();
}
