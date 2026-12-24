'use server';
import { planCatalogScope } from '@/lib/planCatalogScope';


import { redirect } from 'next/navigation';
import { auth } from '@/lib/auth';
import prisma from '@/lib/db';
import { calculateVerticalSubscriptionPricing } from '@/lib/pricing';
import {
  RazorpayApiError,
  createRazorpayPlan,
  createRazorpaySubscription,
  getConfiguredRazorpayPlanId,
  getRazorpaySubscription,
  getSubscriptionCheckoutPath,
  normalizeBillingCycle,
  normalizeRazorpayPlanId,
} from '@/lib/razorpay';
import { getSubscription, normalizeEnabledModules } from '@/lib/subscription';
import { getDefaultTenantId } from '@/lib/tenant';

type CheckoutResult = { error: string } | undefined;

function parseStringList(value: unknown): string[] {
  if (Array.isArray(value)) return value.filter((item): item is string => typeof item === 'string');
  if (typeof value !== 'string') return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === 'string')
      : [];
  } catch {
    return [];
  }
}

function validateCheckoutUrl(value: string | null): string | null {
  if (!value) return null;
  if (value.startsWith('/subscribe?sub=sub_')) return value;
  if (process.env.RAZORPAY_MOCK_CHECKOUT === 'true' && value.startsWith('/portal/billing/')) {
    return value;
  }
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.hostname === 'rzp.io' ? url.toString() : null;
  } catch {
    return null;
  }
}

export async function initiateCheckout(planId: string, cycle: string = 'monthly'): Promise<CheckoutResult> {
  const billingCycle = normalizeBillingCycle(cycle);
  const session = await auth();
  if (!session?.user) return { error: 'Please sign in again to continue.' };

  const sessionUser = session.user as { role?: string; tenantId?: string | null };
  const role = sessionUser.role;
  if (role !== 'superadmin' && role !== 'developer' && role !== 'admin') {
    return { error: 'Only a workspace owner or administrator can manage billing.' };
  }
  if (!/^[a-z0-9_-]{1,50}$/i.test(planId)) return { error: 'Invalid subscription plan.' };

  // Billing must remain reachable after the normal tenant resolver begins
  // returning HTTP 402 for Server Actions. Non-developers can only bill the
  // tenant embedded in their authenticated session.
  const tenantId = role === 'developer'
    ? await getDefaultTenantId()
    : (sessionUser.tenantId || await getDefaultTenantId());
  if (!tenantId) return { error: 'No workspace is associated with this account.' };
  const current = await getSubscription(tenantId);
  if (!current) return { error: 'No subscription is configured for this workspace.' };
  if (current.plan === 'lifetime' || current.tenant?.customDomain) {
    return { error: 'This custom-domain workspace has lifetime access and does not require checkout.' };
  }
  if (current.status === 'authenticated' && current.razorpaySubId && current.plan === planId) {
    return { error: 'Razorpay payment authorization is already complete. Your first charge is scheduled for the end of the trial.' };
  }
  if (
    current.status === 'active' &&
    current.razorpaySubId &&
    current.currentPeriodEnd &&
    current.currentPeriodEnd >= new Date() &&
    current.plan === planId
  ) {
    return { error: 'A recurring subscription is already active for this plan.' };
  }

  const catalog = await prisma.subscriptionPlanCatalog.findFirst({
    where: { plan: planId, isActive: true, AND: [planCatalogScope(current.enabledModules)], monthlyPrice: { gt: 0 } },
  });
  if (!catalog) return { error: 'That paid plan is no longer available.' };

  let checkoutUrl: string | null = null;
  try {
    // Reuse an unfinished Razorpay subscription so retries for the same plan do not create
    // multiple mandates for the same tenant.
    if (current.razorpaySubId?.startsWith('sub_')) {
      const existing = await getRazorpaySubscription(current.razorpaySubId);
      const existingPlan = existing?.notes?.loantrack_plan;
      const existingCycle = normalizeBillingCycle(existing?.notes?.loantrack_cycle);
      if (existing && (!existingPlan || existingPlan === planId) && existingCycle === billingCycle) {
        if (['created', 'pending', 'halted'].includes(existing.status)) {
          checkoutUrl = validateCheckoutUrl(getSubscriptionCheckoutPath(existing));
          if (!checkoutUrl) {
            return { error: 'The existing Razorpay checkout link is unavailable. Please contact support.' };
          }
        } else if (['authenticated', 'active'].includes(existing.status) && current.plan === planId) {
          return { error: 'This recurring payment is already authorized in Razorpay.' };
        }
      }
    }

    if (!checkoutUrl) {
      // A plan pinned by an operator wins — first the one saved against this
      // catalog row in Developer → Billing → Pricing, then the environment.
      // Both name an existing, immutable Razorpay plan, so checkout needs no
      // write access to the Plans API and retries stop littering the account
      // with one new plan per attempt. Falls back to minting a plan from this
      // tenant's computed total.
      let razorpayPlanId: string | null;
      if (billingCycle === 'yearly') {
        // Yearly has no on-demand fallback: it needs the Razorpay yearly plan a
        // developer pinned in Developer → Billing → Pricing.
        razorpayPlanId = (catalog.yearlyPrice ?? 0) > 0
          ? normalizeRazorpayPlanId(catalog.razorpayYearlyPlanId)
          : null;
        if (!razorpayPlanId) return { error: 'Yearly billing is not available for this plan.' };
      } else {
        razorpayPlanId =
          normalizeRazorpayPlanId(catalog.razorpayPlanId) ??
          getConfiguredRazorpayPlanId(catalog.plan);
      }
      if (!razorpayPlanId) {
        const enabledModules = normalizeEnabledModules(current.enabledModules);
        // Add-ons are bundled into plans and add no price.
        const addonsPrice = 0;
        const pricing = calculateVerticalSubscriptionPricing(
          catalog.monthlyPrice,
          enabledModules,
          addonsPrice,
        );

        razorpayPlanId = await createRazorpayPlan({
          tenantId,
          planId: catalog.plan,
          displayName: catalog.displayName,
          amountRupees: pricing.totalMonthlyPrice,
        });
      }
      // Immediate payment: charge at checkout so the subscription is paid and activated now,
      // without deferring the first charge to the end of the trial period.
      const subscription = await createRazorpaySubscription(catalog.plan, tenantId, {
        razorpayPlanId,
        startAt: undefined,
        billingCycle,
      });

      await prisma.tenantSubscription.update({
        where: { tenantId },
        data: { razorpaySubId: subscription.id },
      });
      checkoutUrl = validateCheckoutUrl(getSubscriptionCheckoutPath(subscription));
    }
  } catch (error) {
    console.error('Checkout initialization failed', {
      tenantId,
      message: error instanceof Error ? error.message : 'Unknown error',
    });
    // Billing is owner/admin-only, so the operator seeing this message is the
    // person who can fix a misconfiguration.
    if (error instanceof RazorpayApiError) {
      if (error.code === 'KEYS_MISSING') {
        return { error: 'Razorpay is not configured for this deployment. Configure your API keys in Developer Payment Settings, then try again.' };
      }
      if (error.status === 401) {
        return { error: 'Razorpay rejected the API credentials for this deployment. Verify your Key ID and Secret in Developer Payment Settings, then try again.' };
      }
      return { error: `Razorpay could not start this checkout: ${error.message}` };
    }
    return { error: 'Payment checkout could not be started. Please try again or contact support.' };
  }

  if (!checkoutUrl) {
    return { error: 'Razorpay did not provide a valid checkout link. Please try again.' };
  }

  // redirect() throws by design in Next.js, so it must remain outside the
  // checkout error handler.
  redirect(checkoutUrl);
}
