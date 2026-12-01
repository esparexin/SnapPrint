using System;
using System.Collections.Generic;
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
        private readonly HashSet<string> selectedPrinterIds = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        private readonly List<PrinterTelemetryInfo> displayedAvailable = new List<PrinterTelemetryInfo>();
        private readonly List<RegisteredPrinterInfo> displayedRegistered = new List<RegisteredPrinterInfo>();

        private Label lblStatus;
        private Label lblVer;
        private Panel pnlPairing;
        private Panel pnlPaired;
        private TextBox txtPairCode;
        private Label lblStudioInfo;
        private ListBox lstRegistered;
        private CheckedListBox chkAvailable;
        private CheckBox chkShowVirtual;
        private Button btnConnect;
        private Button btnRefresh;
        private Button btnRemove;
        private Button btnUpdate;
        private Label lblFeedback;
        private volatile bool isUpdating;
        private volatile bool isBusyAction;
        private volatile bool isRefreshing;
        private bool suppressItemCheck;
        private System.Windows.Forms.Timer refreshTimer;

        public SetupWindow(PrintEngine engine)
        {
            this.engine = engine;

            Text = "SnapPrint By Palnadu.dev";
            Width = 580;
            Height = 688;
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

            engine.OnStateSynced += HandleEngineSynced;
            refreshTimer = new System.Windows.Forms.Timer { Interval = 10000 };
            refreshTimer.Tick += (s, e) => TriggerAsyncDiscovery(false);
            refreshTimer.Start();

            engine.Start();
        }

        private void InitControls()
        {
            var header = new Panel { Dock = DockStyle.Top, Height = 76, BackColor = Color.FromArgb(15, 23, 42) };
            var lblTitle = new Label { Text = "SnapPrint", ForeColor = Color.White, Font = new Font("Segoe UI", 16F, FontStyle.Bold), Left = 18, Top = 12, AutoSize = true };
            var lblSub = new Label { Text = "By Palnadu.dev", ForeColor = Color.FromArgb(56, 189, 248), Font = new Font("Segoe UI", 10F, FontStyle.Bold), Left = 20, Top = 44, AutoSize = true };
            lblVer = new Label
            {
                Text = string.Format("v{0}", SelfUpdater.GetCurrentVersion()),
                ForeColor = Color.FromArgb(148, 163, 184),
                Font = new Font("Segoe UI", 9F, FontStyle.Bold),
                Width = 100,
                Height = 20,
                Left = 448,
                Top = 26,
                TextAlign = ContentAlignment.MiddleRight
            };
            header.Controls.AddRange(new Control[] { lblTitle, lblSub, lblVer });

            lblStatus = new Label { Left = 16, Top = 86, Width = 532, Height = 26, TextAlign = ContentAlignment.MiddleLeft, Font = new Font("Segoe UI", 9F, FontStyle.Bold), Padding = new Padding(8, 0, 0, 0) };

            pnlPairing = new Panel { Left = 16, Top = 118, Width = 532, Height = 68, BorderStyle = BorderStyle.FixedSingle };
            var lblPairHint = new Label { Text = "Enter Pairing Key:", Left = 10, Top = 8, AutoSize = true, Font = new Font("Segoe UI", 9F, FontStyle.Bold) };
            txtPairCode = new TextBox { Left = 10, Top = 28, Width = 374, Font = new Font("Consolas", 12F, FontStyle.Bold), CharacterCasing = CharacterCasing.Upper };
            var btnPair = new Button { Text = "Pair Device", Left = 396, Top = 26, Width = 122, Height = 30, BackColor = Color.FromArgb(2, 132, 199), ForeColor = Color.White, FlatStyle = FlatStyle.Flat, Font = new Font("Segoe UI", 9F, FontStyle.Bold), Cursor = Cursors.Hand };
            btnPair.FlatAppearance.BorderSize = 0;
            btnPair.Click += (s, e) => ExecutePairing();
            pnlPairing.Controls.AddRange(new Control[] { lblPairHint, txtPairCode, btnPair });

            pnlPaired = new Panel { Left = 16, Top = 118, Width = 532, Height = 68, BorderStyle = BorderStyle.FixedSingle, Visible = false };
            lblStudioInfo = new Label { Left = 14, Top = 20, Width = 368, Height = 28, TextAlign = ContentAlignment.MiddleLeft, Font = new Font("Segoe UI", 10F, FontStyle.Bold) };
            var btnUnbind = new Button { Text = "Unbind PC", Left = 396, Top = 19, Width = 122, Height = 30, BackColor = Color.FromArgb(239, 68, 68), ForeColor = Color.White, FlatStyle = FlatStyle.Flat, Font = new Font("Segoe UI", 9F, FontStyle.Bold), Cursor = Cursors.Hand };
            btnUnbind.FlatAppearance.BorderSize = 0;
            btnUnbind.Click += (s, e) => ExecuteUnbind();
            pnlPaired.Controls.AddRange(new Control[] { lblStudioInfo, btnUnbind });

            var lblRegistered = new Label { Text = "Registered Printers (SnapPrint):", Left = 16, Top = 198, AutoSize = true, Font = new Font("Segoe UI", 9F, FontStyle.Bold) };
            btnRemove = new Button
            {
                Text = "Remove / Disconnect",
                Left = 398,
                Top = 194,
                Width = 150,
                Height = 26,
                BackColor = Color.FromArgb(254, 242, 242),
                ForeColor = Color.FromArgb(185, 28, 28),
                FlatStyle = FlatStyle.Flat,
                Font = new Font("Segoe UI", 8.5F, FontStyle.Bold),
                Cursor = Cursors.Hand,
                Enabled = false
            };
            btnRemove.FlatAppearance.BorderColor = Color.FromArgb(252, 165, 165);
            btnRemove.Click += (s, e) => ExecuteRemoveSelected();

            lstRegistered = new ListBox
            {
                Left = 16,
                Top = 224,
                Width = 532,
                Height = 108,
                Font = new Font("Consolas", 8.25F),
                HorizontalScrollbar = true
            };
            lstRegistered.SelectedIndexChanged += (s, e) => OnRegisteredSelected();

            var lblAvailable = new Label { Text = "Available Printers (Select to Connect):", Left = 16, Top = 342, AutoSize = true, Font = new Font("Segoe UI", 9F, FontStyle.Bold) };
            chkShowVirtual = new CheckBox { Text = "Show virtual printers", Left = 400, Top = 341, AutoSize = true, Font = new Font("Segoe UI", 8.5F) };
            chkShowVirtual.CheckedChanged += (s, e) => TriggerAsyncDiscovery(false);

            chkAvailable = new CheckedListBox
            {
                Left = 16,
                Top = 364,
                Width = 532,
                Height = 128,
                Font = new Font("Consolas", 8.25F),
                CheckOnClick = true,
                HorizontalScrollbar = true
            };
            chkAvailable.ItemCheck += OnAvailableItemCheck;
            chkAvailable.SelectedIndexChanged += (s, e) => OnAvailableSelected();

            btnRefresh = new Button
            {
                Text = "Refresh Printers",
                Left = 16,
                Top = 500,
                Width = 172,
                Height = 32,
                BackColor = Color.FromArgb(248, 250, 252),
                ForeColor = Color.FromArgb(51, 65, 85),
                FlatStyle = FlatStyle.Flat,
                Font = new Font("Segoe UI", 9F, FontStyle.Bold),
                Cursor = Cursors.Hand
            };
            btnRefresh.FlatAppearance.BorderColor = Color.FromArgb(203, 213, 225);
            btnRefresh.Click += (s, e) => TriggerAsyncDiscovery(true);

            btnConnect = new Button
            {
                Text = "Add / Connect Printer",
                Left = 198,
                Top = 500,
                Width = 350,
                Height = 32,
                BackColor = Color.FromArgb(2, 132, 199),
                ForeColor = Color.White,
                FlatStyle = FlatStyle.Flat,
                Font = new Font("Segoe UI", 9F, FontStyle.Bold),
                Cursor = Cursors.Hand,
                Enabled = false
            };
            btnConnect.FlatAppearance.BorderSize = 0;
            btnConnect.Click += (s, e) => ExecuteConnectSelected();

            lblFeedback = new Label
            {
                Left = 16,
                Top = 540,
                Width = 532,
                Height = 46,
                BorderStyle = BorderStyle.FixedSingle,
                BackColor = Color.FromArgb(248, 250, 252),
                ForeColor = Color.FromArgb(51, 65, 85),
                Font = new Font("Segoe UI", 8.25F),
                Padding = new Padding(6, 4, 6, 4),
                Text = "Select an available printer above and click 'Add / Connect Printer' to register it with SnapPrint."
            };

            var btnDash = new Button
            {
                Text = "Operator Dashboard",
                Left = 16,
                Top = 596,
                Width = 258,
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
                Left = 290,
                Top = 596,
                Width = 258,
                Height = 36,
                BackColor = Color.FromArgb(248, 250, 252),
                ForeColor = Color.FromArgb(51, 65, 85),
                FlatStyle = FlatStyle.Flat,
                Font = new Font("Segoe UI", 9F, FontStyle.Bold),
                Cursor = Cursors.Hand
            };
            btnUpdate.FlatAppearance.BorderColor = Color.FromArgb(203, 213, 225);
            btnUpdate.Click += (s, e) => CheckForUpdates();

            Controls.AddRange(new Control[]
            {
                header, lblStatus, pnlPairing, pnlPaired,
                lblRegistered, btnRemove, lstRegistered,
                lblAvailable, chkShowVirtual, chkAvailable,
                btnRefresh, btnConnect, lblFeedback,
                btnDash, btnUpdate
            });
        }

        public void RestoreWindow()
        {
            Show();
            WindowState = FormWindowState.Normal;
            BringToFront();
            Activate();
        }

        private void HandleEngineSynced()
        {
            if (IsDisposed || !IsHandleCreated) return;
            try { BeginInvoke(new Action(() => RefreshStateHeaderOnlyAndDiscover(false))); } catch { }
        }

        private void RefreshState()
        {
            RefreshStateHeaderOnlyAndDiscover(false);
        }

        private void RefreshStateHeaderOnlyAndDiscover(bool userTriggered)
        {
            string token = engine.Client.GetDeviceToken();
            bool isPaired = !string.IsNullOrEmpty(token);

            if (isPaired)
            {
                lblStatus.Text = "Status: Online (Selective Sync Active)";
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

            UpdateActionButtons();
            TriggerAsyncDiscovery(userTriggered);
        }

        private void TriggerAsyncDiscovery(bool userTriggered)
        {
            if (isRefreshing || isBusyAction) return;
            isRefreshing = true;
            if (userTriggered)
            {
                btnRefresh.Enabled = false;
                btnRefresh.Text = "Refreshing...";
            }

            bool showVirtual = chkShowVirtual != null && chkShowVirtual.Checked;
            ThreadPool.QueueUserWorkItem(_ =>
            {
                var osPrinters = Win32Spooler.GetDiscoveredPrinters();
                var regPrinters = new List<RegisteredPrinterInfo>();
                string regErr = string.Empty;
                if (!string.IsNullOrEmpty(engine.Client.GetDeviceToken()))
                {
                    regPrinters = engine.Client.GetRegisteredPrinters(out regErr);
                }

                if (IsDisposed || !IsHandleCreated)
                {
                    isRefreshing = false;
                    return;
                }

                BeginInvoke(new Action(() =>
                {
                    isRefreshing = false;
                    btnRefresh.Enabled = !isBusyAction;
                    btnRefresh.Text = "Refresh Printers";
                    ApplyPrinterSnapshot(osPrinters, regPrinters, regErr, showVirtual, userTriggered);
                }));
            });
        }

        private void ApplyPrinterSnapshot(
            List<PrinterTelemetryInfo> osPrinters,
            List<RegisteredPrinterInfo> regPrinters,
            string regErr,
            bool showVirtual,
            bool userTriggered)
        {
            string prevRegId = lstRegistered.SelectedIndex >= 0 && lstRegistered.SelectedIndex < displayedRegistered.Count
                ? displayedRegistered[lstRegistered.SelectedIndex].id
                : null;

            var registeredIds = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            displayedRegistered.Clear();
            lstRegistered.Items.Clear();

            if (regPrinters != null)
            {
                foreach (var reg in regPrinters)
                {
                    if (!string.IsNullOrEmpty(reg.id)) registeredIds.Add(reg.id);
                    displayedRegistered.Add(reg);
                    lstRegistered.Items.Add(PrinterUiFormatter.FormatRegisteredItem(reg));
                }
            }

            if (string.IsNullOrEmpty(engine.Client.GetDeviceToken()))
            {
                lstRegistered.Items.Add("Pair this PC to view and manage registered printers.");
            }
            else if (!string.IsNullOrEmpty(regErr))
            {
                lstRegistered.Items.Add(string.Format("Unable to load registered printers: {0}", regErr));
            }
            else if (displayedRegistered.Count == 0)
            {
                lstRegistered.Items.Add("No printers connected to SnapPrint yet.");
            }

            if (!string.IsNullOrEmpty(prevRegId))
            {
                for (int i = 0; i < displayedRegistered.Count; i++)
                {
                    if (string.Equals(displayedRegistered[i].id, prevRegId, StringComparison.OrdinalIgnoreCase))
                    {
                        lstRegistered.SelectedIndex = i;
                        break;
                    }
                }
            }

            displayedAvailable.Clear();
            suppressItemCheck = true;
            chkAvailable.Items.Clear();

            var validAvailableIds = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            foreach (var p in osPrinters)
            {
                string pid = !string.IsNullOrEmpty(p.PrinterId) ? p.PrinterId : Win32Spooler.BuildPrinterId(p.Name);
                if (registeredIds.Contains(pid)) continue;
                if (p.IsVirtual && !showVirtual) continue;

                validAvailableIds.Add(pid);
                displayedAvailable.Add(p);
                bool isChecked = selectedPrinterIds.Contains(pid);
                chkAvailable.Items.Add(PrinterUiFormatter.FormatAvailableItem(p), isChecked);
            }
            suppressItemCheck = false;

            selectedPrinterIds.RemoveWhere(id => !validAvailableIds.Contains(id));
            if (displayedAvailable.Count == 0)
            {
                chkAvailable.Items.Add(
                    showVirtual ? "All discovered printers are already connected." : "No new physical printers detected.",
                    false
                );
            }

            if (userTriggered)
            {
                SetFeedback(
                    string.Format("Discovery refreshed: {0} available, {1} registered.", displayedAvailable.Count, displayedRegistered.Count),
                    Color.FromArgb(51, 65, 85),
                    Color.FromArgb(248, 250, 252)
                );
            }
            UpdateActionButtons();
        }

        private void OnAvailableItemCheck(object sender, ItemCheckEventArgs e)
        {
            if (suppressItemCheck) return;
            if (e.Index < 0 || e.Index >= displayedAvailable.Count)
            {
                BeginInvoke(new Action(() =>
                {
                    suppressItemCheck = true;
                    if (e.Index >= 0 && e.Index < chkAvailable.Items.Count) chkAvailable.SetItemChecked(e.Index, false);
                    suppressItemCheck = false;
                }));
                return;
            }

            var printer = displayedAvailable[e.Index];
            string pid = !string.IsNullOrEmpty(printer.PrinterId) ? printer.PrinterId : Win32Spooler.BuildPrinterId(printer.Name);
            if (e.NewValue == CheckState.Checked) selectedPrinterIds.Add(pid);
            else selectedPrinterIds.Remove(pid);

            BeginInvoke(new Action(UpdateActionButtons));
        }

        private void OnAvailableSelected()
        {
            int idx = chkAvailable.SelectedIndex;
            if (idx >= 0 && idx < displayedAvailable.Count)
            {
                SetFeedback(
                    PrinterUiFormatter.FormatAvailableDetails(displayedAvailable[idx]),
                    Color.FromArgb(51, 65, 85),
                    Color.FromArgb(248, 250, 252)
                );
            }
        }

        private void OnRegisteredSelected()
        {
            int idx = lstRegistered.SelectedIndex;
            if (idx >= 0 && idx < displayedRegistered.Count)
            {
                SetFeedback(
                    PrinterUiFormatter.FormatRegisteredDetails(displayedRegistered[idx]),
                    Color.FromArgb(51, 65, 85),
                    Color.FromArgb(248, 250, 252)
                );
            }
            UpdateActionButtons();
        }

        private void UpdateActionButtons()
        {
            bool isPaired = !string.IsNullOrEmpty(engine.Client.GetDeviceToken());
            int count = selectedPrinterIds.Count;
            btnConnect.Enabled = isPaired && !isBusyAction && count > 0;
            btnConnect.Text = count > 0
                ? string.Format("Add / Connect Printer ({0} Selected)", count)
                : "Add / Connect Printer";

            btnRefresh.Enabled = !isBusyAction && !isRefreshing;

            int regIdx = lstRegistered.SelectedIndex;
            bool canRemove = isPaired && !isBusyAction &&
                regIdx >= 0 && regIdx < displayedRegistered.Count &&
                displayedRegistered[regIdx].isOwnedByCurrentDevice &&
                !displayedRegistered[regIdx].isAdminLocked;
            btnRemove.Enabled = canRemove;
        }

        private void ExecuteConnectSelected()
        {
            if (isBusyAction || selectedPrinterIds.Count == 0) return;

            var toRegister = new List<PrinterTelemetryInfo>();
            foreach (var p in displayedAvailable)
            {
                string pid = !string.IsNullOrEmpty(p.PrinterId) ? p.PrinterId : Win32Spooler.BuildPrinterId(p.Name);
                if (selectedPrinterIds.Contains(pid)) toRegister.Add(p);
            }
            if (toRegister.Count == 0) return;

            isBusyAction = true;
            btnConnect.Text = "Connecting selected printers...";
            UpdateActionButtons();
            SetFeedback(
                string.Format("Registering {0} selected printer(s) with SnapPrint...", toRegister.Count),
                Color.FromArgb(3, 105, 161),
                Color.FromArgb(224, 242, 254)
            );

            ThreadPool.QueueUserWorkItem(_ =>
            {
                string err;
                bool ok = engine.Client.RegisterPrinters(toRegister, out err);
                BeginInvoke(new Action(() =>
                {
                    isBusyAction = false;
                    if (ok)
                    {
                        foreach (var p in toRegister)
                        {
                            string pid = !string.IsNullOrEmpty(p.PrinterId) ? p.PrinterId : Win32Spooler.BuildPrinterId(p.Name);
                            selectedPrinterIds.Remove(pid);
                        }
                        SetFeedback(
                            string.Format("Connected {0} printer(s) to SnapPrint.", toRegister.Count),
                            Color.FromArgb(21, 128, 61),
                            Color.FromArgb(220, 252, 231)
                        );
                        TriggerAsyncDiscovery(false);
                    }
                    else
                    {
                        SetFeedback(
                            string.Format("Registration failed: {0}", err),
                            Color.FromArgb(185, 28, 28),
                            Color.FromArgb(254, 226, 226)
                        );
                        UpdateActionButtons();
                        MessageBox.Show(
                            string.Format("Could not register selected printers:\n\n{0}", err),
                            "Registration Failed",
                            MessageBoxButtons.OK,
                            MessageBoxIcon.Error
                        );
                    }
                }));
            });
        }

        private void ExecuteRemoveSelected()
        {
            int idx = lstRegistered.SelectedIndex;
            if (isBusyAction || idx < 0 || idx >= displayedRegistered.Count) return;
            var target = displayedRegistered[idx];
            if (!target.isOwnedByCurrentDevice || target.isAdminLocked) return;

            string confirmMsg = string.Format(
                "Remove '{0}' from SnapPrint?\n\nThis disconnects it from your studio fleet but does NOT uninstall its Windows printer driver.",
                target.name
            );
            if (MessageBox.Show(confirmMsg, "Disconnect Printer", MessageBoxButtons.YesNo, MessageBoxIcon.Question) != DialogResult.Yes)
            {
                return;
            }

            isBusyAction = true;
            UpdateActionButtons();
            SetFeedback(
                string.Format("Disconnecting '{0}' from SnapPrint...", target.name),
                Color.FromArgb(3, 105, 161),
                Color.FromArgb(224, 242, 254)
            );

            ThreadPool.QueueUserWorkItem(_ =>
            {
                string err;
                bool ok = engine.Client.RemoveRegisteredPrinter(target.id, out err);
                BeginInvoke(new Action(() =>
                {
                    isBusyAction = false;
                    if (ok)
                    {
                        SetFeedback(
                            string.Format("Removed '{0}' from SnapPrint (Windows printer kept installed).", target.name),
                            Color.FromArgb(21, 128, 61),
                            Color.FromArgb(220, 252, 231)
                        );
                        TriggerAsyncDiscovery(false);
                    }
                    else
                    {
                        SetFeedback(
                            string.Format("Disconnect failed: {0}", err),
                            Color.FromArgb(185, 28, 28),
                            Color.FromArgb(254, 226, 226)
                        );
                        UpdateActionButtons();
                        MessageBox.Show(
                            string.Format("Could not remove printer from SnapPrint:\n\n{0}", err),
                            "Disconnect Failed",
                            MessageBoxButtons.OK,
                            MessageBoxIcon.Error
                        );
                    }
                }));
            });
        }

        private void SetFeedback(string message, Color foreColor, Color backColor)
        {
            lblFeedback.Text = message;
            lblFeedback.ForeColor = foreColor;
            lblFeedback.BackColor = backColor;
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
            engine.OnStateSynced -= HandleEngineSynced;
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
