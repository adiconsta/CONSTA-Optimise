using System.Collections.ObjectModel;
using ConstaOptimise.Core;
using ConstaOptimise.Services;
using ConstaOptimise.Views;
using Microsoft.Win32;

namespace ConstaOptimise.ViewModels;

public sealed class ProfileVM : ObservableObject
{
    public TweakProfile P { get; init; }
    public string Name => P.Name;
    public string Summary => P.Summary;
    public bool IsAuto { get => Settings.Current.AutoProfile == P.Name; set { Settings.Current.AutoProfile = value ? P.Name : null; Settings.Save(); OnPropertyChanged(); AutoChanged?.Invoke(); } }
    public Action AutoChanged { get; init; }
    public void Notify() => OnPropertyChanged(nameof(IsAuto));
}

public sealed class ProfilesViewModel : ObservableObject, IPageActivated
{
    public ObservableCollection<ProfileVM> Profiles { get; } = new();

    public ProfilesViewModel()
    {
        SaveCommand = new RelayCommand(Save, () => !string.IsNullOrWhiteSpace(NewName));
        ApplyCommand = new AsyncRelayCommand(async p =>
        {
            if (p is not ProfileVM v) return;
            if (!ConfirmDialog.Show(Loc.T("prof.apply.title"), Loc.F("prof.apply.msg", v.Name), Loc.T("prof.apply"))) return;
            await SafetyService.EnsureRestorePointAsync();
            int n = await Task.Run(() => { using (HistoryService.Source("profile")) return ProfileService.Apply(v.P); });
            Toast.Show(Loc.F("prof.applied", n), ToastKind.Success);
        });
        DeleteCommand = new RelayCommand(p =>
        {
            if (p is not ProfileVM v || !ConfirmDialog.Show(Loc.T("prof.delete"), Loc.F("prof.delete.msg", v.Name), Loc.T("prof.delete"))) return;
            ProfileService.Delete(v.Name); if (Settings.Current.AutoProfile == v.Name) { Settings.Current.AutoProfile = null; Settings.Save(); }
            Load();
        });
        ExportCommand = new RelayCommand(p =>
        {
            if (p is not ProfileVM v) return;
            var d = new SaveFileDialog { FileName = v.Name + ".consta.json", Filter = "CONSTA profile|*.json" };
            if (d.ShowDialog() == true) { ProfileService.Export(v.P, d.FileName); Toast.Show(Loc.T("prof.exported"), ToastKind.Success); }
        });
        CloudSaveCommand = new AsyncRelayCommand(async () =>
        {
            var (ok, msg) = await CloudBackupService.SaveAsync();
            Toast.Show(msg, ok ? ToastKind.Success : ToastKind.Error);
        });
        CloudRestoreCommand = new AsyncRelayCommand(async () =>
        {
            if (!ConfirmDialog.Show(Loc.T("cloud.restore.title"), Loc.T("cloud.restore.msg"), Loc.T("cloud.restore"))) return;
            var (ok, msg) = await CloudBackupService.RestoreAsync();
            Toast.Show(msg, ok ? ToastKind.Success : ToastKind.Error);
            Load();
        });
        ImportCommand = new RelayCommand(() =>
        {
            var d = new OpenFileDialog { Filter = "CONSTA profile|*.json" };
            if (d.ShowDialog() != true) return;
            try { ProfileService.Import(d.FileName); Load(); Toast.Show(Loc.T("prof.imported"), ToastKind.Success); }
            catch { Toast.Show(Loc.T("prof.badfile"), ToastKind.Error); }
        });
    }

    public RelayCommand SaveCommand { get; }
    public AsyncRelayCommand ApplyCommand { get; }
    public RelayCommand DeleteCommand { get; }
    public RelayCommand ExportCommand { get; }
    public RelayCommand ImportCommand { get; }
    public AsyncRelayCommand CloudSaveCommand { get; }
    public AsyncRelayCommand CloudRestoreCommand { get; }

    private string _newName = ""; public string NewName { get => _newName; set => Set(ref _newName, value); }
    public bool WindowsUpdated => ProfileService.WindowsUpdated;
    public string Build => ProfileService.WindowsBuild;

    public void OnActivated() { Load(); OnPropertyChanged(nameof(WindowsUpdated)); }

    private void Load()
    {
        Profiles.Clear();
        foreach (var p in ProfileService.List()) Profiles.Add(new ProfileVM { P = p, AutoChanged = () => { foreach (var x in Profiles) x.Notify(); } });
    }

    private void Save()
    {
        TweakCatalog.RefreshAll();
        var p = ProfileService.Capture(NewName.Trim());
        ProfileService.Save(p);
        NewName = "";
        Load();
        Toast.Show(Loc.F("prof.saved", p.Name), ToastKind.Success);
    }
}
