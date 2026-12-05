using System.Text.Json;
using ConstaOptimise.Core;
using Microsoft.Win32;

namespace ConstaOptimise.Services;

public sealed class TweakProfile
{
    public string Name { get; set; }
    public DateTime Created { get; set; }
    public string WindowsBuild { get; set; }
    public Dictionary<string, bool> Tweaks { get; set; } = new();
    public string Summary => Loc.F("prof.summary", Tweaks.Count(t => t.Value), Created.ToString("dd.MM.yyyy HH:mm"));
}

/// <summary>Salvează / aplică setările din catalogul de optimizări. Detectează actualizările de Windows.</summary>
public static class ProfileService
{
    private static string Dir { get { string d = Path.Combine(AppConfig.DataDir, "profiles"); Directory.CreateDirectory(d); return d; } }
    private static string FileOf(string name) => Path.Combine(Dir, string.Concat(name.Split(Path.GetInvalidFileNameChars())) + ".json");

    public static bool WindowsUpdated { get; private set; }

    public static string WindowsBuild
    {
        get
        {
            try
            {
                using var k = Registry.LocalMachine.OpenSubKey(@"SOFTWARE\Microsoft\Windows NT\CurrentVersion");
                return $"{k?.GetValue("CurrentBuild")}.{k?.GetValue("UBR")}";
            }
            catch { return "?"; }
        }
    }

    /// <summary>Apelat la pornire. Întoarce true dacă Windows s-a actualizat de la ultima rulare.</summary>
    public static bool CheckWindowsUpdate()
    {
        var s = Settings.Current; string b = WindowsBuild;
        if (!string.IsNullOrEmpty(s.LastWindowsBuild) && s.LastWindowsBuild != b)
        {
            WindowsUpdated = true;
            s.LastBuildChange = DateTime.Now;
        }
        s.LastWindowsBuild = b;
        Settings.Save();
        return WindowsUpdated;
    }

    public static List<TweakProfile> List()
    {
        var list = new List<TweakProfile>();
        foreach (var f in Directory.GetFiles(Dir, "*.json"))
        {
            try { var p = JsonSerializer.Deserialize<TweakProfile>(File.ReadAllText(f)); if (p != null) list.Add(p); } catch { }
        }
        return list.OrderByDescending(p => p.Created).ToList();
    }

    public static TweakProfile Capture(string name) => new()
    {
        Name = name, Created = DateTime.Now, WindowsBuild = WindowsBuild,
        Tweaks = TweakCatalog.All.ToDictionary(t => t.Id, t => t.IsOn),
    };

    public static void Save(TweakProfile p) => File.WriteAllText(FileOf(p.Name), JsonSerializer.Serialize(p, new JsonSerializerOptions { WriteIndented = true }));
    public static void Delete(string name) { try { File.Delete(FileOf(name)); } catch { } }

    /// <summary>Aplică profilul. Întoarce câte setări s-au modificat.</summary>
    public static int Apply(TweakProfile p)
    {
        int n = 0;
        foreach (var t in TweakCatalog.All)
        {
            t.Refresh();
            if (p.Tweaks.TryGetValue(t.Id, out bool want) && want != t.IsOn && t.Apply(want)) n++;
        }
        MaintenanceService.MarkDone("reprofile");
        return n;
    }

    public static void Export(TweakProfile p, string path) => File.WriteAllText(path, JsonSerializer.Serialize(p, new JsonSerializerOptions { WriteIndented = true }));

    public static TweakProfile Import(string path)
    {
        var p = JsonSerializer.Deserialize<TweakProfile>(File.ReadAllText(path));
        if (p == null || p.Tweaks == null) throw new InvalidDataException();
        if (string.IsNullOrWhiteSpace(p.Name)) p.Name = Path.GetFileNameWithoutExtension(path);
        Save(p);
        return p;
    }
}
