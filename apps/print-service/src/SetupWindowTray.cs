using System;
using System.Threading;
using System.Windows.Forms;

namespace SnapPrint.Service
{
    public partial class SetupWindow
    {
        private static readonly int TaskbarCreatedMsg = Win32Native.RegisterWindowMessage("TaskbarCreated");
        private ManualResetEvent trayStopEvent;
        private Thread showSignalThread;

        private void StartTrayLifecycleListeners()
        {
            if (Program.ShowWindowEvent == null || showSignalThread != null) return;
            trayStopEvent = new ManualResetEvent(false);
            showSignalThread = new Thread(ListenForRestoreSignals)
            {
                IsBackground = true,
                Name = "SnapPrintShowWindowListener"
            };
            showSignalThread.Start();
        }

        private void ListenForRestoreSignals()
        {
            var showEv = Program.ShowWindowEvent;
            var stopEv = trayStopEvent;
            if (showEv == null || stopEv == null) return;
            var handles = new WaitHandle[] { showEv, stopEv };
            while (true)
            {
                int idx;
                try { idx = WaitHandle.WaitAny(handles); }
                catch { break; }
                if (idx != 0) break;
                if (IsDisposed || !IsHandleCreated) continue;
                try { BeginInvoke(new Action(RestoreWindow)); }
                catch { }
            }
        }

        private void StopTrayLifecycleListeners()
        {
            var thread = showSignalThread;
            showSignalThread = null;
            if (trayStopEvent != null)
            {
                try { trayStopEvent.Set(); } catch { }
                if (thread != null && thread.IsAlive)
                {
                    try { thread.Join(200); } catch { }
                }
                try { trayStopEvent.Dispose(); } catch { }
                trayStopEvent = null;
            }
        }

        private void EnsureTrayIconVisible()
        {
            if (notifyIcon == null || IsDisposed) return;
            try
            {
                notifyIcon.Visible = false;
                notifyIcon.Visible = true;
            }
            catch { }
        }

        public void RestoreWindow()
        {
            if (IsDisposed) return;
            ShowInTaskbar = true;
            Show();
            if (WindowState == FormWindowState.Minimized) WindowState = FormWindowState.Normal;
            EnsureTrayIconVisible();
            BringToFront();
            TopMost = true;
            TopMost = false;
            Activate();
            if (IsHandleCreated)
            {
                Win32Native.ShowWindow(Handle, Win32Native.SW_RESTORE);
                Win32Native.SetForegroundWindow(Handle);
            }
        }

        protected override void WndProc(ref Message m)
        {
            if (TaskbarCreatedMsg != 0 && m.Msg == TaskbarCreatedMsg)
            {
                EnsureTrayIconVisible();
            }
            base.WndProc(ref m);
        }
    }
}
