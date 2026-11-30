using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.ServiceProcess;
using System.Threading;
using System.Windows.Forms;

namespace SnapPrint.Service
{
    public class PrintEngine
    {
        private readonly FastifyClient client;
        private Thread workerThread;
        private volatile bool isRunning;

        public FastifyClient Client { get { return client; } }
        public bool IsRunning { get { return isRunning; } }

        public PrintEngine(FastifyClient client)
        {
            this.client = client;
        }

        public void Start()
        {
            if (isRunning) return;
            isRunning = true;
            workerThread = new Thread(WorkerLoop) { IsBackground = true };
            workerThread.Start();
        }

        public void Stop()
        {
            isRunning = false;
        }

        private void WorkerLoop()
        {
            int tick = 0;
            while (isRunning)
            {
                try
                {
                    string token = client.GetDeviceToken();
                    if (!string.IsNullOrEmpty(token))
                    {
                        if (tick % 10 == 0) // Every 30 seconds (10 * 3s)
                        {
                            client.SendHeartbeat();
                            var printers = Win32Spooler.GetDiscoveredPrinters();
                            client.SyncPrinters(printers);
                        }

                        // Poll pending jobs every 3 seconds
                        var jobs = client.FetchPendingJobs();
                        foreach (var job in jobs)
                        {
                            ExecuteJob(job);
                        }
                    }
                }
                catch
                {
                    // Non-fatal exception in poll loop
                }

                tick++;
                Thread.Sleep(3000);
            }
        }

        private void ExecuteJob(PrintJobItem job)
        {
            string ext = Path.GetExtension(job.filename);
            if (string.IsNullOrEmpty(ext)) ext = ".pdf";
            string tempFile = Path.Combine(Path.GetTempPath(), string.Format("snapprint_{0}_{1}", job.jobId, Path.GetFileName(job.filename)));

            try
            {
                client.UpdateJobStatus(job.jobId, "processing", 1, 1);
                if (client.DownloadDocument(job.jobId, tempFile))
                {
                    bool isDuplex = string.Equals(job.sides, "double", StringComparison.OrdinalIgnoreCase);
                    int copies = Math.Max(1, job.copies);

                    if (ext.Equals(".png", StringComparison.OrdinalIgnoreCase) ||
                        ext.Equals(".jpg", StringComparison.OrdinalIgnoreCase) ||
                        ext.Equals(".jpeg", StringComparison.OrdinalIgnoreCase))
                    {
                        Win32Spooler.PrintImageDocument(job.printerName, tempFile, copies, isDuplex);
                    }
                    else
                    {
                        byte[] bytes = File.ReadAllBytes(tempFile);
                        Win32Spooler.SendRawBytesToPrinter(job.printerName, job.filename, bytes);
                    }

                    client.UpdateJobStatus(job.jobId, "completed", 1, 1);
                }
                else
                {
                    client.UpdateJobStatus(job.jobId, "failed", 0, 1, "Failed to download document from server.");
                }
            }
            catch (Exception ex)
            {
                client.UpdateJobStatus(job.jobId, "failed", 0, 1, ex.Message);
            }
            finally
            {
                try { if (File.Exists(tempFile)) File.Delete(tempFile); } catch { }
            }
        }
    }

    public class SnapPrintWindowsService : ServiceBase
    {
        private readonly PrintEngine engine;

        public SnapPrintWindowsService(PrintEngine engine)
        {
            this.engine = engine;
            this.ServiceName = "SnapPrintPrintService";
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

    public class MainForm : Form
    {
        private readonly PrintEngine engine;
        private readonly NotifyIcon trayIcon;
        private TextBox txtPairingCode;
        private Button btnConnect;
        private Label lblStatus;
        private ListBox lstPrinters;
        private Button btnUnbind;

        public MainForm(PrintEngine engine)
        {
            this.engine = engine;
            this.Text = "SnapPrint Desktop Print Agent";
            this.Size = new Size(520, 600);
            this.StartPosition = FormStartPosition.CenterScreen;
            this.FormBorderStyle = FormBorderStyle.FixedDialog;
            this.MaximizeBox = false;

            string icoPath = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "assets", "SnapPrint.ico");
            Icon appIcon = File.Exists(icoPath) ? new Icon(icoPath) : SystemIcons.Application;
            this.Icon = appIcon;

            trayIcon = new NotifyIcon
            {
                Icon = appIcon,
                Text = "SnapPrint Print Agent",
                Visible = true
            };

            var menu = new ContextMenuStrip();
            menu.Items.Add("Open SnapPrint").Click += (s, e) => { ShowForm(); };
            menu.Items.Add(new ToolStripSeparator());
            menu.Items.Add("Unpair Workstation").Click += (s, e) => { Unpair(); };
            menu.Items.Add("Exit Tray (Keep Service Running)").Click += (s, e) => { trayIcon.Visible = false; Application.Exit(); };
            menu.Items.Add("Shut Down Agent").Click += (s, e) => { engine.Stop(); trayIcon.Visible = false; Application.Exit(); };
            trayIcon.ContextMenuStrip = menu;
            trayIcon.DoubleClick += (s, e) => { ShowForm(); };

            BuildUI();
            RefreshState();
        }

        private void BuildUI()
        {
            Label lblTitle = new Label { Text = "SnapPrint Hardware Service", Font = new Font("Segoe UI", 14, FontStyle.Bold), Location = new Point(20, 15), AutoSize = true };
            this.Controls.Add(lblTitle);

            lblStatus = new Label { Font = new Font("Segoe UI", 10), Location = new Point(20, 50), Size = new Size(460, 40) };
            this.Controls.Add(lblStatus);

            txtPairingCode = new TextBox { Font = new Font("Consolas", 14), Location = new Point(20, 100), Size = new Size(280, 35) };
            this.Controls.Add(txtPairingCode);

            btnConnect = new Button { Text = "Paste & Connect", Font = new Font("Segoe UI", 10, FontStyle.Bold), Location = new Point(310, 98), Size = new Size(170, 35), BackColor = Color.FromArgb(2, 132, 199), ForeColor = Color.White, FlatStyle = FlatStyle.Flat };
            btnConnect.Click += (s, e) => { Connect(); };
            this.Controls.Add(btnConnect);

            btnUnbind = new Button { Text = "Unpair Workstation", Font = new Font("Segoe UI", 9), Location = new Point(20, 145), Size = new Size(160, 30), ForeColor = Color.DarkRed, Visible = false };
            btnUnbind.Click += (s, e) => { Unpair(); };
            this.Controls.Add(btnUnbind);

            Label lblPrinters = new Label { Text = "Local Spooler Printers:", Font = new Font("Segoe UI", 10, FontStyle.Bold), Location = new Point(20, 195), AutoSize = true };
            this.Controls.Add(lblPrinters);

            lstPrinters = new ListBox { Font = new Font("Segoe UI", 9), Location = new Point(20, 225), Size = new Size(460, 280) };
            this.Controls.Add(lstPrinters);
        }

        private void ShowForm()
        {
            this.Show();
            this.WindowState = FormWindowState.Normal;
            this.BringToFront();
            RefreshState();
        }

        private void RefreshState()
        {
            string token = engine.Client.GetDeviceToken();
            bool isPaired = !string.IsNullOrEmpty(token);

            if (isPaired)
            {
                lblStatus.Text = string.Format("Connected to: {0}\nWorkstation: {1} (Online)", engine.Client.Config.StudioName, Environment.MachineName);
                lblStatus.ForeColor = Color.DarkGreen;
                txtPairingCode.Visible = false;
                btnConnect.Visible = false;
                btnUnbind.Visible = true;
            }
            else
            {
                lblStatus.Text = "Not connected. Enter pairing code from Operator Dashboard:";
                lblStatus.ForeColor = Color.FromArgb(71, 85, 105);
                txtPairingCode.Visible = true;
                btnConnect.Visible = true;
                btnUnbind.Visible = false;
            }

            lstPrinters.Items.Clear();
            var list = Win32Spooler.GetDiscoveredPrinters();
            foreach (var p in list)
            {
                lstPrinters.Items.Add(string.Format("{0} [{1}] - {2} ({3})", p.Name, p.ConnectionType.ToUpper(), p.Status.ToUpper(), p.DisplayMessage));
            }
        }

        private void Connect()
        {
            string code = Clipboard.ContainsText() ? Clipboard.GetText().Trim() : txtPairingCode.Text.Trim();
            if (string.IsNullOrEmpty(code)) code = txtPairingCode.Text.Trim();

            if (string.IsNullOrEmpty(code))
            {
                MessageBox.Show("Please enter or copy a pairing code (SNAP-XXXX-XXXX).", "Pairing Required", MessageBoxButtons.OK, MessageBoxIcon.Information);
                return;
            }

            try
            {
                txtPairingCode.Text = code;
                if (engine.Client.Enroll(code))
                {
                    MessageBox.Show("Workstation successfully paired with studio!", "Connected", MessageBoxButtons.OK, MessageBoxIcon.Information);
                    RefreshState();
                }
            }
            catch (Exception ex)
            {
                MessageBox.Show("Connection failed: " + ex.Message, "Error", MessageBoxButtons.OK, MessageBoxIcon.Error);
            }
        }

        private void Unpair()
        {
            if (MessageBox.Show("Are you sure you want to unpair this workstation from the studio?", "Confirm Unpair", MessageBoxButtons.YesNo, MessageBoxIcon.Warning) == DialogResult.Yes)
            {
                engine.Client.ClearCredentials();
                RefreshState();
            }
        }

        protected override void OnFormClosing(FormClosingEventArgs e)
        {
            if (e.CloseReason == CloseReason.UserClosing)
            {
                e.Cancel = true;
                this.Hide();
                trayIcon.ShowBalloonTip(2000, "SnapPrint Running", "SnapPrint is active in the system tray.", ToolTipIcon.Info);
            }
            else
            {
                base.OnFormClosing(e);
            }
        }
    }

    public static class Program
    {
        [STAThread]
        public static void Main(string[] args)
        {
            var client = new FastifyClient();
            var engine = new PrintEngine(client);
            engine.Start();

            if (!Environment.UserInteractive)
            {
                ServiceBase.Run(new SnapPrintWindowsService(engine));
            }
            else
            {
                Application.EnableVisualStyles();
                Application.SetCompatibleTextRenderingDefault(false);
                Application.Run(new MainForm(engine));
            }
        }
    }
}
