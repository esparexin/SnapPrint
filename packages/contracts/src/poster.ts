import { z } from 'zod';
import {
  CustomPaperUnitSchema,
  STANDARD_PAPER_CATALOGUE,
  StandardPaperSizeDefinitionSchema,
} from './print-options.js';

export const PLATFORM_BRANDING = Object.freeze({
  parentBrand: 'palnadu.dev',
  supportPhones: ['9030787819', '9032467009'] as const,
  supportPhonesDisplay: '9030787819 | 9032467009',
});

export const PosterPaperCategorySchema = z.enum([
  'iso_a',
  'iso_b',
  'jis',
  'ansi',
  'north_america',
  'photo',
  'sticker_label',
  'qr_stand',
  'custom',
]);
export type PosterPaperCategory = z.infer<typeof PosterPaperCategorySchema>;

export const PosterPaperDefinitionSchema = StandardPaperSizeDefinitionSchema.extend({
  category: PosterPaperCategorySchema,
  supportsLandscape: z.boolean().default(true),
});
export type PosterPaperDefinition = z.infer<typeof PosterPaperDefinitionSchema>;

export const PosterThemeIdSchema = z.enum([
  'royal_blue',
  'emerald_green',
  'premium_orange',
  'purple',
  'red',
  'classic_bw',
]);
export type PosterThemeId = z.infer<typeof PosterThemeIdSchema>;

export const PosterOrientationSchema = z.enum(['portrait', 'landscape']);
export type PosterOrientation = z.infer<typeof PosterOrientationSchema>;

export const PosterLanguageSchema = z.enum(['te']);
export type PosterLanguage = z.infer<typeof PosterLanguageSchema>;

export const PosterSheetTargetSchema = z.enum(['single', 'A4', 'A3', 'letter']);
export type PosterSheetTarget = z.infer<typeof PosterSheetTargetSchema>;

export const PosterCustomDimensionsSchema = z.object({
  width: z.number().finite().positive().max(2000),
  height: z.number().finite().positive().max(2000),
  unit: CustomPaperUnitSchema,
});
export type PosterCustomDimensions = z.infer<typeof PosterCustomDimensionsSchema>;

const MM_PER_INCH = 25.4;
const roundIn = (mm: number) => Math.round((mm / MM_PER_INCH) * 100) / 100;

function mmDef(
  id: string,
  name: string,
  category: PosterPaperCategory,
  widthMm: number,
  heightMm: number,
  supportsLandscape = true
): PosterPaperDefinition {
  return {
    id,
    name,
    category,
    widthMm,
    heightMm,
    widthIn: roundIn(widthMm),
    heightIn: roundIn(heightMm),
    supportsLandscape,
  };
}

function fromStandard(id: string, category: PosterPaperCategory): PosterPaperDefinition {
  const found = STANDARD_PAPER_CATALOGUE.find((item) => item.id === id);
  if (!found) {
    throw new Error(`Missing standard paper definition in STANDARD_PAPER_CATALOGUE: ${id}`);
  }
  return { ...found, category, supportsLandscape: true };
}

export const QR_STAND_PAPER_DEFINITIONS: readonly PosterPaperDefinition[] = Object.freeze([
  mmDef('qr_small', 'QR Stand Small (80 × 120 mm)', 'qr_stand', 80, 120),
  mmDef('qr_medium', 'QR Stand Medium (100 × 150 mm)', 'qr_stand', 100, 150),
  mmDef('qr_large', 'QR Stand Large (120 × 180 mm)', 'qr_stand', 120, 180),
]);

export const POSTER_PAPER_CATALOGUE: readonly PosterPaperDefinition[] = Object.freeze([
  // ISO A-series (A0-A10; A3-A6 derived from STANDARD_PAPER_CATALOGUE)
  mmDef('A0', 'A0 Poster', 'iso_a', 841, 1189),
  mmDef('A1', 'A1 Poster', 'iso_a', 594, 841),
  mmDef('A2', 'A2 Poster', 'iso_a', 420, 594),
  fromStandard('A3', 'iso_a'),
  fromStandard('A4', 'iso_a'),
  fromStandard('A5', 'iso_a'),
  fromStandard('A6', 'iso_a'),
  mmDef('A7', 'A7 Mini Card', 'iso_a', 74, 105),
  mmDef('A8', 'A8 Pocket Card', 'iso_a', 52, 74),
  mmDef('A9', 'A9 Micro Label', 'iso_a', 37, 52),
  mmDef('A10', 'A10 Stamp Label', 'iso_a', 26, 37),

  // ISO B-series (B0-B10)
  mmDef('B0', 'ISO B0', 'iso_b', 1000, 1414),
  mmDef('B1', 'ISO B1', 'iso_b', 707, 1000),
  mmDef('B2', 'ISO B2', 'iso_b', 500, 707),
  mmDef('B3', 'ISO B3', 'iso_b', 353, 500),
  mmDef('B4', 'ISO B4', 'iso_b', 250, 353),
  mmDef('B5', 'ISO B5', 'iso_b', 176, 250),
  mmDef('B6', 'ISO B6', 'iso_b', 125, 176),
  mmDef('B7', 'ISO B7', 'iso_b', 88, 125),
  mmDef('B8', 'ISO B8', 'iso_b', 62, 88),
  mmDef('B9', 'ISO B9', 'iso_b', 44, 62),
  mmDef('B10', 'ISO B10', 'iso_b', 31, 44),

  // JIS B-series (JIS B0-B10)
  mmDef('JIS_B0', 'JIS B0', 'jis', 1030, 1456),
  mmDef('JIS_B1', 'JIS B1', 'jis', 728, 1030),
  mmDef('JIS_B2', 'JIS B2', 'jis', 515, 728),
  mmDef('JIS_B3', 'JIS B3', 'jis', 364, 515),
  mmDef('JIS_B4', 'JIS B4', 'jis', 257, 364),
  mmDef('JIS_B5', 'JIS B5', 'jis', 182, 257),
  mmDef('JIS_B6', 'JIS B6', 'jis', 128, 182),
  mmDef('JIS_B7', 'JIS B7', 'jis', 91, 128),
  mmDef('JIS_B8', 'JIS B8', 'jis', 64, 91),
  mmDef('JIS_B9', 'JIS B9', 'jis', 45, 64),
  mmDef('JIS_B10', 'JIS B10', 'jis', 32, 45),

  // ANSI paper sizes (A-E)
  mmDef('ANSI_A', 'ANSI A (8.5 × 11″)', 'ansi', 215.9, 279.4),
  mmDef('ANSI_B', 'ANSI B (11 × 17″)', 'ansi', 279.4, 431.8),
  mmDef('ANSI_C', 'ANSI C (17 × 22″)', 'ansi', 431.8, 558.8),
  mmDef('ANSI_D', 'ANSI D (22 × 34″)', 'ansi', 558.8, 863.6),
  mmDef('ANSI_E', 'ANSI E (34 × 44″)', 'ansi', 863.6, 1117.6),

  // North American / Office (Letter & Legal derived from STANDARD_PAPER_CATALOGUE)
  fromStandard('letter', 'north_america'),
  fromStandard('legal', 'north_america'),
  mmDef('executive', 'Executive (7.25 × 10.5″)', 'north_america', 184.15, 266.7),
  mmDef('tabloid', 'Tabloid (11 × 17″)', 'north_america', 279.4, 431.8),

  // Photo paper sizes (4x6 & 5x7 derived from STANDARD_PAPER_CATALOGUE)
  fromStandard('4x6', 'photo'),
  fromStandard('5x7', 'photo'),
  mmDef('6x8', '6 × 8″ Photo', 'photo', 152.4, 203.2),
  mmDef('8x10', '8 × 10″ Photo', 'photo', 203.2, 254.0),
  mmDef('8x12', '8 × 12″ Photo', 'photo', 203.2, 304.8),
  mmDef('12x18', '12 × 18″ Photo Poster', 'photo', 304.8, 457.2),

  // Sticker & label sizes
  mmDef('sticker_50x50', '50 × 50 mm Square Sticker', 'sticker_label', 50, 50, false),
  mmDef('sticker_75x75', '75 × 75 mm Counter Sticker', 'sticker_label', 75, 75, false),
  mmDef('sticker_100x100', '100 × 100 mm Square Label', 'sticker_label', 100, 100, false),
  mmDef('label_75x100', '75 × 100 mm Counter Label', 'sticker_label', 75, 100),
  mmDef('label_100x150', '100 × 150 mm Thermal/Counter Label', 'sticker_label', 100, 150),

  // Existing QR stand dimensions
  ...QR_STAND_PAPER_DEFINITIONS,
]);

export const POSTER_PAPER_CATEGORIES_ORDER: readonly Exclude<PosterPaperCategory, 'custom'>[] = [
  'iso_a',
  'iso_b',
  'jis',
  'ansi',
  'north_america',
  'photo',
  'sticker_label',
  'qr_stand',
];

export const POSTER_PAPER_CATEGORY_LABELS: Readonly<Record<PosterPaperCategory, string>> =
  Object.freeze({
    iso_a: 'ISO A-Series',
    iso_b: 'ISO B-Series',
    jis: 'JIS B-Series',
    ansi: 'ANSI Engineering',
    north_america: 'North America / Office',
    photo: 'Photo Paper',
    sticker_label: 'Stickers & Labels',
    qr_stand: 'QR Counter Stands',
    custom: 'Custom Dimensions',
  });
