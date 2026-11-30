using System;
using System.Collections.Generic;
using System.IO;
using System.Net;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Web.Script.Serialization;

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

    public class FastifyClient
    {
        private readonly JavaScriptSerializer serializer = new JavaScriptSerializer();
        private AgentConfig config;

        public AgentConfig Config { get { return config; } }

        public FastifyClient()
        {
            ServicePointManager.SecurityProtocol = SecurityProtocolType.Tls12;
            LoadConfig();
        }

        public string GetConfigPath()
        {
            string appData = Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData);
            string dir = Path.Combine(appData, ".snapprint");
            if (!Directory.Exists(dir)) Directory.CreateDirectory(dir);
            return Path.Combine(dir, "agent-config.json");
        }

        public void LoadConfig()
        {
            string path = GetConfigPath();
            if (File.Exists(path))
            {
                try
                {
                    string json = File.ReadAllText(path, Encoding.UTF8);
                    config = serializer.Deserialize<AgentConfig>(json);
                }
                catch
                {
                    config = new AgentConfig();
                }
            }
            if (config == null) config = new AgentConfig();
            if (string.IsNullOrEmpty(config.ApiUrl))
            {
                config.ApiUrl = "https://snapprint.onrender.com";
            }
        }

        public void SaveConfig()
        {
            string path = GetConfigPath();
            string json = serializer.Serialize(config);
            File.WriteAllText(path, json, Encoding.UTF8);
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

        private string Protect(string plain)
        {
            if (string.IsNullOrEmpty(plain)) return string.Empty;
            byte[] bytes = Encoding.UTF8.GetBytes(plain);
            byte[] enc = ProtectedData.Protect(bytes, null, DataProtectionScope.CurrentUser);
            return Convert.ToBase64String(enc);
        }

        private string Unprotect(string cipher)
        {
            if (string.IsNullOrEmpty(cipher)) return string.Empty;
            try
            {
                byte[] enc = Convert.FromBase64String(cipher);
                byte[] bytes = ProtectedData.Unprotect(enc, null, DataProtectionScope.CurrentUser);
                return Encoding.UTF8.GetString(bytes);
            }
            catch
            {
                return string.Empty;
            }
        }

        public string GetDeviceToken()
        {
            if (config == null) return string.Empty;
            return Unprotect(config.DeviceTokenEncrypted);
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
                        config.DeviceTokenEncrypted = Protect(dict["deviceToken"].ToString());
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
                catch (WebException ex)
                {
                    CheckIfUnbound(ex);
                    return false;
                }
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

                var d = new Dictionary<string, object>
                {
                    { "printerId", pid },
                    { "name", p.Name },
                    { "driverName", p.DriverName },
                    { "connectionType", p.ConnectionType },
                    { "isColorSupported", p.IsColorSupported },
                    { "supportedPaperSizes", new string[] { "A4", "A3", "legal" } },
                    { "duplexSupport", "unknown" },
                    { "status", p.Status },
                    { "isDefaultOsPrinter", p.IsDefault },
                    { "lastSeenAt", now },
                    { "telemetry", new Dictionary<string, object> {
                        { "hardwareAlert", p.HardwareAlert },
                        { "displayMessage", p.DisplayMessage },
                        { "pendingQueueCount", p.PendingQueueCount },
                        { "isUsbConnected", p.IsUsbConnected }
                    }}
                };
                dtoList.Add(d);
            }

            var root = new Dictionary<string, object>
            {
                { "timestamp", now },
                { "printers", dtoList }
            };

            using (var wc = new WebClient())
            {
                wc.Headers[HttpRequestHeader.ContentType] = "application/json";
                wc.Headers["x-device-token"] = token;
                wc.Encoding = Encoding.UTF8;
                try
                {
                    wc.UploadString(url, "POST", serializer.Serialize(root));
                    return true;
                }
                catch (WebException ex)
                {
                    CheckIfUnbound(ex);
                    return false;
                }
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
                            string itemJson = serializer.Serialize(item);
                            list.Add(serializer.Deserialize<PrintJobItem>(itemJson));
                        }
                    }
                    return list;
                }
                catch (WebException ex)
                {
                    CheckIfUnbound(ex);
                    return new List<PrintJobItem>();
                }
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
                try
                {
                    wc.DownloadFile(url, targetPath);
                    return true;
                }
                catch
                {
                    return false;
                }
            }
        }

        public void UpdateJobStatus(string jobId, string status, int pagesPrinted = 0, int totalPages = 0, string error = null)
        {
            string token = GetDeviceToken();
            if (string.IsNullOrEmpty(token)) return;

            string url = string.Format("{0}/agent/jobs/{1}/status", config.ApiUrl.TrimEnd('/'), Uri.EscapeDataString(jobId));
            var d = new Dictionary<string, object>
            {
                { "status", status }
            };
            if (pagesPrinted > 0) d["pagesPrinted"] = pagesPrinted;
            if (totalPages > 0) d["totalPages"] = totalPages;
            if (!string.IsNullOrEmpty(error)) d["errorMessage"] = error;

            using (var wc = new WebClient())
            {
                wc.Headers[HttpRequestHeader.ContentType] = "application/json";
                wc.Headers["x-device-token"] = token;
                wc.Encoding = Encoding.UTF8;
                try
                {
                    wc.UploadString(url, "POST", serializer.Serialize(d));
                }
                catch (WebException ex)
                {
                    CheckIfUnbound(ex);
                }
            }
        }

        private void CheckIfUnbound(WebException ex)
        {
            if (ex.Response is HttpWebResponse)
            {
                var resp = (HttpWebResponse)ex.Response;
                if (resp.StatusCode == HttpStatusCode.Unauthorized)
                {
                    ClearCredentials();
                }
            }
        }
    }
}
