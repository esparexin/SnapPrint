using System;
using System.Collections.Generic;
using System.Text;

namespace SnapPrint.Service
{
    public static class PrinterUiFormatter
    {
        public static string FormatAvailableItem(PrinterTelemetryInfo p)
        {
            if (p == null) return string.Empty;
            string name = Truncate(p.Name ?? "Printer", 26);
            string status = string.IsNullOrEmpty(p.Status) ? "online" : p.Status.ToUpperInvariant();
            string conn = string.IsNullOrEmpty(p.ConnectionType) ? "UNKNOWN" : p.ConnectionType.ToUpperInvariant();
            if (!string.IsNullOrEmpty(p.PortName))
            {
                conn = string.Format("{0} ({1})", conn, Truncate(p.PortName, 14));
            }
            string caps = string.Format("{0}{1}", p.IsColorSupported ? "Color" : "B&W", p.CanDuplex ? ", Duplex" : "");
            string sizes = p.SupportedPaperSizes != null && p.SupportedPaperSizes.Count > 0
                ? string.Join("/", p.SupportedPaperSizes.ToArray())
                : "A4";
            return string.Format("{0,-26} | {1,-7} | {2,-20} | {3} [{4}]", name, status, Truncate(conn, 20), caps, sizes);
        }

        public static string FormatRegisteredItem(RegisteredPrinterInfo p)
        {
            if (p == null) return string.Empty;
            string name = Truncate(p.name ?? "Printer", 24);
            string stateLabel;
            if (!p.isOsInstalled)
            {
                stateLabel = "REMOVED";
            }
            else if (string.Equals(p.status, "online", StringComparison.OrdinalIgnoreCase))
            {
                stateLabel = "CONNECTED";
            }
            else if (string.IsNullOrEmpty(p.status))
            {
                stateLabel = "OFFLINE";
            }
            else
            {
                stateLabel = p.status.ToUpperInvariant();
            }

            string roleLabel = string.IsNullOrEmpty(p.role) ? "standby" : p.role.ToUpperInvariant();
            string caps = string.Format("{0}{1}",
                p.isColorSupported ? "Color" : "B&W",
                string.Equals(p.duplexSupport, "supported", StringComparison.OrdinalIgnoreCase) ? ", Duplex" : "");
            string scope = p.isOwnedByCurrentDevice ? "" : " [Other PC]";
            string lockTag = p.isAdminLocked ? " [Admin]" : "";
            return string.Format("{0,-24} | {1,-9} | {2,-12} | {3}{4}{5}", name, stateLabel, roleLabel, caps, scope, lockTag);
        }

        public static string FormatAvailableDetails(PrinterTelemetryInfo p)
        {
            if (p == null) return "Select a printer to view driver, port, and capability details.";
            var sb = new StringBuilder();
            sb.AppendFormat("{0} — Status: {1}", p.Name, (p.Status ?? "online").ToUpperInvariant());
            if (!string.IsNullOrEmpty(p.Manufacturer) || !string.IsNullOrEmpty(p.Model))
            {
                sb.AppendFormat(" | Device: {0} {1}", p.Manufacturer ?? "", p.Model ?? "");
            }
            sb.AppendLine();
            string sizes = p.SupportedPaperSizes != null && p.SupportedPaperSizes.Count > 0
                ? string.Join(", ", p.SupportedPaperSizes.ToArray())
                : "A4";
            sb.AppendFormat("Driver: {0} | Port: {1} | {2} | Duplex: {3} | Sizes: {4}",
                Truncate(p.DriverName ?? "Unknown", 32),
                string.IsNullOrEmpty(p.PortName) ? "N/A" : Truncate(p.PortName, 18),
                p.IsColorSupported ? "Color + B&W" : "B&W Only",
                p.CanDuplex ? "Yes" : "No",
                sizes);
            return sb.ToString();
        }

        public static string FormatRegisteredDetails(RegisteredPrinterInfo p)
        {
            if (p == null) return string.Empty;
            var sb = new StringBuilder();
            string stateNote = !p.isOsInstalled
                ? "REMOVED FROM WINDOWS (config preserved)"
                : (string.Equals(p.status, "online", StringComparison.OrdinalIgnoreCase) ? "Connected & Ready" : (p.status ?? "offline").ToUpperInvariant());
            sb.AppendFormat("{0} — {1}", p.name, stateNote);
            if (!string.IsNullOrEmpty(p.displayMessage) && p.isOsInstalled)
            {
                sb.AppendFormat(" ({0})", Truncate(p.displayMessage, 40));
            }
            sb.AppendLine();
            string sizes = p.supportedPaperSizes != null && p.supportedPaperSizes.Length > 0
                ? string.Join(", ", p.supportedPaperSizes)
                : "A4";
            sb.AppendFormat("Driver: {0} | Port: {1} | Role: {2} | Sizes: {3}",
                Truncate(p.driverName ?? "Unknown", 30),
                string.IsNullOrEmpty(p.portName) ? "N/A" : Truncate(p.portName, 16),
                string.IsNullOrEmpty(p.role) ? "standby" : p.role,
                sizes);
            return sb.ToString();
        }

        private static string Truncate(string value, int maxLen)
        {
            if (string.IsNullOrEmpty(value)) return string.Empty;
            return value.Length <= maxLen ? value : value.Substring(0, maxLen - 2) + "..";
        }
    }
}
