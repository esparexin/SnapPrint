using System;
using System.Collections.Generic;
using System.IO;
using System.Net;
using System.Text;
using System.Text.RegularExpressions;
using System.Web.Script.Serialization;

namespace SnapPrint.Service
{
    public class FastifyClient
    {
        private readonly JavaScriptSerializer serializer = new JavaScriptSerializer();
        private AgentConfig config;

        public AgentConfig Config { get { return config; } }

        public FastifyClient()
        {
            ServicePointManager.SecurityProtocol = SecurityProtocolType.Tls12;
            config = ConfigStore.Load();
        }

        public void SaveConfig()
        {
            ConfigStore.Save(config);
        }

        public void ClearCredentials()
        {
            if (config != null)
            {
                config.DeviceTokenEncrypted = null;
                config.StudioId = null;
                config.StudioName = null;
                config.DeviceId = null;
                SaveConfig();
            }
        }

        public string GetDeviceToken()
        {
            if (config == null) return string.Empty;
            return ConfigStore.Unprotect(config.DeviceTokenEncrypted);
        }

        public bool Enroll(string pairingCode)
        {
            string url = config.ApiUrl.TrimEnd('/') + "/agent/enroll";
            var payload = new Dictionary<string, object>
            {
                { "pairingCode", pairingCode.Trim().ToUpperInvariant() },
                { "hostname", Environment.MachineName },
                { "osPlatform", "win32" },
                { "agentVersion", "0.1.7" }
            };

            string json = serializer.Serialize(payload);
            using (var wc = new WebClient())
            {
                wc.Headers[HttpRequestHeader.ContentType] = "application/json";
                wc.Encoding = Encoding.UTF8;
                try
                {
                    string resp = wc.UploadString(url, "POST", json);
                    var dict = serializer.Deserialize<Dictionary<string, object>>(resp);

                    if (dict.ContainsKey("deviceToken") && dict.ContainsKey("studioId"))
                    {
                        config.StudioId = dict["studioId"].ToString();
                        config.StudioName = dict.ContainsKey("studioName") ? dict["studioName"].ToString() : config.StudioId;
                        config.DeviceId = dict.ContainsKey("deviceId") ? dict["deviceId"].ToString() : string.Empty;
                        config.DeviceTokenEncrypted = ConfigStore.Protect(dict["deviceToken"].ToString());
                        SaveConfig();
                        return true;
                    }
                }
                catch (WebException ex)
                {
                    string msg = "Enrollment failed.";
                    if (ex.Response != null)
                    {
                        using (var r = new StreamReader(ex.Response.GetResponseStream())) msg = r.ReadToEnd();
                    }
                    throw new Exception(msg);
                }
            }
            return false;
        }

        public bool SendHeartbeat()
        {
            string token = GetDeviceToken();
            if (string.IsNullOrEmpty(token)) return false;

            string url = config.ApiUrl.TrimEnd('/') + "/agent/heartbeat";
            using (var wc = new WebClient())
            {
                wc.Headers[HttpRequestHeader.ContentType] = "application/json";
                wc.Headers["x-device-token"] = token;
                try
                {
                    wc.UploadString(url, "POST", "{}");
                    return true;
                }
                catch (WebException ex) { CheckIfUnbound(ex); return false; }
            }
        }

        public bool SyncPrinters(List<PrinterTelemetryInfo> printers)
        {
            string token = GetDeviceToken();
            if (string.IsNullOrEmpty(token)) return false;

            string url = config.ApiUrl.TrimEnd('/') + "/agent/sync-printers";
            var dtoList = new List<Dictionary<string, object>>();
            string now = DateTime.UtcNow.ToString("o");

            foreach (var p in printers)
            {
                string rawId = Regex.Replace(p.Name, "[^a-zA-Z0-9_-]", "_").ToLowerInvariant();
                string pid = rawId.Length >= 3 ? rawId : "printer_" + rawId;
                if (pid.Length > 60) pid = pid.Substring(0, 60);

                dtoList.Add(new Dictionary<string, object>
                {
                    { "printerId", pid },
                    { "name", p.Name },
                    { "driverName", p.DriverName },
                    { "connectionType", p.ConnectionType },
                    { "isColorSupported", p.IsColorSupported },
                    { "supportedPaperSizes", p.SupportedPaperSizes != null && p.SupportedPaperSizes.Count > 0 ? p.SupportedPaperSizes.ToArray() : new string[] { "A4" } },
                    { "duplexSupport", p.CanDuplex ? "supported" : "unsupported" },
                    { "status", p.Status },
                    { "isDefaultOsPrinter", p.IsDefault },
                    { "lastSeenAt", now },
                    { "telemetry", new Dictionary<string, object> {
                        { "hardwareAlert", p.HardwareAlert },
                        { "displayMessage", p.DisplayMessage },
                        { "pendingQueueCount", p.PendingQueueCount },
                        { "isUsbConnected", p.IsUsbConnected }
                    }}
                });
            }

            using (var wc = new WebClient())
            {
                wc.Headers[HttpRequestHeader.ContentType] = "application/json";
                wc.Headers["x-device-token"] = token;
                wc.Encoding = Encoding.UTF8;
                try
                {
                    wc.UploadString(url, "POST", serializer.Serialize(new Dictionary<string, object> { { "timestamp", now }, { "printers", dtoList } }));
                    return true;
                }
                catch (WebException ex) { CheckIfUnbound(ex); return false; }
            }
        }

        public List<PrintJobItem> FetchPendingJobs()
        {
            string token = GetDeviceToken();
            if (string.IsNullOrEmpty(token)) return new List<PrintJobItem>();

            string url = config.ApiUrl.TrimEnd('/') + "/agent/jobs/pending";
            using (var wc = new WebClient())
            {
                wc.Headers["x-device-token"] = token;
                wc.Encoding = Encoding.UTF8;
                try
                {
                    string json = wc.DownloadString(url);
                    var dict = serializer.Deserialize<Dictionary<string, object>>(json);
                    var list = new List<PrintJobItem>();
                    if (dict.ContainsKey("jobs") && dict["jobs"] is System.Collections.ArrayList)
                    {
                        var arr = (System.Collections.ArrayList)dict["jobs"];
                        foreach (var item in arr)
                        {
                            list.Add(serializer.Deserialize<PrintJobItem>(serializer.Serialize(item)));
                        }
                    }
                    return list;
                }
                catch (WebException ex) { CheckIfUnbound(ex); return new List<PrintJobItem>(); }
            }
        }

        public bool DownloadDocument(string jobId, string targetPath)
        {
            string token = GetDeviceToken();
            if (string.IsNullOrEmpty(token)) return false;

            string url = string.Format("{0}/agent/jobs/{1}/document", config.ApiUrl.TrimEnd('/'), Uri.EscapeDataString(jobId));
            using (var wc = new WebClient())
            {
                wc.Headers["x-device-token"] = token;
                try { wc.DownloadFile(url, targetPath); return true; } catch { return false; }
            }
        }

        public void UpdateJobStatus(string jobId, string status, int pagesPrinted = 0, int totalPages = 0, string error = null)
        {
            string token = GetDeviceToken();
            if (string.IsNullOrEmpty(token)) return;

            string url = string.Format("{0}/agent/jobs/{1}/status", config.ApiUrl.TrimEnd('/'), Uri.EscapeDataString(jobId));
            var d = new Dictionary<string, object> { { "status", status } };
            if (pagesPrinted > 0) d["pagesPrinted"] = pagesPrinted;
            if (totalPages > 0) d["totalPages"] = totalPages;
            if (!string.IsNullOrEmpty(error)) d["errorMessage"] = error;

            using (var wc = new WebClient())
            {
                wc.Headers[HttpRequestHeader.ContentType] = "application/json";
                wc.Headers["x-device-token"] = token;
                wc.Encoding = Encoding.UTF8;
                try { wc.UploadString(url, "POST", serializer.Serialize(d)); }
                catch (WebException ex) { CheckIfUnbound(ex); }
            }
        }

        public bool CheckUpdate(out string latestVersion, out string downloadUrl)
        {
            latestVersion = "0.1.7";
            downloadUrl = string.Empty;
            string url = config.ApiUrl.TrimEnd('/') + "/downloads/windows-service/metadata";
            using (var wc = new WebClient())
            {
                try
                {
                    string json = wc.DownloadString(url);
                    var dict = serializer.Deserialize<Dictionary<string, object>>(json);
                    if (dict.ContainsKey("version")) latestVersion = dict["version"].ToString();
                    if (dict.ContainsKey("downloadUrl")) downloadUrl = dict["downloadUrl"].ToString();
                    return !string.Equals(latestVersion, "0.1.7", StringComparison.OrdinalIgnoreCase);
                }
                catch { return false; }
            }
        }

        private void CheckIfUnbound(WebException ex)
        {
            if (ex.Response is HttpWebResponse && ((HttpWebResponse)ex.Response).StatusCode == HttpStatusCode.Unauthorized)
            {
                ClearCredentials();
            }
        }
    }
}
