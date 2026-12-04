// App type configuration for multi-app architecture
// Each admin is assigned to one appType and only sees that application

export type AppType = 'microlending';

export interface AppConfig {
  id: AppType;
  name: string;
  shortName: string;
  icon: string;
  description: string;
  primaryColor: string;
  primaryDark: string;
  primaryLight: string;
  accentColor: string;
  logoText: [string, string]; // [first part, highlighted part]
}

export const APP_CONFIGS: Record<AppType, AppConfig> = {
  microlending: {
    id: 'microlending',
    name: 'Micro Lending',
    shortName: 'ML',
    icon: 'account_balance',
    description: 'Manage micro-loans, collections, penalties, and customer portfolios.',
    primaryColor: '#7D287E',
    primaryDark: '#5A195B',
    primaryLight: '#F9F1FA',
    accentColor: '#FCF6AB',
    logoText: ['Zolo', 'Fund'],
  },
};

export const SAMURAI_MICROLENDING_CONFIG: AppConfig = {
  id: 'microlending',
  name: 'Micro Lending',
  shortName: 'ML',
  icon: 'account_balance',
  description: 'Manage micro-loans, collections, penalties, and customer portfolios.',
  primaryColor: '#E67E22',
  primaryDark: '#D35400',
  primaryLight: '#FFF3E6',
  accentColor: '#F39C12',
  logoText: ['Zolo', 'Fund'],
};

export function getAppConfig(appType: string, isSamurai: boolean = false): AppConfig {
  if (isSamurai && appType === 'microlending') {
    return SAMURAI_MICROLENDING_CONFIG;
  }
  return APP_CONFIGS[appType as AppType] || (isSamurai ? SAMURAI_MICROLENDING_CONFIG : APP_CONFIGS.microlending);
}

// Generate CSS custom properties for a given app theme
export function getAppThemeCSS(config: AppConfig): Record<string, string> {
  return {
    '--primary': config.primaryColor,
    '--primary-dark': config.primaryDark,
    '--primary-light': config.primaryLight,
    '--accent': config.accentColor,
  };
}
