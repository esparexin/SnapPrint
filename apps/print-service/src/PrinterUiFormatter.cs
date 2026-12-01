using System;
using System.Drawing;
using System.Text;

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
            string connLabel = string.IsNullOrEmpty(p.ConnectionType) ? "UNKNOWN" : p.ConnectionType.ToUpperInvariant();
            string mfgModel = BuildMfgModel(p.Manufacturer, p.Model);
            string sub = string.Format("{0}{1} · {2}{3} · {4}",
                string.IsNullOrEmpty(mfgModel) ? (p.DriverName ?? "Printer") : mfgModel,
                string.IsNullOrEmpty(p.PortName) ? "" : " · " + p.PortName,
                p.IsColorSupported ? "Color" : "B&W",
                p.CanDuplex ? " · Duplex" : "",
                sizes);

            return new PrinterCardItemModel
            {
                Id = !string.IsNullOrEmpty(p.PrinterId) ? p.PrinterId : Win32Spooler.BuildPrinterId(p.Name),
                Title = p.Name,
                Subtitle = sub,
                StatusText = sLabel,
                StatusBg = sBg,
                StatusFg = sFg,
                ConnText = connLabel,
                ActionText = isBusyConnecting ? "Adding..." : (isPaired ? "Connect" : "Pair First"),
                ActionEnabled = isPaired && !isBusyConnecting,
                IsPrimaryAction = true,
                DetailsText = FormatAvailableDetails(p),
                TagData = p
            };
        }

        public static PrinterCardItemModel ToRegisteredCardModel(RegisteredPrinterInfo p, bool isBusyRemoving)
        {
            Color sBg, sFg;
            string sLabel = ResolveStatusVisual(p.status, p.isOsInstalled, true, out sBg, out sFg);
            string roleText = string.IsNullOrEmpty(p.role) ? "standby" : p.role.Replace("_", " ").ToUpperInvariant();
            string caps = string.Format("{0}{1}",
                p.isColorSupported ? "Color" : "B&W",
                string.Equals(p.duplexSupport, "supported", StringComparison.OrdinalIgnoreCase) ? " · Duplex" : "");
            string scope = !p.isOwnedByCurrentDevice ? " · Another PC" : (p.isAdminLocked ? " · Admin Locked" : "");
            string sub = string.Format("{0} · {1}{2}{3}",
                roleText,
                caps,
                string.IsNullOrEmpty(p.portName) ? "" : " · " + p.portName,
                scope);

            string actionLabel = isBusyRemoving ? "Removing..." : (p.isAdminLocked ? "Locked" : (p.isOwnedByCurrentDevice ? "Disconnect" : "Other PC"));
            return new PrinterCardItemModel
            {
                Id = p.id,
                Title = p.name,
                Subtitle = sub,
                StatusText = sLabel,
                StatusBg = sBg,
                StatusFg = sFg,
                ConnText = string.IsNullOrEmpty(p.role) ? "STANDBY" : (p.role == "standby" ? "STANDBY" : "ACTIVE"),
                ActionText = actionLabel,
                ActionEnabled = p.isOwnedByCurrentDevice && !p.isAdminLocked && !isBusyRemoving,
                IsPrimaryAction = false,
                DetailsText = FormatRegisteredDetails(p),
                TagData = p
            };
        }

        private static string ResolveStatusVisual(string status, bool isOsInstalled, bool isRegistered, out Color bg, out Color fg)
        {
            if (!isOsInstalled)
            {
                bg = BrandTheme.DangerBg;
                fg = BrandTheme.DangerFg;
                return "REMOVED";
            }
            string st = (status ?? "offline").ToLowerInvariant();
            if (st == "online")
            {
                bg = BrandTheme.SuccessBg;
                fg = BrandTheme.SuccessFg;
                return isRegistered ? "CONNECTED" : "READY";
            }
            if (st == "busy") { bg = BrandTheme.InfoBg; fg = BrandTheme.InfoFg; return "PRINTING"; }
            if (st == "error") { bg = BrandTheme.DangerBg; fg = BrandTheme.DangerFg; return "ERROR"; }
            bg = BrandTheme.WarningBg;
            fg = BrandTheme.WarningFg;
            return "OFFLINE";
        }

        private static string BuildMfgModel(string mfg, string model)
        {
            string combined = string.Format("{0} {1}", mfg ?? "", model ?? "").Trim();
            return combined;
        }

        public static string FormatAvailableDetails(PrinterTelemetryInfo p)
        {
            if (p == null) return "Click any printer card to inspect driver & capabilities, or click Connect to add it to SnapPrint.";
            string sizes = p.SupportedPaperSizes != null && p.SupportedPaperSizes.Count > 0
                ? string.Join(", ", p.SupportedPaperSizes.ToArray())
                : "A4";
            string device = BuildMfgModel(p.Manufacturer, p.Model);
            return string.Format("{0}{1}  |  Driver: {2}  |  Port: {3}  |  Sizes: {4}",
                p.Name,
                string.IsNullOrEmpty(device) ? "" : " (" + device + ")",
                Truncate(p.DriverName ?? "Unknown", 34),
                string.IsNullOrEmpty(p.PortName) ? "N/A" : p.PortName,
                sizes);
        }

        public static string FormatRegisteredDetails(RegisteredPrinterInfo p)
        {
            if (p == null) return string.Empty;
            string stateNote = !p.isOsInstalled
                ? "Removed from Windows (studio config & rates preserved)"
                : (string.Equals(p.status, "online", StringComparison.OrdinalIgnoreCase) ? "Connected & Ready" : (p.displayMessage ?? p.status ?? "Offline"));
            string sizes = p.supportedPaperSizes != null && p.supportedPaperSizes.Length > 0
                ? string.Join(", ", p.supportedPaperSizes)
                : "A4";
            return string.Format("{0} — {1}  |  Driver: {2}  |  Sizes: {3}",
                p.name,
                stateNote,
                Truncate(p.driverName ?? "Unknown", 30),
                sizes);
        }

        private static string Truncate(string value, int maxLen)
        {
            if (string.IsNullOrEmpty(value)) return string.Empty;
            return value.Length <= maxLen ? value : value.Substring(0, maxLen - 2) + "..";
        }
    }
}
