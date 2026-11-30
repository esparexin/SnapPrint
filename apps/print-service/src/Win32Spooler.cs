using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Printing;
using System.IO;
using System.Runtime.InteropServices;
using System.Text.RegularExpressions;

namespace SnapPrint.Service
{
    public class PrinterTelemetryInfo
    {
        public string Name { get; set; }
        public string PortName { get; set; }
        public string DriverName { get; set; }
        public string Status { get; set; }
        public string HardwareAlert { get; set; }
        public string DisplayMessage { get; set; }
        public int PendingQueueCount { get; set; }
        public bool IsUsbConnected { get; set; }
        public bool IsColorSupported { get; set; }
        public bool IsDefault { get; set; }
        public string ConnectionType { get; set; }
    }

    public static class Win32Spooler
    {
        [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Auto)]
        public struct DOCINFO
        {
            [MarshalAs(UnmanagedType.LPTStr)] public string pDocName;
            [MarshalAs(UnmanagedType.LPTStr)] public string pOutputFile;
            [MarshalAs(UnmanagedType.LPTStr)] public string pDataType;
        }

        [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Auto)]
        public struct PRINTER_INFO_2
        {
            public string pServerName;
            public string pPrinterName;
            public string pShareName;
            public string pPortName;
            public string pDriverName;
            public string pComment;
            public string pLocation;
            public IntPtr pDevMode;
            public string pSepFile;
            public string pPrintProcessor;
            public string pDatatype;
            public string pParameters;
            public IntPtr pSecurityDescriptor;
            public uint Attributes;
            public uint Priority;
            public uint DefaultPriority;
            public uint StartTime;
            public uint UntilTime;
            public uint Status;
            public uint cJobs;
            public uint AveragePPM;
        }

        [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Auto)]
        public struct JOB_INFO_2
        {
            public uint JobId;
            public string pPrinterName;
            public string pMachineName;
            public string pUserName;
            public string pDocument;
            public string pNotifyName;
            public string pDatatype;
            public string pPrintProcessor;
            public string pParameters;
            public string pDriverName;
            public IntPtr pDevMode;
            public string pStatus;
            public IntPtr pSecurityDescriptor;
            public uint Status;
            public uint Priority;
            public uint Position;
            public uint StartTime;
            public uint UntilTime;
            public uint TotalPages;
            public uint Size;
            public uint Time;
            public uint PagesPrinted;
        }

        [DllImport("winspool.drv", CharSet = CharSet.Auto, SetLastError = true)]
        public static extern bool OpenPrinter(string pPrinterName, out IntPtr phPrinter, IntPtr pDefault);

        [DllImport("winspool.drv", SetLastError = true)]
        public static extern bool ClosePrinter(IntPtr hPrinter);

        [DllImport("winspool.drv", CharSet = CharSet.Auto, SetLastError = true)]
        public static extern int StartDocPrinter(IntPtr hPrinter, int Level, [In] ref DOCINFO pDocInfo);

        [DllImport("winspool.drv", SetLastError = true)]
        public static extern bool EndDocPrinter(IntPtr hPrinter);

        [DllImport("winspool.drv", SetLastError = true)]
        public static extern bool StartPagePrinter(IntPtr hPrinter);

        [DllImport("winspool.drv", SetLastError = true)]
        public static extern bool EndPagePrinter(IntPtr hPrinter);

        [DllImport("winspool.drv", SetLastError = true)]
        public static extern bool WritePrinter(IntPtr hPrinter, IntPtr pBuf, int cdBuf, out int pcWritten);

        [DllImport("winspool.drv", CharSet = CharSet.Auto, SetLastError = true)]
        public static extern bool GetPrinter(IntPtr hPrinter, int Level, IntPtr pPrinter, int cbBuf, out int pcbNeeded);

        [DllImport("winspool.drv", CharSet = CharSet.Auto, SetLastError = true)]
        public static extern bool EnumPrinters(int Flags, string Name, uint Level, IntPtr pPrinterEnum, uint cbBuf, out uint pcbNeeded, out uint pcReturned);

        [DllImport("winspool.drv", CharSet = CharSet.Auto, SetLastError = true)]
        public static extern bool EnumJobs(IntPtr hPrinter, uint FirstJob, uint NoJobs, uint Level, IntPtr pJob, uint cbBuf, out uint pcbNeeded, out uint pcReturned);

        public const int PRINTER_ENUM_LOCAL = 0x00000002;
        public const int PRINTER_ENUM_CONNECTIONS = 0x00000004;
        public const uint PRINTER_ATTRIBUTE_WORK_OFFLINE = 0x00000400;

        public const uint PRINTER_STATUS_PAUSED = 0x00000001;
        public const uint PRINTER_STATUS_ERROR = 0x00000002;
        public const uint PRINTER_STATUS_PAPER_JAM = 0x00000008;
        public const uint PRINTER_STATUS_PAPER_OUT = 0x00000010;
        public const uint PRINTER_STATUS_OFFLINE = 0x00000080;
        public const uint PRINTER_STATUS_BUSY = 0x00000200;
        public const uint PRINTER_STATUS_PRINTING = 0x00000400;
        public const uint PRINTER_STATUS_TONER_LOW = 0x00020000;
        public const uint PRINTER_STATUS_NO_TONER = 0x00040000;
        public const uint PRINTER_STATUS_DOOR_OPEN = 0x00400000;
        public const uint PRINTER_STATUS_USER_INTERVENTION = 0x00100000;

        public static List<PrinterTelemetryInfo> GetDiscoveredPrinters()
        {
            var list = new List<PrinterTelemetryInfo>();
            uint cbNeeded = 0;
            uint cReturned = 0;
            int flags = PRINTER_ENUM_LOCAL | PRINTER_ENUM_CONNECTIONS;

            EnumPrinters(flags, null, 2, IntPtr.Zero, 0, out cbNeeded, out cReturned);
            if (cbNeeded == 0) return list;

            IntPtr pAddr = Marshal.AllocHGlobal((int)cbNeeded);
            try
            {
                if (EnumPrinters(flags, null, 2, pAddr, cbNeeded, out cbNeeded, out cReturned))
                {
                    int structSize = Marshal.SizeOf(typeof(PRINTER_INFO_2));
                    for (int i = 0; i < cReturned; i++)
                    {
                        IntPtr current = new IntPtr(pAddr.ToInt64() + (i * structSize));
                        PRINTER_INFO_2 pInfo = (PRINTER_INFO_2)Marshal.PtrToStructure(current, typeof(PRINTER_INFO_2));

                        string name = pInfo.pPrinterName ?? string.Empty;
                        if (IsVirtualPrinter(name, pInfo.pDriverName ?? string.Empty)) continue;

                        string alert = "none";
                        string status = "online";
                        string msg = "Ready";

                        if ((pInfo.Attributes & PRINTER_ATTRIBUTE_WORK_OFFLINE) != 0 || (pInfo.Status & PRINTER_STATUS_OFFLINE) != 0)
                        {
                            status = "offline";
                            alert = "none";
                            msg = "Printer offline or disconnected.";
                        }
                        else if ((pInfo.Status & PRINTER_STATUS_PAPER_JAM) != 0)
                        {
                            status = "error";
                            alert = "paper_jam";
                            msg = "Paper jam detected in feeder or paper path.";
                        }
                        else if ((pInfo.Status & PRINTER_STATUS_PAPER_OUT) != 0)
                        {
                            status = "error";
                            alert = "paper_out";
                            msg = "Paper tray is empty. Please load paper.";
                        }
                        else if ((pInfo.Status & PRINTER_STATUS_DOOR_OPEN) != 0)
                        {
                            status = "error";
                            alert = "door_open";
                            msg = "Printer access cover or door is open.";
                        }
                        else if ((pInfo.Status & PRINTER_STATUS_NO_TONER) != 0)
                        {
                            status = "error";
                            alert = "no_toner";
                            msg = "Ink or toner is empty.";
                        }
                        else if ((pInfo.Status & PRINTER_STATUS_TONER_LOW) != 0)
                        {
                            alert = "toner_low";
                            msg = "Ink or toner is low.";
                        }
                        else if ((pInfo.Status & (PRINTER_STATUS_BUSY | PRINTER_STATUS_PRINTING)) != 0)
                        {
                            status = "busy";
                            msg = "Printing active jobs.";
                        }

                        string port = (pInfo.pPortName ?? string.Empty).ToLowerInvariant();
                        string connType = "unknown";
                        bool isUsb = port.Contains("usb");
                        if (isUsb) connType = "usb";
                        else if (port.Contains("ip_") || port.Contains("wsd") || port.StartsWith("\\\\")) connType = "network";

                        bool isColor = Regex.IsMatch(name + " " + (pInfo.pDriverName ?? string.Empty), "color|cmyk|photo|l3150|l3250|l805|ecotank|pixma", RegexOptions.IgnoreCase);

                        list.Add(new PrinterTelemetryInfo
                        {
                            Name = name,
                            PortName = pInfo.pPortName ?? string.Empty,
                            DriverName = pInfo.pDriverName ?? name,
                            Status = status,
                            HardwareAlert = alert,
                            DisplayMessage = msg,
                            PendingQueueCount = (int)pInfo.cJobs,
                            IsUsbConnected = isUsb,
                            IsColorSupported = isColor,
                            ConnectionType = connType
                        });
                    }
                }
            }
            finally
            {
                Marshal.FreeHGlobal(pAddr);
            }

            return list;
        }

        private static bool IsVirtualPrinter(string name, string driver)
        {
            return Regex.IsMatch(name + " " + driver, "onenote|anydesk|fax|root print queue|microsoft print to pdf|xps document", RegexOptions.IgnoreCase);
        }

        public static bool SendRawBytesToPrinter(string printerName, string docName, byte[] bytes)
        {
            IntPtr hPrinter;
            if (!OpenPrinter(printerName, out hPrinter, IntPtr.Zero)) return false;

            try
            {
                DOCINFO di = new DOCINFO();
                di.pDocName = docName;
                di.pDataType = "RAW";

                int jobId = StartDocPrinter(hPrinter, 1, ref di);
                if (jobId == 0) return false;

                try
                {
                    if (!StartPagePrinter(hPrinter)) return false;
                    try
                    {
                        IntPtr pUnmanagedBytes = Marshal.AllocCoTaskMem(bytes.Length);
                        try
                        {
                            Marshal.Copy(bytes, 0, pUnmanagedBytes, bytes.Length);
                            int written;
                            return WritePrinter(hPrinter, pUnmanagedBytes, bytes.Length, out written);
                        }
                        finally
                        {
                            Marshal.FreeCoTaskMem(pUnmanagedBytes);
                        }
                    }
                    finally
                    {
                        EndPagePrinter(hPrinter);
                    }
                }
                finally
                {
                    EndDocPrinter(hPrinter);
                }
            }
            finally
            {
                ClosePrinter(hPrinter);
            }
        }

        public static void PrintImageDocument(string printerName, string filePath, int copies, bool isDuplex)
        {
            using (PrintDocument doc = new PrintDocument())
            {
                doc.PrinterSettings.PrinterName = printerName;
                doc.PrinterSettings.Copies = (short)Math.Max(1, copies);
                if (doc.PrinterSettings.CanDuplex)
                {
                    doc.PrinterSettings.Duplex = isDuplex ? Duplex.Vertical : Duplex.Simplex;
                }

                using (Image img = Image.FromFile(filePath))
                {
                    doc.PrintPage += (sender, e) =>
                    {
                        Rectangle bounds = e.MarginBounds;
                        float ratio = Math.Min((float)bounds.Width / img.Width, (float)bounds.Height / img.Height);
                        int w = (int)(img.Width * ratio);
                        int h = (int)(img.Height * ratio);
                        int x = bounds.X + (bounds.Width - w) / 2;
                        int y = bounds.Y + (bounds.Height - h) / 2;
                        e.Graphics.DrawImage(img, x, y, w, h);
                        e.HasMorePages = false;
                    };
                    doc.Print();
                }
            }
        }
    }
}
