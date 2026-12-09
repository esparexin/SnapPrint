using System;
using System.Collections.Generic;
using System.Drawing;
using System.Text;
using System.Threading;
using System.Windows.Forms;

namespace SnapPrint.Service
{
    public partial class SetupWindow : Form
    {
        private readonly PrintEngine engine;
        private readonly NotifyIcon notifyIcon;
        private readonly Icon trayIcon;
        private readonly UiLayoutMetrics metrics;
        private readonly List<PrinterTelemetryInfo> latestOsPrinters = new List<PrinterTelemetryInfo>();
        private readonly List<RegisteredPrinterInfo> latestRegPrinters = new List<RegisteredPrinterInfo>();

        private StatusPillLabel pillStatus;
        private Panel pnlPairing;
        private Panel pnlPaired;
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
        private Panel pnlFeedback;
        private Label lblFeedback;

        private string selectedCardId;
        private string busyPrinterId;
        private string regFingerprint = string.Empty;
        private string availFingerprint = string.Empty;
        private string lastRegError = string.Empty;
        private DateTime? lastPrinterSyncUtc;
        private string displayedDeviceId;
        private bool pairingExpired;
        private int lastRegCount;
        private int lastAvailCount;
        private bool isApplyingLayout;
        private bool isUserDraggingResize;
        private bool userModifiedWindowBounds;
        private bool hasCompletedInitialDiscovery;
        private volatile bool isUpdating;
        private string availableUpdateVersion = string.Empty;
        private bool isRefreshing;
        private System.Windows.Forms.Timer refreshTimer;

        public SetupWindow(PrintEngine engine) : this(engine, 0f) { }

        public SetupWindow(PrintEngine engine, float dpiScaleOverride)
        {
            this.engine = engine;
            if (dpiScaleOverride > 0f) overrideDpiScale = dpiScaleOverride;
            metrics = overrideDpiScale.HasValue ? UiLayoutMetrics.FromScale(overrideDpiScale.Value) : UiLayoutMetrics.FromControl(this);

            DoubleBuffered = true;
            AutoScaleMode = AutoScaleMode.None;
            Text = "SnapPrint By Palnadu.dev";
            StartPosition = FormStartPosition.CenterScreen;
            FormBorderStyle = FormBorderStyle.Sizable;
            MaximizeBox = true;
            MinimizeBox = true;
            MinimumSize = new Size(metrics.MinWindowWidth, metrics.MinWindowHeight);
            Width = metrics.DefaultWindowWidth;
            Height = metrics.MinWindowHeight;
            BackColor = BrandTheme.CardBg;
            Font = metrics.BaseFont;
            Icon = LoadAppIcon();

            var menu = new ContextMenuStrip();
            menu.Items.Add("Open Setup Window", null, (s, e) => RestoreWindow());
            menu.Items.Add("Open Operator Dashboard", null, (s, e) => OpenDashboard());
            menuSoundItem = new ToolStripMenuItem("Sound Alerts: ON", null, (s, e) => ToggleSoundMuted());
            menu.Items.Add(menuSoundItem);
            menu.Items.Add("Check for Updates", null, (s, e) => CheckForUpdates());
            menu.Items.Add(new ToolStripSeparator());
            menu.Items.Add("Exit SnapPrint", null, (s, e) => ExitApplication());

            try { trayIcon = new Icon(Icon, SystemInformation.SmallIconSize); } catch { trayIcon = Icon; }
            notifyIcon = new NotifyIcon { Icon = trayIcon, ContextMenuStrip = menu, Text = "SnapPrint By Palnadu.dev", Visible = true };
            notifyIcon.DoubleClick += (s, e) => RestoreWindow();
            StartTrayLifecycleListeners();

            InitControls();
            SyncSoundUi();
            ResizeBegin += (s, e) => { isUserDraggingResize = true; };
            ResizeEnd += (s, e) => { isUserDraggingResize = false; };
            SizeChanged += (s, e) =>
            {
                if (!isApplyingLayout && (isUserDraggingResize || WindowState == FormWindowState.Maximized))
                {
                    userModifiedWindowBounds = true;
                }
                if (IsHandleCreated && !isApplyingLayout) ApplyResponsiveLayout(false);
            };

            RefreshState(false);
            RenderAllCards(false);
            RenderPrintQueue();
            ApplyResponsiveLayout(true);

            WireEngineEvents();
            refreshTimer = new System.Windows.Forms.Timer { Interval = 10000 };
            refreshTimer.Tick += (s, e) => RefreshState(false);
            Shown += (s, e) => { RefreshState(false); StartPassiveUpdateCheck(); };
            refreshTimer.Start();
            engine.Start(false);
        }

        protected override void OnLoad(EventArgs e)
        {
            base.OnLoad(e);
            RenderAllCards(false);
            ApplyResponsiveLayout(true);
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
                hasCompletedInitialDiscovery = false;
            }

            bool paired = deviceId != null;
            pnlPairing.Visible = !paired;
            pnlPaired.Visible = paired;
            string studio = engine.Client.Config.StudioName ?? engine.Client.Config.StudioId ?? "Studio";
            string ws = string.IsNullOrEmpty(engine.Client.Config.WorkstationLabel)
                ? Environment.MachineName
                : engine.Client.Config.WorkstationLabel;
            lblStudioInfo.Text = string.IsNullOrEmpty(ws) ? studio : string.Format("{0} \u00B7 {1}", studio, ws);
            lblLastPrinterSync.Text = lastPrinterSyncUtc.HasValue
                ? "Synced " + lastPrinterSyncUtc.Value.ToLocalTime().ToString("g")
                : "Checking printers...";

            string status;
            Color bg, fg;
            if (!paired) { status = pairingExpired ? "Pairing expired" : "Not paired"; bg = BrandTheme.DangerBg; fg = BrandTheme.DangerFg; }
            else if (!string.IsNullOrEmpty(lastRegError)) { status = "Sync failed"; bg = BrandTheme.WarningBg; fg = BrandTheme.WarningFg; }
            else if (!lastPrinterSyncUtc.HasValue || DateTime.UtcNow - lastPrinterSyncUtc.Value > TimeSpan.FromSeconds(30))
            {
                status = lastPrinterSyncUtc.HasValue ? "Reconnecting" : "Connecting";
                bg = BrandTheme.InfoBg; fg = BrandTheme.InfoFg;
            }
            else { status = "Online"; bg = BrandTheme.SuccessBg; fg = BrandTheme.SuccessFg; }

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
            if (userTriggered) { btnRefresh.Enabled = false; btnRefresh.Text = "Scanning..."; }

            ThreadPool.QueueUserWorkItem(_ =>
            {
                List<PrinterTelemetryInfo> osPrinters = null;
                List<RegisteredPrinterInfo> regPrinters = null;
                string regErr = string.Empty;
                try { osPrinters = Win32Spooler.GetDiscoveredPrinters(); } catch { }
                if (deviceId != null)
                {
                    try { regPrinters = engine.Client.GetRegisteredPrinters(out regErr); }
                    catch { regErr = "Check connection and refresh."; }
                    try { engine.SyncQueueNow(); } catch { }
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
                        if (deviceId != displayedDeviceId) { TriggerAsyncDiscovery(userTriggered); return; }

                        if (osPrinters != null) { latestOsPrinters.Clear(); latestOsPrinters.AddRange(osPrinters); }
                        latestRegPrinters.Clear();
                        if (regPrinters != null && string.IsNullOrEmpty(regErr))
                        {
                            latestRegPrinters.AddRange(regPrinters);
                            lastPrinterSyncUtc = DateTime.UtcNow;
                        }
                        bool firstScanCompleted = !hasCompletedInitialDiscovery;
                        hasCompletedInitialDiscovery = true;
                        lastRegError = regErr;
                        UpdateConnectionStatus();
                        RenderAllCards(userTriggered && osPrinters != null && string.IsNullOrEmpty(regErr));
                        if (osPrinters == null) SetFeedback("Windows printer scan failed. Check Print Spooler.", BrandTheme.DangerFg, BrandTheme.DangerBg);
                        else if (userTriggered && !string.IsNullOrEmpty(regErr)) SetFeedback("SnapPrint sync failed. Check connection and refresh.", BrandTheme.WarningFg, BrandTheme.WarningBg);
                        else if (firstScanCompleted) SetFeedback(
                            deviceId != null ? "Click 'Connect' next to any discovered printer to add it to SnapPrint." : "Enter your studio pairing key above to connect this PC.",
                            BrandTheme.TextSecondary, BrandTheme.CardBg);
                    }));
                }
                catch (InvalidOperationException) { if (!IsDisposed && IsHandleCreated) throw; }
            });
        }
    }
}
