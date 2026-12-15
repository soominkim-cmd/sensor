import { lazy, Suspense, useEffect, useSyncExternalStore } from 'react';
import { HashRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { InterfacePage } from './pages/InterfacePage';
import './styles/interface.css';
import { applyTheme, themeStore } from './store/theme';

const GraspPage = lazy(() => import('./pages/GraspPage').then((m) => ({ default: m.GraspPage })));
const CompressionPage = lazy(() => import('./pages/CompressionPage').then((m) => ({ default: m.CompressionPage })));
const AnalysisPage = lazy(() => import('./pages/AnalysisPage').then((m) => ({ default: m.AnalysisPage })));

function ScrollReset() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

/** The mobile Interface applies the stored Dark / Blueprint choice. */
function ThemeScope() {
  const theme = useSyncExternalStore(themeStore.subscribe, () => themeStore.get().theme);
  useEffect(() => applyTheme(theme), [theme]);
  return null;
}

/** Standalone mobile Interface (its own URL, separate from the Overview). */
export function InterfaceApp() {
  return (
    <HashRouter future={{ v7_relativeSplatPath: true }}>
      <ScrollReset />
      <ThemeScope />
      <Suspense fallback={null}>
        <Routes>
          <Route path="/interface" element={<InterfacePage />}>
            <Route index element={<Navigate to="grasp" replace />} />
            <Route path="grasp" element={<GraspPage />} />
            <Route path="compression" element={<CompressionPage />} />
            <Route path="analysis" element={<AnalysisPage />} />
          </Route>
          <Route path="*" element={<Navigate to="/interface/grasp" replace />} />
        </Routes>
      </Suspense>
    </HashRouter>
  );
}
