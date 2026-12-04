using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Text;
using System.IO;
using System.Reflection;
using System.Windows.Forms;

namespace SnapPrint.Service
{
    public static class BrandTheme
    {
        public static readonly Color CanvasBg = Color.FromArgb(248, 250, 252);
        public static readonly Color HeaderBg = Color.FromArgb(15, 23, 42);
        public static readonly Color HeaderBadgeBg = Color.FromArgb(30, 41, 59);
        public static readonly Color CardBg = Color.White;
        public static readonly Color CardHoverBg = Color.FromArgb(248, 250, 252);
        public static readonly Color CardBorder = Color.FromArgb(226, 232, 240);
        public static readonly Color TextPrimary = Color.FromArgb(15, 23, 42);
        public static readonly Color TextSecondary = Color.FromArgb(100, 116, 139);
        public static readonly Color AccentViolet = Color.FromArgb(109, 40, 217);
        public static readonly Color AccentVioletHover = Color.FromArgb(91, 33, 182);
        public static readonly Color AccentSky = Color.FromArgb(2, 132, 199);
        public static readonly Color BrandCyan = Color.FromArgb(56, 189, 248);
        public static readonly Color SuccessBg = Color.FromArgb(220, 252, 231);
        public static readonly Color SuccessFg = Color.FromArgb(21, 128, 61);
        public static readonly Color WarningBg = Color.FromArgb(254, 243, 199);
        public static readonly Color WarningFg = Color.FromArgb(180, 83, 9);
        public static readonly Color DangerBg = Color.FromArgb(254, 226, 226);
        public static readonly Color DangerFg = Color.FromArgb(185, 28, 28);
        public static readonly Color DangerSolid = Color.FromArgb(220, 38, 38);
        public static readonly Color NeutralBg = Color.FromArgb(241, 245, 249);
        public static readonly Color NeutralFg = Color.FromArgb(71, 85, 105);
        public static readonly Color InfoBg = Color.FromArgb(224, 242, 254);
        public static readonly Color InfoFg = Color.FromArgb(3, 105, 161);

        public static Image LoadEmbeddedLogo()
        {
            try
            {
                var asm = Assembly.GetExecutingAssembly();
                using (Stream s = asm.GetManifestResourceStream("SnapPrint.Logo.png"))
                {
                    if (s != null) return Image.FromStream(s);
                }
            }
            catch { }
            return null;
        }

        public static Icon LoadEmbeddedIcon()
        {
            try
            {
                var asm = Assembly.GetExecutingAssembly();
                using (Stream s = asm.GetManifestResourceStream("SnapPrint.AppIcon.ico"))
                {
                    if (s != null) return new Icon(s);
                }
            }
            catch { }
            return null;
        }

        public static GraphicsPath CreateRoundRect(Rectangle rect, int radius)
        {
            var path = new GraphicsPath();
            int d = Math.Max(2, Math.Min(radius * 2, Math.Min(rect.Width, rect.Height)));
            Rectangle arc = new Rectangle(rect.Location, new Size(d, d));
            path.AddArc(arc, 180, 90);
            arc.X = rect.Right - d;
            path.AddArc(arc, 270, 90);
            arc.Y = rect.Bottom - d;
            path.AddArc(arc, 0, 90);
            arc.X = rect.Left;
            path.AddArc(arc, 90, 90);
            path.CloseFigure();
            return path;
        }

        public static void DrawRoundedBox(Graphics g, Rectangle rect, int radius, Color fill, Color border)
        {
            g.SmoothingMode = SmoothingMode.AntiAlias;
            using (var path = CreateRoundRect(rect, radius))
            using (var brush = new SolidBrush(fill))
            using (var pen = new Pen(border, 1f))
            {
                g.FillPath(brush, path);
                g.DrawPath(pen, path);
            }
        }

        public static int MeasurePillWidth(Graphics g, string text, Font font, int padX)
        {
            Size sz = TextRenderer.MeasureText(g, text, font, new Size(400, 50), TextFormatFlags.NoPadding | TextFormatFlags.NoPrefix);
            return sz.Width + padX;
        }

        public static int DrawPill(Graphics g, string text, int x, int y, int height, int padX, Font font, Color bg, Color fg)
        {
            int width = MeasurePillWidth(g, text, font, padX);
            var rect = new Rectangle(x, y, width, height);
            using (var path = CreateRoundRect(rect, Math.Max(4, height / 2)))
            using (var brush = new SolidBrush(bg))
            {
                g.FillPath(brush, path);
            }
            TextRenderer.DrawText(g, text, font, rect, fg,
                TextFormatFlags.HorizontalCenter | TextFormatFlags.VerticalCenter | TextFormatFlags.NoPadding | TextFormatFlags.NoPrefix);
            return width;
        }
    }

    public class RoundedCardPanel : Panel
    {
        public Color SurfaceColor { get; set; }
        public Color BorderColor { get; set; }
        public int CornerRadius { get; set; }

        public RoundedCardPanel()
        {
            SetStyle(ControlStyles.AllPaintingInWmPaint | ControlStyles.UserPaint | ControlStyles.OptimizedDoubleBuffer | ControlStyles.ResizeRedraw, true);
            SurfaceColor = BrandTheme.CardBg;
            BorderColor = BrandTheme.CardBorder;
            CornerRadius = 8;
            DoubleBuffered = true;
            BackColor = BrandTheme.CanvasBg;
        }

        protected override void OnPaintBackground(PaintEventArgs e)
        {
            base.OnPaintBackground(e);
            Rectangle r = new Rectangle(0, 0, Math.Max(1, Width - 1), Math.Max(1, Height - 1));
            BrandTheme.DrawRoundedBox(e.Graphics, r, CornerRadius, SurfaceColor, BorderColor);
        }
    }

    public class ModernButton : Control
    {
        private bool isHovered;
        private bool isPressed;

        public Color NormalBg { get; set; }
        public Color HoverBg { get; set; }
        public Color NormalFg { get; set; }
        public Color BorderCol { get; set; }
        public int CornerRadius { get; set; }

        public ModernButton()
        {
            SetStyle(ControlStyles.AllPaintingInWmPaint | ControlStyles.UserPaint | ControlStyles.OptimizedDoubleBuffer | ControlStyles.ResizeRedraw, true);
            NormalBg = BrandTheme.AccentViolet;
            HoverBg = BrandTheme.AccentVioletHover;
            NormalFg = Color.White;
            BorderCol = Color.Transparent;
            CornerRadius = 6;
            Cursor = Cursors.Hand;
        }

        protected override void OnEnabledChanged(EventArgs e)
        {
            base.OnEnabledChanged(e);
            Cursor = Enabled ? Cursors.Hand : Cursors.Default;
            Invalidate();
        }

        protected override void OnMouseEnter(EventArgs e) { isHovered = true; Invalidate(); base.OnMouseEnter(e); }
        protected override void OnMouseLeave(EventArgs e) { isHovered = false; isPressed = false; Invalidate(); base.OnMouseLeave(e); }
        protected override void OnMouseDown(MouseEventArgs e) { if (e.Button == MouseButtons.Left) { isPressed = true; Invalidate(); } base.OnMouseDown(e); }
        protected override void OnMouseUp(MouseEventArgs e) { isPressed = false; Invalidate(); base.OnMouseUp(e); }
        protected override void OnGotFocus(EventArgs e) { base.OnGotFocus(e); Invalidate(); }
        protected override void OnLostFocus(EventArgs e) { base.OnLostFocus(e); Invalidate(); }

        protected override void OnPaint(PaintEventArgs e)
        {
            Graphics g = e.Graphics;
            g.SmoothingMode = SmoothingMode.AntiAlias;
            g.TextRenderingHint = TextRenderingHint.ClearTypeGridFit;

            Color bg = !Enabled ? BrandTheme.NeutralBg : (isPressed ? HoverBg : (isHovered ? HoverBg : NormalBg));
            Color fg = !Enabled ? Color.FromArgb(148, 163, 184) : NormalFg;
            Color border = !Enabled ? BrandTheme.CardBorder : (BorderCol == Color.Transparent ? bg : BorderCol);

            Rectangle r = new Rectangle(0, 0, Math.Max(1, Width - 1), Math.Max(1, Height - 1));
            BrandTheme.DrawRoundedBox(g, r, CornerRadius, bg, border);
            TextRenderer.DrawText(g, Text, Font, r, fg,
                TextFormatFlags.HorizontalCenter | TextFormatFlags.VerticalCenter | TextFormatFlags.EndEllipsis | TextFormatFlags.NoPrefix);
            if (Focused && ShowFocusCues)
                ControlPaint.DrawFocusRectangle(g, Rectangle.Inflate(r, -4, -4));
        }
    }

    public class StatusPillLabel : Control
    {
        public Color PillBg { get; set; }
        public Color PillFg { get; set; }

        public StatusPillLabel()
        {
            SetStyle(ControlStyles.AllPaintingInWmPaint | ControlStyles.UserPaint | ControlStyles.OptimizedDoubleBuffer | ControlStyles.ResizeRedraw, true);
            PillBg = BrandTheme.SuccessBg;
            PillFg = BrandTheme.SuccessFg;
        }

        protected override void OnTextChanged(EventArgs e)
        {
            base.OnTextChanged(e);
            Invalidate();
        }

        protected override void OnPaint(PaintEventArgs e)
        {
            Graphics g = e.Graphics;
            g.SmoothingMode = SmoothingMode.AntiAlias;
            g.TextRenderingHint = TextRenderingHint.ClearTypeGridFit;
            Rectangle r = new Rectangle(0, 0, Math.Max(1, Width - 1), Math.Max(1, Height - 1));
            BrandTheme.DrawRoundedBox(g, r, Math.Max(4, Height / 2), PillBg, PillBg);
            TextRenderer.DrawText(g, Text, Font, r, PillFg,
                TextFormatFlags.HorizontalCenter | TextFormatFlags.VerticalCenter | TextFormatFlags.NoPadding | TextFormatFlags.NoPrefix);
        }
    }

    public class FlatDivider : Control
    {
        public FlatDivider()
        {
            SetStyle(ControlStyles.AllPaintingInWmPaint | ControlStyles.UserPaint | ControlStyles.ResizeRedraw, true);
            BackColor = BrandTheme.CardBorder;
            TabStop = false;
        }

        protected override void OnPaint(PaintEventArgs e)
        {
            using (var b = new SolidBrush(BrandTheme.CardBorder))
            {
                e.Graphics.FillRectangle(b, ClientRectangle);
            }
        }
    }

    public class SoundTogglePill : Control
    {
        private bool isMuted;
        private bool isHovered;

        public bool IsMuted
        {
            get { return isMuted; }
            set { isMuted = value; Invalidate(); }
        }

        public SoundTogglePill()
        {
            SetStyle(ControlStyles.AllPaintingInWmPaint | ControlStyles.UserPaint | ControlStyles.OptimizedDoubleBuffer | ControlStyles.ResizeRedraw, true);
            Cursor = Cursors.Hand;
        }

        protected override void OnMouseEnter(EventArgs e) { isHovered = true; Invalidate(); base.OnMouseEnter(e); }
        protected override void OnMouseLeave(EventArgs e) { isHovered = false; Invalidate(); base.OnMouseLeave(e); }

        protected override void OnPaint(PaintEventArgs e)
        {
            Graphics g = e.Graphics;
            g.SmoothingMode = SmoothingMode.AntiAlias;
            g.TextRenderingHint = TextRenderingHint.ClearTypeGridFit;

            Color bg = isHovered ? Color.FromArgb(51, 65, 85) : BrandTheme.HeaderBadgeBg;
            Color border = isMuted ? Color.FromArgb(71, 85, 105) : BrandTheme.BrandCyan;
            Color fg = isMuted ? Color.FromArgb(148, 163, 184) : Color.White;
            Rectangle r = new Rectangle(0, 0, Math.Max(1, Width - 1), Math.Max(1, Height - 1));
            BrandTheme.DrawRoundedBox(g, r, Math.Max(4, Height / 2), bg, border);

            string label = isMuted ? "Sound: OFF" : "Sound: ON";
            Size textSz = TextRenderer.MeasureText(g, label, Font, new Size(200, 50), TextFormatFlags.NoPadding | TextFormatFlags.NoPrefix);
            int iconW = Math.Max(12, (int)Math.Round(Height * 0.56f));
            int gap = Math.Max(5, (int)Math.Round(Height * 0.2f));
            int totalW = iconW + gap + textSz.Width;
            int sx = Math.Max(8, (Width - totalW) / 2);
            int cy = Height / 2;
            int bodyH = Math.Max(2, iconW / 5);
            int coneH = Math.Max(4, (int)Math.Round(iconW * 0.36f));

            using (var b = new SolidBrush(fg))
            {
                Point[] horn = new Point[] {
                    new Point(sx, cy - bodyH), new Point(sx + iconW / 4, cy - bodyH), new Point(sx + (iconW * 7) / 12, cy - coneH),
                    new Point(sx + (iconW * 7) / 12, cy + coneH), new Point(sx + iconW / 4, cy + bodyH), new Point(sx, cy + bodyH)
                };
                g.FillPolygon(b, horn);
            }
            using (var pen = new Pen(isMuted ? BrandTheme.DangerSolid : BrandTheme.BrandCyan, Math.Max(1.5f, Height / 16f)))
            {
                int wx = sx + (iconW * 2) / 3;
                if (isMuted)
                {
                    int xs = Math.Max(3, coneH - 1);
                    g.DrawLine(pen, wx, cy - xs, wx + xs * 2, cy + xs);
                    g.DrawLine(pen, wx + xs * 2, cy - xs, wx, cy + xs);
                }
                else
                {
                    int arcH = Math.Max(6, coneH * 2);
                    g.DrawArc(pen, wx - 2, cy - (arcH / 2), Math.Max(5, arcH / 2), arcH, -55, 110);
                }
            }
            Rectangle textRect = new Rectangle(sx + iconW + gap, 0, textSz.Width + 4, Height);
            TextRenderer.DrawText(g, label, Font, textRect, fg,
                TextFormatFlags.Left | TextFormatFlags.VerticalCenter | TextFormatFlags.NoPadding | TextFormatFlags.NoPrefix);
        }
    }
}
