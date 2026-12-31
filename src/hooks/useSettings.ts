import { useCallback, useState } from 'react';
import { DEPTH_OPTIONS, DESKTOP_DEFAULTS, MOBILE_DEFAULTS, MOVE_TIME_OPTIONS, MULTIPV_OPTIONS } from '../engine/engineConfig';
import type { EngineSettings } from '../engine/EngineTypes';

const KEY = 'ocr-engine-settings';

const isMobile = () => window.matchMedia('(pointer: coarse) and (max-width: 1023px)').matches;

function load(): EngineSettings {
  const defaults = isMobile() ? MOBILE_DEFAULTS : DESKTOP_DEFAULTS;
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<EngineSettings>;
    const pick = <T,>(options: readonly T[], value: unknown, fallback: T) =>
      options.includes(value as T) ? (value as T) : fallback;
    return {
      depth: pick<number>(DEPTH_OPTIONS, saved.depth, defaults.depth),
      multiPv: pick<number>(MULTIPV_OPTIONS, saved.multiPv, defaults.multiPv),
      moveTimeMs: pick(MOVE_TIME_OPTIONS, saved.moveTimeMs, defaults.moveTimeMs),
      hashMb: defaults.hashMb,
    };
  } catch {
    return defaults;
  }
}

export function useSettings(): [EngineSettings, (settings: EngineSettings) => void] {
  const [settings, setSettings] = useState(load);
  const update = useCallback((next: EngineSettings) => {
    setSettings(next);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      // Private mode: the choice simply lasts until the tab is closed.
    }
  }, []);
  return [settings, update];
}
