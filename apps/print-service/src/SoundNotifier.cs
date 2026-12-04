using System;
using System.Media;
using System.Threading;

namespace SnapPrint.Service
{
    public static class SoundNotifier
    {
        private static readonly object soundLock = new object();

        public static void PlayNewOrderBeep(bool muted)
        {
            if (muted || !Environment.UserInteractive) return;
            ThreadPool.QueueUserWorkItem(_ =>
            {
                lock (soundLock)
                {
                    try
                    {
                        Console.Beep(880, 110);
                        Thread.Sleep(55);
                        Console.Beep(1175, 150);
                    }
                    catch
                    {
                        try { SystemSounds.Asterisk.Play(); } catch { }
                    }
                }
            });
        }

        public static void PlayPrintExecutedBeep(bool muted)
        {
            if (muted || !Environment.UserInteractive) return;
            ThreadPool.QueueUserWorkItem(_ =>
            {
                lock (soundLock)
                {
                    try
                    {
                        Console.Beep(1046, 100);
                        Thread.Sleep(45);
                        Console.Beep(1319, 130);
                    }
                    catch
                    {
                        try { SystemSounds.Exclamation.Play(); } catch { }
                    }
                }
            });
        }
    }
}
