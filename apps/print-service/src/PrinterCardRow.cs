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
        public string ConnText { get; set; }
        public string ActionText { get; set; }
        public bool ActionEnabled { get; set; }
        public bool IsPrimaryAction { get; set; }
        public string DetailsText { get; set; }
        public object TagData { get; set; }
    }

    public class PrinterCardRow : Control
    {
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

        public PrinterCardRow()
        {
            SetStyle(ControlStyles.AllPaintingInWmPaint | ControlStyles.UserPaint | ControlStyles.OptimizedDoubleBuffer | ControlStyles.ResizeRedraw | ControlStyles.Selectable, true);
            TabStop = true;
            AccessibleRole = AccessibleRole.Grouping;
            btnAction = new ModernButton { Width = 92, Height = 28, Font = new Font("Segoe UI", 8.25F, FontStyle.Bold) };
            btnAction.Click += (s, e) =>
            {
                if (model != null && model.ActionEnabled && ActionClicked != null)
                {
                    ActionClicked(model);
                }
            };
            Controls.Add(btnAction);
            Height = 72;
            Margin = new Padding(0, 0, 0, 6);
            Cursor = Cursors.Hand;
        }

        protected override void OnResize(EventArgs e)
        {
            base.OnResize(e);
            if (btnAction == null) return;
            btnAction.Left = Width - btnAction.Width - 12;
            btnAction.Top = (Height - btnAction.Height) / 2;
        }

        private void SyncButton()
        {
            if (model == null) return;
            AccessibleName = model.Title;
            AccessibleDescription = string.Join(". ", model.StatusText, model.ConnText, model.Subtitle);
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
            btnAction.Left = Width - btnAction.Width - 12;
            btnAction.Top = (Height - btnAction.Height) / 2;
        }

        protected override void OnMouseEnter(EventArgs e) { isHovered = true; Invalidate(); base.OnMouseEnter(e); }
        protected override void OnMouseLeave(EventArgs e) { isHovered = false; Invalidate(); base.OnMouseLeave(e); }
        protected override void OnClick(EventArgs e)
        {
            if (model != null && CardClicked != null) CardClicked(model);
            base.OnClick(e);
        }

        protected override void OnGotFocus(EventArgs e)
        {
            base.OnGotFocus(e);
            Invalidate();
        }

        protected override void OnLostFocus(EventArgs e)
        {
            base.OnLostFocus(e);
            Invalidate();
        }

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
            BrandTheme.DrawRoundedBox(g, rect, 8, bg, border);

            int rightLimit = btnAction.Left - 10;
            int x = 12;
            int textWidth = Math.Max(1, rightLimit - x);
            const TextFormatFlags flags = TextFormatFlags.EndEllipsis | TextFormatFlags.VerticalCenter |
                TextFormatFlags.NoPadding | TextFormatFlags.NoPrefix;

            using (var titleFont = new Font("Segoe UI", 9.25F, FontStyle.Bold))
            using (var pillFont = new Font("Segoe UI", 7.5F, FontStyle.Bold))
            using (var subFont = new Font("Segoe UI", 8F, FontStyle.Regular))
            {
                TextRenderer.DrawText(g, model.Title ?? "", titleFont, new Rectangle(x, 7, textWidth, 19), BrandTheme.TextPrimary, flags);
                int pillX = x;
                if (!string.IsNullOrEmpty(model.StatusText))
                {
                    pillX += BrandTheme.DrawPill(g, model.StatusText, pillX, 28, pillFont, model.StatusBg, model.StatusFg) + 6;
                }
                if (!string.IsNullOrEmpty(model.ConnText))
                {
                    int connectionWidth = TextRenderer.MeasureText(g, model.ConnText, pillFont).Width + 14;
                    if (pillX + connectionWidth <= rightLimit)
                        BrandTheme.DrawPill(g, model.ConnText, pillX, 28, pillFont, BrandTheme.NeutralBg, BrandTheme.NeutralFg);
                }

                TextRenderer.DrawText(g, model.Subtitle ?? "", subFont, new Rectangle(x, 47, textWidth, 18), BrandTheme.TextSecondary, flags);
            }
            if (Focused && ShowFocusCues)
                ControlPaint.DrawFocusRectangle(g, Rectangle.Inflate(rect, -4, -4));
        }
    }
}
