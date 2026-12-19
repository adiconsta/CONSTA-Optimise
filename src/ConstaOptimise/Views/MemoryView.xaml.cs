using System.Windows;
using System.Windows.Controls;
using ConstaOptimise.ViewModels;

namespace ConstaOptimise.Views;

public partial class MemoryView : UserControl
{
    public MemoryView() => InitializeComponent();
    // actualizăm doar cât timp pagina e pe ecran
    private void OnLoaded(object s, RoutedEventArgs e) => (DataContext as MemoryViewModel)?.Start();
    private void OnUnloaded(object s, RoutedEventArgs e) => (DataContext as MemoryViewModel)?.Stop();
}
