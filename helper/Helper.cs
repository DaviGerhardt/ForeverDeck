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
    [DllImport("user32.dll", EntryPoint = "SendInput")] static extern uint SendInputRaw(uint n, INPUT[] inputs, int size);
    // marca o que este processo manda: o hook ignora só as teclas do próprio ForeverDeck e aceita as do Stream Deck, macros etc.
    public static readonly IntPtr Mark = new IntPtr(0x46440000 + (System.Diagnostics.Process.GetCurrentProcess().Id & 0xFFFF));
    public static uint SendInput(uint n, INPUT[] inputs, int size) {
        for (int i = 0; i < inputs.Length; i++) { if (inputs[i].type == 1) inputs[i].u.ki.dwExtraInfo = Mark; else inputs[i].u.mi.dwExtraInfo = Mark; }
        return SendInputRaw(n, inputs, size);
    }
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
    [DllImport("user32.dll")] public static extern uint GetDoubleClickTime();
    [DllImport("user32.dll")] public static extern uint GetDpiForWindow(IntPtr h);
    [StructLayout(LayoutKind.Sequential)] public struct MSLL { public POINT pt; public uint data, flags, time; public IntPtr extra; }
    [DllImport("user32.dll")] public static extern int GetSystemMetrics(int i);
    [DllImport("user32.dll")] public static extern bool ClientToScreen(IntPtr h, ref POINT p);
    [DllImport("winmm.dll")] public static extern uint timeBeginPeriod(uint ms);
    [StructLayout(LayoutKind.Sequential)] struct THROTTLE { public uint Version, Control, State; }
    [DllImport("kernel32.dll")] static extern bool SetProcessInformation(IntPtr proc, int cls, ref THROTTLE t, int size);
    [DllImport("kernel32.dll")] static extern IntPtr GetCurrentProcess();
    // o Windows 11 economiza energia nos programas sem janela e ignora as pausas curtas deles: as de 6 ms viravam 15.
    // Pede para não economizar neste (4 = relógio, 1 = velocidade). Em Windows mais antigo o pedido não existe e nada muda.
    public static void FullSpeed() {
        // os dois juntos: um pedido substitui o anterior
        foreach (uint f in new uint[] { 5, 1 }) { try { var t = new THROTTLE { Version = 1, Control = f, State = 0 }; if (SetProcessInformation(GetCurrentProcess(), 4, ref t, 12)) return; } catch { } }
    }
    [DllImport("winmm.dll")] public static extern uint timeEndPeriod(uint ms);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetClassName(IntPtr h, StringBuilder s, int n);
}

// Teclas dos presets, do jeito cuidadoso:
//  - só reage com o Premiere na frente (nem diálogo aberto, nem menu aberto);
//  - se você está digitando num campo (cursor de texto, campo em foco ou digitando números agora mesmo), a tecla vai pro Premiere normal;
//  - onde o Premiere não mostra o cursor de texto (Properties, texto no vídeo), quem sabe é a classe Field;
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
    static W.LLProc proc, mproc;
    static IntPtr hook = IntPtr.Zero, mhook = IntPtr.Zero;
    // "um Ctrl+Z desfaz tudo": depois de aplicar, o app diz quantos passos extras ficaram no histórico.
    // Se a PRÓXIMA coisa que você fizer for Ctrl+Z no Premiere, mandamos esses Ctrl+Z extras juntos.
    // Qualquer outra tecla ou clique do mouse cancela, para nunca desfazer algo seu.
    // Depois de desfazer tudo junto, o Ctrl+Shift+Z (refazer) também refaz tudo junto, e assim por diante.
    // groupRedo: o próximo agrupado é o refazer; redoOk: Ctrl+Shift+Z é mesmo Refazer no Premiere (o app confere)
    static int groupN; static long groupUntil; static bool groupRedo, redoOk;
    public static void Group(int n, int ms, bool redo) { lock (L) { groupN = Math.Max(0, Math.Min(20, n)); groupUntil = Clock.ElapsedMilliseconds + ms; groupRedo = false; redoOk = redo; } }
    static IntPtr MProc(int code, IntPtr w, IntPtr l) {
        // onde você clicou (campo aberto ou não); os cliques do próprio ForeverDeck não contam
        if (code >= 0) { int mm = w.ToInt32(); if (mm == 0x201 || mm == 0x202) { var ms = (W.MSLL)Marshal.PtrToStructure(l, typeof(W.MSLL)); if (ms.extra != W.Mark) Field.Mouse(mm, ms.pt, ms.time); } }
        // clique cancela (pode mudar algo no Premiere); a rodinha não (só rola ou dá zoom na timeline, não entra no histórico)
        if (code >= 0) { int m = w.ToInt32(); if (m == 0x201 || m == 0x204 || m == 0x207) lock (L) { if (groupN > 0) GroupNote("cancel", "clique do mouse"); groupN = 0; } }
        return W.CallNextHookEx(mhook, code, w, l);
    }
    // manda os passos extras (desfazer ou refazer); só arma o próximo (refazer ou desfazer) se mandou todos
    // avisa o app o que aconteceu com o "um Ctrl+Z desfaz tudo" (aparece no registro, para saber por que não agrupou)
    static void GroupNote(string what, string why) { Emit(new Dictionary<string, object> { { "ev", "group" }, { "what", what }, { "why", why } }); }
    static void UndoMore(int n, bool redo) {
        Program.WaitKeysUp(1500);
        Thread.Sleep(60);
        if (Quick() != null || Writing() != null) { GroupNote("cancel", Quick() ?? "campo de texto em foco"); return; }
        for (int i = 0; i < n; i++) { if (Quick() != null) { GroupNote("cancel", "o Premiere saiu da frente"); return; } Program.Keys(redo ? "ctrl+shift+z" : "ctrl+z"); Thread.Sleep(140); }
        GroupNote(redo ? "redo" : "undo", (n + 1) + " passos");
        // desfez tudo: o Ctrl+Shift+Z seguinte refaz tudo (se for Refazer no Premiere); refez tudo: o Ctrl+Z seguinte desfaz tudo
        lock (L) { if (!redo && !redoOk) return; groupN = n; groupUntil = Clock.ElapsedMilliseconds + 120000; groupRedo = !redo; }
    }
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
            bool was = on; on = enable && Combos.Count > 0;
            if (on && !was) Field.Reset(); // estava pausado: não viu o Esc nem o Enter
        }
        if (on && !started) Start();
    }
    static void Start() {
        started = true;
        var t = new Thread(() => {
            proc = Proc;
            hook = W.SetWindowsHookEx(13, proc, W.GetModuleHandle(null), 0);
            mproc = MProc; mhook = W.SetWindowsHookEx(14, mproc, W.GetModuleHandle(null), 0);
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
        if ((k.flags & 0x10) != 0 && k.extra == W.Mark) return W.CallNextHookEx(hook, code, w, l); // tecla mandada pelo próprio ForeverDeck (Stream Deck e macros passam)
        int msg = w.ToInt32(); bool up = msg == 0x101 || msg == 0x105; int vk = (int)k.vk;
        var ev = new Ev { vk = vk, scan = (int)k.scan, flags = k.flags, up = up };
        lock (L) {
            // 0xE8: tecla neutra (sem função) que programas mandam para trazer uma janela para a frente: não cancela o agrupamento
            if (!up && groupN > 0 && vk != 0x10 && vk != 0x11 && vk != 0x12 && vk != 0xE8 && !(vk >= 0xA0 && vk <= 0xA5)) {
                int g = groupN; bool rd = groupRedo; groupN = 0;
                if (vk == 0x5A && Clock.ElapsedMilliseconds < groupUntil && Mods() == (rd ? CTRL | SHIFT : CTRL) && Quick() == null) {
                    var th = new Thread(() => UndoMore(g, rd)); th.IsBackground = true; th.Start();
                }
                else GroupNote("cancel", vk == 0x5A ? (Clock.ElapsedMilliseconds >= groupUntil ? "passou o tempo" : "Ctrl+Z com outra tecla junto ou fora do Premiere") : "outra tecla antes do Ctrl+Z");
            }
            if (pending) { Q.Enqueue(ev); Monitor.Pulse(L); return (IntPtr)1; }
            if (DropUp.Contains(vk)) { if (up) DropUp.Remove(vk); return (IntPtr)1; } // o resto (e as repetições) de uma tecla que virou preset
            if (!on || up || vk == 0x10 || vk == 0x11 || vk == 0x12 || (vk >= 0xA0 && vk <= 0xA5)) return W.CallNextHookEx(hook, code, w, l);
            int mods = Mods();
            if (Down(0x5B) || Down(0x5C) || !Combos.Contains(vk | (mods << 16))) {
                if (Typing(vk)) lastType = Clock.ElapsedMilliseconds;
                if (Field.Cares(vk) && Quick() == null) Field.Key(vk, mods);
                return W.CallNextHookEx(hook, code, w, l);
            }
            string why = Quick();
            // um preset está entrando agora: a tecla de outro preset não vai para o Premiere (cairia na busca do Effects) nem conta como digitação
            if (Macro.Busy && why != "fora do Premiere" && why != "sem janela") { DropUp.Add(vk); Emit(new Dictionary<string, object> { { "ev", "skip" }, { "vk", vk }, { "mods", mods } }); return (IntPtr)1; }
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
    public static void Mask() {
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
            if (hot && Macro.Busy) { // apertada logo antes: mesma regra
                dropping.Add(e.vk); lock (L) DropUp.Add(e.vk);
                Emit(new Dictionary<string, object> { { "ev", "skip" }, { "vk", e.vk }, { "mods", e.mods } });
                continue;
            }
            if (hot) {
                string why = Field.Busy(e.vk, e.mods) ?? Writing();
                if (why == null) {
                    int mods = e.hot ? e.mods : Mods();
                    dropping.Add(e.vk); lock (L) DropUp.Add(e.vk);
                    if ((mods & ALT) != 0) Mask();
                    Emit(new Dictionary<string, object> { { "ev", "hotkey" }, { "vk", e.vk }, { "mods", mods } });
                    continue;
                }
                lastType = Clock.ElapsedMilliseconds;
                Emit(new Dictionary<string, object> { { "ev", "pass" }, { "vk", e.vk }, { "mods", e.mods }, { "why", why } });
            } else if (!e.up) { if (Typing(e.vk)) lastType = Clock.ElapsedMilliseconds; if (Field.Cares(e.vk) && Quick() == null) Field.Key(e.vk, Mods()); }
            Inject(e);
        }
    }
}

// "Estou digitando num campo?" nos lugares onde o Premiere não mostra o cursor de texto para o Windows:
//  - um campo do painel Properties (clicou nele: os números são do campo até Enter, Esc ou um clique fora);
//  - um texto do vídeo (duplo clique no texto, ou clique com a ferramenta Type: até Esc ou um clique na timeline);
//  - uma legenda do painel Text (duplo clique nela).
// Só olha: não aperta, não clica e não muda nada. Os cliques são vistos fora do hook do mouse, numa linha separada,
// então nem o mouse nem as teclas esperam. Na dúvida, a tecla digita em vez de aplicar.
static class Field {
    public const int NONE = 0, VALUE = 1, TEXT = 2;
    struct Click { public W.POINT a, b; public bool dbl; public IntPtr win; public int esc, ent; }
    static readonly object L = new object();
    static readonly Queue<Click> Q = new Queue<Click>();
    static readonly Stopwatch Clock = Stopwatch.StartNew();
    static int mode, open, ask, asked, escN, entN; static long askAt; static bool typeTool, started;
    static int[] Fx, Ec, Tl; static string Win = "";
    static readonly List<int[]> Seen = new List<int[]>(); // molduras já vistas (evita procurar a borda na tela inteira a cada clique)
    static Click cur; static long lastDown = -100000, lastDbl = -100000; static W.POINT lastPt; static bool down;

    public static void Layout(int[] fx, int[] ec, int[] tl, string win) {
        // um preset que falhou esquece os lugares no app: aqui fica o último que se sabia
        lock (L) { if (fx == null && ec == null && tl == null) return; Fx = fx; Ec = ec; Tl = tl; Win = win ?? ""; }
    }
    public static void Reset() { lock (L) { mode = NONE; ask = 0; Monitor.PulseAll(L); } }
    static void Start() { if (started) return; started = true; var t = new Thread(Loop); t.IsBackground = true; t.Start(); }

    // ---------- mouse (dentro do hook: só anota) ----------
    public static void Mouse(int msg, W.POINT p, uint time) {
        lock (L) {
            if (msg == 0x201) {
                bool near = Math.Abs(p.X - lastPt.X) <= 6 && Math.Abs(p.Y - lastPt.Y) <= 6;
                if (near && time >= lastDbl && time - lastDbl <= W.GetDoubleClickTime()) { down = false; return; } // 3º clique do mesmo gesto
                cur = new Click { a = p, dbl = near && time - lastDown <= W.GetDoubleClickTime() && time >= lastDown, win = W.WindowFromPoint(p) };
                if (cur.dbl) { lastDbl = time; lastDown = -100000; } else lastDown = time; lastPt = p; down = true;
            } else if (msg == 0x202 && down) {
                down = false; cur.b = p; cur.esc = escN; cur.ent = entN; Start();
                if (Q.Count < 20) { Q.Enqueue(cur); open++; Monitor.PulseAll(L); }
            }
        }
    }
    // ---------- teclado, na ordem em que chegam ao Premiere ----------
    public static bool Cares(int vk) { return vk == 0x1B || vk == 0x0D || vk == 0x54 || (vk >= 0x41 && vk <= 0x5A && "VABNRCYUPHZ".IndexOf((char)vk) >= 0); }
    public static void Key(int vk, int mods) {
        lock (L) {
            if (vk == 0x1B) { escN++; mode = NONE; ask = 0; return; }
            if (vk == 0x0D) { entN++; if (mode == VALUE) mode = NONE; return; } // num texto, Enter é só uma linha nova
            if (mode != NONE || ask != 0 || mods != 0 || Caret()) return; // letra escrita num campo não é troca de ferramenta
            if (vk == 0x54) typeTool = true; // T: ferramenta de texto; as outras ferramentas saem dela
            else typeTool = false;
        }
    }
    // teclas que escrevem algo num campo (Espaço fica de fora: o Shift+Espaço da busca vale em qualquer painel)
    public static bool Writes(int vk, int mods) {
        if ((mods & (HotKeys.CTRL | HotKeys.ALT)) != 0) return false;
        return (vk >= 0x30 && vk <= 0x39) || (vk >= 0x41 && vk <= 0x5A) || (vk >= 0x60 && vk <= 0x6F) || (vk >= 0xBA && vk <= 0xE2);
    }
    // null: pode aplicar. Só espera se você acabou de clicar e ainda não deu para saber onde foi.
    public static string Busy(int vk, int mods) {
        if (!Writes(vk, mods)) return null;
        lock (L) {
            long t0 = Clock.ElapsedMilliseconds;
            while (open > 0 || ask != 0) {
                long left = 700 - (Clock.ElapsedMilliseconds - t0);
                if (ask != 0) left = Math.Min(left, 600 - (Clock.ElapsedMilliseconds - askAt));
                if (left <= 0) break;
                Monitor.Wait(L, (int)left);
            }
            // ainda sem resposta: na dúvida, digita (e não fica preso para sempre se ela nunca vier)
            if (ask != 0 && Clock.ElapsedMilliseconds - askAt > 15000) ask = 0;
            if (open > 0) return "clique ainda sendo conferido";
            if (ask != 0) return "duplo clique num texto (sem resposta do Premiere)";
            return mode == VALUE ? "campo do Properties aberto" : mode == TEXT ? "escrevendo um texto" : null;
        }
    }
    // resposta do app: o clipe selecionado é um texto?
    public static void Answer(int id, bool text) { lock (L) { if (id != ask) return; ask = 0; mode = text ? TEXT : NONE; Monitor.PulseAll(L); } }

    // ---------- regra ----------
    // tab: nome da aba da frente do painel clicado ("properties", "controls", "effects", "text" ou "")
    // devolve o estado novo; -1 = perguntar ao Premiere se o clipe é um texto
    public static int Next(int now, string tab, bool onTabs, bool timeline, bool drag, bool dbl, bool type) {
        if (onTabs) return NONE;                                  // trocou de aba
        if (tab == "properties") return drag ? now : VALUE;       // arrastar um valor não abre campo
        if (tab == "controls" || tab == "effects") return NONE;   // aqui o Premiere mostra o cursor de texto (HotKeys.Writing)
        if (tab == "text") return dbl ? TEXT : now == TEXT ? TEXT : NONE;
        if (dbl) return -1;
        if (timeline) return NONE;
        if (now == TEXT) return TEXT;                             // mexendo no cursor dentro do texto, no Program
        return type ? -1 : NONE;
    }

    // aplica a regra, já contando o que aconteceu no teclado depois do clique. Devolve o número da pergunta, ou 0
    static int Settle(Click c, string tab, bool onTabs, bool timeline, bool drag, bool tools) {
        lock (L) {
            if (c.esc != escN) return 0;                                   // Esc depois do clique: já saiu do campo
            if (tools) { typeTool = true; return 0; }                      // barra de ferramentas: pode ter escolhido a de texto
            int now = Next(ask != 0 ? TEXT : mode, tab, onTabs, timeline, drag, c.dbl, typeTool);
            if (now == -1) { ask = ++asked; askAt = Clock.ElapsedMilliseconds; return ask; }
            if (now == VALUE && c.ent != entN) now = NONE;                 // Enter depois do clique: valor já confirmado
            if (now == TEXT && ask != 0) return 0;                         // continua esperando a resposta
            mode = now; ask = 0; return 0;
        }
    }
    static bool Caret() {
        uint p; var gi = new W.GUITHREADINFO(); gi.cbSize = Marshal.SizeOf(typeof(W.GUITHREADINFO));
        try { return W.GetGUIThreadInfo(W.GetWindowThreadProcessId(W.GetForegroundWindow(), out p), ref gi) && (gi.hwndCaret != IntPtr.Zero || (gi.flags & 1) != 0); } catch { return false; }
    }

    // ---------- onde foi o clique ----------
    static void Loop() {
        while (true) {
            Click c; lock (L) { while (Q.Count == 0) Monitor.Wait(L); c = Q.Dequeue(); }
            try { Look(c); } catch { }
            lock (L) { open--; Monitor.PulseAll(L); }
        }
    }
    static bool In(int[] p, W.POINT a) { return p != null && a.X >= p[0] - 3 && a.X <= p[2] + 3 && a.Y >= p[1] - 3 && a.Y <= p[3] + 3; }
    static uint prPid, noPid;
    static bool Pr(uint pid) {
        if (pid == 0) return false; if (pid == prPid) return true; if (pid == noPid) return false;
        bool ok = false; try { ok = Process.GetProcessById((int)pid).ProcessName.StartsWith("Adobe Premiere Pro", StringComparison.OrdinalIgnoreCase); } catch { }
        if (ok) prPid = pid; else noPid = pid; return ok;
    }
    static string Cls(IntPtr h) { var s = new StringBuilder(64); if (h != IntPtr.Zero) W.GetClassName(h, s, 64); return s.ToString(); }
    static void Look(Click c) {
        uint pid; W.GetWindowThreadProcessId(c.win, out pid); if (!Pr(pid)) return; // fora do Premiere: nada muda
        IntPtr root = W.GetAncestor(c.win, 2); W.RECT wr; if (!W.GetWindowRect(root, out wr)) return;
        int w = wr.R - wr.L, h = wr.B - wr.T; if (w < 500 || h < 300) return; // menu, lista aberta, aviso
        if (!W.IsWindowEnabled(root) || Cls(root) == "#32770") return; // diálogo do Premiere (importar, salvar...)
        double sc = Scale(root);
        int[] fx, ec, tl; lock (L) { bool k = Win == w + "x" + h; fx = k ? Fx : null; ec = k ? Ec : null; tl = k ? Tl : null; }
        var known = new List<int[]>(); foreach (var p in new[] { tl, fx, ec }) if (p != null) known.Add(p); known.AddRange(Seen);
        // painel clicado: o que tem a borda azul agora e contém o clique (a borda demora um instante para chegar)
        // (a procura na tela inteira é feita no máximo 3 vezes; na barra de menus, uma)
        int[] q = null; var t = Stopwatch.StartNew(); int looks = 0; bool bar = c.a.Y < wr.T + 70 * sc;
        while (q == null) {
            foreach (var p in known) if (In(p, c.a) && Macro.Lit(p)) { q = p; break; }
            if (q == null && t.ElapsedMilliseconds >= looks * 90 && looks < 3) { looks++; var f = Macro.Front(wr); if (In(f, c.a)) { q = f; if (Seen.Count >= 8) Seen.RemoveAt(0); Seen.Add(f); } }
            if (q != null || bar || t.ElapsedMilliseconds > 250) break;
            Thread.Sleep(12);
        }
        bool lit = q != null;
        if (q == null) foreach (var p in known) if (In(p, c.a)) { q = p; break; }
        string tab = q == null ? "" : Tabs.Front(q, sc);
        bool onTabs = q != null && c.a.Y < q[1] + 24 * sc;
        bool isTl = q != null && (tl != null && Cover(q, tl) || q[2] - q[0] >= w * 0.35 && q[1] > wr.T + h * 0.3);
        bool drag = Math.Abs(c.a.X - c.b.X) > 4 * sc || Math.Abs(c.a.Y - c.b.Y) > 4 * sc;
        if (drag && !isTl && tab != "properties" && In(tl, c.b)) isTl = true; // arrastou e soltou na timeline: o foco foi para lá
        int before, now; bool tt; lock (L) { before = mode; tt = typeTool; }
        int id = Settle(c, tab, onTabs, isTl, drag, q == null && !bar && !c.dbl);
        lock (L) now = id != 0 ? -1 : mode;
        if (id != 0) HotKeys.Emit(new Dictionary<string, object> { { "ev", "isText" }, { "n", id }, { "wait", tt ? 1 : 0 } });
        // só nomes técnicos do Windows, para entender um caso que não funcionou (nada do que você escreve)
        if (now != before) {
            var gi = new W.GUITHREADINFO(); gi.cbSize = Marshal.SizeOf(typeof(W.GUITHREADINFO)); uint p2; W.GetGUIThreadInfo(W.GetWindowThreadProcessId(root, out p2), ref gi);
            HotKeys.Emit(new Dictionary<string, object> { { "ev", "field" }, { "what", now == -1 ? "perguntando se é texto" : now == VALUE ? "campo do Properties" : now == TEXT ? "texto" : "livre" }, { "why", "aba " + (tab == "" ? "?" : tab) + (isTl ? ", timeline" : "") + (c.dbl ? ", duplo clique" : "") + (lit ? "" : ", sem borda") + ", janela " + Cls(c.win) + ", foco " + Cls(gi.hwndFocus) + (gi.hwndCaret != IntPtr.Zero ? ", com cursor" : "") } });
        }
    }
    static bool Cover(int[] a, int[] b) {
        double x = Math.Min(a[2], b[2]) - Math.Max(a[0], b[0]), y = Math.Min(a[3], b[3]) - Math.Max(a[1], b[1]); if (x <= 0 || y <= 0) return false;
        return x * y >= 0.6 * Math.Max((double)(a[2] - a[0]) * (a[3] - a[1]), (double)(b[2] - b[0]) * (b[3] - b[1]));
    }
    static double Scale(IntPtr h) { try { uint d = W.GetDpiForWindow(h); return d >= 96 && d <= 384 ? d / 96.0 : 1; } catch { return 1; } }
}

// Nome da aba da frente de um painel, pelo desenho das letras (a aba da frente é branca; as outras, cinza).
static class Tabs {
    class Name { public string Id; public int W, H; public double[] P; public Name(string id, int w, int h, string b64) { Id = id; W = w; H = h; var b = Convert.FromBase64String(b64); P = new double[b.Length]; for (int i = 0; i < b.Length; i++) P[i] = b[i]; } }
    static readonly Name[] All = {
        new Name("properties", 54, 13, "HR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0eMSAdHR0dHR0dHR0dHR0dHR0lpLCwol4dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR1HiScyo1cdHR0dHR0dHR0dHR0dHR0lpGMeXalGHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR1rnCkdHR0dHR0dHR0dHR0dHR0dHR0lpGMdJaRjgJmijzSSr6hoH1Wgr62GKh5boqWaO2ufnLCwsK1pp04kfKangiV2pqSIHR0dHR0lpGMiZKg8gKVEIIuMKFmqTmucKTWdf0KoUB+BjmysVh9rnCk+p05wnC0xn3mnVB4qHR0dHR0lpLCvmVcdgI8dNqVQHSKTeGucKR1sm2+toaCnm3KcKR1rnCk+p1KPqaCgrHuMpGglHR0dHR0lpGMdHR0dgI8dNqVQHSKTeGucKR1yl2iiLB0dHWucKR1rnCk+p1GLgh0dHR0eWZ6UJh0dHR0lpGMdHR0dgI8dII2MKFmqR2ucKVCmYzenaiAqKGucKR1rnik+p05kpUQeMS4/HVSpMB0dHR0lpGMdHR0dgI8dHTuasKhoH2uwsKZoHx5bpLCrWWucKR09patlp04kfKywn0acpKVyHx0dHR0dHR0dHR0dHR0dHR0dHR0dHWucKR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHWucKR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHVRpIh0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0d"),
        new Name("controls", 75, 11, "HR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dQaWrU6WrMR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHSGReh0dHR0dHR0dHR0lpLCwsKYwhosihosgHR0dHR0dHR0dHSB7Xh0dHR0eXZyvsJYnHR0dHR0dHR0dHR0dNo4vHR0dHR0dHR0dHSGReh0dHR0dHR0dHR0lpGMdHR0hkXohkXodHR0dHR0dHR0dHSWkYx0dHR5rqV4gHi0fHR0dHR0dHR0dHR0dUKsxHR0dHR0dHR0dHSGReh0dHR0dHR0dHR0lpGMdHR2AsLCwsLCPTJukoE4eW6KwrJywsI8dHS+jZR0dHR0eaKivkDklo5avrWU+qbCwa6ORrGRUpLCaRiGRejCRpadfHR0dHR0lpLCwsI8hkXohkXovo2gebJxWql0fKSekYx0dHU6rNR0dHR1MqFQokIwppH4hdKIsUKsxJaSMKzekaCV/nC2RemegKyImHR0dHR0lpGMdHR0hkXohkXpOr6KgpamEkyIdHSWkYx0dHU6rNR0dHR14kB8dVKk3pGMdUKsxUKsxJaRjHWGeKR0/p0+Rej2llksfHR0dHR0lpGMdHR0hkXohkXpKqj0dHR19kyIdHSWkYx0dHS+lZR0dHR14kB8dVKk3pGMdUKsxUKsxJaRjHWGeKR0/p0+Reh0nc6lwHR0dHR0lpGMdHR0hkXohkXonnXwlJC1Mql0fHSWkZh0dHR5xqV4gHipOqVQokIkmpGMdUKsxUKw1JaRjHTenaCV/mSqRej8qHoKMHR0dHR0lpLCwsK1PkXohkXodTJywrW4eaKiwpTF7r4odHR0eZKKwsIofcKyvkDklpGMdUKsxLpqvZ6RjHR5fqLCaRh52q4ilpZ1OHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0d"),
        new Name("effects", 34, 11, "HR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHUrEy2PEyzYdHR0dHR0dHR0dHR0dHR0dHR0dHSfC0NDQxTWgpSKgpSAdHR0dHR0dHR0dIZNvHR0dHR0dHR0nwnYdHR0irZIirZIdHR0dHR0dHR0dHSfCdh0dHR0dHR0dJ8J2HR0dmdDQ0NDQqli4w79bHmvA0Mu50NCsjcTDox0dHSfC0NDQqiKtkiKtkjPBfB6BumXKbR8rKsJ2Q8ZhHi4dHR0nwnYdHR0irZIirZJbzsC/w8ifsCMdHSfCdiKow3wmHR0dJ8J2HR0dIq2SIq2SVslEHR0dlrAjHR0nwnYdHmm8sSgdHSfCdh0dHSKtkiKtkim7lCYmMVfKbR8dJ8J6LkYdYsg1HR0nwtDQ0M1drZIirZIdWLnQzYMefMfQxDaTz7S6wsOJHx0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0="),
        new Name("text", 27, 10, "HR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0jmLCwsLCwgh0dHR0dHR0dHR0ebHEdHR0dHR0dHR1QqzEdHR0dHR0dHR0dHR0hkXodHR0dHR0dHR1QqzEdHUybpKBQfpYmR6acsLCcKR0dHR0dHR1QqzEdL6NoHmycPJ9ykXghkXodHR0dHR0dHR1QqzEdTq+ioKWpMFyvmi0hkXodHR0dHR0dHR1QqzEdSqo9HR0dHVyvnC0hkXodHR0dHR0dHR1QqzEdJ518JSQtMaNklnsjkXwdHR0dHR0dHR1QqzEdHUycsK1wgYoiTKpQZ6+YJx0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0dHR0d"),
    };
    static double[] Fit(Name n, int w, int h) {
        if (w == n.W && h == n.H) return n.P;
        var o = new double[w * h];
        for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) {
            double fx = Math.Max(0, Math.Min(n.W - 1, (x + 0.5) * n.W / w - 0.5)), fy = Math.Max(0, Math.Min(n.H - 1, (y + 0.5) * n.H / h - 0.5));
            int x0 = (int)fx, y0 = (int)fy, x1 = Math.Min(n.W - 1, x0 + 1), y1 = Math.Min(n.H - 1, y0 + 1); double dx = fx - x0, dy = fy - y0;
            o[y * w + x] = (n.P[y0 * n.W + x0] * (1 - dx) + n.P[y0 * n.W + x1] * dx) * (1 - dy) + (n.P[y1 * n.W + x0] * (1 - dx) + n.P[y1 * n.W + x1] * dx) * dy;
        }
        return o;
    }
    public static string Front(int[] p, double sc) { int st, w = p[2] - p[0], h = Math.Min(p[3] - p[1], (int)Math.Round(26 * sc)); if (w < 40 || h < 14) return ""; var px = Macro.Shot(p[0], p[1], w, h, out st); return Read(px, st, w, h, sc); }
    public static string Read(byte[] px, int st, int w, int h, double sc) {
        var g = new double[w * h]; var lit = new int[w];
        for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) { int i = y * st + x * 3; double v = (px[i] + px[i + 1] + px[i + 2]) / 3.0; g[y * w + x] = v; if (v > 200) lit[x]++; }
        string best = ""; double bs = 0.8;
        foreach (var n in All) {
            int nw = (int)Math.Round(n.W * sc), nh = (int)Math.Round(n.H * sc), pad = (int)Math.Round(3 * sc); if (nw > w || nh > h) continue;
            double[] T = Fit(n, nw, nh); double mt = 0, vt = 0; foreach (var v in T) mt += v; mt /= T.Length; foreach (var v in T) vt += (v - mt) * (v - mt);
            int dark = 99;
            for (int c = 0; c < w; c++) {
                // só onde começa um nome branco, depois de um vão
                if (lit[c] == 0) { dark++; continue; } bool first = dark >= (int)Math.Round(4 * sc); dark = 0; if (!first) continue;
                for (int x0 = Math.Max(0, c - pad - 2); x0 <= Math.Min(w - nw, c - pad + 2); x0++) for (int y0 = 0; y0 + nh <= h; y0++) {
                    double mb = 0, vb = 0, ab = 0;
                    for (int y = 0; y < nh; y++) for (int x = 0; x < nw; x++) mb += g[(y0 + y) * w + x0 + x]; mb /= nw * nh;
                    for (int y = 0; y < nh; y++) for (int x = 0; x < nw; x++) { double d = g[(y0 + y) * w + x0 + x] - mb; vb += d * d; ab += d * (T[y * nw + x] - mt); }
                    if (vb < nw * nh * 30.0) continue;
                    double s = ab / Math.Sqrt(vt * vb); if (s > bs) { bs = s; best = n.Id; }
                }
            }
        }
        return best;
    }
}

static class Program {
    static readonly JavaScriptSerializer Json = new JavaScriptSerializer { MaxJsonLength = int.MaxValue };
    static readonly object OutLock = new object();

    static void Main() {
        try { W.SetProcessDPIAware(); } catch { }
        W.FullSpeed();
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

    public static string S(Dictionary<string, object> r, string k, string d = "") { object v; return r.TryGetValue(k, out v) && v != null ? Convert.ToString(v) : d; }
    public static int I(Dictionary<string, object> r, string k, int d = 0) { object v; return r.TryGetValue(k, out v) && v != null ? Convert.ToInt32(v) : d; }

    static Dictionary<string, object> Run(Dictionary<string, object> r) {
        var o = new Dictionary<string, object>();
        switch (S(r, "cmd")) {
            case "ping": o["pong"] = true; break;
            case "running": { var f = new List<string>(); foreach (var n in S(r, "names").Split(',')) { if (n.Length == 0) continue; try { if (Process.GetProcessesByName(n).Length > 0) f.Add(n); } catch { } } o["found"] = f.ToArray(); break; }
            case "undoGroup": HotKeys.Group(I(r, "n", 0), I(r, "ms", 120000), I(r, "redo", 0) == 1); break;
            case "hotkeys": { object l; Field.Layout(Macro.Arr(r, "fx"), Macro.Arr(r, "ec"), Macro.Arr(r, "tl"), S(r, "win")); r.TryGetValue("list", out l); HotKeys.Set(l, I(r, "on", 1) == 1); break; }
            case "tlfocus":
                // foco na timeline, sem apertar nada se ela já está em foco (apertado de novo, o Shift+3 pula para outra timeline)
                if (!Macro.At(Macro.Arr(r, "tl"))) { Guarded(r, int.MinValue, 0); Keys("shift+3"); }
                break;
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
            case "macro": Field.Reset(); Macro.Run(r, o); break; // antes: o que você clicar durante a aplicação continua valendo
            case "isText": Field.Answer(I(r, "n"), I(r, "text", 1) == 1); break;
            case "wheel": Guarded(r, I(r, "x"), I(r, "y")); Macro.WheelAt(I(r, "x"), I(r, "y"), I(r, "delta", -120)); break;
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
    public static string Guard(string hs, int x, int y) {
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
        if (W.GetForegroundWindow() == h) return true;
        // vindo de outra janela (ex.: "Aplicar agora" na janela do app), o Windows só deixa trazer o Premiere para a
        // frente se este processo mandou a última tecla: uma tecla neutra (sem função nenhuma) resolve
        for (int k = 0; k < 3; k++) {
            if (k > 0) { HotKeys.Mask(); Thread.Sleep(20); }
            IntPtr fg = W.GetForegroundWindow(); uint pid;
            uint a = W.GetWindowThreadProcessId(fg, out pid), b = W.GetCurrentThreadId();
            W.AttachThreadInput(b, a, true);
            W.SetForegroundWindow(h); W.BringWindowToTop(h);
            W.AttachThreadInput(b, a, false);
            Thread.Sleep(60);
            if (W.GetForegroundWindow() == h) return true;
        }
        return false;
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
    public static void Keys(string combo, int after = 25) {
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
            Thread.Sleep(after);
        }
    }
    public static void TypeText(string s) {
        var list = new List<W.INPUT>();
        foreach (char c in s) {
            var d = new W.INPUT { type = 1 }; d.u.ki = new W.KEYBDINPUT { wScan = c, dwFlags = 4 };
            var u = new W.INPUT { type = 1 }; u.u.ki = new W.KEYBDINPUT { wScan = c, dwFlags = 4 | 2 };
            list.Add(d); list.Add(u);
        }
        if (list.Count > 0) W.SendInput((uint)list.Count, list.ToArray(), Marshal.SizeOf(typeof(W.INPUT)));
    }
    // Backspace "de texto": chega só como caractere (sem a tecla Backspace de verdade), então só mexe em campo de texto.
    public static void TextBackspace() {
        var d = new W.INPUT { type = 1 }; d.u.ki = new W.KEYBDINPUT { wScan = 8, dwFlags = 4 };
        var u = new W.INPUT { type = 1 }; u.u.ki = new W.KEYBDINPUT { wScan = 8, dwFlags = 4 | 2 };
        W.SendInput(2, new[] { d, u }, Marshal.SizeOf(typeof(W.INPUT)));
    }
    public static void WaitKeysUp(int ms) {
        var sw = Stopwatch.StartNew();
        while (sw.ElapsedMilliseconds < ms) {
            bool any = false;
            foreach (int vk in new[] { VK_SHIFT, VK_CONTROL, VK_MENU, 0x5B, 0x5C }) if ((W.GetAsyncKeyState(vk) & 0x8000) != 0) any = true;
            if (!any) return; Thread.Sleep(10);
        }
    }

    // ---------- mouse ----------
    public static void MouseBtn(uint flag) { var i = new W.INPUT { type = 0 }; i.u.mi = new W.MOUSEINPUT { dwFlags = flag }; W.SendInput(1, new[] { i }, Marshal.SizeOf(typeof(W.INPUT))); }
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
    public static Bitmap Grab(int x, int y, int w, int h) {
        var b = new Bitmap(Math.Max(1, w), Math.Max(1, h), PixelFormat.Format24bppRgb);
        using (var g = Graphics.FromImage(b)) g.CopyFromScreen(x, y, 0, 0, new Size(w, h));
        return b;
    }
    static void Shot(int x, int y, int w, int h, string file) {
        using (var b = Grab(x, y, w, h)) b.Save(file, ImageFormat.Png);
    }
    public static byte[] Pixels(Bitmap b, out int stride) {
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

// ---------- aplicar preset numa tacada só ----------
// Tudo aqui dentro, sem idas e voltas com o app e sem pausas fixas: cada passo olha a tela a cada ~10 ms e
// segue assim que o Premiere respondeu. A posição dos painéis vem guardada da vez anterior e só é procurada
// de novo se o layout mudou. Toda tecla e todo clique passam pela trava (Program.Guard).
// Clipes selecionados na timeline: o Premiere desenha um contorno branco em volta. Procura pares de traços
// brancos longos e paralelos (topo e base do mesmo clipe). Texto de nome de clipe nunca forma traço contínuo.
static class SelFind {
    static bool Wh(byte[] p, int i) { int B = p[i], G = p[i + 1], R = p[i + 2]; int mx = Math.Max(B, Math.Max(G, R)), mn = Math.Min(B, Math.Min(G, R)); return mn >= 205 && mx - mn < 30; }
    // devolve retângulos {x1, y1, x2, y2} relativos à imagem, de cima para baixo
    public static List<int[]> Rects(byte[] p, int st, int w, int h, double sc) {
        int minRun = Math.Max(26, (int)Math.Round(22 * sc));
        var lines = new List<int[]>(); // y, x1, x2, espessura
        for (int y = 0; y < h; y++) {
            int x = 0;
            while (x < w) {
                if (!Wh(p, y * st + x * 3)) { x++; continue; }
                int x0 = x; while (x < w && Wh(p, y * st + x * 3)) x++;
                if (x - x0 >= minRun) {
                    bool merged = false;
                    foreach (var L in lines) if (y - (L[0] + L[3]) <= 1 && Math.Abs(L[1] - x0) <= 3 && Math.Abs(L[2] - (x - 1)) <= 3) { L[3]++; merged = true; break; }
                    if (!merged) lines.Add(new[] { y, x0, x - 1, 1 });
                }
            }
        }
        var outR = new List<int[]>();
        int minH = (int)Math.Round(8 * sc), maxH = (int)Math.Round(160 * sc);
        for (int i = 0; i < lines.Count; i++) {
            var a = lines[i]; if (a[3] > 4) continue;
            for (int j = i + 1; j < lines.Count; j++) {
                var b = lines[j]; if (b[3] > 4) continue;
                int hh = b[0] - a[0];
                if (hh < minH || hh > maxH) continue;
                if (Math.Abs(a[1] - b[1]) > 4 || Math.Abs(a[2] - b[2]) > 4) continue;
                // por dentro não pode ser branco (senão é uma área clara, não um contorno)
                int inside = 0, tot = 0; int my = (a[0] + b[0]) / 2;
                for (int xx = a[1] + 4; xx < a[2] - 4; xx += 3) { tot++; if (Wh(p, my * st + xx * 3)) inside++; }
                if (tot == 0 || inside * 3 > tot) continue;
                outR.Add(new[] { Math.Max(a[1], b[1]), a[0], Math.Min(a[2], b[2]), b[0] + b[3] - 1 });
                break;
            }
        }
        // sem repetidos (a mesma caixa achada duas vezes)
        var res = new List<int[]>();
        foreach (var r in outR) { bool dup = false; foreach (var q in res) if (Math.Abs(q[0] - r[0]) < 6 && Math.Abs(q[1] - r[1]) < 6) dup = true; if (!dup) res.Add(r); }
        res.Sort((m, n) => m[1] != n[1] ? m[1].CompareTo(n[1]) : (n[2] - n[0]).CompareTo(m[2] - m[0]));
        return res;
    }
}

static class Macro {
    class Stop : Exception { public string Stage; public Stop(string stage, string msg) : base(msg) { Stage = stage; } }
    static Stopwatch T; static List<object> Steps; static string Hw;
    static void St(string s) { Steps.Add(s + " " + T.ElapsedMilliseconds); }
    static void Chk(string why, string stage) { if (why != null) throw new Stop(stage, "PAROU: " + why); }
    static void G(string stage) { Chk(Program.Guard(Hw, int.MinValue, 0), stage); }
    static void GP(int x, int y, string stage) { Chk(Program.Guard(Hw, x, y), stage); }

    static byte[] Px(int x, int y, int w, int h, out int st) { using (var b = Program.Grab(x, y, Math.Max(1, w), Math.Max(1, h))) return Program.Pixels(b, out st); }
    static bool Blue(byte[] p, int i) { int B = p[i], G = p[i + 1], R = p[i + 2]; return B > 170 && B - R > 90 && G > 70 && G < 200; }
    public static int[] Arr(Dictionary<string, object> r, string k) {
        object v; if (!r.TryGetValue(k, out v) || v == null) return null;
        var a = v as System.Collections.ArrayList; if (a == null || a.Count != 4) return null;
        var o = new int[4]; for (int i = 0; i < 4; i++) o[i] = Convert.ToInt32(a[i]); return o;
    }
    static double D(Dictionary<string, object> r, string k, double d) { object v; return r.TryGetValue(k, out v) && v != null ? Convert.ToDouble(v, System.Globalization.CultureInfo.InvariantCulture) : d; }
    static bool Same(int[] a, int[] b) { if (a == null || b == null) return false; for (int i = 0; i < 4; i++) if (Math.Abs(a[i] - b[i]) > 6) return false; return true; }

    // só olham a tela (usados por Field e Tabs)
    public static byte[] Shot(int x, int y, int w, int h, out int st) { return Px(x, y, w, h, out st); }
    // o painel está em foco? Basta a borda de cima ou a de baixo (um aviso do Premiere pode cobrir uma delas)
    public static bool At(int[] p) { return p != null && (EdgeAt(p[0], p[2], p[1] - 3) || EdgeAt(p[0], p[2], p[3] + 3)); }
    public static bool Lit(int[] p) { return BorderAt(p); }
    public static int[] Front(W.RECT r) { return FindPanel(r); }

    // painel em foco: a borda azul (dois traços horizontais longos alinhados)
    static int[] FindPanel(W.RECT wr) { int sb; var pb = Px(wr.L, wr.T, wr.R - wr.L, wr.B - wr.T, out sb); return FindPanelIn(pb, sb, wr); }
    static int[] FindPanelIn(byte[] pb, int sb, W.RECT wr) {
        int W0 = wr.R - wr.L, H0 = wr.B - wr.T;
        var segs = new List<int[]>();
        for (int y = 0; y < H0; y++) {
            int run = 0, start = 0;
            for (int x = 0; x <= W0; x++) {
                bool b = x < W0 && Blue(pb, y * sb + x * 3);
                if (b) { if (run == 0) start = x; run++; } else { if (run >= 120) segs.Add(new[] { y, start, start + run - 1 }); run = 0; }
            }
        }
        int[] best = null; int bestH = 0;
        for (int i = 0; i < segs.Count; i++) for (int j = i + 1; j < segs.Count; j++) {
            var s1 = segs[i]; var s2 = segs[j];
            if (Math.Abs(s1[1] - s2[1]) <= 4 && Math.Abs(s1[2] - s2[2]) <= 4 && s2[0] - s1[0] > 60 && s2[0] - s1[0] > bestH) { bestH = s2[0] - s1[0]; best = new[] { s1[1], s1[0], s1[2], s2[0] }; }
        }
        if (best == null) return null;
        return new[] { best[0] + 3 + wr.L, best[1] + 3 + wr.T, best[2] - 3 + wr.L, best[3] - 3 + wr.T };
    }
    // a borda azul está onde o painel guardado fica? (confere só uma faixa fininha em cima)
    // a borda azul está exatamente onde o painel guardado fica? (em cima e embaixo, e termina nas pontas certas)
    static bool EdgeAt(int x0, int x1, int yc) {
        int x = x0 - 18, y = yc - 4, w = x1 - x0 + 36, h = 9, st;
        var px = Px(x, y, w, h, out st);
        for (int yy = 0; yy < h; yy++) {
            int n = 0, outL = 0, outR = 0;
            for (int xx = 0; xx < w; xx++) {
                if (!Blue(px, yy * st + xx * 3)) continue;
                int ax = x + xx;
                if (ax >= x0 && ax <= x1) n++; else if (ax < x0 - 8) outL++; else if (ax > x1 + 8) outR++;
            }
            if (n >= (x1 - x0) * 0.8 && outL < 3 && outR < 3) return true;
        }
        return false;
    }
    static bool BorderAt(int[] p) { return EdgeAt(p[0], p[2], p[1] - 3) && EdgeAt(p[0], p[2], p[3] + 3); }
    static bool WaitBorder(int[] p, int ms) {
        var t = Stopwatch.StartNew();
        do { if (BorderAt(p)) return true; Thread.Sleep(8); } while (t.ElapsedMilliseconds < ms);
        return false;
    }
    // depois de apertar a tecla do painel: espera a borda azul no lugar guardado; se ela acender em OUTRO lugar
    // (o layout mudou), desiste na hora e devolve onde o painel está agora
    static byte[] Full0; static int Fst0; static W.RECT Wr0; static int[] Pre0; static bool PreDone;
    static bool WaitKeyBorder(int[] p, int ms, int[] skip, out int[] moved) {
        moved = null; var t = Stopwatch.StartNew(); int[] prev = null; int n = 0;
        while (true) {
            if (BorderAt(p)) return true;
            if (t.ElapsedMilliseconds >= ms) return false;
            Thread.Sleep(6);
            if (t.ElapsedMilliseconds > 24 && (++n % 3) == 0) {
                if (!PreDone) { Pre0 = Full0 == null ? null : FindPanelIn(Full0, Fst0, Wr0); PreDone = true; }
                var q = FindPanel(Wr0);
                if (q != null && !Same(q, p) && !Same(q, Pre0) && !Same(q, skip)) { if (prev != null && Same(prev, q)) { moved = q; return false; } prev = q; }
                else prev = null;
            }
        }
    }
    // caixa de busca do Effects pelo desenho: a faixa escura e lisa (fundo do campo) logo abaixo das abas.
    // Devolve a altura do meio dela (a partir do topo do painel) ou -1.
    static int FieldY(int[] fx, int sxo, double sc) {
        int x = fx[0] + (int)Math.Round(sxo * sc), y0 = fx[1] + (int)Math.Round(18 * sc), h = (int)Math.Round(80 * sc), w = (int)Math.Round(100 * sc), st;
        if (x + w > fx[2] - 2) w = fx[2] - 2 - x; if (w < 20 || y0 + h > fx[3]) return -1;
        var px = Px(x, y0, w, h, out st);
        var L = new int[h]; var flat = new bool[h];
        for (int y = 0; y < h; y++) {
            var v = new int[5]; for (int k = 0; k < 5; k++) { int i = y * st + (k * (w - 1) / 4) * 3; v[k] = (px[i] + px[i + 1] + px[i + 2]) / 3; }
            Array.Sort(v); L[y] = v[2]; int ok = 0; foreach (var q in v) if (Math.Abs(q - v[2]) <= 4) ok++; flat[y] = ok >= 4;
        }
        // de todas as faixas lisas com o tamanho de um campo, cercadas por algo mais claro em cima E embaixo
        // (a borda do campo e o fundo do painel), fica a mais escura: é o fundo do campo de busca
        int minL = (int)Math.Round(10 * sc), maxL = (int)Math.Round(36 * sc), best = -1, bestL = 999;
        for (int y = 1; y < h; ) {
            if (!flat[y]) { y++; continue; }
            int e = y; while (e + 1 < h && flat[e + 1] && Math.Abs(L[e + 1] - L[y]) <= 3) e++;
            int len = e - y + 1;
            if (len >= minL && len <= maxL && e + 1 < h) {
                int above = 0, below = 0;
                for (int k = Math.Max(0, y - 4); k < y; k++) above = Math.Max(above, L[k]);
                for (int k = e + 1; k < Math.Min(h, e + 5); k++) below = Math.Max(below, L[k]);
                if (above - L[y] >= 8 && below - L[y] >= 8 && L[y] < bestL) { bestL = L[y]; best = y0 - fx[1] + (y + e) / 2; }
            }
            y = e + 1;
        }
        return best;
    }
    // a agulha: uma linha azul de pé, que só a timeline tem (o painel de projeto, largo e embaixo, não tem)
    static bool Playhead(byte[] p, int st, W.RECT wr, int[] r) {
        int h = r[3] - r[1];
        for (int x = r[0] - wr.L + 8; x < r[2] - wr.L - 8; x++) { int n = 0; for (int y = r[1] - wr.T; y < r[3] - wr.T; y += 2) if (Blue(p, y * st + x * 3)) n++; if (n * 2 >= h * 0.35) return true; }
        return false;
    }
    // aperta a tecla do painel e espera a borda azul mudar para ele (ou ficar, se ele já estava em foco)
    static int[] KeyPanel(string combo, W.RECT wr, int[] notThis, string stage) {
        var pre = FindPanel(wr);
        PanelKey(combo, stage);
        var t = Stopwatch.StartNew(); int[] prev = null;
        while (t.ElapsedMilliseconds < 700) {
            Thread.Sleep(12);
            var p = FindPanel(wr);
            if (p == null || (notThis != null && Same(p, notThis))) { prev = null; continue; }
            if (Same(p, pre) && t.ElapsedMilliseconds < 260) continue; // ainda é o painel de antes
            if (prev != null && Same(prev, p)) return p;
            prev = p;
        }
        return null;
    }

    // fileira de abas de uma moldura (o topo do painel)
    static int[] Strip(int[] p, double sc) { return new[] { p[0], p[1], p[2] - p[0], Math.Min(p[3] - p[1], (int)Math.Round(26 * sc)) }; }
    static byte[] Cut(byte[] full, int fst, W.RECT wr, int[] r, out int st) {
        st = ((r[2] * 3) + 3) & ~3; var o = new byte[st * r[3]];
        for (int y = 0; y < r[3]; y++) { int sy = r[1] - wr.T + y; if (sy < 0 || sy * fst >= full.Length) continue; for (int x = 0; x < r[2]; x++) { int sx = r[0] - wr.L + x; int i = sy * fst + sx * 3, j = y * st + x * 3; if (sx < 0 || i + 2 >= full.Length) continue; o[j] = full[i]; o[j + 1] = full[i + 1]; o[j + 2] = full[i + 2]; } }
        return o;
    }
    static int Diff(byte[] a, byte[] b, int st, int w, int h, int thr) {
        int n = 0; for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) { int i = y * st + x * 3; int A = (a[i] + a[i + 1] + a[i + 2]) / 3, B = (b[i] + b[i + 1] + b[i + 2]) / 3; if (Math.Abs(A - B) > thr) n++; }
        return n;
    }
    // linhas de texto da lista (cada linha = uma faixa de pixels claros)
    static List<int[]> Bands(byte[] p, int st, int w, int h, int ox, int oy) {
        long bg = 0; int cnt = 0;
        for (int y = 0; y < h; y += 4) for (int x = 0; x < w; x += 4) { int i = y * st + x * 3; bg += (p[i] + p[i + 1] + p[i + 2]) / 3; cnt++; }
        int bgv = cnt > 0 ? (int)(bg / cnt) : 40;
        var bands = new List<int[]>(); int b0 = -1, minX = int.MaxValue, maxX = -1;
        for (int y = 0; y <= h; y++) {
            int lit = 0, lx = int.MaxValue, rx = -1;
            if (y < h) for (int x = 0; x < w; x++) { int i = y * st + x * 3; int L = (p[i] + p[i + 1] + p[i + 2]) / 3; if (L > bgv + 70) { lit++; if (x < lx) lx = x; if (x > rx) rx = x; } }
            if (lit > 2) { if (b0 < 0) { b0 = y; minX = lx; maxX = rx; } minX = Math.Min(minX, lx); maxX = Math.Max(maxX, rx); }
            else if (b0 >= 0) { if (y - b0 >= 4) bands.Add(new[] { b0 + oy, y - 1 + oy, (b0 + y - 1) / 2 + oy, minX + ox, maxX + ox }); b0 = -1; }
        }
        return bands;
    }

    // colunas com pixels claros entre as linhas y0..y1 de uma foto: trechos [início, fim]
    static List<int[]> Segs(byte[] p, int st, int w, int y0, int y1, int thr) {
        var s = new List<int[]>(); int a = -1;
        for (int x = 0; x <= w; x++) {
            bool lit = false;
            if (x < w) for (int y = y0; y <= y1 && !lit; y++) { int i = y * st + x * 3; if ((p[i] + p[i + 1] + p[i + 2]) / 3 > thr) lit = true; }
            if (lit && a < 0) a = x;
            if (!lit && a >= 0) { s.Add(new[] { a, x - 1 }); a = -1; }
        }
        return s;
    }
    static int Bgv(byte[] p, int st, int w, int h) {
        long bg = 0; int cnt = 0;
        for (int y = 0; y < h; y += 2) for (int x = 0; x < w; x += 2) { int i = y * st + x * 3; bg += (p[i] + p[i + 1] + p[i + 2]) / 3; cnt++; }
        return cnt > 0 ? (int)(bg / cnt) : 40;
    }
    // largura do texto digitado na busca: o maior grupo de letras (a lupa e o "x" de limpar ficam separados).
    // Só o meio do campo: a borda azul do campo em foco (em cima e embaixo) não entra na conta.
    static int FieldTextW(byte[] p, int st, int w, int h, double sc) {
        var s = Segs(p, st, w, h / 4, Math.Max(h / 4, h * 3 / 4), Bgv(p, st, w, h) + 70);
        int gap = (int)Math.Round(7 * sc), best = 0, a = -1, e = -1;
        foreach (var g in s) {
            if (a >= 0 && g[0] - e - 1 <= gap) e = g[1];
            else { if (a >= 0) best = Math.Max(best, e - a + 1); a = g[0]; e = g[1]; }
        }
        if (a >= 0) best = Math.Max(best, e - a + 1);
        return best;
    }
    // largura do texto de uma linha da lista, sem o ícone da frente (o texto começa depois de um vão de 4 px)
    static int RowTextW(byte[] p, int st, int w, int h, int[] band, int ox, int oy, double sc) {
        int y0 = Math.Max(0, band[0] - oy), y1 = Math.Min(h - 1, band[1] - oy), x0 = band[3] - ox, x1 = band[4] - ox;
        if (y1 < y0) return 0;
        int bgv; { long bg = 0; int cnt = 0; for (int y = 0; y < h; y += 4) for (int x = 0; x < w; x += 4) { int i = y * st + x * 3; bg += (p[i] + p[i + 1] + p[i + 2]) / 3; cnt++; } bgv = cnt > 0 ? (int)(bg / cnt) : 40; }
        var s = Segs(p, st, w, y0, y1, bgv + 70);
        int from = x0 + (int)Math.Round(12 * sc), gap = (int)Math.Round(4 * sc), prevEnd = -1000;
        foreach (var g in s) {
            if (g[0] >= from && g[0] - prevEnd - 1 >= gap) return x1 - g[0] + 1;
            prevEnd = g[1];
        }
        return 0;
    }

    // cursor de texto do Windows na janela do Premiere (o Premiere cria um quando um campo está em foco)
    static uint Tid; 
    static bool CaretAt(out int cx, out int cy) {
        cx = cy = -1;
        var gi = new W.GUITHREADINFO(); gi.cbSize = Marshal.SizeOf(typeof(W.GUITHREADINFO));
        if (!W.GetGUIThreadInfo(Tid, ref gi)) return false;
        if (gi.hwndCaret == IntPtr.Zero) return (gi.flags & 1) != 0;
        var p = new W.POINT { X = gi.rcCaret.L, Y = gi.rcCaret.T }; W.ClientToScreen(gi.hwndCaret, ref p);
        cx = p.X; cy = p.Y + Math.Max(1, (gi.rcCaret.B - gi.rcCaret.T) / 2); return true;
    }
    static bool Caret() { int x, y; return CaretAt(out x, out y); }
    static bool CaretIn(int[] R) { int x, y; if (!CaretAt(out x, out y)) return false; return x >= R[0] - 4 && x <= R[0] + R[2] + 4 && y >= R[1] - 6 && y <= R[1] + R[3] + 6; }
    // tecla de painel (Shift+número) só sem campo de texto em foco; senão ela vira "%", "&", "#" dentro do campo
    static void PanelKey(string combo, string stage) {
        G(stage);
        if (Caret()) throw new Stop(stage, "PAROU: tem um campo de texto do Premiere em foco");
        Program.Keys(combo, 4); // quem chama já espera a borda azul do painel
    }
    // sai de um campo de texto (Esc) antes de começar; confere que saiu
    static void LeaveField(string stage) {
        if (!Caret()) return;
        G(stage); Program.Keys("esc");
        var t = Stopwatch.StartNew(); while (Caret() && t.ElapsedMilliseconds < 200) Thread.Sleep(5);
        if (Caret()) throw new Stop(stage, "PAROU: não consegui sair do campo de texto do Premiere");
        St("saiu do campo");
    }
    // clica na busca e confere pelo cursor de texto que o foco está DENTRO dela
    static bool FocusField(int sx, int sy, int[] R, int sc4, string stage) {
        if (CaretIn(R)) return true;
        GP(sx, sy, stage);
        W.SetCursorPos(sx, sy); Thread.Sleep(4);
        GP(sx, sy, stage);
        Program.MouseBtn(0x02); Program.MouseBtn(0x04);
        var t = Stopwatch.StartNew();
        while (t.ElapsedMilliseconds < 110) { if (CaretIn(R)) return true; Thread.Sleep(3); }
        return false;
    }
    // aba da frente de uma moldura: o nome dela é branco (as outras são cinza). Guarda o "desenho" do nome,
    // porque a fileira de abas rola quando não cabe e a aba muda de lugar.
    class Tab { public bool[] M; public int W, H, X, Cy; public int[] S; public double[] G, Row; public int GX, GY, GW, GH; } // Row: a fileira inteira em cinza. // G: o nome inteiro em tons de cinza
    // o desenho da aba do Effects e do Effect Controls quando estão na frente (guardado enquanto o ajudante roda)
    static Tab FxTpl, EcTpl;
    static bool SameTab(Tab a, Tab b) {
        if (a == null || b == null || Math.Abs(a.X - b.X) > 4 || Math.Abs(a.W - b.W) > 3 || a.H != b.H) return false;
        int w = Math.Min(a.W, b.W), both = 0, any = 0;
        for (int y = 0; y < a.H; y++) for (int x = 0; x < w; x++) { bool p = a.M[y * a.W + x], q = b.M[y * b.W + x]; if (p && q) both++; if (p || q) any++; }
        return any > 0 && (double)both / any > 0.8;
    }
    static Tab NowTab(int[] p, double sc) { int st; var S = Strip(p, sc); return ActiveTab(Px(S[0], S[1], S[2], S[3], out st), st, S, sc); }
    static bool[] TextMask(byte[] px, int st, int w, int h) {
        long bg = 0; for (int y = 0; y < h; y++) for (int x = 0; x < w; x += 2) { int i = y * st + x * 3; bg += (px[i] + px[i + 1] + px[i + 2]) / 3; }
        int b = (int)(bg / Math.Max(1, h * ((w + 1) / 2)));
        var m = new bool[w * h];
        for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) { int i = y * st + x * 3; m[y * w + x] = (px[i] + px[i + 1] + px[i + 2]) / 3 > b + 45; }
        return m;
    }
    static Tab ActiveTab(byte[] px, int st, int[] S, double sc) {
        int w = S[2], h = S[3]; var col = new int[w]; var under = new bool[h]; var all = TextMask(px, st, w, h);
        for (int y = 0; y < h; y++) {
            // o sublinhado da aba da frente não é letra (ele emendaria o nome com o "×" e o menu)
            int run = 0; for (int x = 0; x < w && !under[y]; x++) { if (all[y * w + x]) { if (++run > 24 * sc) under[y] = true; } else run = 0; }
            if (!under[y]) for (int x = 0; x < w; x++) { int i = y * st + x * 3; if ((px[i] + px[i + 1] + px[i + 2]) / 3 > 200) col[x]++; }
        }
        int gap = (int)Math.Round(14 * sc), c0 = -1, last = -100, n = 0, bx0 = -1, bx1 = -1, bn = 0;
        for (int x = 0; x <= w; x++) {
            if (x < w && col[x] > 0) { if (c0 < 0 || x - last > gap) { if (c0 >= 0 && n > bn) { bn = n; bx0 = c0; bx1 = last; } c0 = x; n = 0; } n += col[x]; last = x; }
        }
        if (c0 >= 0 && n > bn) { bn = n; bx0 = c0; bx1 = last; }
        if (bx0 < 0 || bn < 15) return null;
        int tw = Math.Max((int)Math.Round(20 * sc), Math.Min(bx1 - bx0 + 1 - (int)Math.Round(16 * sc), (int)Math.Round(70 * sc)));
        tw = Math.Min(tw, w - bx0);
        var t = new Tab { W = tw, H = h, X = bx0, S = S, M = new bool[tw * h], Row = Grey(px, st, w, h) };
        long ys = 0; int yc = 0;
        for (int y = 0; y < h; y++) for (int x = 0; x < tw; x++) { bool v = all[y * w + bx0 + x]; t.M[y * tw + x] = v; if (v) { ys += y; yc++; } }
        t.Cy = yc > 0 ? (int)(ys / yc) : h / 2;
        // o nome inteiro (sem o menu do fim), para achar a aba de novo sem confundir nomes parecidos
        // letras finas passam de 130; entre letras o vão é pequeno, e entre o nome e o "×" ou o menu é de uns 10 px
        int gs = bx0, ge = bx0 + 1, y0 = h, y1 = -1, far = (int)Math.Round(8 * sc), bw = -1;
        // o pedaço com mais letra (o menu são 3 tracinhos: toda coluna dele tem até 3 pontos por tamanho de tela)
        for (int x = bx0, a = -1, sum = 0, mx = 0, l0 = -100; x <= bx1 + 1; x++) {
            bool on = x <= bx1 && col[x] > 0;
            if (a >= 0 && (x > bx1 || on && x - l0 >= far)) { if (mx > 3 * sc + 0.5 && sum > bw) { bw = sum; gs = a; ge = l0 + 1; } a = -1; }
            if (on) { if (a < 0) { a = x; sum = 0; mx = 0; } sum += col[x]; mx = Math.Max(mx, col[x]); l0 = x; }
        }
        Func<int, bool> ink = (x) => { for (int y = 0; y < h; y++) { if (under[y]) continue; int i = y * st + x * 3; if ((px[i] + px[i + 1] + px[i + 2]) / 3 > 130) return true; } return false; };
        for (int x = gs - 1; x >= 0 && gs - x < far; x--) if (ink(x)) gs = x;
        for (int x = ge; x < w && x - ge < far; x++) if (ink(x)) ge = x + 1;
        gs = Math.Max(0, gs - 1); ge = Math.Min(w, ge + 1);
        // as linhas do nome ficam juntas; um resto de sublinhado vem separado, mais embaixo
        for (int y = 0; y < h; y++) { if (under[y]) continue; if (y1 > y0 + 4 * sc && y - y1 > 4 * sc) break; for (int x = gs; x < ge; x++) if (all[y * w + x]) { if (y < y0) y0 = y; if (y > y1) y1 = y; break; } }
        if (y1 > y0) {
            y0 = Math.Max(0, y0 - 1); if (y1 + 1 < h && !under[y1 + 1]) y1++;
            t.GX = gs; t.GY = y0; t.GW = ge - gs; t.GH = y1 - y0 + 1; t.G = new double[t.GW * t.GH];
            for (int y = 0; y < t.GH; y++) for (int x = 0; x < t.GW; x++) { int i = (y0 + y) * st + (gs + x) * 3; t.G[y * t.GW + x] = (px[i] + px[i + 1] + px[i + 2]) / 3.0; }
        }
        // tira o sublinhado da aba ativa (linha quase cheia), que a aba inativa não tem
        for (int y = 0; y < h; y++) { int c = 0; for (int x = 0; x < tw; x++) if (t.M[y * tw + x]) c++; if (c > tw * 7 / 10) for (int x = 0; x < tw; x++) t.M[y * tw + x] = false; }
        return t;
    }
    public static void WheelAt(int x, int y, int delta) { Wheel(x, y, delta); }
    static void Wheel(int x, int y, int delta) {
        W.SetCursorPos(x, y); Thread.Sleep(2);
        var i = new W.INPUT { type = 0 }; i.u.mi = new W.MOUSEINPUT { dwFlags = 0x0800, mouseData = unchecked((uint)delta) };
        W.SendInput(1, new[] { i }, Marshal.SizeOf(typeof(W.INPUT)));
    }
    // acha a aba guardada na fileira de agora (pelo desenho do nome) e clica nela;
    // se a fileira rolou e a aba sumiu, rola as abas com a rodinha até ela aparecer
    // põe de volta na frente a aba que estava lá. false = não deu (o painel de antes ficou atrás)
    static bool ClickTab(Tab t, double sc, string label, Dictionary<string, object> o) {
        if (t == null) return false;
        if (IsFront(t, sc)) return true; // ela nunca saiu da frente
        if (TryClickTab(t, sc, label, o)) return true; // quem chama confere no fim, sem segurar os próximos cliques
        // ela está fora da parte visível da fileira. A rodinha em cima das abas passa para a aba vizinha (e a fileira anda junto):
        // vai para a direita até ela aparecer; se chegar na ponta, volta para a esquerda
        var lim = Stopwatch.StartNew(); int dir = -120, ends = 0, still = 0, n = 0; int[] p = { t.S[0], t.S[1], t.S[0] + t.S[2], t.S[1] + t.S[3] }; int wx = t.S[0] + t.S[2] / 2, wy = t.S[1] + t.Cy;
        var cur = NowTab(p, sc);
        while (lim.ElapsedMilliseconds < 2500 && ends < 2) {
            if (Program.Guard(Hw, wx, wy) != null) return false;
            Wheel(wx, wy, dir); n++;
            var w = Stopwatch.StartNew(); Tab now = cur; bool moved = false;
            while (w.ElapsedMilliseconds < 300 && !moved) { Thread.Sleep(8); now = NowTab(p, sc); moved = now != null && (cur == null || !SameName(now, cur)); }
            if (!moved) { if (++still >= 2) { ends++; still = 0; dir = -dir; } continue; } // parada 2 vezes seguidas: é a ponta (uma só pode ser o Premiere ocupado)
            still = 0; cur = now; o["wheel_" + label] = n;
            if (SameName(now, t)) { St(label + ": aba de volta pela rodinha (" + n + ")"); return true; }
            if (TryClickTab(t, sc, label, o)) return true;
        }
        St(label + ": aba não está visível"); return false;
    }
    // confere que é ela mesma que ficou na frente
    static bool WaitFront(Tab t, double sc, string label) {
        var w = Stopwatch.StartNew(); while (w.ElapsedMilliseconds < 250) { if (IsFront(t, sc)) return true; Thread.Sleep(8); }
        St(label + ": cliquei na aba, mas ela não ficou na frente"); return false;
    }
    // parecença entre o nome guardado e um ponto da fileira: 1 = igual. Compara o desenho, não o brilho (a aba da frente é branca; as outras, cinza)
    static double Like(double[] g, int w, int h, Tab t, int x0, int dy, int a, int b, int ys = 1) {
        int n = (b - a) * ((t.GH + ys - 1) / ys); double mt = 0, mg = 0, vt = 0, vg = 0, c = 0;
        for (int y = 0; y < t.GH; y += ys) for (int x = a; x < b; x++) { int gy = t.GY + dy + y, gx = x0 + x; if (gy < 0 || gy >= h || gx < 0 || gx >= w) return 0; mt += t.G[y * t.GW + x]; mg += g[gy * w + gx]; }
        mt /= n; mg /= n;
        for (int y = 0; y < t.GH; y += ys) for (int x = a; x < b; x++) { double p = t.G[y * t.GW + x] - mt, q = g[(t.GY + dy + y) * w + x0 + x] - mg; vt += p * p; vg += q * q; c += p * q; }
        return vt < n * 30.0 || vg < n * 30.0 ? 0 : c / Math.Sqrt(vt * vg);
    }
    static double[] Grey(byte[] px, int st, int w, int h) { var g = new double[w * h]; for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) { int i = y * st + x * 3; g[y * w + x] = (px[i] + px[i + 1] + px[i + 2]) / 3.0; } return g; }
    // onde está o nome da aba guardada na fileira de agora: { início, pedaço usado de, até } ou null. Nomes quase iguais: fica o mais perto de onde ela estava
    static int[] FindTab(Tab t, double[] g, int w, int h, double sc, out double score) {
        score = 0; if (t == null || t.G == null) return null;
        int min = (int)Math.Round(20 * sc), a1 = (int)Math.Round(17 * sc), a2 = (int)Math.Round(33 * sc);
        // o nome inteiro; sem o "×" e o quadradinho que só a aba da frente das timelines tem; só o começo (aba cortada na ponta da fileira)
        var parts = new List<int[]> { new[] { 0, t.GW } };
        if (t.GW - a1 >= min) parts.Add(new[] { a1, t.GW }); if (t.GW - a2 >= min) parts.Add(new[] { a2, t.GW });
        if (t.GW * 6 / 10 >= 2 * min) parts.Add(new[] { 0, t.GW * 6 / 10 });
        // em 100% o desenho é idêntico (1,00), então só aceita quase igual: "v1" nunca vira "v2". Em outras escalas as letras mudam um pouco
        bool exact = Math.Abs(sc - 1) < 0.01; double need = exact ? 0.95 : 0.8, tie = exact ? 0.01 : 0.08, best = 0; int[] r = null;
        // o mais comum: a aba continua no mesmo lugar
        { double m = 0; int at = 0; for (int x0 = t.GX - 2; x0 <= t.GX + 2; x0++) for (int dy = -1; dy <= 1; dy++) { double q = Like(g, w, h, t, x0, dy, 0, t.GW); if (q > m) { m = q; at = x0; } } if (m >= 0.97) { score = m; return new[] { at, 0, t.GW }; } }
        foreach (var p in parts) {
            var hits = new List<double[]>(); double top = 0;
            for (int x0 = -p[0]; x0 + p[1] <= w; x0++) { if (Like(g, w, h, t, x0, 0, p[0], p[1], 5) < 0.25) continue; /* olhada rápida em 1 de cada 5 linhas */ double m = Like(g, w, h, t, x0, 0, p[0], p[1]); if (m > 0.4 && m < 0.95) for (int dy = -1; dy <= 1; dy += 2) m = Math.Max(m, Like(g, w, h, t, x0, dy, p[0], p[1])); if (m >= need) hits.Add(new[] { m, x0 }); top = Math.Max(top, m); }
            score = Math.Max(score, top); if (hits.Count == 0 || top <= best + 0.01) continue;
            best = top; double[] b = null; foreach (var c in hits) if (c[0] >= top - tie && (b == null || Math.Abs(c[1] - t.GX) < Math.Abs(b[1] - t.GX))) b = c;
            r = new[] { (int)b[1], p[0], p[1] };
            if (best >= 0.97) break;
        }
        return r;
    }
    static bool IsFront(Tab t, double sc) { return SameName(NowTab(new[] { t.S[0], t.S[1], t.S[0] + t.S[2], t.S[1] + t.S[3] }, sc), t); }
    // mesmo nome, mesmo que a aba tenha andado na fileira
    static bool SameName(Tab n, Tab t) {
        if (t == null || n == null || n.G == null || t.G == null || Math.Abs(n.GW - t.GW) > 4) return false;
        return NameLike(n, t) >= 0.95;
    }
    static double NameLike(Tab n, Tab t) {
        double m = 0; // o recorte pode variar 1 ou 2 pontos conforme o brilho, então compara com a fileira em volta
        for (int dx = -3; dx <= 3; dx++) for (int dy = -1; dy <= 1; dy++) m = Math.Max(m, Like(n.Row, n.S[2], n.S[3], t, n.GX + dx, dy, 0, t.GW));
        return m;
    }
    static bool TryClickTab(Tab t, double sc, string label, Dictionary<string, object> o) {
        int st; var now = Px(t.S[0], t.S[1], t.S[2], t.S[3], out st); double score;
        var f = FindTab(t, Grey(now, st, t.S[2], t.S[3]), t.S[2], t.S[3], sc, out score);
        o["tabScore_" + label] = Math.Round(score, 2);
        if (f == null) return false;
        // no meio do nome: longe do "×" de fechar (antes do nome) e do menu (depois)
        int cx = t.S[0] + f[0] + (f[1] + f[2]) / 2, cy = t.S[1] + t.Cy;
        if (Program.Guard(Hw, cx, cy) != null) return false;
        W.SetCursorPos(cx, cy); Thread.Sleep(3); Program.MouseBtn(0x02); Program.MouseBtn(0x04);
        o["tab_" + label] = new[] { cx, cy }; St(label + ": aba de volta");
        return true;
    }
    static int[] FieldRect(int[] fx, int sx, int sy, double sc) {
        int h = (int)Math.Round(13 * sc);
        int x0 = Math.Max(fx[0] + 2, sx - (int)Math.Round(50 * sc)), x1 = Math.Min(fx[2] - 2, sx + (int)Math.Round(260 * sc));
        int y0 = Math.Max(fx[1] + 1, sy - h);
        return new[] { x0, y0, Math.Max(10, x1 - x0), Math.Min(2 * h, fx[3] - sy + h) };
    }

    // mouse por SendInput (coordenadas absolutas): o Premiere vê movimento de verdade durante o arrasto
    static void MoveAbs(int x, int y) {
        int vx = W.GetSystemMetrics(76), vy = W.GetSystemMetrics(77), vw = W.GetSystemMetrics(78), vh = W.GetSystemMetrics(79);
        var i = new W.INPUT { type = 0 };
        i.u.mi = new W.MOUSEINPUT { dx = (int)(((long)(x - vx) * 65535 + (vw - 1) / 2) / Math.Max(1, vw - 1)), dy = (int)(((long)(y - vy) * 65535 + (vh - 1) / 2) / Math.Max(1, vh - 1)), dwFlags = 0x0001 | 0x8000 | 0x4000 };
        W.SendInput(1, new[] { i }, Marshal.SizeOf(typeof(W.INPUT)));
    }
    static int DragHold = 16, DragStep = 8, DragEnd = 10;
    static void DragFast(int x, int y, int x2, int y2, int sc4) {
        MoveAbs(x, y); Thread.Sleep(4);
        Program.MouseBtn(0x02); Thread.Sleep(DragHold);
        for (int k = 1; k <= 2; k++) { MoveAbs(x + 8 * k * sc4 / 4, y); Thread.Sleep(DragStep); } // passa da distância mínima de arrasto
        for (int k = 1; k <= 3; k++) { MoveAbs(x + (x2 - x) * k / 3, y + (y2 - y) * k / 3); Thread.Sleep(DragStep); }
        for (int k = 0; k < 2; k++) { MoveAbs(x2 + (k % 2), y2); Thread.Sleep(DragEnd); } // o painel de destino percebe o preset em cima
        Program.MouseBtn(0x04);
    }
    public static volatile bool Busy; // um preset está sendo aplicado agora
    public static void Run(Dictionary<string, object> r, Dictionary<string, object> o) {
        W.timeBeginPeriod(1); // pausas de 1 ms de verdade (sem isso o Windows arredonda para ~15 ms)
        Busy = true;
        try { RunIn(r, o); } finally { Busy = false; W.timeEndPeriod(1); }
    }
    static void RunIn(Dictionary<string, object> r, Dictionary<string, object> o) {
        T = Stopwatch.StartNew(); Steps = new List<object>(); o["steps"] = Steps;
        Hw = Program.S(r, "hwnd");
        long hv; long.TryParse(Hw, out hv); var main = new IntPtr(hv);
        uint pid0; Tid = W.GetWindowThreadProcessId(main, out pid0);
        string name = Program.S(r, "name"), mode = Program.S(r, "mode", "ec");
        int idx = Program.I(r, "idx"), minText = Program.I(r, "minText", 10);
        double sc = D(r, "sc", 1); Sc = sc; int sc4 = Math.Max(4, (int)Math.Round(sc * 4));
        int[] fx = Arr(r, "fx"), ec = Arr(r, "ec"), tl = Arr(r, "tl");
        Tab tabFx = null, tabEc = null, tabTl = null; bool wasTl = false, swEc = false, swFx = false; BeforeFile = Program.S(r, "before");
        int syo = Program.I(r, "syo", 58), sxo = Program.I(r, "sxo", 60);
        W.POINT cur; W.GetCursorPos(out cur);
        bool typed = false; int sx = 0, sy = 0; int[] R = null;
        try {
            { var t0 = Stopwatch.StartNew(); string w0; while ((w0 = Program.Guard(Hw, int.MinValue, 0)) != null && t0.ElapsedMilliseconds < 300) Thread.Sleep(10); Chk(w0, "start"); }
            W.RECT wr; W.GetWindowRect(main, out wr);
            // 1) painéis: confere os guardados; se o layout mudou, acha de novo
            bool okc = fx != null && (mode != "ec" || ec != null);
            LeaveField("start");
            // foto de como estava antes de qualquer tecla (abas da frente), usada mesmo se o layout mudou
            int fst0; var full0 = Px(wr.L, wr.T, wr.R - wr.L, wr.B - wr.T, out fst0);
            Full0 = full0; Fst0 = fst0; Wr0 = wr; Pre0 = null; PreDone = false;
            int[] knownEc = null, knownFx = null;
            if (okc) {
                int sq; var sF = Strip(fx, sc); tabFx = ActiveTab(Cut(full0, fst0, wr, sF, out sq), sq, sF, sc);
                if (ec != null) { var sE = Strip(ec, sc); tabEc = ActiveTab(Cut(full0, fst0, wr, sE, out sq), sq, sE, sc); }
                wasTl = tl != null && BorderAt(tl);
            }
            // se o Effect Controls / Effects já estão na frente, nem aperta a tecla do painel
            int[] mv;
            if (okc && mode == "ec") { if (SameName(tabEc, EcTpl)) St("ec já na frente"); else { swEc = true; okc = Bring("shift+5", "ec", ec, fx, tabEc, sc, ref EcTpl, out mv); if (!okc) knownEc = mv; } }
            if (okc) { if (SameName(tabFx, FxTpl)) St("fx já na frente"); else { swFx = true; okc = Bring("shift+7", "fx", fx, ec, tabFx, sc, ref FxTpl, out mv); if (!okc && mv != null) { knownFx = mv; if (mode == "ec" && ec != null) knownEc = ec; } } }
            if (!okc) {
                o["recal"] = true; St("procurando painéis");
                if (!PreDone) { Pre0 = FindPanelIn(full0, fst0, wr); PreDone = true; }
                var pre0 = Pre0;
                if (knownEc != null) St("ec achado em outro lugar");
                if (knownFx != null) St("fx achado em outro lugar");
                fx = knownFx != null ? knownFx : KeyPanel("shift+7", wr, null, "fx");
                if (fx == null) throw new Stop("fx", "Não achei o painel Effects. Ele está aberto em alguma aba do Premiere?");
                FxTpl = NowTab(fx, sc);
                swEc = swFx = true;
                // já estava na timeline: o lugar dela é a borda de antes. O Shift+3 poderia pular para outra timeline e trocar o clipe de destino
                bool atTl = pre0 != null && !Same(pre0, fx) && pre0[2] - pre0[0] >= (wr.R - wr.L) * 0.35 && pre0[1] > wr.T + (wr.B - wr.T) * 0.3 && Playhead(full0, fst0, wr, pre0);
                tl = atTl ? pre0 : KeyPanel("shift+3", wr, fx, "tl");
                wasTl = tl != null && pre0 != null && Same(pre0, tl);
                if (mode == "ec") {
                    ec = knownEc != null && !Same(knownEc, fx) && !Same(knownEc, tl) ? knownEc : KeyPanel("shift+5", wr, tl != null ? tl : fx, "ec");
                    if (ec == null && atTl) { ec = pre0; wasTl = false; tl = KeyPanel("shift+3", wr, ec, "tl"); PanelKey("shift+5", "ec"); if (!WaitBorder(ec, 300)) ec = null; } // o painel de antes era o próprio Effect Controls, largo e embaixo
                    bool overlap = ec != null && !(ec[2] <= fx[0] || ec[0] >= fx[2] || ec[3] <= fx[1] || ec[1] >= fx[3]);
                    if (ec == null || overlap) throw new Stop("ec", "O painel Effect Controls precisa estar aberto numa moldura separada do Effects (Window > Effect Controls). Parei sem aplicar nada.");
                    EcTpl = NowTab(ec, sc);
                    if (!SameName(NowTab(fx, sc), FxTpl)) throw new Stop("fx", "O painel Effects saiu da frente. Parei sem digitar nada.");
                    int sq; var cE = Strip(ec, sc); tabEc = ActiveTab(Cut(full0, fst0, wr, cE, out sq), sq, cE, sc);
                }
                { int sq; var cF = Strip(fx, sc); tabFx = ActiveTab(Cut(full0, fst0, wr, cF, out sq), sq, cF, sc); }
            }
            o["fx"] = fx; if (ec != null) o["ec"] = ec; if (tl != null) o["tl"] = tl;
            St("painéis");
            if (!PreDone) { Pre0 = wasTl ? tl : FindPanelIn(full0, fst0, wr); PreDone = true; }
            if (wasTl && tl != null) { int sq; var sT = Strip(tl, sc); tabTl = ActiveTab(Cut(full0, fst0, wr, sT, out sq), sq, sT, sc); }
            // 2) busca do painel Effects (a altura guardada primeiro; procura as outras só se precisar)
            // alturas bem separadas uma da outra (nunca vira clique duplo)
            var ys = new List<int>();
            int fy = FieldY(fx, sxo, sc); if (fy > 0) { ys.Add(fy); o["fieldY"] = fy; }
            foreach (var y in new[] { syo, 52, 64, 40, 58, 46, 70, 34 }) { bool far = true; foreach (var z in ys) if (Math.Abs(z - y) < 6) far = false; if (far) ys.Add(y); }
            bool focused = false;
            for (int k = 0; k < ys.Count && !focused; k++) {
                if (k > 0) { Thread.Sleep(70); G("busca"); }
                sx = fx[0] + (int)Math.Round(sxo * sc); sy = fx[1] + (int)Math.Round(ys[k] * sc);
                R = FieldRect(fx, sx, sy, sc);
                focused = FocusField(sx, sy, R, sc4, "busca");
                if (focused) o["syo"] = ys[k];
            }
            if (!focused) throw new Stop("busca", "Não consegui pôr o cursor na busca do painel Effects, então parei sem digitar nada (seus presets estão seguros). Deixe o painel Effects um pouco maior e tente de novo.");
            St("busca em foco");
            // 3) nome na busca
            int lx = fx[0] + 2, ly = sy + (int)Math.Round(24 * sc), lw = fx[2] - fx[0] - 4, lh = fx[3] - ly, lst, fst;
            G("digitar"); if (!CaretIn(R)) throw new Stop("digitar", "PAROU: o foco saiu da busca"); Program.Keys("ctrl+a");
            var listBefore = Px(lx, ly, lw, lh, out lst);
            var fieldBefore = Px(R[0], R[1], R[2], R[3], out fst);
            G("digitar"); if (!CaretIn(R)) throw new Stop("digitar", "PAROU: o foco saiu da busca"); Program.TypeText(name); typed = true;
            var t = Stopwatch.StartNew(); bool shown = false; int fn = 0;
            while (t.ElapsedMilliseconds < 450) { Thread.Sleep(8); fn = Diff(fieldBefore, Px(R[0], R[1], R[2], R[3], out fst), fst, R[2], R[3], 40); if (fn >= minText) { shown = true; break; } }
            o["textPx"] = fn;
            if (!shown) { typed = false; throw new Stop("digitar", "O nome não apareceu na busca do painel Effects, então parei por segurança (nada foi apagado). Tente de novo; se repetir, mande a pasta de diagnóstico."); }
            St("nome digitado");
            // 4) espera a lista filtrar e ficar parada
            t.Restart(); List<int[]> bands = null, prev = null; bool ready = false; byte[] listPx = null;
            while (t.ElapsedMilliseconds < 1500) {
                Thread.Sleep(12);
                var now = Px(lx, ly, lw, lh, out lst); listPx = now;
                bool changed = Diff(listBefore, now, lst, lw, lh, 50) > 20;
                bands = Bands(now, lst, lw, lh, lx, ly);
                // idx -1: a última linha (transição com nome único na busca: as de cima são só as pastas dela)
                int want = idx >= 0 ? idx : bands.Count - 1, need = idx >= 0 ? idx : Math.Max(1, Program.I(r, "minRows", 2) - 1);
                bool stable = prev != null && prev.Count == bands.Count && (bands.Count <= want || want < 0 || prev[want][2] == bands[want][2]);
                if (bands.Count > need && stable && (changed || t.ElapsedMilliseconds > 350)) { ready = true; break; }
                prev = bands;
            }
            o["bands"] = bands == null ? 0 : bands.Count;
            if (!ready) throw new Stop("lista", "Não achei a linha do preset no painel Effects (" + (bands == null ? 0 : bands.Count) + " linhas na tela). Deixe o painel Effects mais alto e tente de novo.");
            // transição: a busca pode mostrar outras com as mesmas palavras (de plugins, Legacy...). A linha certa é a
            // única transição (linha sem nada dentro) com o texto da mesma largura do nome digitado na busca.
            // Se nenhuma ou mais de uma bater, não arrasta. Depois de soltar, o app ainda confere qual entrou.
            int exact = Program.I(r, "exactRows", 0), rowPick = idx >= 0 ? idx : bands.Count - 1;
            if (exact > 0 || Program.I(r, "byW", 0) == 1) {
                int fsx; var fpx = Px(R[0], R[1], R[2], R[3], out fsx);
                int fw = FieldTextW(fpx, fsx, R[2], R[3], sc);
                var hits = new List<int>(); var ws = new List<int>();
                // as pastas de cima (Presets, Audio Effects, Video Effects...) ficam na coluna mais à esquerda e nunca são o item
                int topX = int.MaxValue; foreach (var bb in bands) topX = Math.Min(topX, bb[3]);
                int tol3 = (int)Math.Round(3 * sc);
                var sect = new int[bands.Count]; int si = -1;
                for (int k = 0; k < bands.Count; k++) { if (bands[k][3] <= topX + tol3) si++; sect[k] = si; }
                int tops = si + 1;
                for (int k = 0; k < bands.Count; k++) {
                    var bk = bands[k];
                    bool top = bk[3] <= topX + tol3;
                    bool leaf = !top && (k == bands.Count - 1 || bands[k + 1][3] <= bk[3] + tol3);
                    int rw = RowTextW(listPx, lst, lw, lh, bk, lx, ly, sc); ws.Add(rw);
                    // o campo pode medir até ~4 px a mais: o cursor de texto piscando no fim do nome entra na conta (ou não)
                    int caretW = (int)Math.Round(4 * sc);
                    if (leaf && fw > 0 && rw > 0 && rw >= fw - caretW - 1 && rw <= fw + 1) hits.Add(k);
                }
                // mais de uma: fica só com as da seção certa (2 Audio Effects, 3 Audio Transitions, 4 Video Effects,
                // 5 Video Transitions, na ordem fixa do Premiere; 6 é Legacy, que só vale se a seção certa não tiver nenhuma)
                int want = Program.I(r, "sect", -1);
                if (hits.Count > 1 && want >= 0 && (tops == 6 || tops == 7)) {
                    var inS = hits.FindAll(k => sect[k] == want);
                    if (inS.Count == 0) inS = hits.FindAll(k => sect[k] == 6);
                    if (inS.Count > 0) hits = inS;
                }
                o["campo"] = fw; o["larguras"] = ws.ToArray(); o["batem"] = hits.Count; o["secoes"] = tops;
                // mais de uma ainda: o app manda tentar uma de cada vez (nth) e confere pelo nome o que entrou
                int nth = Program.I(r, "nth", -1);
                if (hits.Count == 1) rowPick = hits[0];
                else if (hits.Count > 1 && nth >= 0 && nth < hits.Count) { rowPick = hits[nth]; o["tentativa"] = nth + 1; }
                else if (hits.Count > 1 && nth >= hits.Count) throw new Stop("lista", "Não apliquei: tentei as " + hits.Count + " linhas com o nome “" + name + "” no painel Effects e nenhuma era a certa.");
                else if (exact == 0 || bands.Count != exact) throw new Stop("lista", "Não apliquei: a busca do painel Effects mostrou " + (hits.Count > 1 ? "mais de um item com o nome “" + name + "”" : "outros itens com “" + name + "” e não consegui ter certeza de qual é o certo") + ", então não arrisquei arrastar o errado. Use a tecla ou Aplicar agora.");
            }
            St("lista pronta");
            var b = bands[rowPick];
            int rx = Math.Min(b[4], b[3] + (int)Math.Round(28 * sc)), ry = b[2];
            int dx, dy;
            if (mode == "ec") { dx = ec[0] + (ec[2] - ec[0]) * 3 / 10; dy = ec[1] + (ec[3] - ec[1]) * 55 / 100; }
            else if (mode == "sel") {
                // vários selecionados: solta num deles na timeline (o Premiere aplica em todos de uma vez)
                if (tl == null) throw new Stop("sel", "timeline não encontrada");
                int tst, tw = tl[2] - tl[0], th = tl[3] - tl[1];
                var tp = Px(tl[0], tl[1], tw, th, out tst);
                var rs = SelFind.Rects(tp, tst, tw, th, sc);
                o["selRects"] = rs.Count;
                int want = Program.I(r, "selN", 0);
                if (rs.Count == 0) throw new Stop("sel", "nenhum clipe selecionado à vista na timeline");
                var pick = rs[0];
                dx = tl[0] + (pick[0] + pick[2]) / 2; dy = tl[1] + (pick[1] + pick[3]) / 2;
                o["selBox"] = new[] { tl[0] + pick[0], tl[1] + pick[1], tl[0] + pick[2], tl[1] + pick[3] };
                if (want > 0 && rs.Count > want * 3) throw new Stop("sel", "contornos demais na timeline (" + rs.Count + "), não arrisco");
            }
            else {
                dx = Program.I(r, "tx"); dy = Program.I(r, "ty");
                // arrastado do ForeverDeck: só solta se o ponto cair dentro da timeline
                if (Program.I(r, "inTl", 0) == 1 && tl != null && (dx < tl[0] || dx > tl[2] || dy < tl[1] || dy > tl[3]))
                    throw new Stop("pt", "Solte o preset em cima de um clipe na timeline do Premiere. Não apliquei nada.");
            }
            o["from"] = new[] { rx, ry }; o["to"] = new[] { dx, dy };
            // 5) arrasta o preset
            GP(rx, ry, "arrastar"); GP(dx, dy, "arrastar");
            DragHold = Program.I(r, "dHold", 10); DragStep = Program.I(r, "dStep", 6); DragEnd = Program.I(r, "dEnd", 8);
            DragFast(rx, ry, dx, dy, sc4);
            o["dropped"] = true; St("arrastado");
            Thread.Sleep(25);
            string why = Program.Guard(Hw, int.MinValue, 0);
            if (why != null) { typed = false; throw new Stop("depois", "Depois de soltar o preset apareceu algo no Premiere (" + why + "). Não mexi em mais nada. Se for um diálogo, clique em Cancelar."); }
            // 6) limpa a busca
            if (Program.S(r, "clear", "1") != "0") { Clear(sx, sy, R, sc4, o); typed = false; }
            // 7) deixa o Premiere como estava: abas da frente e foco na timeline
            Restore(tabEc, tabFx, tabTl, tl, wasTl, swEc, swFx, o);
            W.SetCursorPos(cur.X, cur.Y);
            St("fim");
            o["ok"] = true;
        } catch (Stop e) {
            if (typed) { try { Clear(sx, sy, R, sc4, o); } catch { } }
            if (e.Stage != "depois" && e.Stage != "start") { try { Restore(tabEc, tabFx, tabTl, tl, wasTl, swEc, swFx, o); } catch { } }
            try { W.SetCursorPos(cur.X, cur.Y); } catch { }
            St("parou: " + e.Stage);
            o["ok"] = false; o["stage"] = e.Stage; o["error"] = e.Message;
        } catch (Exception e) {
            // algo inesperado do Windows (tela bloqueada, por exemplo): conta o que já foi feito, para o app nunca aplicar duas vezes
            try { Program.MouseBtn(0x04); W.SetCursorPos(cur.X, cur.Y); } catch { }
            St("erro: " + e.GetType().Name);
            o["ok"] = false; o["stage"] = "erro"; o["error"] = "O Windows não deixou terminar (" + e.Message + ").";
        }
        o["ms"] = T.ElapsedMilliseconds;
    }
    // deixa como estava: clica na aba que estava na frente de cada moldura (isso também tira o foco da busca)
    // e sempre volta o foco para a timeline, para o Ctrl+Z seguinte desfazer lá (e não no painel Effects).
    // Não depende de saber onde a timeline estava: com o layout mudado, essa conferência errava.
    static double Sc = 1;
    static string BeforeFile = "";
    static int Mid(Tab t) { return t.G != null ? t.GX + t.GW / 2 : t.X + t.W / 2; } // meio do nome
    static bool InFrame(int[] p, Tab t) { return p != null && t != null && Math.Abs(p[0] - t.S[0]) <= 6 && Math.Abs(p[1] - t.S[1]) <= 6; }
    static void Restore(Tab tabEc, Tab tabFx, Tab tabTl, int[] tl, bool wasTl, bool swEc, bool swFx, Dictionary<string, object> o) {
        bool b1 = !swEc || ClickTab(tabEc, Sc, "ec", o), b2 = !swFx || ClickTab(tabFx, Sc, "fx", o);
        Back(tabEc, tabFx, tabTl, tl, wasTl, swEc && b1, swFx && b2, o);
        if (b1 && swEc && tabEc != null) b1 = WaitFront(tabEc, Sc, "ec"); if (b2 && swFx && tabFx != null) b2 = WaitFront(tabFx, Sc, "fx");
        if (!b1 && tabEc != null || !b2 && tabFx != null) { o["tabMiss"] = (b1 ? "" : "ec ") + (b2 ? "" : "fx"); SaveBefore(); } // não voltou: guarda como a tela estava
    }
    static void Back(Tab tabEc, Tab tabFx, Tab tabTl, int[] tl, bool wasTl, bool okEc, bool okFx, Dictionary<string, object> o) {
        // estava na timeline: volta clicando na aba dela, que já está na frente (não muda nada, só dá o foco).
        // O Shift+3 pularia para outra timeline quando há mais de uma aberta
        if (wasTl && tl != null) {
            var nt = NowTab(tl, Sc);
            if (nt != null && tabTl != null && !IsFront(tabTl, Sc)) { if (TryClickTab(tabTl, Sc, "tl", o) && WaitBorder(tl, 800)) { St("foco na timeline"); return; } }
            else if (nt != null) {
                int cx = nt.S[0] + Mid(nt), cy = nt.S[1] + nt.Cy;
                if (Program.Guard(Hw, cx, cy) == null) { W.SetCursorPos(cx, cy); Thread.Sleep(3); Program.MouseBtn(0x02); Program.MouseBtn(0x04); if (WaitBorder(tl, 800)) { St("foco na timeline"); return; } }
            }
        }
        // começou noutra timeline (ou painel) encaixada em cima: ela já voltou para a frente, e o foco fica nela
        else if (okEc && InFrame(Pre0, tabEc)) { if (Lone(tabEc)) { St("foco no painel de antes"); return; } }
        else if (okFx && InFrame(Pre0, tabFx)) { if (Lone(tabFx)) { St("foco no painel de antes"); return; } }
        // o cursor ainda na busca: sai dela com Esc (como no começo); só então o Shift+3 não vira "#" no campo
        if (Caret()) { try { LeaveField("fim"); } catch { o["warn"] = "O cursor ficou na busca do painel Effects."; return; } }
        if (wasTl && tl != null && At(tl)) { St("foco na timeline"); return; }
        PanelKey("shift+3", "fim"); St("foco na timeline" + (wasTl ? " (pela tecla)" : " (antes estava em outro painel)"));
    }
    // deixa por último, com o foco, a aba que estava em foco antes de aplicar
    static bool Lone(Tab t) {
        int[] p = { t.S[0], Pre0[1], t.S[0] + t.S[2], Pre0[3] }; if (At(p)) return true;
        int cx = t.S[0] + Mid(t), cy = t.S[1] + t.Cy; if (!WaitFront(t, Sc, "fim") || Program.Guard(Hw, cx, cy) != null) return false;
        W.SetCursorPos(cx, cy); Thread.Sleep(3); Program.MouseBtn(0x02); Program.MouseBtn(0x04);
        var w = Stopwatch.StartNew(); while (w.ElapsedMilliseconds < 200) { if (At(p)) return true; Thread.Sleep(8); } return false;
    }
    static void SaveBefore() {
        if (BeforeFile == "" || Full0 == null) return;
        string BeforeFile1 = BeforeFile; var px = Full0; var wr = Wr0;
        var th = new Thread(() => SavePx(BeforeFile1, px, wr)); th.IsBackground = true; th.Start(); // fora do caminho: não segura a aplicação
    }
    static void SavePx(string BeforeFile, byte[] Full0, W.RECT Wr0) {
        try {
            int w = Wr0.R - Wr0.L, h = Wr0.B - Wr0.T; Directory.CreateDirectory(Path.GetDirectoryName(BeforeFile));
            using (var b = new Bitmap(w, h, PixelFormat.Format24bppRgb)) {
                var d = b.LockBits(new Rectangle(0, 0, w, h), ImageLockMode.WriteOnly, PixelFormat.Format24bppRgb);
                Marshal.Copy(Full0, 0, d.Scan0, Math.Min(Full0.Length, d.Stride * h)); b.UnlockBits(d); b.Save(BeforeFile, ImageFormat.Png);
            }
        } catch { }
    }
    // traz o painel para a frente pela tecla dele. Se a moldura já estava em foco (com outra aba na frente), a borda azul
    // não muda de lugar: espera a aba trocar, para não confundir a de antes com o painel
    static bool Bring(string combo, string stage, int[] p, int[] other, Tab before, double sc, ref Tab tpl, out int[] moved) {
        bool had = BorderAt(p); PanelKey(combo, stage);
        if (!WaitKeyBorder(p, 260, other, out moved)) return false;
        // na primeira vez também espera um pouco: a borda pode acender antes de o nome da aba mudar, e aí guardaria o nome errado
        if (had || tpl == null) { var w = Stopwatch.StartNew(); while (w.ElapsedMilliseconds < (had ? 200 : 80)) { var n = NowTab(p, sc); if (tpl != null ? SameName(n, tpl) : n != null && !SameName(n, before)) break; Thread.Sleep(8); } }
        if (tpl == null) tpl = NowTab(p, sc);
        return true;
    }
    static void Clear(int sx, int sy, int[] R, int sc4, Dictionary<string, object> o) {
        // com efeitos pesados (Sapphire, BCC) o Premiere demora a responder: tenta de novo com calma
        bool f = FocusField(sx, sy, R, sc4, "limpar");
        for (int k = 0; k < 2 && !f; k++) { var w8 = Stopwatch.StartNew(); while (w8.ElapsedMilliseconds < 250 && !CaretIn(R)) Thread.Sleep(5); f = CaretIn(R) || FocusField(sx, sy, R, sc4, "limpar"); }
        if (!f) { o["warn"] = "A busca do painel Effects ficou com o nome do preset (limpe à mão)."; return; }
        G("limpar"); if (!CaretIn(R)) return; Program.Keys("ctrl+a");
        G("limpar"); if (!CaretIn(R)) return; Program.TextBackspace();
        St("busca limpa");
    }
}
