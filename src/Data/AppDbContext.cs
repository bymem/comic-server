using Microsoft.EntityFrameworkCore;

namespace ComicServer.Data;

/// <summary>
/// The application's Postgres database. Entities (Models/ModelsDal) and their
/// configurations are added here as each area is built.
/// </summary>
public class AppDbContext : DbContext
{
    public AppDbContext(DbContextOptions<AppDbContext> options) : base(options)
    {
    }
}
