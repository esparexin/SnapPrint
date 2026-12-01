using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Text;
using System.Threading;
using System.Windows.Forms;

namespace SnapPrint.Service
{
    public class SetupWindow : Form
    {
        private readonly PrintEngine engine;
        private readonly NotifyIcon notifyIcon;
        private readonly List<PrinterTelemetryInfo> latestOsPrinters = new List<PrinterTelemetryInfo>();
        private readonly List<RegisteredPrinterInfo> latestRegPrinters = new List<RegisteredPrinterInfo>();

        private StatusPillLabel pillStatus;
        private RoundedCardPanel pnlPairing;
        private RoundedCardPanel pnlPaired;
        private TextBox txtPairCode;
        private Label lblStudioInfo;
        private Label lblLastPrinterSync;
        private Label lblRegHeader;
        private Label lblAvailHeader;
        private Panel pnlRegList;
        private Panel pnlAvailList;
        private CheckBox chkShowVirtual;
        private ModernButton btnRefresh;
        private ModernButton btnUpdate;
        private RoundedCardPanel pnlFeedback;
        private Label lblFeedback;

        private string selectedCardId;
        private string busyPrinterId;
        private string regFingerprint = string.Empty;
        private string availFingerprint = string.Empty;
        private string lastRegError = string.Empty;
        private DateTime? lastPrinterSyncUtc;
        private string displayedDeviceId;
        private bool pairingExpired;
        private volatile bool isUpdating;
        private bool isRefreshing;
        private System.Windows.Forms.Timer refreshTimer;

        public SetupWindow(PrintEngine engine)
        {
            this.engine = engine;
            DoubleBuffered = true;
            Text = "SnapPrint By Palnadu.dev";
            Width = 600;
            Height = 696;
            StartPosition = FormStartPosition.CenterScreen;
            FormBorderStyle = FormBorderStyle.FixedSingle;
            MaximizeBox = false;
            BackColor = BrandTheme.CanvasBg;
            Font = new Font("Segoe UI", 9F);
            Icon = LoadAppIcon();

            var menu = new ContextMenuStrip();
            menu.Items.Add("Open Setup Window", null, (s, e) => RestoreWindow());
            menu.Items.Add("Open Operator Dashboard", null, (s, e) => OpenDashboard());
            menu.Items.Add("Check for Updates", null, (s, e) => CheckForUpdates());
            menu.Items.Add(new ToolStripSeparator());
            menu.Items.Add("Exit SnapPrint", null, (s, e) => ExitApplication());

            notifyIcon = new NotifyIcon { Icon = Icon, ContextMenuStrip = menu, Text = "SnapPrint By Palnadu.dev", Visible = true };
            notifyIcon.DoubleClick += (s, e) => RestoreWindow();

            InitControls();
            RefreshState(false);

            engine.OnStateSynced += HandleEngineSynced;
            refreshTimer = new System.Windows.Forms.Timer { Interval = 10000 };
            refreshTimer.Tick += (s, e) => RefreshState(false);
            Shown += (s, e) => RefreshState(false);
            refreshTimer.Start();
            engine.Start();
        }

        private void InitControls()
        {
            var header = new Panel { Dock = DockStyle.Top, Height = 74, BackColor = BrandTheme.HeaderBg };
            var logoImg = BrandTheme.LoadEmbeddedLogo();
            if (logoImg != null)
            {
                var picLogo = new PictureBox
                {
                    Image = logoImg,
                    SizeMode = PictureBoxSizeMode.Zoom,
                    Left = 18,
                    Top = 16,
                    Width = 42,
                    Height = 42,
                    BackColor = Color.White
                };
                using (var path = BrandTheme.CreateRoundRect(new Rectangle(5, 5, 32, 32), 7))
                {
                    picLogo.Region = new Region(path);
                }
                header.Controls.Add(picLogo);
            }

            int titleLeft = logoImg != null ? 72 : 18;
            var lblTitle = new Label { Text = "SnapPrint", ForeColor = Color.White, Font = new Font("Segoe UI", 15F, FontStyle.Bold), Left = titleLeft, Top = 14, AutoSize = true };
            var lblSub = new Label { Text = "By Palnadu.dev", ForeColor = BrandTheme.BrandCyan, Font = new Font("Segoe UI", 9F, FontStyle.Bold), Left = titleLeft + 1, Top = 42, AutoSize = true };

            pillStatus = new StatusPillLabel { Left = 318, Top = 25, Width = 166, Height = 24 };
            var pillVer = new StatusPillLabel
            {
                Text = string.Format("v{0}", SelfUpdater.GetCurrentVersion()),
                PillBg = BrandTheme.HeaderBadgeBg,
                PillFg = Color.FromArgb(203, 213, 225),
                Left = 494,
                Top = 25,
                Width = 72,
                Height = 24
            };
            header.Controls.AddRange(new Control[] { lblTitle, lblSub, pillStatus, pillVer });

            pnlPairing = new RoundedCardPanel { Left = 16, Top = 86, Width = 552, Height = 68 };
            var lblPairHint = new Label { Text = "Pair Workstation With Studio Key", Left = 14, Top = 10, AutoSize = true, ForeColor = BrandTheme.TextSecondary, Font = new Font("Segoe UI", 8.25F, FontStyle.Bold), BackColor = BrandTheme.CardBg };
            txtPairCode = new TextBox { Left = 14, Top = 31, Width = 398, Font = new Font("Consolas", 11F, FontStyle.Bold), CharacterCasing = CharacterCasing.Upper, BorderStyle = BorderStyle.FixedSingle, AccessibleName = "Studio pairing key" };
            var btnPair = new ModernButton { Text = "Pair PC", Left = 424, Top = 27, Width = 114, Height = 30, NormalBg = BrandTheme.AccentViolet, HoverBg = BrandTheme.AccentVioletHover };
            btnPair.Click += (s, e) => ExecutePairing();
            pnlPairing.Controls.AddRange(new Control[] { lblPairHint, txtPairCode, btnPair });

            pnlPaired = new RoundedCardPanel { Left = 16, Top = 86, Width = 552, Height = 68, Visible = false };
            var lblStudioCaption = new Label { Text = "STUDIO", Left = 16, Top = 8, AutoSize = true, ForeColor = BrandTheme.TextSecondary, Font = new Font("Segoe UI", 7.5F, FontStyle.Bold), BackColor = BrandTheme.CardBg };
            lblStudioInfo = new Label { Left = 15, Top = 23, Width = 395, Height = 22, AutoEllipsis = true, TextAlign = ContentAlignment.MiddleLeft, ForeColor = BrandTheme.TextPrimary, Font = new Font("Segoe UI", 10.5F, FontStyle.Bold), BackColor = BrandTheme.CardBg };
            var btnUnbind = new ModernButton { Text = "Unbind PC", Left = 424, Top = 19, Width = 114, Height = 30, NormalBg = BrandTheme.DangerBg, HoverBg = BrandTheme.DangerSolid, NormalFg = BrandTheme.DangerFg, BorderCol = Color.FromArgb(252, 165, 165) };
            btnUnbind.Click += (s, e) => ExecuteUnbind();
            lblLastPrinterSync = new Label
            {
                Left = 16, Top = 47, Width = 394, Height = 18, AutoEllipsis = true,
                ForeColor = BrandTheme.TextSecondary, BackColor = BrandTheme.CardBg
            };
            pnlPaired.Controls.AddRange(new Control[] { lblStudioCaption, lblStudioInfo, lblLastPrinterSync, btnUnbind });

            lblRegHeader = new Label { Text = "Registered Printers (SnapPrint)", Left = 16, Top = 166, AutoSize = true, ForeColor = BrandTheme.TextPrimary, Font = new Font("Segoe UI", 9.25F, FontStyle.Bold) };
            var regContainer = new RoundedCardPanel { Left = 16, Top = 190, Width = 552, Height = 148, Padding = new Padding(8) };
            pnlRegList = new Panel { Dock = DockStyle.Fill, AutoScroll = true, BackColor = BrandTheme.CardBg };
            regContainer.Controls.Add(pnlRegList);

            lblAvailHeader = new Label { Text = "Available Printers (This PC)", Left = 16, Top = 351, AutoSize = true, ForeColor = BrandTheme.TextPrimary, Font = new Font("Segoe UI", 9.25F, FontStyle.Bold) };
            chkShowVirtual = new CheckBox { Text = "Show virtual", Left = 368, Top = 350, AutoSize = true, ForeColor = BrandTheme.TextSecondary, Font = new Font("Segoe UI", 8.25F), Cursor = Cursors.Hand };
            chkShowVirtual.CheckedChanged += (s, e) => RenderAllCards(false);

            btnRefresh = new ModernButton
            {
                Text = "Refresh",
                Left = 472,
                Top = 346,
                Width = 96,
                Height = 28,
                NormalBg = Color.White,
                HoverBg = BrandTheme.NeutralBg,
                NormalFg = BrandTheme.TextPrimary,
                BorderCol = BrandTheme.CardBorder,
                Font = new Font("Segoe UI", 8.25F, FontStyle.Bold)
            };
            btnRefresh.Click += (s, e) => TriggerAsyncDiscovery(true);

            var availContainer = new RoundedCardPanel { Left = 16, Top = 380, Width = 552, Height = 166, Padding = new Padding(8) };
            pnlAvailList = new Panel { Dock = DockStyle.Fill, AutoScroll = true, BackColor = BrandTheme.CardBg };
            availContainer.Controls.Add(pnlAvailList);

            pnlFeedback = new RoundedCardPanel { Left = 16, Top = 556, Width = 552, Height = 42, SurfaceColor = BrandTheme.CardBg };
            lblFeedback = new Label
            {
                Dock = DockStyle.Fill,
                Padding = new Padding(12, 4, 12, 4),
                UseMnemonic = false,
                TextAlign = ContentAlignment.MiddleLeft,
                ForeColor = BrandTheme.TextSecondary,
                BackColor = Color.Transparent,
                Font = new Font("Segoe UI", 8.25F),
                Text = "Click 'Connect' next to any discovered printer to add it to SnapPrint."
            };
            pnlFeedback.Controls.Add(lblFeedback);

            var btnDash = new ModernButton
            {
                Text = "Operator Dashboard",
                Left = 16,
                Top = 608,
                Width = 268,
                Height = 36,
                NormalBg = Color.White,
                HoverBg = BrandTheme.InfoBg,
                NormalFg = BrandTheme.AccentSky,
                BorderCol = BrandTheme.AccentSky
            };
            btnDash.Click += (s, e) => OpenDashboard();

            btnUpdate = new ModernButton
            {
                Text = "Check for Updates",
                Left = 300,
                Top = 608,
                Width = 268,
                Height = 36,
                NormalBg = BrandTheme.NeutralBg,
                HoverBg = BrandTheme.CardBorder,
                NormalFg = BrandTheme.TextPrimary,
                BorderCol = BrandTheme.CardBorder
            };
            btnUpdate.Click += (s, e) => CheckForUpdates();

            Controls.AddRange(new Control[]
            {
                header, pnlPairing, pnlPaired,
                lblRegHeader, regContainer,
                lblAvailHeader, chkShowVirtual, btnRefresh, availContainer,
                pnlFeedback, btnDash, btnUpdate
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
            try { BeginInvoke(new Action(() => RefreshState(false))); } catch { }
        }

        private void RefreshState(bool userTriggered)
        {
            UpdateConnectionStatus();
            TriggerAsyncDiscovery(userTriggered);
        }

        private string GetPairedDeviceId()
        {
            return string.IsNullOrEmpty(engine.Client.GetDeviceToken()) ? null : (engine.Client.Config.DeviceId ?? string.Empty);
        }

        private void UpdateConnectionStatus()
        {
            string deviceId = GetPairedDeviceId();
            if (displayedDeviceId != deviceId)
            {
                pairingExpired = deviceId == null && displayedDeviceId != null;
                displayedDeviceId = deviceId;
                lastPrinterSyncUtc = null;
                lastRegError = string.Empty;
                latestRegPrinters.Clear();
            }

            bool paired = deviceId != null;
            pnlPairing.Visible = !paired;
            pnlPaired.Visible = paired;
            lblStudioInfo.Text = engine.Client.Config.StudioName ?? engine.Client.Config.StudioId;
            lblLastPrinterSync.Text = lastPrinterSyncUtc.HasValue
                ? "Printer list checked: " + lastPrinterSyncUtc.Value.ToLocalTime().ToString("g")
                : "Waiting for printer list";

            string status;
            Color bg;
            Color fg;
            if (!paired)
            {
                status = pairingExpired ? "Pairing expired" : "Not paired";
                bg = BrandTheme.DangerBg;
                fg = BrandTheme.DangerFg;
            }
            else if (!string.IsNullOrEmpty(lastRegError))
            {
                status = "Printer sync failed";
                bg = BrandTheme.WarningBg;
                fg = BrandTheme.WarningFg;
            }
            else if (!lastPrinterSyncUtc.HasValue || DateTime.UtcNow - lastPrinterSyncUtc.Value > TimeSpan.FromSeconds(30))
            {
                status = lastPrinterSyncUtc.HasValue ? "Reconnecting" : "Connecting";
                bg = BrandTheme.InfoBg;
                fg = BrandTheme.InfoFg;
            }
            else
            {
                status = "Online";
                bg = BrandTheme.SuccessBg;
                fg = BrandTheme.SuccessFg;
            }

            pillStatus.Text = status;
            pillStatus.AccessibleName = "Workstation status: " + status;
            pillStatus.PillBg = bg;
            pillStatus.PillFg = fg;
            pillStatus.Invalidate();
            notifyIcon.Text = "SnapPrint - " + status;
        }

        private void TriggerAsyncDiscovery(bool userTriggered)
        {
            if (isRefreshing || !IsHandleCreated) return;
            isRefreshing = true;
            string deviceId = GetPairedDeviceId();
            if (userTriggered)
            {
                btnRefresh.Enabled = false;
                btnRefresh.Text = "Scanning...";
            }

            ThreadPool.QueueUserWorkItem(_ =>
            {
                List<PrinterTelemetryInfo> osPrinters = null;
                List<RegisteredPrinterInfo> regPrinters = null;
                string regErr = string.Empty;
                try { osPrinters = Win32Spooler.GetDiscoveredPrinters(); }
                catch (Exception) { }
                if (deviceId != null)
                {
                    try { regPrinters = engine.Client.GetRegisteredPrinters(out regErr); }
                    catch (Exception) { regErr = "Check the connection and refresh again."; }
                }

                if (IsDisposed || !IsHandleCreated) return;
                try
                {
                    BeginInvoke(new Action(() =>
                    {
                        isRefreshing = false;
                        btnRefresh.Enabled = true;
                        btnRefresh.Text = "Refresh";
                        UpdateConnectionStatus();
                        if (deviceId != displayedDeviceId)
                        {
                            TriggerAsyncDiscovery(userTriggered);
                            return;
                        }

                        if (osPrinters != null)
                        {
                            latestOsPrinters.Clear();
                            latestOsPrinters.AddRange(osPrinters);
                        }
                        latestRegPrinters.Clear();
                        if (regPrinters != null && string.IsNullOrEmpty(regErr))
                        {
                            latestRegPrinters.AddRange(regPrinters);
                            lastPrinterSyncUtc = DateTime.UtcNow;
                        }
                        lastRegError = regErr;
                        UpdateConnectionStatus();
                        RenderAllCards(userTriggered && osPrinters != null && string.IsNullOrEmpty(regErr));
                        if (osPrinters == null)
                        {
                            SetFeedback("Windows printer scan failed. Check the Print Spooler and refresh.", BrandTheme.DangerFg, BrandTheme.DangerBg);
                        }
                        else if (userTriggered && !string.IsNullOrEmpty(regErr))
                        {
                            SetFeedback("SnapPrint printer sync failed. Check the connection and refresh.", BrandTheme.WarningFg, BrandTheme.WarningBg);
                        }
                    }));
                }
                catch (InvalidOperationException)
                {
                    if (!IsDisposed && IsHandleCreated) throw;
                }
            });
        }

        private void RenderAllCards(bool userTriggered)
        {
            bool isPaired = !string.IsNullOrEmpty(engine.Client.GetDeviceToken());
            bool showVirtual = chkShowVirtual != null && chkShowVirtual.Checked;

            var osById = new Dictionary<string, PrinterTelemetryInfo>(StringComparer.OrdinalIgnoreCase);
            foreach (var p in latestOsPrinters)
            {
                string pid = !string.IsNullOrEmpty(p.PrinterId) ? p.PrinterId : Win32Spooler.BuildPrinterId(p.Name);
                if (!osById.ContainsKey(pid)) osById[pid] = p;
            }

            var registeredIds = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            var regModels = new List<PrinterCardItemModel>();
            foreach (var reg in latestRegPrinters)
            {
                if (!string.IsNullOrEmpty(reg.id)) registeredIds.Add(reg.id);
                PrinterTelemetryInfo localOs = null;
                if (!string.IsNullOrEmpty(reg.id)) osById.TryGetValue(reg.id, out localOs);
                regModels.Add(PrinterUiFormatter.ToRegisteredCardModel(reg, localOs, string.Equals(busyPrinterId, reg.id, StringComparison.OrdinalIgnoreCase)));
            }

            var availModels = new List<PrinterCardItemModel>();
            foreach (var p in latestOsPrinters)
            {
                string pid = !string.IsNullOrEmpty(p.PrinterId) ? p.PrinterId : Win32Spooler.BuildPrinterId(p.Name);
                if (registeredIds.Contains(pid)) continue;
                if (p.IsVirtual && !showVirtual) continue;
                availModels.Add(PrinterUiFormatter.ToAvailableCardModel(p, isPaired, string.Equals(busyPrinterId, pid, StringComparison.OrdinalIgnoreCase)));
            }

            lblRegHeader.Text = string.Format("Registered Printers ({0})", regModels.Count);
            lblAvailHeader.Text = string.Format("Available Printers ({0})", availModels.Count);

            string regEmpty = !isPaired
                ? "Pair this workstation with your studio key to view registered printers."
                : (!string.IsNullOrEmpty(lastRegError) ? "Unable to load printers: " + lastRegError : "No printers connected to SnapPrint yet. Click 'Connect' below.");
            string availEmpty = showVirtual ? "All discovered printers are already connected to SnapPrint." : "No new physical printers detected on this PC.";

            RenderCardList(pnlRegList, ref regFingerprint, regModels, regEmpty, ExecuteDisconnectCard);
            RenderCardList(pnlAvailList, ref availFingerprint, availModels, availEmpty, ExecuteConnectCard);

            if (userTriggered)
            {
                SetFeedback(
                    string.Format("Discovery refreshed: {0} available, {1} registered.", availModels.Count, regModels.Count),
                    BrandTheme.TextSecondary,
                    BrandTheme.CardBg
                );
            }
        }

        private void RenderCardList(
            Panel container,
            ref string prevFingerprint,
            List<PrinterCardItemModel> models,
            string emptyMessage,
            Action<PrinterCardItemModel> onAction)
        {
            string nextFp = BuildFingerprint(models, emptyMessage);
            if (nextFp == prevFingerprint) return;
            prevFingerprint = nextFp;

            container.SuspendLayout();
            while (container.Controls.Count > 0)
            {
                Control c = container.Controls[0];
                container.Controls.RemoveAt(0);
                c.Dispose();
            }

            if (models.Count == 0)
            {
                container.Controls.Add(new Label
                {
                    Dock = DockStyle.Fill,
                    Text = emptyMessage,
                    ForeColor = BrandTheme.TextSecondary,
                    BackColor = BrandTheme.CardBg,
                    TextAlign = ContentAlignment.MiddleCenter,
                    Font = new Font("Segoe UI", 8.75F)
                });
                container.ResumeLayout();
                return;
            }

            int rowWidth = Math.Max(300, container.ClientSize.Width - (models.Count > 2 ? 20 : 4));
            int y = 0;
            foreach (var model in models)
            {
                var row = new PrinterCardRow
                {
                    Model = model,
                    IsSelected = string.Equals(selectedCardId, model.Id, StringComparison.OrdinalIgnoreCase),
                    Left = 0,
                    Top = y,
                    Width = rowWidth
                };
                row.CardClicked += m =>
                {
                    selectedCardId = m.Id;
                    SetFeedback(m.DetailsText, BrandTheme.TextPrimary, BrandTheme.CardBg);
                    UpdateCardSelection(pnlRegList);
                    UpdateCardSelection(pnlAvailList);
                };
                row.ActionClicked += onAction;
                container.Controls.Add(row);
                y += row.Height + 6;
            }
            container.ResumeLayout();
        }

        private void UpdateCardSelection(Panel list)
        {
            foreach (Control control in list.Controls)
            {
                var row = control as PrinterCardRow;
                if (row != null)
                    row.IsSelected = string.Equals(selectedCardId, row.Model.Id, StringComparison.OrdinalIgnoreCase);
            }
        }

        private string BuildFingerprint(List<PrinterCardItemModel> models, string emptyMessage)
        {
            var sb = new StringBuilder();
            sb.Append(busyPrinterId ?? "").Append('|').Append(emptyMessage);
            foreach (var m in models)
            {
                sb.Append(';').Append(m.Id).Append('|').Append(m.Title).Append('|').Append(m.ConnText).Append('|').Append(m.DetailsText).Append('|').Append(m.StatusText).Append('|').Append(m.ActionText).Append('|').Append(m.ActionEnabled).Append('|').Append(m.Subtitle);
            }
            return sb.ToString();
        }

        private void ExecuteConnectCard(PrinterCardItemModel model)
        {
            var printer = model != null ? model.TagData as PrinterTelemetryInfo : null;
            if (printer == null || !string.IsNullOrEmpty(busyPrinterId)) return;

            busyPrinterId = model.Id;
            SetFeedback(string.Format("Connecting '{0}' to SnapPrint...", printer.Name), BrandTheme.InfoFg, BrandTheme.InfoBg);
            RenderAllCards(false);

            ThreadPool.QueueUserWorkItem(_ =>
            {
                string err;
                bool ok = engine.Client.RegisterPrinters(new List<PrinterTelemetryInfo> { printer }, out err);
                BeginInvoke(new Action(() =>
                {
                    busyPrinterId = null;
                    if (ok)
                    {
                        SetFeedback(string.Format("Connected '{0}' to SnapPrint.", printer.Name), BrandTheme.SuccessFg, BrandTheme.SuccessBg);
                        TriggerAsyncDiscovery(false);
                    }
                    else
                    {
                        SetFeedback(string.Format("Registration failed: {0}", err), BrandTheme.DangerFg, BrandTheme.DangerBg);
                        RenderAllCards(false);
                        MessageBox.Show(string.Format("Could not connect '{0}':\n\n{1}", printer.Name, err), "Connection Failed", MessageBoxButtons.OK, MessageBoxIcon.Error);
                    }
                }));
            });
        }

        private void ExecuteDisconnectCard(PrinterCardItemModel model)
        {
            var reg = model != null ? model.TagData as RegisteredPrinterInfo : null;
            if (reg == null || !string.IsNullOrEmpty(busyPrinterId) || !reg.isOwnedByCurrentDevice || reg.isAdminLocked) return;

            string msg = string.Format("Remove '{0}' from SnapPrint?\n\nThis disconnects it from your studio fleet but keeps the Windows printer driver installed.", reg.name);
            if (MessageBox.Show(msg, "Disconnect Printer", MessageBoxButtons.YesNo, MessageBoxIcon.Question) != DialogResult.Yes) return;

            busyPrinterId = model.Id;
            SetFeedback(string.Format("Disconnecting '{0}' from SnapPrint...", reg.name), BrandTheme.InfoFg, BrandTheme.InfoBg);
            RenderAllCards(false);

            ThreadPool.QueueUserWorkItem(_ =>
            {
                string err;
                bool ok = engine.Client.RemoveRegisteredPrinter(reg.id, out err);
                BeginInvoke(new Action(() =>
                {
                    busyPrinterId = null;
                    if (ok)
                    {
                        SetFeedback(string.Format("Removed '{0}' from SnapPrint (Windows printer intact).", reg.name), BrandTheme.SuccessFg, BrandTheme.SuccessBg);
                        TriggerAsyncDiscovery(false);
                    }
                    else
                    {
                        SetFeedback(string.Format("Disconnect failed: {0}", err), BrandTheme.DangerFg, BrandTheme.DangerBg);
                        RenderAllCards(false);
                        MessageBox.Show(string.Format("Could not disconnect '{0}':\n\n{1}", reg.name, err), "Disconnect Failed", MessageBoxButtons.OK, MessageBoxIcon.Error);
                    }
                }));
            });
        }

        private void SetFeedback(string message, Color foreColor, Color backColor)
        {
            lblFeedback.Text = message;
            lblFeedback.ForeColor = foreColor;
            pnlFeedback.SurfaceColor = backColor;
            pnlFeedback.Invalidate();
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
                    RefreshState(false);
                    SetFeedback("Workstation paired! Click 'Connect' on any printer above.", BrandTheme.SuccessFg, BrandTheme.SuccessBg);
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
                displayedDeviceId = null;
                pairingExpired = false;
                lastPrinterSyncUtc = null;
                lastRegError = string.Empty;
                latestRegPrinters.Clear();
                RefreshState(false);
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
                        MessageBox.Show(string.Format("You are running the latest version (v{0}).", currentVer), "SnapPrint Up to Date", MessageBoxButtons.OK, MessageBoxIcon.Information);
                        return;
                    }
                    string prompt = string.Format("A new version (v{0}) is available (current: v{1}).\n\nInstall silently and restart SnapPrint now?", latestVer, currentVer);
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
                            if (ok) { ExitApplication(); return; }
                            ResetUpdateButton();
                            MessageBox.Show(string.Format("Silent update failed: {0}", errorMessage), "Update Failed", MessageBoxButtons.OK, MessageBoxIcon.Error);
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
                if (res == DialogResult.Cancel) { e.Cancel = true; return; }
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
