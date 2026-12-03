import type { NextRequest } from 'next/server';
import { handlers } from '@/lib/auth';
import { getNidhiEdition, isNidhiWebAuthRoute } from '@/lib/nidhi/edition';

function stripProdAuthUrlOnLocalDev(request: NextRequest) {
  if (process.env.NODE_ENV === 'production') return;
  const forwardedHost = request.headers.get('x-forwarded-host');
  if (forwardedHost) return;
  const host = (request.headers.get('host') || request.nextUrl.host || '').toLowerCase().split(':')[0];
  if (host === 'localhost' || host === '127.0.0.1' || host === '::1') {
    if (process.env.AUTH_URL && !process.env.AUTH_URL.includes('localhost') && !process.env.AUTH_URL.includes('127.0.0.1')) {
      delete process.env.AUTH_URL;
    }
    if (process.env.NEXTAUTH_URL && !process.env.NEXTAUTH_URL.includes('localhost') && !process.env.NEXTAUTH_URL.includes('127.0.0.1')) {
      delete process.env.NEXTAUTH_URL;
    }
  }
}

export async function GET(request: NextRequest, context: any) {
  const edition = getNidhiEdition();
  if (edition && !isNidhiWebAuthRoute(request.nextUrl.pathname, request.method)) {
    return new Response(null, { status: 404 });
  }
  stripProdAuthUrlOnLocalDev(request);
  const response = await handlers.GET(request, context);
  if (!edition || request.nextUrl.pathname !== '/api/auth/providers' || !response.ok) return response;
  const { credentials } = await response.json();
  return Response.json({ credentials }, { headers: { 'Cache-Control': 'private, no-store' } });
}

export async function POST(request: NextRequest, context: any) {
  if (getNidhiEdition() && !isNidhiWebAuthRoute(request.nextUrl.pathname, request.method)) {
    return new Response(null, { status: 404 });
  }
  stripProdAuthUrlOnLocalDev(request);
  return handlers.POST(request, context);
}
