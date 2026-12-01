using System;
using System.Diagnostics;
using System.Drawing;
using System.Threading;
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
        private Button btnUpdate;
        private volatile bool isUpdating;
        private System.Windows.Forms.Timer refreshTimer;

        public SetupWindow(PrintEngine engine)
        {
            this.engine = engine;

            Text = "SnapPrint By Palnadu.dev";
            Width = 460;
            Height = 560;
            StartPosition = FormStartPosition.CenterScreen;
            FormBorderStyle = FormBorderStyle.FixedSingle;
            MaximizeBox = false;
            Font = new Font("Segoe UI", 9F);
            Icon = LoadAppIcon();

            var menu = new ContextMenuStrip();
            menu.Items.Add("Open Setup Window", null, (s, e) => RestoreWindow());
            menu.Items.Add("Open Operator Dashboard", null, (s, e) => OpenDashboard());
            menu.Items.Add("Check for Updates", null, (s, e) => CheckForUpdates());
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
            refreshTimer.Tick += (s, e) => { try { RefreshPrintersList(); } catch { } };
            refreshTimer.Start();

            engine.Start();
        }

        private void InitControls()
        {
            var header = new Panel { Dock = DockStyle.Top, Height = 80, BackColor = Color.FromArgb(15, 23, 42) };
            var lblTitle = new Label { Text = "SnapPrint", ForeColor = Color.White, Font = new Font("Segoe UI", 16F, FontStyle.Bold), Left = 18, Top = 14, AutoSize = true };
            var lblSub = new Label { Text = "By Palnadu.dev", ForeColor = Color.FromArgb(56, 189, 248), Font = new Font("Segoe UI", 10F, FontStyle.Bold), Left = 20, Top = 46, AutoSize = true };
            var lblVer = new Label
            {
                Text = string.Format("v{0}", SelfUpdater.GetCurrentVersion()),
                ForeColor = Color.FromArgb(148, 163, 184),
                Font = new Font("Segoe UI", 9F, FontStyle.Bold),
                Width = 100,
                Height = 20,
                Left = 328,
                Top = 28,
                TextAlign = ContentAlignment.MiddleRight
            };
            header.Controls.AddRange(new Control[] { lblTitle, lblSub, lblVer });

            lblStatus = new Label { Left = 16, Top = 94, Width = 412, Height = 28, TextAlign = ContentAlignment.MiddleLeft, Font = new Font("Segoe UI", 9F, FontStyle.Bold), Padding = new Padding(8, 0, 0, 0) };

            pnlPairing = new Panel { Left = 16, Top = 130, Width = 412, Height = 74, BorderStyle = BorderStyle.FixedSingle };
            var lblPairHint = new Label { Text = "Enter Pairing Key:", Left = 10, Top = 8, AutoSize = true, Font = new Font("Segoe UI", 9F, FontStyle.Bold) };
            txtPairCode = new TextBox { Left = 10, Top = 28, Width = 260, Font = new Font("Consolas", 12F, FontStyle.Bold), CharacterCasing = CharacterCasing.Upper };
            var btnPair = new Button { Text = "Pair Device", Left = 280, Top = 26, Width = 118, Height = 32, BackColor = Color.FromArgb(2, 132, 199), ForeColor = Color.White, FlatStyle = FlatStyle.Flat, Font = new Font("Segoe UI", 9F, FontStyle.Bold), Cursor = Cursors.Hand };
            btnPair.FlatAppearance.BorderSize = 0;
            btnPair.Click += (s, e) => ExecutePairing();
            pnlPairing.Controls.AddRange(new Control[] { lblPairHint, txtPairCode, btnPair });

            pnlPaired = new Panel { Left = 16, Top = 130, Width = 412, Height = 74, BorderStyle = BorderStyle.FixedSingle, Visible = false };
            lblStudioInfo = new Label { Left = 14, Top = 22, Width = 250, Height = 28, TextAlign = ContentAlignment.MiddleLeft, Font = new Font("Segoe UI", 10F, FontStyle.Bold) };
            var btnUnbind = new Button { Text = "Unbind PC", Left = 280, Top = 20, Width = 118, Height = 32, BackColor = Color.FromArgb(239, 68, 68), ForeColor = Color.White, FlatStyle = FlatStyle.Flat, Font = new Font("Segoe UI", 9F, FontStyle.Bold), Cursor = Cursors.Hand };
            btnUnbind.FlatAppearance.BorderSize = 0;
            btnUnbind.Click += (s, e) => ExecuteUnbind();
            pnlPaired.Controls.AddRange(new Control[] { lblStudioInfo, btnUnbind });

            var lblPrinters = new Label { Text = "Printers:", Left = 16, Top = 214, AutoSize = true, Font = new Font("Segoe UI", 9F, FontStyle.Bold) };
            lstPrinters = new ListBox { Left = 16, Top = 236, Width = 412, Height = 200, Font = new Font("Consolas", 8.5F), HorizontalScrollbar = true };

            var btnDash = new Button
            {
                Text = "Operator Dashboard",
                Left = 16,
                Top = 452,
                Width = 196,
                Height = 36,
                BackColor = Color.White,
                ForeColor = Color.FromArgb(15, 23, 42),
                FlatStyle = FlatStyle.Flat,
                Font = new Font("Segoe UI", 9F, FontStyle.Bold),
                Cursor = Cursors.Hand
            };
            btnDash.FlatAppearance.BorderColor = Color.FromArgb(2, 132, 199);
            btnDash.Click += (s, e) => OpenDashboard();

            btnUpdate = new Button
            {
                Text = "Check for Updates",
                Left = 232,
                Top = 452,
                Width = 196,
                Height = 36,
                BackColor = Color.FromArgb(248, 250, 252),
                ForeColor = Color.FromArgb(51, 65, 85),
                FlatStyle = FlatStyle.Flat,
                Font = new Font("Segoe UI", 9F, FontStyle.Bold),
                Cursor = Cursors.Hand
            };
            btnUpdate.FlatAppearance.BorderColor = Color.FromArgb(203, 213, 225);
            btnUpdate.Click += (s, e) => CheckForUpdates();

            Controls.AddRange(new Control[] { header, lblStatus, pnlPairing, pnlPaired, lblPrinters, lstPrinters, btnDash, btnUpdate });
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
                lblStatus.Text = "Status: Online";
                lblStatus.ForeColor = Color.FromArgb(21, 128, 61);
                lblStatus.BackColor = Color.FromArgb(220, 252, 231);
                lblStudioInfo.Text = string.Format("Studio: {0}", engine.Client.Config.StudioName ?? engine.Client.Config.StudioId);
                pnlPairing.Visible = false;
                pnlPaired.Visible = true;
            }
            else
            {
                lblStatus.Text = "Status: Not Paired";
                lblStatus.ForeColor = Color.FromArgb(185, 28, 28);
                lblStatus.BackColor = Color.FromArgb(254, 226, 226);
                pnlPairing.Visible = true;
                pnlPaired.Visible = false;
            }
            try { RefreshPrintersList(); } catch { }
        }

        private void RefreshPrintersList()
        {
            var printers = Win32Spooler.GetDiscoveredPrinters();
            lstPrinters.Items.Clear();
            foreach (var p in printers)
            {
                string alert = string.IsNullOrEmpty(p.HardwareAlert) || p.HardwareAlert == "none" ? "" : string.Format(" [{0}]", p.HardwareAlert.ToUpperInvariant());
                string line = string.Format("{0,-24} | {1,-7} | {2}{3}", p.Name.Length > 24 ? p.Name.Substring(0, 24) : p.Name, p.Status, p.ConnectionType.ToUpperInvariant(), alert);
                lstPrinters.Items.Add(line);
            }
            if (printers.Count == 0) lstPrinters.Items.Add("No printers detected.");
        }

        private void ExecutePairing()
        {
            string code = txtPairCode.Text.Trim();
            if (string.IsNullOrEmpty(code))
            {
                MessageBox.Show("Please enter the pairing key.", "Pairing", MessageBoxButtons.OK, MessageBoxIcon.Warning);
                return;
            }

            try
            {
                if (engine.Client.Enroll(code))
                {
                    RefreshState();
                    MessageBox.Show("Workstation paired successfully!", "SnapPrint", MessageBoxButtons.OK, MessageBoxIcon.Information);
                }
            }
            catch (Exception ex)
            {
                MessageBox.Show("Pairing failed: " + ex.Message, "Pairing Error", MessageBoxButtons.OK, MessageBoxIcon.Error);
            }
        }

        private void ExecuteUnbind()
        {
            if (MessageBox.Show("Unbind this workstation?", "Unbind", MessageBoxButtons.YesNo, MessageBoxIcon.Question) == DialogResult.Yes)
            {
                engine.Client.ClearCredentials();
                RefreshState();
            }
        }

        private void OpenDashboard()
        {
            string url = ConfigStore.ResolveOperatorDashboardUrl(engine.Client.Config);
            try { Process.Start(url); } catch { }
        }

        private void CheckForUpdates()
        {
            if (isUpdating) return;
            isUpdating = true;
            btnUpdate.Enabled = false;
            btnUpdate.Text = "Checking...";

            ThreadPool.QueueUserWorkItem(_ =>
            {
                string currentVer = SelfUpdater.GetCurrentVersion();
                string latestVer, dlUrl, sha256;
                bool hasUpdate = engine.Client.CheckUpdate(out latestVer, out dlUrl, out sha256);

                BeginInvoke(new Action(() =>
                {
                    if (!hasUpdate || string.IsNullOrEmpty(dlUrl))
                    {
                        ResetUpdateButton();
                        MessageBox.Show(
                            string.Format("You are running the latest version (v{0}).", currentVer),
                            "SnapPrint Up to Date",
                            MessageBoxButtons.OK,
                            MessageBoxIcon.Information
                        );
                        return;
                    }

                    string prompt = string.Format(
                        "A new version (v{0}) is available (current: v{1}).\n\nInstall silently and restart SnapPrint now?",
                        latestVer,
                        currentVer
                    );
                    if (MessageBox.Show(prompt, "Update Available", MessageBoxButtons.YesNo, MessageBoxIcon.Information) != DialogResult.Yes)
                    {
                        ResetUpdateButton();
                        return;
                    }

                    btnUpdate.Text = string.Format("Installing v{0}...", latestVer);
                    ThreadPool.QueueUserWorkItem(__ =>
                    {
                        string errorMessage;
                        bool ok = SelfUpdater.ApplyUpdate(dlUrl, sha256, out errorMessage);
                        BeginInvoke(new Action(() =>
                        {
                            if (ok)
                            {
                                ExitApplication();
                                return;
                            }
                            ResetUpdateButton();
                            MessageBox.Show(
                                string.Format("Silent update failed: {0}", errorMessage),
                                "Update Failed",
                                MessageBoxButtons.OK,
                                MessageBoxIcon.Error
                            );
                        }));
                    });
                }));
            });
        }

        private void ResetUpdateButton()
        {
            isUpdating = false;
            btnUpdate.Enabled = true;
            btnUpdate.Text = "Check for Updates";
        }

        protected override void OnFormClosing(FormClosingEventArgs e)
        {
            if (e.CloseReason == CloseReason.UserClosing)
            {
                var res = MessageBox.Show(
                    "Do you want to minimize SnapPrint to the system tray to keep printing in the background?\n\n- Click YES to keep running in tray\n- Click NO to exit completely",
                    "SnapPrint Workstation",
                    MessageBoxButtons.YesNoCancel,
                    MessageBoxIcon.Question
                );

                if (res == DialogResult.Cancel)
                {
                    e.Cancel = true;
                    return;
                }
                if (res == DialogResult.Yes)
                {
                    e.Cancel = true;
                    Hide();
                    notifyIcon.ShowBalloonTip(2000, "SnapPrint Running", "SnapPrint is active in your taskbar system tray.", ToolTipIcon.Info);
                    return;
                }
                ExitApplication();
            }
            base.OnFormClosing(e);
        }

        private void ExitApplication()
        {
            refreshTimer.Stop();
            engine.Stop();
            notifyIcon.Visible = false;
            notifyIcon.Dispose();
            Program.ReleaseSingleInstanceMutex();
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
