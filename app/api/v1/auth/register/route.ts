import { registrationPlanWhere } from '@/lib/planCatalogScope';
import crypto from 'node:crypto';
import { planFeatureUpdate } from '@/lib/planFeatures';
import { NextRequest } from 'next/server';
import prisma from '@/lib/db';
import { hash } from 'bcryptjs';
import { generateTenantSlug } from '@/lib/slug';
import { ok, fail } from '@/lib/api/v1-envelope';
import { issueMobileToken, issueRefreshToken, resolveUserVerticals } from '@/lib/api/v1-auth';
import { calculateVerticalSubscriptionPricing, normalizeSelectedModules } from '@/lib/pricing';
import { validateIndianMobile } from '@/lib/validation/contact';
import { findUserUniqueConflicts } from '@/lib/userUniqueness';

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => null));
    if (!body) {
      return fail('Invalid request body', 400);
    }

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
      referralCode,
      whatsappVerificationToken,
    } = body;
    // Add-ons are bundled into plans (planFeatures.ts); any client-sent list is ignored.
    const selectedAddons: string[] = [];

    // Validate fields (username is optional — defaults to the phone number)
    if (!businessName || !ownerName || !ownerPhone || !selectedPlan) {
      return fail('Missing required fields', 400);
    }

    const phoneCheck = validateIndianMobile(ownerPhone);
    if (!phoneCheck.ok) {
      return fail(phoneCheck.error, 400);
    }
    const phone = phoneCheck.value;

    let isWhatsAppVerified = false;
    if (whatsappVerificationToken) {
      const { verifyRegistrationToken } = await import('@/lib/whatsappAuth');
      isWhatsAppVerified = await verifyRegistrationToken(whatsappVerificationToken, phone);
    }

    const providedPassword = typeof ownerPassword === 'string' ? ownerPassword : '';
    if (!isWhatsAppVerified && !providedPassword) {
      return fail('Missing required fields', 400);
    }
    const effectivePassword =
      providedPassword.trim().length > 0
        ? providedPassword
        : crypto.randomBytes(24).toString('hex');
    // Phone number doubles as the default login username.
    const username = (typeof ownerUsername === 'string' && ownerUsername.trim())
      ? ownerUsername.trim().toLowerCase()
      : phone;
    const rawEmail =
      typeof ownerEmail === 'string' && ownerEmail.trim()
        ? ownerEmail.trim().toLowerCase()
        : username.includes('@')
          ? username
          : null;

    const conflicts = await findUserUniqueConflicts({ username, phone, email: rawEmail });
    if (conflicts.length > 0) {
      return fail(conflicts[0].message, 409);
    }

    const finalModules = normalizeSelectedModules(selectedModules);

    // Generate unique slug
    const slug = await generateTenantSlug(businessName, finalModules);

    // Fetch plan details from catalog
    const planCatalog = await prisma.subscriptionPlanCatalog.findFirst({
      where: registrationPlanWhere(selectedPlan, finalModules)
    });

    if (!planCatalog) {
      return fail(`Selected plan "${selectedPlan}" not found in catalog`, 400);
    }

    const addonsCatalog = await prisma.addonCatalog.findMany({
      where: { addon: { in: selectedAddons } }
    });
    const addonsPrice = addonsCatalog.reduce((sum, item) => sum + item.monthlyPrice, 0);
    const { basePlanPrice, modulesPrice, totalMonthlyPrice } = calculateVerticalSubscriptionPricing(
      planCatalog.monthlyPrice,
      finalModules,
      addonsPrice
    );

    // Hash password
    const hashedPassword = await hash(effectivePassword, 10);

    // Run transaction
    const result = await prisma.$transaction(async (tx) => {
      // 1. Create Tenant
      const tenant = await tx.tenant.create({
        data: {
          name: businessName,
          slug,
          status: 'active'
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

      // 3. Create TenantSubscription
      const trialDays = (planCatalog as any).trialDays ?? 0;
      const trialEndsAt = trialDays > 0
        ? (() => { const d = new Date(); d.setDate(d.getDate() + trialDays); d.setHours(23,59,59,999); return d; })()
        : null;

      await tx.tenantSubscription.create({
        data: {
          tenantId: tenant.id,
          plan: selectedPlan,
          status: 'active',
          maxActiveLoans: planCatalog.maxActiveLoans,
          maxAgents: planCatalog.maxAgents,
          maxBranches: planCatalog.maxBranches,
          enabledModules: JSON.stringify(finalModules),
          selectedAddons: JSON.stringify(selectedAddons),
          
          whatsappSmsEnabled: selectedAddons.includes('whatsapp_sms'),
          kycEnabled: selectedAddons.includes('kyc'),
          gpsTrackingEnabled: selectedAddons.includes('gps_tracking'),
          premiumAccountingEnabled: selectedAddons.includes('premium_accounting'),
          bureauEnabled: selectedAddons.includes('bureau'),
          npaEnabled: selectedAddons.includes('npa'),
          ...(planCatalog ? planFeatureUpdate(planCatalog, { plan: '' }) : null),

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
          ...(rawEmail ? { email: rawEmail } : {}),
          username,
          passwordHash: hashedPassword,
          role: 'superadmin',
          appType: finalModules[0],
          status: 'active',
          canCreateLoan: true
        },
        include: {
          tenant: {
            select: {
              slug: true,
              subscription: {
                select: {
                  gpsTrackingEnabled: true,
                  npaEnabled: true,
                  kycEnabled: true,
                  bureauEnabled: true,
                  premiumAccountingEnabled: true,
                  whatsappSmsEnabled: true,
                  foreclosureEnabled: true,
                  receiptPdfAllowed: true,
                  nachEnabled: true,
                },
              },
            },
          },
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
          newValue: JSON.stringify({ name: businessName, slug, owner: ownerName, source: 'mobile' })
        }
      });

      // Attribution hook: link referral code (mirrors web /api/register/email)
      if (referralCode) {
        const affiliate = await tx.affiliate.findUnique({
          where: { code: referralCode },
        });
        if (affiliate) {
          await tx.referral.create({
            data: {
              affiliateId: affiliate.id,
              referredTenantId: tenant.id,
              referredEmail: user.email || `${username}@${tenant.slug}.com`,
              status: 'signup',
            },
          });
        }
      }

      return user;
    });

    const [token, refreshToken, verticals] = await Promise.all([
      issueMobileToken({
        userId: result.id,
        tenantId: result.tenantId,
        branchId: result.branchId,
        role: result.role,
        appType: result.appType,
      }),
      issueRefreshToken(result.id, result.tenantId).catch(() => null),
      resolveUserVerticals(result),
    ]);

    return ok({
      token,
      refreshToken,
      user: serializeUser(result, verticals),
    });
  } catch (err: any) {
    console.error('[MOBILE_REGISTER_ERROR]', err);
    if (err.code === 'P2002') {
      const target = err.meta?.target || '';
      if (target.includes('username')) {
        return fail('This username already exists.', 409);
      }
      if (target.includes('phone')) {
        return fail('This phone number already exists.', 409);
      }
    }
    return fail(err.message || 'Registration failed', 500);
  }
}

function serializeUser(user: any, verticals: string[] = []) {
  const sub = user.tenant?.subscription;
  return {
    id: user.id,
    name: user.name,
    phone: user.phone,
    email: user.email,
    username: user.username,
    role: user.role,
    branchId: user.branchId,
    appType: user.appType,
    status: user.status,
    totpEnabled: Boolean(user.totpSecret),
    tenantSlug: user.tenant?.slug ?? null,
    gpsTrackingEnabled: Boolean(sub?.gpsTrackingEnabled),
    npaEnabled: Boolean(sub?.npaEnabled),
    kycEnabled: Boolean(sub?.kycEnabled),
    bureauEnabled: Boolean(sub?.bureauEnabled),
    premiumAccountingEnabled: Boolean(sub?.premiumAccountingEnabled),
    whatsappSmsEnabled: Boolean(sub?.whatsappSmsEnabled),
    foreclosureEnabled: Boolean(sub?.foreclosureEnabled),
    receiptPdfAllowed: Boolean(sub?.receiptPdfAllowed),
    nachEnabled: Boolean(sub?.nachEnabled),
    enabledModules: enabledModulesForRole(user.role, user.appType),
    verticals,
  };
}

function enabledModulesForRole(role: string, appType: string): string[] {
  if (appType === 'chitfunds') {
    const chitBase = ['dashboard', 'customers', 'chits', 'collection'];
    if (role === 'agent') return chitBase;
    return [...chitBase, 'accounting', 'reports', 'settings'];
  }
  const base = ['dashboard', 'customers', 'loans', 'collection'];
  if (role === 'agent') return base;
  return [...base, 'approvals', 'analytics', 'chits', 'reports', 'settings'];
}
