import React, { useEffect } from 'react';
import { Capacitor } from '@capacitor/core';
import { useEchoStore } from '@/store/useEchoStore';
import { getThemeMeta, THEMES } from '@/db/defaults';
import { HomeScreen } from '@/screens/HomeScreen';
import { AssetsScreen } from '@/screens/AssetsScreen';
import { ReaderScreen } from '@/screens/ReaderScreen';
import { BookSettingsScreen } from '@/screens/BookSettingsScreen';
import { GlobalSettingsScreen } from '@/screens/GlobalSettingsScreen';
import { WizardScreen } from '@/screens/WizardScreen';
import { TheaterScreen } from '@/screens/TheaterScreen';
import { TavernSheet } from '@/screens/TavernSheet';
import { FloatingDock } from '@/components/FloatingDock';
import { ImportSheet } from '@/components/ImportSheet';
import { ConfirmDialog } from '@/components/ConfirmDialog';

export const App: React.FC = () => {
  const ready = useEchoStore((s) => s.ready);
  const screen = useEchoStore((s) => s.screen);
  const settings = useEchoStore((s) => s.settings);
  const books = useEchoStore((s) => s.books);
  const activeBookId = useEchoStore((s) => s.activeBookId);
  const theaterOpen = useEchoStore((s) => s.theaterOpen);
  const tavernOpen = useEchoStore((s) => s.tavernOpen);
  const inSubTier = useEchoStore((s) => s.inSubTier);
  const toast = useEchoStore((s) => s.toast);
  const bootstrap = useEchoStore((s) => s.bootstrap);
  const setTheme = useEchoStore((s) => s.setTheme);
  const showToast = useEchoStore((s) => s.showToast);

  useEffect(() => {
    if (Capacitor.isNativePlatform()) {
      document.documentElement.classList.add('is-native');
    } else if (
      window.matchMedia?.('(display-mode: standalone)').matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone
    ) {
      document.documentElement.classList.add('is-standalone');
    }
    bootstrap();
  }, [bootstrap]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [screen, theaterOpen, tavernOpen]);

  const themeMeta = getThemeMeta(settings.theme);
  const isDark = themeMeta.group === 'dark';

  // Compute simulated status bar ink contrast for desktop studio preview frame
  let statusBarLightInk = isDark;
  if (theaterOpen || tavernOpen) {
    statusBarLightInk = isDark;
  } else if (screen === 'reader') {
    const activeBook = books.find((b) => b.id === activeBookId);
    const rd =
      !activeBook || activeBook.readingTheme === 'follow'
        ? settings.defaultReadingTheme
        : activeBook.readingTheme;
    if (rd === 'inknight' || rd === 'deepblue') statusBarLightInk = true;
    else if (rd === 'paper' || rd === 'mistgray') statusBarLightInk = false;
    else statusBarLightInk = isDark;
  } else if (
    screen === 'home' ||
    screen === 'assets' ||
    screen === 'wizard' ||
    ((screen === 'settings' || screen === 'book-settings') && !inSubTier)
  ) {
    statusBarLightInk = true;
  }

  return (
    <div className="studio-wrap">
      <div className="device-frame">
        <div className="dynamic-island" />

        {/* Simulated Mobile Status Bar (desktop studio preview only; hidden on mobile/iOS PWA/Native) */}
        <div className={`status-bar ${statusBarLightInk ? 'light-ink' : ''}`}>
          <span>9:41</span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
            <svg width="15" height="11" viewBox="0 0 15 11" fill="currentColor">
              <rect x="0" y="6" width="2.5" height="5" rx="0.8" />
              <rect x="4" y="4" width="2.5" height="7" rx="0.8" />
              <rect x="8" y="2" width="2.5" height="9" rx="0.8" />
              <rect x="12" y="0" width="2.5" height="11" rx="0.8" />
            </svg>
            <svg width="20" height="11" viewBox="0 0 22 11" fill="none" stroke="currentColor" strokeWidth="1.2">
              <rect x="0.8" y="1" width="17.5" height="9" rx="2.2" />
              <rect x="2.6" y="2.8" width="12.5" height="5.4" rx="1" fill="currentColor" stroke="none" />
              <path d="M20 4v3" strokeLinecap="round" />
            </svg>
          </span>
        </div>

        {!ready ? (
          <div
            style={{
              flex: 1,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 13,
              color: 'var(--ink-muted)',
            }}
          >
            正在唤醒本地书架…
          </div>
        ) : (
          <>
            {screen === 'home' && <HomeScreen />}
            {screen === 'assets' && <AssetsScreen />}
            {screen === 'reader' && <ReaderScreen />}
            {screen === 'book-settings' && <BookSettingsScreen />}
            {screen === 'settings' && <GlobalSettingsScreen />}
            {screen === 'wizard' && <WizardScreen />}

            <TheaterScreen />
            <FloatingDock />
            <TavernSheet />
            <ImportSheet />
            <ConfirmDialog />
          </>
        )}

        <div className={`toast ${toast ? 'show' : ''}`}>{toast ?? ''}</div>
      </div>

      {/* Desktop Studio Bottom-Right 6-Theme Quick Switcher */}
      <div className="studio-pill">
        {THEMES.map((t) => (
          <button
            key={t.id}
            onClick={async () => {
              await setTheme(t.id);
              showToast(`主题：${t.shortName}`);
            }}
            className={settings.theme === t.id ? 'active' : ''}
          >
            {t.shortName}
          </button>
        ))}
      </div>
    </div>
  );
};
