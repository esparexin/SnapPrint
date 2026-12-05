using System;
using System.Reflection;
using System.Threading;

namespace SnapPrint.Service
{
    internal static class WinRtWebpDecoder
    {
        public static byte[] DecodeWebpToPngBytes(byte[] webpBytes)
        {
            if (webpBytes == null || webpBytes.Length == 0)
            {
                throw new InvalidOperationException("WebP document payload is empty.");
            }
            if (Thread.CurrentThread.GetApartmentState() == ApartmentState.MTA)
            {
                return DecodeOnMtaThread(webpBytes);
            }

            byte[] result = null;
            Exception failure = null;
            var worker = new Thread(() =>
            {
                try { result = DecodeOnMtaThread(webpBytes); }
                catch (Exception ex) { failure = ex; }
            });
            worker.IsBackground = true;
            worker.SetApartmentState(ApartmentState.MTA);
            worker.Start();
            worker.Join();
            if (failure != null) throw failure;
            return result;
        }

        private static byte[] DecodeOnMtaThread(byte[] webpBytes)
        {
            Type tDec = Type.GetType("Windows.Graphics.Imaging.BitmapDecoder, Windows.Graphics, ContentType=WindowsRuntime");
            Type tEnc = Type.GetType("Windows.Graphics.Imaging.BitmapEncoder, Windows.Graphics, ContentType=WindowsRuntime");
            Type tProv = Type.GetType("Windows.Graphics.Imaging.PixelDataProvider, Windows.Graphics, ContentType=WindowsRuntime");
            Type tStream = Type.GetType("Windows.Storage.Streams.InMemoryRandomAccessStream, Windows.Storage, ContentType=WindowsRuntime");
            Type tIRand = Type.GetType("Windows.Storage.Streams.IRandomAccessStream, Windows.Storage, ContentType=WindowsRuntime");
            Type tWriter = Type.GetType("Windows.Storage.Streams.DataWriter, Windows.Storage, ContentType=WindowsRuntime");
            Type tReader = Type.GetType("Windows.Storage.Streams.DataReader, Windows.Storage, ContentType=WindowsRuntime");
            Type tInfo = Type.GetType("Windows.Foundation.IAsyncInfo, Windows.Foundation, ContentType=WindowsRuntime");
            Type tAction = Type.GetType("Windows.Foundation.IAsyncAction, Windows.Foundation, ContentType=WindowsRuntime");

            if (tDec == null || tEnc == null || tProv == null || tStream == null || tInfo == null)
            {
                throw new PlatformNotSupportedException("Windows WebP WinRT imaging codec is unavailable on this OS.");
            }

            object inStream = Activator.CreateInstance(tStream);
            object writer = Activator.CreateInstance(tWriter, new object[] { inStream });
            object outStream = null;
            object reader = null;
            try
            {
                tWriter.GetMethod("WriteBytes").Invoke(writer, new object[] { webpBytes });
                WaitAsync(tWriter.GetMethod("StoreAsync").Invoke(writer, null), tWriter.GetMethod("StoreAsync").ReturnType, tInfo);
                tIRand.GetMethod("Seek").Invoke(inStream, new object[] { (ulong)0 });

                Guid webpId = (Guid)tDec.GetProperty("WebpDecoderId").GetValue(null, null);
                MethodInfo mCreateDec = tDec.GetMethod("CreateAsync", new Type[] { typeof(Guid), tIRand });
                object decoder = WaitAsync(mCreateDec.Invoke(null, new object[] { webpId, inStream }), mCreateDec.ReturnType, tInfo);

                MethodInfo mGetPixels = tDec.GetMethod("GetPixelDataAsync", Type.EmptyTypes);
                object prov = WaitAsync(mGetPixels.Invoke(decoder, null), mGetPixels.ReturnType, tInfo);
                byte[] pixels = (byte[])tProv.GetMethod("DetachPixelData").Invoke(prov, null);

                object fmt = tDec.GetProperty("BitmapPixelFormat").GetValue(decoder, null);
                object alpha = tDec.GetProperty("BitmapAlphaMode").GetValue(decoder, null);
                uint w = Convert.ToUInt32(tDec.GetProperty("PixelWidth").GetValue(decoder, null));
                uint h = Convert.ToUInt32(tDec.GetProperty("PixelHeight").GetValue(decoder, null));
                double dpiX = Convert.ToDouble(tDec.GetProperty("DpiX").GetValue(decoder, null));
                double dpiY = Convert.ToDouble(tDec.GetProperty("DpiY").GetValue(decoder, null));

                outStream = Activator.CreateInstance(tStream);
                Guid pngId = (Guid)tEnc.GetProperty("PngEncoderId").GetValue(null, null);
                MethodInfo mCreateEnc = tEnc.GetMethod("CreateAsync", new Type[] { typeof(Guid), tIRand });
                object encoder = WaitAsync(mCreateEnc.Invoke(null, new object[] { pngId, outStream }), mCreateEnc.ReturnType, tInfo);

                tEnc.GetMethod("SetPixelData").Invoke(encoder, new object[] { fmt, alpha, w, h, dpiX, dpiY, pixels });
                WaitAction(tEnc.GetMethod("FlushAsync").Invoke(encoder, null), tInfo, tAction);

                uint size = Convert.ToUInt32(tStream.GetProperty("Size").GetValue(outStream, null));
                object readStream = tStream.GetMethod("GetInputStreamAt").Invoke(outStream, new object[] { (ulong)0 });
                reader = Activator.CreateInstance(tReader, new object[] { readStream });
                MethodInfo mRead = tReader.GetMethod("LoadAsync");
                WaitAsync(mRead.Invoke(reader, new object[] { size }), mRead.ReturnType, tInfo);
                byte[] png = new byte[size];
                tReader.GetMethod("ReadBytes").Invoke(reader, new object[] { png });
                return png;
            }
            catch (TargetInvocationException tie)
            {
                throw (tie.InnerException ?? tie);
            }
            finally
            {
                TryDispose(reader);
                TryDispose(outStream);
                TryDispose(writer);
                TryDispose(inStream);
            }
        }

        private static object WaitAsync(object op, Type opType, Type tInfo)
        {
            WaitUntilDone(op, tInfo);
            return opType.GetMethod("GetResults").Invoke(op, null);
        }

        private static void WaitAction(object op, Type tInfo, Type tAction)
        {
            WaitUntilDone(op, tInfo);
            tAction.GetMethod("GetResults").Invoke(op, null);
        }

        private static void WaitUntilDone(object op, Type tInfo)
        {
            PropertyInfo statusProp = tInfo.GetProperty("Status");
            while (true)
            {
                int st = Convert.ToInt32(statusProp.GetValue(op, null));
                if (st == 1) return;
                if (st == 3)
                {
                    Exception ex = tInfo.GetProperty("ErrorCode").GetValue(op, null) as Exception;
                    throw (ex ?? new InvalidOperationException("WinRT WebP imaging operation failed."));
                }
                if (st == 2) throw new OperationCanceledException("WinRT WebP imaging operation canceled.");
                Thread.Sleep(5);
            }
        }

        private static void TryDispose(object obj)
        {
            var disp = obj as IDisposable;
            if (disp != null) { try { disp.Dispose(); } catch { } }
        }
    }
}
