namespace ConstaOptimise.Core;

public static class AppConfig
{
    /// <summary>Adresa serverului (site + API). Se schimbă aici dacă muți site-ul pe alt domeniu.</summary>
    public const string ApiBase = "https://web-production-be439002.up.railway.app";

    /// <summary>Cheia publică pereche cu LICENSE_PRIVATE_KEY de pe server. Verifică token-urile offline.</summary>
    public const string PublicKey = "MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAETWQvObwlMx3y2uEaPXj4P0rqUQvMd2mlR8JwBXF9h8xe6rmAiev40E3Z9dVlotE5sq1J1M6LWmf0iKoYreDi7w==";

    public static Version Version => typeof(AppConfig).Assembly.GetName().Version ?? new Version(2, 0, 0);
    public static string VersionText => Version.ToString(3);

    public static string DataDir
    {
        get
        {
            string d = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "CONSTA-Optimise");
            Directory.CreateDirectory(d);
            return d;
        }
    }

    public static void OpenUrl(string url)
    {
        try { System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo(url) { UseShellExecute = true }); } catch { }
    }
}
