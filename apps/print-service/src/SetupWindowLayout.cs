using System;
using System.Drawing;
using System.Windows.Forms;

namespace SnapPrint.Service
{
    public partial class SetupWindow
    {
        private Panel pnlHeader;
        private PictureBox picHeaderLogo;
        private Label lblHeaderTitle;
        private Label lblHeaderSub;
        private StatusPillLabel pillVer;
        private Label lblPairHint;
        private ModernButton btnPair;
        private Label lblStudioCaption;
        private ModernButton btnUnbind;
        private RoundedCardPanel regContainer;
        private RoundedCardPanel availContainer;
        private ModernButton btnDash;
        private float? overrideDpiScale;

        private void InitControls()
        {
            pnlHeader = new Panel { Top = 0, Left = 0, Height = metrics.HeaderHeight, BackColor = BrandTheme.HeaderBg };
            var logoImg = BrandTheme.LoadEmbeddedLogo();
            if (logoImg != null)
            {
                int logoSize = metrics.Px(34);
                picHeaderLogo = new PictureBox
                {
                    Image = logoImg,
                    SizeMode = PictureBoxSizeMode.Zoom,
                    Width = logoSize,
                    Height = logoSize,
                    BackColor = Color.White
                };
                int inset = metrics.Px(3);
                using (var path = BrandTheme.CreateRoundRect(new Rectangle(inset, inset, logoSize - (inset * 2), logoSize - (inset * 2)), metrics.Px(6)))
                {
                    picHeaderLogo.Region = new Region(path);
                }
                pnlHeader.Controls.Add(picHeaderLogo);
            }

            lblHeaderTitle = new Label { Text = "SnapPrint", ForeColor = Color.White, Font = metrics.HeaderTitleFont, AutoSize = true, BackColor = BrandTheme.HeaderBg };
            lblHeaderSub = new Label { Text = "By Palnadu.dev", ForeColor = BrandTheme.BrandCyan, Font = metrics.HeaderSubFont, AutoSize = true, BackColor = BrandTheme.HeaderBg };
            pillStatus = new StatusPillLabel { Font = metrics.SmallBoldFont, Height = metrics.Px(22) };
            pillVer = new StatusPillLabel
            {
                Text = string.Format("v{0}", SelfUpdater.GetCurrentVersion()),
                PillBg = BrandTheme.HeaderBadgeBg,
                PillFg = Color.FromArgb(203, 213, 225),
                Font = metrics.SmallBoldFont,
                Height = metrics.Px(22)
            };
            pnlHeader.Controls.AddRange(new Control[] { lblHeaderTitle, lblHeaderSub, pillStatus, pillVer });

            pnlPairing = new RoundedCardPanel { Height = metrics.StudioHeight, CornerRadius = metrics.Px(8) };
            lblPairHint = new Label { Text = "PAIR WORKSTATION WITH STUDIO KEY", AutoSize = true, ForeColor = BrandTheme.TextSecondary, Font = metrics.SmallBoldFont, BackColor = Color.Transparent };
            txtPairCode = new TextBox { Font = metrics.InputFont, CharacterCasing = CharacterCasing.Upper, BorderStyle = BorderStyle.FixedSingle, AccessibleName = "Studio pairing key" };
            btnPair = new ModernButton { Text = "Pair PC", Font = metrics.ButtonFont, CornerRadius = metrics.Px(6), NormalBg = BrandTheme.AccentViolet, HoverBg = BrandTheme.AccentVioletHover };
            btnPair.Click += (s, e) => ExecutePairing();
            pnlPairing.Controls.AddRange(new Control[] { lblPairHint, txtPairCode, btnPair });

            pnlPaired = new RoundedCardPanel { Height = metrics.StudioHeight, CornerRadius = metrics.Px(8), Visible = false };
            lblStudioCaption = new Label { Text = "STUDIO", AutoSize = true, ForeColor = BrandTheme.TextSecondary, Font = metrics.SmallBoldFont, BackColor = Color.Transparent };
            lblStudioInfo = new Label { AutoEllipsis = true, TextAlign = ContentAlignment.MiddleLeft, ForeColor = BrandTheme.TextPrimary, Font = metrics.CardTitleFont, BackColor = Color.Transparent };
            lblLastPrinterSync = new Label { AutoEllipsis = true, ForeColor = BrandTheme.TextSecondary, Font = metrics.CardSubFont, BackColor = Color.Transparent };
            btnUnbind = new ModernButton { Text = "Unbind PC", Font = metrics.ButtonFont, CornerRadius = metrics.Px(6), NormalBg = BrandTheme.DangerBg, HoverBg = BrandTheme.DangerSolid, NormalFg = BrandTheme.DangerFg, BorderCol = Color.FromArgb(252, 165, 165) };
            btnUnbind.Click += (s, e) => ExecuteUnbind();
            pnlPaired.Controls.AddRange(new Control[] { lblStudioCaption, lblStudioInfo, lblLastPrinterSync, btnUnbind });

            lblRegHeader = new Label { Text = "Registered Printers (0)", AutoSize = true, ForeColor = BrandTheme.TextPrimary, Font = metrics.SectionFont };
            regContainer = new RoundedCardPanel { Padding = new Padding(metrics.CardPad), CornerRadius = metrics.Px(8) };
            pnlRegList = new Panel { Dock = DockStyle.Fill, AutoScroll = false, BackColor = BrandTheme.CardBg };
            regContainer.Controls.Add(pnlRegList);

            lblAvailHeader = new Label { Text = "Available Printers (0)", AutoSize = true, ForeColor = BrandTheme.TextPrimary, Font = metrics.SectionFont };
            chkShowVirtual = new CheckBox { Text = "Show virtual", AutoSize = true, ForeColor = BrandTheme.TextSecondary, Font = metrics.CardSubFont, Cursor = Cursors.Hand };
            chkShowVirtual.CheckedChanged += (s, e) => RenderAllCards(false);
            btnRefresh = new ModernButton { Text = "Refresh", Font = metrics.ActionButtonFont, CornerRadius = metrics.Px(6), NormalBg = Color.White, HoverBg = BrandTheme.NeutralBg, NormalFg = BrandTheme.TextPrimary, BorderCol = BrandTheme.CardBorder };
            btnRefresh.Click += (s, e) => TriggerAsyncDiscovery(true);

            availContainer = new RoundedCardPanel { Padding = new Padding(metrics.CardPad), CornerRadius = metrics.Px(8) };
            pnlAvailList = new Panel { Dock = DockStyle.Fill, AutoScroll = false, BackColor = BrandTheme.CardBg };
            availContainer.Controls.Add(pnlAvailList);

            pnlFeedback = new RoundedCardPanel { Height = metrics.FeedbackHeight, SurfaceColor = BrandTheme.CardBg, CornerRadius = metrics.Px(7) };
            lblFeedback = new Label { Dock = DockStyle.Fill, Padding = new Padding(metrics.Px(10), 2, metrics.Px(10), 2), UseMnemonic = false, AutoEllipsis = true, TextAlign = ContentAlignment.MiddleLeft, ForeColor = BrandTheme.TextSecondary, BackColor = Color.Transparent, Font = metrics.CardSubFont, Text = "Click 'Connect' next to any discovered printer to add it to SnapPrint." };
            pnlFeedback.Controls.Add(lblFeedback);

            btnDash = new ModernButton { Text = "Operator Dashboard", Font = metrics.ButtonFont, CornerRadius = metrics.Px(6), NormalBg = Color.White, HoverBg = BrandTheme.InfoBg, NormalFg = BrandTheme.AccentSky, BorderCol = BrandTheme.AccentSky };
            btnDash.Click += (s, e) => OpenDashboard();

            btnUpdate = new ModernButton { Text = "Check for Updates", Font = metrics.ButtonFont, CornerRadius = metrics.Px(6), NormalBg = BrandTheme.NeutralBg, HoverBg = BrandTheme.CardBorder, NormalFg = BrandTheme.TextPrimary, BorderCol = BrandTheme.CardBorder };
            btnUpdate.Click += (s, e) => CheckForUpdates();

            Controls.AddRange(new Control[]
            {
                pnlHeader, pnlPairing, pnlPaired,
                lblRegHeader, regContainer,
                lblAvailHeader, chkShowVirtual, btnRefresh, availContainer,
                pnlFeedback, btnDash, btnUpdate
            });
        }

        private void ApplyResponsiveLayout(bool allowAutoWindowResize)
        {
            if (isApplyingLayout) return;
            isApplyingLayout = true;
            try
            {
                Size chromeDelta = new Size(Math.Max(16, Width - ClientSize.Width), Math.Max(32, Height - ClientSize.Height));
                Rectangle workingArea = Screen.FromControl(this).WorkingArea;
                bool keepManualSize = !allowAutoWindowResize || userModifiedWindowBounds || WindowState == FormWindowState.Maximized;

                AdaptiveLayoutPlan plan = AdaptiveLayoutCalculator.Compute(
                    metrics, lastRegCount, lastAvailCount, ClientSize, chromeDelta, workingArea, keepManualSize);

                if (!keepManualSize && WindowState == FormWindowState.Normal)
                {
                    if (Math.Abs(Width - plan.TargetWindowWidth) >= 2 || Math.Abs(Height - plan.TargetWindowHeight) >= 2)
                    {
                        int nextTop = Math.Min(Top, Math.Max(workingArea.Top, workingArea.Bottom - plan.TargetWindowHeight - metrics.Px(8)));
                        int nextLeft = Math.Min(Left, Math.Max(workingArea.Left, workingArea.Right - plan.TargetWindowWidth - metrics.Px(8)));
                        SetBounds(Math.Max(workingArea.Left, nextLeft), Math.Max(workingArea.Top, nextTop), plan.TargetWindowWidth, plan.TargetWindowHeight);
                    }
                }

                PositionControls(Math.Max(metrics.MinWindowWidth - chromeDelta.Width, ClientSize.Width), plan);
            }
            finally
            {
                isApplyingLayout = false;
            }
        }

        private void PositionControls(int clientW, AdaptiveLayoutPlan plan)
        {
            int mx = metrics.MarginX;
            int contentW = Math.Max(metrics.Px(360), clientW - (mx * 2));

            pnlHeader.SetBounds(0, 0, clientW, metrics.HeaderHeight);
            int titleLeft = mx;
            if (picHeaderLogo != null)
            {
                picHeaderLogo.SetBounds(mx, (metrics.HeaderHeight - picHeaderLogo.Height) / 2, picHeaderLogo.Width, picHeaderLogo.Height);
                titleLeft = picHeaderLogo.Right + metrics.Px(10);
            }
            Size titleSz = TextRenderer.MeasureText(lblHeaderTitle.Text, metrics.HeaderTitleFont, new Size(400, 100), TextFormatFlags.NoPadding);
            Size subSz = TextRenderer.MeasureText(lblHeaderSub.Text, metrics.HeaderSubFont, new Size(400, 100), TextFormatFlags.NoPadding);
            int headerBlockTop = Math.Max(metrics.Px(4), (metrics.HeaderHeight - (titleSz.Height + subSz.Height)) / 2);
            lblHeaderTitle.SetBounds(titleLeft, headerBlockTop, titleSz.Width + metrics.Px(4), titleSz.Height);
            lblHeaderSub.SetBounds(titleLeft + 1, lblHeaderTitle.Bottom, subSz.Width + metrics.Px(4), subSz.Height);

            int verW = Math.Max(metrics.Px(62), TextRenderer.MeasureText(pillVer.Text, metrics.SmallBoldFont).Width + metrics.Px(18));
            int statusW = Math.Max(metrics.Px(90), TextRenderer.MeasureText(pillStatus.Text ?? "Connecting", metrics.SmallBoldFont).Width + metrics.Px(24));
            int pillH = Math.Max(metrics.Px(22), metrics.PillHeight + metrics.Px(4));
            int pillTop = (metrics.HeaderHeight - pillH) / 2;
            pillVer.SetBounds(clientW - mx - verW, pillTop, verW, pillH);
            pillStatus.SetBounds(pillVer.Left - metrics.Px(8) - statusW, pillTop, statusW, pillH);

            int y = metrics.HeaderHeight + metrics.SectionGap;
            PositionStudioCards(mx, y, contentW);
            y += metrics.StudioHeight + metrics.SectionGap;

            lblRegHeader.SetBounds(mx, y + metrics.Px(4), contentW, metrics.SectionHeaderHeight - metrics.Px(4));
            y += metrics.SectionHeaderHeight;
            regContainer.SetBounds(mx, y, contentW, plan.RegContainerHeight);
            ReflowCardContainer(pnlRegList, contentW, plan.NeedRegScroll);
            y += plan.RegContainerHeight + metrics.SectionGap;

            int refreshW = Math.Max(metrics.Px(74), TextRenderer.MeasureText("Scanning...", metrics.ActionButtonFont).Width + metrics.Px(16));
            int refreshH = Math.Max(metrics.Px(24), metrics.SectionHeaderHeight - metrics.Px(2));
            btnRefresh.SetBounds(mx + contentW - refreshW, y, refreshW, refreshH);
            chkShowVirtual.Left = btnRefresh.Left - chkShowVirtual.Width - metrics.Px(10);
            chkShowVirtual.Top = y + Math.Max(0, (refreshH - chkShowVirtual.Height) / 2);
            lblAvailHeader.SetBounds(mx, y + metrics.Px(4), Math.Max(metrics.Px(140), chkShowVirtual.Left - mx - metrics.Px(8)), metrics.SectionHeaderHeight - metrics.Px(4));
            y += metrics.SectionHeaderHeight;

            availContainer.SetBounds(mx, y, contentW, plan.AvailContainerHeight);
            ReflowCardContainer(pnlAvailList, contentW, plan.NeedAvailScroll);
            y += plan.AvailContainerHeight + metrics.SectionGap;

            pnlFeedback.SetBounds(mx, y, contentW, metrics.FeedbackHeight);
            y += metrics.FeedbackHeight + metrics.SectionGap;

            int btnGap = metrics.Px(10);
            int halfW = (contentW - btnGap) / 2;
            btnDash.SetBounds(mx, y, halfW, metrics.FooterHeight);
            btnUpdate.SetBounds(mx + halfW + btnGap, y, contentW - halfW - btnGap, metrics.FooterHeight);
        }

        private void PositionStudioCards(int mx, int y, int contentW)
        {
            int btnW = Math.Max(metrics.Px(96), metrics.ActionButtonWidth + metrics.Px(8));
            int btnH = Math.Max(metrics.Px(28), metrics.ActionButtonHeight);
            int innerPad = metrics.Px(12);
            int textW = Math.Max(metrics.Px(180), contentW - btnW - (innerPad * 3));
            int capH = TextRenderer.MeasureText("Ag", metrics.SmallBoldFont, new Size(200, 50), TextFormatFlags.NoPadding).Height;
            int infoH = TextRenderer.MeasureText("Ag", metrics.CardTitleFont, new Size(200, 50), TextFormatFlags.NoPadding).Height;
            int subH = TextRenderer.MeasureText("Ag", metrics.CardSubFont, new Size(200, 50), TextFormatFlags.NoPadding).Height;
            int pairInputH = Math.Max(metrics.Px(22), TextRenderer.MeasureText("Ag", metrics.InputFont, new Size(200, 50), TextFormatFlags.NoPadding).Height + metrics.Px(6));

            pnlPairing.SetBounds(mx, y, contentW, metrics.StudioHeight);
            lblPairHint.SetBounds(innerPad, metrics.Px(6), textW, capH);
            txtPairCode.SetBounds(innerPad, lblPairHint.Bottom + metrics.Px(3), textW, pairInputH);
            btnPair.SetBounds(contentW - btnW - innerPad, (metrics.StudioHeight - btnH) / 2, btnW, btnH);

            pnlPaired.SetBounds(mx, y, contentW, metrics.StudioHeight);
            int studioBlockTop = Math.Max(metrics.Px(5), (metrics.StudioHeight - (capH + infoH + subH + metrics.Px(2))) / 2);
            lblStudioCaption.SetBounds(innerPad, studioBlockTop, textW, capH);
            lblStudioInfo.SetBounds(innerPad - 1, lblStudioCaption.Bottom + metrics.Px(1), textW, infoH);
            lblLastPrinterSync.SetBounds(innerPad, lblStudioInfo.Bottom + metrics.Px(1), textW, subH);
            btnUnbind.SetBounds(contentW - btnW - innerPad, (metrics.StudioHeight - btnH) / 2, btnW, btnH);
        }
    }
}
