import crypto from 'node:crypto';

const AADHAR_ENCRYPTION_PREFIX = 'enc:v1';

export function normalizeAadharNumber(value: string | null | undefined): string {
  return String(value || '').replace(/\D/g, '');
}

export function normalizePhone(raw: string | null | undefined): string {
  if (!raw) return '';
  let digits = String(raw).replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    digits = digits.slice(2);
  }
  return digits;
}

function getEncryptionKey(rawKey?: string): Buffer {
  const effectiveKey = rawKey || process.env.PII_ENCRYPTION_KEY || process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET;
  if (!effectiveKey) {
    throw new Error('PII_ENCRYPTION_KEY is required to encrypt or decrypt sensitive data.');
  }

  if (/^[a-f0-9]{64}$/i.test(effectiveKey)) {
    return Buffer.from(effectiveKey, 'hex');
  }

  const utf8Key = Buffer.from(effectiveKey, 'utf8');
  if (utf8Key.length === 32) {
    return utf8Key;
  }

  return crypto.createHash('sha256').update(effectiveKey).digest();
}

export function encryptAadharNumber(value: string | null | undefined, rawKey?: string): string | null {
  if (!value) return null;
  if (value.startsWith(`${AADHAR_ENCRYPTION_PREFIX}:`)) return value;

  const normalized = normalizeAadharNumber(value);
  if (!normalized) return null;

  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getEncryptionKey(rawKey), iv);
  const encrypted = Buffer.concat([cipher.update(normalized, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();

  return [
    AADHAR_ENCRYPTION_PREFIX,
    iv.toString('base64url'),
    tag.toString('base64url'),
    encrypted.toString('base64url'),
  ].join(':');
}

export function decryptAadharNumber(value: string | null | undefined, rawKey?: string): string | null {
  if (!value) return null;
  if (!value.startsWith(`${AADHAR_ENCRYPTION_PREFIX}:`)) {
    const normalized = normalizeAadharNumber(value);
    return normalized || null;
  }

  const [, version, ivValue, tagValue, encryptedValue] = value.split(':');
  if (version !== 'v1' || !ivValue || !tagValue || !encryptedValue) {
    return null;
  }

  try {
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      getEncryptionKey(rawKey),
      Buffer.from(ivValue, 'base64url'),
    );
    decipher.setAuthTag(Buffer.from(tagValue, 'base64url'));

    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(encryptedValue, 'base64url')),
      decipher.final(),
    ]).toString('utf8');

    return normalizeAadharNumber(decrypted);
  } catch (error) {
    console.warn('[PII] Failed to decrypt Aadhaar number:', error instanceof Error ? error.message : error);
    return null;
  }
}

export function maskAadharNumber(value: string | null | undefined): string | null {
  if (!value) return null;
  if (value.startsWith(`${AADHAR_ENCRYPTION_PREFIX}:`)) {
    const decrypted = decryptAadharNumber(value);
    if (decrypted) return maskAadharNumber(decrypted);
    return 'XXXX XXXX ****';
  }
  const normalized = normalizeAadharNumber(value);
  if (!normalized) return null;
  const lastFour = normalized.slice(-4);
  return `XXXX XXXX ${lastFour}`;
}

export function isMaskedAadharNumber(value: string | null | undefined): boolean {
  if (!value) return false;
  const trimmed = value.trim();
  return /^X{4}\s*X{4}\s*\d{4}$/i.test(trimmed) || /^X{6,}/i.test(trimmed);
}

export function maskPan(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (trimmed.length < 4) return trimmed;
  const lastFour = trimmed.slice(-4);
  return `XXXXXX${lastFour}`;
}

export function isMaskedPan(value: string | null | undefined): boolean {
  if (!value) return false;
  const trimmed = value.trim();
  return Boolean(trimmed.length === 10 && /^X{6}/i.test(trimmed));
}

const FIELD_ENCRYPTION_PREFIX = 'enc:field:v1';

export class PiiDecryptionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PiiDecryptionError';
  }
}

export function encryptField(value: string | null | undefined, rawKey?: string): string | null {
  if (!value) return null;
  if (value.startsWith(`${FIELD_ENCRYPTION_PREFIX}:`)) return value;

  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getEncryptionKey(rawKey), iv);
  const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();

  return [
    FIELD_ENCRYPTION_PREFIX,
    iv.toString('base64url'),
    tag.toString('base64url'),
    encrypted.toString('base64url'),
  ].join(':');
}

export function decryptField(value: string | null | undefined, rawKey?: string): string | null {
  if (!value) return null;
  if (!value.startsWith(`${FIELD_ENCRYPTION_PREFIX}:`)) {
    return value;
  }

  const parts = value.split(':');
  if (parts.length !== 6 || parts[2] !== 'v1') {
    throw new PiiDecryptionError('Malformed encrypted field payload.');
  }
  const [, , , ivValue, tagValue, encryptedValue] = parts;
  if (!ivValue || !tagValue || !encryptedValue) {
    throw new PiiDecryptionError('Malformed encrypted field payload.');
  }

  try {
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      getEncryptionKey(rawKey),
      Buffer.from(ivValue, 'base64url'),
    );
    decipher.setAuthTag(Buffer.from(tagValue, 'base64url'));

    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(encryptedValue, 'base64url')),
      decipher.final(),
    ]).toString('utf8');

    return decrypted;
  } catch (err) {
    console.warn('[PII] Failed to decrypt field:', err instanceof Error ? err.message : err);
    throw new PiiDecryptionError(
      err instanceof Error ? `Failed to decrypt field: ${err.message}` : 'Failed to decrypt field.',
    );
  }
}

