import { useSyncExternalStore } from 'react';

const subscribe = (callback: () => void) => {
  window.addEventListener('hashchange', callback);
  return () => window.removeEventListener('hashchange', callback);
};

/** Hash routes need no server configuration and never send the game id anywhere. */
export function useRoute(): { gameId: string | null } {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash);
  return { gameId: /^#\/game\/([a-z0-9]+)$/.exec(hash)?.[1] ?? null };
}

export const openGame = (id: string) => {
  window.location.hash = `/game/${id}`;
};
