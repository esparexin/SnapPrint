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
        private Panel regContainer;
        private Panel availContainer;
        private FlatDivider divStudioBottom;
        private FlatDivider divRegBottom;
        private FlatDivider divAvailBottom;
        private FlatDivider divColumnSplit;
        private FlatDivider divWorkspaceBottom;
        private ModernButton btnDash;
        private float? overrideDpiScale;

        private void InitControls()
        {
            pnlHeader = new Panel { Top = 0, Left = 0, Height = metrics.HeaderHeight, BackColor = BrandTheme.HeaderBg };
            var logoImg = BrandTheme.LoadEmbeddedLogo();
            if (logoImg != null)
            {
                int logoSize = metrics.Px(34);
                picHeaderLogo = new PictureBox { Image = logoImg, SizeMode = PictureBoxSizeMode.Zoom, Width = logoSize, Height = logoSize, BackColor = BrandTheme.HeaderBg };
                pnlHeader.Controls.Add(picHeaderLogo);
            }

            lblHeaderTitle = new Label { Text = "SnapPrint", ForeColor = Color.White, Font = metrics.HeaderTitleFont, AutoSize = true, BackColor = BrandTheme.HeaderBg };
            lblHeaderSub = new Label { Text = "By Palnadu.dev", ForeColor = BrandTheme.BrandCyan, Font = metrics.HeaderSubFont, AutoSize = true, BackColor = BrandTheme.HeaderBg };
            pillSound = new SoundTogglePill { Font = metrics.SmallBoldFont, Height = metrics.Px(22) };
            pillSound.Click += (s, e) => ToggleSoundMuted();
            pillStatus = new StatusPillLabel { Font = metrics.SmallBoldFont, Height = metrics.Px(22) };
            pillVer = new StatusPillLabel
            {
                Text = string.Format("v{0}", SelfUpdater.GetCurrentVersion()),
                PillBg = BrandTheme.HeaderBadgeBg,
                PillFg = Color.FromArgb(203, 213, 225),
                Font = metrics.SmallBoldFont,
                Height = metrics.Px(22)
            };
            pnlHeader.Controls.AddRange(new Control[] { lblHeaderTitle, lblHeaderSub, pillSound, pillStatus, pillVer });

            pnlPairing = new Panel { Height = metrics.StudioHeight, BackColor = BrandTheme.CardBg };
            lblPairHint = new Label { Text = "PAIR WORKSTATION WITH STUDIO KEY", AutoSize = true, ForeColor = BrandTheme.TextSecondary, Font = metrics.SmallBoldFont, BackColor = Color.Transparent };
            txtPairCode = new TextBox { Font = metrics.InputFont, CharacterCasing = CharacterCasing.Upper, BorderStyle = BorderStyle.FixedSingle, AccessibleName = "Studio pairing key" };
            btnPair = new ModernButton { Text = "Paste & Pair", Font = metrics.ButtonFont, CornerRadius = metrics.Px(6), NormalBg = BrandTheme.AccentViolet, HoverBg = BrandTheme.AccentVioletHover };
            btnPair.Click += (s, e) => ExecutePasteAndPair();
            pnlPairing.Controls.AddRange(new Control[] { lblPairHint, txtPairCode, btnPair });

            pnlPaired = new Panel { Height = metrics.StudioHeight, BackColor = BrandTheme.CardBg, Visible = false };
            lblStudioCaption = new Label { Text = "STUDIO WORKSTATION", AutoSize = true, ForeColor = BrandTheme.TextSecondary, Font = metrics.SmallBoldFont, BackColor = Color.Transparent };
            lblStudioInfo = new Label { AutoEllipsis = true, TextAlign = ContentAlignment.MiddleLeft, ForeColor = BrandTheme.TextPrimary, Font = metrics.CardTitleFont, BackColor = Color.Transparent };
            lblLastPrinterSync = new Label { AutoEllipsis = true, ForeColor = BrandTheme.TextSecondary, Font = metrics.CardSubFont, BackColor = Color.Transparent };
            btnUnbind = new ModernButton { Text = "Unbind PC", Font = metrics.ButtonFont, CornerRadius = metrics.Px(6), NormalBg = BrandTheme.DangerBg, HoverBg = BrandTheme.DangerSolid, NormalFg = BrandTheme.DangerFg, BorderCol = Color.FromArgb(252, 165, 165) };
            btnUnbind.Click += (s, e) => ExecuteUnbind();
            pnlPaired.Controls.AddRange(new Control[] { lblStudioCaption, lblStudioInfo, lblLastPrinterSync, btnUnbind });

            divStudioBottom = new FlatDivider();
            divRegBottom = new FlatDivider();
            divAvailBottom = new FlatDivider();
            divColumnSplit = new FlatDivider();
            divWorkspaceBottom = new FlatDivider();

            lblRegHeader = new Label { Text = "\u25BE Connected Printers (0)", AutoSize = true, ForeColor = BrandTheme.TextPrimary, Font = metrics.SectionFont, Cursor = Cursors.Hand };
            lblRegHeader.Click += (s, e) => { regCollapsed = !regCollapsed; RenderAllCards(false); ApplyResponsiveLayout(true); };
            regContainer = new Panel { BackColor = BrandTheme.CardBg };
            pnlRegList = new Panel { Dock = DockStyle.Fill, AutoScroll = false, BackColor = BrandTheme.CardBg };
            regContainer.Controls.Add(pnlRegList);

            lblAvailHeader = new Label { Text = "\u25BE Other Printers (0)", AutoSize = true, ForeColor = BrandTheme.TextPrimary, Font = metrics.SectionFont, Cursor = Cursors.Hand };
            lblAvailHeader.Click += (s, e) => { availCollapsed = !availCollapsed; RenderAllCards(false); ApplyResponsiveLayout(true); };
            chkShowVirtual = new CheckBox { Text = "Show virtual", AutoSize = true, ForeColor = BrandTheme.TextSecondary, Font = metrics.CardSubFont, Cursor = Cursors.Hand };
            chkShowVirtual.CheckedChanged += (s, e) => RenderAllCards(false);
            btnRefresh = new ModernButton { Text = "Refresh", Font = metrics.ActionButtonFont, CornerRadius = metrics.Px(6), NormalBg = Color.White, HoverBg = BrandTheme.NeutralBg, NormalFg = BrandTheme.TextPrimary, BorderCol = BrandTheme.CardBorder };
            btnRefresh.Click += (s, e) => TriggerAsyncDiscovery(true);
            availContainer = new Panel { BackColor = BrandTheme.CardBg };
            pnlAvailList = new Panel { Dock = DockStyle.Fill, AutoScroll = false, BackColor = BrandTheme.CardBg };
            availContainer.Controls.Add(pnlAvailList);

            lblQueueHeader = new Label { Text = "\u25BE Print Queue (0)", AutoSize = true, ForeColor = BrandTheme.TextPrimary, Font = metrics.SectionFont, Cursor = Cursors.Hand };
            lblQueueHeader.Click += (s, e) => { queueCollapsed = !queueCollapsed; RenderPrintQueue(); ApplyResponsiveLayout(true); };
            lblQueueSummary = new Label { Text = "Pair workstation to view live orders", AutoSize = true, ForeColor = BrandTheme.TextSecondary, Font = metrics.CardSubFont };
            queueContainer = new Panel { BackColor = BrandTheme.CardBg };
            pnlQueueList = new Panel { Dock = DockStyle.Fill, AutoScroll = false, BackColor = BrandTheme.CardBg };
            queueContainer.Controls.Add(pnlQueueList);

            pnlFeedback = new Panel { Height = metrics.FeedbackHeight, BackColor = BrandTheme.CardHoverBg };
            lblFeedback = new Label { Dock = DockStyle.Fill, Padding = new Padding(metrics.Px(10), 2, metrics.Px(10), 2), UseMnemonic = false, AutoEllipsis = true, TextAlign = ContentAlignment.MiddleLeft, ForeColor = BrandTheme.TextSecondary, BackColor = Color.Transparent, Font = metrics.CardSubFont, Text = "Scanning printers and checking studio connection..." };
            pnlFeedback.Controls.Add(lblFeedback);

            btnDash = new ModernButton { Text = "Operator Dashboard", Font = metrics.ButtonFont, CornerRadius = metrics.Px(6), NormalBg = Color.White, HoverBg = BrandTheme.InfoBg, NormalFg = BrandTheme.AccentSky, BorderCol = BrandTheme.AccentSky };
            btnDash.Click += (s, e) => OpenDashboard();
            btnUpdate = new ModernButton { Text = "Check for Updates", Font = metrics.ButtonFont, CornerRadius = metrics.Px(6), NormalBg = BrandTheme.NeutralBg, HoverBg = BrandTheme.CardBorder, NormalFg = BrandTheme.TextPrimary, BorderCol = BrandTheme.CardBorder };
            btnUpdate.Click += (s, e) => CheckForUpdates();

            Controls.AddRange(new Control[]
            {
                pnlHeader, pnlPairing, pnlPaired, divStudioBottom,
                lblRegHeader, regContainer, divRegBottom,
                lblAvailHeader, chkShowVirtual, btnRefresh, availContainer, divAvailBottom,
                divColumnSplit, lblQueueHeader, lblQueueSummary, queueContainer,
                divWorkspaceBottom, pnlFeedback, btnDash, btnUpdate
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
                    metrics, lastRegCount, lastAvailCount, lastQueueCount,
                    regCollapsed, availCollapsed, queueCollapsed,
                    ClientSize, chromeDelta, workingArea, keepManualSize);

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
                Invalidate(true);
            }
            finally { isApplyingLayout = false; }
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

            int verW = Math.Max(metrics.Px(58), TextRenderer.MeasureText(pillVer.Text, metrics.SmallBoldFont).Width + metrics.Px(18));
            int statusW = Math.Max(metrics.Px(84), TextRenderer.MeasureText(pillStatus.Text ?? "Connecting", metrics.SmallBoldFont).Width + metrics.Px(22));
            int soundW = Math.Max(metrics.Px(96), TextRenderer.MeasureText("Sound: MUTED", metrics.SmallBoldFont).Width + metrics.Px(34));
            int pillH = Math.Max(metrics.Px(22), metrics.PillHeight + metrics.Px(4));
            int pillTop = (metrics.HeaderHeight - pillH) / 2;
            pillVer.SetBounds(clientW - mx - verW, pillTop, verW, pillH);
            pillStatus.SetBounds(pillVer.Left - metrics.Px(6) - statusW, pillTop, statusW, pillH);
            pillSound.SetBounds(pillStatus.Left - metrics.Px(6) - soundW, pillTop, soundW, pillH);

            int y = metrics.HeaderHeight + metrics.Px(4);
            PositionStudioBar(mx, y, contentW);
            y += metrics.StudioHeight;
            divStudioBottom.SetBounds(mx, y, contentW, 1);
            y += metrics.Px(6);

            int leftW = plan.IsTwoColumn ? (int)(contentW * 0.54) - metrics.Px(10) : contentW;
            int leftBottomY = PositionPrinterColumn(mx, y, leftW, plan);
            int workspaceBottomY;

            if (plan.IsTwoColumn)
            {
                int splitX = mx + leftW + metrics.Px(10);
                int rightX = splitX + metrics.Px(12);
                int rightW = Math.Max(metrics.Px(240), contentW - (rightX - mx));
                int rightBottomY = PositionQueueColumn(rightX, y, rightW, plan);
                workspaceBottomY = Math.Max(leftBottomY, rightBottomY);
                divAvailBottom.Visible = false;
                divColumnSplit.Visible = true;
                divColumnSplit.SetBounds(splitX, y, 1, Math.Max(metrics.Px(80), workspaceBottomY - y));
            }
            else
            {
                divColumnSplit.Visible = false;
                divAvailBottom.Visible = true;
                divAvailBottom.SetBounds(mx, leftBottomY + metrics.Px(4), contentW, 1);
                workspaceBottomY = PositionQueueColumn(mx, leftBottomY + metrics.Px(10), contentW, plan);
            }

            y = workspaceBottomY + metrics.Px(4);
            divWorkspaceBottom.SetBounds(mx, y, contentW, 1);
            y += metrics.Px(6);
            pnlFeedback.SetBounds(mx, y, contentW, metrics.FeedbackHeight);
            y += metrics.FeedbackHeight + metrics.SectionGap;

            int btnGap = metrics.Px(10);
            int halfW = (contentW - btnGap) / 2;
            btnDash.SetBounds(mx, y, halfW, metrics.FooterHeight);
            btnUpdate.SetBounds(mx + halfW + btnGap, y, contentW - halfW - btnGap, metrics.FooterHeight);
        }

        private int PositionPrinterColumn(int x, int y, int colW, AdaptiveLayoutPlan plan)
        {
            lblRegHeader.SetBounds(x, y + metrics.Px(2), colW, metrics.SectionHeaderHeight - metrics.Px(2));
            y += metrics.SectionHeaderHeight;
            regContainer.Visible = !regCollapsed;
            if (!regCollapsed)
            {
                regContainer.SetBounds(x, y, colW, plan.RegContainerHeight);
                ReflowCardContainer(pnlRegList, colW, plan.NeedRegScroll);
                y += plan.RegContainerHeight + metrics.Px(4);
            }
            divRegBottom.SetBounds(x, y, colW, 1);
            y += metrics.Px(6);

            int refreshW = Math.Max(metrics.Px(74), TextRenderer.MeasureText("Scanning...", metrics.ActionButtonFont).Width + metrics.Px(16));
            int refreshH = Math.Max(metrics.Px(24), metrics.SectionHeaderHeight - metrics.Px(2));
            btnRefresh.SetBounds(x + colW - refreshW, y, refreshW, refreshH);
            chkShowVirtual.Left = btnRefresh.Left - chkShowVirtual.Width - metrics.Px(8);
            chkShowVirtual.Top = y + Math.Max(0, (refreshH - chkShowVirtual.Height) / 2);
            lblAvailHeader.SetBounds(x, y + metrics.Px(2), Math.Max(metrics.Px(120), chkShowVirtual.Left - x - metrics.Px(6)), metrics.SectionHeaderHeight - metrics.Px(2));
            y += metrics.SectionHeaderHeight;

            availContainer.Visible = !availCollapsed;
            if (!availCollapsed)
            {
                availContainer.SetBounds(x, y, colW, plan.AvailContainerHeight);
                ReflowCardContainer(pnlAvailList, colW, plan.NeedAvailScroll);
                y += plan.AvailContainerHeight;
            }
            return y;
        }

        private int PositionQueueColumn(int x, int y, int colW, AdaptiveLayoutPlan plan)
        {
            lblQueueHeader.SetBounds(x, y + metrics.Px(2), colW, metrics.SectionHeaderHeight - metrics.Px(2));
            y += metrics.SectionHeaderHeight;
            lblQueueSummary.SetBounds(x + metrics.Px(2), y, colW, metrics.Px(16));
            y += metrics.Px(18);
            queueContainer.Visible = !queueCollapsed;
            if (!queueCollapsed)
            {
                queueContainer.SetBounds(x, y, colW, plan.QueueContainerHeight);
                ReflowQueueRows(colW, plan.NeedQueueScroll);
                y += plan.QueueContainerHeight;
            }
            return y;
        }

        private void PositionStudioBar(int mx, int y, int contentW)
        {
            int btnW = Math.Max(metrics.Px(112), TextRenderer.MeasureText("Paste & Pair", metrics.ButtonFont).Width + metrics.Px(26));
            int btnH = Math.Max(metrics.Px(28), metrics.ActionButtonHeight);
            int textW = Math.Max(metrics.Px(180), contentW - btnW - metrics.Px(14));
            int capH = TextRenderer.MeasureText("Ag", metrics.SmallBoldFont, new Size(200, 50), TextFormatFlags.NoPadding).Height;
            int infoH = TextRenderer.MeasureText("Ag", metrics.CardTitleFont, new Size(200, 50), TextFormatFlags.NoPadding).Height;
            int subH = TextRenderer.MeasureText("Ag", metrics.CardSubFont, new Size(200, 50), TextFormatFlags.NoPadding).Height;
            int pairInputH = Math.Max(metrics.Px(22), TextRenderer.MeasureText("Ag", metrics.InputFont, new Size(200, 50), TextFormatFlags.NoPadding).Height + metrics.Px(6));

            pnlPairing.SetBounds(mx, y, contentW, metrics.StudioHeight);
            lblPairHint.SetBounds(0, metrics.Px(4), textW, capH);
            txtPairCode.SetBounds(0, lblPairHint.Bottom + metrics.Px(3), textW, pairInputH);
            btnPair.SetBounds(contentW - btnW, (metrics.StudioHeight - btnH) / 2, btnW, btnH);

            pnlPaired.SetBounds(mx, y, contentW, metrics.StudioHeight);
            int studioBlockTop = Math.Max(metrics.Px(4), (metrics.StudioHeight - (capH + infoH + subH + metrics.Px(2))) / 2);
            lblStudioCaption.SetBounds(0, studioBlockTop, textW, capH);
            lblStudioInfo.SetBounds(0, lblStudioCaption.Bottom + metrics.Px(1), textW, infoH);
            lblLastPrinterSync.SetBounds(0, lblStudioInfo.Bottom + metrics.Px(1), textW, subH);
            btnUnbind.SetBounds(contentW - btnW, (metrics.StudioHeight - btnH) / 2, btnW, btnH);
        }
    }
}
