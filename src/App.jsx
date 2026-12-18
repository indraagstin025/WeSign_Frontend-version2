import React, { Suspense, lazy, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useNavigate } from 'react-router-dom';
import { ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import ProtectedRoute from './components/Auth/ProtectedRoute';
import GuestRoute from './components/Auth/GuestRoute';
import NetworkStatus from './components/ui/NetworkStatus';
import { UserProvider } from './context/UserContext';
import './App.css'; 

// --- LAZY LOADED PAGES ---
// Kita pisahkan halaman-halaman berat agar tidak membebani bundle utama
const HomePage = lazy(() => import('./pages/public/HomePage'));
const LoginPage = lazy(() => import('./features/auth/pages/LoginPage'));
const RegisterPage = lazy(() => import('./features/auth/pages/RegisterPage'));
const VerifyEmailPage = lazy(() => import('./features/auth/pages/VerifyEmailPage'));
const ForgotPasswordPage = lazy(() => import('./features/auth/pages/ForgotPasswordPage'));
const ResetPasswordPage = lazy(() => import('./features/auth/pages/ResetPasswordPage'));
const OverviewPage = lazy(() => import('./features/dashboard/pages/OverviewPage'));
const DashboardLayout = lazy(() => import('./components/Layout/DashboardLayout'));
const DocumentsPage = lazy(() => import('./features/documents/pages/DocumentsPage'));
const PackagesPage = lazy(() => import('./features/packages/pages/PackagesPage'));
const DocumentPreviewPage = lazy(() => import('./features/documents/pages/DocumentPreviewPage'));
const DocumentSigningPage = lazy(() => import('./features/signature/pages/DocumentSigningPage'));
const SignPackagePage = lazy(() => import('./features/packages/pages/SignPackagePage'));
const PackagePreviewPage = lazy(() => import('./features/packages/pages/PackagePreviewPage'));
const ProfilePage = lazy(() => import('./features/user/pages/ProfilePage'));
const GroupSigningPage = lazy(() => import('./features/groups/pages/GroupSigningPage'));
const GroupDetailPage = lazy(() => import('./features/groups/pages/GroupDetailPage'));
const GroupsPage = lazy(() => import('./features/groups/pages/GroupsPage'));
const JoinGroupPage = lazy(() => import('./features/groups/pages/JoinGroupPage'));
const GroupDocumentPreviewPage = lazy(() => import('./features/groups/pages/GroupDocumentPreviewPage'));
const VerifySignaturePage = lazy(() => import('./features/verification/pages/VerifySignaturePage'));

// Komponen Loading sederhana untuk transisi Lazy Loading
const PageLoader = () => (
  <div className="fixed inset-0 flex flex-col items-center justify-center bg-white dark:bg-zinc-950 z-[9999]">
    <div className="w-10 h-10 border-4 border-primary/20 border-t-primary rounded-full animate-spin mb-3" />
    <p className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest">Menyiapkan Halaman...</p>
  </div>
);

/**
 * @component AuthExpiredHandler
 * @description Listen event `wesign:auth-expired` dari sessionManager
 * dan handle SPA navigation ke /login, bukan window.location.href reload.
 *
 * Event ini hanya dikirim bila browser sebelumnya memang punya sesi aktif,
 * sehingga kunjungan anonim ke halaman publik tidak dipaksa ke /login.
 */
const AuthExpiredHandler = () => {
  const navigate = useNavigate();

  useEffect(() => {
    const handleAuthExpired = (e) => {
      const publicPaths = ['/', '/login', '/register', '/forgot-password', '/verify-email', '/reset-password', '/groups/join'];

      // Halaman publik tidak perlu dipaksa ke /login; ProtectedRoute sudah
      // menangani rute yang memang membutuhkan sesi.
      if (publicPaths.includes(window.location.pathname)) {
        e.preventDefault();
        return;
      }

      e.preventDefault();
      navigate('/login?expired=true', { replace: true });
    };

    window.addEventListener('wesign:auth-expired', handleAuthExpired);
    return () => window.removeEventListener('wesign:auth-expired', handleAuthExpired);
  }, [navigate]);

  return null;
};

function App() {
  return (
    <BrowserRouter>
      <UserProvider>
        <AuthExpiredHandler />
        <NetworkStatus />
        <ToastContainer
          position="top-right"
          autoClose={4000}
          hideProgressBar={false}
          newestOnTop
          closeOnClick
          pauseOnFocusLoss={false}
          draggable
          pauseOnHover
          theme="colored"
        />
        <Suspense fallback={<PageLoader />}>
          <Routes>
            <Route path="/" element={
              <GuestRoute>
                <HomePage />
              </GuestRoute>
            } />

            {/* Guest-only */}
            <Route path="/login" element={
              <GuestRoute>
                <LoginPage />
              </GuestRoute>
            } />
            <Route path="/register" element={
              <GuestRoute>
                <RegisterPage />
              </GuestRoute>
            } />
            <Route path="/verify-email" element={
              <GuestRoute>
                <VerifyEmailPage />
              </GuestRoute>
            } />
            <Route path="/forgot-password" element={
              <GuestRoute>
                <ForgotPasswordPage />
              </GuestRoute>
            } />
            <Route path="/reset-password" element={
              <GuestRoute>
                <ResetPasswordPage />
              </GuestRoute>
            } />
            
            {/* Protected dashboard routes */}
            <Route path="/dashboard" element={
              <ProtectedRoute>
                <DashboardLayout />
              </ProtectedRoute>
            }>
              <Route index element={<OverviewPage />} />
              <Route path="documents" element={<DocumentsPage />} />
              <Route path="packages" element={<PackagesPage />} />
              <Route path="profile" element={<ProfilePage />} />
              <Route path="settings" element={<Navigate to="/dashboard/profile" replace />} />
              <Route path="documents/preview/:id" element={<DocumentPreviewPage />} />
              <Route path="groups" element={<GroupsPage />} />
              <Route path="groups/:groupId" element={<GroupDetailPage />} />
            </Route>

            {/* STANDALONE FOCUSED ROUTES */}
            <Route path="/dashboard/documents/sign/:id" element={
              <ProtectedRoute>
                <DocumentSigningPage />
              </ProtectedRoute>
            } />

            <Route path="/dashboard/packages/sign/:id" element={
              <ProtectedRoute>
                <SignPackagePage />
              </ProtectedRoute>
            } />

            <Route path="/dashboard/packages/preview/:id" element={
              <ProtectedRoute>
                <PackagePreviewPage />
              </ProtectedRoute>
            } />

            <Route path="/dashboard/groups/:groupId/documents/:documentId/sign" element={
              <ProtectedRoute>
                <GroupSigningPage />
              </ProtectedRoute>
            } />

            <Route path="/dashboard/groups/:groupId/documents/:documentId/preview" element={
              <ProtectedRoute>
                <GroupDocumentPreviewPage />
              </ProtectedRoute>
            } />

            {/* PUBLIC — Join group via invitation link & QR verification */}
            <Route path="/groups/join" element={<JoinGroupPage />} />
            <Route path="/verify/:signatureId" element={<VerifySignaturePage />} />
          </Routes>
        </Suspense>
      </UserProvider>
    </BrowserRouter>
  );
}

export default App;
