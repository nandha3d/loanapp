export const onboardingSteps = ['personal', 'contact', 'documents', 'duplicates', 'membership', 'submit'] as const;
export type OnboardingStep = typeof onboardingSteps[number];
