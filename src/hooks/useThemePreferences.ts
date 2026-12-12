import { useCallback, useEffect, useState } from 'react';
import type { ChatThemeId, ThemeMode } from '../types/agent';
import {
  getChatThemeConfig,
  isValidChatTheme,
  isValidThemeMode,
} from '../utils/themeUtils';

const LS_THEME_MODE = 'markov_theme_mode_v1';
const LS_CHAT_THEME = 'markov_chat_theme_v1';

export function readInitialThemeMode(): ThemeMode {
  try {
    const raw = localStorage.getItem(LS_THEME_MODE);
    return isValidThemeMode(raw) ? raw : 'light';
  } catch {
    return 'light';
  }
}

export function readInitialChatTheme(): ChatThemeId {
  try {
    const raw = localStorage.getItem(LS_CHAT_THEME);
    return isValidChatTheme(raw) ? raw : 'frost';
  } catch {
    return 'frost';
  }
}

export function applyDocumentTheme(mode: ThemeMode, chatTheme: ChatThemeId): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.classList.toggle('dark', mode === 'dark');
  root.dataset.chatTheme = chatTheme;
  root.style.colorScheme = mode;
}

export function useThemePreferences(
  onSyncRemote?: (mode: ThemeMode, chatTheme: ChatThemeId) => Promise<void>
) {
  const [themeMode, setThemeModeState] = useState<ThemeMode>(readInitialThemeMode);
  const [chatTheme, setChatThemeState] = useState<ChatThemeId>(readInitialChatTheme);

  useEffect(() => {
    applyDocumentTheme(themeMode, chatTheme);
    try {
      localStorage.setItem(LS_THEME_MODE, themeMode);
      localStorage.setItem(LS_CHAT_THEME, chatTheme);
    } catch {
      // ignore storage errors
    }
  }, [themeMode, chatTheme]);

  const setThemeMode = useCallback(
    (nextMode: ThemeMode) => {
      setThemeModeState(nextMode);
      if (onSyncRemote) {
        void onSyncRemote(nextMode, chatTheme);
      }
    },
    [chatTheme, onSyncRemote]
  );

  const toggleThemeMode = useCallback(() => {
    const next: ThemeMode = themeMode === 'light' ? 'dark' : 'light';
    setThemeModeState(next);
    if (onSyncRemote) {
      void onSyncRemote(next, chatTheme);
    }
  }, [themeMode, chatTheme, onSyncRemote]);

  const setChatTheme = useCallback(
    (nextTheme: ChatThemeId) => {
      setChatThemeState(nextTheme);
      if (onSyncRemote) {
        void onSyncRemote(themeMode, nextTheme);
      }
    },
    [themeMode, onSyncRemote]
  );

  const hydrateFromRemote = useCallback((remoteMode?: unknown, remoteChatTheme?: unknown) => {
    if (isValidThemeMode(remoteMode)) {
      setThemeModeState(remoteMode);
    }
    if (isValidChatTheme(remoteChatTheme)) {
      setChatThemeState(remoteChatTheme);
    }
  }, []);

  return {
    themeMode,
    isDark: themeMode === 'dark',
    chatTheme,
    chatThemeConfig: getChatThemeConfig(chatTheme),
    setThemeMode,
    toggleThemeMode,
    setChatTheme,
    hydrateFromRemote,
  };
}
