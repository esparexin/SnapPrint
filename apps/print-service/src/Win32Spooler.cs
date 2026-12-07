using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Imaging;
using System.Drawing.Printing;
using System.IO;
using System.Runtime.InteropServices;
using System.Text.RegularExpressions;

namespace SnapPrint.Service
{
    public static class Win32Spooler
    {
        public static bool SendRawBytesToPrinter(string printerName, string docName, byte[] bytes)
        {
            IntPtr hPrinter;
            if (!Win32Native.OpenPrinter(printerName, out hPrinter, IntPtr.Zero))
                throw new Exception("Unable to open printer: " + printerName);

            try
            {
                var docInfo = new Win32Native.DOCINFO { pDocName = docName, pDataType = "RAW" };
                if (Win32Native.StartDocPrinter(hPrinter, 1, ref docInfo) == 0)
                    throw new Exception("StartDocPrinter failed on printer: " + printerName);

                try
                {
                    if (!Win32Native.StartPagePrinter(hPrinter))
                        throw new Exception("StartPagePrinter failed on printer: " + printerName);

                    IntPtr pUnmanagedBytes = Marshal.AllocCoTaskMem(bytes.Length);
                    try
                    {
                        Marshal.Copy(bytes, 0, pUnmanagedBytes, bytes.Length);
                        int written;
                        if (!Win32Native.WritePrinter(hPrinter, pUnmanagedBytes, bytes.Length, out written))
                            throw new Exception("WritePrinter failed.");
                    }
                    finally
                    {
                        Marshal.FreeCoTaskMem(pUnmanagedBytes);
                        Win32Native.EndPagePrinter(hPrinter);
                    }
                }
                finally
                {
                    Win32Native.EndDocPrinter(hPrinter);
                }
            }
            finally
            {
                Win32Native.ClosePrinter(hPrinter);
            }
            return true;
        }

        public static void EnsurePrinterAvailable(string printerName)
        {
            var ps = new PrinterSettings { PrinterName = printerName };
            if (!ps.IsValid)
            {
                throw new InvalidOperationException("PRINTER_NOT_FOUND: Target printer '" + printerName + "' is not installed.");
            }
        }

        public static void PrintImageDocument(
            string printerName, string imagePath, int copies, bool duplex,
            string displayName = null, string paperSize = null, string colorMode = null,
            PaperSizeMetaInfo paperSizeMeta = null, Action onSpoolStarting = null, byte[] predecodedPng = null,
            string orientation = null, string scaling = null)
        {
            EnsurePrinterAvailable(printerName);
            byte[] pngBytes = predecodedPng;
            bool isDecodedWebp = predecodedPng != null;
            if (pngBytes == null && imagePath != null && imagePath.EndsWith(".webp", StringComparison.OrdinalIgnoreCase))
            {
                isDecodedWebp = true;
                pngBytes = WinRtWebpDecoder.DecodeWebpToPngBytes(File.ReadAllBytes(imagePath));
            }

            Image loadedImage = null;
            MemoryStream ownedStream = null;
            try
            {
                if (pngBytes != null)
                {
                    ownedStream = new MemoryStream(pngBytes);
                    loadedImage = Image.FromStream(ownedStream);
                }
                else
                {
                    loadedImage = Image.FromFile(imagePath);
                }
                using (var doc = new PrintDocument())
                {
                    WindowsPdfPrinter.ApplyPrinterSettings(
                        doc, printerName, displayName, copies, duplex ? "double" : "single", paperSize, colorMode, paperSizeMeta);
                    doc.DefaultPageSettings.Landscape = WindowsPdfPrinter.ResolveIsLandscape(
                        orientation, loadedImage.Width, loadedImage.Height);
                    doc.PrintPage += (s, ev) =>
                    {
                        bool hasRealDpi = !isDecodedWebp &&
                            (loadedImage.Flags & (int)ImageFlags.HasRealDpi) != 0 &&
                            loadedImage.HorizontalResolution > 0f &&
                            loadedImage.VerticalResolution > 0f;
                        float srcW100 = hasRealDpi ? (loadedImage.Width / loadedImage.HorizontalResolution) * 100f : loadedImage.Width;
                        float srcH100 = hasRealDpi ? (loadedImage.Height / loadedImage.VerticalResolution) * 100f : loadedImage.Height;
                        WindowsPdfPrinter.DrawImageWithScaling(ev, loadedImage, srcW100, srcH100, scaling, false, hasRealDpi);
                        ev.HasMorePages = false;
                    };
                    if (onSpoolStarting != null) onSpoolStarting();
                    doc.Print();
                }
            }
            finally
            {
                if (loadedImage != null) loadedImage.Dispose();
                if (ownedStream != null) ownedStream.Dispose();
            }
        }

        private static PrintableMarginsMmInfo QueryPrintableMarginsMm(string printerName)
        {
            IntPtr hdc = Win32Native.CreateDC("WINSPOOL", printerName, null, IntPtr.Zero);
            if (hdc == IntPtr.Zero) return null;
            try
            {
                int dpiX = Win32Native.GetDeviceCaps(hdc, Win32Native.LOGPIXELSX);
                int dpiY = Win32Native.GetDeviceCaps(hdc, Win32Native.LOGPIXELSY);
                int physW = Win32Native.GetDeviceCaps(hdc, Win32Native.PHYSICALWIDTH);
                int physH = Win32Native.GetDeviceCaps(hdc, Win32Native.PHYSICALHEIGHT);
                int horzRes = Win32Native.GetDeviceCaps(hdc, Win32Native.HORZRES);
                int vertRes = Win32Native.GetDeviceCaps(hdc, Win32Native.VERTRES);
                int offX = Win32Native.GetDeviceCaps(hdc, Win32Native.PHYSICALOFFSETX);
                int offY = Win32Native.GetDeviceCaps(hdc, Win32Native.PHYSICALOFFSETY);
                if (dpiX <= 0 || dpiY <= 0 || physW <= 0 || physH <= 0) return null;

                double leftMm = Math.Max(0.0, Math.Round((offX / (double)dpiX) * 25.4, 2));
                double topMm = Math.Max(0.0, Math.Round((offY / (double)dpiY) * 25.4, 2));
                double rightMm = Math.Max(0.0, Math.Round(((physW - offX - horzRes) / (double)dpiX) * 25.4, 2));
                double bottomMm = Math.Max(0.0, Math.Round(((physH - offY - vertRes) / (double)dpiY) * 25.4, 2));
                return new PrintableMarginsMmInfo
                {
                    topMm = topMm,
                    rightMm = rightMm,
                    bottomMm = bottomMm,
                    leftMm = leftMm
                };
            }
            catch { return null; }
            finally { Win32Native.DeleteDC(hdc); }
        }

        public static List<PrinterTelemetryInfo> GetDiscoveredPrinters()
        {
            var results = new List<PrinterTelemetryInfo>();
            uint flags = (uint)(Win32Native.PRINTER_ENUM_LOCAL | Win32Native.PRINTER_ENUM_CONNECTIONS);
            uint needed, returned;
            Win32Native.EnumPrinters((int)flags, null, 2, IntPtr.Zero, 0, out needed, out returned);
            if (needed == 0) return results;

            IntPtr pPrinters = Marshal.AllocHGlobal((int)needed);
            try
            {
                if (Win32Native.EnumPrinters((int)flags, null, 2, pPrinters, needed, out needed, out returned))
                {
                    IntPtr current = pPrinters;
                    int structSize = Marshal.SizeOf(typeof(Win32Native.PRINTER_INFO_2));
                    for (int i = 0; i < returned; i++)
                    {
                        var info = (Win32Native.PRINTER_INFO_2)Marshal.PtrToStructure(current, typeof(Win32Native.PRINTER_INFO_2));
                        current = (IntPtr)((long)current + structSize);

                        string driverName = !string.IsNullOrEmpty(info.pDriverName) ? info.pDriverName : info.pPrinterName;
                        bool isUsb = !string.IsNullOrEmpty(info.pPortName) && Regex.IsMatch(info.pPortName, "^USB[0-9]*", RegexOptions.IgnoreCase);
                        bool isVirtual = IsVirtualPrinter(info.pPrinterName, driverName, info.pPortName);
                        string alert = DetectHardwareAlert(info.Status, isUsb);
                        bool isOffline = (info.Status & Win32Native.PRINTER_STATUS_OFFLINE) != 0 || (info.Attributes & 0x00000400) != 0;
                        bool isBusy = (info.Status & (Win32Native.PRINTER_STATUS_BUSY | Win32Native.PRINTER_STATUS_PRINTING | Win32Native.PRINTER_STATUS_PROCESSING)) != 0;
                        bool hasError = alert == "paper_jam" || alert == "paper_out" || alert == "door_open" || alert == "no_toner" || alert == "user_intervention";
                        string mappedStatus = isOffline ? "offline" : (hasError ? "error" : (isBusy ? "busy" : "online"));

                        bool canDuplex = false;
                        bool supportsColor = false;
                        var paperSizes = new List<string>();

                        try
                        {
                            var settings = new PrinterSettings { PrinterName = info.pPrinterName };
                            if (settings.IsValid)
                            {
                                canDuplex = settings.CanDuplex;
                                supportsColor = settings.SupportsColor;
                                foreach (PaperSize ps in settings.PaperSizes)
                                {
                                    string pname = (ps.PaperName ?? "").ToLowerInvariant();
                                    if (pname.Contains("a4") && !paperSizes.Contains("A4")) paperSizes.Add("A4");
                                    else if (pname.Contains("a3") && !paperSizes.Contains("A3")) paperSizes.Add("A3");
                                    else if (pname.Contains("a5") && !paperSizes.Contains("A5")) paperSizes.Add("A5");
                                    else if (pname.Contains("a6") && !paperSizes.Contains("A6")) paperSizes.Add("A6");
                                    else if (pname.Contains("legal") && !paperSizes.Contains("legal")) paperSizes.Add("legal");
                                    else if (pname.Contains("letter") && !paperSizes.Contains("letter")) paperSizes.Add("letter");
                                    else if ((pname.Contains("4x6") || pname.Contains("4 x 6") || pname.Contains("10x15")) && !paperSizes.Contains("4x6")) paperSizes.Add("4x6");
                                    else if ((pname.Contains("5x7") || pname.Contains("5 x 7") || pname.Contains("13x18")) && !paperSizes.Contains("5x7")) paperSizes.Add("5x7");
                                }
                            }
                        }
                        catch { }

                        if (paperSizes.Count == 0)
                        {
                            paperSizes.Add("A4");
                        }

                        string manufacturer, model;
                        ExtractManufacturerAndModel(info.pPrinterName, driverName, out manufacturer, out model);
                        string connType = isVirtual ? "virtual" : (isUsb ? "usb" : (!string.IsNullOrEmpty(info.pPortName) ? "network" : "unknown"));

                        results.Add(new PrinterTelemetryInfo
                        {
                            PrinterId = BuildPrinterId(info.pPrinterName),
                            Name = info.pPrinterName,
                            PortName = info.pPortName,
                            DriverName = driverName,
                            Manufacturer = manufacturer,
                            Model = model,
                            IsVirtual = isVirtual,
                            Status = mappedStatus,
                            HardwareAlert = alert,
                            DisplayMessage = alert != "none" ? "Printer status: " + alert.Replace("_", " ") : (isOffline ? "Printer is offline" : "Ready"),
                            PendingQueueCount = (int)info.cJobs,
                            IsUsbConnected = isUsb,
                            IsColorSupported = supportsColor,
                            CanDuplex = canDuplex,
                            SupportedPaperSizes = paperSizes,
                            IsDefault = (info.Attributes & 0x00000004) != 0,
                            ConnectionType = connType,
                            PrintableMarginsMm = isVirtual ? null : QueryPrintableMarginsMm(info.pPrinterName)
                        });
                    }
                }
            }
            finally
            {
                Marshal.FreeHGlobal(pPrinters);
            }
            return results;
        }

        public static string BuildPrinterId(string name)
        {
            string safeName = string.IsNullOrEmpty(name) ? "Printer" : name.Trim();
            if (safeName.Length > 120) safeName = safeName.Substring(0, 120);
            string rawId = Regex.Replace(safeName, "[^a-zA-Z0-9_-]", "_").ToLowerInvariant();
            string pid = rawId.Length >= 3 ? rawId : "printer_" + rawId;
            return pid.Length > 60 ? pid.Substring(0, 60) : pid;
        }

        public static bool IsVirtualPrinter(string printerName, string driverName, string portName)
        {
            string combined = string.Format("{0} {1}", printerName ?? "", driverName ?? "");
            if (Regex.IsMatch(combined, "anydesk|onenote|xps document|microsoft print to pdf|fax|cutepdf|adobe pdf|foxit.*pdf|nitro.*pdf|virtual print|send to onenote", RegexOptions.IgnoreCase))
            {
                return true;
            }
            string port = (portName ?? "").Trim();
            return port.Equals("PORTPROMPT:", StringComparison.OrdinalIgnoreCase) ||
                   port.Equals("FILE:", StringComparison.OrdinalIgnoreCase) ||
                   port.Equals("SHRFAX:", StringComparison.OrdinalIgnoreCase);
        }

        public static void ExtractManufacturerAndModel(string printerName, string driverName, out string manufacturer, out string model)
        {
            manufacturer = string.Empty;
            model = string.Empty;
            string[] vendors = new string[]
            {
                "Konica Minolta", "Hewlett-Packard", "EPSON", "Canon", "HP", "Brother",
                "Kyocera", "Ricoh", "Xerox", "Samsung", "Pantum", "Lexmark", "Zebra",
                "TSC", "Microsoft", "Adobe", "AnyDesk"
            };
            string[] candidates = new string[] { driverName ?? "", printerName ?? "" };
            foreach (string candidate in candidates)
            {
                string trimmed = candidate.Trim();
                if (string.IsNullOrEmpty(trimmed)) continue;
                foreach (string vendor in vendors)
                {
                    if (trimmed.StartsWith(vendor + " ", StringComparison.OrdinalIgnoreCase) ||
                        trimmed.Equals(vendor, StringComparison.OrdinalIgnoreCase))
                    {
                        manufacturer = vendor == "Hewlett-Packard" ? "HP" : vendor;
                        string rest = trimmed.Length > vendor.Length ? trimmed.Substring(vendor.Length).Trim() : string.Empty;
                        if (rest.Length > 120) rest = rest.Substring(0, 120);
                        model = rest;
                        return;
                    }
                }
            }
        }

        public static string DetectHardwareAlert(uint status, bool isUsb)
        {
            if ((status & Win32Native.PRINTER_STATUS_PAPER_JAM) != 0) return "paper_jam";
            if ((status & Win32Native.PRINTER_STATUS_PAPER_OUT) != 0) return "paper_out";
            if ((status & Win32Native.PRINTER_STATUS_DOOR_OPEN) != 0) return "door_open";
            if ((status & Win32Native.PRINTER_STATUS_NO_TONER) != 0) return "no_toner";
            if ((status & Win32Native.PRINTER_STATUS_TONER_LOW) != 0) return "toner_low";
            if ((status & Win32Native.PRINTER_STATUS_OFFLINE) != 0) return isUsb ? "usb_unplugged" : "network_unreachable";
            if ((status & (Win32Native.PRINTER_STATUS_ERROR | Win32Native.PRINTER_STATUS_USER_INTERVENTION | Win32Native.PRINTER_STATUS_OUT_OF_MEMORY | Win32Native.PRINTER_STATUS_PAPER_PROBLEM)) != 0)
            {
                return "user_intervention";
            }
            return "none";
        }

        public static void GetActiveJobProgress(string printerName, out int pagesPrinted, out int totalPages)
        {
            pagesPrinted = 0;
            totalPages = 0;
            IntPtr hPrinter;
            if (!Win32Native.OpenPrinter(printerName, out hPrinter, IntPtr.Zero)) return;

            try
            {
                uint needed, returned;
                Win32Native.EnumJobs(hPrinter, 0, 1, 2, IntPtr.Zero, 0, out needed, out returned);
                if (needed == 0) return;

                IntPtr pJobs = Marshal.AllocHGlobal((int)needed);
                try
                {
                    if (Win32Native.EnumJobs(hPrinter, 0, 1, 2, pJobs, needed, out needed, out returned) && returned > 0)
                    {
                        var job = (Win32Native.JOB_INFO_2)Marshal.PtrToStructure(pJobs, typeof(Win32Native.JOB_INFO_2));
                        pagesPrinted = (int)job.PagesPrinted;
                        totalPages = (int)job.TotalPages;
                    }
                }
                finally
                {
                    Marshal.FreeHGlobal(pJobs);
                }
            }
            finally
            {
                Win32Native.ClosePrinter(hPrinter);
            }
        }
    }
}
