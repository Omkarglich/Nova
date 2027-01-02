import { useEffect } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useApp } from './store/AppContext';
import { Layout } from './components/Layout';
import { ToastHost } from './components/ui/Toast';
import { Landing } from './pages/Landing';
import { FeedPage } from './pages/FeedPage';
import { KhojPage } from './pages/KhojPage';
import { BaatPage } from './pages/BaatPage';
import { BlinksPage } from './pages/BlinksPage';
import { CirclePage } from './pages/CirclePage';
import { CircleDetailPage } from './pages/CircleDetailPage';
import { AnonymousPage } from './pages/AnonymousPage';
import { AnonymousThreadPage } from './pages/AnonymousThreadPage';
import { RoopPage } from './pages/RoopPage';
import { RoopProfilePage } from './pages/RoopProfilePage';
import { PrivacyPage } from './pages/PrivacyPage';
import { SanketPage } from './pages/SanketPage';
import { ModerationPage } from './pages/ModerationPage';
import { ReportModal } from './components/ReportModal';
import { AppLockScreen } from './components/AppLockScreen';
import { PasswordResetModal } from './components/PasswordResetModal';

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

function AppShell() {
  const { signedIn, state } = useApp();
  const location = useLocation();
  const authed = signedIn && Boolean(state?.onboarded);

  if (!authed) {
    if (location.pathname !== '/') return <Navigate to="/" replace />;
    return <Landing />;
  }

  return <Layout />;
}

export default function App() {
  return (
    <>
      <ScrollToTop />
      <Routes>
        <Route element={<AppShell />}>
          <Route index element={<FeedPage />} />
          <Route path="khoj" element={<KhojPage />} />
          <Route path="baat" element={<BaatPage />} />
          <Route path="baat/:conversationId" element={<BaatPage />} />
          <Route path="blink" element={<BlinksPage />} />
          <Route path="circle" element={<CirclePage />} />
          <Route path="circle/:circleId" element={<CircleDetailPage />} />
          <Route path="gumnaam" element={<AnonymousPage />} />
          <Route path="gumnaam/:threadId" element={<AnonymousThreadPage />} />
          <Route path="roop" element={<RoopPage />} />
          <Route path="roop/:handle" element={<RoopProfilePage />} />
          <Route path="nijta" element={<PrivacyPage />} />
          <Route path="sanket" element={<SanketPage />} />
          <Route path="moderation" element={<ModerationPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
      <ToastHost />
      <ReportModal />
      <PasswordResetModal />
      <AppLockScreen />
    </>
  );
}
