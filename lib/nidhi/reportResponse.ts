import 'server-only';

import { renderNidhiReportPdfBuffer, inferColumnAlignments, type NidhiPdfReportSpec } from './nidhiReportPdf';
import { buildNidhiReportFilename, csvReportFilenameToPdf, parseCsvToReportTable } from './reportFilename';

function withNoStore(res: Response) {
  res.headers.set('Cache-Control', 'private, no-store');
  res.headers.set('X-Content-Type-Options', 'nosniff');
  return res;
}

export function buildCsvDownloadResponse(csv: string, filename: string): Response {
  const safeName = filename.replace(/["\r\n]/g, '_');
  return withNoStore(new Response(csv, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${safeName}"`,
    },
  }));
}

export async function buildPdfFromCsvResponse(args: {
  csv: string;
  csvFilename: string;
  reportTitle: string;
  reportCode?: string;
  companyName: string;
  branchLabel: string;
  branchCode?: string | null;
  asOfDate: string;
  language?: string | null;
  watermarkLabel?: string | null;
}): Promise<Response> {
  const { headers, rows, watermarkNote } = parseCsvToReportTable(args.csv);
  const columns = inferColumnAlignments(headers, rows);
  const pdfFilename = csvReportFilenameToPdf(args.csvFilename, args.branchCode);
  const bytes = await renderNidhiReportPdfBuffer({
    companyName: args.companyName,
    branchLabel: args.branchLabel,
    reportTitle: args.reportTitle,
    reportCode: args.reportCode,
    asOfDate: args.asOfDate,
    generatedAt: new Date().toISOString().slice(0, 19).replace('T', ' ') + ' UTC',
    language: args.language ?? 'en',
    watermarkLabel: args.watermarkLabel ?? watermarkNote ?? 'SANDBOX DEMO',
    sections: [
      {
        title: args.reportTitle,
        subtitle: `${rows.length} record(s)`,
        columns: columns.length > 0 ? columns : [{ label: 'Field', weight: 1 }, { label: 'Value', weight: 2 }],
        rows,
      },
    ],
  });
  return withNoStore(new Response(new Uint8Array(bytes), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${pdfFilename.replace(/["\r\n]/g, '_')}"`,
    },
  }));
}

export async function buildPdfReportResponse(spec: NidhiPdfReportSpec, filenameParts: {
  reportKey: string;
  asOf?: string | null;
  branchCode?: string | null;
  entityRef?: string | null;
  memberRef?: string | null;
}): Promise<Response> {
  const bytes = await renderNidhiReportPdfBuffer(spec);
  const filename = buildNidhiReportFilename({ ...filenameParts, ext: 'pdf' });
  return withNoStore(new Response(new Uint8Array(bytes), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${filename.replace(/["\r\n]/g, '_')}"`,
    },
  }));
}

export function humanizeReportTitle(code: string): string {
  return code
    .replace(/_/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (m) => m.toUpperCase());
}
