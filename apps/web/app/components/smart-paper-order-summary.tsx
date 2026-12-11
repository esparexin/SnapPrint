import React from 'react';
import { OrderRecord } from '@snapprint/contracts';
import { resolveFormatLabel, resolveSmartPaperOutputGroups } from '@snapprint/domain';

export function SmartPaperOrderSummary({ order }: { order: OrderRecord }) {
  const snapshot = order.smartPaperLayout;
  if (!snapshot) return null;
  const { layout } = snapshot;
  const groups = resolveSmartPaperOutputGroups(layout);
  if (groups.length <= 1) {
    const group = groups[0];
    const sheetCount = Math.max(...layout.placements.map((placement) => placement.sheetNumber));
    const paperLabel =
      order.items[0]?.paperSizeLabel ?? resolveFormatLabel(group?.paperSize ?? layout.paperSize);
    const sidesLabel = (group?.sides ?? layout.sides) === 'double_sided' ? 'Duplex' : '1-Sided';
    const sheetsLabel = sheetCount === 1 ? '1 sheet/layout' : `${sheetCount} sheets/layout`;
    const layoutsLabel = layout.copies === 1 ? '1 layout' : `${layout.copies} layouts`;
    return (
      <div style={{ color: '#475569', fontSize: '11px' }}>
        Smart Paper · {layout.sources.length} sources · {paperLabel} · {sheetsLabel} ×{' '}
        {layoutsLabel} · {sidesLabel}
      </div>
    );
  }
  const groupLabels = groups
    .map((group) => {
      const label =
        order.items.find((item) => item.paperSize === group.paperSize)?.paperSizeLabel ??
        resolveFormatLabel(group.paperSize);
      return `${label} ${group.colorMode === 'color' ? 'Color' : 'B&W'} ${group.sides === 'double_sided' ? 'Duplex' : '1-Sided'}`;
    })
    .join(', ');
  return (
    <div style={{ color: '#475569', fontSize: '11px' }}>
      Smart Paper · {layout.sources.length} sources · {groups.length} groups ({groupLabels}) ·{' '}
      {order.totalSheets} total sheets × {layout.copies} layouts
    </div>
  );
}
