import { MotionConfig } from 'framer-motion';
import { lazy, Suspense, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Footer } from './components/Footer';
import { Navbar } from './components/Navbar';
import { Toasts } from './components/Toasts';
import { AppStateProvider, useAppState } from './context/AppStateContext';
import { HomePage } from './pages/HomePage';

// Lazy-loading des routes secondaires pour garder le JS initial < 200 Ko compressé (contrainte Douala)
const CataloguePage = lazy(() =>
  import('./pages/CataloguePage').then((m) => ({ default: m.CataloguePage })),
);
const SeniorsPage = lazy(() =>
  import('./pages/SeniorsPage').then((m) => ({ default: m.SeniorsPage })),
);
const EntreprisesPage = lazy(() =>
  import('./pages/EntreprisesPage').then((m) => ({ default: m.EntreprisesPage })),
);
const AuthPage = lazy(() =>
  import('./pages/AuthPage').then((m) => ({ default: m.AuthPage })),
);
const CommanderPage = lazy(() =>
  import('./pages/CommanderPage').then((m) => ({ default: m.CommanderPage })),
);
const EspacePatientPage = lazy(() =>
  import('./pages/EspacePatientPage').then((m) => ({ default: m.EspacePatientPage })),
);
const BackOfficePage = lazy(() =>
  import('./pages/BackOfficePage').then((m) => ({ default: m.BackOfficePage })),
);
const NotFoundPage = lazy(() =>
  import('./pages/NotFoundPage').then((m) => ({ default: m.NotFoundPage })),
);
const SoinDetailPage = lazy(() =>
  import('./pages/SoinDetailPage').then((m) => ({ default: m.SoinDetailPage })),
);
const CguPage = lazy(() =>
  import('./pages/CguPage').then((m) => ({ default: m.CguPage })),
);
const ConfidentialitePage = lazy(() =>
  import('./pages/ConfidentialitePage').then((m) => ({ default: m.ConfidentialitePage })),
);

function ChargementRoute() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 bg-[#FBF8F3]">
      <img src="/images/logo-mark.png" alt="MedAssist+" className="h-10 w-10 animate-pulse" />
      <div className="h-6 w-6 animate-spin rounded-full border-3 border-[#2340F5]/20 border-t-[#2340F5]" />
    </div>
  );
}

/** Exige une connexion / inscription avant toute commande ou accès aux espaces privés */
function RouteProtegee({
  children,
  raison = 'action',
  rolesAutorises,
}: {
  children: ReactNode;
  raison?: 'commande' | 'espace' | 'admin' | 'action';
  rolesAutorises?: Array<'patient' | 'coordinatrice' | 'administrateur'>;
}) {
  const { utilisateur, sessionChargee } = useAppState();
  const location = useLocation();

  if (!sessionChargee) {
    return <ChargementRoute />;
  }

  if (!utilisateur) {
    return (
      <Navigate
        to="/connexion"
        replace
        state={{
          from: `${location.pathname}${location.search}`,
          raison,
        }}
      />
    );
  }

  if (
    rolesAutorises &&
    !rolesAutorises.includes(utilisateur.role as 'patient' | 'coordinatrice' | 'administrateur')
  ) {
    return <Navigate to="/espace" replace />;
  }

  return <>{children}</>;
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <AppStateProvider>
        <BrowserRouter>
          <div className="flex min-h-screen flex-col">
            <Navbar />
            <div className="flex-1">
              <Suspense fallback={<ChargementRoute />}>
                <Routes>
                  <Route path="/" element={<HomePage />} />
                  <Route path="/soins" element={<CataloguePage />} />
                  <Route path="/soins/:slug" element={<SoinDetailPage />} />
                  <Route path="/seniors" element={<SeniorsPage />} />
                  <Route path="/entreprises" element={<EntreprisesPage />} />
                  <Route path="/cgu" element={<CguPage />} />
                  <Route path="/confidentialite" element={<ConfidentialitePage />} />
                  <Route path="/connexion" element={<AuthPage />} />
                  <Route
                    path="/commander"
                    element={
                      <RouteProtegee raison="commande">
                        <CommanderPage />
                      </RouteProtegee>
                    }
                  />
                  <Route
                    path="/espace"
                    element={
                      <RouteProtegee raison="espace">
                        <EspacePatientPage />
                      </RouteProtegee>
                    }
                  />
                  <Route
                    path="/back-office"
                    element={
                      <RouteProtegee
                        raison="admin"
                        rolesAutorises={['coordinatrice', 'administrateur']}
                      >
                        <BackOfficePage />
                      </RouteProtegee>
                    }
                  />
                  <Route path="*" element={<NotFoundPage />} />
                </Routes>
              </Suspense>
            </div>
            <Footer />
            <Toasts />
          </div>
        </BrowserRouter>
      </AppStateProvider>
    </MotionConfig>
  );
}
