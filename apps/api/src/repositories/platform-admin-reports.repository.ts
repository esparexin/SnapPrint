import { Db } from 'mongodb';
import {
  AdminStudioPrintReportSummary,
  AdminStudioPrintReportSummarySchema,
  CustomPaperSize,
} from '@snapprint/contracts';
import { resolveFormatLabel } from '@snapprint/domain';
import { listCustomPaperSizes } from './custom-paper-size.repository.js';
import { ORDERS_COLLECTION } from './order.repository.js';
import { PAYMENTS_COLLECTION } from './payment.repository.js';
import {
  JobAggRow,
  listAdminStudioOrders,
  listAdminStudioPrintJobs,
  reduceJobAggRows,
} from './platform-admin-reports-list.repository.js';
import { PRINT_JOBS_COLLECTION } from './print-job.repository.js';
import { STUDIOS_COLLECTION, StudioDocument } from './studio.repository.js';

export { listAdminStudioOrders, listAdminStudioPrintJobs };

interface OrderFinAggRow {
  _id: string;
  ordersCount: number;
  chargesMinor: number;
  paidMinor: number;
}

interface OrderSizeAggRow {
  _id: string;
  itemsCount: number;
  pagesCount: number;
  sheetsCount: number;
  revenueMinor: number;
}

interface PaymentAggRow {
  _id: string;
  totalMinor: number;
}

export async function getAdminStudioPrintReportSummary(
  db: Db,
  studioId: string
): Promise<AdminStudioPrintReportSummary | null> {
  const studio = (await db
    .collection<StudioDocument>(STUDIOS_COLLECTION)
    .findOne(
      { id: studioId },
      { projection: { _id: 0, id: 1, settings: 1 } }
    )) as StudioDocument | null;
  if (!studio) return null;

  const [jobRows, orderFinRows, orderSizeRows, paymentRows, customSizes] = await Promise.all([
    db
      .collection(PRINT_JOBS_COLLECTION)
      .aggregate<JobAggRow>([
        { $match: { studioId } },
        {
          $group: {
            _id: {
              status: '$status',
              colorMode: '$colorMode',
              sides: '$sides',
              targetPrinterId: '$targetPrinterId',
              printerName: '$printerName',
              paperSize: '$paperSize',
            },
            jobsCount: { $sum: 1 },
            pagesCount: {
              $sum: { $ifNull: ['$pagesPrinted', { $ifNull: ['$totalPages', '$copies'] }] },
            },
            copiesCount: { $sum: { $ifNull: ['$copies', 1] } },
          },
        },
      ])
      .toArray(),
    db
      .collection(ORDERS_COLLECTION)
      .aggregate<OrderFinAggRow>([
        { $match: { studioId } },
        {
          $group: {
            _id: '$status',
            ordersCount: { $sum: 1 },
            chargesMinor: { $sum: '$totalAmountMinor' },
            paidMinor: { $sum: { $ifNull: ['$paidAmountMinor', 0] } },
          },
        },
      ])
      .toArray(),
    db
      .collection(ORDERS_COLLECTION)
      .aggregate<OrderSizeAggRow>([
        { $match: { studioId, status: { $ne: 'cancelled' } } },
        { $unwind: '$items' },
        {
          $group: {
            _id: '$items.paperSize',
            itemsCount: { $sum: 1 },
            pagesCount: {
              $sum: {
                $multiply: [
                  {
                    $ifNull: [
                      '$items.selectedPagesCount',
                      { $ifNull: ['$items.documentPageCount', 1] },
                    ],
                  },
                  { $ifNull: ['$items.copies', 1] },
                ],
              },
            },
            sheetsCount: {
              $sum: {
                $multiply: [
                  { $ifNull: ['$items.sheetsCount', 1] },
                  { $ifNull: ['$items.copies', 1] },
                ],
              },
            },
            revenueMinor: { $sum: { $ifNull: ['$items.subtotalMinor', 0] } },
          },
        },
      ])
      .toArray(),
    db
      .collection(PAYMENTS_COLLECTION)
      .aggregate<PaymentAggRow>([
        { $match: { studioId } },
        { $group: { _id: '$status', totalMinor: { $sum: '$amountMinor' } } },
      ])
      .toArray(),
    listCustomPaperSizes(db, studioId),
  ]);

  const customSummaries = customSizes.map((c: CustomPaperSize) => ({
    id: c.id,
    name: c.name,
    width: c.width,
    height: c.height,
    unit: c.unit,
  }));

  const { jobs, pages, byPrinter } = reduceJobAggRows(jobRows);

  let totalOrdersCount = 0;
  let cancelledOrdersCount = 0;
  let totalChargesMinor = 0;
  let orderPaidMinor = 0;
  for (const row of orderFinRows) {
    totalOrdersCount += row.ordersCount || 0;
    if (row._id === 'cancelled') cancelledOrdersCount += row.ordersCount || 0;
    else {
      totalChargesMinor += row.chargesMinor || 0;
      orderPaidMinor += row.paidMinor || 0;
    }
  }

  let succeededPaymentMinor = 0;
  let refundedMinor = 0;
  for (const row of paymentRows) {
    if (row._id === 'SUCCEEDED' || row._id === 'completed')
      succeededPaymentMinor += row.totalMinor || 0;
    else if (row._id === 'REFUNDED') refundedMinor += row.totalMinor || 0;
  }

  const totalPaidMinor = Math.max(succeededPaymentMinor, orderPaidMinor);
  const pendingPaymentsMinor = Math.max(0, totalChargesMinor - orderPaidMinor);
  const byPaperSize = orderSizeRows.map((row) => {
    const size = row._id || 'A4';
    return {
      paperSize: size,
      label: resolveFormatLabel(size, customSummaries),
      jobsCount: row.itemsCount || 0,
      pagesPrinted: row.pagesCount || 0,
      sheetsCount: row.sheetsCount || 0,
      revenueMinor: row.revenueMinor || 0,
    };
  });

  if (pages.totalSheets === 0 && byPaperSize.length > 0) {
    pages.totalSheets = byPaperSize.reduce((s, r) => s + r.sheetsCount, 0);
  }

  return AdminStudioPrintReportSummarySchema.parse({
    studioId,
    currency: studio.settings?.currency || 'INR',
    jobs,
    pages,
    financials: {
      totalOrdersCount,
      cancelledOrdersCount,
      totalChargesMinor,
      totalPaidMinor,
      pendingPaymentsMinor,
      refundedMinor,
    },
    byPrinter,
    byPaperSize,
  });
}
