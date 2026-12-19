// ForeverDeck Helper - by revmpt
// Pequeno processo que faz o que o app nao consegue sozinho no Windows: teclado, mouse, foco de janela e captura de tela.
// Fala com o app por linhas JSON: {"id":1,"cmd":"..."} -> {"id":1,"ok":true,...}
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Imaging;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;

[assembly: System.Reflection.AssemblyTitle("ForeverDeck Helper")]
[assembly: System.Reflection.AssemblyProduct("ForeverDeck")]
[assembly: System.Reflection.AssemblyCompany("revmpt")]
[assembly: System.Reflection.AssemblyCopyright("by revmpt")]

static class W {
    [StructLayout(LayoutKind.Sequential)] public struct RECT { public int L, T, R, B; }
    [StructLayout(LayoutKind.Sequential)] public struct POINT { public int X, Y; }
    [StructLayout(LayoutKind.Sequential)] public struct GUITHREADINFO { public int cbSize; public int flags; public IntPtr hwndActive, hwndFocus, hwndCapture, hwndMenuOwner, hwndMoveSize, hwndCaret; public RECT rcCaret; }
    [StructLayout(LayoutKind.Sequential)] public struct MOUSEINPUT { public int dx, dy; public uint mouseData, dwFlags, time; public IntPtr dwExtraInfo; }
    [StructLayout(LayoutKind.Sequential)] public struct KEYBDINPUT { public ushort wVk, wScan; public uint dwFlags, time; public IntPtr dwExtraInfo; }
    [StructLayout(LayoutKind.Explicit)] public struct INPUTU { [FieldOffset(0)] public MOUSEINPUT mi; [FieldOffset(0)] public KEYBDINPUT ki; }
    [StructLayout(LayoutKind.Sequential)] public struct INPUT { public uint type; public INPUTU u; }
    [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
    [DllImport("user32.dll")] public static extern bool BringWindowToTop(IntPtr h);
    [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int cmd);
    [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
    [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
    [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
    [DllImport("user32.dll")] public static extern bool AttachThreadInput(uint a, uint b, bool attach);
    [DllImport("kernel32.dll")] public static extern uint GetCurrentThreadId();
    [DllImport("user32.dll")] public static extern bool GetCursorPos(out POINT p);
    [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
    [DllImport("user32.dll")] public static extern uint SendInput(uint n, INPUT[] inputs, int size);
    [DllImport("user32.dll")] public static extern short GetAsyncKeyState(int vk);
    [DllImport("user32.dll")] public static extern bool GetGUIThreadInfo(uint tid, ref GUITHREADINFO info);
    [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
    [DllImport("user32.dll")] public static extern IntPtr MonitorFromWindow(IntPtr h, uint flags);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern short VkKeyScan(char c);
    // teclas
    [StructLayout(LayoutKind.Sequential)] public struct KBD { public uint vk, scan, flags, time; public IntPtr extra; }
    [StructLayout(LayoutKind.Sequential)] public struct MSG { public IntPtr hwnd; public uint message; public IntPtr w, l; public uint time; public POINT pt; }
    public delegate IntPtr LLProc(int code, IntPtr w, IntPtr l);
    [DllImport("user32.dll")] public static extern IntPtr SetWindowsHookEx(int id, LLProc proc, IntPtr mod, uint tid);
    [DllImport("user32.dll")] public static extern IntPtr CallNextHookEx(IntPtr h, int code, IntPtr w, IntPtr l);
    [DllImport("user32.dll")] public static extern int GetMessage(out MSG m, IntPtr h, uint a, uint b);
    [DllImport("kernel32.dll")] public static extern IntPtr GetModuleHandle(string name);
    [DllImport("user32.dll")] public static extern IntPtr GetAncestor(IntPtr h, uint flags);
    [DllImport("user32.dll")] public static extern bool IsWindowEnabled(IntPtr h);
    [DllImport("user32.dll")] public static extern IntPtr WindowFromPoint(POINT p);
    [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetClassName(IntPtr h, StringBuilder s, int n);
}

// Teclas dos presets, do jeito cuidadoso:
//  - só reage com o Premiere na frente (nem diálogo aberto, nem menu aberto);
//  - se você está digitando num campo (cursor de texto, campo em foco ou digitando números agora mesmo), a tecla vai pro Premiere normal;
//  - enquanto decide (milissegundos), segura as próximas teclas e devolve tudo na mesma ordem, então nada se perde nem troca de lugar.
static class HotKeys {
    struct Ev { public int vk, scan, mods; public uint flags; public bool up, hot; }
    static readonly object L = new object();
    static readonly Queue<Ev> Q = new Queue<Ev>();
    static readonly HashSet<int> Combos = new HashSet<int>();
    static readonly HashSet<int> DropUp = new HashSet<int>();
    static readonly Dictionary<uint, bool> IsPr = new Dictionary<uint, bool>();
    static bool pending, on, started;
    static long lastType = -100000;
    static W.LLProc proc;
    static IntPtr hook = IntPtr.Zero;
    static readonly Stopwatch Clock = Stopwatch.StartNew();
    public static Action<Dictionary<string, object>> Emit = (d) => { };
    public const int CTRL = 1, ALT = 2, SHIFT = 4;

    public static void Set(object list, bool enable) {
        lock (L) {
            Combos.Clear();
            var arr = list as System.Collections.ArrayList;
            if (arr != null) foreach (var x in arr) {
                var p = x as System.Collections.ArrayList; if (p == null || p.Count < 2) continue;
                Combos.Add(Convert.ToInt32(p[0]) | (Convert.ToInt32(p[1]) << 16));
            }
            on = enable && Combos.Count > 0;
        }
        if (on && !started) Start();
    }
    static void Start() {
        started = true;
        var t = new Thread(() => {
            proc = Proc;
            hook = W.SetWindowsHookEx(13, proc, W.GetModuleHandle(null), 0);
            W.MSG m; while (W.GetMessage(out m, IntPtr.Zero, 0, 0) > 0) { }
        });
        t.IsBackground = true; t.Start();
        var wk = new Thread(Worker); wk.IsBackground = true; wk.Start();
    }
    static bool Down(int vk) { return (W.GetAsyncKeyState(vk) & 0x8000) != 0; }
    static int Mods() { return (Down(0x11) ? CTRL : 0) | (Down(0x12) ? ALT : 0) | (Down(0x10) ? SHIFT : 0); }
    static bool Typing(int vk) {
        return (vk >= 0x30 && vk <= 0x39) || (vk >= 0x60 && vk <= 0x69) || vk == 0x6E || vk == 0xBC || vk == 0xBD || vk == 0xBE || vk == 0x08 || vk == 0x6D;
    }

    static IntPtr Proc(int code, IntPtr w, IntPtr l) {
        if (code < 0) return W.CallNextHookEx(hook, code, w, l);
        var k = (W.KBD)Marshal.PtrToStructure(l, typeof(W.KBD));
        if ((k.flags & 0x10) != 0) return W.CallNextHookEx(hook, code, w, l); // tecla mandada por programa (inclusive o próprio ForeverDeck)
        int msg = w.ToInt32(); bool up = msg == 0x101 || msg == 0x105; int vk = (int)k.vk;
        var ev = new Ev { vk = vk, scan = (int)k.scan, flags = k.flags, up = up };
        lock (L) {
            if (pending) { Q.Enqueue(ev); Monitor.Pulse(L); return (IntPtr)1; }
            if (DropUp.Contains(vk)) { if (up) DropUp.Remove(vk); return (IntPtr)1; } // o resto (e as repetições) de uma tecla que virou preset
            if (!on || up || vk == 0x10 || vk == 0x11 || vk == 0x12 || (vk >= 0xA0 && vk <= 0xA5)) return W.CallNextHookEx(hook, code, w, l);
            int mods = Mods();
            if (Down(0x5B) || Down(0x5C) || !Combos.Contains(vk | (mods << 16))) {
                if (Typing(vk)) lastType = Clock.ElapsedMilliseconds;
                return W.CallNextHookEx(hook, code, w, l);
            }
            string why = Quick();
            if (why != null) { Emit(new Dictionary<string, object> { { "ev", "pass" }, { "vk", vk }, { "mods", mods }, { "why", why } }); return W.CallNextHookEx(hook, code, w, l); }
            ev.hot = true; ev.mods = mods; pending = true; Q.Enqueue(ev); Monitor.Pulse(L);
            return (IntPtr)1;
        }
    }

    // Checagens rápidas, dentro do hook: Premiere na frente, sem diálogo nem menu.
    static string Quick() {
        IntPtr fg = W.GetForegroundWindow(); if (fg == IntPtr.Zero) return "sem janela";
        uint pid; uint tid = W.GetWindowThreadProcessId(fg, out pid);
        bool pr;
        if (!IsPr.TryGetValue(pid, out pr)) {
            try { pr = Process.GetProcessById((int)pid).ProcessName.StartsWith("Adobe Premiere Pro", StringComparison.OrdinalIgnoreCase); } catch { pr = false; }
            if (IsPr.Count > 200) IsPr.Clear(); IsPr[pid] = pr;
        }
        if (!pr) return "fora do Premiere";
        IntPtr root = W.GetAncestor(fg, 3);
        if (!W.IsWindowEnabled(fg) || (root != IntPtr.Zero && !W.IsWindowEnabled(root))) return "janela do Premiere ocupada (diálogo)";
        var sb = new StringBuilder(64); W.GetClassName(fg, sb, 64); if (sb.ToString() == "#32770") return "diálogo do Premiere";
        var gi = new W.GUITHREADINFO(); gi.cbSize = Marshal.SizeOf(typeof(W.GUITHREADINFO));
        if (W.GetGUIThreadInfo(tid, ref gi) && (gi.flags & (0x2 | 0x4 | 0x8 | 0x10)) != 0) return "menu aberto";
        return null;
    }

    // Checagem de "estou digitando", fora do hook (pode levar alguns milissegundos).
    static string Writing() {
        if (Clock.ElapsedMilliseconds - lastType < 450) return "digitando agora";
        IntPtr fg = W.GetForegroundWindow(); uint pid; uint tid = W.GetWindowThreadProcessId(fg, out pid);
        var gi = new W.GUITHREADINFO(); gi.cbSize = Marshal.SizeOf(typeof(W.GUITHREADINFO));
        if (W.GetGUIThreadInfo(tid, ref gi) && (gi.hwndCaret != IntPtr.Zero || (gi.flags & 0x1) != 0)) return "cursor de texto";
#if UIA
        try {
            string t = null;
            var th = new Thread(() => {
                try {
                    var el = System.Windows.Automation.AutomationElement.FocusedElement;
                    if (el != null) {
                        var ct = el.Current.ControlType;
                        if (ct == System.Windows.Automation.ControlType.Edit || ct == System.Windows.Automation.ControlType.Document || ct == System.Windows.Automation.ControlType.ComboBox) t = "campo de texto";
                    }
                } catch { }
            });
            th.IsBackground = true; th.Start();
            if (th.Join(150) && t != null) return t;
        } catch { }
#endif
        return null;
    }

    static void Inject(Ev e) {
        var i = new W.INPUT { type = 1 };
        i.u.ki = new W.KEYBDINPUT { wVk = (ushort)e.vk, wScan = (ushort)e.scan, dwFlags = ((e.flags & 1) != 0 ? 1u : 0u) | (e.up ? 2u : 0u) };
        W.SendInput(1, new[] { i }, Marshal.SizeOf(typeof(W.INPUT)));
    }
    // Alt (ou Win) sozinho abre o menu do Premiere ao soltar: uma tecla neutra no meio evita isso.
    static void Mask() {
        var d = new W.INPUT { type = 1 }; d.u.ki = new W.KEYBDINPUT { wVk = 0xE8 };
        var u = new W.INPUT { type = 1 }; u.u.ki = new W.KEYBDINPUT { wVk = 0xE8, dwFlags = 2 };
        W.SendInput(2, new[] { d, u }, Marshal.SizeOf(typeof(W.INPUT)));
    }

    static void Worker() {
        var dropping = new HashSet<int>();
        while (true) {
            Ev e;
            lock (L) {
                while (Q.Count == 0) { pending = false; dropping.Clear(); Monitor.Wait(L); }
                e = Q.Dequeue();
            }
            if (e.up && dropping.Contains(e.vk)) { dropping.Remove(e.vk); lock (L) DropUp.Remove(e.vk); continue; }
            if (!e.up && dropping.Contains(e.vk)) continue; // repetição da tecla que virou preset
            bool hot = e.hot;
            if (!hot && !e.up) { int m = Mods(); lock (L) hot = on && Combos.Contains(e.vk | (m << 16)); if (hot) e.mods = m; }
            if (hot) {
                string why = Writing();
                if (why == null) {
                    int mods = e.hot ? e.mods : Mods();
                    dropping.Add(e.vk); lock (L) DropUp.Add(e.vk);
                    if ((mods & ALT) != 0) Mask();
                    Emit(new Dictionary<string, object> { { "ev", "hotkey" }, { "vk", e.vk }, { "mods", mods } });
                    continue;
                }
                lastType = Clock.ElapsedMilliseconds;
                Emit(new Dictionary<string, object> { { "ev", "pass" }, { "vk", e.vk }, { "mods", e.mods }, { "why", why } });
            } else if (!e.up && Typing(e.vk)) lastType = Clock.ElapsedMilliseconds;
            Inject(e);
        }
    }
}

static class Program {
    static readonly JavaScriptSerializer Json = new JavaScriptSerializer { MaxJsonLength = int.MaxValue };
    static readonly object OutLock = new object();

    static void Main() {
        try { W.SetProcessDPIAware(); } catch { }
        // sem janela de console: le e escreve direto nos canais que o app abriu
        var stdin = new StreamReader(Console.OpenStandardInput(), new UTF8Encoding(false));
        var stdout = new StreamWriter(Console.OpenStandardOutput(), new UTF8Encoding(false)) { AutoFlush = true };
        // avisos das teclas saem por outra linha, sem segurar o teclado esperando o app ler
        HotKeys.Emit = (d) => ThreadPool.QueueUserWorkItem((x) => { try { lock (OutLock) stdout.WriteLine(Json.Serialize(d)); } catch { } });
        string line;
        while ((line = stdin.ReadLine()) != null) {
            if (line.Trim().Length == 0) continue;
            Dictionary<string, object> req = null, res = new Dictionary<string, object>();
            try {
                req = Json.Deserialize<Dictionary<string, object>>(line);
                res = Run(req);
                if (!res.ContainsKey("ok")) res["ok"] = true;
            } catch (Exception e) { res["ok"] = false; res["error"] = e.Message; }
            if (req != null && req.ContainsKey("id")) res["id"] = req["id"];
            lock (OutLock) stdout.WriteLine(Json.Serialize(res));
        }
    }

    static string S(Dictionary<string, object> r, string k, string d = "") { object v; return r.TryGetValue(k, out v) && v != null ? Convert.ToString(v) : d; }
    static int I(Dictionary<string, object> r, string k, int d = 0) { object v; return r.TryGetValue(k, out v) && v != null ? Convert.ToInt32(v) : d; }

    static Dictionary<string, object> Run(Dictionary<string, object> r) {
        var o = new Dictionary<string, object>();
        switch (S(r, "cmd")) {
            case "ping": o["pong"] = true; break;
            case "running": { var f = new List<string>(); foreach (var n in S(r, "names").Split(',')) { if (n.Length == 0) continue; try { if (Process.GetProcessesByName(n).Length > 0) f.Add(n); } catch { } } o["found"] = f.ToArray(); break; }
            case "hotkeys": { object l; r.TryGetValue("list", out l); HotKeys.Set(l, I(r, "on", 1) == 1); break; }
            case "fg": Fg(o); break;
            case "premiere": Premiere(o); break;
            case "focus": o["ok"] = Focus(new IntPtr(Convert.ToInt64(S(r, "hwnd", "0")))); break;
            case "guard": o["why"] = Guard(S(r, "hwnd"), int.MinValue, 0); break;
            case "keys": Guarded(r, int.MinValue, 0); Keys(S(r, "combo")); break;
            case "text": Guarded(r, int.MinValue, 0); TypeText(S(r, "s")); break;
            case "textBackspace": Guarded(r, int.MinValue, 0); TextBackspace(); break;
            case "cursor": { W.POINT p; W.GetCursorPos(out p); o["x"] = p.X; o["y"] = p.Y; break; }
            case "move": W.SetCursorPos(I(r, "x"), I(r, "y")); break;
            case "click": Guarded(r, I(r, "x"), I(r, "y")); Click(I(r, "x"), I(r, "y"), I(r, "count", 1)); break;
            case "drag": Guarded(r, I(r, "x"), I(r, "y")); Guarded(r, I(r, "x2"), I(r, "y2")); Drag(I(r, "x"), I(r, "y"), I(r, "x2"), I(r, "y2")); break;
            case "waitKeysUp": WaitKeysUp(I(r, "ms", 600)); break;
            case "caret": Caret(o); break;
            case "shot": Shot(I(r, "x"), I(r, "y"), I(r, "w"), I(r, "h"), S(r, "file")); break;
            case "locate": Locate(r, o); break;
            case "snap": Snap(r); break;
            case "cmp": Cmp(r, o); break;
            default: throw new Exception("comando desconhecido");
        }
        return o;
    }

    // ---------- janelas ----------
    static void Fg(Dictionary<string, object> o) {
        IntPtr h = W.GetForegroundWindow(); uint pid; W.GetWindowThreadProcessId(h, out pid);
        o["hwnd"] = h.ToInt64().ToString(); o["pid"] = (int)pid;
        try { o["exe"] = Process.GetProcessById((int)pid).ProcessName; } catch { o["exe"] = ""; }
    }
    static void Premiere(Dictionary<string, object> o) {
        foreach (var p in Process.GetProcesses()) {
            string n; try { n = p.ProcessName; } catch { continue; }
            if (!n.StartsWith("Adobe Premiere Pro", StringComparison.OrdinalIgnoreCase)) continue;
            IntPtr h = p.MainWindowHandle; if (h == IntPtr.Zero) continue;
            W.RECT rc; W.GetWindowRect(h, out rc);
            IntPtr fg = W.GetForegroundWindow(); uint fpid; W.GetWindowThreadProcessId(fg, out fpid);
            o["found"] = true; o["hwnd"] = h.ToInt64().ToString(); o["pid"] = p.Id; o["title"] = p.MainWindowTitle;
            o["x"] = rc.L; o["y"] = rc.T; o["w"] = rc.R - rc.L; o["h"] = rc.B - rc.T; o["foreground"] = fpid == (uint)p.Id;
            return;
        }
        o["found"] = false;
    }
    // Trava antes de cada tecla ou clique mandado ao Premiere: a janela principal dele tem que estar na frente,
    // ativa (sem diálogo aberto por cima, como "Preset Properties"), sem menu aberto, e o ponto do clique
    // tem que cair nela mesma. Se qualquer coisa não bater, nada é mandado.
    static string Guard(string hs, int x, int y) {
        long hv; if (!long.TryParse(hs, out hv) || hv == 0) return "janela do Premiere desconhecida";
        IntPtr main = new IntPtr(hv);
        if (!W.IsWindowVisible(main)) return "o Premiere não está visível";
        if (!W.IsWindowEnabled(main)) return "tem uma janela aberta no Premiere (diálogo)";
        IntPtr fg = W.GetForegroundWindow();
        if (fg != main) {
            var sb = new StringBuilder(64); if (fg != IntPtr.Zero) W.GetClassName(fg, sb, 64);
            if (fg != IntPtr.Zero && W.GetAncestor(fg, 3) == main) return "tem uma janela aberta no Premiere (diálogo ou painel solto)";
            return "outra janela está na frente do Premiere";
        }
        uint pid; uint tid = W.GetWindowThreadProcessId(main, out pid);
        var gi = new W.GUITHREADINFO(); gi.cbSize = Marshal.SizeOf(typeof(W.GUITHREADINFO));
        if (W.GetGUIThreadInfo(tid, ref gi) && (gi.flags & (0x2 | 0x4 | 0x8 | 0x10)) != 0) return "tem um menu aberto no Premiere";
        if (x != int.MinValue) {
            IntPtr at = W.WindowFromPoint(new W.POINT { X = x, Y = y });
            if (at == IntPtr.Zero || W.GetAncestor(at, 2) != main) return "o ponto do clique não está no Premiere (tem outra janela por cima)";
        }
        return null;
    }
    static void Guarded(Dictionary<string, object> r, int x, int y) {
        string g = S(r, "guard"); if (g.Length == 0) return;
        string why = Guard(g, x, y);
        if (why != null) throw new Exception("PAROU: " + why);
    }
    static bool Focus(IntPtr h) {
        if (h == IntPtr.Zero) return false;
        if (W.IsIconic(h)) W.ShowWindow(h, 9);
        IntPtr fg = W.GetForegroundWindow(); uint pid;
        uint a = W.GetWindowThreadProcessId(fg, out pid), b = W.GetCurrentThreadId();
        W.AttachThreadInput(b, a, true);
        bool ok = W.SetForegroundWindow(h); W.BringWindowToTop(h);
        W.AttachThreadInput(b, a, false);
        Thread.Sleep(40);
        return ok;
    }
    static void Caret(Dictionary<string, object> o) {
        IntPtr fg = W.GetForegroundWindow(); uint pid; uint tid = W.GetWindowThreadProcessId(fg, out pid);
        var gi = new W.GUITHREADINFO(); gi.cbSize = Marshal.SizeOf(typeof(W.GUITHREADINFO));
        bool ok = W.GetGUIThreadInfo(tid, ref gi);
        o["got"] = ok; o["flags"] = gi.flags; o["caret"] = gi.hwndCaret != IntPtr.Zero; o["focus"] = gi.hwndFocus.ToInt64().ToString();
        o["caretRect"] = new int[] { gi.rcCaret.L, gi.rcCaret.T, gi.rcCaret.R, gi.rcCaret.B };
    }

    // ---------- teclado ----------
    const int VK_SHIFT = 0x10, VK_CONTROL = 0x11, VK_MENU = 0x12;
    static W.INPUT Key(ushort vk, bool up) { var i = new W.INPUT { type = 1 }; i.u.ki = new W.KEYBDINPUT { wVk = vk, dwFlags = up ? 2u : 0u }; return i; }
    static ushort Vk(string k) {
        k = k.ToLowerInvariant();
        switch (k) {
            case "backspace": return 0x08; case "tab": return 0x09; case "enter": return 0x0D; case "esc": case "escape": return 0x1B;
            case "space": return 0x20; case "delete": case "del": return 0x2E; case "home": return 0x24; case "end": return 0x23;
            case "left": return 0x25; case "up": return 0x26; case "right": return 0x27; case "down": return 0x28;
        }
        if (k.Length > 1 && k[0] == 'f') { int n; if (int.TryParse(k.Substring(1), out n) && n >= 1 && n <= 24) return (ushort)(0x6F + n); }
        if (k.Length == 1) { char c = k[0]; if (c >= 'a' && c <= 'z') return (ushort)(c - 32); if (c >= '0' && c <= '9') return (ushort)c; return (ushort)(W.VkKeyScan(c) & 0xFF); }
        throw new Exception("tecla desconhecida: " + k);
    }
    static void Keys(string combo) {
        // confere a combinação inteira antes de mandar qualquer tecla
        foreach (var step in combo.Split(' ')) foreach (var k in step.Split('+')) {
            if (k.Length == 0) continue;
            string kk = k.ToLowerInvariant();
            if (kk == "shift" || kk == "ctrl" || kk == "alt") continue;
            ushort v = Vk(kk); if (v == 0x08 || v == 0x2E) throw new Exception("tecla bloqueada por segurança: " + k);
        }
        foreach (var step in combo.Split(' ')) {
            if (step.Length == 0) continue;
            var parts = step.Split('+'); var mods = new List<ushort>(); var list = new List<W.INPUT>();
            for (int i = 0; i < parts.Length - 1; i++) {
                string m = parts[i].ToLowerInvariant();
                mods.Add((ushort)(m == "shift" ? VK_SHIFT : m == "ctrl" ? VK_CONTROL : m == "alt" ? VK_MENU : Vk(m)));
            }
            ushort main = Vk(parts[parts.Length - 1]);
            // trava de segurança: Backspace e Delete apagam itens no Premiere (presets no painel Effects). Nunca.
            if (main == 0x08 || main == 0x2E) throw new Exception("tecla bloqueada por segurança: " + parts[parts.Length - 1]);
            foreach (var m in mods) list.Add(Key(m, false));
            list.Add(Key(main, false)); list.Add(Key(main, true));
            for (int i = mods.Count - 1; i >= 0; i--) list.Add(Key(mods[i], true));
            W.SendInput((uint)list.Count, list.ToArray(), Marshal.SizeOf(typeof(W.INPUT)));
            Thread.Sleep(25);
        }
    }
    static void TypeText(string s) {
        var list = new List<W.INPUT>();
        foreach (char c in s) {
            var d = new W.INPUT { type = 1 }; d.u.ki = new W.KEYBDINPUT { wScan = c, dwFlags = 4 };
            var u = new W.INPUT { type = 1 }; u.u.ki = new W.KEYBDINPUT { wScan = c, dwFlags = 4 | 2 };
            list.Add(d); list.Add(u);
        }
        if (list.Count > 0) W.SendInput((uint)list.Count, list.ToArray(), Marshal.SizeOf(typeof(W.INPUT)));
    }
    // Backspace "de texto": chega só como caractere (sem a tecla Backspace de verdade), então só mexe em campo de texto.
    static void TextBackspace() {
        var d = new W.INPUT { type = 1 }; d.u.ki = new W.KEYBDINPUT { wScan = 8, dwFlags = 4 };
        var u = new W.INPUT { type = 1 }; u.u.ki = new W.KEYBDINPUT { wScan = 8, dwFlags = 4 | 2 };
        W.SendInput(2, new[] { d, u }, Marshal.SizeOf(typeof(W.INPUT)));
    }
    static void WaitKeysUp(int ms) {
        var sw = Stopwatch.StartNew();
        while (sw.ElapsedMilliseconds < ms) {
            bool any = false;
            foreach (int vk in new[] { VK_SHIFT, VK_CONTROL, VK_MENU, 0x5B, 0x5C }) if ((W.GetAsyncKeyState(vk) & 0x8000) != 0) any = true;
            if (!any) return; Thread.Sleep(10);
        }
    }

    // ---------- mouse ----------
    static void MouseBtn(uint flag) { var i = new W.INPUT { type = 0 }; i.u.mi = new W.MOUSEINPUT { dwFlags = flag }; W.SendInput(1, new[] { i }, Marshal.SizeOf(typeof(W.INPUT))); }
    static void Click(int x, int y, int count) {
        W.SetCursorPos(x, y); Thread.Sleep(30);
        for (int i = 0; i < count; i++) { MouseBtn(0x02); MouseBtn(0x04); Thread.Sleep(45); }
    }
    static void Drag(int x, int y, int x2, int y2) {
        W.SetCursorPos(x, y); Thread.Sleep(30); MouseBtn(0x02); Thread.Sleep(60);
        for (int k = 1; k <= 12; k++) { W.SetCursorPos(x + (x2 - x) * k / 12, y + (y2 - y) * k / 12); Thread.Sleep(16); }
        Thread.Sleep(80); MouseBtn(0x04);
    }

    // ---------- tela ----------
    static Bitmap Grab(int x, int y, int w, int h) {
        var b = new Bitmap(Math.Max(1, w), Math.Max(1, h), PixelFormat.Format24bppRgb);
        using (var g = Graphics.FromImage(b)) g.CopyFromScreen(x, y, 0, 0, new Size(w, h));
        return b;
    }
    static void Shot(int x, int y, int w, int h, string file) {
        using (var b = Grab(x, y, w, h)) b.Save(file, ImageFormat.Png);
    }
    static byte[] Pixels(Bitmap b, out int stride) {
        var d = b.LockBits(new Rectangle(0, 0, b.Width, b.Height), ImageLockMode.ReadOnly, PixelFormat.Format24bppRgb);
        stride = d.Stride; var buf = new byte[stride * b.Height]; Marshal.Copy(d.Scan0, buf, 0, buf.Length); b.UnlockBits(d); return buf;
    }

    // Guarda um pedaço da tela na memória e depois diz quantos pixels mudaram (para conferir foco e texto).
    static readonly Dictionary<string, byte[]> Snaps = new Dictionary<string, byte[]>();
    static byte[] GrabPixels(Dictionary<string, object> r, out int stride, out int w, out int h) {
        w = Math.Max(1, I(r, "w")); h = Math.Max(1, I(r, "h"));
        using (var b = Grab(I(r, "x"), I(r, "y"), w, h)) return Pixels(b, out stride);
    }
    static void Snap(Dictionary<string, object> r) {
        int st, w, h; Snaps[S(r, "key")] = GrabPixels(r, out st, out w, out h);
    }
    static void Cmp(Dictionary<string, object> r, Dictionary<string, object> o) {
        byte[] old; if (!Snaps.TryGetValue(S(r, "key"), out old)) throw new Exception("sem captura guardada");
        int st, w, h; var now = GrabPixels(r, out st, out w, out h);
        if (old.Length != now.Length) throw new Exception("tamanho diferente");
        int thr = I(r, "thr", 40), n = 0, minX = int.MaxValue, maxX = -1, minY = int.MaxValue, maxY = -1;
        for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) {
            int i = y * st + x * 3;
            int a = (old[i] + old[i + 1] + old[i + 2]) / 3, b = (now[i] + now[i + 1] + now[i + 2]) / 3;
            if (Math.Abs(a - b) > thr) { n++; if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; }
        }
        o["n"] = n; o["box"] = n > 0 ? new[] { minX, minY, maxX, maxY } : null;
        if (I(r, "update", 0) == 1) Snaps[S(r, "key")] = now;
    }

    // Acha o painel em foco (borda azul do Premiere) e as linhas de texto dentro dele.
    // Entrada: x,y,w,h da janela do Premiere; before/after = PNGs antes e depois de digitar na busca do painel.
    static void Locate(Dictionary<string, object> r, Dictionary<string, object> o) {
        int ox = I(r, "x"), oy = I(r, "y");
        using (var a = new Bitmap(S(r, "before"))) using (var b = new Bitmap(S(r, "after"))) {
            int W0 = b.Width, H0 = b.Height, sa, sb;
            var pa = Pixels(a, out sa); var pb = Pixels(b, out sb);
            // 1) borda azul: segmentos horizontais longos de azul forte
            var segs = new List<int[]>();
            for (int y = 0; y < H0; y++) {
                int run = 0, start = 0;
                for (int x = 0; x <= W0; x++) {
                    bool blue = false;
                    if (x < W0) { int i = y * sb + x * 3; int B = pb[i], G = pb[i + 1], R = pb[i + 2]; blue = B > 170 && B - R > 90 && G > 70 && G < 200; }
                    if (blue) { if (run == 0) start = x; run++; }
                    else { if (run >= 120) segs.Add(new[] { y, start, start + run - 1 }); run = 0; }
                }
            }
            int[] best = null; int bestH = 0;
            for (int i = 0; i < segs.Count; i++) for (int j = i + 1; j < segs.Count; j++) {
                var s1 = segs[i]; var s2 = segs[j];
                if (Math.Abs(s1[1] - s2[1]) <= 4 && Math.Abs(s1[2] - s2[2]) <= 4 && s2[0] - s1[0] > 60 && s2[0] - s1[0] > bestH) { bestH = s2[0] - s1[0]; best = new[] { s1[1], s1[0], s1[2], s2[0] }; }
            }
            var segOut = new List<object>(); foreach (var s in segs) if (segOut.Count < 40) segOut.Add(s);
            o["segments"] = segOut;
            if (best == null) { o["panel"] = null; return; }
            int px0 = best[0] + 3, py0 = best[1] + 3, px1 = best[2] - 3, py1 = best[3] - 3;
            o["panel"] = new[] { px0 + ox, py0 + oy, px1 + ox, py1 + oy };
            // 2) faixas de texto: linhas com pixels bem mais claros que o fundo do painel
            int bg = 0, cnt = 0;
            for (int y = py0; y < py1; y += 4) for (int x = px0; x < px1; x += 4) { int i = y * sb + x * 3; bg += (pb[i] + pb[i + 1] + pb[i + 2]) / 3; cnt++; }
            bg = cnt > 0 ? bg / cnt : 40;
            var bands = new List<object>(); int bandStart = -1; int minX = int.MaxValue, maxX = -1; bool changed = false;
            for (int y = py0; y <= py1; y++) {
                int lit = 0, diff = 0, lx = int.MaxValue, rx = -1;
                if (y < py1) for (int x = px0; x < px1; x++) {
                    int i = y * sb + x * 3; int L = (pb[i] + pb[i + 1] + pb[i + 2]) / 3;
                    if (L > bg + 70) { lit++; if (x < lx) lx = x; if (x > rx) rx = x; }
                    int j = y * sa + x * 3; if (j + 2 < pa.Length) { int La = (pa[j] + pa[j + 1] + pa[j + 2]) / 3; if (Math.Abs(La - L) > 50) diff++; }
                }
                if (lit > 2) { if (bandStart < 0) { bandStart = y; minX = lx; maxX = rx; changed = false; } minX = Math.Min(minX, lx); maxX = Math.Max(maxX, rx); if (diff > 3) changed = true; }
                else if (bandStart >= 0) {
                    if (y - bandStart >= 4) bands.Add(new Dictionary<string, object> { { "y0", bandStart + oy }, { "y1", y - 1 + oy }, { "y", (bandStart + y - 1) / 2 + oy }, { "x0", minX + ox }, { "x1", maxX + ox }, { "changed", changed } });
                    bandStart = -1;
                }
            }
            o["bands"] = bands; o["bg"] = bg;
        }
    }
}
