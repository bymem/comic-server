using System;
using System.Collections.Generic;
using System.IO;
using System.Security.Cryptography;
using Microsoft.Extensions.Configuration;

namespace ComicServer
{
    /// <summary>
    /// The key logins are signed with. Taken from the settings (JWT_SECRET) when set; otherwise made once on the
    /// first start and kept in the config folder, so a new install needs no secrets. Losing the file only logs
    /// everyone out.
    /// </summary>
    public static class SigningSecret
    {
        public const string SettingKey = "ApplicationSettings:JWTSecret";
        private const string FileName = "secret.key";

        /// <summary>Adds the stored (or a new) key to the configuration when none is set.</summary>
        public static void AddTo(IConfigurationBuilder builder)
        {
            var current = builder.Build();
            string secret = current[SettingKey];
            // "<Secret>" is appsettings.json's placeholder
            if (!string.IsNullOrEmpty(secret) && secret != "<Secret>")
            {
                return;
            }

            string configPath = current["StorageSettings:ConfigPath"] ?? "/config";
            string file = Path.Combine(configPath, FileName);
            if (!File.Exists(file))
            {
                Directory.CreateDirectory(configPath);
                string key = Convert.ToBase64String(RandomNumberGenerator.GetBytes(48));
                // Readable by the server only
                using (var stream = new FileStream(file, new FileStreamOptions
                       {
                           Mode = FileMode.CreateNew,
                           Access = FileAccess.Write,
                           UnixCreateMode = OperatingSystem.IsWindows() ? null : UnixFileMode.UserRead | UnixFileMode.UserWrite
                       }))
                using (var writer = new StreamWriter(stream))
                {
                    writer.Write(key);
                }
            }

            builder.AddInMemoryCollection(new Dictionary<string, string> { [SettingKey] = File.ReadAllText(file).Trim() });
        }
    }
}
