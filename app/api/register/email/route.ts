import { registrationPlanWhere } from '@/lib/planCatalogScope';
import { DEFAULT_TRIAL_DAYS, planFeatureUpdate } from '@/lib/planFeatures';
import { NextResponse } from 'next/server';
import prisma from '@/lib/db';
import { hash } from 'bcryptjs';
import { generateTenantSlug } from '@/lib/slug';
import { calculateVerticalSubscriptionPricing, normalizeSelectedModules } from '@/lib/pricing';
import { validateEmail, validateIndianMobile } from '@/lib/validation/contact';
import { sendVerificationEmail } from '@/lib/auth/emailVerification';
import { findUserUniqueConflicts } from '@/lib/userUniqueness';
import {
  createRazorpayPlan,
  createRazorpaySubscription,
  getConfiguredRazorpayPlanId,
  getSubscriptionCheckoutPath,
  normalizeRazorpayPlanId,
} from '@/lib/razorpay';

export async function POST(request: Request) {
  try {
    // Self-registration is disabled once a client's custom domain is claimed.
    const host = request.headers.get('x-zolofund-host') || request.headers.get('host');
    const { getCustomDomainTenantId, isStandaloneDomainHost } = await import('@/lib/tenant');
    if (await getCustomDomainTenantId(host)) {
      return NextResponse.json({ success: false, error: 'Registration is disabled on this domain.' }, { status: 403 });
    }
    // First signup on a client's own (unclaimed) domain claims it as the
    // lifetime owner with all modules — no plan/addons selection needed.
    const standaloneClaim = isStandaloneDomainHost(host);
    const claimDomain = standaloneClaim ? (host || '').toLowerCase().split(':')[0] : null;

    const body = await request.json();
    const {
      businessName,
      ownerName,
      ownerPhone,
      ownerEmail,
      ownerUsername,
      ownerPassword,
      selectedPlan,
      selectedModules = [],
      selectedAddons: _legacyAddons = [],
      paymentOption,
      referralCode,
      whatsappVerificationToken,
    } = body;
    // Add-ons are bundled into plans (planFeatures.ts); any client-sent list is ignored.
    const selectedAddons: string[] = [];

    // Validate fields (username is optional — defaults to the phone number)
    if (!businessName || !ownerName || !ownerPhone || !ownerPassword || (!standaloneClaim && !selectedPlan)) {
      return NextResponse.json(
        { success: false, error: 'Missing required fields' },
        { status: 400 }
      );
    }

    if (!standaloneClaim && (typeof selectedPlan !== 'string' || selectedPlan.length > 50)) {
      return NextResponse.json({ success: false, error: 'Invalid subscription plan' }, { status: 400 });
    }
    if (!Array.isArray(selectedModules) || !Array.isArray(selectedAddons)) {
      return NextResponse.json({ success: false, error: 'Invalid module or add-on selection' }, { status: 400 });
    }

    const emailCheck = validateEmail(ownerEmail);
    if (!emailCheck.ok) {
      return NextResponse.json({ success: false, error: emailCheck.error }, { status: 400 });
    }
    const phoneCheck = validateIndianMobile(ownerPhone);
    if (!phoneCheck.ok) {
      return NextResponse.json({ success: false, error: phoneCheck.error }, { status: 400 });
    }
    const email = emailCheck.value;
    const phone = phoneCheck.value;
    // Phone number doubles as the default login username.
    const username = (typeof ownerUsername === 'string' && ownerUsername.trim())
      ? ownerUsername.trim().toLowerCase()
      : phone;

    const conflicts = await findUserUniqueConflicts({ username, phone, email });
    if (conflicts.length > 0) {
      return NextResponse.json({ success: false, error: conflicts[0].message }, { status: 409 });
    }

    let isWhatsAppVerified = false;
    if (whatsappVerificationToken) {
      const { verifyRegistrationToken } = await import('@/lib/whatsappAuth');
      isWhatsAppVerified = await verifyRegistrationToken(whatsappVerificationToken, phone);
    }

    const ALL_MODULES_LIST = ['microlending', 'autofinance', 'chitfunds', 'goldloan', 'property', 'productfinance'];
    const finalModules = standaloneClaim ? ALL_MODULES_LIST : normalizeSelectedModules(selectedModules);

    // Generate unique slug
    const slug = await generateTenantSlug(businessName, finalModules);

    // Fetch plan details from catalog to set limits & snapshot base price.
    // Standalone claims don't use the catalog (lifetime, all modules, no billing).
    const planCatalog = standaloneClaim
      ? null
      : await prisma.subscriptionPlanCatalog.findFirst({ where: registrationPlanWhere(selectedPlan, finalModules) });

    if (!standaloneClaim && (!planCatalog || !planCatalog.isActive || planCatalog.monthlyPrice < 0)) {
      return NextResponse.json(
        { success: false, error: 'Select an active SaaS plan' },
        { status: 400 }
      );
    }

    const isPaidPlan = !standaloneClaim && Boolean(planCatalog && planCatalog.monthlyPrice > 0);
    const effectivePaymentOption = isPaidPlan ? (paymentOption || 'pay_now') : 'free';

    let basePlanPrice = 0, modulesPrice = 0, addonsPrice = 0, totalMonthlyPrice = 0;
    if (isPaidPlan) {
      const addonsCatalog = await prisma.addonCatalog.findMany({
        where: { addon: { in: selectedAddons } }
      });
      addonsPrice = addonsCatalog.reduce((sum, item) => sum + item.monthlyPrice, 0);
      ({ basePlanPrice, modulesPrice, totalMonthlyPrice } = calculateVerticalSubscriptionPricing(
        planCatalog!.monthlyPrice,
        finalModules,
        addonsPrice
      ));
    }

    // Hash password
    const hashedPassword = await hash(ownerPassword, 10);

    // Run transaction
    const result = await prisma.$transaction(async (tx) => {
      // 1. Create Tenant
      const tenant = await tx.tenant.create({
        data: {
          name: businessName,
          slug,
          status: 'active',
          // Claim the client's domain on first signup → locks future registration.
          ...(claimDomain ? { customDomain: claimDomain } : {}),
        }
      });

      // 2. Create default Branch
      const branch = await tx.branch.create({
        data: {
          tenantId: tenant.id,
          name: 'Head Office',
          code: 'HQ',
          status: 'active',
          enabledModules: JSON.stringify(finalModules)
        }
      });

      // 3. Create TenantSubscription.
      // If the user selected pay_now on a paid plan, trialDays is 0 and payment is initiated.
      // If free plan or standalone claim, trialDays is 0.
      // If trial is explicitly requested, grant trialDays.
      const trialDays = (standaloneClaim || !isPaidPlan || effectivePaymentOption === 'pay_now')
        ? 0
        : (planCatalog!.trialDays || DEFAULT_TRIAL_DAYS);
      const trialEndsAt = trialDays > 0
        ? (() => { const d = new Date(); d.setDate(d.getDate() + trialDays); d.setHours(23,59,59,999); return d; })()
        : null;

      const subscription = await tx.tenantSubscription.create({
        data: {
          tenantId: tenant.id,
          plan: standaloneClaim ? 'lifetime' : selectedPlan,
          status: 'active',
          maxActiveLoans: standaloneClaim ? 999999 : planCatalog!.maxActiveLoans,
          maxAgents: standaloneClaim ? 999 : planCatalog!.maxAgents,
          maxBranches: standaloneClaim ? 999 : planCatalog!.maxBranches,
          enabledModules: JSON.stringify(finalModules),
          selectedAddons: JSON.stringify(standaloneClaim ? [] : selectedAddons),

          // Add-on flags (all off for a fresh standalone claim).
          whatsappSmsEnabled: !standaloneClaim && selectedAddons.includes('whatsapp_sms'),
          kycEnabled: !standaloneClaim && selectedAddons.includes('kyc'),
          gpsTrackingEnabled: !standaloneClaim && selectedAddons.includes('gps_tracking'),
          premiumAccountingEnabled: !standaloneClaim && selectedAddons.includes('premium_accounting'),
          bureauEnabled: !standaloneClaim && selectedAddons.includes('bureau'),
          ...(planCatalog ? planFeatureUpdate(planCatalog, { plan: '' }) : null),

          // Pricing Snapshots (0 for lifetime).
          basePlanPrice,
          modulesPrice,
          addonsPrice,
          totalMonthlyPrice,

          trialEndsAt
        }
      });

      // 4. Create User (superadmin owner)
      const user = await tx.user.create({
        data: {
          tenantId: tenant.id,
          branchId: branch.id,
          name: ownerName,
          phone,
          email,
          username,
          passwordHash: hashedPassword,
          role: 'superadmin',
          appType: finalModules[0],
          // Activated immediately if verified via WhatsApp OTP, otherwise pending email verification
          status: isWhatsAppVerified ? 'active' : 'pending',
          canCreateLoan: true
        }
      });

      // 5. Update branch to link the superadmin owner
      await tx.branch.update({
        where: { id: branch.id },
        data: { superadminId: user.id }
      });

      // Create a join entry in SuperadminBranch table
      await tx.superadminBranch.create({
        data: {
          superadminId: user.id,
          branchId: branch.id,
          assignedById: user.id
        }
      });

      // Add default app settings for branding
      const defaultSettings = [
        { key: 'app_name', value: businessName, group: 'branding' },
        { key: 'app_tagline', value: 'Micro-Lending Management System', group: 'branding' },
        { key: 'logo_url', value: '/assets/logo.svg', group: 'branding' },
        { key: 'primary_color', value: '#F5A623', group: 'branding' },
        { key: 'primary_dark', value: '#E8930C', group: 'branding' },
        { key: 'timezone', value: 'Asia/Kolkata', group: 'system' },
        { key: 'currency', value: 'INR', group: 'system' },
        { key: 'currency_symbol', value: '₹', group: 'system' },
        { key: 'date_format', value: 'dd MMM yyyy', group: 'system' },
        { key: 'midnight_cutoff', value: 'true', group: 'system' },
        { key: 'allow_weekend_collection', value: 'false', group: 'system' },
        { key: 'default_penalty_per_day', value: '50', group: 'penalty' },
        { key: 'penalty_grace_period', value: '0', group: 'penalty' },
        { key: 'penalty_max_cap', value: '0', group: 'penalty' },
        { key: 'customer_code_prefix', value: 'CUS', group: 'general' },
        { key: 'loan_code_prefix', value: 'LN', group: 'general' },
        { key: 'customer_code_counter', value: '0', group: 'general' },
        { key: 'loan_code_counter', value: '0', group: 'general' }
      ];

      await tx.appSetting.createMany({
        data: defaultSettings.map(s => ({
          tenantId: tenant.id,
          ...s
        }))
      });

      // Create an audit log
      await tx.auditLog.create({
        data: {
          tenantId: tenant.id,
          userId: user.id,
          action: 'create',
          entityType: 'tenant',
          entityId: tenant.id,
          newValue: JSON.stringify({ name: businessName, slug, owner: ownerName })
        }
      });

      // Attribution hook: link referral code
      if (referralCode) {
        const affiliate = await tx.affiliate.findUnique({
          where: { code: referralCode }
        });
        if (affiliate) {
          await tx.referral.create({
            data: {
              affiliateId: affiliate.id,
              referredTenantId: tenant.id,
              referredEmail: user.email || username + '@' + tenant.slug + '.com',
              status: 'signup'
            }
          });
        }
      }

      return {
        tenantId: tenant.id,
        tenantSlug: tenant.slug,
        username: user.username,
        userId: user.id,
        ownerEmail: email,
        ownerName,
      };
    });

    // Use platform SMTP for email registration activation so delivery does not
    // depend on Supabase OTP/magic-link mail. If WhatsApp verified, account is already active.
    let emailSent = false;
    let emailError: string | undefined;
    if (!isWhatsAppVerified) {
      const emailResult = await sendVerificationEmail({
        tenantId: result.tenantId,
        email: result.ownerEmail,
        name: result.ownerName,
        userId: result.userId,
      }).catch((e) => {
        console.error('[VERIFY_EMAIL_SEND]', e);
        return { success: false, error: e?.message } as { success: boolean; error?: string };
      });
      emailSent = emailResult.success === true;
      emailError = emailResult.error;

      if (!emailSent) {
        console.error('[VERIFY_EMAIL_SEND] not delivered:', emailError);
      }
    }

    let checkoutUrl: string | null = null;
    if (isPaidPlan && effectivePaymentOption === 'pay_now' && totalMonthlyPrice > 0 && planCatalog) {
      try {
        let razorpayPlanId =
          normalizeRazorpayPlanId(planCatalog.razorpayPlanId) ??
          getConfiguredRazorpayPlanId(planCatalog.plan);
        if (!razorpayPlanId) {
          razorpayPlanId = await createRazorpayPlan({
            tenantId: result.tenantId,
            planId: planCatalog.plan,
            displayName: planCatalog.displayName,
            amountRupees: totalMonthlyPrice,
          });
        }
        const subscription = await createRazorpaySubscription(planCatalog.plan, result.tenantId, {
          razorpayPlanId,
          startAt: undefined, // Charge immediately
        });
        await prisma.tenantSubscription.update({
          where: { tenantId: result.tenantId },
          data: { razorpaySubId: subscription.id },
        });
        checkoutUrl = getSubscriptionCheckoutPath(subscription);
      } catch (rzpErr) {
        console.error('[REGISTER_RAZORPAY_INIT_ERROR]', rzpErr);
      }
    }

    return NextResponse.json(
      {
        success: true,
        requiresVerification: !isWhatsAppVerified,
        activatedImmediately: isWhatsAppVerified,
        emailSent,
        message: isWhatsAppVerified
          ? 'Account created and verified successfully via WhatsApp! You can now log in.'
          : (emailSent
            ? 'Account created. Check your email to verify and activate your account.'
            : 'Account created, but we could not send the verification email. Please use "Resend verification email" on the login page.'),
        tenantId: result.tenantId,
        tenantSlug: result.tenantSlug,
        username: result.username,
        checkoutUrl,
      },
      { status: 201 }
    );
  } catch (err: any) {
    console.error('[EMAIL_REGISTER_ERROR]', err);
    if (err.code === 'P2002') {
      const target = err.meta?.target || '';
      if (target.includes('username')) {
        return NextResponse.json(
          { success: false, error: 'This username already exists.' },
          { status: 409 }
        );
      }
      if (target.includes('phone')) {
        return NextResponse.json(
          { success: false, error: 'This phone number already exists.' },
          { status: 409 }
        );
      }
      if (target.includes('email')) {
        return NextResponse.json(
          { success: false, error: 'This email already exists.' },
          { status: 409 }
        );
      }
    }
    return NextResponse.json(
      { success: false, error: err.message || 'Registration failed' },
      { status: 500 }
    );
  }
}
