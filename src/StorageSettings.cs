namespace ComicServer
{
    /// <summary>
    /// Folders inside the container (bound from "StorageSettings" in appsettings).
    /// The host side of these is set by the volume mounts in docker-compose.yaml.
    /// </summary>
    public class StorageSettings
    {
        /// <summary>Thumbnails, rendered PDF pages, avatars, logs, backups, data protection keys.</summary>
        public string ConfigPath { get; set; } = "/config";

        /// <summary>Root that all library folders must live under; the folder browser starts here.</summary>
        public string MediaPath { get; set; } = "/media";
    }
}
