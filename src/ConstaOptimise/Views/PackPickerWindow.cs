using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using ConstaOptimise.FiveMServer;

namespace ConstaOptimise.Views;

/// <summary>Fereastra în care alegi ce mașini instalezi dintr-un pachet mare.</summary>
public sealed class PackPickerWindow : Window
{
    private readonly List<(PackCar car, CheckBox box)> _rows = new();
    public List<PackCar> Result { get; private set; }

    public PackPickerWindow(List<PackCar> cars)
    {
        Title = "Alege mașinile din pachet";
        Width = 900; Height = 720;
        WindowStartupLocation = WindowStartupLocation.CenterOwner;
        Background = new SolidColorBrush(Color.FromRgb(0x10, 0x14, 0x1C));
        Foreground = Brushes.White;
        var root = new DockPanel { Margin = new Thickness(20) };

        var head = new StackPanel { Margin = new Thickness(0, 0, 0, 12) };
        head.Children.Add(new TextBlock { Text = $"{cars.Count} mașini în pachet", FontSize = 22, FontWeight = FontWeights.Bold });
        head.Children.Add(new TextBlock
        {
            Text = "Cele bifate se instalează. Cele cu fișiere lipsă sau prea mari (peste 16 MB, dau texturi care clipesc) sunt debifate. Piesele mari care nu sunt mașina în sine (o livrea, o variantă) se scot, iar mașina rămâne.",
            TextWrapping = TextWrapping.Wrap, Opacity = 0.75, Margin = new Thickness(0, 6, 0, 0),
        });
        DockPanel.SetDock(head, Dock.Top);
        root.Children.Add(head);

        var bar = new StackPanel { Orientation = Orientation.Horizontal, HorizontalAlignment = HorizontalAlignment.Right, Margin = new Thickness(0, 12, 0, 0) };
        Button Btn(string t, RoutedEventHandler h) { var b = new Button { Content = t, Padding = new Thickness(14, 7, 14, 7), Margin = new Thickness(8, 0, 0, 0) }; b.Click += h; return b; }
        var count = new TextBlock { VerticalAlignment = VerticalAlignment.Center, Opacity = 0.8, Margin = new Thickness(0, 0, 12, 0) };
        void Recount() => count.Text = $"{_rows.Count(r => r.box.IsChecked == true)} alese · {_rows.Where(r => r.box.IsChecked == true).Sum(r => r.car.Bytes) / 1048576.0 / 1024:0.0} GB";
        bar.Children.Add(count);
        bar.Children.Add(Btn("Toate", (_, _) => { foreach (var r in _rows) r.box.IsChecked = true; Recount(); }));
        bar.Children.Add(Btn("Doar cele bune", (_, _) => { foreach (var r in _rows) r.box.IsChecked = r.car.Selected; Recount(); }));
        bar.Children.Add(Btn("Niciuna", (_, _) => { foreach (var r in _rows) r.box.IsChecked = false; Recount(); }));
        bar.Children.Add(Btn("Anulează", (_, _) => { Result = null; DialogResult = false; }));
        bar.Children.Add(Btn("Instalează", (_, _) => { Result = _rows.Where(r => r.box.IsChecked == true).Select(r => r.car).ToList(); DialogResult = true; }));
        DockPanel.SetDock(bar, Dock.Bottom);
        root.Children.Add(bar);

        var list = new StackPanel();
        foreach (var c in cars)
        {
            var box = new CheckBox
            {
                IsChecked = c.Selected, Margin = new Thickness(0, 3, 0, 3), Foreground = c.Problems.Count > 0 ? new SolidColorBrush(Color.FromRgb(0xFF, 0xC2, 0x4B)) : Brushes.White,
                Content = new TextBlock { Text = c.Label, TextWrapping = TextWrapping.Wrap },
            };
            box.Checked += (_, _) => Recount();
            box.Unchecked += (_, _) => Recount();
            _rows.Add((c, box));
            list.Children.Add(box);
        }
        root.Children.Add(new ScrollViewer { Content = list, VerticalScrollBarVisibility = ScrollBarVisibility.Auto });
        Content = root;
        Recount();
    }
}
