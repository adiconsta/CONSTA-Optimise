using System.Windows;
using System.Windows.Media.Animation;

namespace ConstaOptimise.Views;

public partial class ConfirmDialog : Window
{
    public ConfirmDialog()
    {
        InitializeComponent();
        MouseLeftButtonDown += (_, e) => { if (e.ButtonState == System.Windows.Input.MouseButtonState.Pressed) DragMove(); };
        Loaded += (_, _) =>
        {
            var ease = new BackEase { EasingMode = EasingMode.EaseOut, Amplitude = 0.35 };
            Scale.BeginAnimation(System.Windows.Media.ScaleTransform.ScaleXProperty, new DoubleAnimation(1, TimeSpan.FromMilliseconds(260)) { EasingFunction = ease });
            Scale.BeginAnimation(System.Windows.Media.ScaleTransform.ScaleYProperty, new DoubleAnimation(1, TimeSpan.FromMilliseconds(260)) { EasingFunction = ease });
            BeginAnimation(OpacityProperty, new DoubleAnimation(0, 1, TimeSpan.FromMilliseconds(180)));
        };
    }

    /// <param name="timeoutSeconds">Dacă e peste 0: fără răspuns în atâtea secunde, fereastra se închide singură cu „Nu” (ex. confirmarea unei frecvențe noi a ecranului).</param>
    public static bool Show(string title, string message, string okText, bool showCancel = true, string cancelText = null, int timeoutSeconds = 0)
    {
        var d = new ConfirmDialog();
        d.TitleText.Text = title;
        d.MessageText.Text = message;
        // textele lungi (ex: noutățile unei versiuni) primesc o fereastră mai lată, cu scroll; butoanele rămân mereu pe ecran
        if ((message?.Length ?? 0) > 500) d.Width = 640;
        d.MessageScroll.MaxHeight = Math.Max(200, SystemParameters.WorkArea.Height * 0.62 - 160);
        d.OkButton.Content = okText;
        if (!showCancel) d.CancelButton.Visibility = Visibility.Collapsed;
        if (cancelText != null) d.CancelButton.Content = cancelText;
        var owner = Application.Current?.MainWindow;
        if (owner != null && owner.IsVisible && owner != d) d.Owner = owner; else d.WindowStartupLocation = WindowStartupLocation.CenterScreen;
        if (timeoutSeconds > 0)
        {
            string cancel = d.CancelButton.Content?.ToString();
            int left = timeoutSeconds;
            d.CancelButton.Content = $"{cancel} ({left})";
            var t = new System.Windows.Threading.DispatcherTimer { Interval = TimeSpan.FromSeconds(1) };
            t.Tick += (_, _) =>
            {
                left--;
                d.CancelButton.Content = $"{cancel} ({left})";
                if (left <= 0) { t.Stop(); if (d.IsVisible) d.DialogResult = false; }
            };
            d.Closed += (_, _) => t.Stop();
            t.Start();
        }
        return d.ShowDialog() == true;
    }

    private void Ok_Click(object sender, RoutedEventArgs e) => DialogResult = true;
    private void Cancel_Click(object sender, RoutedEventArgs e) => DialogResult = false;
}
