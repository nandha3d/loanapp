'use client';

import EmbeddedComplianceSubmitter, {
  type RecordedPolicyDecisionResult,
} from '@/components/nidhi/workflow/EmbeddedComplianceSubmitter';
import type { en } from '@/i18n/en';

export type { RecordedPolicyDecisionResult };

export type CustomerDecisionRuleConfig = {
  kind: string;
  label: string;
  rules: readonly string[];
  existingObligationRequired?: boolean;
};

type PanelProps = {
  copy: typeof en.nidhi;
  activeBranchId: string;
  language?: string;
  reviewerRole: 'maker' | 'checker' | null;
  title: string;
  targetKind: string;
  rules: readonly string[];
  existingObligationRequired?: boolean;
  buildTarget: () => Record<string, unknown> | null;
  onRecorded?: (decision: RecordedPolicyDecisionResult) => void;
};

export default function CustomerPolicyDecisionPanel({ buildTarget, ...props }: PanelProps) {
  if (!props.reviewerRole) return null;
  const fields = buildTarget();
  const target = fields && { kind: props.targetKind, ...fields };
  return (
    <EmbeddedComplianceSubmitter
      copy={props.copy}
      activeBranchId={props.activeBranchId}
      language={props.language}
      reviewerRole={props.reviewerRole}
      title={props.title}
      targetKind={props.targetKind}
      target={target}
      onRecorded={props.onRecorded}
    />
  );
}
