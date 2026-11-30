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
        private static Mutex singleInstanceMutex;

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
                MessageBox.Show(
                    "SnapPrint Print Service is already running in your system tray.\nDouble-click the green SnapPrint icon near the Windows clock to view status.",
                    "SnapPrint Active",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Information
                );
                return;
            }

            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            Application.Run(new SetupWindow(engine));
        }
    }
}
