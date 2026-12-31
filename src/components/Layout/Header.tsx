import { useState } from 'react';
import type { EngineSettings } from '../../engine/EngineTypes';
import { useTheme } from '../../hooks/useTheme';
import { useSound } from '../../utils/sound';
import { EngineSettingsDialog } from '../EngineSettings/EngineSettingsDialog';
import { Icon } from './Icon';

/** Copies hosted elsewhere have nowhere to go back to. */
const ON_42GAMES = window.location.pathname.startsWith('/play/');

interface Props {
  settings: EngineSettings;
  onSettings: (settings: EngineSettings) => void;
  analysing: boolean;
}

export function Header({ settings, onSettings, analysing }: Props) {
  const [theme, toggleTheme] = useTheme();
  const [sound, toggleSound] = useSound();
  const [open, setOpen] = useState(false);
  return (
    <header className="border-b border-line bg-panel">
      <div className="mx-auto flex h-14 max-w-[1500px] items-center gap-2 px-3 sm:px-5">
        <a href="#/" className="mr-auto flex items-center gap-2 font-semibold">
          <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" width="26" height="26" />
          <span className={analysing ? 'max-sm:sr-only' : ''}>OpenChessReview</span>
        </a>
        {ON_42GAMES && (
          <a href="/" className="px-2 text-sm text-muted hover:text-ink hover:underline">
            42Games
          </a>
        )}
        {analysing && (
          <a href="#/" className="btn">
            New game
          </a>
        )}
        <button className="btn btn-icon" onClick={() => setOpen(true)} aria-label="Engine settings" title="Engine settings">
          <Icon name="settings" />
        </button>
        <button
          className="btn btn-icon"
          onClick={toggleSound}
          aria-label={sound ? 'Turn sound off' : 'Turn sound on'}
          title={sound ? 'Sound on' : 'Sound off'}
        >
          <Icon name={sound ? 'soundOn' : 'soundOff'} />
        </button>
        <button
          className="btn btn-icon"
          onClick={toggleTheme}
          aria-label={theme === 'dark' ? 'Use light theme' : 'Use dark theme'}
          title="Theme"
        >
          <Icon name="theme" />
        </button>
      </div>
      {open && (
        <EngineSettingsDialog settings={settings} onApply={onSettings} onClose={() => setOpen(false)} analysing={analysing} />
      )}
    </header>
  );
}
