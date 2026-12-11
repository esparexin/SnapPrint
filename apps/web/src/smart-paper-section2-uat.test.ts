import React from 'react';
// @ts-expect-error -- @types/react-dom is not installed in @snapprint/web
import { renderToStaticMarkup as untypedRenderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { PrintPreviewSurface } from '../app/components/print-preview-surface';
import { SmartPaperInCanvasAddBox } from '../app/s/[slug]/smart-paper-canvas-add';
import { SmartPaperEditorActions } from '../app/s/[slug]/smart-paper-editor-actions';
import { SmartPaperPlacementControls } from '../app/s/[slug]/smart-paper-placement-controls';
import { SmartPaperPlacementTile } from '../app/s/[slug]/smart-paper-placement-tile';

const render = untypedRenderToStaticMarkup as (el: React.ReactElement) => string;

describe('Smart Paper Section 2 UI defects', () => {
  it('shows upload progress & disabled lock inside placeholder, dims during drag, and enforces B&W grayscale', () => {
    const uploadingBox = render(
      React.createElement(SmartPaperInCanvasAddBox, {
        style: { left: '5%', top: '30%', width: '90%', height: '40%' },
        isUploading: true,
        uploadingLabel: 'Uploading scan.png...',
        isGestureActive: true,
        onAdd: vi.fn(),
        onDismiss: vi.fn(),
      })
    );
    expect(uploadingBox).toContain('disabled=""');
    expect(uploadingBox).toContain('sf-canvas-add-progress');
    expect(uploadingBox).toContain('Uploading scan.png...');
    expect(uploadingBox).toContain('sf-canvas-add-wrap--dim');
    expect(uploadingBox).not.toContain('sf-canvas-add-dismiss');

    const noop = vi.fn();
    const tileProps = {
      placement: {
        assetId: 'asset_a_1234567890',
        pageNumber: 1,
        sourceCopyNumber: 1,
        sheetNumber: 1,
        side: 'front' as const,
        xMm: 10,
        yMm: 10,
        widthMm: 90,
        heightMm: 60,
        rotationDegrees: 0 as const,
      },
      filename: 'a.jpg',
      imgSrc: '/a.jpg',
      paperWidthMm: 210,
      paperHeightMm: 297,
      isSelected: true,
      compactResize: false,
      onSelect: noop,
      onUpdate: noop,
      onTilePointerDown: noop,
      onResizePointerDown: noop,
    };
    expect(
      render(React.createElement(SmartPaperPlacementTile, { ...tileProps, isGrayscale: true }))
    ).toContain('grayscale(100%)');
    expect(
      render(React.createElement(SmartPaperPlacementTile, { ...tileProps, isGrayscale: false }))
    ).toContain('filter:none');

    const preview = render(
      React.createElement(PrintPreviewSurface, {
        blob: null,
        blobUrl: 'blob:http://localhost:3000/img-1',
        mimeType: 'image/png',
        filename: 'a.png',
        pageCount: 1,
        config: {
          assetId: 'asset_a_1234567890',
          paperSize: 'A4',
          colorMode: 'black_and_white',
          sides: 'single_sided',
          orientation: 'portrait',
          scaling: 'fit_to_page',
          pageSelection: 'all',
          copies: 1,
        },
        loading: false,
        error: null,
        onRetry: noop,
      })
    );
    expect(preview).toContain('sf-preview-scroll--single');
    expect(preview).toContain('--sf-preview-sheet-h');
    expect(preview).not.toContain('sf-preview-toolbar');

    const controlsHtml = render(
      React.createElement(SmartPaperPlacementControls, {
        selection: { p: tileProps.placement, index: 0 },
        isDuplex: false,
        canRemove: true,
        paper: { widthMm: 210, heightMm: 297 },
        onRotatePointerDown: noop,
        onUpdate: noop,
        onRemove: noop,
      })
    );
    expect(controlsHtml).toContain('aria-label="Rotate image"');
    expect(controlsHtml).toContain('aria-label="Remove image from sheet"');
    expect(controlsHtml).not.toContain('Crop');

    const normalFooter = render(
      React.createElement(SmartPaperEditorActions, {
        confirmExitOpen: false,
        isValid: true,
        onCrop: noop,
        onContinueEditing: noop,
        onDiscardExit: noop,
        onSave: noop,
        onCancel: noop,
      })
    );
    expect(normalFooter.match(/Save &amp; Continue/g)?.length).toBe(1);
    expect(normalFooter).toContain('sf-adjust-btn sf-adjust-btn--outline');
    expect(normalFooter).toContain('>Crop<');
    expect(normalFooter).toContain('Cancel');
    expect(normalFooter).not.toContain('Continue Editing');

    const confirmFooter = render(
      React.createElement(SmartPaperEditorActions, {
        confirmExitOpen: true,
        isValid: true,
        onContinueEditing: noop,
        onDiscardExit: noop,
        onSave: noop,
        onCancel: noop,
      })
    );
    expect(confirmFooter.match(/Save &amp; Continue/g)?.length).toBe(1);
    expect(confirmFooter).toContain('Continue Editing');
    expect(confirmFooter).toContain('Discard &amp; Exit');
    expect(confirmFooter).not.toContain('Cancel');
    expect(confirmFooter).not.toContain('sf-confirm-exit-box');

    const croppedTile = render(
      React.createElement(SmartPaperPlacementTile, {
        ...tileProps,
        placement: {
          ...tileProps.placement,
          crop: { xRatio: 0.1, yRatio: 0.1, widthRatio: 0.5, heightRatio: 0.8 },
        },
      })
    );
    expect(croppedTile).toContain('max-width:none');
    expect(croppedTile).toContain('max-height:none');
    expect(croppedTile.match(/role="slider"/g)).toHaveLength(3);
    const compactTile = render(
      React.createElement(SmartPaperPlacementTile, { ...tileProps, compactResize: true })
    );
    expect(compactTile.match(/role="slider"/g)).toHaveLength(1);
    expect(compactTile).toContain('Resize from bottom-right corner');
  });
});
