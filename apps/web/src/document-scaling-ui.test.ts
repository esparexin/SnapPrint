import { describe, expect, it } from 'vitest';
import { DocumentPrintConfig, StudioPublicCapabilities } from '@snapprint/contracts';
import { reconcileConfigWithScaling } from '../app/s/[slug]/document-options-helpers';
import { buildSmartPaperLayout } from '../app/s/[slug]/smart-paper-layout-builder';

const baseConfig: DocumentPrintConfig = {
  assetId: 'asset_1234567890123456',
  paperSize: 'A4',
  colorMode: 'black_and_white',
  sides: 'single_sided',
  orientation: 'auto',
  scaling: 'actual_size',
  pageSelection: 'all',
  copies: 1,
};

describe('Storefront scaling gating & Smart Paper auto orientation/margins', () => {
  it('resets strict scaling when agent lacks advanced scaling or image lacks reliable DPI', () => {
    const legacyCaps: StudioPublicCapabilities = {
      supportsDuplex: false,
      supportedDuplexSizes: [],
      supportsColor: false,
      supportedPaperSizes: ['A4'],
      supportsAdvancedScaling: false,
    };
    expect(reconcileConfigWithScaling(baseConfig, 'A4', true, true, legacyCaps)?.scaling).toBe(
      'fit_to_page'
    );

    const modernCaps: StudioPublicCapabilities = { ...legacyCaps, supportsAdvancedScaling: true };
    expect(reconcileConfigWithScaling(baseConfig, 'A4', true, false, modernCaps)?.scaling).toBe(
      'fit_to_page'
    );
    expect(reconcileConfigWithScaling(baseConfig, 'A4', true, true, modernCaps)).toBeNull();
  });

  it('resolves auto orientation from document aspect ratio and respects printable margins', () => {
    const layout = buildSmartPaperLayout([baseConfig], { [baseConfig.assetId]: 1 }, [], {
      aspectRatiosByAsset: new Map([[baseConfig.assetId, 1.5]]),
      printableMarginsByPaperSize: new Map([
        ['A4', { leftMm: 4, topMm: 5, rightMm: 6, bottomMm: 7 }],
      ]),
    });
    expect(layout.paperWidthMm).toBe(297);
    expect(layout.paperHeightMm).toBe(210);
    // Landscape clockwise margins: leftMm = bottomMm (7), topMm = leftMm (4)
    expect(layout.placements[0]!.xMm).toBe(7);
    expect(layout.placements[0]!.yMm).toBe(4);
  });
});
