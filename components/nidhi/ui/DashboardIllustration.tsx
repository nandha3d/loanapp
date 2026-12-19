import { useId } from 'react';
import type { UiSize } from './uiTypes';

export type IllustrationVariant = 'growth-coins' | 'vault-shield' | 'ledger-pulse' | 'kyc-checklist' | 'company-pillar';

export function DashboardIllustration({
  variant = 'growth-coins',
  size = 'md',
}: {
  variant?: IllustrationVariant;
  size?: UiSize;
}) {
  const uid = useId().replace(/:/g, '');
  const barGradId = `nidhi-bar-${uid}`;
  const coinGradId = `nidhi-coin-${uid}`;
  const haloGradId = `nidhi-halo-${uid}`;

  return (
    <div className={`nidhi-illus nidhi-illus--${variant} nidhi-illus--${size}`} aria-hidden="true">
      {variant === 'growth-coins' && (
        <svg viewBox="0 0 220 132" className="nidhi-illus__svg" fill="none">
          <defs>
            <radialGradient id={haloGradId} cx="50%" cy="50%" r="50%">
              <stop offset="0%" className="nidhi-illus__stop-tint" />
              <stop offset="100%" className="nidhi-illus__stop-fade" />
            </radialGradient>
            <linearGradient id={barGradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" className="nidhi-illus__stop-primary" />
              <stop offset="100%" className="nidhi-illus__stop-dark" />
            </linearGradient>
            <linearGradient id={coinGradId} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" className="nidhi-illus__stop-gold-light" />
              <stop offset="100%" className="nidhi-illus__stop-gold" />
            </linearGradient>
          </defs>

          <circle cx="104" cy="68" r="60" fill={`url(#${haloGradId})`} />
          <ellipse cx="106" cy="112" rx="84" ry="10" className="nidhi-illus__ground" />

          {/* Ascending chart bars */}
          <rect x="34" y="84" width="16" height="24" rx="5" fill={`url(#${barGradId})`} opacity="0.65" />
          <rect x="56" y="72" width="16" height="36" rx="5" fill={`url(#${barGradId})`} opacity="0.78" />
          <rect x="78" y="56" width="16" height="52" rx="5" fill={`url(#${barGradId})`} opacity="0.88" />
          <rect x="100" y="40" width="16" height="68" rx="5" fill={`url(#${barGradId})`} opacity="0.95" />
          <rect x="122" y="28" width="16" height="80" rx="5" fill={`url(#${barGradId})`} />

          {/* Upward growth arrow */}
          <path
            d="M36 66 C66 56, 98 38, 134 14"
            className="nidhi-illus__arrow-stroke"
            strokeWidth="4.5"
            strokeLinecap="round"
          />
          <path
            d="M123 14 L137 12 L134 26"
            className="nidhi-illus__arrow-stroke"
            strokeWidth="4.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Stacked coin pillar 1 */}
          <rect x="148" y="72" width="30" height="36" rx="6" fill={`url(#${coinGradId})`} />
          <ellipse cx="163" cy="72" rx="15" ry="5.5" className="nidhi-illus__coin-top" />
          <ellipse cx="163" cy="83" rx="15" ry="4" className="nidhi-illus__coin-rib" />
          <ellipse cx="163" cy="95" rx="15" ry="4" className="nidhi-illus__coin-rib" />

          {/* Stacked coin pillar 2 */}
          <rect x="170" y="88" width="26" height="22" rx="5" fill={`url(#${coinGradId})`} />
          <ellipse cx="183" cy="88" rx="13" ry="4.5" className="nidhi-illus__coin-top" />
          <ellipse cx="183" cy="98" rx="13" ry="3.5" className="nidhi-illus__coin-rib" />
        </svg>
      )}

      {variant === 'vault-shield' && (
        <svg viewBox="0 0 180 120" className="nidhi-illus__svg" fill="none">
          <defs>
            <linearGradient id={barGradId} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" className="nidhi-illus__stop-primary" />
              <stop offset="100%" className="nidhi-illus__stop-dark" />
            </linearGradient>
          </defs>
          <circle cx="92" cy="60" r="52" className="nidhi-illus__halo-circle" />
          <path
            d="M92 16 L132 32 V62 C132 86 114 102 92 110 C70 102 52 86 52 62 V32 L92 16 Z"
            fill={`url(#${barGradId})`}
          />
          <path
            d="M76 62 L87 73 L110 49"
            className="nidhi-illus__check-stroke"
            strokeWidth="5.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      )}

      {variant === 'ledger-pulse' && (
        <svg viewBox="0 0 180 120" className="nidhi-illus__svg" fill="none">
          <defs>
            <linearGradient id={barGradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" className="nidhi-illus__stop-primary" />
              <stop offset="100%" className="nidhi-illus__stop-dark" />
            </linearGradient>
          </defs>
          <circle cx="92" cy="60" r="52" className="nidhi-illus__halo-circle" />
          <rect x="44" y="28" width="96" height="68" rx="12" fill={`url(#${barGradId})`} opacity="0.16" />
          <path
            d="M42 74 C60 74, 68 48, 86 48 C102 48, 108 82, 124 62 C132 52, 138 38, 150 34"
            className="nidhi-illus__arrow-stroke"
            strokeWidth="5"
            strokeLinecap="round"
          />
          <circle cx="150" cy="34" r="5.5" className="nidhi-illus__coin-top" />
        </svg>
      )}

      {variant === 'kyc-checklist' && (
        <svg viewBox="0 0 220 180" className="nidhi-illus__svg" fill="none">
          <defs>
            <linearGradient id={barGradId} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" className="nidhi-illus__stop-primary" />
              <stop offset="100%" className="nidhi-illus__stop-dark" />
            </linearGradient>
            <radialGradient id={haloGradId} cx="50%" cy="50%" r="50%">
              <stop offset="0%" className="nidhi-illus__stop-tint" />
              <stop offset="100%" className="nidhi-illus__stop-fade" />
            </radialGradient>
          </defs>
          <circle cx="110" cy="92" r="78" fill={`url(#${haloGradId})`} />
          <rect x="44" y="24" width="106" height="134" rx="14" className="nidhi-illus__card-bg" />
          <rect x="74" y="14" width="46" height="18" rx="7" fill={`url(#${barGradId})`} />
          <circle cx="66" cy="58" r="9" className="nidhi-illus__badge-success" />
          <path d="M62 58 L65 61 L71 55" className="nidhi-illus__check-stroke" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="84" y="54" width="50" height="7" rx="3.5" className="nidhi-illus__line-bar" />
          <circle cx="66" cy="88" r="9" className="nidhi-illus__badge-success" />
          <path d="M62 88 L65 91 L71 85" className="nidhi-illus__check-stroke" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="84" y="84" width="46" height="7" rx="3.5" className="nidhi-illus__line-bar" />
          <circle cx="66" cy="118" r="9" className="nidhi-illus__badge-success" />
          <path d="M62 118 L65 121 L71 115" className="nidhi-illus__check-stroke" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="84" y="114" width="40" height="7" rx="3.5" className="nidhi-illus__line-bar" />
          <circle cx="152" cy="118" r="30" fill={`url(#${barGradId})`} />
          <circle cx="152" cy="110" r="10" className="nidhi-illus__check-stroke" strokeWidth="0" fill="currentColor" opacity="0.92" />
          <circle cx="152" cy="110" r="9" className="nidhi-illus__avatar-head" />
          <path d="M136 134 C139 124, 165 124, 168 134" className="nidhi-illus__avatar-head" />
          <path d="M174 126 L190 132 V144 C190 154 182 160 174 164 C166 160 158 154 158 144 V132 L174 126 Z" className="nidhi-illus__badge-success" />
          <path d="M168 144 L172 148 L180 139" className="nidhi-illus__check-stroke" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )}

      {variant === 'company-pillar' && (
        <svg viewBox="0 0 220 132" className="nidhi-illus__svg" fill="none">
          <defs>
            <radialGradient id={haloGradId} cx="50%" cy="55%" r="50%">
              <stop offset="0%" className="nidhi-illus__stop-tint" />
              <stop offset="100%" className="nidhi-illus__stop-fade" />
            </radialGradient>
            <linearGradient id={barGradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" className="nidhi-illus__stop-primary" />
              <stop offset="100%" className="nidhi-illus__stop-dark" />
            </linearGradient>
          </defs>
          <circle cx="110" cy="70" r="60" fill={`url(#${haloGradId})`} />
          <ellipse cx="110" cy="112" rx="88" ry="9" className="nidhi-illus__ground" />
          {/* Left & right soft foliage */}
          <circle cx="48" cy="84" r="16" className="nidhi-illus__badge-success" opacity="0.22" />
          <circle cx="38" cy="94" r="11" className="nidhi-illus__badge-success" opacity="0.34" />
          <rect x="46" y="92" width="4" height="18" rx="2" className="nidhi-illus__line-bar" />
          <circle cx="174" cy="82" r="17" className="nidhi-illus__badge-success" opacity="0.22" />
          <circle cx="185" cy="93" r="11" className="nidhi-illus__badge-success" opacity="0.34" />
          <rect x="172" y="91" width="4" height="19" rx="2" className="nidhi-illus__line-bar" />
          {/* Classical facade */}
          <path d="M58 50 L110 20 L162 50 Z" fill={`url(#${barGradId})`} />
          <path d="M72 47 L110 26 L148 47 Z" className="nidhi-illus__avatar-head" opacity="0.2" />
          <rect x="56" y="50" width="108" height="8" rx="3" className="nidhi-illus__line-bar" />
          {/* Pillars */}
          <rect x="66" y="58" width="11" height="40" rx="3" className="nidhi-illus__card-bg" />
          <rect x="88" y="58" width="11" height="40" rx="3" className="nidhi-illus__card-bg" />
          <rect x="121" y="58" width="11" height="40" rx="3" className="nidhi-illus__card-bg" />
          <rect x="143" y="58" width="11" height="40" rx="3" className="nidhi-illus__card-bg" />
          {/* Entrance arch */}
          <rect x="103" y="72" width="14" height="26" rx="7" fill={`url(#${barGradId})`} opacity="0.88" />
          {/* Steps */}
          <rect x="54" y="98" width="112" height="6" rx="2.5" className="nidhi-illus__card-bg" />
          <rect x="46" y="104" width="128" height="7" rx="3" fill={`url(#${barGradId})`} opacity="0.28" />
        </svg>
      )}
    </div>
  );
}
