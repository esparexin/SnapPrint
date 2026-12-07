import { z } from 'zod';
import { ColorModeSchema, PaperSizeSchema, PrintSidesSchema } from './print-options.js';

export const PhysicalLengthUnitSchema = z.enum(['mm', 'cm', 'in']);
export type PhysicalLengthUnit = z.infer<typeof PhysicalLengthUnitSchema>;

const PositiveMillimetresSchema = z.number().positive().max(2000);

export const SmartPaperPlacementSchema = z.object({
  assetId: z.string().min(16).max(128),
  pageNumber: z.number().int().positive(),
  sourceCopyNumber: z.number().int().positive().default(1),
  sheetNumber: z.number().int().positive(),
  side: z.enum(['front', 'back']),
  xMm: z.number().nonnegative().max(2000),
  yMm: z.number().nonnegative().max(2000),
  widthMm: PositiveMillimetresSchema,
  heightMm: PositiveMillimetresSchema,
  rotationDegrees: z.union([z.literal(0), z.literal(90)]).default(0),
  dimensionsConfirmed: z.literal(true),
  groupId: z.string().min(1).max(64).optional(),
});
export type SmartPaperPlacement = z.infer<typeof SmartPaperPlacementSchema>;

export const SmartPaperSourceSchema = z.object({
  assetId: z.string().min(16).max(128),
  pageSelection: z.string().min(1).max(200),
  copies: z.number().int().min(1).max(100),
  groupId: z.string().min(1).max(64).optional(),
});
export type SmartPaperSource = z.infer<typeof SmartPaperSourceSchema>;

export const SmartPaperOutputGroupSchema = z.object({
  groupId: z.string().min(1).max(64),
  paperSize: PaperSizeSchema,
  paperWidthMm: PositiveMillimetresSchema,
  paperHeightMm: PositiveMillimetresSchema,
  colorMode: ColorModeSchema,
  sides: PrintSidesSchema,
  sourceAssetIds: z.array(z.string().min(16).max(128)).min(1).max(50),
});
export type SmartPaperOutputGroup = z.infer<typeof SmartPaperOutputGroupSchema>;

export const SmartPaperLayoutSchema = z.object({
  version: z.literal(1),
  paperSize: PaperSizeSchema,
  paperWidthMm: PositiveMillimetresSchema,
  paperHeightMm: PositiveMillimetresSchema,
  colorMode: ColorModeSchema,
  sides: PrintSidesSchema,
  copies: z.number().int().min(1).max(100).default(1),
  sources: z.array(SmartPaperSourceSchema).min(1).max(50),
  placements: z.array(SmartPaperPlacementSchema).min(1).max(1000),
  groups: z.array(SmartPaperOutputGroupSchema).min(1).max(50).optional(),
});
export type SmartPaperLayout = z.infer<typeof SmartPaperLayoutSchema>;

export const SmartPaperLayoutSnapshotSchema = z.object({
  layout: SmartPaperLayoutSchema,
  layoutHash: z.string().regex(/^[a-f0-9]{64}$/),
});
export type SmartPaperLayoutSnapshot = z.infer<typeof SmartPaperLayoutSnapshotSchema>;
