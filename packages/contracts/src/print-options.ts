import { z } from 'zod';

export const StandardPaperSizes = [
  'A4',
  'A3',
  'A5',
  'A6',
  'legal',
  'letter',
  '4x6',
  '5x7',
] as const;
export const PaperSizes = StandardPaperSizes;
export const PaperSizeSchema = z.union([
  z.enum(StandardPaperSizes),
  z.string().regex(/^cps_[a-zA-Z0-9_-]{3,50}$/, {
    message: 'Custom paper size ID must follow format cps_*',
  }),
]);
export type PaperSize = z.infer<typeof PaperSizeSchema>;

export const StandardPaperSizeDefinitionSchema = z.object({
  id: z.string(),
  name: z.string(),
  widthMm: z.number(),
  heightMm: z.number(),
  widthIn: z.number(),
  heightIn: z.number(),
});
export type StandardPaperSizeDefinition = z.infer<typeof StandardPaperSizeDefinitionSchema>;

export const STANDARD_PAPER_CATALOGUE: readonly StandardPaperSizeDefinition[] = Object.freeze([
  { id: 'A4', name: 'A4 Document', widthMm: 210, heightMm: 297, widthIn: 8.27, heightIn: 11.69 },
  {
    id: 'A3',
    name: 'A3 Ledger/Plan',
    widthMm: 297,
    heightMm: 420,
    widthIn: 11.69,
    heightIn: 16.54,
  },
  { id: 'A5', name: 'A5 Booklet', widthMm: 148, heightMm: 210, widthIn: 5.83, heightIn: 8.27 },
  { id: 'A6', name: 'A6 Postcard', widthMm: 105, heightMm: 148, widthIn: 4.13, heightIn: 5.83 },
  {
    id: 'letter',
    name: 'Letter Standard',
    widthMm: 215.9,
    heightMm: 279.4,
    widthIn: 8.5,
    heightIn: 11.0,
  },
  {
    id: 'legal',
    name: 'Legal Document',
    widthMm: 215.9,
    heightMm: 355.6,
    widthIn: 8.5,
    heightIn: 14.0,
  },
  { id: '4x6', name: '4 × 6″ Photo', widthMm: 101.6, heightMm: 152.4, widthIn: 4.0, heightIn: 6.0 },
  { id: '5x7', name: '5 × 7″ Photo', widthMm: 127.0, heightMm: 177.8, widthIn: 5.0, heightIn: 7.0 },
]);

export const CustomPaperUnitSchema = z.enum(['mm', 'cm', 'in']);
export type CustomPaperUnit = z.infer<typeof CustomPaperUnitSchema>;

export const ColorModes = ['black_and_white', 'color'] as const;
export const ColorModeSchema = z.enum(ColorModes);
export type ColorMode = z.infer<typeof ColorModeSchema>;

export const PrintSides = ['single_sided', 'double_sided'] as const;
export const PrintSidesSchema = z.enum(PrintSides);
export type PrintSides = z.infer<typeof PrintSidesSchema>;

export const PrintOrientations = ['portrait', 'landscape', 'auto'] as const;
export const PrintOrientationSchema = z.enum(PrintOrientations);
export type PrintOrientation = z.infer<typeof PrintOrientationSchema>;

export const PrintScalings = ['fit_to_page', 'shrink_to_fit', 'actual_size'] as const;
export const PrintScalingSchema = z.enum(PrintScalings);
export type PrintScaling = z.infer<typeof PrintScalingSchema>;

export const PagesPerSheetOptions = [1, 2, 3, 4] as const;
export const PagesPerSheetSchema = z.union([
  z.literal(1),
  z.literal(2),
  z.literal(3),
  z.literal(4),
]);
export type PagesPerSheet = z.infer<typeof PagesPerSheetSchema>;

export const PrintableMarginsMmSchema = z.object({
  topMm: z.number().min(0).max(100),
  rightMm: z.number().min(0).max(100),
  bottomMm: z.number().min(0).max(100),
  leftMm: z.number().min(0).max(100),
});
export type PrintableMarginsMm = z.infer<typeof PrintableMarginsMmSchema>;

export const MIN_PRINT_SCALING_AGENT_VERSION = '0.2.8';

export const PricingTierBreakdownSchema = z.object({
  paperSize: PaperSizeSchema,
  paperSizeLabel: z.string().optional(),
  colorMode: ColorModeSchema,
  sides: PrintSidesSchema,
  totalUnits: z.number().int().positive(),
  firstPrintUnitMinor: z.number().int().nonnegative(),
  regularUnitMinor: z.number().int().nonnegative(),
  additionalUnits: z.number().int().nonnegative(),
  additionalSubtotalMinor: z.number().int().nonnegative(),
  tierSubtotalMinor: z.number().int().nonnegative(),
  hasFirstPrintPricing: z.boolean(),
});
export type PricingTierBreakdown = z.infer<typeof PricingTierBreakdownSchema>;
