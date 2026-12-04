using System;
using System.Collections.Generic;
using System.Drawing;
using System.Text;
using System.Windows.Forms;

namespace SnapPrint.Service
{
    public partial class SetupWindow
    {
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

            bool countsChanged = lastRegCount != regModels.Count || lastAvailCount != availModels.Count;
            lastRegCount = regModels.Count;
            lastAvailCount = availModels.Count;

            lblRegHeader.Text = string.Format("{0} Connected Printers ({1})", regCollapsed ? "\u25B8" : "\u25BE", regModels.Count);
            lblAvailHeader.Text = string.Format("{0} Other Printers ({1})", availCollapsed ? "\u25B8" : "\u25BE", availModels.Count);

            string regEmpty = !isPaired
                ? "Pair this workstation with your studio key to view registered printers."
                : (!hasCompletedInitialDiscovery
                    ? "Checking registered printers..."
                    : (!string.IsNullOrEmpty(lastRegError) ? "Unable to load printers: " + lastRegError : "No printers connected yet. Click 'Connect' below."));
            string availEmpty = !hasCompletedInitialDiscovery
                ? "Scanning Windows printers..."
                : (showVirtual ? "All discovered printers are already connected to SnapPrint." : "No new physical printers detected on this PC.");

            bool regRebuilt = RenderCardList(pnlRegList, ref regFingerprint, regModels, regEmpty, ExecuteDisconnectCard);
            bool availRebuilt = RenderCardList(pnlAvailList, ref availFingerprint, availModels, availEmpty, ExecuteConnectCard);

            if (countsChanged || regRebuilt || availRebuilt) ApplyResponsiveLayout(true);
            if (userTriggered) SetFeedback(string.Format("Refreshed: {0} available, {1} registered.", availModels.Count, regModels.Count), BrandTheme.TextSecondary, BrandTheme.CardBg);
        }

        private bool RenderCardList(
            Panel container,
            ref string prevFingerprint,
            List<PrinterCardItemModel> models,
            string emptyMessage,
            Action<PrinterCardItemModel> onAction)
        {
            string nextFp = BuildFingerprint(models, emptyMessage);
            if (nextFp == prevFingerprint) return false;
            prevFingerprint = nextFp;

            container.SuspendLayout();
            container.AutoScroll = false;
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
                    Font = metrics.CardSubFont,
                    AutoEllipsis = true
                });
                container.ResumeLayout();
                return true;
            }

            int y = 0;
            foreach (var model in models)
            {
                var row = new PrinterCardRow(metrics)
                {
                    Model = model,
                    IsSelected = string.Equals(selectedCardId, model.Id, StringComparison.OrdinalIgnoreCase),
                    Left = 0,
                    Top = y,
                    Width = Math.Max(metrics.Px(260), container.ClientSize.Width)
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
                y += row.Height + metrics.CardGap;
            }
            container.ResumeLayout();
            return true;
        }

        private void ReflowCardContainer(Panel container, int sectionWidth, bool needScroll)
        {
            container.SuspendLayout();
            if (container.AutoScroll != needScroll)
            {
                container.AutoScroll = needScroll;
            }
            int innerW = Math.Max(metrics.Px(220), sectionWidth - (needScroll ? metrics.ScrollbarReserve : metrics.Px(2)));
            int y = 0;
            foreach (Control control in container.Controls)
            {
                var row = control as PrinterCardRow;
                if (row == null) continue;
                int targetTop = y - (needScroll ? container.VerticalScroll.Value : 0);
                if (row.Left != 0 || row.Top != targetTop || row.Width != innerW)
                {
                    row.SetBounds(0, targetTop, innerW, row.Height);
                }
                y += row.Height + metrics.CardGap;
            }
            container.ResumeLayout();
        }

        private void UpdateCardSelection(Panel list)
        {
            foreach (Control control in list.Controls)
            {
                var row = control as PrinterCardRow;
                if (row != null) row.IsSelected = string.Equals(selectedCardId, row.Model.Id, StringComparison.OrdinalIgnoreCase);
            }
        }

        private string BuildFingerprint(List<PrinterCardItemModel> models, string emptyMessage)
        {
            var sb = new StringBuilder();
            sb.Append(busyPrinterId ?? "").Append('|').Append(emptyMessage);
            foreach (var m in models)
            {
                sb.Append(';').Append(m.Id).Append('|').Append(m.Title).Append('|').Append(m.QueueText).Append('|')
                  .Append(m.DetailsText).Append('|').Append(m.StatusText).Append('|').Append(m.ActionText)
                  .Append('|').Append(m.ActionEnabled).Append('|').Append(m.Subtitle);
            }
            return sb.ToString();
        }
    }
}
