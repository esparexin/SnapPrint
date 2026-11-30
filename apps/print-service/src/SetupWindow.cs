using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Windows.Forms;

namespace SnapPrint.Service
{
    public class SetupWindow : Form
    {
        private readonly PrintEngine engine;
        private readonly NotifyIcon notifyIcon;
        private Label lblStatus;
        private Panel pnlPairing;
        private Panel pnlPaired;
        private TextBox txtPairCode;
        private Label lblStudioInfo;
        private ListBox lstPrinters;
        private System.Windows.Forms.Timer refreshTimer;

        public SetupWindow(PrintEngine engine)
        {
            this.engine = engine;

            Text = "SnapPrint By Palnadu.dev";
            Width = 460;
            Height = 580;
            StartPosition = FormStartPosition.CenterScreen;
            FormBorderStyle = FormBorderStyle.FixedSingle;
            MaximizeBox = false;
            Font = new Font("Segoe UI", 9F);
            Icon = LoadAppIcon();

            var menu = new ContextMenuStrip();
            menu.Items.Add("Open Setup Window", null, (s, e) => RestoreWindow());
            menu.Items.Add("Open Operator Dashboard", null, (s, e) => OpenDashboard());
            menu.Items.Add(new ToolStripSeparator());
            menu.Items.Add("Exit SnapPrint", null, (s, e) => ExitApplication());

            notifyIcon = new NotifyIcon
            {
                Icon = Icon,
                ContextMenuStrip = menu,
                Text = "SnapPrint By Palnadu.dev",
                Visible = true
            };
            notifyIcon.DoubleClick += (s, e) => RestoreWindow();

            InitControls();
            RefreshState();

            refreshTimer = new System.Windows.Forms.Timer { Interval = 4000 };
            refreshTimer.Tick += (s, e) => RefreshPrintersList();
            refreshTimer.Start();

            engine.Start();
        }

        private void InitControls()
        {
            // Increased title bar / header height to 82px with SnapPrint By Palnadu.dev branding
            var header = new Panel { Dock = DockStyle.Top, Height = 82, BackColor = Color.FromArgb(15, 23, 42) };
            var lblTitle = new Label { Text = "SnapPrint", ForeColor = Color.White, Font = new Font("Segoe UI", 16F, FontStyle.Bold), Left = 18, Top = 14, AutoSize = true };
            var lblSub = new Label { Text = "By Palnadu.dev", ForeColor = Color.FromArgb(56, 189, 248), Font = new Font("Segoe UI", 10F, FontStyle.Bold), Left = 20, Top = 46, AutoSize = true };
            header.Controls.AddRange(new Control[] { lblTitle, lblSub });

            lblStatus = new Label { Left = 16, Top = 96, Width = 412, Height = 28, TextAlign = ContentAlignment.MiddleLeft, Font = new Font("Segoe UI", 9F, FontStyle.Bold), BackColor = Color.FromArgb(241, 245, 249), Padding = new Padding(8, 0, 0, 0) };

            // Pairing Panel
            pnlPairing = new Panel { Left = 16, Top = 132, Width = 412, Height = 100, BorderStyle = BorderStyle.FixedSingle };
            var lblPairHint = new Label { Text = "Enter 14-char Pairing Key from Operator Dashboard:", Left = 10, Top = 10, AutoSize = true, Font = new Font("Segoe UI", 8.5F, FontStyle.Bold) };
            txtPairCode = new TextBox { Left = 10, Top = 32, Width = 260, Font = new Font("Consolas", 12F, FontStyle.Bold), CharacterCasing = CharacterCasing.Upper };
            var btnPair = new Button { Text = "Pair Device", Left = 280, Top = 30, Width = 118, Height = 30, BackColor = Color.FromArgb(2, 132, 199), ForeColor = Color.White, FlatStyle = FlatStyle.Flat, Font = new Font("Segoe UI", 9F, FontStyle.Bold) };
            btnPair.Click += (s, e) => ExecutePairing();
            var lblPairSub = new Label { Text = "Operator Dashboard -> Hardware Fleet -> [+ Pair Workstation]", Left = 10, Top = 70, AutoSize = true, ForeColor = Color.FromArgb(100, 116, 139), Font = new Font("Segoe UI", 8F) };
            pnlPairing.Controls.AddRange(new Control[] { lblPairHint, txtPairCode, btnPair, lblPairSub });

            // Paired Panel
            pnlPaired = new Panel { Left = 16, Top = 132, Width = 412, Height = 100, BorderStyle = BorderStyle.FixedSingle, Visible = false };
            lblStudioInfo = new Label { Left = 10, Top = 12, Width = 260, Height = 48, Font = new Font("Segoe UI", 9F) };
            var btnUnbind = new Button { Text = "Unbind PC", Left = 280, Top = 30, Width = 118, Height = 30, BackColor = Color.FromArgb(239, 68, 68), ForeColor = Color.White, FlatStyle = FlatStyle.Flat, Font = new Font("Segoe UI", 9F, FontStyle.Bold) };
            btnUnbind.Click += (s, e) => ExecuteUnbind();
            var lblBoundNote = new Label { Text = "Single-PC Binding active. Protected by Windows DPAPI.", Left = 10, Top = 70, AutoSize = true, ForeColor = Color.FromArgb(22, 101, 52), Font = new Font("Segoe UI", 8F) };
            pnlPaired.Controls.AddRange(new Control[] { lblStudioInfo, btnUnbind, lblBoundNote });

            // Printers List
            var lblPrinters = new Label { Text = "Discovered Physical & Network Printers:", Left = 16, Top = 242, AutoSize = true, Font = new Font("Segoe UI", 9F, FontStyle.Bold) };
            lstPrinters = new ListBox { Left = 16, Top = 264, Width = 412, Height = 186, Font = new Font("Consolas", 8.5F) };

            // Footer
            var btnDash = new Button { Text = "Operator Dashboard", Left = 16, Top = 466, Width = 170, Height = 36, Font = new Font("Segoe UI", 9F, FontStyle.Bold) };
            btnDash.Click += (s, e) => OpenDashboard();
            var btnMin = new Button { Text = "Minimize to Tray", Left = 258, Top = 466, Width = 170, Height = 36, Font = new Font("Segoe UI", 9F) };
            btnMin.Click += (s, e) => Hide();

            Controls.AddRange(new Control[] { header, lblStatus, pnlPairing, pnlPaired, lblPrinters, lstPrinters, btnDash, btnMin });
        }

        public void RestoreWindow()
        {
            Show();
            WindowState = FormWindowState.Normal;
            BringToFront();
            Activate();
        }

        private void RefreshState()
        {
            string token = engine.Client.GetDeviceToken();
            bool isPaired = !string.IsNullOrEmpty(token);

            if (isPaired)
            {
                lblStatus.Text = "Status: Online (Connected to Fastify Spooler)";
                lblStatus.ForeColor = Color.FromArgb(22, 101, 52);
                lblStatus.BackColor = Color.FromArgb(220, 252, 231);
                lblStudioInfo.Text = string.Format("Studio: {0}\nDevice ID: {1}", engine.Client.Config.StudioName ?? engine.Client.Config.StudioId, engine.Client.Config.DeviceId);
                pnlPairing.Visible = false;
                pnlPaired.Visible = true;
            }
            else
            {
                lblStatus.Text = "Status: Workstation Not Paired (Standby)";
                lblStatus.ForeColor = Color.FromArgb(185, 28, 28);
                lblStatus.BackColor = Color.FromArgb(254, 226, 226);
                pnlPairing.Visible = true;
                pnlPaired.Visible = false;
            }
            RefreshPrintersList();
        }

        private void RefreshPrintersList()
        {
            try
            {
                var printers = Win32Spooler.GetDiscoveredPrinters();
                lstPrinters.Items.Clear();
                foreach (var p in printers)
                {
                    string alert = string.IsNullOrEmpty(p.HardwareAlert) ? "" : string.Format(" [{0}]", p.HardwareAlert.ToUpperInvariant());
                    string line = string.Format("{0,-24} | {1,-7} | {2}{3}", p.Name.Length > 24 ? p.Name.Substring(0, 24) : p.Name, p.Status, p.ConnectionType.ToUpperInvariant(), alert);
                    lstPrinters.Items.Add(line);
                }
                if (printers.Count == 0) lstPrinters.Items.Add("No local or network printers discovered.");
            }
            catch { }
        }

        private void ExecutePairing()
        {
            string code = txtPairCode.Text.Trim();
            if (string.IsNullOrEmpty(code))
            {
                MessageBox.Show("Please enter the 14-character Pairing Key from the dashboard.", "Pairing", MessageBoxButtons.OK, MessageBoxIcon.Warning);
                return;
            }

            try
            {
                if (engine.Client.Enroll(code))
                {
                    RefreshState();
                    notifyIcon.ShowBalloonTip(3000, "SnapPrint", "Workstation paired successfully!", ToolTipIcon.Info);
                    MessageBox.Show("Workstation successfully paired with " + (engine.Client.Config.StudioName ?? "Studio") + "!", "SnapPrint Paired", MessageBoxButtons.OK, MessageBoxIcon.Information);
                }
            }
            catch (Exception ex)
            {
                MessageBox.Show("Pairing failed: " + ex.Message, "Pairing Error", MessageBoxButtons.OK, MessageBoxIcon.Error);
            }
        }

        private void ExecuteUnbind()
        {
            if (MessageBox.Show("Are you sure you want to unbind this workstation?", "Unbind Workstation", MessageBoxButtons.YesNo, MessageBoxIcon.Question) == DialogResult.Yes)
            {
                engine.Client.ClearCredentials();
                RefreshState();
                notifyIcon.ShowBalloonTip(3000, "SnapPrint", "Workstation unbound.", ToolTipIcon.Info);
            }
        }

        private void OpenDashboard()
        {
            string targetUrl = "https://snap.palnadu.dev/operator";
            string apiUrl = engine.Client.Config.ApiUrl;
            if (!string.IsNullOrEmpty(apiUrl) && (apiUrl.Contains("localhost") || apiUrl.Contains("127.0.0.1")))
            {
                targetUrl = "http://localhost:3000/operator";
            }
            try { Process.Start(targetUrl); } catch { }
        }

        protected override void OnFormClosing(FormClosingEventArgs e)
        {
            if (e.CloseReason == CloseReason.UserClosing)
            {
                e.Cancel = true;
                Hide();
                notifyIcon.ShowBalloonTip(2000, "SnapPrint Running", "SnapPrint is still active in your system tray.", ToolTipIcon.Info);
            }
            base.OnFormClosing(e);
        }

        private void ExitApplication()
        {
            refreshTimer.Stop();
            engine.Stop();
            notifyIcon.Visible = false;
            notifyIcon.Dispose();
            Environment.Exit(0);
        }

        private Icon LoadAppIcon()
        {
            try
            {
                Icon ico = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
                if (ico != null) return ico;
            }
            catch { }
            return SystemIcons.Application;
        }
    }
}
