using System.Collections.ObjectModel;
using System.Text.Json;
using ConstaOptimise.Core;
using ConstaOptimise.Services;
using ConstaOptimise.Views;

namespace ConstaOptimise.ViewModels;

public sealed class AdminUser
{
    public string Id { get; init; }
    public string Email { get; init; }
    public string Name { get; init; }
    public string State { get; init; }
    public string Label { get; init; }
    public string LicenseId { get; init; }
    public int Devices { get; init; }
    public int MaxDevices { get; init; }
    public string Note { get; init; }
    /// <summary>Are acces la Cloth Studio (îl primește ca update în aplicație).</summary>
    public bool Cloth { get; init; }
    public string ClothButton => Loc.T(Cloth ? "adm.cloth.remove" : "adm.cloth.give");
    /// <summary>Are acces la CONSTA Shaders.</summary>
    public bool Shaders { get; init; }
    public string ShadersButton => Loc.T(Shaders ? "adm.sh.remove" : "adm.sh.give");
    public bool HasLicense => !string.IsNullOrEmpty(LicenseId);
    public bool IsRevoked => State == "revoked";
    public string StateText => Loc.T("adm.state." + State);
    public string DevicesText => HasLicense ? Loc.F("adm.devices", Devices, MaxDevices) : "";
    public string Initial => string.IsNullOrEmpty(Email) ? "?" : Email.Substring(0, 1).ToUpperInvariant();
}

/// <summary>Panoul de administrare din aplicație (vizibil doar contului de admin). Folosește API-ul /api/admin.</summary>
public sealed class AdminViewModel : ObservableObject, IPageActivated
{
    public ObservableCollection<AdminUser> Users { get; } = new();

    public AdminViewModel()
    {
        SearchCommand = new AsyncRelayCommand(LoadAsync);
        LifetimeCommand = new AsyncRelayCommand(p => GrantAsync(p as AdminUser, true, 0));
        DaysCommand = new AsyncRelayCommand(p => GrantAsync(p as AdminUser, false, Math.Max(1, Days)));
        RevokeCommand = new AsyncRelayCommand(async p =>
        {
            if (p is not AdminUser u) return;
            bool revoke = !u.IsRevoked;
            if (revoke && !ConfirmDialog.Show(Loc.T("adm.suspend"), Loc.F("adm.suspend.msg", u.Email), Loc.T("adm.suspend"))) return;
            await Call("/api/admin/revoke", new { userId = u.Id, revoked = revoke });
            await LoadAsync();
        });
        XmasCommand = new AsyncRelayCommand(async () =>
        {
            string next = SeasonalTheme.Server == "christmas" ? "off" : "christmas";
            var r = await Call("/api/admin/theme", new { theme = next });
            if (!r.Ok) return;
            SeasonalTheme.SetServer(next);
            OnPropertyChanged(nameof(XmasOn)); OnPropertyChanged(nameof(XmasButton));
            Toast.Show(Loc.T(next == "christmas" ? "xmas.adm.on" : "xmas.adm.off"), ToastKind.Success);
        });
        WebCommand = new RelayCommand(() => AppConfig.OpenUrl(AppConfig.ApiBase + "/admin/login"));
        ClothCommand = new AsyncRelayCommand(async p =>
        {
            if (p is not AdminUser u) return;
            bool on = !u.Cloth;
            if (!on && !ConfirmDialog.Show(Loc.T("adm.cloth.remove"), Loc.F("adm.cloth.remove.msg", u.Email), Loc.T("adm.cloth.remove"))) return;
            var r = await Call("/api/admin/cloth", new { userId = u.Id, on });
            if (r.Ok) Toast.Show(Loc.F(on ? "adm.cloth.given" : "adm.cloth.removed", u.Email), ToastKind.Success);
            await LoadAsync();
        });
        ShadersCommand = new AsyncRelayCommand(async p =>
        {
            if (p is not AdminUser u) return;
            bool on = !u.Shaders;
            if (!on && !ConfirmDialog.Show(Loc.T("adm.sh.remove"), Loc.F("adm.sh.remove.msg", u.Email), Loc.T("adm.sh.remove"))) return;
            var r = await Call("/api/admin/shaders", new { userId = u.Id, on });
            if (r.Ok) Toast.Show(Loc.F(on ? "adm.sh.given" : "adm.sh.removed", u.Email), ToastKind.Success);
            await LoadAsync();
        });
    }

    public AsyncRelayCommand SearchCommand { get; }
    public AsyncRelayCommand LifetimeCommand { get; }
    public AsyncRelayCommand DaysCommand { get; }
    public AsyncRelayCommand RevokeCommand { get; }
    public RelayCommand WebCommand { get; }
    public AsyncRelayCommand ClothCommand { get; }
    public AsyncRelayCommand ShadersCommand { get; }

    private string _query = ""; public string Query { get => _query; set => Set(ref _query, value); }
    private int _days = 30; public int Days { get => _days; set => Set(ref _days, value); }
    private int _maxDevices = 2; public int MaxDevices { get => _maxDevices; set => Set(ref _maxDevices, value); }
    private string _note = ""; public string Note { get => _note; set => Set(ref _note, value); }
    private bool _loading; public bool Loading { get => _loading; set => Set(ref _loading, value); }
    private long _statUsers, _statActive, _statDevices; private string _statLatest = "—";
    public long StatUsers { get => _statUsers; set => Set(ref _statUsers, value); }
    public long StatActive { get => _statActive; set => Set(ref _statActive, value); }
    public long StatDevices { get => _statDevices; set => Set(ref _statDevices, value); }
    public string StatLatest { get => _statLatest; set => Set(ref _statLatest, value); }

    public AsyncRelayCommand XmasCommand { get; }
    public bool XmasOn => SeasonalTheme.Server == "christmas";
    public string XmasButton => Loc.T(XmasOn ? "xmas.adm.disable" : "xmas.adm.enable");

    public void OnActivated() { OnPropertyChanged(nameof(XmasOn)); OnPropertyChanged(nameof(XmasButton)); _ = LoadAsync(); }

    private async Task<ApiResult> Call(string path, object body)
    {
        var r = await ApiClient.PostAsync(path, body, AccountService.RefreshToken);
        if (!r.Ok) Toast.Show(r.Message, ToastKind.Error);
        return r;
    }

    private async Task LoadAsync()
    {
        Loading = true;
        var st = await Call("/api/admin/stats", new { });
        if (st.Ok) { StatUsers = st.Num("users"); StatActive = st.Num("activeLicenses"); StatDevices = st.Num("devices"); StatLatest = st.Str("latest") ?? "—"; }
        var r = await Call("/api/admin/users", new { q = Query });
        Users.Clear();
        if (r.Ok && r.Body.TryGetProperty("users", out var arr))
        {
            foreach (var u in arr.EnumerateArray())
            {
                string S(string n) => u.TryGetProperty(n, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() : "";
                int I(string n) => u.TryGetProperty(n, out var v) && v.ValueKind == JsonValueKind.Number ? v.GetInt32() : 0;
                bool B(string n) => u.TryGetProperty(n, out var v) && v.ValueKind == JsonValueKind.True;
                if (S("role") == "admin") continue;
                Users.Add(new AdminUser { Id = S("id"), Email = S("email"), Name = S("name"), State = S("state"), Label = S("label"), LicenseId = S("lid"), Devices = I("devices"), MaxDevices = I("maxDevices"), Note = S("note"), Cloth = B("cloth"), Shaders = B("shaders") });
            }
        }
        Loading = false;
    }

    private async Task GrantAsync(AdminUser u, bool lifetime, int days)
    {
        if (u == null) return;
        var r = await Call("/api/admin/grant", new { userId = u.Id, lifetime, days, devices = Math.Max(1, MaxDevices), note = Note });
        if (r.Ok) Toast.Show(Loc.F("adm.granted", u.Email), ToastKind.Success);
        await LoadAsync();
    }
}
