using System.Collections.Specialized;
using System.Windows.Controls;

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
}
