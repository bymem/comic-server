using System;

namespace ComicServer.Models.ModelsDal;

/// <summary>
/// A password for one external reader app (spec 5.8), e.g. "Panels on iPhone". OPDS readers log in with the
/// username + this, so the main password never goes into third-party apps. Each can be revoked on its own.
/// </summary>
public class AppPassword
{
    public Guid Id { get; set; }
    public Guid UserId { get; set; }
    public string Name { get; set; }

    /// <summary>SHA-256 of the password (it is random and long, so a fast hash is safe).</summary>
    public string Hash { get; set; }

    public DateTime CreatedAt { get; set; }
    public DateTime? LastUsedAt { get; set; }
}
