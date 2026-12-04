using System;
using System.Drawing;

namespace SnapPrint.Service
{
    public sealed class AdaptiveLayoutPlan
    {
        public int ClientWidth { get; set; }
        public int ClientHeight { get; set; }
        public int TargetWindowWidth { get; set; }
        public int TargetWindowHeight { get; set; }
        public bool IsTwoColumn { get; set; }
        public int RegContainerHeight { get; set; }
        public int AvailContainerHeight { get; set; }
        public int QueueContainerHeight { get; set; }
        public bool NeedRegScroll { get; set; }
        public bool NeedAvailScroll { get; set; }
        public bool NeedQueueScroll { get; set; }
    }

    public static class AdaptiveLayoutCalculator
    {
        public static AdaptiveLayoutPlan Compute(
            UiLayoutMetrics m,
            int regCount,
            int availCount,
            int queueCount,
            bool regCollapsed,
            bool availCollapsed,
            bool queueCollapsed,
            Size currentClientSize,
            Size chromeSizeDelta,
            Rectangle workingArea,
            bool preserveManualWindowSize)
        {
            int regNatural = regCollapsed ? 0 : ComputeSectionNaturalHeight(m, regCount);
            int availNatural = availCollapsed ? 0 : ComputeSectionNaturalHeight(m, availCount);
            int queueNatural = queueCollapsed ? 0 : ComputeQueueNaturalHeight(m, queueCount);

            int maxWinH = Math.Max(m.MinWindowHeight, (int)(workingArea.Height * 0.88));
            int maxWinW = Math.Max(m.MinWindowWidth, workingArea.Width - m.Px(24));

            int targetClientW = preserveManualWindowSize
                ? Math.Max(m.MinWindowWidth - chromeSizeDelta.Width, currentClientSize.Width)
                : Math.Min(m.DefaultWindowWidth, maxWinW) - chromeSizeDelta.Width;

            bool twoCol = targetClientW >= m.TwoColumnThreshold;
            int headerAndStudioH = m.HeaderHeight + m.Px(4) + m.StudioHeight + m.Px(6);
            int footerChromeH = m.Px(10) + m.FeedbackHeight + m.SectionGap + m.FooterHeight + m.MarginX;
            int leftSectionChromeH = (m.SectionHeaderHeight * 2) + m.Px(10);
            int queueHeaderH = m.SectionHeaderHeight + m.Px(18);

            int leftFixedH = headerAndStudioH + leftSectionChromeH + footerChromeH;
            int stackedFixedH = leftFixedH + m.Px(10) + queueHeaderH;

            int idealClientH = twoCol
                ? leftFixedH + Math.Max(regNatural + availNatural, queueNatural + Math.Max(0, queueHeaderH - leftSectionChromeH))
                : stackedFixedH + regNatural + availNatural + queueNatural;

            int minClientH = m.MinWindowHeight - chromeSizeDelta.Height;
            int maxClientH = maxWinH - chromeSizeDelta.Height;
            int targetClientH = preserveManualWindowSize
                ? Math.Max(minClientH, currentClientSize.Height)
                : Math.Max(minClientH, Math.Min(maxClientH, idealClientH));

            int regH = 0, availH = 0, queueH = 0;
            if (twoCol)
            {
                int leftBudget = Math.Max(0, targetClientH - leftFixedH);
                AllocateTwoHeights(m, regNatural, availNatural, regCollapsed, availCollapsed, leftBudget, out regH, out availH);
                int rightFixedH = headerAndStudioH + queueHeaderH + footerChromeH;
                int rightBudget = Math.Max(m.EmptySectionHeight, targetClientH - rightFixedH);
                queueH = queueCollapsed ? 0 : rightBudget;
            }
            else
            {
                int totalBudget = Math.Max(m.EmptySectionHeight, targetClientH - stackedFixedH);
                int leftShare = queueCollapsed ? totalBudget : (int)(totalBudget * 0.62);
                AllocateTwoHeights(m, regNatural, availNatural, regCollapsed, availCollapsed, leftShare, out regH, out availH);
                queueH = queueCollapsed ? 0 : Math.Max(m.EmptySectionHeight, totalBudget - (regH + availH));
            }

            return new AdaptiveLayoutPlan
            {
                ClientWidth = targetClientW,
                ClientHeight = targetClientH,
                TargetWindowWidth = Math.Min(maxWinW, targetClientW + chromeSizeDelta.Width),
                TargetWindowHeight = Math.Min(maxWinH, targetClientH + chromeSizeDelta.Height),
                IsTwoColumn = twoCol,
                RegContainerHeight = regH,
                AvailContainerHeight = availH,
                QueueContainerHeight = queueH,
                NeedRegScroll = !regCollapsed && regCount > 0 && regNatural > regH,
                NeedAvailScroll = !availCollapsed && availCount > 0 && availNatural > availH,
                NeedQueueScroll = !queueCollapsed && queueCount > 0 && queueNatural > queueH
            };
        }

        public static int ComputeSectionNaturalHeight(UiLayoutMetrics m, int count)
        {
            if (count <= 0) return m.EmptySectionHeight;
            return (m.CardPad * 2) + ComputeContentHeight(m, count);
        }

        public static int ComputeQueueNaturalHeight(UiLayoutMetrics m, int count)
        {
            if (count <= 0) return m.EmptySectionHeight;
            return (count * m.QueueRowHeight) + m.Px(4);
        }

        public static int ComputeContentHeight(UiLayoutMetrics m, int count)
        {
            if (count <= 0) return 0;
            return (count * m.CardHeight) + ((count - 1) * m.CardGap);
        }

        private static void AllocateTwoHeights(
            UiLayoutMetrics m, int regNatural, int availNatural, bool regCol, bool availCol,
            int budget, out int regHeight, out int availHeight)
        {
            if (regCol && availCol) { regHeight = 0; availHeight = 0; return; }
            if (regCol) { regHeight = 0; availHeight = Math.Max(m.EmptySectionHeight, budget); return; }
            if (availCol) { availHeight = 0; regHeight = Math.Max(m.EmptySectionHeight, budget); return; }

            if (regNatural + availNatural <= budget)
            {
                int extra = budget - (regNatural + availNatural);
                regHeight = regNatural + (extra / 2);
                availHeight = availNatural + (extra - (extra / 2));
                return;
            }
            int half = budget / 2;
            if (regNatural <= half) { regHeight = regNatural; availHeight = Math.Max(m.EmptySectionHeight, budget - regHeight); return; }
            if (availNatural <= half) { availHeight = availNatural; regHeight = Math.Max(m.EmptySectionHeight, budget - availHeight); return; }
            regHeight = half;
            availHeight = budget - half;
        }
    }
}
