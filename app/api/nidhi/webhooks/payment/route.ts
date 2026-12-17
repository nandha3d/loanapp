import { NextResponse } from 'next/server';
import { processPaymentWebhookEvent } from '@/lib/nidhi/execution/webhookEngine';

export async function POST(request: Request) {
  const rawPayload = await request.text();
  const result = await processPaymentWebhookEvent({
    rawPayload,
    signatureHeader: request.headers.get('x-nidhi-signature'),
    timestampHeader: request.headers.get('x-nidhi-timestamp'),
    reportedExecutionMode: request.headers.get('x-nidhi-execution-mode'),
  });
  return NextResponse.json(result, {
    status: result.httpStatus,
    headers: { 'Cache-Control': 'private, no-store' },
  });
}
