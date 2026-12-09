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
        private readonly object pendingReqLock = new object();
        private HttpWebRequest activePendingRequest;
        private AgentConfig config;

        public AgentConfig Config { get { return config; } }

        public FastifyClient()
        {
            SelfUpdater.ConfigureTls();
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
                { "agentVersion", SelfUpdater.GetCurrentVersion() }
            };

            var js = new JavaScriptSerializer();
            string json = js.Serialize(payload);
            using (var wc = new WebClient())
            {
                wc.Headers[HttpRequestHeader.ContentType] = "application/json";
                wc.Encoding = Encoding.UTF8;
                try
                {
                    string resp = wc.UploadString(url, "POST", json);
                    var dict = js.Deserialize<Dictionary<string, object>>(resp);

                    if (dict.ContainsKey("deviceToken") && dict.ContainsKey("studioId"))
                    {
                        config.StudioId = dict["studioId"].ToString();
                        config.StudioName = dict.ContainsKey("studioName") ? dict["studioName"].ToString() : config.StudioId;
                        config.DeviceId = dict.ContainsKey("deviceId") ? dict["deviceId"].ToString() : string.Empty;
                        config.WorkstationLabel = Environment.MachineName;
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
            var payload = new Dictionary<string, object> { { "agentVersion", SelfUpdater.GetCurrentVersion() } };
            var js = new JavaScriptSerializer();
            using (var wc = new WebClient())
            {
                wc.Headers[HttpRequestHeader.ContentType] = "application/json";
                wc.Headers["x-device-token"] = token;
                wc.Encoding = Encoding.UTF8;
                try
                {
                    wc.UploadString(url, "POST", js.Serialize(payload));
                    return true;
                }
                catch (WebException ex) { CheckIfUnbound(ex); return false; }
                catch { return false; }
            }
        }

        private List<Dictionary<string, object>> BuildPrinterDtoList(List<PrinterTelemetryInfo> printers, string now)
        {
            var dtoList = new List<Dictionary<string, object>>();
            if (printers == null) return dtoList;

            foreach (var p in printers)
            {
                string safeName = string.IsNullOrEmpty(p.Name) ? "Printer" : p.Name.Trim();
                if (safeName.Length > 120) safeName = safeName.Substring(0, 120);
                string safeDriver = string.IsNullOrEmpty(p.DriverName) ? safeName : p.DriverName.Trim();
                if (safeDriver.Length > 160) safeDriver = safeDriver.Substring(0, 160);
                string pid = !string.IsNullOrEmpty(p.PrinterId) ? p.PrinterId : Win32Spooler.BuildPrinterId(safeName);

                string safeAlert = string.IsNullOrEmpty(p.HardwareAlert) ? "none" : p.HardwareAlert;
                string safeMsg = string.IsNullOrEmpty(p.DisplayMessage) ? "Ready" : p.DisplayMessage;
                if (safeMsg.Length > 200) safeMsg = safeMsg.Substring(0, 200);

                var entry = new Dictionary<string, object>
                {
                    { "printerId", pid },
                    { "name", safeName },
                    { "driverName", safeDriver },
                    { "connectionType", string.IsNullOrEmpty(p.ConnectionType) ? "unknown" : p.ConnectionType.ToLowerInvariant() },
                    { "isColorSupported", p.IsColorSupported },
                    { "supportedPaperSizes", p.SupportedPaperSizes != null && p.SupportedPaperSizes.Count > 0 ? p.SupportedPaperSizes.ToArray() : new string[] { "A4" } },
                    { "duplexSupport", p.CanDuplex ? "supported" : "unsupported" },
                    { "status", string.IsNullOrEmpty(p.Status) ? "online" : p.Status },
                    { "isDefaultOsPrinter", p.IsDefault },
                    { "lastSeenAt", now },
                    { "telemetry", new Dictionary<string, object> {
                        { "hardwareAlert", safeAlert },
                        { "displayMessage", safeMsg },
                        { "pendingQueueCount", Math.Max(0, p.PendingQueueCount) },
                        { "isUsbConnected", p.IsUsbConnected }
                    }}
                };
                if (!string.IsNullOrEmpty(p.PortName)) entry["portName"] = p.PortName.Length > 120 ? p.PortName.Substring(0, 120) : p.PortName;
                if (!string.IsNullOrEmpty(p.Manufacturer)) entry["manufacturer"] = p.Manufacturer.Length > 120 ? p.Manufacturer.Substring(0, 120) : p.Manufacturer;
                if (!string.IsNullOrEmpty(p.Model)) entry["model"] = p.Model.Length > 120 ? p.Model.Substring(0, 120) : p.Model;
                if (p.PrintableMarginsMm != null)
                {
                    entry["printableMarginsMm"] = new Dictionary<string, object>
                    {
                        { "topMm", p.PrintableMarginsMm.topMm },
                        { "rightMm", p.PrintableMarginsMm.rightMm },
                        { "bottomMm", p.PrintableMarginsMm.bottomMm },
                        { "leftMm", p.PrintableMarginsMm.leftMm }
                    };
                }
                dtoList.Add(entry);
            }
            return dtoList;
        }

        private string ExtractApiError(WebException ex)
        {
            try
            {
                if (ex.Response != null)
                {
                    using (var stream = ex.Response.GetResponseStream())
                    using (var reader = new StreamReader(stream, Encoding.UTF8))
                    {
                        string body = reader.ReadToEnd();
                        var js = new JavaScriptSerializer();
                        var dict = js.Deserialize<Dictionary<string, object>>(body);
                        if (dict != null && dict.ContainsKey("message") && dict["message"] != null)
                        {
                            return dict["message"].ToString();
                        }
                    }
                }
            }
            catch { }
            return ex.Message;
        }

        public List<RegisteredPrinterInfo> GetRegisteredPrinters(out string errorMessage)
        {
            errorMessage = string.Empty;
            var result = new List<RegisteredPrinterInfo>();
            string token = GetDeviceToken();
            if (string.IsNullOrEmpty(token))
            {
                errorMessage = "Workstation is not paired with a studio.";
                return result;
            }

            string url = config.ApiUrl.TrimEnd('/') + "/agent/printers";
            using (var wc = new WebClient())
            {
                wc.Headers["x-device-token"] = token;
                wc.Encoding = Encoding.UTF8;
                try
                {
                    var js = new JavaScriptSerializer();
                    string json = wc.DownloadString(url);
                    var dict = js.Deserialize<Dictionary<string, object>>(json);
                    if (dict != null && dict.ContainsKey("printers") && dict["printers"] is System.Collections.ArrayList)
                    {
                        foreach (var obj in (System.Collections.ArrayList)dict["printers"])
                        {
                            var row = obj as Dictionary<string, object>;
                            if (row == null) continue;
                            var info = new RegisteredPrinterInfo
                            {
                                id = GetString(row, "id"),
                                name = GetString(row, "name"),
                                driverName = GetString(row, "driverName"),
                                manufacturer = GetString(row, "manufacturer"),
                                model = GetString(row, "model"),
                                portName = GetString(row, "portName"),
                                role = GetString(row, "role"),
                                printMode = GetString(row, "printMode"),
                                isEnabled = !row.ContainsKey("isEnabled") || GetBool(row, "isEnabled"),
                                status = GetString(row, "status"),
                                isOsInstalled = !row.ContainsKey("isOsInstalled") || GetBool(row, "isOsInstalled"),
                                isColorSupported = GetBool(row, "isColorSupported"),
                                duplexSupport = GetString(row, "duplexSupport"),
                                isDefaultOsPrinter = GetBool(row, "isDefaultOsPrinter"),
                                deviceId = GetString(row, "deviceId"),
                                isOwnedByCurrentDevice = GetBool(row, "isOwnedByCurrentDevice"),
                                assignmentType = GetString(row, "assignmentType")
                            };
                            if (row.ContainsKey("configLock") && row["configLock"] is Dictionary<string, object>)
                            {
                                info.isAdminLocked = GetBool((Dictionary<string, object>)row["configLock"], "managedByAdmin");
                            }
                            if (row.ContainsKey("telemetry") && row["telemetry"] is Dictionary<string, object>)
                            {
                                var tel = (Dictionary<string, object>)row["telemetry"];
                                info.hardwareAlert = GetString(tel, "hardwareAlert");
                                info.displayMessage = GetString(tel, "displayMessage");
                                info.pendingQueueCount = GetInt(tel, "pendingQueueCount");
                            }
                            if (row.ContainsKey("supportedPaperSizes") && row["supportedPaperSizes"] is System.Collections.ArrayList)
                            {
                                var sizes = new List<string>();
                                foreach (var s in (System.Collections.ArrayList)row["supportedPaperSizes"])
                                {
                                    if (s != null) sizes.Add(s.ToString());
                                }
                                info.supportedPaperSizes = sizes.ToArray();
                            }
                            result.Add(info);
                        }
                    }
                    return result;
                }
                catch (WebException ex)
                {
                    CheckIfUnbound(ex);
                    errorMessage = ExtractApiError(ex);
                    return result;
                }
            }
        }

        public bool RegisterPrinters(List<PrinterTelemetryInfo> printers, out string errorMessage)
        {
            errorMessage = string.Empty;
            string token = GetDeviceToken();
            if (string.IsNullOrEmpty(token))
            {
                errorMessage = "Workstation is not paired with a studio.";
                return false;
            }
            if (printers == null || printers.Count == 0)
            {
                errorMessage = "Select at least one printer to connect.";
                return false;
            }

            string url = config.ApiUrl.TrimEnd('/') + "/agent/printers/register";
            string now = DateTime.UtcNow.ToString("yyyy-MM-ddTHH:mm:ss.fffZ", System.Globalization.CultureInfo.InvariantCulture);
            var dtoList = BuildPrinterDtoList(printers, now);

            using (var wc = new WebClient())
            {
                wc.Headers[HttpRequestHeader.ContentType] = "application/json";
                wc.Headers["x-device-token"] = token;
                wc.Encoding = Encoding.UTF8;
                try
                {
                    var js = new JavaScriptSerializer();
                    wc.UploadString(url, "POST", js.Serialize(new Dictionary<string, object> { { "printers", dtoList } }));
                    return true;
                }
                catch (WebException ex)
                {
                    CheckIfUnbound(ex);
                    errorMessage = ExtractApiError(ex);
                    return false;
                }
            }
        }

        public bool RemoveRegisteredPrinter(string printerId, out string errorMessage)
        {
            errorMessage = string.Empty;
            string token = GetDeviceToken();
            if (string.IsNullOrEmpty(token))
            {
                errorMessage = "Workstation is not paired with a studio.";
                return false;
            }

            string url = string.Format("{0}/agent/printers/{1}", config.ApiUrl.TrimEnd('/'), Uri.EscapeDataString(printerId));
            try
            {
                var req = (HttpWebRequest)WebRequest.Create(url);
                req.Method = "DELETE";
                req.Headers["x-device-token"] = token;
                using (var resp = (HttpWebResponse)req.GetResponse())
                {
                    return (int)resp.StatusCode >= 200 && (int)resp.StatusCode < 300;
                }
            }
            catch (WebException ex)
            {
                CheckIfUnbound(ex);
                errorMessage = ExtractApiError(ex);
                return false;
            }
        }

        public bool SyncPrinters(List<PrinterTelemetryInfo> printers, string syncMode = "status_only")
        {
            string token = GetDeviceToken();
            if (string.IsNullOrEmpty(token)) return false;

            string url = config.ApiUrl.TrimEnd('/') + "/agent/sync-printers";
            string now = DateTime.UtcNow.ToString("yyyy-MM-ddTHH:mm:ss.fffZ", System.Globalization.CultureInfo.InvariantCulture);
            var dtoList = BuildPrinterDtoList(printers, now);

            using (var wc = new WebClient())
            {
                wc.Headers[HttpRequestHeader.ContentType] = "application/json";
                wc.Headers["x-device-token"] = token;
                wc.Encoding = Encoding.UTF8;
                try
                {
                    var js = new JavaScriptSerializer();
                    wc.UploadString(url, "POST", js.Serialize(new Dictionary<string, object> { { "timestamp", now }, { "syncMode", syncMode }, { "printers", dtoList } }));
                    return true;
                }
                catch (WebException ex) { CheckIfUnbound(ex); return false; }
            }
        }

        private static string GetString(Dictionary<string, object> dict, string key)
        {
            return dict.ContainsKey(key) && dict[key] != null ? dict[key].ToString() : string.Empty;
        }

        private static bool GetBool(Dictionary<string, object> dict, string key)
        {
            object val;
            if (!dict.TryGetValue(key, out val) || val == null) return false;
            if (val is bool) return (bool)val;
            bool parsed;
            return bool.TryParse(val.ToString(), out parsed) && parsed;
        }

        private static int GetInt(Dictionary<string, object> dict, string key)
        {
            object val;
            if (!dict.TryGetValue(key, out val) || val == null) return 0;
            int parsed;
            return int.TryParse(val.ToString(), out parsed) ? Math.Max(0, parsed) : 0;
        }

        public void AbortPendingFetch()
        {
            HttpWebRequest req;
            lock (pendingReqLock)
            {
                req = activePendingRequest;
            }
            if (req != null)
            {
                try { req.Abort(); } catch { }
            }
        }

        public List<PrintJobItem> FetchPendingJobs()
        {
            bool ignored;
            return FetchPendingJobs(25000, out ignored);
        }

        public List<PrintJobItem> FetchPendingJobs(int waitMs, out bool requestSucceeded)
        {
            requestSucceeded = false;
            string token = GetDeviceToken();
            if (string.IsNullOrEmpty(token)) return new List<PrintJobItem>();

            int clampedWait = Math.Max(0, Math.Min(25000, waitMs));
            string url = string.Format("{0}/agent/jobs/pending?waitMs={1}", config.ApiUrl.TrimEnd('/'), clampedWait);
            var req = (HttpWebRequest)WebRequest.Create(url);
            req.Method = "GET";
            req.Headers["x-device-token"] = token;
            int timeoutMs = clampedWait > 0 ? clampedWait + 10000 : 15000;
            req.Timeout = timeoutMs;
            req.ReadWriteTimeout = timeoutMs;

            lock (pendingReqLock) { activePendingRequest = req; }
            try
            {
                using (var resp = (HttpWebResponse)req.GetResponse())
                using (var stream = resp.GetResponseStream())
                using (var reader = new StreamReader(stream, Encoding.UTF8))
                {
                    string json = reader.ReadToEnd();
                    requestSucceeded = true;
                    var js = new JavaScriptSerializer();
                    var dict = js.Deserialize<Dictionary<string, object>>(json);
                    var list = new List<PrintJobItem>();
                    if (dict != null && dict.ContainsKey("jobs") && dict["jobs"] is System.Collections.ArrayList)
                    {
                        var arr = (System.Collections.ArrayList)dict["jobs"];
                        foreach (var item in arr)
                        {
                            list.Add(js.Deserialize<PrintJobItem>(js.Serialize(item)));
                        }
                    }
                    return list;
                }
            }
            catch (WebException ex) { CheckIfUnbound(ex); return new List<PrintJobItem>(); }
            catch { return new List<PrintJobItem>(); }
            finally
            {
                lock (pendingReqLock)
                {
                    if (activePendingRequest == req) activePendingRequest = null;
                }
            }
        }

        public bool DownloadDocument(string jobId, string targetPath)
        {
            string ignored;
            return DownloadDocument(jobId, targetPath, out ignored);
        }

        public bool DownloadDocument(string jobId, string targetPath, out string errorMessage)
        {
            errorMessage = string.Empty;
            string token = GetDeviceToken();
            if (string.IsNullOrEmpty(token))
            {
                errorMessage = "Workstation is not paired with a studio.";
                return false;
            }

            string url = string.Format("{0}/agent/jobs/{1}/document", config.ApiUrl.TrimEnd('/'), Uri.EscapeDataString(jobId));
            using (var wc = new WebClient())
            {
                wc.Headers["x-device-token"] = token;
                try { wc.DownloadFile(url, targetPath); return true; }
                catch (WebException ex) { CheckIfUnbound(ex); errorMessage = ExtractApiError(ex); return false; }
                catch (Exception ex) { errorMessage = ex.Message ?? "Download failed."; return false; }
            }
        }

        public bool UpdateJobStatus(string jobId, string status, string error = null)
        {
            string token = GetDeviceToken();
            if (string.IsNullOrEmpty(token)) return false;

            string url = string.Format("{0}/agent/jobs/{1}/status", config.ApiUrl.TrimEnd('/'), Uri.EscapeDataString(jobId));
            var d = new Dictionary<string, object> { { "status", status } };
            if (!string.IsNullOrEmpty(error)) d["errorMessage"] = error;

            using (var wc = new WebClient())
            {
                wc.Headers[HttpRequestHeader.ContentType] = "application/json";
                wc.Headers["x-device-token"] = token;
                wc.Encoding = Encoding.UTF8;
                try
                {
                    var js = new JavaScriptSerializer();
                    string json = wc.UploadString(url, "POST", js.Serialize(d));
                    var result = js.Deserialize<Dictionary<string, object>>(json);
                    return result != null && GetBool(result, "success") &&
                        GetString(result, "jobId") == jobId && GetString(result, "status") == status;
                }
                catch (WebException ex) { CheckIfUnbound(ex); return false; }
                catch { return false; }
            }
        }

        public bool UpdateJobStatusWithRetry(string jobId, string status, string error = null, int maxAttempts = 3)
        {
            for (int attempt = 1; attempt <= Math.Max(1, maxAttempts); attempt++)
            {
                if (UpdateJobStatus(jobId, status, error)) return true;
                if (attempt < maxAttempts) System.Threading.Thread.Sleep(500 * attempt);
            }
            return false;
        }

        public bool CheckUpdate(out string latestVersion, out string downloadUrl, out string expectedSha256)
        {
            string current = SelfUpdater.GetCurrentVersion();
            latestVersion = current;
            downloadUrl = string.Empty;
            expectedSha256 = string.Empty;

            if (TryFetchServiceMetadata(config.ApiUrl.TrimEnd('/') + "/downloads/windows-service/metadata", out latestVersion, out downloadUrl, out expectedSha256))
            {
                if (SelfUpdater.IsNewerVersion(latestVersion, current)) return true;
            }

            string ghVer, ghUrl, ghSha;
            if (TryFetchGitHubLatestRelease(out ghVer, out ghUrl, out ghSha))
            {
                latestVersion = ghVer;
                downloadUrl = ghUrl;
                expectedSha256 = ghSha;
                return SelfUpdater.IsNewerVersion(ghVer, current);
            }

            latestVersion = current;
            return false;
        }

        private bool TryFetchServiceMetadata(string url, out string ver, out string dlUrl, out string sha)
        {
            ver = string.Empty;
            dlUrl = string.Empty;
            sha = string.Empty;
            try
            {
                using (var wc = new WebClient())
                {
                    wc.Encoding = Encoding.UTF8;
                    var js = new JavaScriptSerializer();
                    string json = wc.DownloadString(url);
                    var dict = js.Deserialize<Dictionary<string, object>>(json);
                    if (dict == null) return false;
                    if (dict.ContainsKey("version") && dict["version"] != null) ver = dict["version"].ToString();
                    if (dict.ContainsKey("downloadUrl") && dict["downloadUrl"] != null) dlUrl = dict["downloadUrl"].ToString();
                    if (dict.ContainsKey("sha256") && dict["sha256"] != null) sha = dict["sha256"].ToString();
                    return !string.IsNullOrEmpty(ver) && !string.IsNullOrEmpty(dlUrl);
                }
            }
            catch { return false; }
        }

        private bool TryFetchGitHubLatestRelease(out string ver, out string dlUrl, out string sha)
        {
            ver = string.Empty;
            dlUrl = string.Empty;
            sha = string.Empty;
            try
            {
                using (var wc = new WebClient())
                {
                    wc.Encoding = Encoding.UTF8;
                    wc.Headers["Accept"] = "application/vnd.github.v3+json";
                    wc.Headers["User-Agent"] = "SnapPrint-WindowsService-Updater";
                    string json = wc.DownloadString("https://api.github.com/repos/esparexin/SnapPrint/releases/latest");
                    var js = new JavaScriptSerializer();
                    var dict = js.Deserialize<Dictionary<string, object>>(json);
                    if (dict == null || !dict.ContainsKey("tag_name")) return false;
                    ver = dict["tag_name"].ToString().Trim().TrimStart('v');
                    var assets = dict.ContainsKey("assets") ? dict["assets"] as System.Collections.ArrayList : null;
                    if (assets == null) return false;
                    string versionedName = string.Format("SnapPrintService-v{0}.exe", ver);
                    Dictionary<string, object> chosen = null;
                    foreach (var obj in assets)
                    {
                        var asset = obj as Dictionary<string, object>;
                        if (asset == null || !asset.ContainsKey("name")) continue;
                        string name = asset["name"].ToString();
                        if (name.Equals(versionedName, StringComparison.OrdinalIgnoreCase))
                        {
                            chosen = asset;
                            break;
                        }
                        if (chosen == null && name.Equals("SnapPrintService.exe", StringComparison.OrdinalIgnoreCase))
                        {
                            chosen = asset;
                        }
                    }
                    if (chosen != null)
                    {
                        dlUrl = chosen.ContainsKey("browser_download_url") ? chosen["browser_download_url"].ToString() : string.Empty;
                        string digest = chosen.ContainsKey("digest") && chosen["digest"] != null ? chosen["digest"].ToString() : string.Empty;
                        if (digest.StartsWith("sha256:")) sha = digest.Substring(7);
                        return !string.IsNullOrEmpty(ver) && !string.IsNullOrEmpty(dlUrl);
                    }
                }
            }
            catch { }
            return false;
        }

        internal void CheckIfUnbound(WebException ex)
        {
            if (ex.Response is HttpWebResponse && ((HttpWebResponse)ex.Response).StatusCode == HttpStatusCode.Unauthorized)
            {
                ClearCredentials();
            }
        }
    }
}
