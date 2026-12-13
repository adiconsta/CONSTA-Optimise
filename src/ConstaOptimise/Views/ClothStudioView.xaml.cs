using System.IO;
using System.Windows;
using System.Windows.Controls;
using ConstaOptimise.ClothStudio;
using ConstaOptimise.ViewModels;
using Microsoft.Web.WebView2.Wpf;

namespace ConstaOptimise.Views;

public partial class ClothStudioView : UserControl
{
    public ClothStudioView()
    {
        InitializeComponent();
        Loaded += OnLoaded;
        Unloaded += async (_, _) =>
        {
            Host.Content = null; // îl eliberăm ca să-l putem pune la loc data viitoare
            // cât ești pe altă pagină, editorul doarme: fără procesor și placă video, cu memorie redusă
            if (DataContext is ClothStudioViewModel vm && vm.Web?.CoreWebView2 is { } core)
            {
                try { core.MemoryUsageTargetLevel = Microsoft.Web.WebView2.Core.CoreWebView2MemoryUsageTargetLevel.Low; } catch { }
                try { await core.TrySuspendAsync(); } catch { }
            }
        };
    }

    private async void OnLoaded(object sender, RoutedEventArgs e)
    {
        if (DataContext is not ClothStudioViewModel vm) return;
        if (!File.Exists(Path.Combine(ClothStudioHost.WebRoot, "index.html")))
        {
            Msg.Text = "Editorul nu e inclus în această versiune (lipsește folderul ClothStudio).";
            Msg.Visibility = Visibility.Visible;
            return;
        }
        vm.Web ??= new WebView2 { DefaultBackgroundColor = System.Drawing.Color.FromArgb(255, 3, 20, 26) };
        Host.Content = vm.Web;
        if (vm.Web.CoreWebView2 is { } core)
        {
            try { core.Resume(); core.MemoryUsageTargetLevel = Microsoft.Web.WebView2.Core.CoreWebView2MemoryUsageTargetLevel.Normal; } catch { }
        }
        if (vm.Started) return;
        vm.Started = true;
        Msg.Text = "Pornesc editorul…";
        Msg.Visibility = Visibility.Visible;
        try
        {
            await ClothStudioHost.InitAsync(vm.Web);
            Msg.Visibility = Visibility.Collapsed;
        }
        catch (Exception ex)
        {
            vm.Started = false;
            Msg.Text = "Nu am putut porni editorul (WebView2): " + ex.Message;
            Msg.Visibility = Visibility.Visible;
        }
    }
}
