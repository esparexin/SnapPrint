using System;
using System.Diagnostics;
using System.IO;
using System.Net;
using System.Reflection;
using System.Security.Cryptography;
using System.Text;
using System.Windows.Forms;

namespace SnapPrint.Service
{
    public static class SelfUpdater
    {
        public static string GetCurrentVersion()
        {
            try
            {
                var asm = Assembly.GetExecutingAssembly();
                var attrs = asm.GetCustomAttributes(typeof(AssemblyInformationalVersionAttribute), false);
                if (attrs != null && attrs.Length > 0)
                {
                    var info = ((AssemblyInformationalVersionAttribute)attrs[0]).InformationalVersion;
                    if (!string.IsNullOrEmpty(info)) return info.Trim().TrimStart('v');
                }
                var v = asm.GetName().Version;
                if (v != null) return string.Format("{0}.{1}.{2}", v.Major, v.Minor, Math.Max(0, v.Build));
            }
            catch { }
            return "0.2.4";
        }

        public static bool IsNewerVersion(string latest, string current)
        {
            Version vLatest, vCurrent;
            string cleanLatest = (latest ?? string.Empty).Trim().TrimStart('v').Split('-')[0];
            string cleanCurrent = (current ?? string.Empty).Trim().TrimStart('v').Split('-')[0];
            if (Version.TryParse(cleanLatest, out vLatest) && Version.TryParse(cleanCurrent, out vCurrent))
            {
                return vLatest > vCurrent;
            }
            return !string.IsNullOrEmpty(cleanLatest) &&
                   !string.Equals(cleanLatest, cleanCurrent, StringComparison.OrdinalIgnoreCase);
        }

        public static void ConfigureTls()
        {
            try
            {
                ServicePointManager.SecurityProtocol = (SecurityProtocolType)3072 | (SecurityProtocolType)12288;
            }
            catch
            {
                try { ServicePointManager.SecurityProtocol = (SecurityProtocolType)3072; } catch { }
            }
        }

        public static bool ApplyUpdate(string downloadUrl, string expectedSha256, out string errorMessage)
        {
            errorMessage = string.Empty;
            string stagedPath = Path.Combine(Path.GetTempPath(), "SnapPrintService-update.exe");
            string scriptPath = Path.Combine(Path.GetTempPath(), "snapprint-service-update.ps1");
            string logPath = Path.Combine(Path.GetTempPath(), "snapprint-service-update.log");
            string targetExe = Application.ExecutablePath;

            try
            {
                ConfigureTls();
                if (File.Exists(stagedPath)) File.Delete(stagedPath);

                using (var wc = new WebClient())
                {
                    wc.Headers["User-Agent"] = "SnapPrint-WindowsService-Updater";
                    wc.DownloadFile(downloadUrl, stagedPath);
                }

                var info = new FileInfo(stagedPath);
                if (!info.Exists || info.Length < 10240)
                {
                    errorMessage = "Downloaded update file is incomplete or too small.";
                    return false;
                }

                byte[] bytes = File.ReadAllBytes(stagedPath);
                if (bytes.Length < 2 || bytes[0] != 0x4D || bytes[1] != 0x5A)
                {
                    errorMessage = "Downloaded file is not a valid Windows executable.";
                    return false;
                }

                if (!string.IsNullOrEmpty(expectedSha256))
                {
                    using (var sha = SHA256.Create())
                    {
                        byte[] hash = sha.ComputeHash(bytes);
                        string actual = BitConverter.ToString(hash).Replace("-", "").ToLowerInvariant();
                        if (!string.Equals(actual, expectedSha256.Trim().ToLowerInvariant(), StringComparison.OrdinalIgnoreCase))
                        {
                            errorMessage = "Update checksum verification failed.";
                            return false;
                        }
                    }
                }

                string psScript = BuildTrampolineScript(
                    Process.GetCurrentProcess().Id,
                    stagedPath,
                    targetExe,
                    logPath
                );
                File.WriteAllText(scriptPath, psScript, Encoding.UTF8);

                var psi = new ProcessStartInfo
                {
                    FileName = "powershell.exe",
                    Arguments = string.Format("-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File \"{0}\"", scriptPath),
                    UseShellExecute = false,
                    CreateNoWindow = true,
                    WindowStyle = ProcessWindowStyle.Hidden
                };
                Process.Start(psi);
                return true;
            }
            catch (Exception ex)
            {
                errorMessage = ex.Message;
                return false;
            }
        }

        private static string BuildTrampolineScript(int pid, string stagedPath, string targetExe, string logPath)
        {
            Func<string, string> esc = s => (s ?? string.Empty).Replace("'", "''");
            return string.Join("\r\n", new[]
            {
                string.Format("$ParentPid = {0}", pid),
                string.Format("$StagedExe = '{0}'", esc(stagedPath)),
                string.Format("$TargetExe = '{0}'", esc(targetExe)),
                string.Format("$LogFile = '{0}'", esc(logPath)),
                "function WriteLog($m) { Add-Content -Path $LogFile -Value \"[$(Get-Date -Format 's')] $m\" -ErrorAction SilentlyContinue }",
                "WriteLog 'Starting silent SnapPrintService in-place replacement'",
                "$p = Get-Process -Id $ParentPid -ErrorAction SilentlyContinue",
                "if ($p) { $p | Wait-Process -Timeout 15 -ErrorAction SilentlyContinue }",
                "$p = Get-Process -Id $ParentPid -ErrorAction SilentlyContinue",
                "if ($p) { Stop-Process -Id $ParentPid -Force -ErrorAction SilentlyContinue; Start-Sleep -Milliseconds 500 }",
                "$bak = \"$TargetExe.bak\"",
                "if (Test-Path $TargetExe) { Copy-Item -Path $TargetExe -Destination $bak -Force -ErrorAction SilentlyContinue }",
                "$replaced = $false",
                "for ($i = 0; $i -lt 12; $i++) {",
                "  try {",
                "    Copy-Item -Path $StagedExe -Destination $TargetExe -Force -ErrorAction Stop",
                "    $replaced = $true",
                "    break",
                "  } catch {",
                "    Start-Sleep -Milliseconds 500",
                "  }",
                "}",
                "if ($replaced) {",
                "  WriteLog 'Binary replaced silently in place'",
                "  Remove-Item -Path $StagedExe -Force -ErrorAction SilentlyContinue",
                "} else {",
                "  WriteLog 'Replacement failed after retries; restoring backup'",
                "  if (Test-Path $bak) { Copy-Item -Path $bak -Destination $TargetExe -Force -ErrorAction SilentlyContinue }",
                "}",
                "Start-Process -FilePath $TargetExe",
                "Remove-Item -Path $bak -Force -ErrorAction SilentlyContinue"
            });
        }
    }
}
