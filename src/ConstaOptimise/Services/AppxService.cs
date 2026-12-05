using ConstaOptimise.Core;

namespace ConstaOptimise.Services;

public sealed class BloatApp : ObservableObject
{
    public string Id { get; init; }
    public string Pattern { get; init; }
    public string Name { get; init; }
    public string Description => Loc.T("app." + Id);
    public bool IsOneDrive => Id == "onedrive";

    public BloatApp() => Loc.Changed += () => OnPropertyChanged(nameof(Description));

    private bool _installed; public bool Installed { get => _installed; set { if (Set(ref _installed, value)) OnPropertyChanged(nameof(StateText)); } }
    private bool _isChecked; public bool IsChecked { get => _isChecked; set => Set(ref _isChecked, value); }
    public string StateText => Installed ? Loc.T("apps.installed") : Loc.T("apps.removed");
}

/// <summary>Aplicațiile preinstalate pe care majoritatea gamerilor nu le folosesc. Se pot reinstala din Microsoft Store.</summary>
public static class AppxService
{
    public static List<BloatApp> Create() => new()
    {
        new() { Id = "onedrive", Pattern = "", Name = "OneDrive" },
        new() { Id = "copilot", Pattern = "Microsoft.Copilot", Name = "Copilot" },
        new() { Id = "teams", Pattern = "MSTeams", Name = "Microsoft Teams (personal)" },
        new() { Id = "outlook", Pattern = "Microsoft.OutlookForWindows", Name = "Outlook (nou)" },
        new() { Id = "news", Pattern = "Microsoft.BingNews", Name = "Microsoft News" },
        new() { Id = "weather", Pattern = "Microsoft.BingWeather", Name = "MSN Weather" },
        new() { Id = "solitaire", Pattern = "Microsoft.MicrosoftSolitaireCollection", Name = "Solitaire Collection" },
        new() { Id = "candy", Pattern = "king.com.*", Name = "Candy Crush & King" },
        new() { Id = "clipchamp", Pattern = "Clipchamp.Clipchamp", Name = "Clipchamp" },
        new() { Id = "office", Pattern = "Microsoft.MicrosoftOfficeHub", Name = "Microsoft 365 (Office hub)" },
        new() { Id = "todo", Pattern = "Microsoft.Todos", Name = "Microsoft To Do" },
        new() { Id = "gethelp", Pattern = "Microsoft.GetHelp", Name = "Get Help" },
        new() { Id = "tips", Pattern = "Microsoft.Getstarted", Name = "Tips" },
        new() { Id = "feedback", Pattern = "Microsoft.WindowsFeedbackHub", Name = "Feedback Hub" },
        new() { Id = "maps", Pattern = "Microsoft.WindowsMaps", Name = "Maps" },
        new() { Id = "people", Pattern = "Microsoft.People", Name = "People" },
        new() { Id = "powerautomate", Pattern = "Microsoft.PowerAutomateDesktop", Name = "Power Automate" },
        new() { Id = "devhome", Pattern = "Microsoft.Windows.DevHome", Name = "Dev Home" },
        new() { Id = "family", Pattern = "MicrosoftCorporationII.MicrosoftFamily", Name = "Microsoft Family" },
        new() { Id = "cortana", Pattern = "Microsoft.549981C3F5F10", Name = "Cortana" },
    };

    private static string Ps(string cmd) => BoostService.Run("powershell", $"-NoProfile -ExecutionPolicy Bypass -Command \"{cmd}\"", 120000);

    public static void Detect(IEnumerable<BloatApp> apps)
    {
        var names = new HashSet<string>(Ps("Get-AppxPackage -AllUsers | Select-Object -ExpandProperty Name")
            .Split('\n', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries), StringComparer.OrdinalIgnoreCase);
        foreach (var a in apps)
        {
            bool inst = a.IsOneDrive ? OneDriveInstalled() : names.Any(n => Like(n, a.Pattern));
            System.Windows.Application.Current?.Dispatcher.Invoke(() => { a.Installed = inst; if (!inst) a.IsChecked = false; });
        }
    }

    private static bool Like(string name, string pattern)
        => pattern.EndsWith("*") ? name.StartsWith(pattern.TrimEnd('*'), StringComparison.OrdinalIgnoreCase) : name.Equals(pattern, StringComparison.OrdinalIgnoreCase);

    private static bool OneDriveInstalled()
    {
        string local = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), @"Microsoft\OneDrive\OneDrive.exe");
        string pf = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), @"Microsoft OneDrive\OneDrive.exe");
        return File.Exists(local) || File.Exists(pf);
    }

    public static void Remove(BloatApp a)
    {
        if (a.IsOneDrive)
        {
            BoostService.Run("taskkill", "/f /im OneDrive.exe");
            string win = Environment.GetFolderPath(Environment.SpecialFolder.Windows);
            foreach (var setup in new[] { Path.Combine(win, @"System32\OneDriveSetup.exe"), Path.Combine(win, @"SysWOW64\OneDriveSetup.exe") })
                if (File.Exists(setup)) { BoostService.Run(setup, "/uninstall", 180000); break; }
            if (OneDriveInstalled()) BoostService.Run("winget", "uninstall --id Microsoft.OneDrive --silent --accept-source-agreements", 180000);
            return;
        }
        string p = a.Pattern.Replace("'", "");
        Ps($"Get-AppxPackage -AllUsers -Name '{p}' | Remove-AppxPackage -AllUsers -ErrorAction SilentlyContinue; " +
           $"Get-AppxProvisionedPackage -Online | Where-Object DisplayName -like '{p}' | Remove-AppxProvisionedPackage -Online -ErrorAction SilentlyContinue");
    }
}
