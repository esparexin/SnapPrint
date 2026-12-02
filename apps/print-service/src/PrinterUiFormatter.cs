using System;
using System.Collections.Generic;
using System.Drawing;

namespace SnapPrint.Service
{
    public static class PrinterUiFormatter
    {
        public static PrinterCardItemModel ToAvailableCardModel(PrinterTelemetryInfo p, bool isPaired, bool isBusyConnecting)
        {
            Color sBg, sFg;
            string sLabel = ResolveStatusVisual(p.Status, true, false, out sBg, out sFg);

            string sizes = p.SupportedPaperSizes != null && p.SupportedPaperSizes.Count > 0
                ? string.Join("/", p.SupportedPaperSizes.ToArray())
                : "A4";
            string connLabel = string.IsNullOrEmpty(p.ConnectionType) ? "Printer" : FormatConnectionType(p.ConnectionType);
            string mfgModel = BuildMfgModel(p.Manufacturer, p.Model);
            string sourceInfo = !string.IsNullOrEmpty(mfgModel) ? mfgModel : (p.DriverName ?? string.Empty);

            var parts = new List<string> { connLabel };
            if (!string.IsNullOrEmpty(sourceInfo) && !sourceInfo.Equals(p.Name, StringComparison.OrdinalIgnoreCase)) parts.Add(sourceInfo);
            parts.Add(p.IsColorSupported ? "Color" : "B&W");
            if (p.CanDuplex) parts.Add("Duplex");
            if (!string.IsNullOrEmpty(p.PortName)) parts.Add(p.PortName);
            parts.Add(sizes);

            return new PrinterCardItemModel
            {
                Id = !string.IsNullOrEmpty(p.PrinterId) ? p.PrinterId : Win32Spooler.BuildPrinterId(p.Name),
                Title = p.Name,
                Subtitle = string.Join(" · ", parts.ToArray()),
                StatusText = sLabel,
                StatusBg = sBg,
                StatusFg = sFg,
                QueueText = FormatQueuePill(p.PendingQueueCount),
                ActionText = isBusyConnecting ? "Adding..." : (isPaired ? "Connect" : "Pair First"),
                ActionEnabled = isPaired && !isBusyConnecting,
                IsPrimaryAction = true,
                DetailsText = FormatAvailableDetails(p),
                TagData = p
            };
        }

        public static PrinterCardItemModel ToRegisteredCardModel(RegisteredPrinterInfo p, PrinterTelemetryInfo localOs, bool isBusyRemoving)
        {
            string liveStatus = localOs != null && p.isOwnedByCurrentDevice ? localOs.Status : p.status;
            bool liveOsInstalled = p.isOwnedByCurrentDevice && localOs != null ? true : p.isOsInstalled;
            int queueCount = localOs != null && p.isOwnedByCurrentDevice ? localOs.PendingQueueCount : p.pendingQueueCount;

            Color sBg, sFg;
            string sLabel = ResolveStatusVisual(liveStatus, liveOsInstalled, true, out sBg, out sFg);

            var parts = new List<string>();
            bool isPrimary = string.Equals(p.role, "primary", StringComparison.OrdinalIgnoreCase) ||
                string.Equals(p.role, "active_color", StringComparison.OrdinalIgnoreCase) ||
                string.Equals(p.role, "active_bw", StringComparison.OrdinalIgnoreCase);
            parts.Add(isPrimary ? "Primary" : "Backup");
            if (string.Equals(p.printMode, "color_only", StringComparison.OrdinalIgnoreCase)) parts.Add("Color Only");
            else if (string.Equals(p.printMode, "both", StringComparison.OrdinalIgnoreCase)) parts.Add("B&W & Color");
            else if (string.Equals(p.printMode, "bw_only", StringComparison.OrdinalIgnoreCase)) parts.Add("B&W Only");
            else parts.Add(p.isColorSupported ? "Color" : "B&W");
            if (rowIsDisabled(p)) parts.Add("Disabled");
            if (string.Equals(p.duplexSupport, "supported", StringComparison.OrdinalIgnoreCase)) parts.Add("Duplex");
            if (!string.IsNullOrEmpty(p.portName)) parts.Add(p.portName);

            string alert = localOs != null ? localOs.HardwareAlert : p.hardwareAlert;
            if (!string.IsNullOrEmpty(alert) && alert != "none") parts.Add(alert.Replace("_", " "));
            if (!p.isOwnedByCurrentDevice) parts.Add("Another PC");
            else if (p.isAdminLocked) parts.Add("Admin Locked");

            string actionLabel = isBusyRemoving ? "Removing..." : (p.isAdminLocked ? "Locked" : (p.isOwnedByCurrentDevice ? "Disconnect" : "Other PC"));
            return new PrinterCardItemModel
            {
                Id = p.id,
                Title = p.name,
                Subtitle = string.Join(" · ", parts.ToArray()),
                StatusText = sLabel,
                StatusBg = sBg,
                StatusFg = sFg,
                QueueText = FormatQueuePill(queueCount),
                ActionText = actionLabel,
                ActionEnabled = p.isOwnedByCurrentDevice && !p.isAdminLocked && !isBusyRemoving,
                IsPrimaryAction = false,
                DetailsText = FormatRegisteredDetails(p, queueCount),
                TagData = p
            };
        }

        private static bool rowIsDisabled(RegisteredPrinterInfo p)
        {
            return !p.isEnabled;
        }

        private static string FormatConnectionType(string conn)
        {
            string c = (conn ?? "").ToLowerInvariant();
            if (c == "usb") return "USB";
            if (c == "network") return "Network";
            if (c == "virtual") return "Virtual";
            return "Printer";
        }

        private static string FormatQueuePill(int count)
        {
            if (count <= 0) return string.Empty;
            return string.Format("{0} in queue", count);
        }

        private static string ResolveStatusVisual(string status, bool isOsInstalled, bool isRegistered, out Color bg, out Color fg)
        {
            if (!isOsInstalled) { bg = BrandTheme.DangerBg; fg = BrandTheme.DangerFg; return "Removed"; }
            string st = (status ?? "offline").ToLowerInvariant();
            if (st == "online") { bg = BrandTheme.SuccessBg; fg = BrandTheme.SuccessFg; return isRegistered ? "Connected" : "Ready"; }
            if (st == "busy") { bg = BrandTheme.InfoBg; fg = BrandTheme.InfoFg; return "Printing"; }
            if (st == "error") { bg = BrandTheme.DangerBg; fg = BrandTheme.DangerFg; return "Error"; }
            bg = BrandTheme.WarningBg;
            fg = BrandTheme.WarningFg;
            return "Offline";
        }

        private static string BuildMfgModel(string mfg, string model)
        {
            return string.Format("{0} {1}", mfg ?? "", model ?? "").Trim();
        }

        public static string FormatAvailableDetails(PrinterTelemetryInfo p)
        {
            if (p == null) return "Click any printer to view driver details, or click Connect.";
            string sizes = p.SupportedPaperSizes != null && p.SupportedPaperSizes.Count > 0
                ? string.Join(", ", p.SupportedPaperSizes.ToArray())
                : "A4";
            string device = BuildMfgModel(p.Manufacturer, p.Model);
            return string.Format("{0}{1} | Driver: {2} | Port: {3} | Sizes: {4}",
                p.Name,
                string.IsNullOrEmpty(device) ? "" : " (" + device + ")",
                Truncate(p.DriverName ?? "Unknown", 32),
                string.IsNullOrEmpty(p.PortName) ? "N/A" : p.PortName,
                sizes);
        }

        public static string FormatRegisteredDetails(RegisteredPrinterInfo p, int queueCount = 0)
        {
            if (p == null) return string.Empty;
            string stateNote = !p.isOsInstalled
                ? "Removed from Windows (config preserved)"
                : (string.Equals(p.status, "online", StringComparison.OrdinalIgnoreCase) ? "Connected & Ready" : (p.displayMessage ?? p.status ?? "Offline"));
            string sizes = p.supportedPaperSizes != null && p.supportedPaperSizes.Length > 0
                ? string.Join(", ", p.supportedPaperSizes)
                : "A4";
            string queueNote = queueCount > 0 ? string.Format(" | Queue: {0}", queueCount) : string.Empty;
            return string.Format("{0} — {1}{2} | Driver: {3} | Sizes: {4}",
                p.name, stateNote, queueNote, Truncate(p.driverName ?? "Unknown", 28), sizes);
        }

        private static string Truncate(string value, int maxLen)
        {
            if (string.IsNullOrEmpty(value)) return string.Empty;
            return value.Length <= maxLen ? value : value.Substring(0, maxLen - 2) + "..";
        }
    }
}
