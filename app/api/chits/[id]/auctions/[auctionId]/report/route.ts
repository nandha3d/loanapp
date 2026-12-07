import { NextRequest, NextResponse } from 'next/server';
import { createElement } from 'react';
import { renderToBuffer } from '@react-pdf/renderer';
import { requireApiContext } from '@/lib/apiAuth';
import { canCollectChits } from '@/lib/chits/access';
import { buildChitPeriodReportData, resolveChitPdfBranding } from '@/lib/chits/periodReport';
import { ChitPeriodReportPDF } from '@/lib/chits/periodReportPdf';
import { STANDARD_CASH_DENOMINATIONS } from '@/lib/chits/payout';
import { requireModule } from '@/lib/moduleGate';
import { resolvePdfLang } from '@/lib/reports/pdfFonts';
import { verifyChitReportToken } from '@/lib/chits/reportToken';

function parseDenominations(searchParams: URLSearchParams): Record<number, number> {
  const out: Record<number, number> = {};
  for (const denom of STANDARD_CASH_DENOMINATIONS) {
    const raw = searchParams.get(`d${denom}`);
    if (raw != null) {
      const n = Math.floor(Number(raw));
      if (Number.isFinite(n) && n >= 0) out[denom] = n;
    }
  }
  return out;
}

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; auctionId: string }> },
) {
  const { id: chitGroupId, auctionId } = await params;
  const { searchParams } = new URL(req.url);
  const signedToken = searchParams.get('token');
  const tokenPayload = signedToken
    ? verifyChitReportToken(signedToken, chitGroupId, auctionId)
    : null;
  if (signedToken && !tokenPayload) {
    return NextResponse.json({ error: 'Invalid or expired report token' }, { status: 401 });
  }

  let tenantId: string;
  let branchId: string | null = null;
  let role = 'admin';
  let userId = 'signed-report-token';

  if (tokenPayload) {
    tenantId = tokenPayload.tenantId;
  } else {
    const { context, response } = await requireApiContext(['admin', 'superadmin', 'developer']);
    if (response) return response;
    tenantId = context.tenantId;
    branchId = context.branchId;
    role = context.role;
    userId = context.userId;
    if (!canCollectChits(role)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
  }

  try {
    await requireModule(tenantId, 'chitfunds');
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Module disabled' }, { status: 403 });
  }

  const cashDenominations = parseDenominations(searchParams);

  const brandCtx = await resolveChitPdfBranding(tenantId);
  const lang = resolvePdfLang(searchParams.get('lang') ?? tokenPayload?.lang ?? brandCtx.defaultLang);

  const data = await buildChitPeriodReportData({
    chitGroupId,
    auctionId,
    scope: { tenantId, appType: 'chitfunds', branchId, role, userId },
    tenantName: brandCtx.tenantName,
    currencySymbol: brandCtx.currencySymbol,
    cashDenominations,
    lang,
    theme: brandCtx.theme,
    logoDataUri: brandCtx.logoDataUri,
    companyAddress: brandCtx.companyAddress,
    companyPhone: brandCtx.companyPhone,
    companyEmail: brandCtx.companyEmail,
  });

  if (!data) {
    return NextResponse.json({ error: 'Chit auction not found' }, { status: 404 });
  }

  const buffer = await renderToBuffer(createElement(ChitPeriodReportPDF, { data, lang }) as any);
  const safeName = data.group.name.replace(/[^A-Za-z0-9_-]+/g, '-').replace(/^-|-$/g, '');
  const fileName = `${safeName || 'chit'}-period-${data.auction.periodNumber}-${lang}-report.pdf`;
  const isInline = searchParams.get('inline') === '1' || searchParams.get('preview') === '1';

  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `${isInline ? 'inline' : 'attachment'}; filename="${fileName}"`,
      'Cache-Control': 'no-store',
    },
  });
}
