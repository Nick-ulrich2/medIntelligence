import { ArrowRight, CheckCircle2, KeyRound, Mail, ShieldCheck } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { LogoMedAssist } from '../components/LogoMedAssist';
import { useAppState } from '../context/AppStateContext';

type OngletAuth = 'connexion' | 'inscription' | 'oublie';

export function AuthPage() {
  const { connecter, inscrire, notifier } = useAppState();
  const navigate = useNavigate();

  const [onglet, setOnglet] = useState<OngletAuth>('connexion');
  const [modeOtpConnexion, setModeOtpConnexion] = useState(false);
  const [otpEnvoye, setOtpEnvoye] = useState(false);

  // Champs connexion
  const [email, setEmail] = useState('clarisse.ewodo@exemple.cm');
  const [motDePasse, setMotDePasse] = useState('••••••••••');
  const [codeOtp, setCodeOtp] = useState('');

  // Champs inscription 3 étapes
  const [etapeInscription, setEtapeInscription] = useState<1 | 2 | 3>(1);
  const [prenom, setPrenom] = useState('');
  const [nom, setNom] = useState('');
  const [telephone, setTelephone] = useState('+237 ');
  const [consentementSante, setConsentementSante] = useState(false);

  // Mot de passe oublié
  const [etapeOublie, setEtapeOublie] = useState<1 | 2>(1);
  const [nouveauMdp, setNouveauMdp] = useState('');

  const soumettreConnexion = (e: FormEvent) => {
    e.preventDefault();
    if (modeOtpConnexion && !otpEnvoye) {
      setOtpEnvoye(true);
      notifier('Code de connexion (6 chiffres) envoyé par e-mail · valide 10 min.');
      return;
    }
    const cible = email.toLowerCase().includes('brigitte') ? 'coordinatrice' : 'patient';
    connecter(email, cible);
    navigate(cible === 'coordinatrice' ? '/back-office' : '/espace');
  };

  const soumettreInscription = (e: FormEvent) => {
    e.preventDefault();
    if (etapeInscription === 1) {
      setEtapeInscription(2);
      return;
    }
    if (etapeInscription === 2) {
      if (!consentementSante) {
        notifier('Le consentement explicite données de santé est requis.', 'corail');
        return;
      }
      setEtapeInscription(3);
      notifier('Code de vérification envoyé par e-mail (valide 10 min · 5 essais max).');
      return;
    }
    inscrire({
      prenom: prenom.trim() || 'Patient',
      nom: nom.trim() || 'Douala',
      email: email.trim(),
      telephone: telephone.trim(),
    });
    navigate('/espace');
  };

  const soumettreOublie = (e: FormEvent) => {
    e.preventDefault();
    if (etapeOublie === 1) {
      setEtapeOublie(2);
      notifier('Code de réinitialisation envoyé par e-mail.');
      return;
    }
    notifier('Mot de passe réinitialisé avec succès ! Connectez-vous.', 'foret');
    setOnglet('connexion');
    setEtapeOublie(1);
    setCodeOtp('');
    setNouveauMdp('');
  };

  return (
    <div className="bg-ivoire-dots py-10 sm:py-16">
      <div className="mx-auto max-w-lg px-4">
        <div className="rounded-[2rem] border border-[#0A1633]/10 bg-white p-6 shadow-sm sm:p-8">
          <div className="mb-6 flex justify-center">
            <LogoMedAssist size="md" />
          </div>

          {/* Onglets */}
          <div className="grid grid-cols-2 gap-2 rounded-full bg-[#F3F5FA] p-1">
            <button
              type="button"
              onClick={() => setOnglet('connexion')}
              className={`min-h-[44px] rounded-full text-sm font-semibold transition ${
                onglet === 'connexion' || onglet === 'oublie'
                  ? 'bg-white text-[#0A1633] shadow-xs'
                  : 'text-[#0A1633]/65'
              }`}
            >
              Connexion
            </button>
            <button
              type="button"
              onClick={() => {
                setOnglet('inscription');
                setEtapeInscription(1);
              }}
              className={`min-h-[44px] rounded-full text-sm font-semibold transition ${
                onglet === 'inscription'
                  ? 'bg-white text-[#0A1633] shadow-xs'
                  : 'text-[#0A1633]/65'
              }`}
            >
              Créer un compte
            </button>
          </div>

          {/* CONNEXION */}
          {onglet === 'connexion' && (
            <form onSubmit={soumettreConnexion} className="mt-6 space-y-4">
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
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1.5 min-h-[48px] w-full rounded-2xl border border-[#0A1633]/15 bg-[#FBF8F3] px-4 text-base"
                />
              </label>

              {!modeOtpConnexion ? (
                <label className="block">
                  <span className="text-sm font-medium text-[#0A1633]">Mot de passe</span>
                  <input
                    required
                    type="password"
                    value={motDePasse}
                    onChange={(e) => setMotDePasse(e.target.value)}
                    className="mt-1.5 min-h-[48px] w-full rounded-2xl border border-[#0A1633]/15 bg-[#FBF8F3] px-4 text-base"
                  />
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
                    onChange={(e) => setCodeOtp(e.target.value)}
                    placeholder="123456"
                    className="mt-1.5 min-h-[48px] w-full rounded-2xl border border-[#2340F5] bg-[#FBF8F3] px-4 text-center text-xl font-bold tracking-[0.35em] tabular-nums"
                  />
                </label>
              ) : null}

              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <button
                  type="button"
                  onClick={() => {
                    setModeOtpConnexion((v) => !v);
                    setOtpEnvoye(false);
                  }}
                  className="inline-flex items-center gap-1.5 font-medium text-[#2340F5] hover:underline"
                >
                  <Mail className="h-4 w-4" />
                  {modeOtpConnexion ? 'Utiliser mon mot de passe' : 'Recevoir un code par e-mail'}
                </button>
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
                className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full bg-[#2340F5] text-base font-semibold text-white shadow-md shadow-[#2340F5]/25 hover:bg-[#1B33CC]"
              >
                {modeOtpConnexion && !otpEnvoye ? 'Envoyer le code par e-mail' : 'Se connecter'}
                <ArrowRight className="h-4 w-4" />
              </button>

              {/* Raccourcis démo */}
              <div className="mt-4 border-t border-[#0A1633]/8 pt-4">
                <p className="text-xs font-semibold tracking-wider text-[#0A1633]/50 uppercase">
                  Accès rapide démo
                </p>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      connecter('clarisse.ewodo@exemple.cm', 'patient');
                      navigate('/espace');
                    }}
                    className="min-h-[44px] rounded-xl border border-[#0A1633]/12 bg-[#FBF8F3] px-3 text-xs font-semibold text-[#0A1633] hover:border-[#2340F5]"
                  >
                    Patient · Clarisse
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      connecter('brigitte.ndi@medassistplus.cm', 'coordinatrice');
                      navigate('/back-office');
                    }}
                    className="min-h-[44px] rounded-xl border border-[#0A1633]/12 bg-[#0A1633] px-3 text-xs font-semibold text-white hover:bg-[#2340F5]"
                  >
                    Back-office · Brigitte
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* INSCRIPTION EN 3 ÉTAPES (US-101) */}
          {onglet === 'inscription' && (
            <form onSubmit={soumettreInscription} className="mt-6 space-y-4">
              <div className="flex items-center justify-between">
                <h1 className="font-editorial text-4xl text-[#0A1633]">
                  Inscription <span className="italic text-[#2340F5]">rapide</span>
                </h1>
                <span className="rounded-full bg-[#F3F5FA] px-3 py-1 text-xs font-bold text-[#2340F5] tabular-nums">
                  Étape {etapeInscription} / 3
                </span>
              </div>

              {etapeInscription === 1 && (
                <>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="block">
                      <span className="text-sm font-medium text-[#0A1633]">Prénom *</span>
                      <input
                        required
                        value={prenom}
                        onChange={(e) => setPrenom(e.target.value)}
                        placeholder="Clarisse"
                        className="mt-1.5 min-h-[48px] w-full rounded-2xl border border-[#0A1633]/15 bg-[#FBF8F3] px-4 text-base"
                      />
                    </label>
                    <label className="block">
                      <span className="text-sm font-medium text-[#0A1633]">Nom *</span>
                      <input
                        required
                        value={nom}
                        onChange={(e) => setNom(e.target.value)}
                        placeholder="Ewodo"
                        className="mt-1.5 min-h-[48px] w-full rounded-2xl border border-[#0A1633]/15 bg-[#FBF8F3] px-4 text-base"
                      />
                    </label>
                  </div>
                  <label className="block">
                    <span className="text-sm font-medium text-[#0A1633]">Adresse e-mail *</span>
                    <input
                      required
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="vous@exemple.cm"
                      className="mt-1.5 min-h-[48px] w-full rounded-2xl border border-[#0A1633]/15 bg-[#FBF8F3] px-4 text-base"
                    />
                  </label>
                  <label className="block">
                    <span className="text-sm font-medium text-[#0A1633]">Téléphone (+237) *</span>
                    <input
                      required
                      type="tel"
                      value={telephone}
                      onChange={(e) => setTelephone(e.target.value)}
                      className="mt-1.5 min-h-[48px] w-full rounded-2xl border border-[#0A1633]/15 bg-[#FBF8F3] px-4 text-base tabular-nums"
                    />
                  </label>
                </>
              )}

              {etapeInscription === 2 && (
                <>
                  <label className="block">
                    <span className="text-sm font-medium text-[#0A1633]">
                      Choisissez un mot de passe (8 caractères min.) *
                    </span>
                    <input
                      required
                      minLength={8}
                      type="password"
                      value={motDePasse}
                      onChange={(e) => setMotDePasse(e.target.value)}
                      className="mt-1.5 min-h-[48px] w-full rounded-2xl border border-[#0A1633]/15 bg-[#FBF8F3] px-4 text-base"
                    />
                  </label>

                  <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-[#0A1633]/12 bg-[#FBF8F3] p-4">
                    <input
                      type="checkbox"
                      checked={consentementSante}
                      onChange={(e) => setConsentementSante(e.target.checked)}
                      className="mt-1 h-5 w-5 accent-[#2340F5]"
                    />
                    <span className="text-sm leading-relaxed text-[#0A1633]/80">
                      J’accepte les{' '}
                      <Link to="/cgu" className="font-semibold text-[#2340F5] underline">
                        CGU
                      </Link>{' '}
                      et le traitement sécurisé de mes données de santé selon la{' '}
                      <Link to="/confidentialite" className="font-semibold text-[#2340F5] underline">
                        politique de confidentialité (loi camerounaise n° 2024/017)
                      </Link>
                      .
                    </span>
                  </label>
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
                      onChange={(e) => setCodeOtp(e.target.value)}
                      placeholder="482910"
                      className="mt-1.5 min-h-[52px] w-full rounded-2xl border border-[#2340F5] bg-[#FBF8F3] px-4 text-center text-2xl font-bold tracking-[0.35em] tabular-nums"
                    />
                  </label>
                </div>
              )}

              <div className="flex gap-3 pt-2">
                {etapeInscription > 1 && (
                  <button
                    type="button"
                    onClick={() => setEtapeInscription((s) => (s === 3 ? 2 : 1))}
                    className="min-h-[52px] rounded-full border border-[#0A1633]/15 px-5 text-sm font-semibold text-[#0A1633]"
                  >
                    Retour
                  </button>
                )}
                <button
                  type="submit"
                  className="flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-full bg-[#2340F5] text-base font-semibold text-white shadow-md shadow-[#2340F5]/25 hover:bg-[#1B33CC]"
                >
                  {etapeInscription === 3 ? 'Valider mon compte' : 'Continuer'}
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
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
                      placeholder="123456"
                      className="mt-1.5 min-h-[48px] w-full rounded-2xl border border-[#2340F5] bg-[#FBF8F3] px-4 text-center text-lg font-bold tracking-[0.3em] tabular-nums"
                    />
                  </label>
                  <label className="block">
                    <span className="text-sm font-medium text-[#0A1633]">Nouveau mot de passe</span>
                    <input
                      required
                      minLength={8}
                      type="password"
                      value={nouveauMdp}
                      onChange={(e) => setNouveauMdp(e.target.value)}
                      className="mt-1.5 min-h-[48px] w-full rounded-2xl border border-[#0A1633]/15 bg-[#FBF8F3] px-4 text-base"
                    />
                  </label>
                </>
              )}

              <button
                type="submit"
                className="flex min-h-[52px] w-full items-center justify-center rounded-full bg-[#2340F5] text-base font-semibold text-white"
              >
                {etapeOublie === 1 ? 'Recevoir le code par e-mail' : 'Enregistrer le mot de passe'}
              </button>
            </form>
          )}

          <div className="mt-6 flex items-center justify-center gap-2 text-xs text-[#0A1633]/55">
            <ShieldCheck className="h-4 w-4 text-[#0F7A55]" />
            <span>Mots de passe hachés Argon2 · Session JWT sécurisée</span>
          </div>
        </div>
      </div>
    </div>
  );
}
