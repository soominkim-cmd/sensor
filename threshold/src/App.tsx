import { Suspense } from 'react';
import { HashRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { useEffect } from 'react';
import { Header } from './components/Header';
import { Footer } from './components/Footer';
import { OverviewPage } from './pages/OverviewPage';
import { applyTheme, overviewTheme } from './store/theme';


function ScrollReset() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

/** The Overview follows the Dark / Blueprint switch on the hero render (the switch re-applies it on change). */
function ThemeScope() {
  useEffect(() => applyTheme(overviewTheme()), []);
  return null;
}

function SiteFrame() {
  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <Header />
      <main id="main">
        <OverviewPage />
      </main>
      <Footer />
    </>
  );
}

export function App() {
  return (
    <HashRouter future={{ v7_relativeSplatPath: true }}>
      <ScrollReset />
      <ThemeScope />
      <Suspense fallback={null}>
        <Routes>
          <Route path="/" element={<SiteFrame />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </HashRouter>
  );
}
