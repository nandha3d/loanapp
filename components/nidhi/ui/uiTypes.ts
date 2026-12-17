export type UiSize = 'sm' | 'md' | 'lg';

export type UiTone = 'primary' | 'info' | 'success' | 'warning' | 'danger' | 'neutral';

export function toneClass(tone: UiTone = 'primary'): string {
  return `nidhi-tone nidhi-tone--${tone}`;
}
