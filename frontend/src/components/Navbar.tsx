import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, Menu, Plus, UserCheck, WifiOff, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { useAppState } from '../context/AppStateContext';
import { LogoMedAssist } from './LogoMedAssist';

export function Navbar() {
  const { t } = useTranslation();
  const { utilisateur, role, changerRoleDemo } = useAppState();
  const [menuOuvert, setMenuOuvert] = useState(false);
  const [horsLigne, setHorsLigne] = useState(!navigator.onLine);
  const location = useLocation();

  useEffect(() => {
    setMenuOuvert(false);
  }, [location.pathname]);

  useEffect(() => {
    const onOffline = () => setHorsLigne(true);
    const onOnline = () => setHorsLigne(false);
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
    };
  }, []);

  const liensPublics = [
    { to: '/soins', label: t('nav.homeCare') },
    { to: '/seniors', label: t('nav.seniors') },
    { to: '/entreprises', label: t('nav.business') },
  ];

  return (
    <>
      {horsLigne && (
        <div
          role="status"
          className="flex items-center justify-center gap-2 bg-[#FFB547] px-4 py-2 text-sm font-medium text-[#0A1633]"
        >
          <WifiOff className="h-4 w-4 shrink-0" />
          <span>{t('common.offlineBanner')}</span>
        </div>
      )}

      {/* Bandeau discret de bascule de rôle démo pour tester tout le MVP V1a en 1 clic */}
      <div className="border-b border-[#0A1633]/8 bg-[#0A1633] px-4 py-1.5 text-xs text-white/80">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
          <span className="hidden sm:inline">{t('common.demoNotice')}</span>
          <div className="flex items-center gap-1.5">
            <span className="text-white/55">{t('common.switchRole')} :</span>
            {(['visiteur', 'patient', 'coordinatrice'] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => changerRoleDemo(r)}
                className={`rounded-full px-2.5 py-0.5 text-xs font-medium transition ${
                  role === r
                    ? 'bg-[#2340F5] text-white'
                    : 'bg-white/10 text-white/75 hover:bg-white/20'
                }`}
              >
                {r === 'visiteur'
                  ? 'Visiteur'
                  : r === 'patient'
                    ? 'Patient (Clarisse)'
                    : 'Back-office (Brigitte)'}
              </button>
            ))}
          </div>
        </div>
      </div>

      <header className="sticky top-0 z-40 border-b border-[#0A1633]/8 bg-[#FBF8F3]/90 backdrop-blur-md">
        <nav
          aria-label="Navigation principale"
          className="mx-auto flex h-18 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8"
        >
          <Link to="/" className="shrink-0">
            <LogoMedAssist />
          </Link>

          <div className="hidden items-center gap-7 lg:flex">
            {liensPublics.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `text-[15px] font-medium transition-colors ${
                    isActive ? 'text-[#2340F5]' : 'text-[#0A1633]/75 hover:text-[#0A1633]'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}

            {utilisateur ? (
              <NavLink
                to={role === 'coordinatrice' || role === 'administrateur' ? '/back-office' : '/espace'}
                className={({ isActive }) =>
                  `inline-flex items-center gap-1.5 text-[15px] font-medium transition-colors ${
                    isActive ? 'text-[#2340F5]' : 'text-[#0A1633]/80 hover:text-[#0A1633]'
                  }`
                }
              >
                <UserCheck className="h-4 w-4 text-[#2340F5]" />
                {role === 'coordinatrice' || role === 'administrateur'
                  ? t('nav.backOffice')
                  : t('nav.patientSpace')}
              </NavLink>
            ) : (
              <NavLink
                to="/connexion"
                className="text-[15px] font-medium text-[#0A1633]/80 hover:text-[#0A1633]"
              >
                {t('nav.login')}
              </NavLink>
            )}

            <Link
              to="/commander"
              className="inline-flex min-h-[48px] items-center gap-2 rounded-full bg-[#2340F5] px-5 text-[15px] font-semibold text-white shadow-md shadow-[#2340F5]/25 transition hover:bg-[#1B33CC]"
            >
              <Plus className="h-4 w-4" />
              {t('nav.bookCare')}
            </Link>
          </div>

          {/* Bouton hamburger mobile */}
          <button
            type="button"
            onClick={() => setMenuOuvert(true)}
            aria-label={t('nav.menuOpen')}
            className="inline-flex h-12 w-12 items-center justify-center rounded-full text-[#0A1633] hover:bg-[#0A1633]/5 lg:hidden"
          >
            <Menu className="h-6 w-6" />
          </button>
        </nav>
      </header>

      {/* Menu mobile plein écran sombre (Écran 02 du Design v2) */}
      <AnimatePresence>
        {menuOuvert && (
          <motion.div
            initial={{ opacity: 0, y: -16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -16 }}
            transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
            className="fixed inset-0 z-50 flex flex-col justify-between bg-[#0A1633] p-6 text-white lg:hidden"
          >
            <div>
              <div className="flex items-center justify-between">
                <LogoMedAssist dark />
                <button
                  type="button"
                  onClick={() => setMenuOuvert(false)}
                  aria-label={t('nav.menuClose')}
                  className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-white/10 text-white"
                >
                  <X className="h-6 w-6" />
                </button>
              </div>

              <div className="mt-10 divide-y divide-white/12">
                {[
                  ...liensPublics,
                  { to: '/espace', label: t('nav.patientSpace') },
                  { to: '/back-office', label: t('nav.backOffice') },
                ].map((item, idx) => (
                  <motion.div
                    key={item.to}
                    initial={{ opacity: 0, y: 18 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.06 * idx + 0.08, duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                  >
                    <Link
                      to={item.to}
                      className="flex min-h-[60px] items-center justify-between py-3 font-editorial text-3xl text-white/95 hover:text-white"
                    >
                      <span>{item.label}</span>
                      <ArrowRight className="h-5 w-5 text-white/60" />
                    </Link>
                  </motion.div>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-3 pb-2">
              <Link
                to="/connexion"
                className="flex min-h-[52px] items-center justify-center rounded-full bg-white text-base font-semibold text-[#0A1633]"
              >
                {utilisateur ? `${utilisateur.prenom} · Mon compte` : t('nav.login')}
              </Link>
              <Link
                to="/commander"
                className="flex min-h-[52px] items-center justify-center gap-2 rounded-full bg-[#2340F5] text-base font-semibold text-white shadow-lg shadow-[#2340F5]/30"
              >
                <Plus className="h-5 w-5" />
                {t('nav.bookCare')}
              </Link>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
