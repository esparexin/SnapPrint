import type {
  CustomPaperSizeSummary,
  CustomerSessionResponse,
  DocumentPrintConfig,
  OrderRecord,
  PublicPaymentSettings,
  SmartPaperLayout,
  StudioPrintRatesContract,
  StudioPublicCapabilities,
} from '@snapprint/contracts';
import type { UploadedDocInfo } from './document-print-workflow-helpers';
import type { UploadItem } from './photo-item-card';
import type { DerivedWorkflowState } from './storefront-workflow-state';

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

export interface StorefrontStageActions {
  onSelectItem: (assetId: string) => void;
  onEditItemInConfigure: (assetId: string) => void;
  onCollapseConfigure?: () => void;
  onContinue: () => void;
  onBack: () => void;
  onRemoveAsset: (assetId: string) => void;
  onRetryUpload: (id: string) => void;
  onCancelUpload: (id: string) => void;
  onDeletePendingItem: (id: string) => void;
  onUpdateConfig: (assetId: string, updated: DocumentPrintConfig) => void;
  onEditImage: (assetId: string) => void;
  onOrderSubmitted: (order: OrderRecord, method?: 'cash' | 'online') => void;
}

export interface StorefrontStageViewsProps {
  slug: string;
  sessionId: string;
  token: string;
  docs: UploadedDocInfo[];
  items: UploadItem[];
  activeConfigs: DocumentPrintConfig[];
  pageCounts: Record<string, number>;
  removingKeys: string[];
  capabilities?: StudioPublicCapabilities;
  customPaperSizes?: readonly CustomPaperSizeSummary[];
  printRates?: StudioPrintRatesContract;
  smartPaperLayout?: SmartPaperLayout;
  isAcceptingOrders?: boolean;
  contactPhone?: string;
  payment?: PublicPaymentSettings;
  workflow: DerivedWorkflowState;
  actions: StorefrontStageActions;
}

export function buildStorefrontStageActions(p: {
  nav: {
    selectItem: (assetId: string) => void;
    editItemInConfigure: (assetId: string) => void;
    collapseConfigure?: () => void;
    handleContinue: () => void;
    handleBack: () => void;
  };
  docState: {
    handleRemoveAsset: (assetId: string) => void;
    handleRetryUpload: (id: string) => void;
    handleCancelUpload: (id: string) => void;
    handleDeleteItem: (id: string) => void;
  };
  onUpdateConfig: (assetId: string, updated: DocumentPrintConfig) => void;
  onEditImage: (assetId: string) => void;
  onOrderSubmitted: (order: OrderRecord, method?: 'cash' | 'online') => void;
}): StorefrontStageActions {
  return {
    onSelectItem: p.nav.selectItem,
    onEditItemInConfigure: p.nav.editItemInConfigure,
    onCollapseConfigure: p.nav.collapseConfigure,
    onContinue: p.nav.handleContinue,
    onBack: p.nav.handleBack,
    onRemoveAsset: p.docState.handleRemoveAsset,
    onRetryUpload: p.docState.handleRetryUpload,
    onCancelUpload: p.docState.handleCancelUpload,
    onDeletePendingItem: p.docState.handleDeleteItem,
    onUpdateConfig: p.onUpdateConfig,
    onEditImage: p.onEditImage,
    onOrderSubmitted: p.onOrderSubmitted,
  };
}
