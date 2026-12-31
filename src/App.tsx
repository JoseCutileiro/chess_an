import { useLayoutEffect } from 'react';
import { Footer } from './components/Layout/Footer';
import { Header } from './components/Layout/Header';
import { useRoute } from './hooks/useRoute';
import { useSettings } from './hooks/useSettings';
import { AnalysisPage } from './pages/AnalysisPage';
import { HomePage } from './pages/HomePage';

export function App() {
  const { gameId } = useRoute();
  const [settings, setSettings] = useSettings();
  // Every page starts at its top, whatever the scroll position of the last one.
  useLayoutEffect(() => {
    // Braces matter: scrollTo returns a promise in new browsers, which React would take for a cleanup.
    window.scrollTo(0, 0);
  }, [gameId]);
  return (
    <>
      <Header settings={settings} onSettings={setSettings} analysing={gameId !== null} />
      {gameId ? <AnalysisPage key={gameId} gameId={gameId} settings={settings} /> : <HomePage />}
      <Footer />
    </>
  );
}
