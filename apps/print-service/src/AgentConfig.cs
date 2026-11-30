using System;

namespace SnapPrint.Service
{
    public class AgentConfig
    {
        public string ApiUrl { get; set; }
        public string StudioId { get; set; }
        public string StudioName { get; set; }
        public string DeviceId { get; set; }
        public string DeviceTokenEncrypted { get; set; }
    }

    public class PrintJobItem
    {
        public string jobId { get; set; }
        public string studioId { get; set; }
        public string orderId { get; set; }
        public string printerName { get; set; }
        public string filename { get; set; }
        public int copies { get; set; }
        public string sides { get; set; }
        public string paperSize { get; set; }
        public string status { get; set; }
    }
}
