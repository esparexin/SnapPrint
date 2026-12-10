import type {
  CustomerSessionResponse,
  PublicPaymentSettings,
  StudioPrintRatesContract,
  StudioPublicCapabilities,
} from '@snapprint/contracts';

export interface DocumentPrintWorkflowProps {
  slug: string;
  studioName: string;
  contactPhone?: string;
  sessionId?: string;
  token?: string;
  isNewSession?: boolean;
  payment?: PublicPaymentSettings;
  isAcceptingOrders?: boolean;
  printRates?: StudioPrintRatesContract;
  capabilities?: StudioPublicCapabilities;
  onSessionCreated?: (session: CustomerSessionResponse) => void;
  onRotateSession?: () => Promise<CustomerSessionResponse | null> | void;
}
