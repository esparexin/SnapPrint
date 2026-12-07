import { OrderRecord } from '@snapprint/contracts';
import { resolveFormatLabel } from '@snapprint/domain';

export function SmartPaperOrderSummary({ order }: { order: OrderRecord }) {
  const snapshot = order.smartPaperLayout;
  if (!snapshot) return null;
  const { layout } = snapshot;
  const sheetCount = Math.max(...layout.placements.map((placement) => placement.sheetNumber));
  const paperLabel = order.items[0]?.paperSizeLabel ?? resolveFormatLabel(layout.paperSize);
  return (
    <div style={{ color: '#475569', fontSize: '11px' }}>
      Smart Paper · {layout.sources.length} sources · {paperLabel} · {sheetCount} sheets/layout ×{' '}
      {layout.copies} layouts · {layout.sides === 'double_sided' ? 'Duplex' : '1-Sided'}
    </div>
  );
}
