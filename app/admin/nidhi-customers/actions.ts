'use server';

import { notFound, redirect } from 'next/navigation';
import { NIDHI_DEVELOPER_CUSTOMERS_PATH } from '@/lib/nidhi/edition';
import { getProvisioningAccess, createProvisioningRequest, validateProvisioningRequest } from '@/lib/nidhi/provisioning';
import { provisioningRequest, provisioningRequestId } from '@/lib/nidhi/provisioningContract';

export async function saveDraft(form: FormData) {
  const actor = await getProvisioningAccess();
  if (actor.kind !== 'allowed') notFound();
  const input = provisioningRequest.safeParse({
    id: form.get('id'),
    slug: form.get('slug'),
    legalName: form.get('legalName'),
    companyId: form.get('companyId'),
    contact: form.get('contact'),
    domain: form.get('domain'),
    environment: form.get('environment'),
    plan: form.get('plan'),
    branchCount: form.get('branchCount'),
  });
  const result = input.success ? await createProvisioningRequest(actor, input.data) : 'invalidRequest';
  redirect(`${NIDHI_DEVELOPER_CUSTOMERS_PATH}?result=${result}`);
}

export async function validateDraft(form: FormData) {
  const actor = await getProvisioningAccess();
  if (actor.kind !== 'allowed') notFound();
  const id = provisioningRequestId.safeParse(form.get('id'));
  const result = id.success ? await validateProvisioningRequest(actor, id.data) : 'invalidRequest';
  redirect(`${NIDHI_DEVELOPER_CUSTOMERS_PATH}?result=${result}`);
}
