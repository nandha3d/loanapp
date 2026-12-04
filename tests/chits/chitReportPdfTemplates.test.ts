import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToBuffer } from '@react-pdf/renderer';
import { TableReportPDF, GstFilingReportPDF } from '@/lib/reports/pdf';

async function main() {
  const tableBuf = await renderToBuffer(
    createElement(TableReportPDF, {
      payload: {
        title: 'Chit Group Ledger',
        columns: [
          { key: 'chitName', label: 'Group Name', type: 'text' },
          { key: 'members', label: 'Members', type: 'number', align: 'right', total: true },
          { key: 'collected', label: 'Collected', type: 'currency', align: 'right', total: true },
        ],
        rows: [{ chitName: 'Gold 1L Chit', members: 20, collected: 150000 }],
        totals: { members: 20, collected: 150000 },
        kpis: [{ label: 'Total Collected', value: 150000 }],
        meta: {
          from: '2026-11-01',
          to: '2026-11-30',
          appName: 'ZoloFund Finance',
          branchName: 'Erode Main',
          companyAddress: '155 Nasiyanur Road, Erode',
          companyPhone: '9876543210',
          gstin: '33AAAAA0000A1Z5',
          currencySymbol: '₹',
        },
      },
      lang: 'en',
    }) as any,
  );
  assert.ok(tableBuf.byteLength > 1000, 'TableReportPDF should render a valid PDF buffer');

  const gstBuf = await renderToBuffer(
    createElement(GstFilingReportPDF, {
      payload: {
        title: 'GSTR-3B Monthly Tax Summary',
        columns: [{ key: 'nature', label: 'Nature', type: 'text' }],
        rows: [{ nature: '3.1(a) Foreman Commission' }],
        meta: {
          from: '2026-11-01',
          to: '2026-11-30',
          appName: 'ZoloFund Finance',
          branchName: 'Erode Main',
          gstin: '33AAAAA0000A1Z5',
          placeOfSupply: 'Tamil Nadu',
          currencySymbol: '₹',
          template: 'gst-filing',
          subtitle: 'Form GSTR-3B Ready-to-File',
          sections: [
            {
              title: 'Table 3.1 — Outward Supplies',
              columns: [
                { key: 'nature', label: 'Nature of Supplies', type: 'text' },
                { key: 'taxable', label: 'Taxable Value', type: 'currency', align: 'right', total: true },
              ],
              rows: [{ nature: 'Foreman Commission (SAC 997159)', taxable: 25000 }],
              totals: { taxable: 25000 },
            },
          ],
        },
      },
      lang: 'en',
    }) as any,
  );
  assert.ok(gstBuf.byteLength > 1000, 'GstFilingReportPDF should render a valid PDF buffer');
  console.log('chitReportPdfTemplates tests passed');
}

main();
