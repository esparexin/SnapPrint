using System;
using System.Collections.Generic;
using System.Drawing;
using System.Text;
using System.Windows.Forms;

namespace SnapPrint.Service
{
    public partial class SetupWindow
    {
        private Panel queueContainer;
        private Panel pnlQueueList;
        private Label lblQueueHeader;
        private Label lblQueueSummary;
        private SoundTogglePill pillSound;
        private ToolStripMenuItem menuSoundItem;
        private bool queueCollapsed;
        private bool regCollapsed;
        private bool availCollapsed;
        private int lastQueueCount;
        private string queueFingerprint = string.Empty;
        private AgentQueueSnapshotDto latestQueueSnapshot;

        private void WireEngineEvents()
        {
            engine.OnStateSynced += HandleEngineSynced;
            engine.OnQueueUpdated += HandleEngineQueueUpdated;
            engine.OnNewOrderArrived += HandleEngineNewOrderArrived;
            engine.OnPrintCommandExecuted += HandleEnginePrintExecuted;
            engine.OnPrintCommandFailed += HandleEnginePrintFailed;
        }

        private void ToggleSoundMuted()
        {
            bool nextMuted = !engine.Client.Config.MuteBeeps;
            engine.Client.Config.MuteBeeps = nextMuted;
            try { engine.Client.SaveConfig(); } catch { }
            SyncSoundUi();
            SetFeedback(nextMuted ? "Sound alerts muted." : "Sound alerts turned ON.", BrandTheme.TextSecondary, BrandTheme.CardBg);
        }

        private void SyncSoundUi()
        {
            bool muted = engine.Client.Config != null && engine.Client.Config.MuteBeeps;
            if (pillSound != null)
            {
                pillSound.IsMuted = muted;
                pillSound.AccessibleName = muted ? "Sound muted, click to unmute" : "Sound alerts on, click to mute";
            }
            if (menuSoundItem != null)
            {
                menuSoundItem.Text = muted ? "Sound Alerts: OFF (Unmute)" : "Sound Alerts: ON (Mute)";
            }
        }

        private void HandleEngineQueueUpdated(AgentQueueSnapshotDto snapshot)
        {
            if (IsDisposed || !IsHandleCreated) return;
            try
            {
                BeginInvoke(new Action(() =>
                {
                    latestQueueSnapshot = snapshot;
                    RenderPrintQueue();
                }));
            }
            catch { }
        }

        private void HandleEngineNewOrderArrived(AgentQueueOrderAlertDto alert)
        {
            bool muted = engine.Client.Config != null && engine.Client.Config.MuteBeeps;
            SoundNotifier.PlayNewOrderBeep(muted);
            if (IsDisposed || !IsHandleCreated) return;
            try
            {
                BeginInvoke(new Action(() =>
                {
                    string cust = string.IsNullOrEmpty(alert.customerName) ? string.Empty : " (" + alert.customerName + ")";
                    string pay = string.Equals(alert.paymentStatus, "PAID", StringComparison.OrdinalIgnoreCase) ? "Paid" : "Unpaid";
                    SetFeedback(string.Format("New order #{0}{1} · {2}", alert.orderNumber, cust, pay), BrandTheme.InfoFg, BrandTheme.InfoBg);
                }));
            }
            catch { }
        }

        private void HandleEnginePrintExecuted(PrintJobItem job)
        {
            bool muted = engine.Client.Config != null && engine.Client.Config.MuteBeeps;
            SoundNotifier.PlayPrintExecutedBeep(muted);
            if (IsDisposed || !IsHandleCreated) return;
            try
            {
                BeginInvoke(new Action(() =>
                {
                    SetFeedback(string.Format("Printed '{0}' on {1}.", job.filename, job.printerName), BrandTheme.SuccessFg, BrandTheme.SuccessBg);
                }));
            }
            catch { }
        }

        private void HandleEnginePrintFailed(PrintJobItem job, string err)
        {
            if (IsDisposed || !IsHandleCreated) return;
            try
            {
                BeginInvoke(new Action(() =>
                {
                    SetFeedback(string.Format("Print failed for '{0}': {1}", job.filename, err), BrandTheme.DangerFg, BrandTheme.DangerBg);
                }));
            }
            catch { }
        }

        private void RenderPrintQueue()
        {
            if (pnlQueueList == null || lblQueueHeader == null) return;
            bool isPaired = !string.IsNullOrEmpty(engine.Client.GetDeviceToken());
            List<DesktopQueueDisplayItem> items = isPaired
                ? AgentQueueClient.BuildDisplayRows(latestQueueSnapshot)
                : new List<DesktopQueueDisplayItem>();

            bool countChanged = lastQueueCount != items.Count;
            lastQueueCount = items.Count;

            string arrow = queueCollapsed ? "\u25B8" : "\u25BE";
            lblQueueHeader.Text = string.Format("{0} Print Queue ({1})", arrow, items.Count);

            if (lblQueueSummary != null)
            {
                int paidCount = 0;
                int unpaidCount = 0;
                foreach (var it in items)
                {
                    if (it.IsPaid) paidCount++;
                    else unpaidCount++;
                }
                lblQueueSummary.Text = isPaired
                    ? string.Format("{0} Paid/Printing \u00B7 {1} Unpaid", paidCount, unpaidCount)
                    : "Pair workstation to view live orders";
            }

            string emptyMsg = isPaired ? "No active orders in queue." : "Pair this workstation to monitor incoming print orders.";
            string fp = BuildQueueFingerprint(items, emptyMsg);
            if (fp != queueFingerprint)
            {
                queueFingerprint = fp;
                RebuildQueueRows(items, emptyMsg);
                ApplyResponsiveLayout(!userModifiedWindowBounds);
            }
            else if (countChanged)
            {
                ApplyResponsiveLayout(!userModifiedWindowBounds);
            }
        }

        private void RebuildQueueRows(List<DesktopQueueDisplayItem> items, string emptyMsg)
        {
            pnlQueueList.SuspendLayout();
            pnlQueueList.AutoScroll = false;
            while (pnlQueueList.Controls.Count > 0)
            {
                Control c = pnlQueueList.Controls[0];
                pnlQueueList.Controls.RemoveAt(0);
                c.Dispose();
            }
            if (items.Count == 0)
            {
                pnlQueueList.Controls.Add(new Label
                {
                    Dock = DockStyle.Fill,
                    Text = emptyMsg,
                    ForeColor = BrandTheme.TextSecondary,
                    BackColor = BrandTheme.CardBg,
                    TextAlign = ContentAlignment.MiddleCenter,
                    Font = metrics.CardSubFont,
                    AutoEllipsis = true
                });
                pnlQueueList.ResumeLayout();
                return;
            }
            int y = 0;
            foreach (var it in items)
            {
                var row = new PrintQueueRow(metrics)
                {
                    Item = it,
                    Left = 0,
                    Top = y,
                    Width = Math.Max(metrics.Px(240), pnlQueueList.ClientSize.Width)
                };
                pnlQueueList.Controls.Add(row);
                y += row.Height;
            }
            pnlQueueList.ResumeLayout();
        }

        private void ReflowQueueRows(int sectionWidth, bool needScroll)
        {
            if (pnlQueueList == null) return;
            pnlQueueList.SuspendLayout();
            if (pnlQueueList.AutoScroll != needScroll) pnlQueueList.AutoScroll = needScroll;
            int innerW = Math.Max(metrics.Px(220), sectionWidth - (needScroll ? metrics.ScrollbarReserve : metrics.Px(2)));
            int y = 0;
            foreach (Control c in pnlQueueList.Controls)
            {
                var row = c as PrintQueueRow;
                if (row == null) continue;
                int top = y - (needScroll ? pnlQueueList.VerticalScroll.Value : 0);
                if (row.Left != 0 || row.Top != top || row.Width != innerW) row.SetBounds(0, top, innerW, row.Height);
                y += row.Height;
            }
            pnlQueueList.ResumeLayout();
        }

        private static string BuildQueueFingerprint(List<DesktopQueueDisplayItem> items, string emptyMsg)
        {
            var sb = new StringBuilder();
            sb.Append(emptyMsg);
            foreach (var it in items)
            {
                sb.Append(';').Append(it.Key).Append('|').Append(it.TopLine).Append('|').Append(it.BottomLine)
                  .Append('|').Append(it.PaymentLabel).Append('|').Append(it.StatusLabel);
            }
            return sb.ToString();
        }
    }
}
