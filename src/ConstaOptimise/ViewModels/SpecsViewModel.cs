using System.Collections.ObjectModel;
using System.Text;
using System.Windows;
using ConstaOptimise.Core;
using ConstaOptimise.Services;

namespace ConstaOptimise.ViewModels;

public sealed class SpecsViewModel : ObservableObject
{
    public SpecsViewModel()
    {
        CopyCommand = new RelayCommand(Copy, () => !IsLoading);
        CardCommand = new RelayCommand(MakeCard, () => !IsLoading);
        _ = LoadAsync();
    }

    public ObservableCollection<InfoSection> Sections { get; } = new();
    public ObservableCollection<DiskHealth> Disks { get; } = new();
    public RelayCommand CopyCommand { get; }
    public RelayCommand CardCommand { get; }

    private bool _isLoading = true; public bool IsLoading { get => _isLoading; set => Set(ref _isLoading, value); }
    private string _cpu; public string Cpu { get => _cpu; set => Set(ref _cpu, value); }
    private string _gpu; public string Gpu { get => _gpu; set => Set(ref _gpu, value); }
    private string _ram; public string Ram { get => _ram; set => Set(ref _ram, value); }
    private string _os; public string Os { get => _os; set => Set(ref _os, value); }
    private string _board; public string Board { get => _board; set => Set(ref _board, value); }

    private SystemSummary _summary;

    private async Task LoadAsync()
    {
        _summary = await SystemInfoService.GetAsync();
        Cpu = _summary.CpuName; Gpu = _summary.GpuName; Ram = _summary.RamText; Os = _summary.OsName; Board = _summary.BoardName;
        foreach (var s in _summary.Sections.Where(x => x.Items.Count > 0)) Sections.Add(s);
        foreach (var d in _summary.Disks) Disks.Add(d);
        IsLoading = false;
    }

    /// <summary>Card PNG cu specificațiile: copiat în clipboard (Ctrl+V în Discord) și salvat în Imagini.</summary>
    private void MakeCard()
    {
        if (_summary == null) return;
        try
        {
            string storage = string.Join(" + ", _summary.Disks.Take(2).Select(d => d.Name));
            var bmp = SpecsCard.Render(Cpu, Gpu, Ram, Board, storage, Os, AccountService.Current?.DisplayName);
            string path = SpecsCard.SavePng(bmp);
            try { Clipboard.SetImage(bmp); } catch { }
            Toast.Show(Loc.T("card.done"), ToastKind.Success);
            System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo("explorer.exe", $"/select,\"{path}\"") { UseShellExecute = true });
        }
        catch (Exception ex) { Toast.Show(ex.Message, ToastKind.Error); }
    }

    private void Copy()
    {
        if (_summary == null) return;
        var sb = new StringBuilder("=== " + Loc.T("specs.title") + " · CONSTA Optimise ===\n");
        foreach (var s in _summary.Sections)
        {
            sb.Append('\n').Append("[").Append(s.Title).Append("]\n");
            foreach (var i in s.Items) sb.Append(i.Key).Append(": ").Append(i.Value).Append('\n');
        }
        try { Clipboard.SetText(sb.ToString()); Toast.Show(Loc.T("specs.copied"), ToastKind.Success); }
        catch { Toast.Show(Loc.T("err.clipboard"), ToastKind.Error); }
    }
}
