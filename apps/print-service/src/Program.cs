using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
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

    public class TrayAppContext : ApplicationContext
    {
        private readonly NotifyIcon notifyIcon;
        private readonly PrintEngine engine;

        public TrayAppContext(PrintEngine engine)
        {
            this.engine = engine;

            var menu = new ContextMenuStrip();
            var statusItem = new ToolStripMenuItem("Status: Loading...");
            statusItem.Enabled = false;

            var pairItem = new ToolStripMenuItem("Pair Workstation (Enter Code)...", null, (s, e) => ShowPairingDialog());
            var unpairItem = new ToolStripMenuItem("Unbind Workstation", null, (s, e) => UnpairWorkstation());
            var dashItem = new ToolStripMenuItem("Open Operator Dashboard", null, (s, e) => OpenDashboard());
            var exitItem = new ToolStripMenuItem("Exit SnapPrint Service", null, (s, e) => ExitApp());

            menu.Items.AddRange(new ToolStripItem[] {
                statusItem,
                new ToolStripSeparator(),
                pairItem,
                unpairItem,
                dashItem,
                new ToolStripSeparator(),
                exitItem
            });

            menu.Opening += (s, e) =>
            {
                string token = engine.Client.GetDeviceToken();
                bool isPaired = !string.IsNullOrEmpty(token);
                statusItem.Text = isPaired
                    ? string.Format("Status: Online ({0})", engine.Client.Config.StudioName ?? engine.Client.Config.StudioId)
                    : "Status: Workstation Unbound";
                pairItem.Visible = !isPaired;
                unpairItem.Visible = isPaired;
            };

            notifyIcon = new NotifyIcon
            {
                Icon = LoadAppIcon(),
                ContextMenuStrip = menu,
                Text = "SnapPrint Native Print Service",
                Visible = true
            };

            notifyIcon.DoubleClick += (s, e) => OpenDashboard();
            engine.Start();

            string currentToken = engine.Client.GetDeviceToken();
            if (string.IsNullOrEmpty(currentToken))
            {
                notifyIcon.ShowBalloonTip(4000, "SnapPrint Workstation", "Print Service ready. Right-click tray icon to pair your studio.", ToolTipIcon.Info);
            }
        }

        private Icon LoadAppIcon()
        {
            try
            {
                string exePath = Application.ExecutablePath;
                Icon fromExe = Icon.ExtractAssociatedIcon(exePath);
                if (fromExe != null) return fromExe;
            }
            catch { }
            return SystemIcons.Application;
        }

        private void ShowPairingDialog()
        {
            var form = new Form
            {
                Text = "Pair SnapPrint Workstation",
                FormBorderStyle = FormBorderStyle.FixedDialog,
                MaximizeBox = false,
                MinimizeBox = false,
                StartPosition = FormStartPosition.CenterScreen,
                Width = 420,
                Height = 210,
                Font = new Font("Segoe UI", 9F)
            };

            var lbl = new Label { Text = "Enter the 14-character Pairing Key from Operator Dashboard:", Dock = DockStyle.Top, Height = 40, Padding = new Padding(15, 10, 15, 0) };
            var txt = new TextBox { Width = 370, Left = 15, Top = 50, CharacterCasing = CharacterCasing.Upper, Font = new Font("Consolas", 12F, FontStyle.Bold) };
            var btnOk = new Button { Text = "Pair Device", Left = 175, Top = 95, Width = 100, Height = 32, DialogResult = DialogResult.OK };
            var btnCancel = new Button { Text = "Cancel", Left = 285, Top = 95, Width = 100, Height = 32, DialogResult = DialogResult.Cancel };

            form.Controls.AddRange(new Control[] { lbl, txt, btnOk, btnCancel });
            form.AcceptButton = btnOk;
            form.CancelButton = btnCancel;

            if (form.ShowDialog() == DialogResult.OK && !string.IsNullOrEmpty(txt.Text.Trim()))
            {
                try
                {
                    if (engine.Client.Enroll(txt.Text.Trim()))
                    {
                        notifyIcon.ShowBalloonTip(3000, "SnapPrint", "Workstation paired successfully!", ToolTipIcon.Info);
                    }
                }
                catch (Exception ex)
                {
                    MessageBox.Show("Pairing failed: " + ex.Message, "Pairing Error", MessageBoxButtons.OK, MessageBoxIcon.Error);
                }
            }
        }

        private void UnpairWorkstation()
        {
            if (MessageBox.Show("Are you sure you want to unbind this workstation?", "Unbind Workstation", MessageBoxButtons.YesNo, MessageBoxIcon.Question) == DialogResult.Yes)
            {
                engine.Client.ClearCredentials();
                notifyIcon.ShowBalloonTip(3000, "SnapPrint", "Workstation unbound.", ToolTipIcon.Info);
            }
        }

        private void OpenDashboard()
        {
            try { Process.Start(engine.Client.Config.ApiUrl); } catch { }
        }

        private void ExitApp()
        {
            engine.Stop();
            notifyIcon.Visible = false;
            notifyIcon.Dispose();
            Application.Exit();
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
                MessageBox.Show("SnapPrint Print Service is already running in your system tray.", "SnapPrint Active", MessageBoxButtons.OK, MessageBoxIcon.Information);
                return;
            }

            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            Application.Run(new TrayAppContext(engine));
        }
    }
}
