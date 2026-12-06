using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text.Json;
using Vortice.D3DCompiler;
using Vortice.Direct3D;
using Vortice.Direct3D11;
using Vortice.DXGI;
using Vortice.Mathematics;

namespace ConstaBench;

/// <summary>
/// CONSTA Bench: test de placă video reproductibil. Randează pe tot ecranul o scenă procedurală grea (DirectX 11),
/// fără limită de FPS (V-Sync oprit), timp de N secunde, apoi scrie rezultatele (FPS mediu, 1% low, 0.1% low) într-un fișier JSON.
/// Utilizare: ConstaBench.exe --out rezultat.json [--seconds 60] [--quality normal|extreme]
/// </summary>
internal static unsafe class Program
{
    [StructLayout(LayoutKind.Sequential)]
    private struct Params
    {
        public float ResX, ResY, Time, Quality;
        public float Progress, Fps, Pad1, Pad2;
    }

    // ---------------- Win32 ----------------
    private delegate IntPtr WndProcDelegate(IntPtr hWnd, uint msg, IntPtr wParam, IntPtr lParam);

    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    private struct WNDCLASSEX
    {
        public uint cbSize, style; public IntPtr lpfnWndProc; public int cbClsExtra, cbWndExtra;
        public IntPtr hInstance, hIcon, hCursor, hbrBackground; public string lpszMenuName, lpszClassName; public IntPtr hIconSm;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct MSG { public IntPtr hwnd; public uint message; public IntPtr wParam, lParam; public uint time; public int x, y; }

    [DllImport("user32.dll", CharSet = CharSet.Unicode)] private static extern ushort RegisterClassEx(ref WNDCLASSEX c);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] private static extern IntPtr CreateWindowEx(uint ex, string cls, string name, uint style, int x, int y, int w, int h, IntPtr parent, IntPtr menu, IntPtr inst, IntPtr param);
    [DllImport("user32.dll")] private static extern IntPtr DefWindowProc(IntPtr h, uint m, IntPtr w, IntPtr l);
    [DllImport("user32.dll")] private static extern bool PeekMessage(out MSG m, IntPtr h, uint min, uint max, uint remove);
    [DllImport("user32.dll")] private static extern bool TranslateMessage(ref MSG m);
    [DllImport("user32.dll")] private static extern IntPtr DispatchMessage(ref MSG m);
    [DllImport("user32.dll")] private static extern bool ShowWindow(IntPtr h, int cmd);
    [DllImport("user32.dll")] private static extern bool SetForegroundWindow(IntPtr h);
    [DllImport("user32.dll")] private static extern int GetSystemMetrics(int i);
    [DllImport("user32.dll")] private static extern bool SetProcessDpiAwarenessContext(IntPtr v);
    [DllImport("user32.dll")] private static extern IntPtr LoadCursor(IntPtr inst, IntPtr name);
    [DllImport("user32.dll")] private static extern int ShowCursor(bool show);
    [DllImport("kernel32.dll")] private static extern IntPtr GetModuleHandle(string name);

    private const uint WS_POPUP = 0x80000000, WS_VISIBLE = 0x10000000, WM_DESTROY = 0x0002, WM_CLOSE = 0x0010, WM_KEYDOWN = 0x0100;
    private static bool _quit, _aborted;
    private static WndProcDelegate _proc; // ținut în viață ca să nu fie colectat de GC

    private static IntPtr WndProc(IntPtr h, uint m, IntPtr w, IntPtr l)
    {
        if (m == WM_KEYDOWN && (int)w == 0x1B) { _aborted = true; _quit = true; return IntPtr.Zero; } // ESC
        if (m == WM_CLOSE || m == WM_DESTROY) { _aborted = true; _quit = true; return IntPtr.Zero; }
        return DefWindowProc(h, m, w, l);
    }

    [STAThread]
    private static int Main(string[] args)
    {
        string outFile = Arg(args, "--out") ?? Path.Combine(Path.GetTempPath(), "consta-bench.json");
        int seconds = int.TryParse(Arg(args, "--seconds"), out var s) ? Math.Clamp(s, 10, 300) : 60;
        bool extreme = string.Equals(Arg(args, "--quality"), "extreme", StringComparison.OrdinalIgnoreCase);

        try { return Run(outFile, seconds, extreme); }
        catch (Exception ex)
        {
            File.WriteAllText(outFile, JsonSerializer.Serialize(new { error = ex.Message }));
            return 2;
        }
    }

    private static string Arg(string[] a, string name)
    {
        int i = Array.IndexOf(a, name);
        return i >= 0 && i + 1 < a.Length ? a[i + 1] : null;
    }

    private static int Run(string outFile, int seconds, bool extreme)
    {
        SetProcessDpiAwarenessContext(new IntPtr(-4)); // rezoluția nativă, nu cea scalată
        int w = GetSystemMetrics(0), h = GetSystemMetrics(1);

        _proc = WndProc;
        IntPtr inst = GetModuleHandle(null);
        var wc = new WNDCLASSEX
        {
            cbSize = (uint)Marshal.SizeOf<WNDCLASSEX>(), lpfnWndProc = Marshal.GetFunctionPointerForDelegate(_proc),
            hInstance = inst, hCursor = LoadCursor(IntPtr.Zero, new IntPtr(32512)), lpszClassName = "ConstaBenchWnd",
        };
        RegisterClassEx(ref wc);
        IntPtr hwnd = CreateWindowEx(0, "ConstaBenchWnd", "CONSTA Bench", WS_POPUP | WS_VISIBLE, 0, 0, w, h, IntPtr.Zero, IntPtr.Zero, inst, IntPtr.Zero);
        ShowWindow(hwnd, 5);
        SetForegroundWindow(hwnd);
        ShowCursor(false);

        // ---- DirectX 11 ----
        D3D11.D3D11CreateDevice((IDXGIAdapter)null, DriverType.Hardware, DeviceCreationFlags.BgraSupport,
            new[] { FeatureLevel.Level_11_1, FeatureLevel.Level_11_0 }, out ID3D11Device device, out ID3D11DeviceContext ctx).CheckError();

        using var factory = DXGI.CreateDXGIFactory1<IDXGIFactory2>();
        bool tearing = false;
        using (var f5 = factory.QueryInterfaceOrNull<IDXGIFactory5>()) tearing = f5 != null && f5.PresentAllowTearing;

        var desc = new SwapChainDescription1
        {
            Width = (uint)w, Height = (uint)h, Format = Format.B8G8R8A8_UNorm, BufferCount = 3,
            BufferUsage = Usage.RenderTargetOutput, SampleDescription = new SampleDescription(1, 0),
            SwapEffect = SwapEffect.FlipDiscard, Scaling = Scaling.Stretch, AlphaMode = AlphaMode.Ignore,
            Flags = tearing ? SwapChainFlags.AllowTearing : SwapChainFlags.None,
        };
        using var swap = factory.CreateSwapChainForHwnd(device, hwnd, desc);
        factory.MakeWindowAssociation(hwnd, WindowAssociationFlags.IgnoreAltEnter);
        using var back = swap.GetBuffer<ID3D11Texture2D>(0);
        using var rtv = device.CreateRenderTargetView(back);

        string src;
        using (var st = typeof(Program).Assembly.GetManifestResourceStream("ConstaBench.Scene.hlsl"))
        using (var rd = new StreamReader(st)) src = rd.ReadToEnd();
        byte[] vsCode = Compiler.Compile(src, "VS", "Scene.hlsl", "vs_5_0").ToArray();
        byte[] psCode = Compiler.Compile(src, "PS", "Scene.hlsl", "ps_5_0").ToArray();
        using var vs = device.CreateVertexShader(vsCode);
        using var ps = device.CreatePixelShader(psCode);
        using var cb = device.CreateBuffer(new BufferDescription((uint)sizeof(Params), BindFlags.ConstantBuffer, ResourceUsage.Dynamic, CpuAccessFlags.Write));

        // ---- bucla de randare ----
        var frameTimes = new List<double>(seconds * 400);
        const double warmup = 3.0; // primele secunde (încălzire GPU, compilare driver) nu se măsoară
        var clock = Stopwatch.StartNew();
        double last = 0;
        double fpsShown = 0, fpsMark = 0; int fpsFrames = 0;
        while (!_quit)
        {
            while (PeekMessage(out var msg, IntPtr.Zero, 0, 0, 1)) { TranslateMessage(ref msg); DispatchMessage(ref msg); }
            if (_quit) break;

            double now = clock.Elapsed.TotalSeconds;
            double total = warmup + seconds;
            if (now >= total) break;

            if (now - fpsMark >= 0.25) { fpsShown = fpsFrames / (now - fpsMark); fpsFrames = 0; fpsMark = now; }
            fpsFrames++;
            var p = new Params { ResX = w, ResY = h, Time = (float)now, Quality = extreme ? 1 : 0, Progress = (float)(now / total), Fps = (float)fpsShown };
            var map = ctx.Map(cb, 0, MapMode.WriteDiscard, Vortice.Direct3D11.MapFlags.None);
            *(Params*)map.DataPointer = p;
            ctx.Unmap(cb, 0);

            ctx.OMSetRenderTargets(rtv);
            ctx.RSSetViewport(new Viewport(w, h));
            ctx.IASetPrimitiveTopology(PrimitiveTopology.TriangleList);
            ctx.VSSetShader(vs);
            ctx.PSSetShader(ps);
            ctx.PSSetConstantBuffer(0, cb);
            ctx.Draw(3, 0);
            swap.Present(0, tearing ? PresentFlags.AllowTearing : PresentFlags.None);

            double t = clock.Elapsed.TotalSeconds;
            if (t > warmup && last > warmup) frameTimes.Add((t - last) * 1000.0);
            last = t;
        }

        ShowCursor(true);
        ctx.ClearState();
        ctx.Dispose();
        device.Dispose();

        if (_aborted || frameTimes.Count < 30)
        {
            File.WriteAllText(outFile, JsonSerializer.Serialize(new { error = "aborted" }));
            return 1;
        }

        var sorted = frameTimes.OrderByDescending(x => x).ToList();
        double Low(double pct) => 1000.0 / sorted.Take(Math.Max(1, (int)Math.Round(sorted.Count * pct))).Average();
        double avgFt = frameTimes.Average();
        var series = new List<double>();
        double acc = 0; int cnt = 0;
        foreach (var f in frameTimes) { acc += f; cnt++; if (acc >= 500) { series.Add(cnt * 1000.0 / acc); acc = 0; cnt = 0; } }

        var result = new
        {
            frames = frameTimes.Count,
            seconds = frameTimes.Sum() / 1000.0,
            avgFps = 1000.0 / avgFt,
            low1 = Low(0.01),
            low01 = Low(0.001),
            avgFrameTime = avgFt,
            p99FrameTime = sorted[Math.Min(sorted.Count - 1, (int)(sorted.Count * 0.01))],
            width = w, height = h,
            quality = extreme ? "extreme" : "normal",
            tearing,
            fpsSeries = series,
        };
        File.WriteAllText(outFile, JsonSerializer.Serialize(result));
        return 0;
    }
}
