import { describe, expect, it } from 'vitest';
import { DocumentPrintConfig, StudioPublicCapabilities } from '@snapprint/contracts';
import { reconcileConfigWithScaling } from '../app/s/[slug]/document-options-helpers';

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

describe('Storefront print scaling gating', () => {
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

    const shrinkCfg: DocumentPrintConfig = { ...baseConfig, scaling: 'shrink_to_fit' };
    expect(reconcileConfigWithScaling(shrinkCfg, 'A4', true, true, legacyCaps)?.scaling).toBe(
      'fit_to_page'
    );

    const modernCaps: StudioPublicCapabilities = { ...legacyCaps, supportsAdvancedScaling: true };
    expect(reconcileConfigWithScaling(baseConfig, 'A4', true, false, modernCaps)?.scaling).toBe(
      'fit_to_page'
    );
    expect(reconcileConfigWithScaling(baseConfig, 'A4', true, true, modernCaps)).toBeNull();
  });
});
