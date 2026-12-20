import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Mail,
  MessageCircle,
  RotateCw,
  ShieldCheck,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { LogoMedAssist } from '../components/LogoMedAssist';
import { useAppState } from '../context/AppStateContext';
import { extraireErreursChamps } from '../services/api';
import { lienWhatsApp } from '../utils/format';

type OngletAuth = 'connexion' | 'inscription' | 'oublie';

function evaluerForceMotDePasse(mdp: string) {
  const longueur = mdp.length >= 8;
  const majuscule = /[A-Z]/.test(mdp);
  const chiffre = /\d/.test(mdp);
  const special = /[^A-Za-z0-9]/.test(mdp);
  const score = [longueur, majuscule, chiffre, special].filter(Boolean).length;
  const labels = ['', 'Faible', 'Moyen', 'Bon', 'Fort'] as const;
  const couleurs = ['', '#E2513A', '#FFB547', '#2340F5', '#0F7A55'] as const;
  return {
    score,
    label: mdp ? labels[Math.max(1, score)] : '',
    couleur: mdp ? couleurs[Math.max(1, score)] : '#0A1633',
    criteres: { longueur, majuscule, chiffre, special },
  };
}

function BoutonGoogleInactif() {
  return (
    <div className="group relative">
      <button
        type="button"
        disabled
        aria-disabled="true"
        title="Pas encore disponible"
        className="flex min-h-[48px] w-full cursor-not-allowed items-center justify-center gap-3 rounded-full border border-[#0A1633]/12 bg-[#F3F5FA] px-5 text-sm font-semibold text-[#0A1633]/45 grayscale"
      >
        <svg viewBox="0 0 24 24" className="h-5 w-5 opacity-60" aria-hidden="true">
          <path
            fill="#4285F4"
            d="M23.49 12.27c0-.79-.07-1.55-.2-2.27H12v4.3h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.56-5.15 3.56-8.65Z"
          />
          <path
            fill="#34A853"
            d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3a7.17 7.17 0 0 1-10.67-3.76H1.4v3.1A12 12 0 0 0 12 24Z"
          />
          <path
            fill="#FBBC05"
            d="M5.39 14.33A7.2 7.2 0 0 1 5.01 12c0-.81.14-1.6.38-2.33v-3.1H1.4A12 12 0 0 0 0 12c0 1.94.46 3.77 1.4 5.43l3.99-3.1Z"
          />
          <path
            fill="#EA4335"
            d="M12 4.75c1.76 0 3.34.61 4.59 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.4 6.57l3.99 3.1A7.15 7.15 0 0 1 12 4.75Z"
          />
        </svg>
        <span>Continuer avec Google</span>
      </button>
      <span
        role="tooltip"
        className="pointer-events-none absolute -top-10 left-1/2 z-10 -translate-x-1/2 rounded-full bg-[#0A1633] px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap text-white opacity-0 shadow-lg transition-opacity duration-200 group-hover:opacity-100"
      >
        Pas encore disponible
      </span>
    </div>
  );
}

export function AuthPage() {
  const {
    connecter,
    demanderCodeConnexion,
    connecterParCode,
    demanderInscription,
    validerInscription,
    renvoyerCodeVerification,
    motDePasseOublie,
    reinitialiserMotDePasse,
  } = useAppState();
  const navigate = useNavigate();
  const location = useLocation();
  const etatRedirection = location.state as {
    from?: string;
    raison?: 'commande' | 'espace' | 'admin' | 'action';
  } | null;
  const destinationApresAuth = etatRedirection?.from;
  const raisonRedirection = etatRedirection?.raison;

  const [onglet, setOnglet] = useState<OngletAuth>('connexion');
  const [modeOtpConnexion, setModeOtpConnexion] = useState(false);
  const [otpEnvoye, setOtpEnvoye] = useState(false);

  // Champs connexion (vides par défaut, sauf si "Se souvenir de moi" avait été coché)
  const emailMemorise = (() => {
    try {
      return window.localStorage.getItem('medassist_remember_email') ?? '';
    } catch {
      return '';
    }
  })();
  const [email, setEmail] = useState(emailMemorise);
  const [motDePasse, setMotDePasse] = useState('');
  const [voirMdp, setVoirMdp] = useState(false);
  const [seSouvenirDeMoi, setSeSouvenirDeMoi] = useState(Boolean(emailMemorise));
  const [codeOtp, setCodeOtp] = useState('');
  const [enChargement, setEnChargement] = useState(false);
  const [erreurGlobale, setErreurGlobale] = useState<string | null>(null);
  const [erreursConnexion, setErreursConnexion] = useState<{
    email?: string;
    motDePasse?: string;
    codeOtp?: string;
  }>({});

  // Champs inscription 3 étapes
  const [etapeInscription, setEtapeInscription] = useState<1 | 2 | 3>(1);
  const [prenom, setPrenom] = useState('');
  const [nom, setNom] = useState('');
  const [telephone, setTelephone] = useState('');
  const [confirmMdp, setConfirmMdp] = useState('');
  const [voirConfirmMdp, setVoirConfirmMdp] = useState(false);
  const [consentementSante, setConsentementSante] = useState(false);
  const [delaiRenvoiOtp, setDelaiRenvoiOtp] = useState(0);
  const [erreursInscription, setErreursInscription] = useState<{
    prenom?: string;
    nom?: string;
    email?: string;
    telephone?: string;
    motDePasse?: string;
    confirmMdp?: string;
    consentementSante?: string;
    codeOtp?: string;
  }>({});

  useEffect(() => {
    if (delaiRenvoiOtp <= 0) return;
    const id = window.setTimeout(() => setDelaiRenvoiOtp((s) => s - 1), 1000);
    return () => window.clearTimeout(id);
  }, [delaiRenvoiOtp]);

  const forceMdp = evaluerForceMotDePasse(motDePasse);

  // Mot de passe oublié
  const [etapeOublie, setEtapeOublie] = useState<1 | 2>(1);
  const [nouveauMdp, setNouveauMdp] = useState('');
  const [voirNouveauMdp, setVoirNouveauMdp] = useState(false);

  const redirigerApresAuth = (roleUtilisateur: string) => {
    if (roleUtilisateur === 'coordinatrice' || roleUtilisateur === 'administrateur') {
      navigate(destinationApresAuth || '/back-office', { replace: true });
    } else {
      navigate(
        destinationApresAuth && destinationApresAuth !== '/back-office'
          ? destinationApresAuth
          : '/espace',
        { replace: true },
      );
    }
  };

  const soumettreConnexion = async (e: FormEvent) => {
    e.preventDefault();
    const errs: { email?: string; motDePasse?: string; codeOtp?: string } = {};
    const emailPropre = email.trim();

    if (!emailPropre || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailPropre)) {
      errs.email = 'Entrez une adresse e-mail valide.';
    }
    if (!modeOtpConnexion) {
      if (!motDePasse) {
        errs.motDePasse = 'Entrez votre mot de passe.';
      } else if (motDePasse.length < 6) {
        errs.motDePasse = 'Le mot de passe doit contenir au moins 6 caractères.';
      }
    } else if (otpEnvoye && !/^\d{6}$/.test(codeOtp.trim())) {
      errs.codeOtp = 'Entrez le code à 6 chiffres reçu par e-mail.';
    }

    if (Object.keys(errs).length > 0) {
      setErreursConnexion(errs);
      return;
    }

    setErreursConnexion({});
    setErreurGlobale(null);
    setEnChargement(true);

    try {
      if (modeOtpConnexion && !otpEnvoye) {
        await demanderCodeConnexion(emailPropre);
        setOtpEnvoye(true);
        return;
      }

      try {
        if (seSouvenirDeMoi) {
          window.localStorage.setItem('medassist_remember_email', emailPropre);
        } else {
          window.localStorage.removeItem('medassist_remember_email');
        }
      } catch {
        // Ignore storage errors
      }

      const user = modeOtpConnexion
        ? await connecterParCode(emailPropre, codeOtp.trim())
        : await connecter(emailPropre, motDePasse);
      redirigerApresAuth(user.role);
    } catch (err) {
      const { global, champs } = extraireErreursChamps(err, {
        identifiant: 'email',
        mot_de_passe: 'motDePasse',
        code: 'codeOtp',
      });
      if (Object.keys(champs).length > 0) {
        setErreursConnexion(champs);
      }
      if (global) {
        setErreurGlobale(global);
      }
    } finally {
      setEnChargement(false);
    }
  };

  const soumettreInscription = async (e: FormEvent) => {
    e.preventDefault();
    const errs: typeof erreursInscription = {};
    setErreurGlobale(null);

    if (etapeInscription === 1) {
      if (!prenom.trim()) errs.prenom = 'Entrez votre prénom.';
      if (!nom.trim()) errs.nom = 'Entrez votre nom.';
      if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
        errs.email = 'Entrez une adresse e-mail valide.';
      }
      const telDigits = telephone.replace(/\D/g, '');
      if (telDigits.length < 9) {
        errs.telephone = 'Entrez un numéro joignable (ex. +237 6XX XX XX XX).';
      }
      if (Object.keys(errs).length > 0) {
        setErreursInscription(errs);
        return;
      }
      setErreursInscription({});
      setEtapeInscription(2);
      return;
    }

    if (etapeInscription === 2) {
      if (motDePasse.length < 8) {
        errs.motDePasse = 'Choisissez un mot de passe d’au moins 8 caractères.';
      }
      if (confirmMdp !== motDePasse) {
        errs.confirmMdp = 'Les deux mots de passe ne correspondent pas.';
      }
      if (!consentementSante) {
        errs.consentementSante =
          'Vous devez accepter les conditions et le traitement des données de santé.';
      }
      if (Object.keys(errs).length > 0) {
        setErreursInscription(errs);
        return;
      }

      setErreursInscription({});
      setEnChargement(true);
      try {
        await demanderInscription({
          prenom: prenom.trim(),
          nom: nom.trim(),
          email: email.trim(),
          telephone: telephone.trim(),
          mot_de_passe: motDePasse,
        });
        setEtapeInscription(3);
        setDelaiRenvoiOtp(60);
      } catch (err) {
        const { global, champs } = extraireErreursChamps(err, {
          mot_de_passe: 'motDePasse',
          accepte_donnees_sante: 'consentementSante',
          accepte_cgu: 'consentementSante',
        });
        // Si une erreur concerne un champ de l'étape 1 (ex. email ou téléphone déjà utilisé), revenir à l'étape 1
        if (champs.email || champs.telephone || champs.prenom || champs.nom) {
          setEtapeInscription(1);
        }
        if (Object.keys(champs).length > 0) {
          setErreursInscription(champs);
        }
        if (global) {
          setErreurGlobale(global);
        }
      } finally {
        setEnChargement(false);
      }
      return;
    }

    if (!/^\d{6}$/.test(codeOtp.trim())) {
      setErreursInscription({ codeOtp: 'Entrez le code à 6 chiffres reçu par e-mail.' });
      return;
    }

    setErreursInscription({});
    setEnChargement(true);
    try {
      const user = await validerInscription(email.trim(), codeOtp.trim());
      redirigerApresAuth(user.role);
    } catch (err) {
      const { global, champs } = extraireErreursChamps(err, {
        code: 'codeOtp',
        identifiant: 'codeOtp',
      });
      if (Object.keys(champs).length > 0) {
        setErreursInscription(champs);
      }
      if (global) {
        setErreurGlobale(global);
      }
    } finally {
      setEnChargement(false);
    }
  };

  const renvoyerCodeInscription = async () => {
    if (delaiRenvoiOtp > 0) return;
    setErreurGlobale(null);
    try {
      await renvoyerCodeVerification(email.trim());
      setDelaiRenvoiOtp(60);
    } catch (err) {
      const { global } = extraireErreursChamps(err);
      if (global) setErreurGlobale(global);
    }
  };

  const soumettreOublie = async (e: FormEvent) => {
    e.preventDefault();
    setErreurGlobale(null);
    setEnChargement(true);
    try {
      if (etapeOublie === 1) {
        await motDePasseOublie(email.trim());
        setEtapeOublie(2);
        return;
      }
      await reinitialiserMotDePasse(email.trim(), codeOtp.trim(), nouveauMdp);
      setOnglet('connexion');
      setEtapeOublie(1);
      setCodeOtp('');
      setNouveauMdp('');
    } catch (err) {
      const { global, champs } = extraireErreursChamps(err);
      setErreurGlobale(global ?? Object.values(champs)[0] ?? 'Impossible de réinitialiser le mot de passe.');
    } finally {
      setEnChargement(false);
    }
  };

  return (
    <div className="bg-ivoire-dots py-10 sm:py-16">
      <div className="mx-auto max-w-lg px-4">
        <div className="rounded-[2rem] border border-[#0A1633]/10 bg-white p-6 shadow-sm sm:p-8">
          <div className="mb-4 flex justify-center">
            <LogoMedAssist size="md" />
          </div>

          {raisonRedirection && (
            <div
              role="status"
              className="mb-2 rounded-2xl border border-[#2340F5]/20 bg-[#2340F5]/6 px-4 py-3 text-center text-sm font-medium text-[#0A1633]"
            >
              {raisonRedirection === 'commande'
                ? 'Connectez-vous ou créez votre compte gratuit pour commander votre soin.'
                : raisonRedirection === 'action'
                  ? 'Connectez-vous ou créez votre compte pour envoyer votre demande.'
                  : 'Connectez-vous pour accéder à votre espace personnel.'}
            </div>
          )}

          {erreurGlobale && (
            <div
              role="alert"
              className="mt-3 flex items-start gap-2.5 rounded-2xl border border-[#E2513A]/30 bg-[#E2513A]/8 px-4 py-3 text-sm font-medium text-[#B9321E]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{erreurGlobale}</span>
            </div>
          )}

          {/* CONNEXION */}
          {onglet === 'connexion' && (
            <form noValidate onSubmit={soumettreConnexion} className="mt-6 space-y-4">
              <h1 className="font-editorial text-4xl text-[#0A1633]">
                Bon <span className="italic text-[#2340F5]">retour</span>
              </h1>
              <p className="text-sm text-[#0A1633]/65">
                Retrouvez vos commandes, vos proches et vos comptes rendus de visite.
              </p>

              <label className="block">
                <span className="text-sm font-medium text-[#0A1633]">Adresse e-mail</span>
                <input
                  required
                  type="email"
                  autoComplete="email"
                  value={email}
                  aria-invalid={Boolean(erreursConnexion.email)}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (erreursConnexion.email) {
                      setErreursConnexion((prev) => ({ ...prev, email: undefined }));
                    }
                  }}
                  placeholder="ex. clarisse.ewodo@exemple.cm"
                  className={`mt-1.5 min-h-[48px] w-full rounded-2xl border bg-[#FBF8F3] px-4 text-base text-[#0A1633] placeholder:text-[#0A1633]/40 ${
                    erreursConnexion.email ? 'border-[#E2513A]' : 'border-[#0A1633]/15'
                  }`}
                />
                {erreursConnexion.email && (
                  <p
                    role="alert"
                    className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#E2513A]"
                  >
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                    {erreursConnexion.email}
                  </p>
                )}
              </label>

              {!modeOtpConnexion ? (
                <label className="block">
                  <span className="text-sm font-medium text-[#0A1633]">Mot de passe</span>
                  <div className="relative mt-1.5">
                    <input
                      required
                      type={voirMdp ? 'text' : 'password'}
                      autoComplete="current-password"
                      value={motDePasse}
                      aria-invalid={Boolean(erreursConnexion.motDePasse)}
                      onChange={(e) => {
                        setMotDePasse(e.target.value);
                        if (erreursConnexion.motDePasse) {
                          setErreursConnexion((prev) => ({ ...prev, motDePasse: undefined }));
                        }
                      }}
                      placeholder="Entrez votre mot de passe"
                      className={`min-h-[48px] w-full rounded-2xl border bg-[#FBF8F3] py-2.5 pr-12 pl-4 text-base text-[#0A1633] placeholder:text-[#0A1633]/40 ${
                        erreursConnexion.motDePasse ? 'border-[#E2513A]' : 'border-[#0A1633]/15'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setVoirMdp((v) => !v)}
                      aria-label={voirMdp ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                      className="absolute top-1/2 right-2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-xl text-[#0A1633]/55 transition hover:bg-[#0A1633]/6 hover:text-[#0A1633]"
                    >
                      {voirMdp ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                    </button>
                  </div>
                  {erreursConnexion.motDePasse && (
                    <p
                      role="alert"
                      className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#E2513A]"
                    >
                      <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                      {erreursConnexion.motDePasse}
                    </p>
                  )}
                </label>
              ) : otpEnvoye ? (
                <label className="block">
                  <span className="text-sm font-medium text-[#0A1633]">
                    Code à 6 chiffres reçu par e-mail
                  </span>
                  <input
                    required
                    inputMode="numeric"
                    maxLength={6}
                    value={codeOtp}
                    aria-invalid={Boolean(erreursConnexion.codeOtp)}
                    onChange={(e) => {
                      setCodeOtp(e.target.value);
                      if (erreursConnexion.codeOtp) {
                        setErreursConnexion((prev) => ({ ...prev, codeOtp: undefined }));
                      }
                    }}
                    placeholder="______"
                    className={`mt-1.5 min-h-[48px] w-full rounded-2xl border bg-[#FBF8F3] px-4 text-center text-xl font-bold tracking-[0.35em] text-[#0A1633] placeholder:text-[#0A1633]/35 tabular-nums ${
                      erreursConnexion.codeOtp ? 'border-[#E2513A]' : 'border-[#2340F5]'
                    }`}
                  />
                  {erreursConnexion.codeOtp && (
                    <p
                      role="alert"
                      className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#E2513A]"
                    >
                      <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                      {erreursConnexion.codeOtp}
                    </p>
                  )}
                </label>
              ) : null}

              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <label className="inline-flex cursor-pointer items-center gap-2.5 select-none">
                  <input
                    type="checkbox"
                    checked={seSouvenirDeMoi}
                    onChange={(e) => setSeSouvenirDeMoi(e.target.checked)}
                    className="h-4.5 w-4.5 rounded border-[#0A1633]/25 accent-[#2340F5]"
                  />
                  <span className="font-medium text-[#0A1633]/80">Se souvenir de moi</span>
                </label>

                <button
                  type="button"
                  onClick={() => setOnglet('oublie')}
                  className="text-[#0A1633]/65 hover:text-[#0A1633] hover:underline"
                >
                  Mot de passe oublié ?
                </button>
              </div>

              <button
                type="submit"
                disabled={enChargement}
                className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full bg-[#2340F5] text-base font-semibold text-white shadow-md shadow-[#2340F5]/25 transition hover:bg-[#1B33CC] disabled:cursor-wait disabled:opacity-75"
              >
                {enChargement ? (
                  <>
                    <Loader2 className="h-5 w-5 animate-spin" />
                    <span>Connexion en cours…</span>
                  </>
                ) : (
                  <>
                    <span>
                      {modeOtpConnexion && !otpEnvoye
                        ? 'Envoyer le code par e-mail'
                        : 'Se connecter'}
                    </span>
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>

              {/* Séparateur + Bouton Continuer avec Google (grisé / inactif + infobulle au survol) */}
              <div className="relative flex items-center py-1">
                <div className="flex-1 border-t border-[#0A1633]/10" />
                <span className="px-3 text-xs font-medium text-[#0A1633]/45">ou</span>
                <div className="flex-1 border-t border-[#0A1633]/10" />
              </div>

              <BoutonGoogleInactif />

              <div className="pt-1 text-center">
                <button
                  type="button"
                  onClick={() => {
                    setModeOtpConnexion((v) => !v);
                    setOtpEnvoye(false);
                    setErreursConnexion({});
                  }}
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-[#2340F5] hover:underline"
                >
                  <Mail className="h-4 w-4" />
                  {modeOtpConnexion ? 'Utiliser mon mot de passe' : 'Ou recevoir un code par e-mail'}
                </button>
              </div>

              <p className="border-t border-[#0A1633]/8 pt-4 text-center text-sm text-[#0A1633]/70">
                Pas encore de compte ?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setOnglet('inscription');
                    setEtapeInscription(1);
                    setErreursConnexion({});
                    setErreurGlobale(null);
                  }}
                  className="font-semibold text-[#2340F5] hover:underline"
                >
                  Créer un compte
                </button>
              </p>
            </form>
          )}

          {/* INSCRIPTION EN 3 ÉTAPES (US-101) */}
          {onglet === 'inscription' && (
            <form noValidate onSubmit={soumettreInscription} className="mt-6 space-y-4">
              <h1 className="font-editorial text-4xl text-[#0A1633]">
                Inscription <span className="italic text-[#2340F5]">rapide</span>
              </h1>

              {/* Barre de progression visuelle en 3 traits */}
              <div className="grid grid-cols-3 gap-2" aria-hidden="true">
                {[1, 2, 3].map((step) => (
                  <div
                    key={step}
                    className={`h-1.5 rounded-full transition-colors ${
                      step <= etapeInscription ? 'bg-[#2340F5]' : 'bg-[#0A1633]/12'
                    }`}
                  />
                ))}
              </div>

              {etapeInscription === 1 && (
                <>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="block">
                      <span className="text-sm font-medium text-[#0A1633]">Prénom *</span>
                      <input
                        required
                        autoComplete="given-name"
                        value={prenom}
                        aria-invalid={Boolean(erreursInscription.prenom)}
                        onChange={(e) => {
                          setPrenom(e.target.value);
                          if (erreursInscription.prenom) {
                            setErreursInscription((p) => ({ ...p, prenom: undefined }));
                          }
                        }}
                        placeholder="ex. Clarisse"
                        className={`mt-1.5 min-h-[48px] w-full rounded-2xl border bg-[#FBF8F3] px-4 text-base text-[#0A1633] placeholder:text-[#0A1633]/40 ${
                          erreursInscription.prenom ? 'border-[#E2513A]' : 'border-[#0A1633]/15'
                        }`}
                      />
                      {erreursInscription.prenom && (
                        <p
                          role="alert"
                          className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#E2513A]"
                        >
                          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                          {erreursInscription.prenom}
                        </p>
                      )}
                    </label>
                    <label className="block">
                      <span className="text-sm font-medium text-[#0A1633]">Nom *</span>
                      <input
                        required
                        autoComplete="family-name"
                        value={nom}
                        aria-invalid={Boolean(erreursInscription.nom)}
                        onChange={(e) => {
                          setNom(e.target.value);
                          if (erreursInscription.nom) {
                            setErreursInscription((p) => ({ ...p, nom: undefined }));
                          }
                        }}
                        placeholder="ex. Ewodo"
                        className={`mt-1.5 min-h-[48px] w-full rounded-2xl border bg-[#FBF8F3] px-4 text-base text-[#0A1633] placeholder:text-[#0A1633]/40 ${
                          erreursInscription.nom ? 'border-[#E2513A]' : 'border-[#0A1633]/15'
                        }`}
                      />
                      {erreursInscription.nom && (
                        <p
                          role="alert"
                          className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#E2513A]"
                        >
                          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                          {erreursInscription.nom}
                        </p>
                      )}
                    </label>
                  </div>

                  <label className="block">
                    <span className="text-sm font-medium text-[#0A1633]">Adresse e-mail *</span>
                    <input
                      required
                      type="email"
                      autoComplete="email"
                      value={email}
                      aria-invalid={Boolean(erreursInscription.email)}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        if (erreursInscription.email) {
                          setErreursInscription((p) => ({ ...p, email: undefined }));
                        }
                      }}
                      placeholder="ex. vous@exemple.cm"
                      className={`mt-1.5 min-h-[48px] w-full rounded-2xl border bg-[#FBF8F3] px-4 text-base text-[#0A1633] placeholder:text-[#0A1633]/40 ${
                        erreursInscription.email ? 'border-[#E2513A]' : 'border-[#0A1633]/15'
                      }`}
                    />
                    {erreursInscription.email && (
                      <p
                        role="alert"
                        className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#E2513A]"
                      >
                        <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                        {erreursInscription.email}
                      </p>
                    )}
                  </label>

                  <label className="block">
                    <span className="text-sm font-medium text-[#0A1633]">Téléphone (+237) *</span>
                    <input
                      required
                      type="tel"
                      autoComplete="tel"
                      value={telephone}
                      aria-invalid={Boolean(erreursInscription.telephone)}
                      onChange={(e) => {
                        setTelephone(e.target.value);
                        if (erreursInscription.telephone) {
                          setErreursInscription((p) => ({ ...p, telephone: undefined }));
                        }
                      }}
                      placeholder="+237 6XX XX XX XX"
                      className={`mt-1.5 min-h-[48px] w-full rounded-2xl border bg-[#FBF8F3] px-4 text-base text-[#0A1633] placeholder:text-[#0A1633]/40 tabular-nums ${
                        erreursInscription.telephone ? 'border-[#E2513A]' : 'border-[#0A1633]/15'
                      }`}
                    />
                    {erreursInscription.telephone && (
                      <p
                        role="alert"
                        className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#E2513A]"
                      >
                        <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                        {erreursInscription.telephone}
                      </p>
                    )}
                  </label>
                </>
              )}

              {etapeInscription === 2 && (
                <>
                  <label className="block">
                    <span className="text-sm font-medium text-[#0A1633]">
                      Choisissez un mot de passe *
                    </span>
                    <div className="relative mt-1.5">
                      <input
                        required
                        minLength={8}
                        type={voirMdp ? 'text' : 'password'}
                        autoComplete="new-password"
                        value={motDePasse}
                        aria-invalid={Boolean(erreursInscription.motDePasse)}
                        onChange={(e) => {
                          setMotDePasse(e.target.value);
                          if (erreursInscription.motDePasse) {
                            setErreursInscription((p) => ({ ...p, motDePasse: undefined }));
                          }
                        }}
                        placeholder="Au moins 8 caractères"
                        className={`min-h-[48px] w-full rounded-2xl border bg-[#FBF8F3] py-2.5 pr-12 pl-4 text-base text-[#0A1633] placeholder:text-[#0A1633]/40 ${
                          erreursInscription.motDePasse ? 'border-[#E2513A]' : 'border-[#0A1633]/15'
                        }`}
                      />
                      <button
                        type="button"
                        onClick={() => setVoirMdp((v) => !v)}
                        aria-label={voirMdp ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                        className="absolute top-1/2 right-2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-xl text-[#0A1633]/55 transition hover:bg-[#0A1633]/6 hover:text-[#0A1633]"
                      >
                        {voirMdp ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                      </button>
                    </div>

                    {/* Jauge de solidité du mot de passe */}
                    {motDePasse.length > 0 && (
                      <div className="mt-2.5 space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-[#0A1633]/60">Solidité du mot de passe</span>
                          <span className="font-bold" style={{ color: forceMdp.couleur }}>
                            {forceMdp.label}
                          </span>
                        </div>
                        <div className="grid grid-cols-4 gap-1.5">
                          {[1, 2, 3, 4].map((lvl) => (
                            <div
                              key={lvl}
                              className="h-1.5 rounded-full transition-colors"
                              style={{
                                backgroundColor:
                                  lvl <= forceMdp.score ? forceMdp.couleur : 'rgba(10,22,51,0.1)',
                              }}
                            />
                          ))}
                        </div>
                        <div className="flex flex-wrap gap-x-3 gap-y-1 pt-0.5 text-[11px] text-[#0A1633]/60">
                          {[
                            { ok: forceMdp.criteres.longueur, txt: '8+ caractères' },
                            { ok: forceMdp.criteres.majuscule, txt: '1 majuscule' },
                            { ok: forceMdp.criteres.chiffre, txt: '1 chiffre' },
                          ].map((c) => (
                            <span
                              key={c.txt}
                              className={`inline-flex items-center gap-1 ${
                                c.ok ? 'font-semibold text-[#0F7A55]' : ''
                              }`}
                            >
                              <Check className="h-3 w-3" />
                              {c.txt}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {erreursInscription.motDePasse && (
                      <p
                        role="alert"
                        className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#E2513A]"
                      >
                        <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                        {erreursInscription.motDePasse}
                      </p>
                    )}
                  </label>

                  {/* Confirmation du mot de passe */}
                  <label className="block">
                    <span className="text-sm font-medium text-[#0A1633]">
                      Confirmez le mot de passe *
                    </span>
                    <div className="relative mt-1.5">
                      <input
                        required
                        type={voirConfirmMdp ? 'text' : 'password'}
                        autoComplete="new-password"
                        value={confirmMdp}
                        aria-invalid={Boolean(erreursInscription.confirmMdp)}
                        onChange={(e) => {
                          setConfirmMdp(e.target.value);
                          if (erreursInscription.confirmMdp) {
                            setErreursInscription((p) => ({ ...p, confirmMdp: undefined }));
                          }
                        }}
                        placeholder="Retapez le mot de passe"
                        className={`min-h-[48px] w-full rounded-2xl border bg-[#FBF8F3] py-2.5 pr-12 pl-4 text-base text-[#0A1633] placeholder:text-[#0A1633]/40 ${
                          erreursInscription.confirmMdp ? 'border-[#E2513A]' : 'border-[#0A1633]/15'
                        }`}
                      />
                      <button
                        type="button"
                        onClick={() => setVoirConfirmMdp((v) => !v)}
                        aria-label={
                          voirConfirmMdp ? 'Masquer la confirmation' : 'Afficher la confirmation'
                        }
                        className="absolute top-1/2 right-2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-xl text-[#0A1633]/55 transition hover:bg-[#0A1633]/6 hover:text-[#0A1633]"
                      >
                        {voirConfirmMdp ? (
                          <EyeOff className="h-5 w-5" />
                        ) : (
                          <Eye className="h-5 w-5" />
                        )}
                      </button>
                    </div>
                    {erreursInscription.confirmMdp && (
                      <p
                        role="alert"
                        className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#E2513A]"
                      >
                        <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                        {erreursInscription.confirmMdp}
                      </p>
                    )}
                  </label>

                  <div>
                    <label
                      className={`flex cursor-pointer items-start gap-3 rounded-2xl border bg-[#FBF8F3] p-4 ${
                        erreursInscription.consentementSante
                          ? 'border-[#E2513A]'
                          : 'border-[#0A1633]/12'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={consentementSante}
                        onChange={(e) => {
                          setConsentementSante(e.target.checked);
                          if (erreursInscription.consentementSante) {
                            setErreursInscription((p) => ({ ...p, consentementSante: undefined }));
                          }
                        }}
                        className="mt-1 h-5 w-5 accent-[#2340F5]"
                      />
                      <span className="text-sm leading-relaxed text-[#0A1633]/80">
                        J’accepte les{' '}
                        <Link to="/cgu" className="font-semibold text-[#2340F5] underline">
                          CGU
                        </Link>{' '}
                        et le traitement sécurisé de mes données de santé selon la{' '}
                        <Link
                          to="/confidentialite"
                          className="font-semibold text-[#2340F5] underline"
                        >
                          politique de confidentialité (loi camerounaise n° 2024/017)
                        </Link>
                        .
                      </span>
                    </label>
                    {erreursInscription.consentementSante && (
                      <p
                        role="alert"
                        className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#E2513A]"
                      >
                        <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                        {erreursInscription.consentementSante}
                      </p>
                    )}
                  </div>
                </>
              )}

              {etapeInscription === 3 && (
                <div className="space-y-4">
                  <div className="flex items-start gap-3 rounded-2xl bg-[#0F7A55]/10 p-4 text-sm text-[#0F7A55]">
                    <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" />
                    <span>
                      Un code de vérification à 6 chiffres a été envoyé à <strong>{email}</strong>{' '}
                      (valable 10 minutes).
                    </span>
                  </div>
                  <label className="block">
                    <span className="text-sm font-medium text-[#0A1633]">
                      Code de vérification *
                    </span>
                    <input
                      required
                      inputMode="numeric"
                      maxLength={6}
                      value={codeOtp}
                      aria-invalid={Boolean(erreursInscription.codeOtp)}
                      onChange={(e) => {
                        setCodeOtp(e.target.value);
                        if (erreursInscription.codeOtp) {
                          setErreursInscription((p) => ({ ...p, codeOtp: undefined }));
                        }
                      }}
                      placeholder="______"
                      className={`mt-1.5 min-h-[52px] w-full rounded-2xl border bg-[#FBF8F3] px-4 text-center text-2xl font-bold tracking-[0.35em] text-[#0A1633] placeholder:text-[#0A1633]/35 tabular-nums ${
                        erreursInscription.codeOtp ? 'border-[#E2513A]' : 'border-[#2340F5]'
                      }`}
                    />
                    {erreursInscription.codeOtp && (
                      <p
                        role="alert"
                        className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#E2513A]"
                      >
                        <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                        {erreursInscription.codeOtp}
                      </p>
                    )}
                  </label>

                  {/* Bouton Renvoyer le code avec compte à rebours 60s */}
                  <div className="text-center">
                    <button
                      type="button"
                      disabled={delaiRenvoiOtp > 0}
                      onClick={renvoyerCodeInscription}
                      className="inline-flex items-center gap-1.5 text-sm font-medium text-[#2340F5] hover:underline disabled:cursor-not-allowed disabled:text-[#0A1633]/45 disabled:no-underline"
                    >
                      <RotateCw className="h-3.5 w-3.5" />
                      {delaiRenvoiOtp > 0 ? (
                        <span className="tabular-nums">
                          Renvoyer le code dans {delaiRenvoiOtp} s
                        </span>
                      ) : (
                        <span>Renvoyer le code</span>
                      )}
                    </button>
                  </div>
                </div>
              )}

              <div className="flex gap-3 pt-2">
                {etapeInscription > 1 && (
                  <button
                    type="button"
                    disabled={enChargement}
                    onClick={() => {
                      setErreursInscription({});
                      setEtapeInscription((s) => (s === 3 ? 2 : 1));
                    }}
                    className="min-h-[52px] rounded-full border border-[#0A1633]/15 px-5 text-sm font-semibold text-[#0A1633]"
                  >
                    Retour
                  </button>
                )}
                <button
                  type="submit"
                  disabled={enChargement}
                  className="flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-full bg-[#2340F5] text-base font-semibold text-white shadow-md shadow-[#2340F5]/25 transition hover:bg-[#1B33CC] disabled:cursor-wait disabled:opacity-75"
                >
                  {enChargement ? (
                    <>
                      <Loader2 className="h-5 w-5 animate-spin" />
                      <span>Création du compte…</span>
                    </>
                  ) : (
                    <>
                      <span>{etapeInscription === 3 ? 'Valider mon compte' : 'Continuer'}</span>
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </button>
              </div>

              {etapeInscription === 1 && (
                <>
                  <div className="relative flex items-center py-1">
                    <div className="flex-1 border-t border-[#0A1633]/10" />
                    <span className="px-3 text-xs font-medium text-[#0A1633]/45">ou</span>
                    <div className="flex-1 border-t border-[#0A1633]/10" />
                  </div>
                  <BoutonGoogleInactif />
                </>
              )}

              <p className="border-t border-[#0A1633]/8 pt-4 text-center text-sm text-[#0A1633]/70">
                Déjà un compte ?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setOnglet('connexion');
                    setErreursConnexion({});
                    setErreursInscription({});
                    setErreurGlobale(null);
                  }}
                  className="font-semibold text-[#2340F5] hover:underline"
                >
                  Se connecter
                </button>
              </p>
            </form>
          )}

          {/* MOT DE PASSE OUBLIÉ (US-103) */}
          {onglet === 'oublie' && (
            <form onSubmit={soumettreOublie} className="mt-6 space-y-4">
              <div className="flex items-center gap-2 text-[#2340F5]">
                <KeyRound className="h-5 w-5" />
                <span className="text-xs font-bold tracking-wider uppercase">Réinitialisation</span>
              </div>
              <h1 className="font-editorial text-4xl text-[#0A1633]">Mot de passe oublié</h1>

              <label className="block">
                <span className="text-sm font-medium text-[#0A1633]">Adresse e-mail du compte</span>
                <input
                  required
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1.5 min-h-[48px] w-full rounded-2xl border border-[#0A1633]/15 bg-[#FBF8F3] px-4 text-base"
                />
              </label>

              {etapeOublie === 2 && (
                <>
                  <label className="block">
                    <span className="text-sm font-medium text-[#0A1633]">Code reçu par e-mail</span>
                    <input
                      required
                      maxLength={6}
                      value={codeOtp}
                      onChange={(e) => setCodeOtp(e.target.value)}
                      placeholder="______"
                      className="mt-1.5 min-h-[48px] w-full rounded-2xl border border-[#2340F5] bg-[#FBF8F3] px-4 text-center text-lg font-bold tracking-[0.3em] text-[#0A1633] placeholder:text-[#0A1633]/35 tabular-nums"
                    />
                  </label>
                  <label className="block">
                    <span className="text-sm font-medium text-[#0A1633]">Nouveau mot de passe</span>
                    <div className="relative mt-1.5">
                      <input
                        required
                        minLength={8}
                        type={voirNouveauMdp ? 'text' : 'password'}
                        value={nouveauMdp}
                        onChange={(e) => setNouveauMdp(e.target.value)}
                        placeholder="Au moins 8 caractères"
                        className="min-h-[48px] w-full rounded-2xl border border-[#0A1633]/15 bg-[#FBF8F3] py-2.5 pr-12 pl-4 text-base text-[#0A1633] placeholder:text-[#0A1633]/40"
                      />
                      <button
                        type="button"
                        onClick={() => setVoirNouveauMdp((v) => !v)}
                        aria-label={
                          voirNouveauMdp ? 'Masquer le mot de passe' : 'Afficher le mot de passe'
                        }
                        className="absolute top-1/2 right-2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-xl text-[#0A1633]/55 transition hover:bg-[#0A1633]/6 hover:text-[#0A1633]"
                      >
                        {voirNouveauMdp ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                      </button>
                    </div>
                  </label>
                </>
              )}

              <button
                type="submit"
                disabled={enChargement}
                className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full bg-[#2340F5] text-base font-semibold text-white disabled:cursor-wait disabled:opacity-75"
              >
                {enChargement ? (
                  <>
                    <Loader2 className="h-5 w-5 animate-spin" />
                    <span>Traitement en cours…</span>
                  </>
                ) : etapeOublie === 1 ? (
                  'Recevoir le code par e-mail'
                ) : (
                  'Enregistrer le mot de passe'
                )}
              </button>

              <p className="border-t border-[#0A1633]/8 pt-4 text-center text-sm text-[#0A1633]/70">
                <button
                  type="button"
                  onClick={() => {
                    setOnglet('connexion');
                    setEtapeOublie(1);
                    setErreursConnexion({});
                    setErreurGlobale(null);
                  }}
                  className="font-semibold text-[#2340F5] hover:underline"
                >
                  Retour à la connexion
                </button>
              </p>
            </form>
          )}

          <div className="mt-6 flex items-center justify-center gap-2 text-xs text-[#0A1633]/55">
            <ShieldCheck className="h-4 w-4 text-[#0F7A55]" />
            <span>Connexion protégée · Vos données de santé restent confidentielles</span>
          </div>
        </div>

        {/* Liens discrets sous la carte (façon Google / Facebook) */}
        <div className="mt-5 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs font-medium text-[#0A1633]/60">
          <a
            href={lienWhatsApp('Bonjour MedAssist+, j’ai besoin d’aide pour me connecter à mon compte.')}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 hover:text-[#0F7A55] hover:underline"
          >
            <MessageCircle className="h-3.5 w-3.5 text-[#0F7A55]" />
            Aide (WhatsApp)
          </a>
          <Link to="/confidentialite" className="hover:text-[#0A1633] hover:underline">
            Confidentialité
          </Link>
          <Link to="/cgu" className="hover:text-[#0A1633] hover:underline">
            Conditions
          </Link>
        </div>
      </div>
    </div>
  );
}
