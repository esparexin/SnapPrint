using System;
using System.Drawing;
using System.Windows.Forms;

namespace SnapPrint.Service
{
    public sealed class UiLayoutMetrics
    {
        public float DpiScale { get; private set; }
        public Font BaseFont { get; private set; }
        public Font HeaderTitleFont { get; private set; }
        public Font HeaderSubFont { get; private set; }
        public Font SectionFont { get; private set; }
        public Font SmallBoldFont { get; private set; }
        public Font CardTitleFont { get; private set; }
        public Font CardSubFont { get; private set; }
        public Font PillFont { get; private set; }
        public Font ButtonFont { get; private set; }
        public Font ActionButtonFont { get; private set; }
        public Font InputFont { get; private set; }

        public int MarginX { get; private set; }
        public int HeaderHeight { get; private set; }
        public int StudioHeight { get; private set; }
        public int SectionHeaderHeight { get; private set; }
        public int SectionGap { get; private set; }
        public int CardPad { get; private set; }
        public int CardGap { get; private set; }
        public int CardHeight { get; private set; }
        public int QueueRowHeight { get; private set; }
        public int EmptySectionHeight { get; private set; }
        public int FeedbackHeight { get; private set; }
        public int FooterHeight { get; private set; }
        public int PillHeight { get; private set; }
        public int ActionButtonWidth { get; private set; }
        public int ActionButtonHeight { get; private set; }
        public int ScrollbarReserve { get; private set; }
        public int TwoColumnThreshold { get; private set; }
        public int DefaultWindowWidth { get; private set; }
        public int MinWindowWidth { get; private set; }
        public int MinWindowHeight { get; private set; }

        private UiLayoutMetrics(float dpiScale)
        {
            DpiScale = dpiScale < 1.0f ? 1.0f : dpiScale;
            BaseFont = new Font("Segoe UI", 9F);
            HeaderTitleFont = new Font("Segoe UI", 13.5F, FontStyle.Bold);
            HeaderSubFont = new Font("Segoe UI", 8.5F, FontStyle.Bold);
            SectionFont = new Font("Segoe UI", 9F, FontStyle.Bold);
            SmallBoldFont = new Font("Segoe UI", 7.75F, FontStyle.Bold);
            CardTitleFont = new Font("Segoe UI", 9F, FontStyle.Bold);
            CardSubFont = new Font("Segoe UI", 8F, FontStyle.Regular);
            PillFont = new Font("Segoe UI", 7.25F, FontStyle.Bold);
            ButtonFont = new Font("Segoe UI", 8.5F, FontStyle.Bold);
            ActionButtonFont = new Font("Segoe UI", 8F, FontStyle.Bold);
            InputFont = new Font("Consolas", 10.5F, FontStyle.Bold);

            int titleH = MeasureLineHeight(CardTitleFont);
            int subH = MeasureLineHeight(CardSubFont);
            int pillTextH = MeasureLineHeight(PillFont);

            MarginX = Px(14);
            HeaderHeight = Math.Max(Px(56), MeasureLineHeight(HeaderTitleFont) + MeasureLineHeight(HeaderSubFont) + Px(16));
            StudioHeight = Math.Max(Px(54), MeasureLineHeight(CardTitleFont) + MeasureLineHeight(CardSubFont) + Px(18));
            SectionHeaderHeight = Math.Max(Px(26), MeasureLineHeight(SectionFont) + Px(10));
            SectionGap = Px(8);
            CardPad = Px(6);
            CardGap = Px(4);
            PillHeight = Math.Max(Px(17), pillTextH + Px(4));
            CardHeight = Math.Max(Px(50), titleH + subH + Px(18));
            QueueRowHeight = Math.Max(Px(48), titleH + subH + Px(16));
            EmptySectionHeight = Math.Max(Px(36), subH + Px(20));
            FeedbackHeight = Math.Max(Px(30), subH + Px(14));
            FooterHeight = Math.Max(Px(32), MeasureLineHeight(ButtonFont) + Px(14));
            ActionButtonWidth = Math.Max(Px(86), TextRenderer.MeasureText("Disconnect", ActionButtonFont).Width + Px(18));
            ActionButtonHeight = Math.Max(Px(26), MeasureLineHeight(ActionButtonFont) + Px(10));
            ScrollbarReserve = SystemInformation.VerticalScrollBarWidth + Px(2);
            TwoColumnThreshold = Px(740);
            DefaultWindowWidth = Px(860);
            MinWindowWidth = Px(520);
            MinWindowHeight = Px(440);
        }

        public static UiLayoutMetrics FromControl(Control control)
        {
            float dpiY = 96f;
            try
            {
                using (Graphics g = control.CreateGraphics())
                {
                    dpiY = g.DpiY > 0 ? g.DpiY : 96f;
                }
            }
            catch { }
            return new UiLayoutMetrics(dpiY / 96f);
        }

        public static UiLayoutMetrics FromScale(float dpiScale)
        {
            return new UiLayoutMetrics(dpiScale);
        }

        public int Px(int value96Dpi)
        {
            return (int)Math.Round(value96Dpi * DpiScale);
        }

        private int MeasureLineHeight(Font font)
        {
            Size sz = TextRenderer.MeasureText("Ag", font, new Size(200, 100), TextFormatFlags.NoPadding);
            return Math.Max(10, sz.Height);
        }

        public void DisposeFonts()
        {
            Font[] all = new Font[]
            {
                BaseFont, HeaderTitleFont, HeaderSubFont, SectionFont, SmallBoldFont,
                CardTitleFont, CardSubFont, PillFont, ButtonFont, ActionButtonFont, InputFont
            };
            foreach (Font f in all)
            {
                if (f != null) { try { f.Dispose(); } catch { } }
            }
        }
    }
}
