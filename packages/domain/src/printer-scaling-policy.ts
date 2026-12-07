import {
  MIN_PRINT_SCALING_AGENT_VERSION,
  PrintableMarginsMm,
  PrintOrientation,
  PrintScaling,
} from '@snapprint/contracts';
import { getPrintableAreaMm } from './print-geometry.js';

export function compareSemver(a: string | undefined, b: string): number {
  const parse = (v?: string) =>
    (v ?? '')
      .trim()
      .replace(/^v/i, '')
      .split('-')[0]!
      .split('.')
      .map((n) => parseInt(n, 10) || 0);
  const pa = parse(a);
  const pb = parse(b);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const da = pa[i] ?? 0;
    const db = pb[i] ?? 0;
    if (da > db) return 1;
    if (da < db) return -1;
  }
  return 0;
}

export function isAgentVersionAtLeast(
  version: string | undefined,
  minVersion: string = MIN_PRINT_SCALING_AGENT_VERSION
): boolean {
  if (!version || !version.trim()) return false;
  return compareSemver(version, minVersion) >= 0;
}

export function isPrinterAgentCompatibleForScaling(
  agentVersion: string | undefined,
  needsAdvancedScaling: boolean,
  minVersion: string = MIN_PRINT_SCALING_AGENT_VERSION
): boolean {
  if (!needsAdvancedScaling) return true;
  if (!agentVersion || !agentVersion.trim()) return true;
  return isAgentVersionAtLeast(agentVersion, minVersion);
}

export function jobRequiresAdvancedScalingAgent(job: {
  scaling?: PrintScaling;
  orientation?: PrintOrientation;
  isPrecomposedOutput?: boolean;
}): boolean {
  if (job.isPrecomposedOutput === true) return true;
  if (job.scaling === 'actual_size' || job.scaling === 'shrink_to_fit') return true;
  if (job.orientation === 'landscape') return true;
  return false;
}

export function mergeConservativeMarginsMm(
  marginsList: ReadonlyArray<PrintableMarginsMm | undefined>
): PrintableMarginsMm | undefined {
  const valid = marginsList.filter((m): m is PrintableMarginsMm => Boolean(m));
  if (valid.length === 0) return undefined;
  return {
    topMm: Math.max(...valid.map((m) => m.topMm)),
    rightMm: Math.max(...valid.map((m) => m.rightMm)),
    bottomMm: Math.max(...valid.map((m) => m.bottomMm)),
    leftMm: Math.max(...valid.map((m) => m.leftMm)),
  };
}

export function fitsWithinPrintableBoundsMm(input: {
  contentWidthMm: number;
  contentHeightMm: number;
  basePaperWidthMm: number;
  basePaperHeightMm: number;
  orientation: PrintOrientation;
  margins?: PrintableMarginsMm;
}): boolean {
  if (!input.margins) return true;
  const resolved =
    input.orientation === 'auto'
      ? input.contentWidthMm > input.contentHeightMm
        ? 'landscape'
        : 'portrait'
      : input.orientation;
  const area = getPrintableAreaMm(
    input.basePaperWidthMm,
    input.basePaperHeightMm,
    resolved,
    input.margins
  );
  const eps = 0.05;
  return (
    input.contentWidthMm <= area.printableWidthMm + eps &&
    input.contentHeightMm <= area.printableHeightMm + eps
  );
}
