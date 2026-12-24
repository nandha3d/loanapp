import { containsRawAadhaarPattern } from '@/lib/search/omniSearch';

/**
 * Pluggable Multi-Provider OKYC / Aadhaar eKYC Adapter Catalog (ILP-REQ-019).
 * Preserves Digio as the active live connector while defining provider metadata,
 * write-only encrypted credential keys, and a masked synthetic test guard that
 * rejects any raw 12-digit Aadhaar payload before egress.
 */

export type KycProviderId = 'digio' | 'setu' | 'decentro' | 'karza' | 'signzy' | 'sandbox_co_in';

export interface KycProviderSpec {
  id: KycProviderId;
  name: string;
  status: 'live' | 'adapter_ready';
  supportsAadhaarOkyc: boolean;
  supportsVideoKyc: boolean;
  docsUrl: string;
  settingKeys: {
    environment: string;
    clientId: string;
    clientSecret: string;
    webhookSecret: string;
  };
}

export const KYC_PROVIDER_CATALOG: readonly KycProviderSpec[] = [
  {
    id: 'digio',
    name: 'Digio Aadhaar & Video KYC',
    status: 'live',
    supportsAadhaarOkyc: true,
    supportsVideoKyc: true,
    docsUrl: 'https://www.digio.in/',
    settingKeys: {
      environment: 'kyc_digio_environment',
      clientId: 'kyc_digio_client_id',
      clientSecret: 'kyc_digio_client_secret',
      webhookSecret: 'kyc_digio_webhook_secret',
    },
  },
  {
    id: 'setu',
    name: 'Setu OKYC',
    status: 'adapter_ready',
    supportsAadhaarOkyc: true,
    supportsVideoKyc: false,
    docsUrl: 'https://docs.setu.co/',
    settingKeys: {
      environment: 'kyc_setu_environment',
      clientId: 'kyc_setu_client_id',
      clientSecret: 'kyc_setu_client_secret',
      webhookSecret: 'kyc_setu_webhook_secret',
    },
  },
  {
    id: 'decentro',
    name: 'Decentro KYC Stack',
    status: 'adapter_ready',
    supportsAadhaarOkyc: true,
    supportsVideoKyc: false,
    docsUrl: 'https://docs.decentro.tech/',
    settingKeys: {
      environment: 'kyc_decentro_environment',
      clientId: 'kyc_decentro_client_id',
      clientSecret: 'kyc_decentro_client_secret',
      webhookSecret: 'kyc_decentro_webhook_secret',
    },
  },
  {
    id: 'karza',
    name: 'Perfios Karza Auth',
    status: 'adapter_ready',
    supportsAadhaarOkyc: true,
    supportsVideoKyc: true,
    docsUrl: 'https://www.karza.in/',
    settingKeys: {
      environment: 'kyc_karza_environment',
      clientId: 'kyc_karza_client_id',
      clientSecret: 'kyc_karza_client_secret',
      webhookSecret: 'kyc_karza_webhook_secret',
    },
  },
  {
    id: 'signzy',
    name: 'Signzy Aadhaar API',
    status: 'adapter_ready',
    supportsAadhaarOkyc: true,
    supportsVideoKyc: true,
    docsUrl: 'https://www.signzy.com/',
    settingKeys: {
      environment: 'kyc_signzy_environment',
      clientId: 'kyc_signzy_client_id',
      clientSecret: 'kyc_signzy_client_secret',
      webhookSecret: 'kyc_signzy_webhook_secret',
    },
  },
  {
    id: 'sandbox_co_in',
    name: 'Sandbox.co.in KYC',
    status: 'adapter_ready',
    supportsAadhaarOkyc: true,
    supportsVideoKyc: false,
    docsUrl: 'https://developer.sandbox.co.in/',
    settingKeys: {
      environment: 'kyc_sandbox_environment',
      clientId: 'kyc_sandbox_client_id',
      clientSecret: 'kyc_sandbox_client_secret',
      webhookSecret: 'kyc_sandbox_webhook_secret',
    },
  },
] as const;

export function getKycProviderSpec(id: string | null | undefined): KycProviderSpec | null {
  return KYC_PROVIDER_CATALOG.find((p) => p.id === id) ?? null;
}

/**
 * Synthetic KYC sandbox guard (ILP-REQ-019-AC03, ILP-REQ-034).
 * Never allows a real 12-digit Aadhaar payload into synthetic sandbox tests.
 */
export function runSyntheticKycTest(providerId: KycProviderId, sampleToken: string): {
  ok: boolean;
  providerId: KycProviderId;
  maskedRef?: string;
  error?: string;
} {
  if (containsRawAadhaarPattern(sampleToken)) {
    return {
      ok: false,
      providerId,
      error: 'Raw 12-digit Aadhaar numbers are prohibited in synthetic sandbox testing. Use a dummy fixture token.',
    };
  }
  const spec = getKycProviderSpec(providerId);
  if (!spec) {
    return { ok: false, providerId, error: 'Unsupported KYC provider' };
  }
  return {
    ok: true,
    providerId,
    maskedRef: `SYNTH-${providerId.toUpperCase()}-XXXX`,
  };
}
