import prisma from '@/lib/db';

export const DEFAULT_GPS_THRESHOLD_METRES = 200;

export type LocationStatus =
  | 'pending_verification'
  | 'verified'
  | 'mismatch'
  | 'mock_location'
  | 'unverifiable'
  | 'location_denied'
  | 'gps_timeout'
  | 'not_captured';

export type GpsCapture = {
  latitude: number | null;
  longitude: number | null;
  gpsAccuracy: number | null;
  gpsTimestamp: Date | null;
  gpsAltitude: number | null;
  locationStatus: LocationStatus;
  /** Android mock-location provider flag (fake-GPS apps). */
  isMocked?: boolean;
};

export type GeocodePoint = {
  latitude: number;
  longitude: number;
};

export type LocationVerificationResult = {
  status: LocationStatus;
  distanceMetres: number | null;
  thresholdMetres: number;
  withinThreshold: boolean;
  borrowerLat: number | null;
  borrowerLng: number | null;
};

function parseOptionalNumber(value: FormDataEntryValue | null): number | null {
  if (typeof value !== 'string' || value.trim() === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function parseOptionalDate(value: FormDataEntryValue | null): Date | null {
  if (typeof value !== 'string' || value.trim() === '') return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function validCoordinates(latitude: number | null, longitude: number | null) {
  return (
    latitude !== null &&
    longitude !== null &&
    latitude >= -90 &&
    latitude <= 90 &&
    longitude >= -180 &&
    longitude <= 180
  );
}

export function normalizeGpsFormData(formData: FormData, enabled: boolean): GpsCapture {
  if (!enabled) {
    return emptyCapture('not_captured');
  }

  const rawStatus = String(formData.get('gpsStatus') || 'not_captured') as LocationStatus;
  if (rawStatus === 'location_denied' || rawStatus === 'gps_timeout') {
    return emptyCapture(rawStatus);
  }

  const latitude = parseOptionalNumber(formData.get('gpsLatitude'));
  const longitude = parseOptionalNumber(formData.get('gpsLongitude'));
  if (!validCoordinates(latitude, longitude)) {
    return emptyCapture('not_captured');
  }

  return {
    latitude,
    longitude,
    gpsAccuracy: parseOptionalNumber(formData.get('gpsAccuracy')),
    gpsTimestamp: parseOptionalDate(formData.get('gpsTimestamp')),
    gpsAltitude: parseOptionalNumber(formData.get('gpsAltitude')),
    isMocked: String(formData.get('gpsMocked') || '') === 'true',
    locationStatus: 'pending_verification',
  };
}

export function normalizeGpsBody(body: any, enabled: boolean): GpsCapture {
  const formData = new FormData();
  const gps = body?.gps ?? body ?? {};
  if (gps.status) formData.set('gpsStatus', String(gps.status));
  const latitude = gps.latitude ?? gps.lat;
  const longitude = gps.longitude ?? gps.lng;
  const accuracy = gps.accuracy ?? gps.accuracyM ?? gps.gpsAccuracyM;
  const timestamp = gps.timestamp ?? gps.capturedAt ?? gps.gpsCapturedAt ?? gps.deviceTime;
  if (latitude !== undefined && latitude !== null) formData.set('gpsLatitude', String(latitude));
  if (longitude !== undefined && longitude !== null) formData.set('gpsLongitude', String(longitude));
  if (accuracy !== undefined && accuracy !== null) formData.set('gpsAccuracy', String(accuracy));
  if (timestamp) formData.set('gpsTimestamp', String(timestamp));
  if (gps.altitude !== undefined && gps.altitude !== null) formData.set('gpsAltitude', String(gps.altitude));
  if (gps.isMocked === true || gps.isMocked === 'true' || gps.mocked === true) {
    formData.set('gpsMocked', 'true');
  }
  return normalizeGpsFormData(formData, enabled);
}

function emptyCapture(locationStatus: LocationStatus): GpsCapture {
  return {
    latitude: null,
    longitude: null,
    gpsAccuracy: null,
    gpsTimestamp: null,
    gpsAltitude: null,
    isMocked: false,
    locationStatus,
  };
}

export function haversineDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const earthRadiusMetres = 6_371_000;
  const toRad = (value: number) => (value * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return earthRadiusMetres * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function verifyGpsAgainstGeocode(
  agentPoint: GeocodePoint | null,
  borrowerPoint: GeocodePoint | null,
  thresholdMetres = DEFAULT_GPS_THRESHOLD_METRES,
): LocationVerificationResult {
  if (!agentPoint || !validCoordinates(agentPoint.latitude, agentPoint.longitude)) {
    return {
      status: 'not_captured',
      distanceMetres: null,
      thresholdMetres,
      withinThreshold: false,
      borrowerLat: null,
      borrowerLng: null,
    };
  }

  if (!borrowerPoint) {
    return {
      status: 'unverifiable',
      distanceMetres: null,
      thresholdMetres,
      withinThreshold: false,
      borrowerLat: null,
      borrowerLng: null,
    };
  }

  const distanceMetres = Math.round(
    haversineDistance(
      agentPoint.latitude,
      agentPoint.longitude,
      borrowerPoint.latitude,
      borrowerPoint.longitude,
    ),
  );
  const withinThreshold = distanceMetres <= thresholdMetres;
  return {
    status: withinThreshold ? 'verified' : 'mismatch',
    distanceMetres,
    thresholdMetres,
    withinThreshold,
    borrowerLat: borrowerPoint.latitude,
    borrowerLng: borrowerPoint.longitude,
  };
}

export async function isGpsTrackingEnabled(tenantId: string): Promise<boolean> {
  const subscription = await prisma.tenantSubscription.findUnique({
    where: { tenantId },
    select: { gpsTrackingEnabled: true },
  });
  return Boolean(subscription?.gpsTrackingEnabled);
}

/**
 * Tenant-configurable verified/mismatch cut-off. AppSetting key
 * `gps_verify_threshold_m`; falls back to the 500 m default.
 */
export async function getGpsVerifyThreshold(tenantId: string): Promise<number> {
  try {
    const { getSetting } = await import('@/lib/tenant');
    const raw = await getSetting(tenantId, 'gps_geofence_radius_m', String(DEFAULT_GPS_THRESHOLD_METRES));
    const parsed = parseInt(raw, 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_GPS_THRESHOLD_METRES;
  } catch {
    return DEFAULT_GPS_THRESHOLD_METRES;
  }
}

export async function verifyAndPersistCollectionLocation(input: {
  entryId: string;
  tenantId: string;
  customerId: string;
  latitude: number | null;
  longitude: number | null;
  /** Device-reported fake-GPS flag — overrides distance verification. */
  isMocked?: boolean;
}) {
  if (!validCoordinates(input.latitude, input.longitude)) return;

  const getDetailsAndAlert = async (status: LocationStatus, distanceMetres: number | null) => {
    try {
      const entry = await prisma.collectionEntry.findUnique({
        where: { id: input.entryId },
        include: {
          agent: { select: { name: true } },
          customer: { select: { name: true } },
          loan: { select: { loanCode: true, branchId: true, appType: true } },
        },
      });
      if (!entry) return;

      const agentName = entry.agent?.name || 'Unknown Agent';
      const customerName = entry.customer?.name || 'Unknown Customer';
      const loanCode = entry.loan?.loanCode || '';
      const branchId = entry.loan?.branchId || null;
      const appType = entry.loan?.appType || 'microlending';

      const isMock = status === 'mock_location';
      const title = isMock ? 'Mock GPS Location Detected' : 'Geofence Violation Detected';
      const message = isMock
        ? `Agent ${agentName} used a mock/fake GPS location to collect payment from ${customerName}.`
        : `Agent ${agentName} collected payment from ${customerName} outside the geofence (${distanceMetres}m away).`;

      // Per-user rows + push (NOTIF-4/8) instead of one shared role row.
      const [{ notifyApprovers }, { modulePath }] = await Promise.all([
        import('../notify/approvers'),
        import('../../types/modules'),
      ]);
      await notifyApprovers({
        tenantId: input.tenantId,
        branchId,
        appType,
        type: isMock ? 'mock_gps_alert' : 'geofence_violation',
        icon: isMock ? 'gps_fixed' : 'gps_off',
        title,
        message,
        link: modulePath(appType, `/loans/${entry.loanId}`),
      });
    } catch (err) {
      console.error('Failed to create geofence notification:', err);
    }
  };

  // Fake-GPS providers invalidate any distance check — flag and stop.
  if (input.isMocked) {
    await prisma.collectionEntry.update({
      where: { id: input.entryId },
      data: { locationStatus: 'mock_location' },
    });
    await getDetailsAndAlert('mock_location', null);
    return;
  }

  // Prefer the dedicated CustomerGeocode row; fall back to the lat/lng stored
  // directly on the Customer model (GPS-01).
  const geocode = await prisma.customerGeocode.findFirst({
    where: { tenantId: input.tenantId, customerId: input.customerId },
    select: { latitude: true, longitude: true },
  });

  let borrowerPoint: GeocodePoint | null = geocode;
  if (!borrowerPoint) {
    const customer = await prisma.customer.findUnique({
      where: { id: input.customerId },
      select: { lat: true, lng: true },
    });
    if (customer?.lat != null && customer?.lng != null) {
      borrowerPoint = { latitude: customer.lat, longitude: customer.lng };
    } else {
      const cp = await prisma.customerCollectionPoint.findFirst({
        where: {
          customerId: input.customerId,
          latitude: { not: null },
          longitude: { not: null },
        },
        orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }],
        select: { latitude: true, longitude: true },
      });
      if (cp?.latitude != null && cp?.longitude != null) {
        borrowerPoint = { latitude: cp.latitude, longitude: cp.longitude };
      }
    }
  }

  const result = verifyGpsAgainstGeocode(
    { latitude: input.latitude!, longitude: input.longitude! },
    borrowerPoint,
    await getGpsVerifyThreshold(input.tenantId),
  );

  await prisma.collectionEntry.update({
    where: { id: input.entryId },
    data: {
      locationStatus: result.status,
      distanceFromCustomerM: result.distanceMetres,
      borrowerLat: result.borrowerLat,
      borrowerLng: result.borrowerLng,
    },
  });

  if (result.status === 'mismatch' || result.status === 'mock_location') {
    await getDetailsAndAlert(result.status, result.distanceMetres);
  }
}

export async function recordCollectionLocationPing(input: {
  tenantId: string;
  agentId: string;
  branchId: string | null;
  capture: GpsCapture;
}) {
  if (!validCoordinates(input.capture.latitude, input.capture.longitude)) return;
  const capturedAt = input.capture.gpsTimestamp ?? new Date();
  const { loadDutyWindow } = await import('./policy');
  if (!await isGpsTrackingEnabled(input.tenantId) ||
      !(await loadDutyWindow(input.tenantId))(capturedAt) || capturedAt > new Date()) return;
  await prisma.agentLocationPing.create({
    data: {
      tenantId: input.tenantId,
      agentId: input.agentId,
      branchId: input.branchId,
      lat: input.capture.latitude!,
      lng: input.capture.longitude!,
      accuracyM: input.capture.gpsAccuracy,
      pingType: 'collection',
      capturedAt,
      isOnDuty: true,
      isMocked: input.capture.isMocked ?? false,
    },
  });
}
