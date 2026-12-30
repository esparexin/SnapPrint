import { Db } from 'mongodb';
import {
  OrderStatus,
  StudioMetricsResponse,
  StudioMetricsResponseSchema,
} from '@snapprint/contracts';
import { isOpenOrderStatus } from '@snapprint/domain';
import { ORDERS_COLLECTION, OrderDocument } from './order.repository.js';

interface OrderSummaryAggRow {
  _id: { status?: OrderStatus; paymentStatus?: string };
  count: number;
  paidMinor: number;
  totalMinor: number;
  sheets: number;
}

interface OrderColorPagesAggRow {
  _id: string | null;
  pages: number;
}

export async function getTodayStudioMetrics(
  db: Db,
  studioId: string,
  now: Date = new Date()
): Promise<StudioMetricsResponse> {
  const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  const matchStage = { $match: { studioId, createdAt: { $gte: startOfDay } } };
  const col = db.collection<OrderDocument>(ORDERS_COLLECTION);

  const [summaryRows, colorRows] = await Promise.all([
    col
      .aggregate<OrderSummaryAggRow>([
        matchStage,
        {
          $group: {
            _id: { status: '$status', paymentStatus: '$paymentStatus' },
            count: { $sum: 1 },
            paidMinor: { $sum: { $ifNull: ['$paidAmountMinor', 0] } },
            totalMinor: { $sum: { $ifNull: ['$totalAmountMinor', 0] } },
            sheets: { $sum: { $ifNull: ['$totalSheets', 0] } },
          },
        },
      ])
      .toArray(),
    col
      .aggregate<OrderColorPagesAggRow>([
        matchStage,
        { $unwind: '$items' },
        {
          $group: {
            _id: '$items.colorMode',
            pages: {
              $sum: {
                $multiply: [
                  {
                    $ifNull: [
                      '$items.selectedPagesCount',
                      {
                        $ifNull: ['$items.documentPageCount', { $ifNull: ['$items.pageCount', 1] }],
                      },
                    ],
                  },
                  { $ifNull: ['$items.copies', 1] },
                ],
              },
            },
          },
        },
      ])
      .toArray(),
  ]);

  let todayOrdersCount = 0;
  let todayPaidCollectionsMinor = 0;
  let pendingOrdersCount = 0;
  let totalSheets = 0;
  for (const row of summaryRows) {
    todayOrdersCount += row.count || 0;
    totalSheets += row.sheets || 0;
    if (row._id?.paymentStatus === 'PAID') {
      todayPaidCollectionsMinor += row.paidMinor || row.totalMinor || 0;
    }
    if (row._id?.status && isOpenOrderStatus(row._id.status)) {
      pendingOrdersCount += row.count || 0;
    }
  }

  let bwPages = 0;
  let colorPages = 0;
  for (const row of colorRows) {
    if (row._id === 'color') colorPages += row.pages || 0;
    else bwPages += row.pages || 0;
  }

  return StudioMetricsResponseSchema.parse({
    todayOrdersCount,
    todayPaidCollectionsMinor,
    pendingOrdersCount,
    printVolume: {
      bwPages,
      colorPages,
      totalSheets,
    },
    currency: 'INR',
  });
}
