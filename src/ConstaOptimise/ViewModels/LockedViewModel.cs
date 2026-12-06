using ConstaOptimise.Core;

namespace ConstaOptimise.ViewModels;

/// <summary>Pagină blocată în perioada de probă (LIVESTREAM, înregistrare OBS).</summary>
public sealed class LockedViewModel : ObservableObject
{
    public LockedViewModel(string feature)
    {
        Title = Loc.T(feature == "live" ? "lock.live.title" : "lock.obs.title");
        Body = Loc.T(feature == "live" ? "lock.live.body" : "lock.obs.body");
        PricesCommand = new RelayCommand(() => AppConfig.OpenUrl(AppConfig.ApiBase + "/#preturi"));
        AccountCommand = new RelayCommand(() => AppConfig.OpenUrl(AppConfig.ApiBase + "/account"));
    }

    public string Title { get; }
    public string Body { get; }
    public RelayCommand PricesCommand { get; }
    public RelayCommand AccountCommand { get; }
}
