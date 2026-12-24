import { NextRequest, NextResponse } from 'next/server';
import { requireApiContext } from '@/lib/apiAuth';
import prisma from '@/lib/db';
import { trackingPolicy } from '@/lib/gps/policy';

function validCoordinate(latitude: number, longitude: number) {
  return (
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    latitude >= -90 &&
    latitude <= 90 &&
    longitude >= -180 &&
    longitude <= 180
  );
}

export async function POST(req: NextRequest) {
  const auth = await requireApiContext();
  if (auth.response) return auth.response;
  const user = auth.context;
  const gpsTrackingEnabled = await trackingPolicy(user);
  const now = new Date();
  if (!gpsTrackingEnabled?.onDuty(now)) {
    return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 });
  }

  const body = await req.json();
  const latitude = Number(body.latitude);
  const longitude = Number(body.longitude);
  if (!validCoordinate(latitude, longitude)) {
    return NextResponse.json({ success: false, error: 'Valid latitude and longitude are required.' }, { status: 400 });
  }

  const deviceTime = body.deviceTime === undefined ? now : new Date(String(body.deviceTime));
  if (deviceTime > now || !gpsTrackingEnabled.onDuty(deviceTime)) {
    return NextResponse.json({ success: false, error: 'Forbidden' }, { status: 403 });
  }
  await prisma.agentLocationPing.create({
    data: {
      tenantId: user.tenantId,
      agentId: user.userId,
      branchId: user.branchId ?? null,
      lat: latitude,
      lng: longitude,
      accuracyM: body.accuracy === undefined || body.accuracy === null ? null : Number(body.accuracy),
      pingType: 'heartbeat',
      capturedAt: deviceTime,
      isOnDuty: true,
    },
  });

  return NextResponse.json({ success: true });
}
