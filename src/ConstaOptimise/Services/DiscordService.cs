using System.Net.Http;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using ConstaOptimise.Core;

namespace ConstaOptimise.Services;

/// <summary>
/// Contul de Discord legat pe site. Aplicația întreabă serverul (care ține legătura), descarcă poza
/// și o păstrează local, ca să apară imediat și offline.
/// </summary>
public static class DiscordService
{
    public static bool Linked { get; private set; }
    public static string Username { get; private set; }
    public static ImageSource Avatar { get; private set; }
    public static event Action Changed;

    private static string CachePath => Path.Combine(AppConfig.DataDir, "discord-avatar.png");
    private static readonly HttpClient Http = new() { Timeout = TimeSpan.FromSeconds(15) };

    /// <summary>Încarcă din cache (instant), apoi întreabă serverul.</summary>
    public static async Task RefreshAsync()
    {
        if (!AccountService.HasSession)
        {
            if (Linked) { Linked = false; Username = null; Avatar = null; Raise(); }
            return;
        }
        if (Avatar == null && Settings.Current.DiscordName != null)
        {
            Linked = true; Username = Settings.Current.DiscordName;
            Avatar = Load(File.Exists(CachePath) ? await File.ReadAllBytesAsync(CachePath) : null);
            Raise();
        }
        var r = await ApiClient.PostAsync("/api/app/discord", new { }, AccountService.RefreshToken);
        if (!r.Ok && !r.Offline) return;
        if (r.Offline) return;
        if (r.Ok && !r.Bool("linked"))
        {
            Linked = false; Username = null; Avatar = null;
            Settings.Current.DiscordName = null; Settings.Save();
            try { File.Delete(CachePath); } catch { }
            Raise(); return;
        }
        Linked = true; Username = r.Str("username");
        Settings.Current.DiscordName = Username; Settings.Save();
        try
        {
            var bytes = await Http.GetByteArrayAsync(r.Str("avatar"));
            await File.WriteAllBytesAsync(CachePath, bytes);
            Avatar = Load(bytes);
        }
        catch { /* fără poză: rămâne inițiala */ }
        Raise();
    }

    private static ImageSource Load(byte[] b)
    {
        if (b == null || b.Length == 0) return null;
        try
        {
            var img = new BitmapImage();
            img.BeginInit(); img.CacheOption = BitmapCacheOption.OnLoad; img.StreamSource = new MemoryStream(b); img.DecodePixelWidth = 128; img.EndInit();
            img.Freeze();
            return img;
        }
        catch { return null; }
    }

    private static void Raise() => System.Windows.Application.Current?.Dispatcher.InvokeAsync(() => Changed?.Invoke());
}
