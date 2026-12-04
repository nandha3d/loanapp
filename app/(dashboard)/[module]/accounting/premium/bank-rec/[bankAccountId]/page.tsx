import { auth } from '@/lib/auth';
import { redirect } from 'next/navigation';
import { getDefaultTenantId } from '@/lib/tenant';
import { isPremiumAccountingEnabled } from '@/lib/accounting/premium';
import { getBankAccountDetail, getStatementWithLines } from '../actions';
import WorkspaceClient from './WorkspaceClient';

export default async function BankRecWorkspacePage({ params, searchParams }: {
  params: Promise<{ module: string; bankAccountId: string }>;
  searchParams: Promise<{ statementId?: string }>;
}) {
  const session = await auth();
  if (!session) redirect('/login');
  const { module, bankAccountId } = await params;
  const role = (session.user as any)?.role;
  if (!['admin','superadmin','developer'].includes(role)) redirect(`/${module}`);

  const tenantId = await getDefaultTenantId();
  const enabled = await isPremiumAccountingEnabled(tenantId);
  if (!enabled) redirect(`/${module}/accounting`);

  const bankAccount = await getBankAccountDetail(bankAccountId);
  if (!bankAccount) redirect(`/${module}/accounting/premium/bank-rec`);

  // Get most recent statement, or the one from searchParams
  const { statementId: selectedStatementId } = await searchParams;
  const statementId = selectedStatementId ?? (bankAccount.statements?.[0] as any)?.id;
  const statement = statementId ? await getStatementWithLines(statementId) : null;

  return <WorkspaceClient statement={statement} bankAccount={bankAccount} />;
}
