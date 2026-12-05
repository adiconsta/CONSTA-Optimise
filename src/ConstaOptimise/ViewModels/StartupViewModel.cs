using System.Collections.ObjectModel;
using System.Windows;
using ConstaOptimise.Core;
using ConstaOptimise.Services;

namespace ConstaOptimise.ViewModels;

public sealed class StartupViewModel : ObservableObject
{
    public ObservableCollection<StartupItem> Items { get; } = new();
    public AsyncRelayCommand RefreshCommand { get; }
    private string _summary = ""; public string Summary { get => _summary; set => Set(ref _summary, value); }

    public StartupViewModel()
    {
        RefreshCommand = new AsyncRelayCommand(LoadAsync);
        StartupService.Changed += () => Application.Current?.Dispatcher.InvokeAsync(UpdateSummary);
        Loc.Changed += UpdateSummary;
        _ = LoadAsync();
    }

    private async Task LoadAsync()
    {
        var list = await Task.Run(StartupService.Load);
        Items.Clear(); foreach (var i in list) Items.Add(i);
        UpdateSummary();
    }

    private void UpdateSummary() => Summary = Loc.F("st.summary", Items.Count(i => i.IsEnabled), Items.Count);
}
