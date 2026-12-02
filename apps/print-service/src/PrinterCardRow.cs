using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Text;
using System.Windows.Forms;

namespace SnapPrint.Service
{
    public class PrinterCardItemModel
    {
        public string Id { get; set; }
        public string Title { get; set; }
        public string Subtitle { get; set; }
        public string StatusText { get; set; }
        public Color StatusBg { get; set; }
        public Color StatusFg { get; set; }
        public string QueueText { get; set; }
        public string ActionText { get; set; }
        public bool ActionEnabled { get; set; }
        public bool IsPrimaryAction { get; set; }
        public string DetailsText { get; set; }
        public object TagData { get; set; }
    }

    public class PrinterCardRow : Control
    {
        private readonly UiLayoutMetrics metrics;
        private readonly ModernButton btnAction;
        private PrinterCardItemModel model;
        private bool isHovered;
        private bool isSelected;

        public event Action<PrinterCardItemModel> CardClicked;
        public event Action<PrinterCardItemModel> ActionClicked;

        public PrinterCardItemModel Model
        {
            get { return model; }
            set { model = value; SyncButton(); Invalidate(); }
        }

        public bool IsSelected
        {
            get { return isSelected; }
            set { isSelected = value; Invalidate(); }
        }

        public PrinterCardRow(UiLayoutMetrics metrics)
        {
            this.metrics = metrics;
            SetStyle(ControlStyles.AllPaintingInWmPaint | ControlStyles.UserPaint | ControlStyles.OptimizedDoubleBuffer | ControlStyles.ResizeRedraw | ControlStyles.Selectable, true);
            TabStop = true;
            AccessibleRole = AccessibleRole.Grouping;

            btnAction = new ModernButton
            {
                Width = metrics.ActionButtonWidth,
                Height = metrics.ActionButtonHeight,
                Font = metrics.ActionButtonFont,
                CornerRadius = metrics.Px(5)
            };
            btnAction.Click += (s, e) =>
            {
                if (model != null && model.ActionEnabled && ActionClicked != null)
                {
                    ActionClicked(model);
                }
            };
            Controls.Add(btnAction);
            Height = metrics.CardHeight;
            Cursor = Cursors.Hand;
        }

        protected override void OnResize(EventArgs e)
        {
            base.OnResize(e);
            if (btnAction == null || metrics == null) return;
            btnAction.Left = Math.Max(0, Width - btnAction.Width - metrics.Px(10));
            btnAction.Top = Math.Max(0, (Height - btnAction.Height) / 2);
        }

        private void SyncButton()
        {
            if (model == null) return;
            AccessibleName = model.Title;
            AccessibleDescription = string.Join(". ", model.StatusText, model.QueueText, model.Subtitle);
            btnAction.Text = model.ActionText ?? string.Empty;
            btnAction.AccessibleName = btnAction.Text + " " + model.Title;
            btnAction.Enabled = model.ActionEnabled;
            if (model.IsPrimaryAction)
            {
                btnAction.NormalBg = BrandTheme.AccentViolet;
                btnAction.HoverBg = BrandTheme.AccentVioletHover;
                btnAction.NormalFg = Color.White;
                btnAction.BorderCol = Color.Transparent;
            }
            else
            {
                btnAction.NormalBg = BrandTheme.DangerBg;
                btnAction.HoverBg = BrandTheme.DangerSolid;
                btnAction.NormalFg = BrandTheme.DangerFg;
                btnAction.BorderCol = Color.FromArgb(252, 165, 165);
            }
            btnAction.Left = Math.Max(0, Width - btnAction.Width - metrics.Px(10));
            btnAction.Top = Math.Max(0, (Height - btnAction.Height) / 2);
        }

        protected override void OnMouseEnter(EventArgs e) { isHovered = true; Invalidate(); base.OnMouseEnter(e); }
        protected override void OnMouseLeave(EventArgs e) { isHovered = false; Invalidate(); base.OnMouseLeave(e); }
        protected override void OnClick(EventArgs e)
        {
            if (model != null && CardClicked != null) CardClicked(model);
            base.OnClick(e);
        }
        protected override void OnGotFocus(EventArgs e) { base.OnGotFocus(e); Invalidate(); }
        protected override void OnLostFocus(EventArgs e) { base.OnLostFocus(e); Invalidate(); }

        protected override void OnKeyDown(KeyEventArgs e)
        {
            base.OnKeyDown(e);
            if (e.KeyCode != Keys.Enter && e.KeyCode != Keys.Space) return;
            e.SuppressKeyPress = true;
            OnClick(EventArgs.Empty);
        }

        protected override void OnPaint(PaintEventArgs e)
        {
            if (model == null) return;
            Graphics g = e.Graphics;
            g.SmoothingMode = SmoothingMode.AntiAlias;
            g.TextRenderingHint = TextRenderingHint.ClearTypeGridFit;

            Color bg = isSelected ? BrandTheme.InfoBg : (isHovered ? BrandTheme.CardHoverBg : BrandTheme.CardBg);
            Color border = isSelected ? BrandTheme.AccentSky : BrandTheme.CardBorder;
            Rectangle rect = new Rectangle(0, 0, Math.Max(1, Width - 1), Math.Max(1, Height - 1));
            BrandTheme.DrawRoundedBox(g, rect, metrics.Px(6), bg, border);

            int padX = metrics.Px(10);
            int padTop = metrics.Px(6);
            int rightLimit = Math.Max(padX + metrics.Px(60), btnAction.Left - metrics.Px(8));
            int availW = rightLimit - padX;
            int pillPad = metrics.Px(12);
            int pillGap = metrics.Px(6);

            const TextFormatFlags textFlags = TextFormatFlags.EndEllipsis | TextFormatFlags.VerticalCenter | TextFormatFlags.NoPadding | TextFormatFlags.NoPrefix;
            int statusW = string.IsNullOrEmpty(model.StatusText) ? 0 : BrandTheme.MeasurePillWidth(g, model.StatusText, metrics.PillFont, pillPad);
            int queueW = string.IsNullOrEmpty(model.QueueText) ? 0 : BrandTheme.MeasurePillWidth(g, model.QueueText, metrics.PillFont, pillPad);
            int reservedPills = (statusW > 0 ? statusW + pillGap : 0) + (queueW > 0 ? queueW + pillGap : 0);

            string title = model.Title ?? string.Empty;
            Size measuredTitle = TextRenderer.MeasureText(g, title, metrics.CardTitleFont, new Size(availW, 50), TextFormatFlags.NoPadding | TextFormatFlags.NoPrefix);
            int titleW = Math.Min(measuredTitle.Width, Math.Max(metrics.Px(80), availW - reservedPills));
            int line1H = Math.Max(metrics.PillHeight, measuredTitle.Height);
            TextRenderer.DrawText(g, title, metrics.CardTitleFont, new Rectangle(padX, padTop, titleW, line1H), BrandTheme.TextPrimary, textFlags);

            int px = padX + titleW + pillGap;
            int pillY = padTop + Math.Max(0, (line1H - metrics.PillHeight) / 2);
            if (statusW > 0 && px + statusW <= rightLimit)
            {
                px += BrandTheme.DrawPill(g, model.StatusText, px, pillY, metrics.PillHeight, pillPad, metrics.PillFont, model.StatusBg, model.StatusFg) + pillGap;
            }
            if (queueW > 0 && px + queueW <= rightLimit)
            {
                BrandTheme.DrawPill(g, model.QueueText, px, pillY, metrics.PillHeight, pillPad, metrics.PillFont, BrandTheme.InfoBg, BrandTheme.InfoFg);
            }

            int line2Y = padTop + line1H + metrics.Px(3);
            int line2H = Math.Max(metrics.Px(14), Height - line2Y - metrics.Px(5));
            TextRenderer.DrawText(g, model.Subtitle ?? string.Empty, metrics.CardSubFont, new Rectangle(padX, line2Y, availW, line2H), BrandTheme.TextSecondary, textFlags);

            if (Focused && ShowFocusCues)
                ControlPaint.DrawFocusRectangle(g, Rectangle.Inflate(rect, -3, -3));
        }
    }
}
