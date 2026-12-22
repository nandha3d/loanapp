'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ActionButton } from '@/components/nidhi/ui';
import type { OnboardingAccess } from '@/lib/nidhi/membership/onboarding';
import MemberExitModal, { type MemberModalTarget } from './MemberExitModal';
import MemberNomineeModal from './MemberNomineeModal';
import type { Labels } from './onboardingUi';

export default function MemberProfileQuickActions({
  mode,
  member,
  copy,
  language,
  branch,
  scope,
  access,
  businessDate,
}: {
  mode: 'exit' | 'nominees';
  member: MemberModalTarget;
  copy: Labels;
  language: string;
  branch: string;
  scope: string;
  access: OnboardingAccess;
  businessDate: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);

  return (
    <>
      <ActionButton
        type="button"
        variant="outline-pill"
        size="sm"
        icon={mode === 'exit' ? 'logout' : 'family_restroom'}
        onClick={() => setOpen(true)}
      >
        {mode === 'exit' ? copy.customerMemberExitTitle : copy.customerNomineesTitle}
      </ActionButton>
      {mode === 'exit' ? (
        <MemberExitModal
          open={open}
          onClose={() => setOpen(false)}
          member={member}
          copy={copy}
          language={language}
          branch={branch}
          access={access}
          onCompleted={() => router.refresh()}
        />
      ) : (
        <MemberNomineeModal
          open={open}
          onClose={() => setOpen(false)}
          member={member}
          copy={copy}
          language={language}
          branch={branch}
          scope={scope}
          access={access}
          businessDate={businessDate}
          onCompleted={() => router.refresh()}
        />
      )}
    </>
  );
}
