using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using ConstaOptimise.Core;
using ConstaOptimise.Services;

namespace ConstaOptimise.Views;

public partial class LoginWindow : Window
{
    public LoginWindow(string message = null)
    {
        InitializeComponent();
        if (Loc.I.IsEnglish) LangEn.IsChecked = true; else LangRo.IsChecked = true;
        ShowError(message);
        SourceInitialized += (_, _) =>
        {
            if (GlassWindow.Apply(this))
            {
                Background = Brushes.Transparent;
                Chrome.GlassFrameThickness = new Thickness(-1);
                Tint.Background = new SolidColorBrush(Color.FromArgb(0xC4, 0x07, 0x08, 0x0D));
            }
        };
        Loaded += (_, _) => EmailBox.Focus();
    }

    private void ShowError(string msg)
    {
        ErrorText.Text = msg;
        ErrorBox.Visibility = string.IsNullOrEmpty(msg) ? Visibility.Collapsed : Visibility.Visible;
    }

    private void SetBusy(bool busy)
    {
        LoginButton.IsEnabled = !busy;
        LoginText.Visibility = busy ? Visibility.Collapsed : Visibility.Visible;
        LoadingText.Visibility = busy ? Visibility.Visible : Visibility.Collapsed;
    }

    private async void Login_Click(object sender, RoutedEventArgs e)
    {
        string email = EmailBox.Text.Trim(), pass = PassBox.Password;
        if (email.Length == 0 || pass.Length == 0) { ShowError(Loc.T("login.empty")); return; }
        ShowError(null); SetBusy(true);
        var (outcome, msg) = await AccountService.LoginAsync(email, pass);
        SetBusy(false);
        if (outcome == AuthOutcome.Ok) DialogResult = true;
        else ShowError(msg);
    }

    private void Lang_Checked(object sender, RoutedEventArgs e)
    {
        if (sender is RadioButton r && r.Tag is string l && IsLoaded) Loc.I.SetLanguage(l);
        else if (sender is RadioButton r2 && r2.Tag is string l2 && l2 != Loc.I.Lang) Loc.I.SetLanguage(l2);
    }

    private void Register_Click(object sender, RoutedEventArgs e) => AppConfig.OpenUrl(AppConfig.ApiBase + "/register");
    private void Forgot_Click(object sender, RoutedEventArgs e) => AppConfig.OpenUrl(AppConfig.ApiBase + "/login");
    private void Close_Click(object sender, RoutedEventArgs e) => DialogResult = false;
}
