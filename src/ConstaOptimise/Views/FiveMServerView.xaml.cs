using System.Collections.Specialized;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using ConstaOptimise.ViewModels;

namespace ConstaOptimise.Views;

public partial class FiveMServerView : UserControl
{
    public FiveMServerView()
    {
        InitializeComponent();
        // consola derulează singură la ultimul rând
        ((INotifyCollectionChanged)ConsoleList.Items).CollectionChanged += (_, e) =>
        {
            if (e.Action == NotifyCollectionChangedAction.Add && ConsoleList.Items.Count > 0)
                ConsoleList.ScrollIntoView(ConsoleList.Items[ConsoleList.Items.Count - 1]);
        };
    }

    // mod-uri trase din Explorer în pagină
    private void ModDrop_DragEnter(object sender, DragEventArgs e)
    {
        e.Effects = e.Data.GetDataPresent(DataFormats.FileDrop) ? DragDropEffects.Copy : DragDropEffects.None;
        ModDrop.BorderBrush = new SolidColorBrush(Color.FromRgb(0x3D, 0xD6, 0xF5));
        e.Handled = true;
    }

    private void ModDrop_DragLeave(object sender, DragEventArgs e) => ModDrop.BorderBrush = new SolidColorBrush(Color.FromArgb(0x40, 0x3D, 0xD6, 0xF5));

    // haine trase din Explorer
    private void ClothDrop_DragEnter(object sender, DragEventArgs e)
    {
        e.Effects = e.Data.GetDataPresent(DataFormats.FileDrop) ? DragDropEffects.Copy : DragDropEffects.None;
        ClothDrop.BorderBrush = new SolidColorBrush(Color.FromRgb(0xB4, 0x7C, 0xFF));
        e.Handled = true;
    }

    private void ClothDrop_DragLeave(object sender, DragEventArgs e) => ClothDrop.BorderBrush = new SolidColorBrush(Color.FromArgb(0x40, 0xB4, 0x7C, 0xFF));

    private async void ClothDrop_Drop(object sender, DragEventArgs e)
    {
        ClothDrop_DragLeave(sender, e);
        if (e.Data.GetData(DataFormats.FileDrop) is string[] files && DataContext is FiveMServerViewModel vm)
            await vm.InstallClothesAsync(files);
    }

    private async void ModDrop_Drop(object sender, DragEventArgs e)
    {
        ModDrop_DragLeave(sender, e);
        if (e.Data.GetData(DataFormats.FileDrop) is string[] files && DataContext is FiveMServerViewModel vm)
            await vm.InstallModsAsync(files);
    }
}
