using System;
using System.Diagnostics;
using System.ServiceProcess;
using System.Threading;
using System.Windows.Forms;

namespace SnapPrint.Service
{
    public class SnapPrintWindowsService : ServiceBase
    {
        private readonly PrintEngine engine;

        public SnapPrintWindowsService(PrintEngine engine)
        {
            this.engine = engine;
            ServiceName = "SnapPrintWindowsService";
        }

        protected override void OnStart(string[] args)
        {
            engine.Start();
        }

        protected override void OnStop()
        {
            engine.Stop();
        }
    }

    public static class Program
    {
        private const string ShowWindowEventName = "SnapPrintServiceShowWindowEvent";
        private static Mutex singleInstanceMutex;
        internal static EventWaitHandle ShowWindowEvent { get; private set; }

        public static void ReleaseSingleInstanceMutex()
        {
            if (ShowWindowEvent != null)
            {
                try { ShowWindowEvent.Dispose(); } catch { }
                ShowWindowEvent = null;
            }
            try
            {
                if (singleInstanceMutex != null)
                {
                    singleInstanceMutex.ReleaseMutex();
                    singleInstanceMutex.Dispose();
                    singleInstanceMutex = null;
                }
            }
            catch { }
        }

        private static bool TrySignalExistingWindow()
        {
            try
            {
                using (var ev = EventWaitHandle.OpenExisting(ShowWindowEventName))
                {
                    ev.Set();
                    return true;
                }
            }
            catch { return false; }
        }

        [STAThread]
        public static void Main(string[] args)
        {
            bool isService = false;
            string customApiUrl = null;

            for (int i = 0; i < args.Length; i++)
            {
                if (args[i].Equals("--service", StringComparison.OrdinalIgnoreCase)) isService = true;
                if (args[i].Equals("--api-url", StringComparison.OrdinalIgnoreCase) && i + 1 < args.Length)
                {
                    customApiUrl = args[i + 1];
                    i++;
                }
            }

            var client = new FastifyClient();
            if (!string.IsNullOrEmpty(customApiUrl))
            {
                client.Config.ApiUrl = customApiUrl;
                client.SaveConfig();
            }

            var engine = new PrintEngine(client);

            if (isService)
            {
                ServiceBase.Run(new SnapPrintWindowsService(engine));
                return;
            }

            bool createdNew;
            singleInstanceMutex = new Mutex(true, "Global\\SnapPrintServiceSingletonMutex", out createdNew);
            if (!createdNew)
            {
                if (TrySignalExistingWindow()) return;
                var cur = Process.GetCurrentProcess();
                foreach (var p in Process.GetProcessesByName(cur.ProcessName))
                {
                    if (p.Id != cur.Id && p.MainWindowHandle != IntPtr.Zero)
                    {
                        Win32Native.ShowWindow(p.MainWindowHandle, Win32Native.SW_RESTORE);
                        Win32Native.SetForegroundWindow(p.MainWindowHandle);
                        return;
                    }
                }
                MessageBox.Show(
                    "SnapPrint is already running in your taskbar system tray.\nLook near the Windows clock on the bottom-right taskbar.",
                    "SnapPrint Active",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Information
                );
                return;
            }

            try { ShowWindowEvent = new EventWaitHandle(false, EventResetMode.AutoReset, ShowWindowEventName); }
            catch { }

            Win32Native.TryEnableDpiAwareness();
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            Application.SetUnhandledExceptionMode(UnhandledExceptionMode.CatchException);
            Application.ThreadException += (s, e) => { };
            AppDomain.CurrentDomain.UnhandledException += (s, e) => { };

            Application.Run(new SetupWindow(engine));
        }
    }
}
