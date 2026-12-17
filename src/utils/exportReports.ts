import { Bill } from '../types/billing.types';
import { StockMovement, MenuItem } from '../types/cafe.types';
import { downloadCsvFile, printHtmlDocument } from './csv';
import { escapeHtml, formatDateTime, formatINR, getBillDateString, getLocalDateString } from './formatters';
import { PaymentChannelBreakdown, SourceBreakdown } from './tableType';
import { getReceiptConfig } from './receiptStorage';

export function exportRevenueReportToCSV(params: {
  rangeLabel: string;
  bills: Bill[];
  channels: PaymentChannelBreakdown;
  sources: SourceBreakdown;
}): void {
  const { rangeLabel, bills, channels, sources } = params;
  const validBills = bills.filter((b) => !b.isDeleted && b.status !== 'voided');

  const headers = [
    'Invoice #',
    'Date',
    'Time',
    'Customer Name',
    'Phone',
    'Source / Table',
    'Table Charge (INR)',
    'Cafe Charge (INR)',
    'Discount (INR)',
    'Final Total (INR)',
    'Payment Mode',
    'Split Breakdown',
    'Status',
    'Staff',
  ];

  const rows: unknown[][] = validBills.map((b) => [
    b.invoiceNumber,
    getBillDateString(b),
    formatDateTime(b.settledAt || b.createdAt),
    b.customerName || 'Walk-in Guest',
    b.customerPhone || '',
    b.tableName || 'Café Counter',
    b.tableCharge || 0,
    b.cafeCharge || 0,
    b.discountAmount || 0,
    b.finalTotal || 0,
    b.paymentMethod.toUpperCase(),
    b.splitDetails?.map((s) => `${s.method.toUpperCase()}: ${s.amount}`).join(' | ') || '',
    b.status,
    b.settledByStaff || 'Staff',
  ]);

  // Append structured summary footer rows for instant Excel readability
  rows.push([]);
  rows.push(['SUMMARY', rangeLabel]);
  rows.push(['Gross Billed Total', sources.grossTotal]);
  rows.push(['Collected Revenue (Non-Credit)', channels.collectedTotal]);
  rows.push(['Pending / Credit Receivables', channels.pendingTotal]);
  rows.push(['Cash', channels.cashTotal]);
  rows.push(['UPI / QR', channels.upiTotal]);
  rows.push(['Card', channels.cardTotal]);
  rows.push(['Member Wallet', channels.walletTotal]);
  rows.push(['Pool Tables Revenue', sources.poolTotalRevenue]);
  rows.push(['Snooker Tables Revenue', sources.snookerTotalRevenue]);
  rows.push(['Table Time Revenue', sources.tableTimeRevenue]);
  rows.push(['Café Sales Revenue', sources.cafeRevenue]);

  const slug = rangeLabel.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
  downloadCsvFile(`TCN_Revenue_Report_${slug || getLocalDateString()}.csv`, headers, rows);
}

export function exportRevenueReportToPDF(params: {
  rangeLabel: string;
  bills: Bill[];
  channels: PaymentChannelBreakdown;
  sources: SourceBreakdown;
  auditorName: string;
}): { ok: boolean; error?: string } {
  const { rangeLabel, bills, channels, sources, auditorName } = params;
  const venue = getReceiptConfig().venueName || 'The Cue Nation';
  const validBills = bills.filter((b) => !b.isDeleted && b.status !== 'voided');

  const rowsHtml = validBills
    .slice(0, 200)
    .map(
      (b) => `
      <tr>
        <td class="mono">${escapeHtml(b.invoiceNumber)}</td>
        <td class="mono">${escapeHtml(getBillDateString(b))}</td>
        <td>${escapeHtml(b.customerName || 'Walk-in Guest')}</td>
        <td>${escapeHtml(b.tableName || 'Café Counter')}</td>
        <td class="num">${escapeHtml(formatINR(b.tableCharge || 0))}</td>
        <td class="num">${escapeHtml(formatINR(b.cafeCharge || 0))}</td>
        <td class="num bold">${escapeHtml(formatINR(b.finalTotal || 0))}</td>
        <td>${escapeHtml(
          b.paymentMethod === 'split' && b.splitDetails?.length
            ? b.splitDetails.map((s) => `${s.method.toUpperCase()} ₹${s.amount}`).join(', ')
            : b.paymentMethod.toUpperCase()
        )}</td>
        <td>${escapeHtml(b.status.toUpperCase())}</td>
      </tr>`
    )
    .join('');

  const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(venue)} – Revenue & Payment Report (${escapeHtml(rangeLabel)})</title>
  <style>
    @page { size: A4; margin: 12mm; }
    * { box-sizing: border-box; font-family: 'Inter', Arial, sans-serif; }
    body { color: #15191E; font-size: 11px; margin: 0; padding: 14px; }
    .header { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid #15191E; padding-bottom: 10px; margin-bottom: 14px; }
    .title { font-size: 17px; font-weight: 700; color: #000; }
    .sub { font-size: 11px; color: #60646C; margin-top: 2px; }
    .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 14px; }
    .card { border: 1px solid #B9BBC6; border-radius: 6px; padding: 8px 10px; background: #F9FAFB; }
    .card-lbl { font-size: 9px; text-transform: uppercase; color: #60646C; font-weight: 700; }
    .card-val { font-size: 14px; font-weight: 700; font-family: monospace; margin-top: 2px; }
    .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 14px; }
    .panel { border: 1px solid #B9BBC6; border-radius: 6px; padding: 10px; }
    .panel-title { font-size: 11px; font-weight: 700; text-transform: uppercase; margin-bottom: 6px; border-bottom: 1px solid #E2E4E9; padding-bottom: 4px; }
    .row { display: flex; justify-content: space-between; padding: 3px 0; font-size: 11px; }
    table { width: 100%; border-collapse: collapse; margin-top: 6px; }
    th { background: #15191E; color: #fff; padding: 6px 5px; font-size: 9.5px; text-align: left; }
    td { border-bottom: 1px solid #E2E4E9; padding: 5px; font-size: 10px; }
    .num { text-align: right; font-family: monospace; }
    .mono { font-family: monospace; }
    .bold { font-weight: 700; }
    .no-print { background: #FFF4ED; border: 1px solid #FF5900; padding: 8px 12px; border-radius: 6px; margin-bottom: 12px; display: flex; justify-content: space-between; align-items: center; }
    @media print { .no-print { display: none !important; } body { padding: 0; } }
  </style>
</head>
<body>
  <div class="no-print">
    <span><strong>${escapeHtml(venue)}</strong> Revenue Audit (${escapeHtml(rangeLabel)})</span>
    <button id="tcn-print-doc-btn" type="button" style="background:#C44200;color:#fff;border:none;padding:6px 14px;border-radius:4px;font-weight:600;cursor:pointer;">Print / Save PDF</button>
  </div>
  <div class="header">
    <div>
      <div class="title">${escapeHtml(venue)} — Revenue &amp; Payment Audit</div>
      <div class="sub">Period: ${escapeHtml(rangeLabel)} · Audited by: ${escapeHtml(auditorName)}</div>
    </div>
    <div class="sub">Generated: ${escapeHtml(new Date().toLocaleString('en-IN'))}</div>
  </div>
  <div class="grid">
    <div class="card"><div class="card-lbl">Collected Revenue</div><div class="card-val">${escapeHtml(formatINR(channels.collectedTotal))}</div></div>
    <div class="card"><div class="card-lbl">Pending / Credit</div><div class="card-val">${escapeHtml(formatINR(channels.pendingTotal))}</div></div>
    <div class="card"><div class="card-lbl">Table Time Revenue</div><div class="card-val">${escapeHtml(formatINR(sources.tableTimeRevenue))}</div></div>
    <div class="card"><div class="card-lbl">Café Sales Revenue</div><div class="card-val">${escapeHtml(formatINR(sources.cafeRevenue))}</div></div>
  </div>
  <div class="grid-2">
    <div class="panel">
      <div class="panel-title">Revenue by Payment Mode (Split-Aware)</div>
      <div class="row"><span>UPI / QR</span><span class="mono bold">${escapeHtml(formatINR(channels.upiTotal))}</span></div>
      <div class="row"><span>Cash Drawer</span><span class="mono bold">${escapeHtml(formatINR(channels.cashTotal))}</span></div>
      <div class="row"><span>Card POS</span><span class="mono bold">${escapeHtml(formatINR(channels.cardTotal))}</span></div>
      <div class="row"><span>Member Wallet</span><span class="mono bold">${escapeHtml(formatINR(channels.walletTotal))}</span></div>
      <div class="row"><span>Pending / Credit Due</span><span class="mono bold">${escapeHtml(formatINR(channels.pendingTotal))}</span></div>
    </div>
    <div class="panel">
      <div class="panel-title">Pool vs Snooker vs Standalone Café</div>
      <div class="row"><span>Pool Tables (${sources.poolBillCount} bills)</span><span class="mono bold">${escapeHtml(formatINR(sources.poolTotalRevenue))}</span></div>
      <div class="row"><span>Snooker Tables (${sources.snookerBillCount} bills)</span><span class="mono bold">${escapeHtml(formatINR(sources.snookerTotalRevenue))}</span></div>
      <div class="row"><span>Standalone Café (${sources.standaloneCafeCount} bills)</span><span class="mono bold">${escapeHtml(formatINR(sources.standaloneCafeRevenue))}</span></div>
      <div class="row"><span>Discounts Applied</span><span class="mono">${escapeHtml(formatINR(sources.discountsTotal))}</span></div>
      <div class="row"><span>Total Bills in Range</span><span class="mono bold">${validBills.length}</span></div>
    </div>
  </div>
  <table>
    <thead>
      <tr>
        <th>Invoice</th><th>Date</th><th>Customer</th><th>Source</th>
        <th class="num">Table</th><th class="num">Café</th><th class="num">Total</th>
        <th>Payment</th><th>Status</th>
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>
</body>
</html>`;

  return printHtmlDocument('tcn-revenue-print-frame', html, 'tcn-print-doc-btn');
}

export function exportStockAuditToCSV(items: MenuItem[], movements: StockMovement[]): void {
  const headers = [
    'Record Type',
    'Date / Time',
    'Item Name',
    'Action / Status',
    'Delta',
    'Stock Before',
    'Stock After / Current',
    'Unit',
    'Unit Cost (INR)',
    'Total Cost (INR)',
    'Supplier',
    'Reason / Ref',
    'Staff / Admin',
  ];

  const itemRows: unknown[][] = items.map((m) => [
    'CURRENT_STOCK',
    getLocalDateString(),
    m.name,
    !m.trackStock ? 'UNTRACKED' : (m.currentStock ?? 0) <= 0 ? 'OUT_OF_STOCK' : (m.currentStock ?? 0) <= (m.lowStockThreshold ?? 5) ? 'LOW_STOCK' : 'IN_STOCK',
    '',
    m.openingStock ?? 0,
    m.currentStock ?? 0,
    m.unit || 'piece',
    m.costPrice ?? '',
    '',
    m.supplierName || '',
    `Alert threshold: ${m.lowStockThreshold ?? 5}`,
    '',
  ]);

  const movRows: unknown[][] = movements.map((mv) => [
    'MOVEMENT',
    mv.createdAt,
    mv.itemName,
    mv.movementType,
    mv.qtyDelta,
    mv.stockBefore,
    mv.stockAfter,
    mv.unit,
    mv.unitCost ?? '',
    mv.totalCost ?? '',
    mv.supplierName || '',
    mv.reason || mv.referenceId || '',
    `${mv.performedBy} (${mv.performedRole})`,
  ]);

  downloadCsvFile(`TCN_Stock_Audit_${getLocalDateString()}.csv`, headers, [...itemRows, [], ...movRows]);
}
