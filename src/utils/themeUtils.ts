import type { ChatThemeId, ThemeMode } from '../types/agent';

export interface ChatThemeConfig {
  id: ChatThemeId;
  name: string;
  description: string;
  swatchLight: string;
  swatchDark: string;
  accentHex: string;
  userBubbleLight: string;
  userBubbleDark: string;
  assistantBubbleLight: string;
  assistantBubbleDark: string;
}

export const CHAT_THEMES: Record<ChatThemeId, ChatThemeConfig> = {
  frost: {
    id: 'frost',
    name: 'Liquid Frost',
    description: 'Clean mineral glass with crisp obsidian & snow contrast',
    swatchLight: '#E2E8F0',
    swatchDark: '#1E293B',
    accentHex: '#0EA5E9',
    userBubbleLight: 'linear-gradient(180deg, #1E293B 0%, #0F172A 100%)',
    userBubbleDark: 'linear-gradient(180deg, #0284C7 0%, #0369A1 100%)',
    assistantBubbleLight:
      'linear-gradient(155deg, rgba(255,255,255,0.82) 0%, rgba(248,251,255,0.68) 100%)',
    assistantBubbleDark:
      'linear-gradient(155deg, rgba(22,31,48,0.86) 0%, rgba(15,23,42,0.78) 100%)',
  },
  sky: {
    id: 'sky',
    name: 'Nordic Sky',
    description: 'Cerulean glacier tint with cobalt chat depth',
    swatchLight: '#BAE6FD',
    swatchDark: '#0C4A6E',
    accentHex: '#0284C7',
    userBubbleLight: 'linear-gradient(180deg, #0369A1 0%, #075985 100%)',
    userBubbleDark: 'linear-gradient(180deg, #0EA5E9 0%, #0284C7 100%)',
    assistantBubbleLight:
      'linear-gradient(155deg, rgba(240,249,255,0.88) 0%, rgba(224,242,254,0.72) 100%)',
    assistantBubbleDark:
      'linear-gradient(155deg, rgba(12,38,61,0.88) 0%, rgba(15,29,48,0.82) 100%)',
  },
  emerald: {
    id: 'emerald',
    name: 'Emerald Slate',
    description: 'Botanical teal glass for focused study and code review',
    swatchLight: '#A7F3D0',
    swatchDark: '#064E3B',
    accentHex: '#10B981',
    userBubbleLight: 'linear-gradient(180deg, #065F46 0%, #064E3B 100%)',
    userBubbleDark: 'linear-gradient(180deg, #059669 0%, #047857 100%)',
    assistantBubbleLight:
      'linear-gradient(155deg, rgba(236,253,245,0.88) 0%, rgba(209,250,229,0.68) 100%)',
    assistantBubbleDark:
      'linear-gradient(155deg, rgba(11,41,34,0.88) 0%, rgba(12,28,26,0.82) 100%)',
  },
  amber: {
    id: 'amber',
    name: 'Amber Ink',
    description: 'Warm parchment light paired with espresso charcoal',
    swatchLight: '#FDE68A',
    swatchDark: '#78350F',
    accentHex: '#D97706',
    userBubbleLight: 'linear-gradient(180deg, #92400E 0%, #78350F 100%)',
    userBubbleDark: 'linear-gradient(180deg, #D97706 0%, #B45309 100%)',
    assistantBubbleLight:
      'linear-gradient(155deg, rgba(255,251,235,0.9) 0%, rgba(254,243,199,0.7) 100%)',
    assistantBubbleDark:
      'linear-gradient(155deg, rgba(41,30,18,0.88) 0%, rgba(28,22,16,0.82) 100%)',
  },
  violet: {
    id: 'violet',
    name: 'Carbon Indigo',
    description: 'Studio violet haze tuned for late-night builds',
    swatchLight: '#DDD6FE',
    swatchDark: '#3B0764',
    accentHex: '#7C3AED',
    userBubbleLight: 'linear-gradient(180deg, #4C1D95 0%, #3B0764 100%)',
    userBubbleDark: 'linear-gradient(180deg, #7C3AED 0%, #6D28D9 100%)',
    assistantBubbleLight:
      'linear-gradient(155deg, rgba(245,243,255,0.9) 0%, rgba(237,233,254,0.7) 100%)',
    assistantBubbleDark:
      'linear-gradient(155deg, rgba(33,22,56,0.88) 0%, rgba(22,17,38,0.82) 100%)',
  },
};

export const CHAT_THEME_LIST: ChatThemeConfig[] = Object.values(CHAT_THEMES);

export function isValidThemeMode(value: unknown): value is ThemeMode {
  return value === 'light' || value === 'dark';
}

export function isValidChatTheme(value: unknown): value is ChatThemeId {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(CHAT_THEMES, value);
}

export function getChatThemeConfig(id: unknown): ChatThemeConfig {
  if (isValidChatTheme(id)) {
    return CHAT_THEMES[id];
  }
  return CHAT_THEMES.frost;
}
