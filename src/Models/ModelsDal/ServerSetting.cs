namespace ComicServer.Models.ModelsDal;

/// <summary>Server-wide setting editable from the app (Settings panel). Startup settings live in .env instead.</summary>
public class ServerSetting
{
    public string Key { get; set; }
    public string Value { get; set; }
}
