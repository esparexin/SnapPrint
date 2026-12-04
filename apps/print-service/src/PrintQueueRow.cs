using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Text;
using System.Windows.Forms;

namespace SnapPrint.Service
{
    public class PrintQueueRow : Control
    {
        private readonly UiLayoutMetrics metrics;
        private DesktopQueueDisplayItem item;
        private bool isHovered;

        public DesktopQueueDisplayItem Item
        {
            get { return item; }
            set { item = value; Invalidate(); }
        }

        public PrintQueueRow(UiLayoutMetrics metrics)
        {
            this.metrics = metrics;
            SetStyle(
                ControlStyles.AllPaintingInWmPaint |
                ControlStyles.UserPaint |
                ControlStyles.OptimizedDoubleBuffer |
                ControlStyles.ResizeRedraw,
                true
            );
            Height = metrics.QueueRowHeight;
            BackColor = BrandTheme.CardBg;
        }

        protected override void OnMouseEnter(EventArgs e) { isHovered = true; Invalidate(); base.OnMouseEnter(e); }
        protected override void OnMouseLeave(EventArgs e) { isHovered = false; Invalidate(); base.OnMouseLeave(e); }

        protected override void OnPaint(PaintEventArgs e)
        {
            if (item == null) return;
            Graphics g = e.Graphics;
            g.SmoothingMode = SmoothingMode.AntiAlias;
            g.TextRenderingHint = TextRenderingHint.ClearTypeGridFit;

            using (var bgBrush = new SolidBrush(isHovered ? BrandTheme.CardHoverBg : BrandTheme.CardBg))
            {
                g.FillRectangle(bgBrush, ClientRectangle);
            }
            using (var linePen = new Pen(BrandTheme.NeutralBg, 1f))
            {
                g.DrawLine(linePen, 0, Height - 1, Width, Height - 1);
            }

            int padX = metrics.Px(4);
            int padTop = metrics.Px(6);
            int pillPad = metrics.Px(12);
            int pillGap = metrics.Px(6);

            string payText = item.PaymentLabel ?? "Unpaid";
            string stText = item.StatusLabel ?? "Waiting";
            int payW = BrandTheme.MeasurePillWidth(g, payText, metrics.PillFont, pillPad);
            int stW = BrandTheme.MeasurePillWidth(g, stText, metrics.PillFont, pillPad);
            int rightReserve = payW + stW + pillGap + metrics.Px(10);
            int textW = Math.Max(metrics.Px(90), Width - (padX * 2) - rightReserve);

            const TextFormatFlags flags =
                TextFormatFlags.EndEllipsis | TextFormatFlags.VerticalCenter | TextFormatFlags.NoPadding | TextFormatFlags.NoPrefix;

            int line1H = Math.Max(metrics.PillHeight, TextRenderer.MeasureText(g, "Ag", metrics.CardTitleFont, new Size(200, 50), TextFormatFlags.NoPadding).Height);
            TextRenderer.DrawText(g, item.TopLine ?? string.Empty, metrics.CardTitleFont, new Rectangle(padX, padTop, textW, line1H), BrandTheme.TextPrimary, flags);

            int line2Y = padTop + line1H + metrics.Px(2);
            int line2H = Math.Max(metrics.Px(14), Height - line2Y - metrics.Px(6));
            TextRenderer.DrawText(g, item.BottomLine ?? string.Empty, metrics.CardSubFont, new Rectangle(padX, line2Y, textW, line2H), BrandTheme.TextSecondary, flags);

            int pillY = (Height - metrics.PillHeight) / 2;
            int stLeft = Math.Max(padX + textW + pillGap, Width - padX - stW);
            int payLeft = Math.Max(padX + textW, stLeft - pillGap - payW);

            Color payBg = item.IsPaid ? BrandTheme.SuccessBg : BrandTheme.WarningBg;
            Color payFg = item.IsPaid ? BrandTheme.SuccessFg : BrandTheme.WarningFg;
            BrandTheme.DrawPill(g, payText, payLeft, pillY, metrics.PillHeight, pillPad, metrics.PillFont, payBg, payFg);

            Color stBg, stFg;
            ResolveStatusColors(item.StatusKind, out stBg, out stFg);
            BrandTheme.DrawPill(g, stText, stLeft, pillY, metrics.PillHeight, pillPad, metrics.PillFont, stBg, stFg);
        }

        private static void ResolveStatusColors(string kind, out Color bg, out Color fg)
        {
            if (string.Equals(kind, "printing", StringComparison.OrdinalIgnoreCase))
            {
                bg = BrandTheme.InfoBg; fg = BrandTheme.InfoFg; return;
            }
            if (string.Equals(kind, "failed", StringComparison.OrdinalIgnoreCase))
            {
                bg = BrandTheme.DangerBg; fg = BrandTheme.DangerFg; return;
            }
            bg = BrandTheme.NeutralBg;
            fg = BrandTheme.NeutralFg;
        }
    }
}
