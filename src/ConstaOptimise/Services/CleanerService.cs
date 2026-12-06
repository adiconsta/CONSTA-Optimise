using ConstaOptimise.Core;

namespace ConstaOptimise.Services;

public sealed class CleanCategory : ObservableObject
{
    public string Id { get; init; }
    private string _name, _desc, _group;
    public string Name { get => Loc.T(_name); init => _name = value; }
    public string Description { get => Loc.T(_desc); init => _desc = value; }
    public string Icon { get; init; }
    public string Group { get => Loc.T(_group); init => _group = value; }
    /// <summary>Folderele al caror CONTINUT se sterge (folderul in sine ramane).</summary>
    public Func<IEnumerable<string>> Roots { get; init; } = () => Array.Empty<string>();
    /// <summary>Fisiere individuale (ex: MEMORY.DMP, thumbcache_*.db).</summary>
    public Func<IEnumerable<string>> Files { get; init; } = () => Array.Empty<string>();
    /// <summary>Sarim peste fisierele modificate recent (pot fi folosite de un installer care ruleaza).</summary>
    public double MinAgeHours { get; init; }
    public bool IsRecycleBin { get; init; }

    private bool _isChecked = true;
    public bool IsChecked { get => _isChecked; set => Set(ref _isChecked, value); }

    private long _size;
    public long Size { get => _size; set { if (Set(ref _size, value)) OnPropertyChanged(nameof(SizeText)); } }

    private int _count;
    public int Count { get => _count; set { if (Set(ref _count, value)) OnPropertyChanged(nameof(SizeText)); } }

    private bool _scanned;
    public bool Scanned { get => _scanned; set { if (Set(ref _scanned, value)) OnPropertyChanged(nameof(SizeText)); } }

    public string SizeText => !Scanned ? "—" : Size == 0 ? Loc.T("cl.clean") : Loc.F("cl.found", Fmt.Bytes(Size), Count.ToString("N0", System.Globalization.CultureInfo.GetCultureInfo(Loc.I.IsEnglish ? "en-GB" : "ro-RO")));
}

/// <summary>
/// Curatarea fisierelor inutile. Reguli de siguranta:
///  - stergem DOAR in folderele din lista de mai jos (temp, cache-uri);
///  - nu urmam niciodata junction-uri / symlink-uri (ca sa nu iesim din folder);
///  - fisierele blocate (folosite de alt program) sunt sarite, nu fortate.
/// </summary>
public static class CleanerService
{
    private static string Env(string v) => Environment.GetEnvironmentVariable(v) ?? "";
    private static string Local => Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
    private static string Roaming => Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData);
    private static string ProgramData => Environment.GetFolderPath(Environment.SpecialFolder.CommonApplicationData);
    private static string Win => Environment.GetFolderPath(Environment.SpecialFolder.Windows);

    /// <summary>Pentru browsere Chromium: User Data\Default, User Data\Profile 1 ...</summary>
    private static IEnumerable<string> ChromiumProfiles(string userData, params string[] subs)
    {
        if (!Directory.Exists(userData)) yield break;
        string[] dirs;
        try { dirs = Directory.GetDirectories(userData); } catch { yield break; }
        foreach (var p in dirs)
        {
            string n = Path.GetFileName(p);
            if (n != "Default" && !n.StartsWith("Profile ", StringComparison.Ordinal) && n != "Guest Profile") continue;
            foreach (var s in subs) yield return Path.Combine(p, s);
        }
        foreach (var s in new[] { "ShaderCache", "GrShaderCache" }) yield return Path.Combine(userData, s);
    }

    private static readonly string[] ChromiumCache = { @"Cache\Cache_Data", "Code Cache", "GPUCache", @"Service Worker\CacheStorage" };
    private static readonly string[] ElectronCache = { @"Cache\Cache_Data", "Code Cache", "GPUCache" };

    public static List<CleanCategory> CreateCategories() => new()
    {
        // ---------------- Windows ----------------
        new CleanCategory
        {
            Id = "usertemp", Group = "Windows", Icon = "\uE74D", Name = "Fișiere temporare (utilizator)",
            Description = "Fișiere lăsate în urmă de programe și installere (%TEMP%).",
            Roots = () => new[] { Path.GetTempPath() }, MinAgeHours = 2,
        },
        new CleanCategory
        {
            Id = "wintemp", Group = "Windows", Icon = "\uE74D", Name = "Fișiere temporare Windows",
            Description = "C:\\Windows\\Temp",
            Roots = () => new[] { Path.Combine(Win, "Temp") }, MinAgeHours = 2,
        },
        new CleanCategory
        {
            Id = "wu", Group = "Windows", Icon = "\uE895", Name = "Cache Windows Update",
            Description = "Actualizări deja instalate, descărcate temporar. Se pot șterge în siguranță.",
            Roots = () => new[]
            {
                Path.Combine(Win, "SoftwareDistribution", "Download"),
                Path.Combine(Win, @"ServiceProfiles\NetworkService\AppData\Local\Microsoft\Windows\DeliveryOptimization\Cache"),
            },
        },
        new CleanCategory
        {
            Id = "dumps", Group = "Windows", Icon = "\uE783", Name = "Rapoarte de erori & crash dumps",
            Description = "Fișiere create când un program sau Windows se blochează.",
            Roots = () => new[]
            {
                Path.Combine(Local, "CrashDumps"),
                Path.Combine(ProgramData, @"Microsoft\Windows\WER\ReportArchive"),
                Path.Combine(ProgramData, @"Microsoft\Windows\WER\ReportQueue"),
                Path.Combine(Local, @"Microsoft\Windows\WER\ReportArchive"),
                Path.Combine(Local, @"Microsoft\Windows\WER\ReportQueue"),
                Path.Combine(Win, "Minidump"),
                Path.Combine(Win, "LiveKernelReports"),
            },
            Files = () => new[] { Path.Combine(Win, "MEMORY.DMP") },
        },
        new CleanCategory
        {
            Id = "thumbs", Group = "Windows", Icon = "\uE8B9", Name = "Cache miniaturi (thumbnails)",
            Description = "Previzualizările pozelor/videoclipurilor. Windows le reface automat.",
            Files = () => SafeFiles(Path.Combine(Local, @"Microsoft\Windows\Explorer"), "thumbcache_*.db")
                          .Concat(SafeFiles(Path.Combine(Local, @"Microsoft\Windows\Explorer"), "iconcache_*.db")),
        },
        new CleanCategory
        {
            Id = "logs", Group = "Windows", Icon = "\uE9F9", Name = "Jurnale vechi Windows",
            Description = "Fișiere .log din Windows\\Logs mai vechi de 7 zile.",
            Roots = () => new[] { Path.Combine(Win, "Logs", "CBS"), Path.Combine(Win, "Logs", "DISM") },
            MinAgeHours = 24 * 7,
        },
        new CleanCategory
        {
            Id = "recycle", Group = "Windows", Icon = "\uE74D", Name = "Coșul de gunoi",
            Description = "Golește coșul de gunoi de pe toate partițiile.",
            IsRecycleBin = true,
        },

        // ---------------- Browsere ----------------
        new CleanCategory
        {
            Id = "chrome", Group = "Browsere", Icon = "\uE774", Name = "Google Chrome – cache",
            Description = "Doar cache-ul. Parolele, istoricul și login-urile NU se șterg.",
            Roots = () => ChromiumProfiles(Path.Combine(Local, @"Google\Chrome\User Data"), ChromiumCache),
        },
        new CleanCategory
        {
            Id = "edge", Group = "Browsere", Icon = "\uE774", Name = "Microsoft Edge – cache",
            Description = "Doar cache-ul. Parolele, istoricul și login-urile NU se șterg.",
            Roots = () => ChromiumProfiles(Path.Combine(Local, @"Microsoft\Edge\User Data"), ChromiumCache),
        },
        new CleanCategory
        {
            Id = "brave", Group = "Browsere", Icon = "\uE774", Name = "Brave / Opera GX – cache",
            Description = "Doar cache-ul browserelor Brave și Opera GX.",
            Roots = () => ChromiumProfiles(Path.Combine(Local, @"BraveSoftware\Brave-Browser\User Data"), ChromiumCache)
                .Concat(new[]
                {
                    Path.Combine(Local, @"Opera Software\Opera GX Stable\Cache\Cache_Data"),
                    Path.Combine(Roaming, @"Opera Software\Opera GX Stable\Code Cache"),
                    Path.Combine(Roaming, @"Opera Software\Opera GX Stable\GPUCache"),
                }),
        },
        new CleanCategory
        {
            Id = "firefox", Group = "Browsere", Icon = "\uE774", Name = "Firefox – cache",
            Description = "Doar cache-ul (cache2).",
            Roots = () => SafeDirs(Path.Combine(Local, @"Mozilla\Firefox\Profiles")).Select(p => Path.Combine(p, "cache2")),
        },

        // ---------------- Gaming ----------------
        new CleanCategory
        {
            Id = "discord", Group = "Gaming", Icon = "\uE8BD", Name = "Discord – cache",
            Description = "Imagini și fișiere cache din Discord. Contul rămâne logat.",
            Roots = () => new[] { "discord", "discordptb", "discordcanary" }
                .SelectMany(d => ElectronCache.Select(c => Path.Combine(Roaming, d, c))),
        },
        new CleanCategory
        {
            Id = "launchers", Group = "Gaming", Icon = "\uE7FC", Name = "Steam / Epic / Battle.net – cache web",
            Description = "Cache-ul paginilor din launchere (nu jocurile!).",
            Roots = () => new[]
            {
                Path.Combine(Local, @"Steam\htmlcache\Cache"),
                Path.Combine(Local, @"Steam\htmlcache\Code Cache"),
                Path.Combine(Local, @"Steam\htmlcache\GPUCache"),
                Path.Combine(Local, @"EpicGamesLauncher\Saved\webcache"),
                Path.Combine(Local, @"EpicGamesLauncher\Saved\webcache_4147"),
                Path.Combine(Local, @"EpicGamesLauncher\Saved\webcache_4430"),
                Path.Combine(Local, @"EpicGamesLauncher\Saved\Logs"),
                Path.Combine(Local, @"Battle.net\BrowserCache"),
                Path.Combine(ProgramData, @"Battle.net\Agent\Logs"),
            },
        },
        new CleanCategory
        {
            Id = "shaders", Group = "Gaming", Icon = "\uE7F4", Name = "Cache shadere GPU (DirectX / NVIDIA / AMD)",
            Description = "Utile dacă ai stuttering după un update de driver. Primele porniri ale jocurilor pot fi puțin mai lente.",
            Roots = () => new[]
            {
                Path.Combine(Local, "D3DSCache"),
                Path.Combine(Local, @"NVIDIA\DXCache"),
                Path.Combine(Local, @"NVIDIA\GLCache"),
                Path.Combine(Local, @"AMD\DxCache"),
                Path.Combine(Local, @"AMD\DxcCache"),
                Path.Combine(Local, @"AMD\VkCache"),
                Path.Combine(Local, @"Intel\ShaderCache"),
            },
            IsChecked = false,
        },
    };

    private static IEnumerable<string> SafeDirs(string path)
    {
        try { return Directory.Exists(path) ? Directory.GetDirectories(path) : Array.Empty<string>(); }
        catch { return Array.Empty<string>(); }
    }

    private static IEnumerable<string> SafeFiles(string path, string pattern)
    {
        try { return Directory.Exists(path) ? Directory.GetFiles(path, pattern) : Array.Empty<string>(); }
        catch { return Array.Empty<string>(); }
    }

    private static bool IsReparse(FileSystemInfo i)
    {
        try { return (i.Attributes & FileAttributes.ReparsePoint) != 0; } catch { return true; }
    }

    /// <summary>Toate fisierele dintr-un folder, recursiv, fara sa urmeze junction-uri.</summary>
    private static IEnumerable<FileInfo> Walk(string root)
    {
        if (string.IsNullOrWhiteSpace(root)) yield break;
        DirectoryInfo start;
        try { start = new DirectoryInfo(root); if (!start.Exists || IsReparse(start)) yield break; }
        catch { yield break; }

        var stack = new Stack<DirectoryInfo>();
        stack.Push(start);
        while (stack.Count > 0)
        {
            var dir = stack.Pop();
            FileSystemInfo[] entries;
            try { entries = dir.GetFileSystemInfos(); } catch { continue; }
            foreach (var e in entries)
            {
                if (e is DirectoryInfo d) { if (!IsReparse(d)) stack.Push(d); }
                else if (e is FileInfo f && !IsReparse(f)) yield return f;
            }
        }
    }

    private static IEnumerable<FileInfo> Targets(CleanCategory c)
    {
        DateTime limit = DateTime.Now.AddHours(-c.MinAgeHours);
        var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (var root in c.Roots().Distinct(StringComparer.OrdinalIgnoreCase))
            foreach (var f in Walk(root))
                if ((c.MinAgeHours <= 0 || f.LastWriteTime < limit) && seen.Add(f.FullName)) yield return f;
        foreach (var path in c.Files())
        {
            FileInfo f;
            try { f = new FileInfo(path); if (!f.Exists || IsReparse(f)) continue; } catch { continue; }
            if (seen.Add(f.FullName)) yield return f;
        }
    }

    public static void Scan(CleanCategory c)
    {
        long size = 0; int count = 0;
        if (c.IsRecycleBin)
        {
            var info = new Native.SHQUERYRBINFO { cbSize = System.Runtime.InteropServices.Marshal.SizeOf<Native.SHQUERYRBINFO>() };
            if (Native.SHQueryRecycleBin(null, ref info) == 0) { size = info.i64Size; count = (int)info.i64NumItems; }
        }
        else
        {
            foreach (var f in Targets(c))
            {
                try { size += f.Length; count++; } catch { }
            }
        }
        System.Windows.Application.Current?.Dispatcher.Invoke(() =>
        {
            c.Size = size; c.Count = count; c.Scanned = true;
        });
    }

    /// <summary>Sterge si intoarce cati bytes s-au eliberat.</summary>
    public static long Clean(CleanCategory c)
    {
        if (c.IsRecycleBin)
        {
            Scan(c);
            long before = c.Size;
            Native.SHEmptyRecycleBin(IntPtr.Zero, null, Native.SHERB_NOCONFIRMATION | Native.SHERB_NOPROGRESSUI | Native.SHERB_NOSOUND);
            Scan(c);
            return Math.Max(0, before - c.Size);
        }

        long freed = 0;
        foreach (var f in Targets(c).ToList())
        {
            try
            {
                long len = f.Length;
                if ((f.Attributes & FileAttributes.ReadOnly) != 0) f.Attributes &= ~FileAttributes.ReadOnly;
                f.Delete();
                freed += len;
            }
            catch { /* fisier folosit de alt program -> il sarim */ }
        }

        // folderele goale ramase (dar nu radacinile)
        foreach (var root in c.Roots())
        {
            try
            {
                if (!Directory.Exists(root)) continue;
                var rootInfo = new DirectoryInfo(root);
                if (IsReparse(rootInfo)) continue;
                foreach (var d in rootInfo.EnumerateDirectories("*", new EnumerationOptions { RecurseSubdirectories = true, IgnoreInaccessible = true, AttributesToSkip = FileAttributes.ReparsePoint })
                                          .OrderByDescending(x => x.FullName.Length))
                {
                    try { if (!d.EnumerateFileSystemInfos().Any()) d.Delete(); } catch { }
                }
            }
            catch { }
        }

        Scan(c);
        return freed;
    }
}
