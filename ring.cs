// Sheetring drag ring for Windows.
//
// A small program of its own: it starts with Windows and runs whether or not Sheetring is open. When you start
// dragging a file on the desktop or in File Explorer, a ring of the best tools for that file appears around the
// cursor. Drop the file on a tool and Sheetring opens with it, ready to go; drop it on the centre to see every tool.
// Drag past the ring, or let go anywhere else, and the drag carries on as normal.
//
// Sheetring builds it on your computer with the C# compiler that comes with Windows, so no download is involved:
//   csc /target:winexe /out:FilebenchRing.exe /r:Microsoft.CSharp.dll /r:System.Web.Extensions.dll ring.cs
// It lives in %USERPROFILE%\.filebench, with tools.json (which tools to show, written by Sheetring) and inbox.json
// (the file you dropped and the tool you chose, read by Sheetring). It only reads which files are selected; it never
// changes, moves or uploads them. Its tray icon can pause it, stop it starting with Windows, or quit.
//
// Arguments: (none) run;  --quit  stop the running copy;  --uninstall  stop it and remove it from startup;
//   --render out.png file...  draw the ring for these files to a picture;  --selftest out.txt  write what the desktop has selected.

using System;
using System.Collections;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Text;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Win32;

static class Program {
  public const string Version = "1";
  [STAThread]
  static void Main(string[] args) {
    string arg = args.Length > 0 ? args[0].ToLowerInvariant() : "";
    if (arg == "--render" && args.Length > 2) { Native.DpiAware(); var r = new Ring(false); r.RenderTo(args[1], new List<string>(args).GetRange(2, args.Length - 2)); return; }
    if (arg == "--selftest" && args.Length > 1) { var r = new Ring(false); File.WriteAllText(args[1], r.SelfTest()); return; }
    if (arg == "--quit" || arg == "--uninstall") {
      if (arg == "--uninstall") Startup.Set(false);
      Ring.SignalQuit();
      return;
    }
    // Started from inside the Claude app's package? Windows would hide our startup entry from itself, so start
    // again through Explorer, which runs us as an ordinary program.
    if (Native.InPackage() && arg != "--direct") {
      try { Process.Start(new ProcessStartInfo("explorer.exe", "\"" + Application.ExecutablePath + "\"") { UseShellExecute = false }); } catch { }
      return;
    }
    bool first;
    using (var one = new Mutex(true, "Local\\FilebenchRing", out first)) {
      if (!first) return;
      Native.DpiAware();
      Application.EnableVisualStyles();
      Startup.Ensure();
      var ring = new Ring();
      Application.Run(ring.Context);
    }
  }
}

// ---------- start with Windows: a value under HKCU\...\Run ----------
static class Startup {
  const string Key = @"Software\Microsoft\Windows\CurrentVersion\Run", Name = "Sheetring drag ring", Old = "Filebench ring";
  static string Off { get { return Path.Combine(Ring.Home, "no-startup"); } }
  public static bool On { get { try { using (var k = Registry.CurrentUser.OpenSubKey(Key)) return k != null && k.GetValue(Name) != null; } catch { return false; } } }
  public static void Ensure() {
    try { using (var k = Registry.CurrentUser.OpenSubKey(Key, true)) if (k != null) k.DeleteValue(Old, false); } catch { }   // its name before the app was renamed
    if (!File.Exists(Off)) Set(true);
  }
  public static void Set(bool on) {
    try {
      using (var k = Registry.CurrentUser.CreateSubKey(Key)) {
        if (on) k.SetValue(Name, "\"" + Application.ExecutablePath + "\""); else { k.DeleteValue(Name, false); k.DeleteValue(Old, false); }
      }
      if (on) { if (File.Exists(Off)) File.Delete(Off); } else File.WriteAllText(Off, "");
    } catch { }
  }
}

class Tool { public string Id, Name, Cat; }

class Ring : Form {
  public static readonly string Home = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), ".filebench");
  static string QuitFile { get { return Path.Combine(Home, "quit"); } }
  public static void SignalQuit() { try { Directory.CreateDirectory(Home); File.WriteAllText(QuitFile, ""); } catch { } }

  public readonly ApplicationContext Context = new ApplicationContext();
  readonly System.Windows.Forms.Timer timer = new System.Windows.Forms.Timer();
  readonly NotifyIcon icon = new NotifyIcon();
  readonly JavaScriptSerializer json = new JavaScriptSerializer { MaxJsonLength = 1 << 22 };
  readonly HashSet<uint> explorer = new HashSet<uint>();
  int explorerAt = -99999;
  object shellApp;           // Shell.Application, made once
  object deskView;           // the desktop's folder view, cached
  bool paused;

  // what tools.json says
  Dictionary<string, List<Tool>> rings = new Dictionary<string, List<Tool>>();
  Dictionary<string, string> kindOfExt = new Dictionary<string, string>();
  DateTime toolsAt;

  // the press and the drag
  bool down, shown, dropped;
  Target target;
  List<string> paths;
  Point start;
  int t0, upAt;

  // the ring on screen
  List<Tool> tools = new List<Tool>();
  int hover = -2;            // -2 none, -1 the centre, 0.. a tool
  Point centre;              // in screen pixels
  float scale = 1;
  int size;
  int fadeStep;

  public Ring() : this(true) { }
  public Ring(bool live) {
    FormBorderStyle = FormBorderStyle.None; ShowInTaskbar = false; StartPosition = FormStartPosition.Manual;
    Text = "Sheetring ring"; AllowDrop = true;
    Bounds = new Rectangle(-32000, -32000, 10, 10);
    CreateHandle();
    try { Directory.CreateDirectory(Home); if (File.Exists(QuitFile)) File.Delete(QuitFile); } catch { }
    LoadTools();
    if (!live) return;
    timer.Interval = 15; timer.Tick += delegate { Tick(); }; timer.Start();
    SetupIcon();
  }

  protected override CreateParams CreateParams {
    get {
      var cp = base.CreateParams;
      cp.ExStyle |= 0x80000 /*LAYERED*/ | 0x80 /*TOOLWINDOW*/ | 0x8000000 /*NOACTIVATE*/ | 0x8 /*TOPMOST*/;
      return cp;
    }
  }
  protected override bool ShowWithoutActivation { get { return true; } }

  // ---------- tray icon ----------
  void SetupIcon() {
    icon.Icon = DrawTrayIcon();
    icon.Text = "Sheetring drag ring";
    var menu = new ContextMenuStrip();
    var head = new ToolStripMenuItem("Sheetring drag ring") { Enabled = false };
    var pause = new ToolStripMenuItem("Pause the ring") { CheckOnClick = true };
    pause.CheckedChanged += delegate { paused = pause.Checked; icon.Text = paused ? "Sheetring drag ring (paused)" : "Sheetring drag ring"; };
    var boot = new ToolStripMenuItem("Start with Windows") { CheckOnClick = true };
    menu.Opening += delegate { boot.Checked = Startup.On; };
    boot.Click += delegate { Startup.Set(boot.Checked); };
    var open = new ToolStripMenuItem("Open Sheetring");
    open.Click += delegate { OpenApp(); };
    var quit = new ToolStripMenuItem("Quit");
    quit.Click += delegate { Quit(); };
    menu.Items.AddRange(new ToolStripItem[] { head, new ToolStripSeparator(), pause, boot, open, new ToolStripSeparator(), quit });
    icon.ContextMenuStrip = menu;
    icon.MouseClick += delegate(object s, MouseEventArgs e) { if (e.Button == MouseButtons.Left) OpenApp(); };
    icon.Visible = true;
  }
  void Quit() { icon.Visible = false; timer.Stop(); Context.ExitThread(); }

  static Icon DrawTrayIcon() {
    var b = new Bitmap(32, 32);
    using (var g = Graphics.FromImage(b)) {
      g.SmoothingMode = SmoothingMode.AntiAlias;
      using (var p = new Pen(Color.FromArgb(232, 37, 26), 6)) g.DrawEllipse(p, 4, 4, 24, 24);
      using (var br = new SolidBrush(Color.FromArgb(22, 25, 28))) g.FillEllipse(br, 11, 11, 10, 10);
    }
    return Icon.FromHandle(b.GetHicon());
  }

  // ---------- tools.json: which tools to show for each kind of file ----------
  void LoadTools() {
    string f = Path.Combine(Home, "tools.json");
    try {
      var at = File.GetLastWriteTimeUtc(f);
      if (at == toolsAt) return;
      var root = json.Deserialize<Dictionary<string, object>>(File.ReadAllText(f, Encoding.UTF8));
      var r = new Dictionary<string, List<Tool>>();
      foreach (var kv in (Dictionary<string, object>)root["rings"]) {
        var list = new List<Tool>();
        foreach (Dictionary<string, object> t in (ArrayList)kv.Value)
          list.Add(new Tool { Id = (string)t["id"], Name = (string)t["name"], Cat = (string)t["cat"] });
        r[kv.Key] = list;
      }
      var k = new Dictionary<string, string>();
      foreach (var kv in (Dictionary<string, object>)root["ext"]) k[kv.Key] = (string)kv.Value;
      rings = r; kindOfExt = k; toolsAt = at;
    } catch { }
  }
  List<Tool> ToolsFor(List<string> ps) {
    string kind = null;
    foreach (var p in ps) {
      string e = Path.GetExtension(p).TrimStart('.').ToLowerInvariant(), k;
      if (!kindOfExt.TryGetValue(e, out k)) k = "other";
      if (kind == null) kind = k; else if (kind != k) { kind = "other"; break; }
    }
    List<Tool> list;
    if (kind != null && rings.TryGetValue(kind + (ps.Count > 1 ? ":n" : ":1"), out list)) return list;
    if (rings.TryGetValue(ps.Count > 1 ? "other:n" : "other:1", out list)) return list;
    return new List<Tool>();
  }

  // ---------- watching the mouse ----------
  void Tick() {
    if (File.Exists(QuitFile)) { try { File.Delete(QuitFile); } catch { } Quit(); return; }
    if (fadeStep > 0 && fadeStep < 6) { fadeStep++; Push(); }
    bool b = Native.LeftDown();
    Point p = Cursor.Position;
    if (b && !down) {
      down = true; start = p; t0 = Environment.TickCount; paths = null; shown = false; dropped = false;
      target = paused ? null : FindTarget(p);
    } else if (b && down && target != null && !shown) {
      if (paths == null) {
        // Explorer selects a file the moment it is pressed, so just after the press the selection is what's being dragged.
        // Pressing empty space clears it, so a lasso never shows the ring.
        if (Environment.TickCount - t0 >= 25) {
          try { paths = Selected(target); } catch { paths = new List<string>(); }
          if (paths.Count == 0) target = null;
        }
      } else if (Math.Abs(p.X - start.X) + Math.Abs(p.Y - start.Y) > 8) {
        shown = true; LoadTools(); ShowRing(p);
      }
    } else if (!b && down) {
      down = false; target = null; upAt = Environment.TickCount;
    }
    // the drop arrives a moment after the button comes up; if none came, put the ring away
    if (Visible && !down && !dropped && Environment.TickCount - upAt > 400) HideRing();
  }

  class Target { public bool Desk; public IntPtr Top, Tab; }

  bool IsExplorer(uint pid) {
    if (Environment.TickCount - explorerAt > 5000) {
      explorer.Clear();
      foreach (var pr in Process.GetProcessesByName("explorer")) { explorer.Add((uint)pr.Id); pr.Dispose(); }
      explorerAt = Environment.TickCount;
    }
    return explorer.Contains(pid);
  }

  // A press counts only inside the file view of a File Explorer window or of the desktop.
  Target FindTarget(Point p) {
    IntPtr h = Native.WindowFromPoint(new Native.POINT { X = p.X, Y = p.Y });
    if (h == IntPtr.Zero) return null;
    IntPtr top = Native.GetAncestor(h, 2);
    uint pid; Native.GetWindowThreadProcessId(top, out pid);
    if (!IsExplorer(pid)) return null;
    string cls = Native.ClassOf(top);
    bool desk = cls == "Progman" || cls == "WorkerW";
    if (!desk && cls != "CabinetWClass" && cls != "ExploreWClass") return null;
    bool inView = false; IntPtr tab = IntPtr.Zero;
    for (IntPtr w = h; w != IntPtr.Zero && w != top; w = Native.GetAncestor(w, 1)) {
      string c = Native.ClassOf(w);
      if (c == "SHELLDLL_DefView") inView = true;
      else if (c == "ShellTabWindowClass") tab = w;
    }
    if (!inView) return null;
    return new Target { Desk = desk, Top = top, Tab = tab };
  }

  object Shell { get { if (shellApp == null) shellApp = Activator.CreateInstance(Type.GetTypeFromProgID("Shell.Application")); return shellApp; } }

  object DeskView() {
    if (deskView != null) { try { dynamic d = deskView; if (d.Document != null) return deskView; } catch { } }
    dynamic wins = ((dynamic)Shell).Windows();
    object loc = 0, root = null; int hw;
    deskView = wins.FindWindowSW(ref loc, ref root, 8 /*SWC_DESKTOP*/, out hw, 1 /*SWFO_NEEDDISPATCH*/);
    return deskView;
  }

  // The window's views: the desktop's, or the File Explorer tab that was pressed.
  List<object> Views(Target t) {
    var list = new List<object>();
    if (t.Desk) { list.Add(DeskView()); return list; }
    dynamic wins = ((dynamic)Shell).Windows();
    var same = new List<object>();
    foreach (dynamic w in wins) {
      try { if (new IntPtr((long)w.HWND) == t.Top) same.Add(w); } catch { }
    }
    if (same.Count > 1 && t.Tab != IntPtr.Zero) {
      foreach (var w in same) if (Native.TabOf(w) == t.Tab) { list.Add(w); return list; }
    }
    return same;
  }

  List<string> Selected(Target t) {
    foreach (dynamic v in Views(t)) {
      var got = new List<string>();
      dynamic items = v.Document.SelectedItems();
      foreach (dynamic it in items) {
        string path = it.Path;
        if (string.IsNullOrEmpty(path) || !File.Exists(path)) continue;   // folders and virtual items
        string e = Path.GetExtension(path).ToLowerInvariant();
        if (e == ".lnk" || e == ".url" || e == ".ini") continue;
        got.Add(path);
      }
      if (got.Count > 0) return got;
    }
    return new List<string>();
  }

  // ---------- test modes ----------
  public void RenderTo(string png, List<string> ps) {
    paths = ps; tools = ToolsFor(ps); if (tools.Count > 8) tools = tools.GetRange(0, 8);
    scale = 1; size = (int)Math.Ceiling(2 * (R1 + Pad)); fadeStep = 6; hover = 1;
    Render(); frame.Save(png, System.Drawing.Imaging.ImageFormat.Png);
  }
  public string SelfTest() {
    var sb = new StringBuilder();
    try { sb.AppendLine("desktop view: " + (DeskView() != null)); foreach (var p in Selected(new Target { Desk = true })) sb.AppendLine("selected: " + p); }
    catch (Exception e) { sb.AppendLine("error: " + e); }
    sb.AppendLine("in package: " + Native.InPackage());
    return sb.ToString();
  }

  // ---------- the ring ----------
  const float R0 = 74, R1 = 196, Pad = 22;
  void ShowRing(Point p) {
    tools = ToolsFor(paths);
    if (tools.Count > 8) tools = tools.GetRange(0, 8);
    scale = Native.ScaleAt(p);
    size = (int)Math.Ceiling(2 * (R1 + Pad) * scale);
    var work = Screen.FromPoint(p).WorkingArea;
    int half = size / 2;
    centre = new Point(Math.Min(Math.Max(p.X, work.Left + half), work.Right - half), Math.Min(Math.Max(p.Y, work.Top + half), work.Bottom - half));
    hover = -2; fadeStep = 1;
    Native.ShowWindow(Handle, 4 /*SHOWNOACTIVATE*/);
    Native.SetWindowPos(Handle, new IntPtr(-1), centre.X - half, centre.Y - half, size, size, 0x10 | 0x40 /*NOACTIVATE|SHOWWINDOW*/);
    Render();
  }
  void HideRing() { Native.ShowWindow(Handle, 0); fadeStep = 0; hover = -2; }

  int HitAt(Point screen) {
    float dx = (screen.X - centre.X) / scale, dy = (screen.Y - centre.Y) / scale, d = (float)Math.Sqrt(dx * dx + dy * dy);
    if (d < R0 - 2) return -1;
    if (d > R1 + Pad || tools.Count == 0) return -2;
    double span = 2 * Math.PI / tools.Count, a0 = -Math.PI / 2 - span / 2;
    double a = Math.Atan2(dy, dx) - a0; a = ((a % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
    return Math.Min(tools.Count - 1, (int)(a / span));
  }

  // ---------- drops: Windows' own drag and drop, so the files arrive with their full paths ----------
  protected override void OnDragEnter(DragEventArgs e) {
    var got = e.Data.GetData(DataFormats.FileDrop) as string[];
    if (got == null || got.Length == 0) { e.Effect = DragDropEffects.None; return; }
    var list = new List<string>();
    foreach (var g in got) if (File.Exists(g)) list.Add(g);
    if (list.Count > 0 && (paths == null || string.Join("|", paths) != string.Join("|", list))) { paths = list; tools = ToolsFor(paths); if (tools.Count > 8) tools = tools.GetRange(0, 8); Render(); }
    OnDragOver(e);
  }
  protected override void OnDragOver(DragEventArgs e) {
    int h = HitAt(new Point(e.X, e.Y));
    // Copy, never Move: with Move, File Explorer would delete the original once we said we had it.
    e.Effect = h == -2 ? DragDropEffects.None : DragDropEffects.Copy;
    if (h != hover) { hover = h; Render(); }
  }
  protected override void OnDragLeave(EventArgs e) { HideRing(); }
  protected override void OnDragDrop(DragEventArgs e) {
    int h = HitAt(new Point(e.X, e.Y));
    dropped = true;
    var list = paths;
    HideRing();
    if (h == -2 || list == null || list.Count == 0) return;
    Handoff(h >= 0 && h < tools.Count ? tools[h].Id : "", list);
  }

  void Handoff(string tool, List<string> ps) {
    try {
      var o = new Dictionary<string, object> { { "v", 1 }, { "at", (long)(DateTime.UtcNow - new DateTime(1970, 1, 1)).TotalMilliseconds }, { "tool", tool }, { "paths", ps } };
      string f = Path.Combine(Home, "inbox.json"), tmp = f + ".tmp";
      File.WriteAllText(tmp, json.Serialize(o), new UTF8Encoding(false));
      if (File.Exists(f)) File.Delete(f);
      File.Move(tmp, f);
    } catch { }
    OpenApp();
  }

  // The standalone app writes its own path to app.txt each time it starts. Otherwise Sheetring is the Claude app,
  // and Claude puts its shortcut in the Start menu under "Claude Apps".
  void OpenApp() {
    try {
      string f = Path.Combine(Home, "app.txt");
      if (File.Exists(f)) {
        string exe = File.ReadAllText(f).Trim();
        if (exe.Length > 0 && File.Exists(exe)) { Process.Start(new ProcessStartInfo(exe) { UseShellExecute = false, WorkingDirectory = Path.GetDirectoryName(exe) }); return; }
      }
    } catch { }
    try {
      string dir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Programs), "Claude Apps");
      string lnk = null;
      if (Directory.Exists(dir)) foreach (var n in new[] { "Sheetring*.lnk", "Filebench*.lnk" }) foreach (var f in Directory.GetFiles(dir, n)) if (lnk == null) lnk = f;
      if (lnk != null) { Process.Start(new ProcessStartInfo(lnk) { UseShellExecute = true }); return; }
    } catch { }
    icon.ShowBalloonTip(4000, "Sheetring", "Couldn't find the Sheetring app. Open Sheetring once, then try again.", ToolTipIcon.Info);
  }

  // ---------- drawing ----------
  static readonly Dictionary<string, Color> Cat = new Dictionary<string, Color> {
    { "video", Color.FromArgb(0xe8, 0x25, 0x1a) }, { "audio", Color.FromArgb(0x9b, 0x74, 0xf0) }, { "image", Color.FromArgb(0x2f, 0xb9, 0x85) },
    { "pdf", Color.FromArgb(0xf0, 0x6a, 0x2c) }, { "text", Color.FromArgb(0x4c, 0x93, 0xf0) }, { "dev", Color.FromArgb(0xa3, 0xad, 0xb5) }, { "files", Color.FromArgb(0xd9, 0xa0, 0x30) } };
  static readonly Color Ink = Color.FromArgb(22, 25, 28), InkHover = Color.FromArgb(40, 46, 52), Red = Color.FromArgb(232, 37, 26), Grey = Color.FromArgb(163, 173, 181);

  void Render() {
    if (size <= 0) return;
    var bmp = new Bitmap(size, size, System.Drawing.Imaging.PixelFormat.Format32bppArgb);
    using (var g = Graphics.FromImage(bmp)) {
      g.SmoothingMode = SmoothingMode.AntiAlias; g.TextRenderingHint = TextRenderingHint.AntiAliasGridFit; g.PixelOffsetMode = PixelOffsetMode.HighQuality;
      float c = size / 2f;
      g.TranslateTransform(c, c); g.ScaleTransform(scale, scale);
      // an almost invisible disk under everything, so a drop between two tools still lands on the ring
      using (var b = new SolidBrush(Color.FromArgb(1, 0, 0, 0))) g.FillEllipse(b, -R1 - Pad, -R1 - Pad, 2 * (R1 + Pad), 2 * (R1 + Pad));
      int n = tools.Count;
      if (n > 0) {
        double span = 2 * Math.PI / n, a0 = -Math.PI / 2 - span / 2;
        for (int i = 0; i < n; i++) {
          double s0 = a0 + i * span, mid = s0 + span / 2;
          bool on = hover == i;
          var st = g.Save();
          if (on) g.TranslateTransform((float)(Math.Cos(mid) * 6), (float)(Math.Sin(mid) * 6));
          DrawSegment(g, s0, s0 + span, on ? Red : Ink);
          DrawLabel(g, tools[i], mid, on);
          g.Restore(st);
        }
      }
      DrawHub(g);
    }
    if (frame != null) frame.Dispose();
    frame = bmp;
    Push();
  }
  Bitmap frame;
  // per-pixel alpha: hand the picture to Windows, faded in over the first few ticks
  void Push() {
    if (frame == null) return;
    IntPtr screen = Native.GetDC(IntPtr.Zero), mem = Native.CreateCompatibleDC(screen), hb = frame.GetHbitmap(Color.FromArgb(0)), old = Native.SelectObject(mem, hb);
    try {
      var pos = new Native.POINT { X = centre.X - size / 2, Y = centre.Y - size / 2 };
      var sz = new Native.SIZE { cx = size, cy = size };
      var src = new Native.POINT();
      var bl = new Native.BLEND { Op = 0, Flags = 0, Alpha = (byte)Math.Min(255, Math.Max(1, fadeStep) * 255 / 6), Format = 1 };
      Native.UpdateLayeredWindow(Handle, screen, ref pos, ref sz, mem, ref src, 0, ref bl, 2);
    } finally { Native.SelectObject(mem, old); Native.DeleteObject(hb); Native.DeleteDC(mem); Native.ReleaseDC(IntPtr.Zero, screen); }
  }

  void DrawSegment(Graphics g, double a0, double a1, Color fill) {
    const float s = 12, gap = 8;   // inset s, then a stroke of 2s with round joins rounds the corners
    float r1 = R1 - s, r0 = R0 + s;
    double o0 = a0 + (gap / 2 + s) / R1, o1 = a1 - (gap / 2 + s) / R1, i0 = a0 + (gap / 2 + s) / R0, i1 = a1 - (gap / 2 + s) / R0;
    using (var path = new GraphicsPath()) {
      path.AddArc(-r1, -r1, 2 * r1, 2 * r1, Deg(o0), Deg(o1 - o0));
      path.AddArc(-r0, -r0, 2 * r0, 2 * r0, Deg(i1), -Deg(i1 - i0));
      path.CloseFigure();
      using (var b = new SolidBrush(fill)) g.FillPath(b, path);
      using (var p = new Pen(fill, 2 * s) { LineJoin = LineJoin.Round }) g.DrawPath(p, path);
    }
  }
  static float Deg(double r) { return (float)(r * 180 / Math.PI); }

  // Text is drawn as filled outlines, not with DrawString: on a see-through window GDI+ can't use ClearType and its
  // grey antialiasing comes out thin and fuzzy, while outlines stay smooth at any size and display scaling.
  static FontFamily Fam(params string[] names) {
    foreach (var n in names) { try { return new FontFamily(n); } catch { } }
    return FontFamily.GenericSansSerif;
  }
  static readonly FontFamily Semi = Fam("Segoe UI Variable Display Semib", "Segoe UI Semibold", "Segoe UI");
  static readonly FontFamily Body = Fam("Segoe UI Variable Text", "Segoe UI");
  static readonly FontFamily Heavy = Fam("Segoe UI");
  static GraphicsPath TextPath(string s, FontFamily f, float px, float cx, float top, FontStyle st = FontStyle.Regular) {
    var p = new GraphicsPath();
    using (var sf = new StringFormat(StringFormat.GenericTypographic) { Alignment = StringAlignment.Center, FormatFlags = StringFormatFlags.NoWrap })
      p.AddString(s, f, (int)st, px, new PointF(cx, top), sf);
    return p;
  }
  static float TextWidth(string s, FontFamily f, float px, FontStyle st = FontStyle.Regular) { using (var p = TextPath(s, f, px, 0, 0, st)) return s.Length == 0 ? 0 : p.GetBounds().Width; }
  // shorten to fit, keeping the end of a file name (its extension is shown in the badge, so keep the start)
  static string Fit(string s, FontFamily f, float px, float max) {
    if (TextWidth(s, f, px) <= max) return s;
    for (int n = s.Length - 1; n > 1; n--) { string t = s.Substring(0, n).TrimEnd() + "…"; if (TextWidth(t, f, px) <= max) return t; }
    return "…";
  }
  static void Say(Graphics g, string s, FontFamily f, float px, Color c, float cx, float top, FontStyle st = FontStyle.Regular) {
    if (string.IsNullOrEmpty(s)) return;
    using (var p = TextPath(s, f, px, cx, top, st)) using (var b = new SolidBrush(c)) g.FillPath(b, p);
  }

  void DrawLabel(Graphics g, Tool t, double mid, bool on) {
    float rm = (R0 + R1) / 2 + 6, mx = (float)(Math.Cos(mid) * rm), my = (float)(Math.Sin(mid) * rm);
    var lines = Wrap(t.Name, 13);
    float lh = 18, top = my - (30 + lines.Count * lh) / 2;
    Color cc; if (!Cat.TryGetValue(t.Cat ?? "", out cc)) cc = Grey;
    DrawGlyph(g, t.Cat, mx - 11, top, on ? Color.White : cc);
    for (int k = 0; k < lines.Count; k++) Say(g, Fit(lines[k], Semi, 14.5f, 112), Semi, 14.5f, Color.FromArgb(246, 247, 248), mx, top + 28 + k * lh);
  }
  static List<string> Wrap(string s, int n) {
    var outp = new List<string>(); string l = "";
    foreach (var w in s.Split(' ')) { if (l.Length > 0 && (l + " " + w).Length > n) { outp.Add(l); l = w; } else l = l.Length > 0 ? l + " " + w : w; }
    if (l.Length > 0) outp.Add(l);
    return outp.Count > 3 ? outp.GetRange(0, 3) : outp;
  }

  // the category icons from Sheetring, drawn on a 24-unit grid
  static void DrawGlyph(Graphics g, string cat, float x, float y, Color col) {
    var st = g.Save(); g.TranslateTransform(x, y); g.ScaleTransform(22 / 24f, 22 / 24f);
    using (var p = new Pen(col, 2.2f) { LineJoin = LineJoin.Round, StartCap = LineCap.Round, EndCap = LineCap.Round }) {
      switch (cat) {
        case "video": RoundRect(g, p, 3, 6, 13, 12, 2); g.DrawLines(p, Pts(16, 10, 21, 7, 21, 17, 16, 14)); break;
        case "audio": g.DrawLines(p, Pts(9, 18, 9, 5, 21, 3, 21, 16)); g.DrawEllipse(p, 3, 15, 6, 6); g.DrawEllipse(p, 15, 13, 6, 6); break;
        case "image": RoundRect(g, p, 3, 4, 18, 16, 2); g.DrawEllipse(p, 7, 8, 4, 4); g.DrawLines(p, Pts(21, 16, 16, 11, 7, 20)); break;
        case "pdf": g.DrawLines(p, Pts(14, 3, 5, 3, 5, 21, 19, 21, 19, 8, 14, 3, 14, 8, 19, 8)); g.DrawLine(p, 8, 14, 16, 14); g.DrawLine(p, 8, 17, 13, 17); break;
        case "text": g.DrawLine(p, 4, 6, 20, 6); g.DrawLine(p, 4, 12, 20, 12); g.DrawLine(p, 4, 18, 14, 18); break;
        case "dev": g.DrawLines(p, Pts(8, 8, 4, 12, 8, 16)); g.DrawLines(p, Pts(16, 8, 20, 12, 16, 16)); g.DrawLine(p, 13, 5, 11, 19); break;
        default: g.DrawLines(p, Pts(3, 7, 3, 19, 21, 19, 21, 9, 11, 9, 9, 6, 3, 6, 3, 7)); break;
      }
    }
    g.Restore(st);
  }
  static PointF[] Pts(params float[] v) { var r = new PointF[v.Length / 2]; for (int i = 0; i < r.Length; i++) r[i] = new PointF(v[2 * i], v[2 * i + 1]); return r; }
  static void RoundRect(Graphics g, Pen p, float x, float y, float w, float h, float r) {
    using (var path = new GraphicsPath()) {
      path.AddArc(x, y, 2 * r, 2 * r, 180, 90); path.AddArc(x + w - 2 * r, y, 2 * r, 2 * r, 270, 90);
      path.AddArc(x + w - 2 * r, y + h - 2 * r, 2 * r, 2 * r, 0, 90); path.AddArc(x, y + h - 2 * r, 2 * r, 2 * r, 90, 90); path.CloseFigure();
      g.DrawPath(p, path);
    }
  }

  void DrawHub(Graphics g) {
    float r = R0 - 8;
    using (var b = new SolidBrush(hover == -1 ? InkHover : Color.FromArgb(11, 12, 13))) g.FillEllipse(b, -r, -r, 2 * r, 2 * r);
    using (var p = new Pen(hover == -1 ? Color.White : Color.FromArgb(170, 232, 37, 26), 2) { DashStyle = DashStyle.Dash }) g.DrawEllipse(p, -r + 1, -r + 1, 2 * r - 2, 2 * r - 2);
    string name = paths == null || paths.Count == 0 ? "" : paths.Count == 1 ? Path.GetFileName(paths[0]) : paths.Count + " files";
    string ext = paths != null && paths.Count == 1 ? Path.GetExtension(paths[0]).TrimStart('.').ToUpperInvariant() : "";
    if (ext.Length > 5) ext = ext.Substring(0, 5);
    float y = -27;
    if (ext.Length > 0) {
      float w = TextWidth(ext, Heavy, 11.5f, FontStyle.Bold) + 12, h = 19, x = -w / 2;
      using (var path = new GraphicsPath()) {
        path.AddArc(x, y, 8, 8, 180, 90); path.AddArc(x + w - 8, y, 8, 8, 270, 90); path.AddArc(x + w - 8, y + h - 8, 8, 8, 0, 90); path.AddArc(x, y + h - 8, 8, 8, 90, 90); path.CloseFigure();
        using (var b = new SolidBrush(Red)) g.FillPath(b, path);
      }
      Say(g, ext, Heavy, 11.5f, Color.White, 0, y + 2.5f, FontStyle.Bold);
      y += 25;
    } else y = -16;
    Say(g, Fit(name, Semi, 14f, 2 * r - 22), Semi, 14f, Color.White, 0, y);
    Say(g, tools.Count > 0 ? "Drop on a tool" : "Drop to open", Body, 12f, Grey, 0, y + 21);
  }
}

static class Native {
  [StructLayout(LayoutKind.Sequential)] public struct POINT { public int X, Y; }
  [StructLayout(LayoutKind.Sequential)] public struct SIZE { public int cx, cy; }
  [StructLayout(LayoutKind.Sequential, Pack = 1)] public struct BLEND { public byte Op, Flags, Alpha, Format; }
  [DllImport("user32.dll")] public static extern short GetAsyncKeyState(int k);
  [DllImport("user32.dll")] public static extern int GetSystemMetrics(int i);
  [DllImport("user32.dll")] public static extern IntPtr WindowFromPoint(POINT p);
  [DllImport("user32.dll")] public static extern IntPtr GetAncestor(IntPtr h, uint f);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int cmd);
  [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr h, IntPtr after, int x, int y, int w, int hh, uint f);
  [DllImport("user32.dll")] static extern IntPtr SetProcessDpiAwarenessContext(IntPtr v);
  [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] static extern IntPtr MonitorFromPoint(POINT p, uint f);
  [DllImport("shcore.dll")] static extern int GetDpiForMonitor(IntPtr m, int type, out uint x, out uint y);
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern int GetCurrentPackageFullName(ref int len, StringBuilder name);
  [DllImport("user32.dll")] public static extern bool UpdateLayeredWindow(IntPtr h, IntPtr dst, ref POINT pd, ref SIZE ps, IntPtr src, ref POINT pp, int key, ref BLEND b, int flags);
  [DllImport("user32.dll")] public static extern IntPtr GetDC(IntPtr h);
  [DllImport("user32.dll")] public static extern int ReleaseDC(IntPtr h, IntPtr dc);
  [DllImport("gdi32.dll")] public static extern IntPtr CreateCompatibleDC(IntPtr dc);
  [DllImport("gdi32.dll")] public static extern bool DeleteDC(IntPtr dc);
  [DllImport("gdi32.dll")] public static extern IntPtr SelectObject(IntPtr dc, IntPtr o);
  [DllImport("gdi32.dll")] public static extern bool DeleteObject(IntPtr o);

  public static string ClassOf(IntPtr h) { var s = new StringBuilder(256); GetClassName(h, s, 256); return s.ToString(); }
  public static bool LeftDown() { return (GetAsyncKeyState(GetSystemMetrics(23 /*SWAPBUTTON*/) != 0 ? 2 : 1) & 0x8000) != 0; }
  public static void DpiAware() { try { if (SetProcessDpiAwarenessContext(new IntPtr(-4)) != IntPtr.Zero) return; } catch { } try { SetProcessDPIAware(); } catch { } }
  public static float ScaleAt(Point p) {
    try { uint x, y; if (GetDpiForMonitor(MonitorFromPoint(new POINT { X = p.X, Y = p.Y }, 2), 0, out x, out y) == 0) return x / 96f; } catch { }
    return 1;
  }
  public static bool InPackage() {
    try { int len = 0; return GetCurrentPackageFullName(ref len, null) != 15700 /*APPMODEL_ERROR_NO_PACKAGE*/; } catch { return false; }
  }

  // Which File Explorer tab a ShellWindows entry is: ask it for its browser window.
  [ComImport, Guid("6D5140C1-7436-11CE-8034-00AA006009FA"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IServiceProvider { [PreserveSig] int QueryService(ref Guid sid, ref Guid iid, [MarshalAs(UnmanagedType.IUnknown)] out object o); }
  [ComImport, Guid("000214E2-0000-0000-C000-000000000046"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IShellBrowser { [PreserveSig] int GetWindow(out IntPtr hwnd); }
  public static IntPtr TabOf(object w) {
    try {
      var sp = w as IServiceProvider; if (sp == null) return IntPtr.Zero;
      Guid sid = new Guid("4C96BE40-915C-11CF-99D3-00AA004AE837"), iid = typeof(IShellBrowser).GUID; object o;
      if (sp.QueryService(ref sid, ref iid, out o) != 0) return IntPtr.Zero;
      IntPtr h; ((IShellBrowser)o).GetWindow(out h); return h;
    } catch { return IntPtr.Zero; }
  }
}
