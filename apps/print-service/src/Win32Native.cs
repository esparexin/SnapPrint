using System;
using System.Runtime.InteropServices;

namespace SnapPrint.Service
{
    public class PrintableMarginsMmInfo
    {
        public double topMm { get; set; }
        public double rightMm { get; set; }
        public double bottomMm { get; set; }
        public double leftMm { get; set; }
    }

    public class PrinterTelemetryInfo
    {
        public string PrinterId { get; set; }
        public string Name { get; set; }
        public string PortName { get; set; }
        public string DriverName { get; set; }
        public string Manufacturer { get; set; }
        public string Model { get; set; }
        public bool IsVirtual { get; set; }
        public string Status { get; set; }
        public string HardwareAlert { get; set; }
        public string DisplayMessage { get; set; }
        public int PendingQueueCount { get; set; }
        public bool IsUsbConnected { get; set; }
        public bool IsColorSupported { get; set; }
        public bool CanDuplex { get; set; }
        public System.Collections.Generic.List<string> SupportedPaperSizes { get; set; }
        public bool IsDefault { get; set; }
        public string ConnectionType { get; set; }
        public PrintableMarginsMmInfo PrintableMarginsMm { get; set; }
    }

    public class RegisteredPrinterInfo
    {
        public string id { get; set; }
        public string name { get; set; }
        public string driverName { get; set; }
        public string manufacturer { get; set; }
        public string model { get; set; }
        public string portName { get; set; }
        public string role { get; set; }
        public string printMode { get; set; }
        public bool isEnabled { get; set; }
        public string status { get; set; }
        public bool isOsInstalled { get; set; }
        public bool isColorSupported { get; set; }
        public string duplexSupport { get; set; }
        public string[] supportedPaperSizes { get; set; }
        public bool isDefaultOsPrinter { get; set; }
        public string deviceId { get; set; }
        public bool isOwnedByCurrentDevice { get; set; }
        public string assignmentType { get; set; }
        public string hardwareAlert { get; set; }
        public string displayMessage { get; set; }
        public int pendingQueueCount { get; set; }
    }

    public static class Win32Native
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

        [DllImport("user32.dll")]
        public static extern bool SetForegroundWindow(IntPtr hWnd);

        [DllImport("user32.dll")]
        public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);

        [DllImport("user32.dll", CharSet = CharSet.Auto)]
        public static extern int RegisterWindowMessage(string lpString);

        [DllImport("user32.dll")]
        private static extern bool SetProcessDPIAware();

        public static void TryEnableDpiAwareness()
        {
            try { SetProcessDPIAware(); }
            catch { }
        }

        public const int HORZRES = 8;
        public const int VERTRES = 10;
        public const int LOGPIXELSX = 88;
        public const int LOGPIXELSY = 90;
        public const int PHYSICALWIDTH = 110;
        public const int PHYSICALHEIGHT = 111;
        public const int PHYSICALOFFSETX = 112;
        public const int PHYSICALOFFSETY = 113;

        [DllImport("gdi32.dll", CharSet = CharSet.Auto)]
        public static extern IntPtr CreateDC(string lpszDriver, string lpszDevice, string lpszOutput, IntPtr lpInitData);

        [DllImport("gdi32.dll")]
        public static extern bool DeleteDC(IntPtr hdc);

        [DllImport("gdi32.dll")]
        public static extern int GetDeviceCaps(IntPtr hdc, int nIndex);

        public const int SW_RESTORE = 9;

        public const int PRINTER_ENUM_LOCAL = 0x00000002;
        public const int PRINTER_ENUM_CONNECTIONS = 0x00000004;
        public const uint PRINTER_STATUS_PAUSED = 0x00000001;
        public const uint PRINTER_STATUS_ERROR = 0x00000002;
        public const uint PRINTER_STATUS_PENDING_DELETION = 0x00000004;
        public const uint PRINTER_STATUS_PAPER_JAM = 0x00000008;
        public const uint PRINTER_STATUS_PAPER_OUT = 0x00000010;
        public const uint PRINTER_STATUS_MANUAL_FEED = 0x00000020;
        public const uint PRINTER_STATUS_PAPER_PROBLEM = 0x00000040;
        public const uint PRINTER_STATUS_OFFLINE = 0x00000080;
        public const uint PRINTER_STATUS_IO_ACTIVE = 0x00000100;
        public const uint PRINTER_STATUS_BUSY = 0x00000200;
        public const uint PRINTER_STATUS_PRINTING = 0x00000400;
        public const uint PRINTER_STATUS_OUTPUT_BIN_FULL = 0x00000800;
        public const uint PRINTER_STATUS_NOT_AVAILABLE = 0x00001000;
        public const uint PRINTER_STATUS_WAITING = 0x00002000;
        public const uint PRINTER_STATUS_PROCESSING = 0x00004000;
        public const uint PRINTER_STATUS_INITIALIZING = 0x00008000;
        public const uint PRINTER_STATUS_WARMING_UP = 0x00010000;
        public const uint PRINTER_STATUS_TONER_LOW = 0x00020000;
        public const uint PRINTER_STATUS_NO_TONER = 0x00040000;
        public const uint PRINTER_STATUS_PAGE_PUNT = 0x00080000;
        public const uint PRINTER_STATUS_USER_INTERVENTION = 0x00100000;
        public const uint PRINTER_STATUS_OUT_OF_MEMORY = 0x00200000;
        public const uint PRINTER_STATUS_DOOR_OPEN = 0x00400000;
        public const uint PRINTER_STATUS_SERVER_UNKNOWN = 0x00800000;
        public const uint PRINTER_STATUS_POWER_SAVE = 0x01000000;
    }
}
