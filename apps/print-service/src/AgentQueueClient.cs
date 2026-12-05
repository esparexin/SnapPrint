using System;
using System.Collections.Generic;
using System.IO;
using System.Net;
using System.Text;
using System.Web.Script.Serialization;

namespace SnapPrint.Service
{
    public static class AgentQueueClient
    {
        public static AgentQueueSnapshotDto FetchQueue(FastifyClient client)
        {
            if (client == null) return null;
            string token = client.GetDeviceToken();
            if (string.IsNullOrEmpty(token)) return null;

            string apiBase = (client.Config.ApiUrl ?? string.Empty).TrimEnd('/');
            if (string.IsNullOrEmpty(apiBase)) return null;

            string url = apiBase + "/agent/queue";
            var req = (HttpWebRequest)WebRequest.Create(url);
            req.Method = "GET";
            req.Headers["x-device-token"] = token;
            req.Timeout = 10000;
            req.ReadWriteTimeout = 10000;

            try
            {
                using (var resp = (HttpWebResponse)req.GetResponse())
                using (var stream = resp.GetResponseStream())
                using (var reader = new StreamReader(stream, Encoding.UTF8))
                {
                    string json = reader.ReadToEnd();
                    var js = new JavaScriptSerializer();
                    return js.Deserialize<AgentQueueSnapshotDto>(json);
                }
            }
            catch (WebException ex)
            {
                client.CheckIfUnbound(ex);
                return null;
            }
            catch
            {
                return null;
            }
        }

        public static bool UnbindDevice(FastifyClient client)
        {
            if (client == null) return false;
            string token = client.GetDeviceToken();
            string apiBase = (client.Config.ApiUrl ?? string.Empty).TrimEnd('/');
            bool remoteOk = false;

            if (!string.IsNullOrEmpty(token) && !string.IsNullOrEmpty(apiBase))
            {
                string url = apiBase + "/agent/unbind";
                using (var wc = new WebClient())
                {
                    wc.Encoding = Encoding.UTF8;
                    wc.Headers[HttpRequestHeader.ContentType] = "application/json";
                    wc.Headers["x-device-token"] = token;
                    try
                    {
                        wc.UploadString(url, "POST", "{}");
                        remoteOk = true;
                    }
                    catch (WebException ex)
                    {
                        if (ex.Response is HttpWebResponse && ((HttpWebResponse)ex.Response).StatusCode == HttpStatusCode.Unauthorized)
                        {
                            remoteOk = true;
                        }
                    }
                    catch { }
                }
            }

            client.ClearCredentials();
            return remoteOk;
        }

        public static List<DesktopQueueDisplayItem> BuildDisplayRows(AgentQueueSnapshotDto snapshot)
        {
            var rows = new List<DesktopQueueDisplayItem>();
            if (snapshot == null) return rows;

            var activeJobOrderIds = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            if (snapshot.jobs != null)
            {
                foreach (var job in snapshot.jobs)
                {
                    if (!string.IsNullOrEmpty(job.orderId)) activeJobOrderIds.Add(job.orderId);
                    string ord = string.IsNullOrEmpty(job.orderNumber) ? job.orderId : job.orderNumber;
                    string cust = string.IsNullOrEmpty(job.customerName) ? string.Empty : " \u00B7 " + job.customerName;
                    string file = string.IsNullOrEmpty(job.filename) ? "Document" : job.filename;
                    string prn = string.IsNullOrEmpty(job.printerName) ? "Assigned Printer" : job.printerName;
                    bool isPaid = string.Equals(job.paymentStatus, "PAID", StringComparison.OrdinalIgnoreCase);
                    string bottom = file + " \u00B7 " + prn;
                    bool isBad = string.Equals(job.status, "failed", StringComparison.OrdinalIgnoreCase) ||
                        string.Equals(job.status, "stalled", StringComparison.OrdinalIgnoreCase);
                    if (isBad && !string.IsNullOrEmpty(job.errorMessage))
                    {
                        bottom = bottom + " \u00B7 " + job.errorMessage;
                    }
                    rows.Add(new DesktopQueueDisplayItem
                    {
                        Key = "job:" + (job.jobId ?? ord),
                        TopLine = "#" + ord + cust,
                        BottomLine = bottom,
                        PaymentLabel = isPaid ? "Paid" : "Unpaid",
                        IsPaid = isPaid,
                        StatusLabel = FormatJobStatusLabel(job.status),
                        StatusKind = NormalizeJobKind(job.status)
                    });
                }
            }

            if (snapshot.recentOrders != null)
            {
                foreach (var ord in snapshot.recentOrders)
                {
                    if (!string.IsNullOrEmpty(ord.orderId) && activeJobOrderIds.Contains(ord.orderId)) continue;
                    bool isPaid = string.Equals(ord.paymentStatus, "PAID", StringComparison.OrdinalIgnoreCase);
                    if (isPaid && string.Equals(ord.status, "completed", StringComparison.OrdinalIgnoreCase)) continue;
                    string ordNum = string.IsNullOrEmpty(ord.orderNumber) ? ord.orderId : ord.orderNumber;
                    string cust = string.IsNullOrEmpty(ord.customerName) ? string.Empty : " \u00B7 " + ord.customerName;
                    string file = string.IsNullOrEmpty(ord.filenameSummary) ? "Document" : ord.filenameSummary;
                    string tail = isPaid ? "Awaiting Printer" : "Awaiting Counter Pay";
                    rows.Add(new DesktopQueueDisplayItem
                    {
                        Key = "ord:" + (ord.orderId ?? ordNum),
                        TopLine = "#" + ordNum + cust,
                        BottomLine = file + " \u00B7 " + tail,
                        PaymentLabel = isPaid ? "Paid" : "Unpaid",
                        IsPaid = isPaid,
                        StatusLabel = isPaid ? "Queued" : "Waiting",
                        StatusKind = isPaid ? "queued" : "waiting"
                    });
                }
            }

            return rows;
        }

        private static string FormatJobStatusLabel(string raw)
        {
            if (string.Equals(raw, "processing", StringComparison.OrdinalIgnoreCase)) return "Printing";
            if (string.Equals(raw, "stalled", StringComparison.OrdinalIgnoreCase)) return "Stalled";
            if (string.Equals(raw, "failed", StringComparison.OrdinalIgnoreCase)) return "Failed";
            if (string.Equals(raw, "completed", StringComparison.OrdinalIgnoreCase)) return "Done";
            return "Queued";
        }

        private static string NormalizeJobKind(string raw)
        {
            if (string.Equals(raw, "processing", StringComparison.OrdinalIgnoreCase)) return "printing";
            if (string.Equals(raw, "failed", StringComparison.OrdinalIgnoreCase) || string.Equals(raw, "stalled", StringComparison.OrdinalIgnoreCase)) return "failed";
            return "queued";
        }
    }
}
