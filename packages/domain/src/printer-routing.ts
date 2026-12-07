import type {
  PaperSize,
  PrintableMarginsMm,
  PrinterPrintMode,
  PrinterRole,
  PrinterStatus,
  PrintOrientation,
  PrintScaling,
} from '@snapprint/contracts';
import {
  computeRoutingTierRank,
  doesPrinterAcceptColorMode,
  doesPrinterSupportDuplexForSize,
  isPrinterEligible,
} from './printer-eligibility.js';
import {
  isPrinterAgentCompatibleForScaling,
  jobRequiresAdvancedScalingAgent,
} from './printer-scaling-policy.js';
export { canRedeemPairingKey, generatePairingCode } from './agent-pairing.js';

export interface PrinterRoutingCandidate {
  id: string;
  name: string;
  role: PrinterRole;
  isColorSupported: boolean;
  printMode?: PrinterPrintMode;
  isEnabled?: boolean;
  isOsInstalled?: boolean;
  supportedPaperSizes: readonly PaperSize[];
  status: PrinterStatus;
  duplexSupport?: 'supported' | 'unsupported' | 'unknown';
  supportedDuplexSizes?: readonly PaperSize[];
  deviceId?: string;
  agentVersion?: string;
  printableMarginsMm?: PrintableMarginsMm;
}

export interface ResolvePrinterJobInput {
  colorMode: 'color' | 'bw';
  paperSize: PaperSize;
  sides?: 'single' | 'double' | 'single_sided' | 'double_sided';
  scaling?: PrintScaling;
  orientation?: PrintOrientation;
  isPrecomposedOutput?: boolean;
  printers: readonly PrinterRoutingCandidate[];
}

export interface PrinterRoutingResult {
  allowed: boolean;
  selectedPrinter?: PrinterRoutingCandidate;
  reason?:
    | 'NO_PRINTERS_CONFIGURED'
    | 'NO_ONLINE_PRINTERS'
    | 'NO_PAPER_SIZE_SUPPORT'
    | 'NO_DUPLEX_SUPPORT'
    | 'NO_COLOR_SUPPORT'
    | 'NO_BW_SUPPORT'
    | 'AGENT_UPDATE_REQUIRED';
}

export function resolvePrinterForJob(input: ResolvePrinterJobInput): PrinterRoutingResult {
  const { colorMode, paperSize, sides, scaling, orientation, isPrecomposedOutput, printers } =
    input;

  if (!printers || printers.length === 0) {
    return { allowed: false, reason: 'NO_PRINTERS_CONFIGURED' };
  }

  // 1. Only enabled, OS-installed, online or busy printers can accept queued jobs
  const availablePrinters = printers.filter(isPrinterEligible);
  if (availablePrinters.length === 0) {
    return { allowed: false, reason: 'NO_ONLINE_PRINTERS' };
  }

  // 2. Filter by paper size compatibility
  const paperCompatible = availablePrinters.filter((p) =>
    p.supportedPaperSizes.includes(paperSize)
  );
  if (paperCompatible.length === 0) {
    return { allowed: false, reason: 'NO_PAPER_SIZE_SUPPORT' };
  }

  // 3. Filter by color/B&W printMode permission and hardware support
  const modeCompatible = paperCompatible.filter((p) => doesPrinterAcceptColorMode(p, colorMode));
  if (modeCompatible.length === 0) {
    return {
      allowed: false,
      reason: colorMode === 'color' ? 'NO_COLOR_SUPPORT' : 'NO_BW_SUPPORT',
    };
  }

  // 4. Filter by duplex support if double-sided printing requested (fail-closed)
  const isDuplex = sides === 'double' || sides === 'double_sided';
  const candidates = isDuplex
    ? modeCompatible.filter((p) => doesPrinterSupportDuplexForSize(p, paperSize))
    : modeCompatible;

  if (isDuplex && candidates.length === 0) {
    return { allowed: false, reason: 'NO_DUPLEX_SUPPORT' };
  }

  // 5. Require compatible agent version for strict physical scaling or precomposed Smart Paper jobs
  const needsModernAgent = jobRequiresAdvancedScalingAgent({
    scaling,
    orientation,
    isPrecomposedOutput,
  });
  const agentCompatible = needsModernAgent
    ? candidates.filter((p) => isPrinterAgentCompatibleForScaling(p.agentVersion, true))
    : candidates;
  if (needsModernAgent && agentCompatible.length === 0) {
    return { allowed: false, reason: 'AGENT_UPDATE_REQUIRED' };
  }

  // 6. Sort deterministically: primary online -> primary busy -> backup online -> backup busy
  const sorted = [...agentCompatible].sort(
    (a, b) => computeRoutingTierRank(a, colorMode) - computeRoutingTierRank(b, colorMode)
  );
  return { allowed: true, selectedPrinter: sorted[0] };
}

export {
  createPrintJobsForOrder,
  hasRoutableOrderItem,
  type CreatePrintJobsResult,
  type GeneratedPrintJobDescriptor,
  type OrderForPrintRouting,
  type OrderItemForPrintRouting,
} from './order-print-routing.js';
