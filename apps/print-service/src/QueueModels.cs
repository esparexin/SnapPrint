using System;
using System.Collections.Generic;

namespace SnapPrint.Service
{
    public class AgentPrintQueueJobDto
    {
        public string jobId { get; set; }
        public string studioId { get; set; }
        public string orderId { get; set; }
        public string orderNumber { get; set; }
        public string customerName { get; set; }
        public string paymentStatus { get; set; }
        public string orderStatus { get; set; }
        public string itemId { get; set; }
        public string assetId { get; set; }
        public string targetPrinterId { get; set; }
        public string printerName { get; set; }
        public string colorMode { get; set; }
        public string paperSize { get; set; }
        public string sides { get; set; }
        public int copies { get; set; }
        public string filename { get; set; }
        public string status { get; set; }
        public string errorMessage { get; set; }
        public string createdAt { get; set; }
        public string updatedAt { get; set; }
    }

    public class AgentQueueOrderAlertDto
    {
        public string orderId { get; set; }
        public string orderNumber { get; set; }
        public string customerName { get; set; }
        public int totalAmountMinor { get; set; }
        public string paymentStatus { get; set; }
        public string status { get; set; }
        public string filenameSummary { get; set; }
        public string createdAt { get; set; }
    }

    public class AgentQueueSummaryDto
    {
        public int activePrintCount { get; set; }
        public int unpaidOrderCount { get; set; }
    }

    public class AgentQueueSnapshotDto
    {
        public List<AgentPrintQueueJobDto> jobs { get; set; }
        public List<AgentQueueOrderAlertDto> recentOrders { get; set; }
        public AgentQueueSummaryDto summary { get; set; }
        public string serverTime { get; set; }
    }

    public class DesktopQueueDisplayItem
    {
        public string Key { get; set; }
        public string TopLine { get; set; }
        public string BottomLine { get; set; }
        public string PaymentLabel { get; set; }
        public bool IsPaid { get; set; }
        public string StatusLabel { get; set; }
        public string StatusKind { get; set; }
    }
}
