import { describe, expect, it } from 'vitest';
import {
  PublicStudioSchema,
  StudioIdSchema,
  StudioNameSchema,
  StudioSchema,
  StudioSettingsSchema,
  StudioSlugSchema,
} from './tenant.js';

describe('Tenant Contracts', () => {
  it('validates valid studio ids', () => {
    expect(StudioIdSchema.safeParse('studio_123').success).toBe(true);
    expect(StudioIdSchema.safeParse('std-koramangala-01').success).toBe(true);
  });

  it('rejects invalid studio ids', () => {
    expect(StudioIdSchema.safeParse('st').success).toBe(false); // too short
    expect(StudioIdSchema.safeParse('STUDIO_CAPS').success).toBe(false); // uppercase
    expect(StudioIdSchema.safeParse('studio@123').success).toBe(false); // special char
  });

  it('validates and trims studio names', () => {
    expect(StudioNameSchema.parse('  Photo Studio  ')).toBe('Photo Studio');
    expect(StudioNameSchema.safeParse('').success).toBe(false);
    expect(StudioNameSchema.safeParse('   ').success).toBe(false);
    expect(StudioNameSchema.safeParse('A'.repeat(121)).success).toBe(false);
  });

  it('validates studio slug constraints', () => {
    expect(StudioSlugSchema.safeParse('koramangala-xerox-01').success).toBe(true);
    expect(StudioSlugSchema.safeParse('ab').success).toBe(false); // too short (<3)
    expect(StudioSlugSchema.safeParse('a'.repeat(65)).success).toBe(false); // too long (>64)
    expect(StudioSlugSchema.safeParse('Invalid_Slug!').success).toBe(false);
    expect(StudioSlugSchema.safeParse('Studio-Caps').success).toBe(false);
  });

  it('validates studio settings with active printers default and custom allowance', () => {
    const settings = StudioSettingsSchema.parse({});
    expect(settings.maxActivePrinters).toBeUndefined();
    expect(settings.currency).toBe('INR');

    // allows multiple active printers without artificial max 2 lock
    expect(StudioSettingsSchema.safeParse({ maxActivePrinters: 10 }).success).toBe(true);
  });

  it('validates complete studio record', () => {
    const now = new Date().toISOString();
    const studio = {
      id: 'studio_abc',
      slug: 'studio-abc',
      name: 'ABC Photo Prints',
      status: 'active',
      settings: {
        currency: 'INR',
        maxActivePrinters: 2,
        autoApproveOrders: false,
      },
      createdAt: now,
      updatedAt: now,
    };
    expect(StudioSchema.safeParse(studio).success).toBe(true);
  });

  it('validates public studio contract without internal settings exposure', () => {
    const publicStudio = {
      id: 'studio_abc',
      slug: 'studio-abc',
      name: 'ABC Photo Prints',
      status: 'active',
      currency: 'INR',
      contactPhone: '+919876543210',
      contactEmail: 'contact@abc.in',
    };
    expect(PublicStudioSchema.safeParse(publicStudio).success).toBe(true);

    // Invalid slug with uppercase or special characters
    expect(PublicStudioSchema.safeParse({ ...publicStudio, slug: 'Invalid_Slug!' }).success).toBe(
      false
    );
  });

  it('validates studio print rates contract', () => {
    const validRates = {
      A4: {
        black_and_white: {
          singleSidedMinor: 250,
          doubleSidedMinor: 400,
          firstPrintSingleSidedMinor: 500,
          firstPrintDoubleSidedMinor: 700,
        },
        color: { singleSidedMinor: 1500, doubleSidedMinor: 2500 },
      },
    };
    const parsed = StudioSettingsSchema.safeParse({ printRates: validRates });
    expect(parsed.success).toBe(true);
    expect(parsed.data?.printRates?.A4?.black_and_white?.singleSidedMinor).toBe(250);
    expect(parsed.data?.printRates?.A4?.black_and_white?.firstPrintSingleSidedMinor).toBe(500);
  });

  it('enforces first print price floor >= regular price and non-nullability', () => {
    // Equal to regular and zero values are valid
    expect(
      StudioSettingsSchema.safeParse({
        printRates: {
          A4: {
            black_and_white: {
              singleSidedMinor: 0,
              doubleSidedMinor: 300,
              firstPrintSingleSidedMinor: 0,
              firstPrintDoubleSidedMinor: 300,
            },
          },
        },
      }).success
    ).toBe(true);

    // Lower than regular must fail
    expect(
      StudioSettingsSchema.safeParse({
        printRates: {
          A4: {
            black_and_white: {
              singleSidedMinor: 200,
              doubleSidedMinor: 400,
              firstPrintSingleSidedMinor: 150,
            },
          },
        },
      }).success
    ).toBe(false);

    expect(
      StudioSettingsSchema.safeParse({
        printRates: {
          A4: {
            black_and_white: {
              singleSidedMinor: 200,
              doubleSidedMinor: 400,
              firstPrintDoubleSidedMinor: 350,
            },
          },
        },
      }).success
    ).toBe(false);

    // Nullable values must be rejected
    expect(
      StudioSettingsSchema.safeParse({
        printRates: {
          A4: {
            black_and_white: {
              singleSidedMinor: 200,
              doubleSidedMinor: 400,
              firstPrintSingleSidedMinor: null,
            },
          },
        },
      }).success
    ).toBe(false);
  });
});
