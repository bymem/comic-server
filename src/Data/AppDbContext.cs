using System;
using ComicServer.Models;
using ComicServer.Models.ModelsDal;
using Microsoft.EntityFrameworkCore;

namespace ComicServer.Data;

/// <summary>
/// The application's Postgres database. Entities live in Models/ModelsDal.
/// </summary>
public class AppDbContext : DbContext
{
    public AppDbContext(DbContextOptions<AppDbContext> options) : base(options)
    {
    }

    public DbSet<User> Users => Set<User>();
    public DbSet<Device> Devices => Set<Device>();
    public DbSet<Library> Libraries => Set<Library>();
    public DbSet<Job> Jobs => Set<Job>();
    public DbSet<ServerSetting> ServerSettings => Set<ServerSetting>();

    protected override void ConfigureConventions(ModelConfigurationBuilder configurationBuilder)
    {
        // Enums as readable strings in the database (and safe to reorder in code)
        configurationBuilder.Properties<LibrarySource>().HaveConversion<string>().HaveMaxLength(32);
        configurationBuilder.Properties<LibraryType>().HaveConversion<string>().HaveMaxLength(32);
        configurationBuilder.Properties<ScanSchedule>().HaveConversion<string>().HaveMaxLength(32);
        configurationBuilder.Properties<DevicePlatform>().HaveConversion<string>().HaveMaxLength(32);
        configurationBuilder.Properties<JobType>().HaveConversion<string>().HaveMaxLength(32);
        configurationBuilder.Properties<JobStatus>().HaveConversion<string>().HaveMaxLength(32);
        configurationBuilder.Properties<DayOfWeek>().HaveConversion<string>().HaveMaxLength(16);
    }

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<User>(entity =>
        {
            entity.Property(x => x.Username).HasMaxLength(64).IsRequired();
            entity.Property(x => x.NormalizedUsername).HasMaxLength(64).IsRequired();
            entity.Property(x => x.PasswordHash).IsRequired();
            entity.HasIndex(x => x.NormalizedUsername).IsUnique();
        });

        modelBuilder.Entity<Device>(entity =>
        {
            entity.Property(x => x.Name).HasMaxLength(128).IsRequired();
            entity.Property(x => x.RefreshTokenHash).HasMaxLength(64).IsRequired();
            entity.HasIndex(x => x.RefreshTokenHash).IsUnique();
            entity.HasIndex(x => x.UserId);
            entity.HasOne(x => x.User).WithMany(x => x.Devices).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<Library>(entity =>
        {
            entity.Property(x => x.Name).HasMaxLength(128).IsRequired();
            entity.Property(x => x.Path).IsRequired();
            entity.HasIndex(x => x.Path).IsUnique();
        });

        modelBuilder.Entity<Job>(entity =>
        {
            // At most one queued/running job of each type per library, enforced by the database
            entity.HasIndex(x => new { x.LibraryId, x.Type })
                .IsUnique()
                .HasFilter("\"Status\" IN ('Queued', 'Running')")
                .HasDatabaseName("IX_Jobs_OneActivePerLibrary");

            entity.HasOne(x => x.Library).WithMany().OnDelete(DeleteBehavior.SetNull);
        });

        modelBuilder.Entity<ServerSetting>(entity =>
        {
            entity.HasKey(x => x.Key);
            entity.Property(x => x.Key).HasMaxLength(128);
        });
    }
}
