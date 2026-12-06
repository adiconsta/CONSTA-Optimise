using System.Collections.ObjectModel;
using ConstaOptimise.Core;
using ConstaOptimise.Services;
using ConstaOptimise.Views;

namespace ConstaOptimise.ViewModels;

/// <summary>Debloat, confidențialitate, interfață și aplicații preinstalate.</summary>
public sealed class OptimizeViewModel : ObservableObject, IPageActivated
{
    public ObservableCollection<TweakItem> Items { get; } = new();
    public ObservableCollection<BloatApp> Apps { get; } = new(AppxService.Create());

    public OptimizeViewModel()
    {
        RecommendedCommand = new AsyncRelayCommand(async () =>
        {
            var todo = TweakCatalog.In(CurrentCategory).Where(t => t.Recommended && !t.IsOn).Select(t => "•  " + t.Name).ToList();
            if (todo.Count == 0) { Toast.Show(Loc.T("boost.confirm.none"), ToastKind.Info); return; }
            if (!ConfirmDialog.Show(Loc.T("opt.confirm.title"), Loc.F("opt.confirm.msg", string.Join("\n", todo)), Loc.T("opt.confirm.ok"))) return;
            await SafetyService.EnsureRestorePointAsync();
            var cat = CurrentCategory;
            int n = await Task.Run(() => { using (HistoryService.Source("recommended")) return TweakCatalog.ApplyRecommended(cat); });
            Toast.Show(Loc.F("opt.applied", n), ToastKind.Success);
        }, () => !IsApps);
        RemoveAppsCommand = new AsyncRelayCommand(RemoveAppsAsync, () => Apps.Any(a => a.IsChecked && a.Installed));
        ExplorerCommand = new AsyncRelayCommand(() => Task.Run(TweakCatalog.RestartExplorer));
        SelectCommand = new RelayCommand(p => Tab = p as string ?? "debloat");
        Show();
    }

    public AsyncRelayCommand RecommendedCommand { get; }
    public AsyncRelayCommand RemoveAppsCommand { get; }
    public AsyncRelayCommand ExplorerCommand { get; }
    public RelayCommand SelectCommand { get; }

    private string _tab = "debloat";
    public string Tab
    {
        get => _tab;
        set
        {
            if (!Set(ref _tab, value)) return;
            OnPropertyChanged(nameof(IsApps)); OnPropertyChanged(nameof(IsDebloat)); OnPropertyChanged(nameof(IsPrivacy)); OnPropertyChanged(nameof(IsInterface));
            Show();
        }
    }
    public bool IsDebloat { get => Tab == "debloat"; set { if (value) Tab = "debloat"; } }
    public bool IsPrivacy { get => Tab == "privacy"; set { if (value) Tab = "privacy"; } }
    public bool IsInterface { get => Tab == "interface"; set { if (value) Tab = "interface"; } }
    public bool IsApps { get => Tab == "apps"; set { if (value) Tab = "apps"; } }

    private TweakCategory CurrentCategory => Tab == "privacy" ? TweakCategory.Privacy : Tab == "interface" ? TweakCategory.Interface : TweakCategory.Debloat;

    private bool _appsLoading; public bool AppsLoading { get => _appsLoading; set => Set(ref _appsLoading, value); }
    private bool _appsLoaded;

    private void Show()
    {
        Items.Clear();
        if (IsApps) { if (!_appsLoaded) _ = DetectAppsAsync(); return; }
        bool win11 = Environment.OSVersion.Version.Build >= 22000;
        foreach (var t in TweakCatalog.In(CurrentCategory).Where(t => win11 || !t.Win11Only)) Items.Add(t);
    }

    public void OnActivated()
    {
        _ = SafetyService.EnsureRestorePointAsync();
        _ = Task.Run(TweakCatalog.RefreshAll);
    }

    private async Task DetectAppsAsync()
    {
        AppsLoading = true;
        await Task.Run(() => AppxService.Detect(Apps));
        // aplicațiile care chiar există pe PC apar primele; cele deja lipsă coboară la final, estompate
        var order = Apps.OrderByDescending(a => a.Installed).ToList();
        for (int i = 0; i < order.Count; i++) { int from = Apps.IndexOf(order[i]); if (from != i) Apps.Move(from, i); }
        _appsLoaded = true;
        AppsLoading = false;
        System.Windows.Input.CommandManager.InvalidateRequerySuggested();
    }

    private async Task RemoveAppsAsync()
    {
        var sel = Apps.Where(a => a.IsChecked && a.Installed).ToList();
        if (!ConfirmDialog.Show(Loc.T("apps.confirm.title"), Loc.F("apps.confirm.msg", string.Join(", ", sel.Select(a => a.Name))), Loc.T("apps.remove"))) return;
        await SafetyService.EnsureRestorePointAsync();
        foreach (var a in sel)
        {
            Toast.Show(Loc.F("apps.removing", a.Name), ToastKind.Info);
            await Task.Run(() => AppxService.Remove(a));
            HistoryService.RecordOther("app", a.Name);
        }
        await DetectAppsAsync();
        Toast.Show(Loc.T("apps.done"), ToastKind.Success);
    }
}
