using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Threading;
using System.Windows.Forms;

namespace SnapPrint.Service
{
    public partial class SetupWindow
    {
        public void RestoreWindow()
        {
            Show();
            if (WindowState == FormWindowState.Minimized) WindowState = FormWindowState.Normal;
            BringToFront();
            Activate();
        }

        private void ExecuteConnectCard(PrinterCardItemModel model)
        {
            var printer = model != null ? model.TagData as PrinterTelemetryInfo : null;
            if (printer == null || !string.IsNullOrEmpty(busyPrinterId)) return;

            busyPrinterId = model.Id;
            SetFeedback(string.Format("Connecting '{0}'...", printer.Name), BrandTheme.InfoFg, BrandTheme.InfoBg);
            RenderAllCards(false);

            ThreadPool.QueueUserWorkItem(_ =>
            {
                string err;
                bool ok = engine.Client.RegisterPrinters(new List<PrinterTelemetryInfo> { printer }, out err);
                BeginInvoke(new Action(() =>
                {
                    busyPrinterId = null;
                    if (ok) { SetFeedback(string.Format("Connected '{0}' to SnapPrint.", printer.Name), BrandTheme.SuccessFg, BrandTheme.SuccessBg); TriggerAsyncDiscovery(false); }
                    else { SetFeedback(string.Format("Registration failed: {0}", err), BrandTheme.DangerFg, BrandTheme.DangerBg); RenderAllCards(false); MessageBox.Show(string.Format("Could not connect '{0}':\n\n{1}", printer.Name, err), "Connection Failed", MessageBoxButtons.OK, MessageBoxIcon.Error); }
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
            SetFeedback(string.Format("Disconnecting '{0}'...", reg.name), BrandTheme.InfoFg, BrandTheme.InfoBg);
            RenderAllCards(false);

            ThreadPool.QueueUserWorkItem(_ =>
            {
                string err;
                bool ok = engine.Client.RemoveRegisteredPrinter(reg.id, out err);
                BeginInvoke(new Action(() =>
                {
                    busyPrinterId = null;
                    if (ok) { SetFeedback(string.Format("Removed '{0}' from SnapPrint (Windows printer intact).", reg.name), BrandTheme.SuccessFg, BrandTheme.SuccessBg); TriggerAsyncDiscovery(false); }
                    else { SetFeedback(string.Format("Disconnect failed: {0}", err), BrandTheme.DangerFg, BrandTheme.DangerBg); RenderAllCards(false); MessageBox.Show(string.Format("Could not disconnect '{0}':\n\n{1}", reg.name, err), "Disconnect Failed", MessageBoxButtons.OK, MessageBoxIcon.Error); }
                }));
            });
        }

        private void SetFeedback(string message, Color foreColor, Color backColor)
        {
            lblFeedback.Text = message;
            lblFeedback.ForeColor = foreColor;
            pnlFeedback.BackColor = backColor == BrandTheme.CardBg ? BrandTheme.CardHoverBg : backColor;
            pnlFeedback.Invalidate();
        }

        private void ExecutePasteAndPair()
        {
            string existing = txtPairCode.Text != null ? txtPairCode.Text.Trim() : string.Empty;
            if (string.IsNullOrEmpty(existing))
            {
                try
                {
                    if (Clipboard.ContainsText())
                    {
                        string clip = (Clipboard.GetText() ?? string.Empty).Trim().ToUpperInvariant();
                        if (!string.IsNullOrEmpty(clip))
                        {
                            txtPairCode.Text = clip;
                        }
                    }
                }
                catch { }
            }

            if (string.IsNullOrEmpty((txtPairCode.Text ?? string.Empty).Trim()))
            {
                SetFeedback("Copy your studio pairing key first, then click 'Paste & Pair'.", BrandTheme.WarningFg, BrandTheme.WarningBg);
                txtPairCode.Focus();
                return;
            }
            ExecutePairing();
        }

        private void ExecutePairing()
        {
            string code = txtPairCode.Text.Trim();
            if (string.IsNullOrEmpty(code)) { MessageBox.Show("Please enter the pairing key.", "Pairing", MessageBoxButtons.OK, MessageBoxIcon.Warning); return; }
            try
            {
                if (engine.Client.Enroll(code))
                {
                    engine.ResetOrderAlertBaseline();
                    RefreshState(false);
                    RenderPrintQueue();
                    SetFeedback("Workstation paired! Click 'Connect' on any printer.", BrandTheme.SuccessFg, BrandTheme.SuccessBg);
                }
            }
            catch (Exception ex) { MessageBox.Show("Pairing failed: " + ex.Message, "Pairing Error", MessageBoxButtons.OK, MessageBoxIcon.Error); }
        }

        private void ExecuteUnbind()
        {
            if (MessageBox.Show("Unbind this workstation from the studio?", "Unbind PC", MessageBoxButtons.YesNo, MessageBoxIcon.Question) == DialogResult.Yes)
            {
                AgentQueueClient.UnbindDevice(engine.Client);
                engine.ResetOrderAlertBaseline();
                latestQueueSnapshot = null;
                displayedDeviceId = null; pairingExpired = false; lastPrinterSyncUtc = null; lastRegError = string.Empty; latestRegPrinters.Clear();
                RefreshState(false);
                RenderPrintQueue();
                SetFeedback("Workstation unbound.", BrandTheme.TextSecondary, BrandTheme.CardHoverBg);
            }
        }

        private void OpenDashboard() { try { Process.Start(ConfigStore.ResolveOperatorDashboardUrl(engine.Client.Config)); } catch { } }

        private void StartPassiveUpdateCheck()
        {
            ThreadPool.QueueUserWorkItem(_ =>
            {
                try
                {
                    string latestVer, dlUrl, sha256;
                    if (!engine.Client.CheckUpdate(out latestVer, out dlUrl, out sha256)) return;
                    if (string.IsNullOrEmpty(dlUrl) || IsDisposed || !IsHandleCreated) return;
                    BeginInvoke(new Action(() =>
                    {
                        if (IsDisposed || isUpdating) return;
                        availableUpdateVersion = latestVer;
                        if (btnUpdate != null) btnUpdate.Text = string.Format("Update v{0}", latestVer);
                        if (lblFeedback != null && string.IsNullOrEmpty(lblFeedback.Text))
                        {
                            SetFeedback(
                                string.Format("SnapPrint v{0} is available — click Update to install.", latestVer),
                                BrandTheme.InfoFg,
                                BrandTheme.InfoBg
                            );
                        }
                    }));
                }
                catch { }
            });
        }

        private void CheckForUpdates()
        {
            if (isUpdating) return;
            isUpdating = true; btnUpdate.Enabled = false; btnUpdate.Text = "Checking...";
            ThreadPool.QueueUserWorkItem(_ =>
            {
                string currentVer = SelfUpdater.GetCurrentVersion(), latestVer, dlUrl, sha256;
                bool hasUpdate = engine.Client.CheckUpdate(out latestVer, out dlUrl, out sha256);
                BeginInvoke(new Action(() =>
                {
                    if (!hasUpdate || string.IsNullOrEmpty(dlUrl)) { ResetUpdateButton(); MessageBox.Show(string.Format("You are running the latest version (v{0}).", currentVer), "SnapPrint Up to Date", MessageBoxButtons.OK, MessageBoxIcon.Information); return; }
                    string prompt = string.Format("A new version (v{0}) is available (current: v{1}).\n\nInstall silently and restart SnapPrint now?", latestVer, currentVer);
                    if (MessageBox.Show(prompt, "Update Available", MessageBoxButtons.YesNo, MessageBoxIcon.Information) != DialogResult.Yes) { ResetUpdateButton(); return; }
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
            btnUpdate.Text = string.IsNullOrEmpty(availableUpdateVersion)
                ? "Check for Updates"
                : string.Format("Update v{0}", availableUpdateVersion);
        }

        protected override void OnFormClosing(FormClosingEventArgs e)
        {
            if (e.CloseReason == CloseReason.UserClosing)
            {
                var res = MessageBox.Show("Minimize SnapPrint to system tray to keep printing in background?\n\n- YES: keep running in tray\n- NO: exit completely", "SnapPrint Workstation", MessageBoxButtons.YesNoCancel, MessageBoxIcon.Question);
                if (res == DialogResult.Cancel) { e.Cancel = true; return; }
                if (res == DialogResult.Yes) { e.Cancel = true; Hide(); notifyIcon.ShowBalloonTip(2000, "SnapPrint Running", "SnapPrint is active in your taskbar system tray.", ToolTipIcon.Info); return; }
                ExitApplication();
            }
            base.OnFormClosing(e);
        }

        protected override void Dispose(bool disposing)
        {
            if (disposing)
            {
                metrics.DisposeFonts();
                if (trayIcon != null && trayIcon != Icon) { try { trayIcon.Dispose(); } catch { } }
            }
            base.Dispose(disposing);
        }

        private void ExitApplication()
        {
            engine.OnStateSynced -= HandleEngineSynced;
            refreshTimer.Stop(); engine.Stop();
            notifyIcon.Visible = false; notifyIcon.Dispose();
            Program.ReleaseSingleInstanceMutex(); Environment.Exit(0);
        }

        private Icon LoadAppIcon()
        {
            try { Icon embedded = BrandTheme.LoadEmbeddedIcon(); if (embedded != null) return embedded; } catch { }
            try { Icon ico = Icon.ExtractAssociatedIcon(Application.ExecutablePath); if (ico != null) return ico; } catch { }
            return SystemIcons.Application;
        }
    }
}
