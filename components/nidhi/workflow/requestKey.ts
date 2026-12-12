'use client';

import { useState } from 'react';

// Keep the same key on retry until fields change or the form resets.
const submissions = new WeakMap<HTMLFormElement, { fields: string; key: string }>();

export function formRequestKey(form: HTMLFormElement) {
  const fields = JSON.stringify(Array.from(new FormData(form).entries()));
  const previous = submissions.get(form);
  if (previous?.fields === fields) return previous.key;
  const key = crypto.randomUUID();
  if (!previous) form.addEventListener('reset', () => submissions.delete(form), { once: true });
  submissions.set(form, { fields, key });
  return key;
}

export function useWorkflowRequestKey() {
  const [key] = useState(() => crypto.randomUUID());
  return key;
}
