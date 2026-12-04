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
        public int RegContainerHeight { get; set; }
        public int AvailContainerHeight { get; set; }
        public bool NeedRegScroll { get; set; }
        public bool NeedAvailScroll { get; set; }
    }

    public static class AdaptiveLayoutCalculator
    {
        public static AdaptiveLayoutPlan Compute(
            UiLayoutMetrics m,
            int regCount,
            int availCount,
            Size currentClientSize,
            Size chromeSizeDelta,
            Rectangle workingArea,
            bool preserveManualWindowSize)
        {
            int regNatural = ComputeSectionNaturalHeight(m, regCount);
            int availNatural = ComputeSectionNaturalHeight(m, availCount);

            int fixedChromeHeight = m.HeaderHeight + m.SectionGap +
                m.StudioHeight + m.SectionGap +
                m.SectionHeaderHeight +
                m.SectionGap + m.SectionHeaderHeight +
                m.SectionGap + m.FeedbackHeight +
                m.SectionGap + m.FooterHeight +
                m.Px(12);

            int maxWinH = Math.Max(m.MinWindowHeight, (int)(workingArea.Height * 0.86));
            int maxWinW = Math.Max(m.MinWindowWidth, workingArea.Width - m.Px(24));

            int targetClientW = preserveManualWindowSize
                ? Math.Max(m.MinWindowWidth - chromeSizeDelta.Width, currentClientSize.Width)
                : Math.Min(m.DefaultWindowWidth, maxWinW) - chromeSizeDelta.Width;

            int targetClientH;
            if (preserveManualWindowSize)
            {
                targetClientH = Math.Max(m.MinWindowHeight - chromeSizeDelta.Height, currentClientSize.Height);
            }
            else
            {
                int idealClientH = fixedChromeHeight + regNatural + availNatural;
                int minClientH = m.MinWindowHeight - chromeSizeDelta.Height;
                int maxClientH = maxWinH - chromeSizeDelta.Height;
                targetClientH = Math.Max(minClientH, Math.Min(maxClientH, idealClientH));
            }

            int listBudget = Math.Max(m.EmptySectionHeight * 2, targetClientH - fixedChromeHeight);
            int regH, availH;
            AllocateSectionHeights(m, regNatural, availNatural, listBudget, out regH, out availH);

            return new AdaptiveLayoutPlan
            {
                ClientWidth = targetClientW,
                ClientHeight = targetClientH,
                TargetWindowWidth = Math.Min(maxWinW, targetClientW + chromeSizeDelta.Width),
                TargetWindowHeight = Math.Min(maxWinH, targetClientH + chromeSizeDelta.Height),
                RegContainerHeight = regH,
                AvailContainerHeight = availH,
                NeedRegScroll = regCount > 0 && regNatural > regH,
                NeedAvailScroll = availCount > 0 && availNatural > availH
            };
        }

        public static int ComputeSectionNaturalHeight(UiLayoutMetrics m, int count)
        {
            if (count <= 0) return m.EmptySectionHeight;
            return (m.CardPad * 2) + m.Px(2) + ComputeContentHeight(m, count);
        }

        public static int ComputeContentHeight(UiLayoutMetrics m, int count)
        {
            if (count <= 0) return 0;
            return (count * m.CardHeight) + ((count - 1) * m.CardGap);
        }

        private static void AllocateSectionHeights(
            UiLayoutMetrics m,
            int regNatural,
            int availNatural,
            int budget,
            out int regHeight,
            out int availHeight)
        {
            if (regNatural + availNatural <= budget)
            {
                int extra = budget - (regNatural + availNatural);
                int extraReg = extra / 2;
                regHeight = regNatural + extraReg;
                availHeight = availNatural + (extra - extraReg);
                return;
            }

            int half = budget / 2;
            if (regNatural <= half)
            {
                regHeight = regNatural;
                availHeight = Math.Max(m.EmptySectionHeight, budget - regHeight);
                return;
            }
            if (availNatural <= half)
            {
                availHeight = availNatural;
                regHeight = Math.Max(m.EmptySectionHeight, budget - availHeight);
                return;
            }

            regHeight = half;
            availHeight = budget - half;
        }
    }
}
