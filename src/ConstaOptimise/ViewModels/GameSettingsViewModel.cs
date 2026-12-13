using System.IO;
using System.Collections.ObjectModel;
using ConstaOptimise.Core;
using ConstaOptimise.Services;

namespace ConstaOptimise.ViewModels;

/// <summary>Un rând din lista de setări: valoarea din joc și ce a ales utilizatorul.</summary>
public sealed class GsRow : ObservableObject
{
    private readonly Action _changed;
    public GsDef Def { get; }
    public string FileValue { get; }
    public List<GsOpt> Options { get; }

    public GsRow(GsDef def, string fileValue, Action changed)
    {
        Def = def; FileValue = fileValue; _changed = changed;
        Options = def.Options.ToList();
        if (Find(fileValue) == null) Options.Add(new GsOpt { Value = fileValue, Custom = true });
        _selected = Find(fileValue);
    }

    public GsOpt Find(string v) => Options.FirstOrDefault(o => GameSettingsService.Same(o.Value, v));

    private GsOpt _selected;
    public GsOpt Selected
    {
        get => _selected;
        set { if (value == null || value == _selected) return; Set(ref _selected, value); OnPropertyChanged(nameof(IsChanged)); OnPropertyChanged(nameof(InGameText)); _changed?.Invoke(); }
    }
    /// <summary>Alege valoarea fără să anunțe pagina (folosit când se aplică un profil întreg).</summary>
    public void SetQuiet(string v)
    {
        var o = Find(v) ?? (v == null ? null : new GsOpt { Value = v, Custom = true });
        if (o == null) return;
        if (!Options.Contains(o)) Options.Add(o);
        _selected = o; OnPropertyChanged(nameof(Selected)); OnPropertyChanged(nameof(IsChanged)); OnPropertyChanged(nameof(InGameText));
    }

    public bool IsChanged => !GameSettingsService.Same(Selected?.Value, FileValue);
    public string InGameText => IsChanged ? Loc.F("gs.ingame", Find(FileValue)?.Label ?? FileValue) : "";
    public string Label => Def.Label;
    public string Desc => Def.Desc;
    /// <summary>"bad" / "warn" / "ok" / "same" pentru culoarea etichetei de cost.</summary>
    public string CostLevel => Def.Cost switch { 3 => "bad", 2 => "warn", 1 => "info", _ => "same" };
    public string CostText => Loc.T("gs.cost." + Def.Cost);
}

public sealed class GsProfile : ObservableObject
{
    public string Id { get; init; }
    public string Name => Loc.T("gp.p." + Id);
    public string Req { get; init; }
    public bool Recommended { get; init; }
    public string Badge { get; init; }
    private bool _active; public bool Active { get => _active; set => Set(ref _active, value); }
}

public sealed class GsGameItem
{
    public GameTarget Target { get; init; }
    public string Title => Target.Name + (Target.HasVariant ? " " + Target.Variant : "");
}

/// <summary>
/// „Setări în joc”: pentru fiecare joc găsit, toate setările grafice reale, cu profiluri potrivite plăcii video
/// și posibilitatea de a le schimba una câte una. Nimic nu se scrie până la „Aplică”.
/// </summary>
public sealed class GameSettingsViewModel : ObservableObject, IPageActivated
{
    private readonly Action<string> _navigate;
    public ObservableCollection<GsGameItem> GamesList { get; } = new();
    public ObservableCollection<GsProfile> Profiles { get; } = new();
    public ObservableCollection<GsRow> Rows { get; } = new();
    public ObservableCollection<GsRow> TabRows { get; } = new();

    private GsGame _game;
    private GsCtx _ctx;

    public GameSettingsViewModel(Action<string> navigate)
    {
        _navigate = navigate;
        ProfileCommand = new RelayCommand(p => { if (p is GsProfile pr) ApplyProfile(pr.Id); });
        ResetCommand = new RelayCommand(() => { foreach (var r in Rows) r.SetQuiet(r.FileValue); Changed(); }, () => ChangedCount > 0);
        ApplyCommand = new AsyncRelayCommand(ApplyAsync, () => ChangedCount > 0 && !Busy);
        RestoreCommand = new AsyncRelayCommand(RestoreAsync);
        ReloadCommand = new AsyncRelayCommand(LoadAsync);
        GameCheckCommand = new RelayCommand(() => _navigate?.Invoke("gamecheck"));
        Loc.Changed += () => System.Windows.Application.Current?.Dispatcher.InvokeAsync(() => { if (Selected != null) Open(Selected, keepSelection: true); });
        _ = LoadAsync();
    }

    public RelayCommand ProfileCommand { get; }
    public RelayCommand ResetCommand { get; }
    public AsyncRelayCommand ApplyCommand { get; }
    public AsyncRelayCommand RestoreCommand { get; }
    public AsyncRelayCommand ReloadCommand { get; }
    public RelayCommand GameCheckCommand { get; }

    private bool _loading = true; public bool Loading { get => _loading; set { Set(ref _loading, value); OnPropertyChanged(nameof(Empty)); } }
    private bool _busy; public bool Busy { get => _busy; set => Set(ref _busy, value); }
    public bool Empty => !Loading && GamesList.Count == 0;
    public bool HasGame => Selected != null && _game != null;

    private GsGameItem _selected;
    public GsGameItem Selected
    {
        get => _selected;
        set { if (value == _selected) return; Set(ref _selected, value); if (value != null) Open(value); OnPropertyChanged(nameof(HasGame)); }
    }

    private string _tab = "graphics";
    public bool TabDisplay { get => _tab == "display"; set { if (value) SetTab("display"); } }
    public bool TabGraphics { get => _tab == "graphics"; set { if (value) SetTab("graphics"); } }
    public bool TabAdvanced { get => _tab == "advanced"; set { if (value) SetTab("advanced"); } }
    public bool HasDisplay => Rows.Any(r => r.Def.Tab == "display");
    public bool HasAdvanced => Rows.Any(r => r.Def.Tab == "advanced");

    private void SetTab(string t)
    {
        _tab = t;
        TabRows.Clear();
        foreach (var r in Rows.Where(r => r.Def.Tab == t)) TabRows.Add(r);
        OnPropertyChanged(nameof(TabDisplay)); OnPropertyChanged(nameof(TabGraphics)); OnPropertyChanged(nameof(TabAdvanced));
    }

    // ---------------- textele din cardul din stânga ----------------
    private string _profileName; public string ProfileName { get => _profileName; set => Set(ref _profileName, value); }
    private string _hardware; public string Hardware { get => _hardware; set => Set(ref _hardware, value); }
    private string _fileText; public string FileText { get => _fileText; set => Set(ref _fileText, value); }
    private string _error; public string Error { get => _error; set { Set(ref _error, value); OnPropertyChanged(nameof(HasError)); } }
    public bool HasError => !string.IsNullOrEmpty(Error);
    public int ChangedCount => Rows.Count(r => r.IsChanged);
    public string ChangedText => ChangedCount == 0 ? Loc.T("gs.changed.none") : Loc.F(ChangedCount == 1 ? "gs.changed.one" : "gs.changed.n", ChangedCount);
    public bool HasBackup => Selected != null && GamePresetService.HasBackup(Selected.Target);
    private bool _running; public bool Running { get => _running; set => Set(ref _running, value); }
    public string FooterText => Running ? Loc.F("gs.footer.running", Selected?.Title) : Loc.F("gs.footer", Selected?.Title);

    public void OnActivated()
    {
        if (Selected != null) { Running = GameConfigService.IsRunning(Selected.Target); OnPropertyChanged(nameof(FooterText)); }
    }

    private async Task LoadAsync()
    {
        Loading = true;
        string keep = Selected?.Target.Id;
        var found = await Task.Run(() =>
        {
            var l = new List<GameTarget>();
            foreach (var id in GameConfigService.Ids)
            {
                if (!GameSettingsService.Supports(id)) continue;
                try { var t = GameConfigService.Get(id, false); if (t.HasConfig && File.Exists(t.ConfigPath)) l.Add(t); } catch { }
            }
            _ = GpuTier.Mine; _ = GpuTier.VramMb; _ = GameConfigService.Gpu();
            return l;
        });
        GamesList.Clear();
        foreach (var t in found) GamesList.Add(new GsGameItem { Target = t });
        Loading = false;
        _selected = null;
        Selected = GamesList.FirstOrDefault(g => g.Target.Id == keep) ?? GamesList.FirstOrDefault();
        OnPropertyChanged(nameof(Empty));
    }

    private void Open(GsGameItem item, bool keepSelection = false)
    {
        var pending = keepSelection ? Rows.ToDictionary(r => r.Def.Key, r => r.Selected?.Value) : null;
        Error = null;
        _game = GameSettingsService.For(item.Target.Id);
        Rows.Clear(); Profiles.Clear();
        if (_game == null) return;
        Dictionary<string, string> file;
        try { file = GameSettingsService.Read(_game, item.Target.ConfigPath); }
        catch (Exception ex) { Error = Loc.T("gs.err.read") + " " + ex.Message; OnPropertyChanged(nameof(HasGame)); return; }

        _ctx = GameSettingsService.Context(_game, file);
        foreach (var d in _game.Defs)
        {
            if (d.OnlyNvidia && !_ctx.Nvidia) continue;
            if (!file.TryGetValue(d.Key, out var v)) continue; // arătăm doar ce are jocul tău în fișier
            var row = new GsRow(d, v, Changed);
            if (pending != null && pending.TryGetValue(d.Key, out var pv)) row.SetQuiet(pv);
            Rows.Add(row);
        }

        string res = GameSettingsService.ResLabel(_game, file);
        string rec = GameSettingsService.Recommended(_game, _ctx);
        foreach (var p in _game.Profiles)
        {
            int need = GameSettingsService.Need(_game, _ctx, p);
            string refGpu = need <= 40 ? null : GpuTier.ReferenceFor(need);
            string req = p == "competitive" ? Loc.T("gs.req.any")
                : refGpu == null ? Loc.F("gs.req.top", res) : Loc.F("gs.req", refGpu, res);
            Profiles.Add(new GsProfile { Id = p, Req = req, Recommended = p == rec, Badge = p == rec ? Loc.T("gs.rec") : p == "competitive" ? "FPS" : null });
        }
        Hardware = Loc.F("gs.hw", SystemProfile.MainGpu?.Name ?? "?", _ctx.VramMb > 0 ? $"{_ctx.VramMb / 1024.0:0} GB" : "?", res);
        FileText = item.Target.ConfigPath;
        Running = GameConfigService.IsRunning(item.Target);
        SetTab(Rows.Any(r => r.Def.Tab == _tab) ? _tab : "graphics");
        Changed();
        OnPropertyChanged(nameof(HasDisplay)); OnPropertyChanged(nameof(HasAdvanced)); OnPropertyChanged(nameof(HasGame)); OnPropertyChanged(nameof(HasBackup));
    }

    private void ApplyProfile(string id)
    {
        if (_game == null) return;
        foreach (var r in Rows)
        {
            var v = r.Def.Profile?.Invoke(_ctx, id);
            if (v != null) r.SetQuiet(v);
        }
        Changed();
    }

    /// <summary>Ce profil corespunde exact valorilor alese (altfel „Personalizat”).</summary>
    private string MatchProfile()
    {
        foreach (var p in _game?.Profiles ?? Array.Empty<string>())
            if (Rows.All(r => r.Def.Profile?.Invoke(_ctx, p) is not { } v || GameSettingsService.Same(r.Selected?.Value, v))) return p;
        return null;
    }

    private void Changed()
    {
        string m = MatchProfile();
        foreach (var p in Profiles) p.Active = p.Id == m;
        ProfileName = m == null ? Loc.T("gs.custom") : Loc.T("gp.p." + m);
        OnPropertyChanged(nameof(ChangedCount)); OnPropertyChanged(nameof(ChangedText)); OnPropertyChanged(nameof(FooterText));
        System.Windows.Input.CommandManager.InvalidateRequerySuggested();
    }

    private async Task ApplyAsync()
    {
        var t = Selected?.Target;
        if (t == null || _game == null) return;
        if (t.Id == "valorant" && !Views.ConfirmDialog.Show(Loc.T("gp.val.title"), Loc.T("gp.val.msg"), Loc.T("gp.val.go"))) return;
        var values = Rows.Where(r => r.IsChanged).ToDictionary(r => r.Def.Key, r => r.Selected.Value);
        Busy = true;
        try
        {
            int n = await Task.Run(() => GameSettingsService.Apply(t, values));
            Toast.Show(Loc.F("gs.done", n, Selected.Title), ToastKind.Success);
            if (t.Id is "gta-enhanced" or "fivem-enhanced")
            {
                var gpu = GameConfigService.Gpu();
                Toast.Show(Loc.T(gpu?.DlssFrameGen == true ? "gp.tip.fg" : gpu?.Dlss == true ? "gp.tip.dlss" : "gp.tip.fsr"), ToastKind.Info);
            }
            Open(Selected);
        }
        catch (InvalidOperationException ex) { Toast.Show(ex.Message, ToastKind.Warning); Running = GameConfigService.IsRunning(t); OnPropertyChanged(nameof(FooterText)); }
        catch (Exception ex) { Toast.Show(Loc.T("err.generic") + ex.Message, ToastKind.Error); }
        finally { Busy = false; }
    }

    private async Task RestoreAsync()
    {
        var t = Selected?.Target;
        if (t == null || !GamePresetService.HasBackup(t)) return;
        if (!Views.ConfirmDialog.Show(Loc.T("gs.restore.title"), Loc.T("gs.restore.msg"), Loc.T("gs.restore.go"))) return;
        try { if (await Task.Run(() => GamePresetService.Restore(t))) Toast.Show(Loc.T("gp.restored"), ToastKind.Success); }
        catch (InvalidOperationException ex) { Toast.Show(ex.Message, ToastKind.Warning); }
        catch (Exception ex) { Toast.Show(Loc.T("err.generic") + ex.Message, ToastKind.Error); }
        Open(Selected);
    }
}
