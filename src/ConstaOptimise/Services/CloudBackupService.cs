using System.Text.Json;
using ConstaOptimise.Core;

namespace ConstaOptimise.Services;

/// <summary>Backup în cont: profilurile de optimizare + preferințele (culoare, limbă, dashboard). Restaurare pe orice PC.</summary>
public static class CloudBackupService
{
    private sealed class Payload
    {
        public int V { get; set; } = 1;
        public List<TweakProfile> Profiles { get; set; } = new();
        public string Accent { get; set; }
        public string Language { get; set; }
        public bool DashboardCustom { get; set; }
        public List<string> DashboardWidgets { get; set; }
        public string AutoProfile { get; set; }
    }

    public static async Task<(bool ok, string message)> SaveAsync()
    {
        var s = Settings.Current;
        var p = new Payload { Profiles = ProfileService.List(), Accent = s.Accent, Language = s.Language, DashboardCustom = s.DashboardCustom, DashboardWidgets = s.DashboardWidgets, AutoProfile = s.AutoProfile };
        var r = await ApiClient.PostAsync("/api/app/backup/save", new { refreshToken = AccountService.RefreshToken, data = JsonSerializer.Serialize(p) });
        return r.Ok ? (true, Loc.F("cloud.saved", p.Profiles.Count)) : (false, r.Message);
    }

    public static async Task<(bool ok, string message)> RestoreAsync()
    {
        var r = await ApiClient.PostAsync("/api/app/backup/load", new { refreshToken = AccountService.RefreshToken });
        if (!r.Ok) return (false, r.Message);
        string data = r.Str("data");
        if (string.IsNullOrEmpty(data)) return (false, Loc.T("cloud.none"));
        var p = JsonSerializer.Deserialize<Payload>(data);
        if (p == null) return (false, Loc.T("cloud.none"));
        foreach (var prof in p.Profiles.Where(x => !string.IsNullOrWhiteSpace(x.Name))) ProfileService.Save(prof);
        var s = Settings.Current;
        if (!string.IsNullOrEmpty(p.Accent)) ThemeService.Apply(p.Accent);
        if (!string.IsNullOrEmpty(p.Language)) Loc.I.SetLanguage(p.Language);
        s.DashboardCustom = p.DashboardCustom; s.DashboardWidgets = p.DashboardWidgets;
        if (!string.IsNullOrEmpty(p.AutoProfile)) s.AutoProfile = p.AutoProfile;
        Settings.Save();
        var when = DateTimeOffset.FromUnixTimeMilliseconds(r.Num("updated")).LocalDateTime;
        return (true, Loc.F("cloud.restored", p.Profiles.Count, when.ToString("dd.MM.yyyy HH:mm"), r.Str("machine") ?? "?"));
    }
}
