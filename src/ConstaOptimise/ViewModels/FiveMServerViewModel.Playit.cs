using ConstaOptimise.Core;
using ConstaOptimise.FiveMServer;

namespace ConstaOptimise.ViewModels;

/// <summary>Cardul „Joacă cu prietenii” (tunel playit.gg) din pagina Server FiveM.</summary>
public sealed partial class FiveMServerViewModel
{
    private RelayCommand _pStart, _pStop, _pCopy, _pClaim, _pSite;
    public RelayCommand PlayitStartCommand => _pStart ??= new RelayCommand(() => _ = PlayitTunnel.StartAsync(), () => !PlayitTunnel.Running);
    public RelayCommand PlayitStopCommand => _pStop ??= new RelayCommand(PlayitTunnel.Stop, () => PlayitTunnel.Running);
    public RelayCommand PlayitCopyCommand => _pCopy ??= new RelayCommand(() =>
    {
        try { System.Windows.Clipboard.SetText("connect " + PlayitTunnel.Address); Toast.Show(L("Copiat: connect ", "Copied: connect ") + PlayitTunnel.Address, ToastKind.Info); } catch { }
    }, () => PlayitHasAddress);
    public RelayCommand PlayitClaimCommand => _pClaim ??= new RelayCommand(() => ServerManager.OpenUrl(PlayitTunnel.ClaimUrl), () => PlayitHasClaim);
    public RelayCommand PlayitSiteCommand => _pSite ??= new RelayCommand(() => ServerManager.OpenUrl("https://playit.gg/account/tunnels"));

    public string PlayitStatus => string.IsNullOrEmpty(PlayitTunnel.Status)
        ? L("Prietenii intră pe server fără port forwarding și fără să le dai IP-ul tău. Gratis, prin playit.gg. Serverul trebuie să fie pornit.",
            "Friends join without port forwarding and without your IP. Free, through playit.gg. The server must be running.")
        : PlayitTunnel.Status;
    public string PlayitAddress => PlayitTunnel.Address;
    public bool PlayitHasAddress => !string.IsNullOrEmpty(PlayitTunnel.Address);
    public bool PlayitHasClaim => !string.IsNullOrEmpty(PlayitTunnel.ClaimUrl);
    public bool PlayitManual => PlayitTunnel.NeedsManualTunnel;
    public string TPlayTitle => L("Joacă cu prietenii", "Play with friends");
    public string TPlayStart => L("Pornește tunelul", "Start tunnel");
    public string TPlayStop => L("Oprește", "Stop");
    public string TPlayCopy => L("Copiază „connect …”", "Copy “connect …”");
    public string TPlayClaim => L("Deschide linkul de activare", "Open activation link");
    public string TPlaySite => L("Tunelurile mele pe playit.gg", "My tunnels on playit.gg");
    public string TPlayHow => L("Prietenul apasă F8 în FiveM și scrie: connect + adresa. Prima intrare descarcă mașinile și hărțile din mod-uri, durează puțin.",
                                "Your friend presses F8 in FiveM and types: connect + the address. The first join downloads the modded cars and maps.");

    private bool _playitHooked;
    private void HookPlayit()
    {
        if (_playitHooked) return;
        _playitHooked = true;
        PlayitTunnel.Changed += OnPlayitChanged;
    }
    private void UnhookPlayit() { PlayitTunnel.Changed -= OnPlayitChanged; _playitHooked = false; }

    private void OnPlayitChanged() => System.Windows.Application.Current?.Dispatcher.BeginInvoke(() =>
    {
        foreach (var n in new[] { nameof(PlayitStatus), nameof(PlayitAddress), nameof(PlayitHasAddress), nameof(PlayitHasClaim), nameof(PlayitManual) }) OnPropertyChanged(n);
        System.Windows.Input.CommandManager.InvalidateRequerySuggested();
    });
}
