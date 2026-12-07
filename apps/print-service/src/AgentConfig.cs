using System;
using System.IO;
using System.Security.Cryptography;
using System.Text;
using System.Web.Script.Serialization;

namespace SnapPrint.Service
{
    public class AgentConfig
    {
        public string ApiUrl { get; set; }
        public string WebUrl { get; set; }
        public string StudioId { get; set; }
        public string StudioName { get; set; }
        public string DeviceId { get; set; }
        public string DeviceTokenEncrypted { get; set; }
        public bool MuteBeeps { get; set; }
        public string WorkstationLabel { get; set; }
    }

    public class PaperSizeMetaInfo
    {
        public string name { get; set; }
        public double widthMm { get; set; }
        public double heightMm { get; set; }
    }

    public class PrintJobItem
    {
        public string jobId { get; set; }
        public string studioId { get; set; }
        public string orderId { get; set; }
        public string targetPrinterId { get; set; }
        public string printerName { get; set; }
        public string filename { get; set; }
        public int copies { get; set; }
        public string sides { get; set; }
        public string orientation { get; set; }
        public string scaling { get; set; }
        public bool isPrecomposedOutput { get; set; }
        public string paperSize { get; set; }
        public PaperSizeMetaInfo paperSizeMeta { get; set; }
        public string colorMode { get; set; }
        public string pageRange { get; set; }
        public string status { get; set; }
    }

    public static class ConfigStore
    {
        private static readonly JavaScriptSerializer serializer = new JavaScriptSerializer();

        public static string GetConfigPath()
        {
            string appData = Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData);
            string dir = Path.Combine(appData, ".snapprint");
            if (!Directory.Exists(dir)) Directory.CreateDirectory(dir);
            return Path.Combine(dir, "agent-config.json");
        }

        public static AgentConfig Load()
        {
            AgentConfig cfg = null;
            string path = GetConfigPath();
            if (File.Exists(path))
            {
                try
                {
                    string json = File.ReadAllText(path, Encoding.UTF8);
                    cfg = serializer.Deserialize<AgentConfig>(json);
                }
                catch { }
            }
            if (cfg == null) cfg = new AgentConfig();

            if (string.IsNullOrEmpty(cfg.ApiUrl) ||
                cfg.ApiUrl.TrimEnd('/').Equals("https://snap.palnadu.dev/api", StringComparison.OrdinalIgnoreCase))
            {
                string envApi = Environment.GetEnvironmentVariable("SNAPPRINT_API_URL");
                bool wasLegacyBrokenUrl = !string.IsNullOrEmpty(cfg.ApiUrl);
                cfg.ApiUrl = !string.IsNullOrEmpty(envApi) ? envApi : "https://snapprint.onrender.com";
                if (wasLegacyBrokenUrl)
                {
                    try { Save(cfg); } catch { }
                }
            }
            return cfg;
        }

        public static void Save(AgentConfig cfg)
        {
            string path = GetConfigPath();
            string json = serializer.Serialize(cfg);
            File.WriteAllText(path, json, Encoding.UTF8);
        }

        public static string Protect(string plain)
        {
            if (string.IsNullOrEmpty(plain)) return string.Empty;
            byte[] bytes = Encoding.UTF8.GetBytes(plain);
            byte[] enc = ProtectedData.Protect(bytes, null, DataProtectionScope.CurrentUser);
            return Convert.ToBase64String(enc);
        }

        public static string Unprotect(string cipher)
        {
            if (string.IsNullOrEmpty(cipher)) return string.Empty;
            try
            {
                byte[] enc = Convert.FromBase64String(cipher);
                byte[] bytes = ProtectedData.Unprotect(enc, null, DataProtectionScope.CurrentUser);
                return Encoding.UTF8.GetString(bytes);
            }
            catch { return string.Empty; }
        }

        public static string ResolveOperatorDashboardUrl(AgentConfig cfg)
        {
            if (!string.IsNullOrEmpty(cfg.WebUrl)) return cfg.WebUrl;
            string api = cfg.ApiUrl ?? "";
            if (api.Contains("localhost") || api.Contains("127.0.0.1"))
            {
                return "http://localhost:3000/portal";
            }
            return "https://snap.palnadu.dev/portal";
        }
    }
}
