import { serverFetch } from '@/lib/api-client/server';
import prisma from '@/lib/db';
import { getDefaultTenantId, getSetting, getUserAppType } from '@/lib/tenant';
import { isBulletTermEnabled, isInterestOnlyEnabled } from '@/lib/features';
import { getDictionary } from '@/lib/i18n';
import LoanForm from './LoanForm';
import { auth } from '@/lib/auth';
import { getActiveBranchId, branchScopeWhere } from '@/lib/branch';
import { notFound } from 'next/navigation';

export default async function NewLoanPage({
  searchParams
}: {
  searchParams: Promise<{ customerId?: string }>
}) {
  const resolvedSearchParams = await searchParams;
  const tenantId = await getDefaultTenantId();
  const appType = await getUserAppType();
  const dict = await getDictionary(tenantId);
  const session = await auth();
  const userId = session?.user?.id;
  const user = userId ? await prisma.user.findUnique({
    where: { id: userId },
    select: { role: true, bypassLoanApproval: true }
  }) : null;
  const userRole = user?.role || (session?.user as any)?.role || 'agent';
  const bypassLoanApproval = userRole === 'agent' ? Boolean(user?.bypassLoanApproval) : true;
  
  const [customersRes, rawPackagesRes, defaultPenalty, currencySymbol, routesRes, agentsRes, interestOnlyEnabled, bulletTermEnabled] = await Promise.all([
    serverFetch<any>('/customers?status=active&page=1&limit=1000'),
    serverFetch<any>('/packages'),
    getSetting(tenantId, 'default_penalty_per_day', '50'),
    getSetting(tenantId, 'currency_symbol', '₹'),
    serverFetch<any>('/routes'),
    serverFetch<any>('/agents'),
    isInterestOnlyEnabled(tenantId),
    isBulletTermEnabled(tenantId),
  ]);

  const customers = customersRes?.data || [];
  const rawPackages = rawPackagesRes?.data || [];
  const routes = routesRes?.data || routesRes || [];
  const agents = agentsRes?.data || agentsRes || [];
  const goldMaster = { ornamentTypes: [], ornamentSpecs: [], bankNames: [] };
  const goldConfig = null;

  const packages = rawPackages.map((p: any) => ({
    ...p,
    principal: p.principal.toString(),
    deduction: p.deduction.toString(),
    perInstalment: p.perInstalment.toString(),
    penaltyRate: p.penaltyRate.toString(),
  }));

  let agentFloatBalance: number | null = null;
  if (session?.user?.id) {
    const account = await prisma.agentAccount.findFirst({
      where: { tenantId, appType, agentId: session.user.id },
      select: { balance: true },
    }).catch(() => null);
    if (account) {
      agentFloatBalance = Number(account.balance ?? 0);
    }
  }

  return (
    <LoanForm
      customers={customers}
      packages={packages} 
      defaultPenalty={Number(defaultPenalty)}
      currencySymbol={currencySymbol}
      preSelectedCustomerId={resolvedSearchParams.customerId}
      routes={routes}
      agents={agents}
      dict={dict}
      appType={appType}
      viewerRole={userRole}
      goldMaster={goldMaster}
      goldConfig={goldConfig}
      interestOnlyEnabled={interestOnlyEnabled}
      bulletTermEnabled={bulletTermEnabled}
      agentFloatBalance={agentFloatBalance}
      bypassLoanApproval={bypassLoanApproval}
    />
  );
}

