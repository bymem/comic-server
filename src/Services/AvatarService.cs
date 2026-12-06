using System;
using System.IO;
using System.Linq;
using System.Threading.Tasks;
using ComicServer.Data;
using ComicServer.Media;
using ComicServer.Models;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace ComicServer.Services;

/// <summary>Profile pictures, stored as {config}/avatars/{userId}.webp.</summary>
public class AvatarService
{
    private readonly AppDbContext _db;
    private readonly string _root;

    public AvatarService(AppDbContext db, IOptions<StorageSettings> storage)
    {
        _db = db;
        _root = Path.Combine(storage.Value.ConfigPath, "avatars");
    }

    public async Task SaveAsync(Guid userId, Stream upload)
    {
        byte[] webp = AvatarImage.Create(upload);
        Directory.CreateDirectory(_root);
        await File.WriteAllBytesAsync(GetPath(userId), webp);

        await _db.Users.Where(x => x.Id == userId).ExecuteUpdateAsync(s => s.SetProperty(x => x.AvatarUpdatedAt, DateTime.UtcNow));
    }

    public async Task DeleteAsync(Guid userId)
    {
        File.Delete(GetPath(userId));
        await _db.Users.Where(x => x.Id == userId).ExecuteUpdateAsync(s => s.SetProperty(x => x.AvatarUpdatedAt, (DateTime?)null));
    }

    /// <summary>The avatar file and its version, or null for users without one.</summary>
    public async Task<(string Path, DateTime Version)?> FindAsync(Guid userId)
    {
        var version = await _db.Users.Where(x => x.Id == userId).Select(x => x.AvatarUpdatedAt).FirstOrDefaultAsync();
        string path = GetPath(userId);
        return version != null && File.Exists(path) ? (path, version.Value) : null;
    }

    /// <summary>Removes the file of a deleted user.</summary>
    public void DeleteFile(Guid userId)
    {
        File.Delete(GetPath(userId));
    }

    private string GetPath(Guid userId)
    {
        return Path.Combine(_root, $"{userId:N}.webp");
    }
}
