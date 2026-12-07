using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Imaging;
using System.Drawing.Printing;
using System.IO;
using System.Reflection;
using System.Threading;

namespace SnapPrint.Service
{
    internal static class WindowsPdfPrinter
    {
        public static void ApplyPrinterSettings(
            PrintDocument doc, string printerName, string displayName,
            int copies, string sides, string paperSize, string colorMode, PaperSizeMetaInfo paperSizeMeta = null)
        {
            doc.PrinterSettings.PrinterName = printerName;
            doc.DocumentName = string.IsNullOrEmpty(displayName) ? "SnapPrint Document" : displayName;
            doc.PrintController = new StandardPrintController();
            doc.DefaultPageSettings.Margins = new Margins(0, 0, 0, 0);
            doc.PrinterSettings.Copies = (short)Math.Max(1, Math.Min(copies > 0 ? copies : 1, 999));

            if (doc.PrinterSettings.CanDuplex)
            {
                bool isDouble = string.Equals(sides, "double", StringComparison.OrdinalIgnoreCase);
                doc.PrinterSettings.Duplex = isDouble ? Duplex.Vertical : Duplex.Simplex;
            }
            if (!string.IsNullOrEmpty(colorMode))
            {
                if (string.Equals(colorMode, "bw", StringComparison.OrdinalIgnoreCase))
                    doc.DefaultPageSettings.Color = false;
                else if (string.Equals(colorMode, "color", StringComparison.OrdinalIgnoreCase))
                    doc.DefaultPageSettings.Color = true;
            }
            if (paperSizeMeta != null && paperSizeMeta.widthMm > 0 && paperSizeMeta.heightMm > 0)
            {
                int wHundredths = Math.Max(100, (int)Math.Round(paperSizeMeta.widthMm / 25.4 * 100.0));
                int hHundredths = Math.Max(100, (int)Math.Round(paperSizeMeta.heightMm / 25.4 * 100.0));
                int shortH = Math.Min(wHundredths, hHundredths);
                int longH = Math.Max(wHundredths, hHundredths);
                string customName = string.IsNullOrEmpty(paperSizeMeta.name) ? (paperSize ?? "Custom") : paperSizeMeta.name;
                doc.DefaultPageSettings.PaperSize = new PaperSize(customName, shortH, longH);
            }
            else if (!string.IsNullOrEmpty(paperSize))
            {
                foreach (PaperSize ps in doc.PrinterSettings.PaperSizes)
                {
                    if (ps.PaperName.IndexOf(paperSize, StringComparison.OrdinalIgnoreCase) >= 0)
                    {
                        doc.DefaultPageSettings.PaperSize = ps;
                        break;
                    }
                }
            }
        }

        public static int[] ParsePageIndexes(string pageRange, int pageCount)
        {
            if (pageCount <= 0) return new int[0];
            if (string.IsNullOrWhiteSpace(pageRange) ||
                string.Equals(pageRange.Trim(), "all", StringComparison.OrdinalIgnoreCase))
            {
                int[] all = new int[pageCount];
                for (int i = 0; i < pageCount; i++) all[i] = i;
                return all;
            }

            var seen = new HashSet<int>();
            var list = new List<int>();
            string[] tokens = pageRange.Split(new char[] { ',' }, StringSplitOptions.RemoveEmptyEntries);
            for (int t = 0; t < tokens.Length; t++)
            {
                string part = tokens[t].Trim();
                int dash = part.IndexOf('-');
                if (dash > 0)
                {
                    int start, end;
                    if (int.TryParse(part.Substring(0, dash).Trim(), out start) &&
                        int.TryParse(part.Substring(dash + 1).Trim(), out end))
                    {
                        int lo = Math.Max(1, Math.Min(start, end));
                        int hi = Math.Min(pageCount, Math.Max(start, end));
                        for (int p = lo; p <= hi; p++)
                            if (seen.Add(p - 1)) list.Add(p - 1);
                    }
                }
                else
                {
                    int single;
                    if (int.TryParse(part, out single) && single >= 1 && single <= pageCount)
                        if (seen.Add(single - 1)) list.Add(single - 1);
                }
            }

            if (list.Count == 0)
            {
                int[] fallback = new int[pageCount];
                for (int i = 0; i < pageCount; i++) fallback[i] = i;
                return fallback;
            }
            return list.ToArray();
        }

        public static bool ResolveIsLandscape(string orientation, double contentWidth, double contentHeight)
        {
            if (string.Equals(orientation, "landscape", StringComparison.OrdinalIgnoreCase)) return true;
            if (string.Equals(orientation, "auto", StringComparison.OrdinalIgnoreCase))
                return contentWidth > contentHeight;
            return false;
        }

        internal static void DrawImageWithScaling(
            PrintPageEventArgs ev,
            Image img,
            float srcW100,
            float srcH100,
            string scaling,
            bool isPrecomposed,
            bool hasRealPhysicalSize)
        {
            float leftMargin = Math.Max(0f, ev.PageSettings.HardMarginX);
            float topMargin = Math.Max(0f, ev.PageSettings.HardMarginY);
            RectangleF clip = ev.Graphics.VisibleClipBounds;
            float availW = (clip.Width > 10f && clip.Width <= ev.PageBounds.Width)
                ? clip.Width
                : Math.Max(50f, ev.PageBounds.Width - leftMargin * 2f);
            float availH = (clip.Height > 10f && clip.Height <= ev.PageBounds.Height)
                ? clip.Height
                : Math.Max(50f, ev.PageBounds.Height - topMargin * 2f);

            if (isPrecomposed)
            {
                ev.Graphics.DrawImage(img, -leftMargin, -topMargin, srcW100, srcH100);
                return;
            }
            if (string.Equals(scaling, "actual_size", StringComparison.OrdinalIgnoreCase))
            {
                if (!hasRealPhysicalSize)
                    throw new InvalidOperationException("ACTUAL_SIZE_REQUIRES_DPI: Cannot print Actual Size without reliable physical dimensions.");
                if (srcW100 > availW + 0.5f || srcH100 > availH + 0.5f)
                    throw new InvalidOperationException("PRINTABLE_BOUNDS_EXCEEDED: Document actual size exceeds printable area.");
                float ax = (availW - srcW100) / 2f;
                float ay = (availH - srcH100) / 2f;
                ev.Graphics.DrawImage(img, ax, ay, srcW100, srcH100);
                return;
            }
            if (string.Equals(scaling, "shrink_to_fit", StringComparison.OrdinalIgnoreCase))
            {
                if (!hasRealPhysicalSize)
                    throw new InvalidOperationException("SHRINK_REQUIRES_DPI: Cannot execute Shrink to Fit without reliable physical dimensions.");
                float sRatio = Math.Min(1f, Math.Min(availW / Math.Max(1f, srcW100), availH / Math.Max(1f, srcH100)));
                float sw = srcW100 * sRatio;
                float sh = srcH100 * sRatio;
                ev.Graphics.DrawImage(img, (availW - sw) / 2f, (availH - sh) / 2f, sw, sh);
                return;
            }
            float fRatio = Math.Min(availW / Math.Max(1f, srcW100), availH / Math.Max(1f, srcH100));
            float fw = srcW100 * fRatio;
            float fh = srcH100 * fRatio;
            ev.Graphics.DrawImage(img, (availW - fw) / 2f, (availH - fh) / 2f, fw, fh);
        }

        public static int PrintPdfDocument(
            string printerName, string pdfPath, string displayName,
            int copies, string sides, string paperSize, string colorMode, string pageRange,
            Action<int, int> onProgress, PaperSizeMetaInfo paperSizeMeta = null, Action onSpoolStarting = null,
            string orientation = null, string scaling = null, bool isPrecomposedOutput = false)
        {
            Win32Spooler.EnsurePrinterAvailable(printerName);
            var rt = WinRtPdfContext.Load();
            byte[] pdfBytes = File.ReadAllBytes(pdfPath);
            object pdfDoc = rt.LoadDocument(pdfBytes);
            try
            {
                int totalPdfPages = rt.GetPageCount(pdfDoc);
                int[] pages = ParsePageIndexes(pageRange, totalPdfPages);
                if (pages.Length == 0) throw new InvalidOperationException("PDF contains zero printable pages.");

                int cursor = 0;
                double firstW, firstH;
                rt.GetPageSizePoints(pdfDoc, (uint)pages[0], out firstW, out firstH);
                using (var doc = new PrintDocument())
                {
                    ApplyPrinterSettings(doc, printerName, displayName, copies, sides, paperSize, colorMode, paperSizeMeta);
                    doc.DefaultPageSettings.Landscape = ResolveIsLandscape(
                        isPrecomposedOutput ? "auto" : orientation, firstW, firstH);
                    doc.QueryPageSettings += (s, qe) =>
                    {
                        if (cursor < pages.Length)
                        {
                            double pw, ph;
                            rt.GetPageSizePoints(pdfDoc, (uint)pages[cursor], out pw, out ph);
                            qe.PageSettings.Landscape = ResolveIsLandscape(
                                isPrecomposedOutput ? "auto" : orientation, pw, ph);
                        }
                    };
                    doc.PrintPage += (s, ev) =>
                    {
                        double wPts, hPts;
                        byte[] pngBytes = rt.RenderPagePng(pdfDoc, (uint)pages[cursor], out wPts, out hPts);
                        using (var ms = new MemoryStream(pngBytes))
                        using (Image img = Image.FromStream(ms))
                        {
                            float srcW100 = (float)(wPts / 72.0 * 100.0);
                            float srcH100 = (float)(hPts / 72.0 * 100.0);
                            DrawImageWithScaling(ev, img, srcW100, srcH100, scaling, isPrecomposedOutput, true);
                        }
                        if (onProgress != null) onProgress(cursor + 1, pages.Length);
                        cursor++;
                        ev.HasMorePages = cursor < pages.Length;
                    };
                    if (onSpoolStarting != null) onSpoolStarting();
                    doc.Print();
                }
                return pages.Length;
            }
            finally { WinRtPdfContext.TryDispose(pdfDoc); }
        }

        private sealed class WinRtPdfContext
        {
            private readonly Type tPdf, tPdfPage, tStream, tIRand, tWriter, tReader, tOpts, tInfo, tAction;

            private WinRtPdfContext()
            {
                tPdf = Type.GetType("Windows.Data.Pdf.PdfDocument, Windows.Data, ContentType=WindowsRuntime");
                tPdfPage = Type.GetType("Windows.Data.Pdf.PdfPage, Windows.Data, ContentType=WindowsRuntime");
                tOpts = Type.GetType("Windows.Data.Pdf.PdfPageRenderOptions, Windows.Data, ContentType=WindowsRuntime");
                tStream = Type.GetType("Windows.Storage.Streams.InMemoryRandomAccessStream, Windows.Storage, ContentType=WindowsRuntime");
                tIRand = Type.GetType("Windows.Storage.Streams.IRandomAccessStream, Windows.Storage, ContentType=WindowsRuntime");
                tWriter = Type.GetType("Windows.Storage.Streams.DataWriter, Windows.Storage, ContentType=WindowsRuntime");
                tReader = Type.GetType("Windows.Storage.Streams.DataReader, Windows.Storage, ContentType=WindowsRuntime");
                tInfo = Type.GetType("Windows.Foundation.IAsyncInfo, Windows.Foundation, ContentType=WindowsRuntime");
                tAction = Type.GetType("Windows.Foundation.IAsyncAction, Windows.Foundation, ContentType=WindowsRuntime");
                if (tPdf == null || tStream == null || tInfo == null)
                    throw new PlatformNotSupportedException("Windows.Data.Pdf WinRT runtime is unavailable on this OS.");
            }

            public static WinRtPdfContext Load() { return new WinRtPdfContext(); }

            public object LoadDocument(byte[] pdfBytes)
            {
                object pdfStream = Activator.CreateInstance(tStream);
                object writer = Activator.CreateInstance(tWriter, new object[] { pdfStream });
                try
                {
                    tWriter.GetMethod("WriteBytes").Invoke(writer, new object[] { pdfBytes });
                    MethodInfo mStore = tWriter.GetMethod("StoreAsync");
                    WaitAsync(mStore.Invoke(writer, null), mStore.ReturnType);
                    tIRand.GetMethod("Seek").Invoke(pdfStream, new object[] { (ulong)0 });
                    MethodInfo mLoad = tPdf.GetMethod("LoadFromStreamAsync", new Type[] { tIRand });
                    return WaitAsync(mLoad.Invoke(null, new object[] { pdfStream }), mLoad.ReturnType);
                }
                finally { TryDispose(writer); TryDispose(pdfStream); }
            }

            public int GetPageCount(object pdfDoc)
            {
                return Convert.ToInt32(tPdf.GetProperty("PageCount").GetValue(pdfDoc, null));
            }

            public void GetPageSizePoints(object pdfDoc, uint pageIndex, out double wPts, out double hPts)
            {
                object page = tPdf.GetMethod("GetPage", new Type[] { typeof(uint) }).Invoke(pdfDoc, new object[] { pageIndex });
                try
                {
                    object sz = tPdfPage.GetProperty("Size").GetValue(page, null);
                    wPts = Convert.ToDouble(sz.GetType().GetProperty("Width").GetValue(sz, null));
                    hPts = Convert.ToDouble(sz.GetType().GetProperty("Height").GetValue(sz, null));
                }
                finally { TryDispose(page); }
            }

            public byte[] RenderPagePng(object pdfDoc, uint pageIndex, out double wPts, out double hPts)
            {
                object page = tPdf.GetMethod("GetPage", new Type[] { typeof(uint) }).Invoke(pdfDoc, new object[] { pageIndex });
                object memStream = Activator.CreateInstance(tStream);
                object reader = null;
                try
                {
                    object sz = tPdfPage.GetProperty("Size").GetValue(page, null);
                    wPts = Convert.ToDouble(sz.GetType().GetProperty("Width").GetValue(sz, null));
                    hPts = Convert.ToDouble(sz.GetType().GetProperty("Height").GetValue(sz, null));
                    double scale = Math.Min(300.0 / 72.0, 3600.0 / Math.Max(1.0, Math.Max(wPts, hPts)));

                    object opts = Activator.CreateInstance(tOpts);
                    tOpts.GetProperty("DestinationWidth").SetValue(opts, (uint)Math.Max(100, Math.Round(wPts * scale)), null);
                    tOpts.GetProperty("DestinationHeight").SetValue(opts, (uint)Math.Max(100, Math.Round(hPts * scale)), null);

                    MethodInfo mRender = tPdfPage.GetMethod("RenderToStreamAsync", new Type[] { tIRand, tOpts });
                    WaitAction(mRender.Invoke(page, new object[] { memStream, opts }));

                    uint size = Convert.ToUInt32(tStream.GetProperty("Size").GetValue(memStream, null));
                    object inStream = tStream.GetMethod("GetInputStreamAt").Invoke(memStream, new object[] { (ulong)0 });
                    reader = Activator.CreateInstance(tReader, new object[] { inStream });
                    MethodInfo mRead = tReader.GetMethod("LoadAsync");
                    WaitAsync(mRead.Invoke(reader, new object[] { size }), mRead.ReturnType);
                    byte[] png = new byte[size];
                    tReader.GetMethod("ReadBytes").Invoke(reader, new object[] { png });
                    return png;
                }
                finally { TryDispose(reader); TryDispose(memStream); TryDispose(page); }
            }

            private object WaitAsync(object op, Type opType)
            {
                WaitUntilDone(op);
                return opType.GetMethod("GetResults").Invoke(op, null);
            }

            private void WaitAction(object op)
            {
                WaitUntilDone(op);
                tAction.GetMethod("GetResults").Invoke(op, null);
            }

            private void WaitUntilDone(object op)
            {
                PropertyInfo statusProp = tInfo.GetProperty("Status");
                while (true)
                {
                    int st = Convert.ToInt32(statusProp.GetValue(op, null));
                    if (st == 1) return;
                    if (st == 3)
                    {
                        Exception ex = tInfo.GetProperty("ErrorCode").GetValue(op, null) as Exception;
                        throw (ex ?? new InvalidOperationException("WinRT PDF operation failed."));
                    }
                    if (st == 2) throw new OperationCanceledException("WinRT PDF operation canceled.");
                    Thread.Sleep(5);
                }
            }

            public static void TryDispose(object obj)
            {
                var disp = obj as IDisposable;
                if (disp != null) { try { disp.Dispose(); } catch { } }
            }
        }
    }
}
