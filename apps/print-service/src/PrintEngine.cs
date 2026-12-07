using System;
using System.Collections.Generic;
using System.IO;
using System.Threading;

namespace SnapPrint.Service
{
    public class PrintEngine
    {
        private const int LongPollWaitMs = 25000;
        private const int HeartbeatIntervalMs = 30000;
        private const int QueuePollIntervalMs = 4000;
        private readonly FastifyClient client;
        private readonly object queueSyncLock = new object();
        private readonly HashSet<string> seenOrderIds = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        private bool hasSeededOrders;
        private Thread workerThread;
        private Thread heartbeatThread;
        private Thread queuePollThread;
        private volatile bool isRunning;
        private volatile bool deferInitialSync;

        public FastifyClient Client { get { return client; } }
        public bool IsRunning { get { return isRunning; } }
        public event Action OnStateSynced;
        public event Action<AgentQueueSnapshotDto> OnQueueUpdated;
        public event Action<AgentQueueOrderAlertDto> OnNewOrderArrived;
        public event Action<PrintJobItem> OnPrintCommandExecuted;
        public event Action<PrintJobItem, string> OnPrintCommandFailed;

        public PrintEngine(FastifyClient client)
        {
            this.client = client;
        }

        public void Start()
        {
            Start(false);
        }

        public void Start(bool deferInitialPrinterSync)
        {
            if (isRunning) return;
            deferInitialSync = deferInitialPrinterSync;
            isRunning = true;
            workerThread = new Thread(WorkerLoop) { IsBackground = true };
            heartbeatThread = new Thread(HeartbeatLoop) { IsBackground = true };
            queuePollThread = new Thread(QueuePollLoop) { IsBackground = true };
            workerThread.Start();
            heartbeatThread.Start();
            queuePollThread.Start();
        }

        public void ResetOrderAlertBaseline()
        {
            lock (queueSyncLock)
            {
                seenOrderIds.Clear();
                hasSeededOrders = false;
            }
        }

        public AgentQueueSnapshotDto SyncQueueNow()
        {
            string token = client.GetDeviceToken();
            if (string.IsNullOrEmpty(token)) return null;

            var snap = AgentQueueClient.FetchQueue(client);
            if (snap == null) return null;

            var newAlerts = new List<AgentQueueOrderAlertDto>();
            lock (queueSyncLock)
            {
                if (snap.recentOrders != null)
                {
                    foreach (var ord in snap.recentOrders)
                    {
                        if (string.IsNullOrEmpty(ord.orderId)) continue;
                        if (seenOrderIds.Add(ord.orderId) && hasSeededOrders)
                        {
                            newAlerts.Add(ord);
                        }
                    }
                }
                hasSeededOrders = true;
            }

            foreach (var alert in newAlerts)
            {
                var orderHandler = OnNewOrderArrived;
                if (orderHandler != null) orderHandler(alert);
            }

            var queueHandler = OnQueueUpdated;
            if (queueHandler != null) queueHandler(snap);
            return snap;
        }

        private void QueuePollLoop()
        {
            while (isRunning)
            {
                try
                {
                    if (!string.IsNullOrEmpty(client.GetDeviceToken()))
                    {
                        SyncQueueNow();
                    }
                }
                catch { }

                for (int elapsed = 0; isRunning && elapsed < QueuePollIntervalMs; elapsed += 500)
                {
                    Thread.Sleep(500);
                }
            }
        }

        public void Stop()
        {
            isRunning = false;
            client.AbortPendingFetch();
        }

        private void HeartbeatLoop()
        {
            bool firstTick = true;
            while (isRunning)
            {
                try
                {
                    string token = client.GetDeviceToken();
                    if (!string.IsNullOrEmpty(token))
                    {
                        client.SendHeartbeat();
                        if (!(firstTick && deferInitialSync))
                        {
                            SyncRegisteredPrintersStatus();
                            var handler = OnStateSynced;
                            if (handler != null) handler();
                        }
                    }
                }
                catch { }

                firstTick = false;
                for (int elapsed = 0; isRunning && elapsed < HeartbeatIntervalMs; elapsed += 1000)
                {
                    Thread.Sleep(1000);
                }
            }
        }

        private void WorkerLoop()
        {
            while (isRunning)
            {
                bool sleepBeforeNext = true;
                try
                {
                    string token = client.GetDeviceToken();
                    if (!string.IsNullOrEmpty(token))
                    {
                        bool ok;
                        var jobs = client.FetchPendingJobs(LongPollWaitMs, out ok);
                        foreach (var job in jobs)
                        {
                            if (!isRunning) break;
                            ExecuteJob(job);
                        }
                        if (ok) sleepBeforeNext = false;
                    }
                }
                catch { }

                if (isRunning && sleepBeforeNext)
                {
                    Thread.Sleep(3000);
                }
            }
        }

        public void SyncRegisteredPrintersStatus()
        {
            string err;
            var registered = client.GetRegisteredPrinters(out err);
            if (!string.IsNullOrEmpty(err)) return;

            var ownedIds = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            foreach (var reg in registered)
            {
                if (reg.isOwnedByCurrentDevice && !string.IsNullOrEmpty(reg.id))
                {
                    ownedIds.Add(reg.id);
                }
            }
            if (ownedIds.Count == 0) return;

            var discovered = Win32Spooler.GetDiscoveredPrinters();
            var matched = new List<PrinterTelemetryInfo>();
            foreach (var p in discovered)
            {
                string pid = !string.IsNullOrEmpty(p.PrinterId) ? p.PrinterId : Win32Spooler.BuildPrinterId(p.Name);
                if (ownedIds.Contains(pid))
                {
                    matched.Add(p);
                }
            }
            client.SyncPrinters(matched, "status_only");
        }

        private void ExecuteJob(PrintJobItem job)
        {
            client.UpdateJobStatus(job.jobId, "processing");
            SyncQueueNow();

            string tempFile = null;
            // Leave an uncertain submission in processing for server-side stall detection.
            bool submissionAttempted = false;
            try
            {
                string ext = Path.GetExtension(job.filename);
                if (string.IsNullOrEmpty(ext)) ext = ".pdf";
                string safeName = Path.GetFileName(job.filename) ?? "document.bin";
                foreach (char bad in Path.GetInvalidFileNameChars()) safeName = safeName.Replace(bad, '_');
                tempFile = Path.Combine(Path.GetTempPath(), string.Format("snapprint_{0}_{1}", job.jobId, safeName));
                string dlError;
                if (client.DownloadDocument(job.jobId, tempFile, out dlError))
                {
                    bool isDuplex = string.Equals(job.sides, "double", StringComparison.OrdinalIgnoreCase);
                    int copies = Math.Max(1, job.copies);
                    bool isWebp = ext.Equals(".webp", StringComparison.OrdinalIgnoreCase);
                    bool isImage =
                        ext.Equals(".png", StringComparison.OrdinalIgnoreCase) ||
                        ext.Equals(".jpg", StringComparison.OrdinalIgnoreCase) ||
                        ext.Equals(".jpeg", StringComparison.OrdinalIgnoreCase) ||
                        isWebp;

                    if (isImage)
                    {
                        byte[] predecodedPng = isWebp
                            ? WinRtWebpDecoder.DecodeWebpToPngBytes(File.ReadAllBytes(tempFile))
                            : null;
                        Win32Spooler.PrintImageDocument(
                            job.printerName, tempFile, copies, isDuplex,
                            job.filename, job.paperSize, job.colorMode, job.paperSizeMeta,
                            () => { submissionAttempted = true; }, predecodedPng, job.orientation, job.scaling);
                    }
                    else if (ext.Equals(".pdf", StringComparison.OrdinalIgnoreCase))
                    {
                        WindowsPdfPrinter.PrintPdfDocument(
                            job.printerName, tempFile, job.filename,
                            copies, job.sides, job.paperSize, job.colorMode, job.pageRange,
                            null, job.paperSizeMeta, () => { submissionAttempted = true; },
                            job.orientation, job.scaling, job.isPrecomposedOutput);
                    }
                    else
                    {
                        Win32Spooler.EnsurePrinterAvailable(job.printerName);
                        byte[] bytes = File.ReadAllBytes(tempFile);
                        submissionAttempted = true;
                        Win32Spooler.SendRawBytesToPrinter(job.printerName, job.filename, bytes);
                    }

                    bool acked = client.UpdateJobStatusWithRetry(job.jobId, "completed");
                    if (acked)
                    {
                        var execHandler = OnPrintCommandExecuted;
                        if (execHandler != null) execHandler(job);
                    }
                    else
                    {
                        var failHandler = OnPrintCommandFailed;
                        if (failHandler != null) failHandler(job, "Printed physically, but completion ACK to server failed.");
                    }
                    SyncQueueNow();
                }
                else
                {
                    string reason = string.IsNullOrEmpty(dlError)
                        ? "Failed to download document from server."
                        : "Failed to download document from server: " + dlError;
                    if (reason.Length > 450) reason = reason.Substring(0, 450);
                    client.UpdateJobStatusWithRetry(job.jobId, "failed", reason, 2);
                    var failHandler = OnPrintCommandFailed;
                    if (failHandler != null) failHandler(job, reason);
                    SyncQueueNow();
                }
            }
            catch (Exception ex)
            {
                string errMsg = ex.Message ?? "Print execution failed.";
                if (errMsg.Length > 450) errMsg = errMsg.Substring(0, 450);
                if (submissionAttempted)
                {
                    client.UpdateJobStatusWithRetry(job.jobId, "processing",
                        "Uncertain print outcome after spooler submission: " + errMsg, 2);
                    var failHandler = OnPrintCommandFailed;
                    if (failHandler != null) failHandler(job, "Uncertain print outcome: " + errMsg);
                }
                else
                {
                    client.UpdateJobStatusWithRetry(job.jobId, "failed",
                        "Print preparation failed: " + errMsg, 2);
                    var failHandler = OnPrintCommandFailed;
                    if (failHandler != null) failHandler(job, errMsg);
                }
                SyncQueueNow();
            }
            finally
            {
                try { if (File.Exists(tempFile)) File.Delete(tempFile); } catch { }
            }
        }
    }
}
