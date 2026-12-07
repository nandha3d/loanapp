import { domainToASCII } from 'node:url';
import { z } from 'zod';

export const provisioningRequestId = z.string().uuid();

const domainLabel = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const proposedDomain = z.string().trim().max(253).transform((domain, context) => {
  if (!domain) return null;
  const normalized = /^[\p{L}\p{N}.-]+$/u.test(domain) ? domainToASCII(domain).toLowerCase() : '';
  const labels = normalized.split('.');
  if (normalized.length > 253 || labels.length < 2 || !labels.every((label) => domainLabel.test(label)) ||
      !/[a-z]/.test(labels.at(-1) ?? '') || /\.(?:local|localhost|internal)$/.test(normalized)) {
    context.addIssue({ code: 'custom', message: 'invalidDomain' });
    return z.NEVER;
  }
  return normalized;
});

export const provisioningRequest = z.object({
  id: provisioningRequestId,
  slug: z.string().trim().toLowerCase().regex(/^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/),
  legalName: z.string().trim().min(2).max(160),
  companyId: z.string().trim().toUpperCase().regex(/^[A-Z0-9][A-Z0-9/-]{2,47}$/),
  contact: z.string().trim().toLowerCase().email().max(254),
  domain: proposedDomain,
  environment: z.enum(['local_demo', 'hosted_uat']),
  plan: z.string().trim().min(1).max(48),
  branchCount: z.string().regex(/^[1-9][0-9]{0,3}$/).transform(Number),
}).strict().superRefine((request, context) => {
  if ((request.environment === 'hosted_uat') !== Boolean(request.domain)) {
    context.addIssue({ code: 'custom', path: ['domain'], message: 'invalidDomain' });
  }
});

export type ProvisioningRequestInput = z.output<typeof provisioningRequest>;
