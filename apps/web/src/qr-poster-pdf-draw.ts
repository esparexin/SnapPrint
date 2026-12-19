import { PDFFont, PDFImage, PDFPage, rgb } from 'pdf-lib';
import { POSTER_TELUGU_CONTENT, PosterLayoutModel, PosterTheme } from '@snapprint/domain';
import {
  drawCenteredVectorLines,
  drawVectorQr,
  hexToRgb,
  mmToPt,
} from './qr-poster-pdf-primitives';

export { mmToPt } from './qr-poster-pdf-primitives';

export interface PosterTileImages {
  shopImg: PDFImage | null;
  headlineImg: PDFImage | null;
  subheadlineImg: PDFImage | null;
  scanImg: PDFImage | null;
  formatsImg: PDFImage | null;
}

export function drawPosterTile(input: {
  page: PDFPage;
  sheetHPt: number;
  tx: number;
  ty: number;
  model: PosterLayoutModel;
  theme: PosterTheme;
  canonicalUrl: string;
  shopIsAscii: boolean;
  isTiled: boolean;
  fontBold: PDFFont;
  fontRegular: PDFFont;
  images: PosterTileImages;
}) {
  const { page, sheetHPt, tx, ty, model, theme, canonicalUrl, shopIsAscii, isTiled } = input;
  const { fontBold, fontRegular, images } = input;
  const toPdfY = (yTopMm: number, hMm: number) => sheetHPt - mmToPt(ty + yTopMm + hMm);
  const drawImg = (img: PDFImage | null, x: number, y: number, w: number, h: number) => {
    if (img) {
      page.drawImage(img, {
        x: mmToPt(tx + x),
        y: toPdfY(y, h),
        width: mmToPt(w),
        height: mmToPt(h),
      });
    }
  };

  if (isTiled) {
    page.drawRectangle({
      x: mmToPt(tx),
      y: toPdfY(0, model.sheetHeightMm),
      width: mmToPt(model.sheetWidthMm),
      height: mmToPt(model.sheetHeightMm),
      borderColor: hexToRgb('#94a3b8'),
      borderWidth: 0.4,
      borderDashArray: [3, 2],
    });
  }

  page.drawRectangle({
    x: mmToPt(tx + model.headerRect.xMm),
    y: toPdfY(model.headerRect.yMm, model.headerRect.heightMm),
    width: mmToPt(model.headerRect.widthMm),
    height: mmToPt(model.headerRect.heightMm),
    color: hexToRgb(theme.headerBg),
  });

  if (shopIsAscii) {
    drawCenteredVectorLines(page, model.shopNameLines, fontBold, theme.headerText, {
      xPt: mmToPt(tx + model.paddingMm),
      yPt: toPdfY(model.headerRect.yMm, model.headerRect.heightMm),
      wPt: mmToPt(model.headerRect.widthMm - model.paddingMm * 2),
      hPt: mmToPt(model.headerRect.heightMm),
      fontPt: mmToPt(model.shopNameFontMm),
      lineHeight: 1.18,
    });
  } else {
    const hMm = model.headerRect.heightMm * 0.85;
    drawImg(
      images.shopImg,
      model.paddingMm,
      model.headerRect.yMm + (model.headerRect.heightMm - hMm) / 2,
      model.headerRect.widthMm - model.paddingMm * 2,
      hMm
    );
  }

  const pitch = model.pitchRect;
  drawImg(images.headlineImg, pitch.xMm, pitch.yMm, pitch.widthMm, pitch.heightMm * 0.56);
  drawImg(
    images.subheadlineImg,
    pitch.xMm,
    pitch.yMm + pitch.heightMm * 0.58,
    pitch.widthMm,
    pitch.heightMm * 0.4
  );

  page.drawRectangle({
    x: mmToPt(tx + model.qrBoxRect.xMm),
    y: toPdfY(model.qrBoxRect.yMm, model.qrBoxRect.heightMm),
    width: mmToPt(model.qrBoxRect.widthMm),
    height: mmToPt(model.qrBoxRect.heightMm),
    color: rgb(1, 1, 1),
    borderColor: hexToRgb(theme.borderColor),
    borderWidth: 0.6,
  });

  const qrOffset = (model.qrBoxRect.widthMm - model.qrSizeMm) / 2;
  drawVectorQr(
    page,
    canonicalUrl,
    mmToPt(tx + model.qrBoxRect.xMm + qrOffset),
    toPdfY(model.qrBoxRect.yMm + qrOffset, model.qrSizeMm),
    mmToPt(model.qrSizeMm)
  );

  const scan = model.scanRect;
  page.drawRectangle({
    x: mmToPt(tx + scan.xMm),
    y: toPdfY(scan.yMm, scan.heightMm),
    width: mmToPt(scan.widthMm),
    height: mmToPt(scan.heightMm),
    color: hexToRgb(theme.scanBg),
    borderColor: hexToRgb(theme.scanBorder),
    borderWidth: 0.6,
  });

  const scanW = scan.widthMm - model.paddingMm;
  const scanX = scan.xMm + model.paddingMm * 0.5;
  drawImg(images.scanImg, scanX, scan.yMm + scan.heightMm * 0.05, scanW, scan.heightMm * 0.52);
  drawImg(images.formatsImg, scanX, scan.yMm + scan.heightMm * 0.55, scanW, scan.heightMm * 0.4);

  const foot = model.footerRect;
  page.drawRectangle({
    x: mmToPt(tx + foot.xMm),
    y: toPdfY(foot.yMm, foot.heightMm),
    width: mmToPt(foot.widthMm),
    height: mmToPt(foot.heightMm),
    color: hexToRgb(theme.footerBg),
  });

  drawCenteredVectorLines(
    page,
    [`${POSTER_TELUGU_CONTENT.footerBrandPrefix}${POSTER_TELUGU_CONTENT.footerBrandName}`],
    fontBold,
    theme.footerText,
    {
      xPt: mmToPt(tx + model.paddingMm),
      yPt: toPdfY(foot.yMm + foot.heightMm * 0.1, foot.heightMm * 0.42),
      wPt: mmToPt(foot.widthMm - model.paddingMm * 2),
      hPt: mmToPt(foot.heightMm * 0.42),
      fontPt: mmToPt(model.footerBrandFontMm),
    }
  );
  drawCenteredVectorLines(
    page,
    [POSTER_TELUGU_CONTENT.supportContact],
    fontRegular,
    theme.footerMuted,
    {
      xPt: mmToPt(tx + model.paddingMm),
      yPt: toPdfY(foot.yMm + foot.heightMm * 0.52, foot.heightMm * 0.38),
      wPt: mmToPt(foot.widthMm - model.paddingMm * 2),
      hPt: mmToPt(foot.heightMm * 0.38),
      fontPt: mmToPt(model.supportFontMm),
    }
  );

  if (!isTiled) {
    page.drawRectangle({
      x: mmToPt(tx),
      y: toPdfY(0, model.sheetHeightMm),
      width: mmToPt(model.sheetWidthMm),
      height: mmToPt(model.sheetHeightMm),
      borderColor: hexToRgb(theme.borderColor),
      borderWidth: 0.75,
    });
  }
}
