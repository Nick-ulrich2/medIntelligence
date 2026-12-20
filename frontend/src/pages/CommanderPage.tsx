import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Banknote,
  Check,
  CreditCard,
  MapPin,
  MessageCircle,
  Plus,
  Search,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { DoualaMapPicker } from '../components/DoualaMapPicker';
import { LogoMedAssist } from '../components/LogoMedAssist';
import { useAppState } from '../context/AppStateContext';
import { extraireErreursChamps } from '../services/api';
import type { Commande, MoyenPaiement } from '../types/medassist';
import { formatDuree, formatFCFA, LIBELLE_PAIEMENT, lienWhatsApp } from '../utils/format';

function genererProchainsJours(nb = 5) {
  const result: { iso: string; jour: string; num: string; etiquette: string }[] = [];
  const base = new Date();
  for (let i = 0; i < nb; i += 1) {
    const d = new Date(base);
    d.setDate(base.getDate() + i);
    const iso = d.toISOString().slice(0, 10);
    const jourCourt = new Intl.DateTimeFormat('fr-FR', { weekday: 'short' })
      .format(d)
      .replace('.', '');
    const jourCap = jourCourt.charAt(0).toUpperCase() + jourCourt.slice(1);
    const num = String(d.getDate()).padStart(2, '0');
    const etiquette = i === 0 ? 'Aujourd’hui' : i === 1 ? 'Demain' : jourCap;
    result.push({ iso, jour: jourCap, num, etiquette });
  }
  return result;
}

function detecterOperateurCameroun(tel: string): 'mtn_momo' | 'orange_money' | null {
  const digits = tel.replace(/\D/g, '');
  const local = digits.startsWith('237') ? digits.slice(3) : digits;
  if (local.length < 3) return null;
  if (/^(67|68|65[0-4])/.test(local)) return 'mtn_momo';
  if (/^(69|65[5-9])/.test(local)) return 'orange_money';
  return null;
}

const CRENEAUX = [
  { id: '06 h 30 – 08 h 30', complet: false, urgentSiAujourdhui: true },
  { id: '08 h 30 – 10 h 30', complet: false, urgentSiAujourdhui: true },
  { id: '10 h 30 – 12 h 30', complet: false, urgentSiAujourdhui: false },
  { id: '12 h 30 – 14 h 30', complet: false, urgentSiAujourdhui: false },
  { id: '14 h 30 – 16 h 30', complet: false, urgentSiAujourdhui: false },
  { id: '16 h 30 – 18 h 30', complet: false, urgentSiAujourdhui: false },
  { id: '18 h 30 – 20 h 30', complet: false, urgentSiAujourdhui: false },
];

/** Gerbe de 14 croix « + » de la marque MedAssist+ (Design v2 p. 8) */
function GerbeCroixMarque() {
  const particules = Array.from({ length: 14 }, (_, i) => {
    const angle = (i / 14) * Math.PI * 2;
    const distance = 44 + (i % 3) * 18;
    return {
      id: i,
      x: Math.cos(angle) * distance,
      y: Math.sin(angle) * distance,
      color: i % 3 === 0 ? '#2340F5' : i % 3 === 1 ? '#0F7A55' : '#FFB547',
    };
  });

  return (
    <div className="relative mx-auto flex h-24 w-24 items-center justify-center">
      {particules.map((p) => (
        <motion.span
          key={p.id}
          initial={{ x: 0, y: 0, opacity: 1, scale: 0.4 }}
          animate={{ x: p.x, y: p.y, opacity: 0, scale: 1.15 }}
          transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
          style={{ color: p.color }}
          className="pointer-events-none absolute text-base font-extrabold"
          aria-hidden="true"
        >
          +
        </motion.span>
      ))}
      <motion.span
        initial={{ scale: 0.6, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
        className="flex h-20 w-20 items-center justify-center rounded-full bg-[#0F7A55]/15 text-[#0F7A55]"
      >
        <Check className="h-10 w-10 stroke-[2.8]" />
      </motion.span>
    </div>
  );
}

export function CommanderPage() {
  const [searchParams] = useSearchParams();
  const {
    utilisateur,
    soins,
    beneficiaires,
    adresses,
    ajouterBeneficiaire,
    quartiers,
    creerCommande,
    notifier,
  } = useAppState();

  const joursDisponibles = useMemo(() => genererProchainsJours(5), []);
  const soinsVisibles = useMemo(() => soins.filter((s) => s.visible), [soins]);
  const soinInitial =
    soinsVisibles.find((s) => s.slug === searchParams.get('soin')) ?? soinsVisibles[0];

  const [etape, setEtape] = useState<1 | 2 | 3 | 4>(1);
  const [direction, setDirection] = useState<1 | -1>(1);

  // Étape 1 : bénéficiaire & soin + recherche rapide
  const [beneficiaireId, setBeneficiaireId] = useState<number>(beneficiaires[0]?.id ?? 1);
  const [soinId, setSoinId] = useState<number>(soinInitial?.id ?? 1);
  const [filtreSoin, setFiltreSoin] = useState('');
  const [ajoutProcheOuvert, setAjoutProcheOuvert] = useState(false);
  const [nouveauPrenom, setNouveauPrenom] = useState('');
  const [nouveauLien, setNouveauLien] = useState<'mere' | 'pere' | 'enfant' | 'conjoint' | 'autre'>(
    'pere',
  );

  // Étape 2 : jour & créneau (dates dynamiques à partir d'aujourd'hui)
  const [dateSoin, setDateSoin] = useState(joursDisponibles[0].iso);
  const [creneau, setCreneau] = useState('08 h 30 – 10 h 30');

  // Étape 3 : adresse à Douala (vide par défaut, raccourcis adresses enregistrées)
  const quartierParam = Number(searchParams.get('quartier'));
  const quartierInitial =
    quartiers.find((q) => q.id === quartierParam) ??
    quartiers.find((q) => q.id === 6) ??
    quartiers[0];
  const [quartierId, setQuartierId] = useState<number>(quartierInitial?.id ?? 6);
  const [position, setPosition] = useState({
    lat: quartierInitial?.lat ?? 4.0882,
    lng: quartierInitial?.lng ?? 9.7396,
  });
  const [repere, setRepere] = useState('');
  const [adresseSelectionneeId, setAdresseSelectionneeId] = useState<number | undefined>(undefined);
  const [telephone, setTelephone] = useState(utilisateur?.telephone ?? '');
  const [besoin, setBesoin] = useState('');
  const [erreursEtape3, setErreursEtape3] = useState<{ repere?: string; telephone?: string }>({});

  // Étape 4 : paiement & confirmation
  const [moyenPaiement, setMoyenPaiement] = useState<MoyenPaiement>('mtn_momo');
  const [telephonePaiement, setTelephonePaiement] = useState(utilisateur?.telephone ?? '');
  const [erreurPaiement, setErreurPaiement] = useState('');
  const [enEnvoi, setEnEnvoi] = useState(false);
  const [attenteMobileMoney, setAttenteMobileMoney] = useState(false);
  const [commandeConfirmee, setCommandeConfirmee] = useState<Commande | null>(null);

  const soinsFiltres = useMemo(() => {
    const q = filtreSoin.trim().toLowerCase();
    if (!q) return soinsVisibles;
    return soinsVisibles.filter((s) =>
      `${s.nom} ${s.description} ${s.categorie_nom}`.toLowerCase().includes(q),
    );
  }, [soinsVisibles, filtreSoin]);

  const soinActif = soinsVisibles.find((s) => s.id === soinId) ?? soinsVisibles[0];
  const beneficiaireActif =
    beneficiaires.find((b) => b.id === beneficiaireId) ?? beneficiaires[0];
  const quartierActif = quartiers.find((q) => q.id === quartierId) ?? quartiers[0];
  const quartiersDesservis = useMemo(() => quartiers.filter((q) => q.desservi), [quartiers]);

  const estUrgent =
    dateSoin === joursDisponibles[0].iso &&
    Boolean(CRENEAUX.find((c) => c.id === creneau)?.urgentSiAujourdhui);

  const fraisDeplacement = quartierActif?.desservi ? quartierActif.frais_deplacement : 0;
  const montantTotal = (soinActif?.prix ?? 0) + fraisDeplacement;
  const operateurDetecte = detecterOperateurCameroun(telephonePaiement);

  const allerEtape = (cible: 1 | 2 | 3 | 4) => {
    // Valider l'étape 3 avant de passer au paiement
    if (etape === 3 && cible === 4) {
      const errs: { repere?: string; telephone?: string } = {};
      if (!repere.trim()) {
        errs.repere = 'Indiquez un repère simple pour aider le soignant à trouver la maison.';
      }
      if (telephone.replace(/\D/g, '').length < 9) {
        errs.telephone = 'Entrez un numéro joignable (ex. +237 6XX XX XX XX).';
      }
      if (Object.keys(errs).length > 0) {
        setErreursEtape3(errs);
        return;
      }
      setErreursEtape3({});
      if (!telephonePaiement.trim()) {
        setTelephonePaiement(telephone.trim());
      }
    }

    setDirection(cible >= etape ? 1 : -1);
    setEtape(cible);
  };

  const validerNouveauProche = async () => {
    if (!nouveauPrenom.trim()) return;
    try {
      const b = await ajouterBeneficiaire({
        prenom: nouveauPrenom.trim(),
        nom: beneficiaireActif?.nom ?? utilisateur?.nom ?? 'Famille',
        lien: nouveauLien,
        age: 65,
        telephone: telephone || utilisateur?.telephone || '',
      });
      setBeneficiaireId(b.id);
      setNouveauPrenom('');
      setAjoutProcheOuvert(false);
    } catch (err) {
      const { global, champs } = extraireErreursChamps(err);
      notifier(global ?? Object.values(champs)[0] ?? 'Impossible d’ajouter ce proche.', 'corail');
    }
  };

  const appliquerAdresseEnregistree = (adrId: number) => {
    const adr = adresses.find((a) => a.id === adrId);
    if (!adr) return;
    setAdresseSelectionneeId(adr.id);
    setQuartierId(adr.quartier_id);
    setPosition({ lat: adr.lat, lng: adr.lng });
    setRepere(adr.repere);
    if (adr.telephone) setTelephone(adr.telephone);
    setErreursEtape3((prev) => ({ ...prev, repere: undefined }));
  };

  const finaliserCommande = async () => {
    if (!soinActif || !beneficiaireActif || !quartierActif || !quartierActif.desservi) return;

    if (moyenPaiement === 'mtn_momo' || moyenPaiement === 'orange_money') {
      if (telephonePaiement.replace(/\D/g, '').length < 9) {
        setErreurPaiement('Entrez le numéro Mobile Money à débiter (ex. +237 6XX XX XX XX).');
        return;
      }
    }
    setErreurPaiement('');
    setEnEnvoi(true);

    const estMobileMoney = moyenPaiement === 'mtn_momo' || moyenPaiement === 'orange_money';
    if (estMobileMoney) {
      setAttenteMobileMoney(true);
    }

    try {
      const cmd = await creerCommande({
        soin: soinActif,
        beneficiaire: beneficiaireActif,
        date_soin: dateSoin,
        creneau,
        urgence: estUrgent,
        quartier: quartierActif,
        repere: repere.trim(),
        telephone: telephone.trim(),
        telephone_paiement: telephonePaiement.trim(),
        lat: position.lat,
        lng: position.lng,
        adresse_id: adresseSelectionneeId,
        besoin: besoin.trim(),
        moyen_paiement: moyenPaiement,
      });
      setAttenteMobileMoney(false);
      setCommandeConfirmee(cmd);
    } catch (err) {
      setAttenteMobileMoney(false);
      const { global, champs } = extraireErreursChamps(err);
      const msg =
        global ??
        Object.values(champs)[0] ??
        'Impossible d’enregistrer la commande. Vérifiez vos informations.';
      setErreurPaiement(msg);
      notifier(msg, 'corail');
    } finally {
      setEnEnvoi(false);
    }
  };

  // ÉCRAN D'ATTENTE MOBILE MONEY (guidage USSD pas à pas adapté Douala)
  if (attenteMobileMoney) {
    const estMtn = moyenPaiement === 'mtn_momo';
    return (
      <div className="bg-ivoire-dots flex min-h-[75vh] items-center justify-center px-4 py-14">
        <div className="w-full max-w-md rounded-[2rem] border border-[#0A1633]/10 bg-white p-8 text-center shadow-xl">
          <div className="mb-4 flex justify-center">
            <LogoMedAssist size="sm" />
          </div>
          <span
            className={`mx-auto inline-flex rounded-2xl px-4 py-2 text-sm font-extrabold ${
              estMtn ? 'bg-[#FFB547] text-[#0A1633]' : 'bg-[#FF6B00] text-white'
            }`}
          >
            {estMtn ? 'MTN MoMo' : 'Orange Money'}
          </span>

          <div className="mx-auto my-7 h-16 w-16 animate-spin rounded-full border-4 border-[#2340F5]/20 border-t-[#2340F5]" />

          <h1 className="font-editorial text-3xl text-[#0A1633]">Regardez votre téléphone</h1>
          <p className="mt-2 text-sm leading-relaxed text-[#0A1633]/75">
            Une fenêtre de validation vient d’apparaître sur{' '}
            <strong className="tabular-nums">{telephonePaiement}</strong> pour régler{' '}
            <strong className="tabular-nums">{formatFCFA(montantTotal)}</strong>.
          </p>

          <ol className="mt-5 space-y-1.5 rounded-2xl bg-[#F3F5FA] p-4 text-left text-xs text-[#0A1633]/80">
            <li>
              <strong className="text-[#2340F5]">1.</strong> Saisissez votre code secret sur votre
              téléphone.
            </li>
            <li>
              <strong className="text-[#2340F5]">2.</strong> Ne fermez pas cette page pendant la
              confirmation.
            </li>
          </ol>

          <button
            type="button"
            onClick={() => setAttenteMobileMoney(false)}
            className="mt-5 text-xs font-semibold text-[#0A1633]/55 hover:text-[#0A1633] hover:underline"
          >
            Annuler et changer de mode de paiement
          </button>
        </div>
      </div>
    );
  }

  // ÉCRAN CONFIRMATION AVEC GERBE DE CROIX « + » (Design v2 p. 8)
  if (commandeConfirmee) {
    return (
      <div className="bg-ivoire-dots flex min-h-[75vh] items-center justify-center px-4 py-14">
        <div className="w-full max-w-md rounded-[2rem] border border-[#0A1633]/10 bg-white p-8 text-center shadow-xl">
          <div className="mb-4 flex justify-center">
            <LogoMedAssist size="sm" />
          </div>
          <GerbeCroixMarque />

          <h1 className="mt-4 font-editorial text-4xl text-[#0A1633] sm:text-5xl">
            Commande <span className="italic text-[#0F7A55]">confirmée</span>
          </h1>
          <p className="mt-3 text-base text-[#0A1633]/70">
            Vous recevez un e-mail dès qu’un soignant diplômé est affecté, en général sous 30
            minutes.
          </p>

          <div className="mt-6 space-y-2.5 rounded-2xl bg-[#F3F5FA] p-5 text-left text-sm">
            <div className="flex justify-between gap-2">
              <span className="text-[#0A1633]/60">N° de commande</span>
              <strong className="font-bold text-[#0A1633] tabular-nums">
                {commandeConfirmee.reference}
              </strong>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-[#0A1633]/60">Soin</span>
              <strong className="text-right font-semibold text-[#0A1633]">
                {commandeConfirmee.soin_nom}
              </strong>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-[#0A1633]/60">Date & créneau</span>
              <span className="font-medium text-[#0A1633] tabular-nums">
                {commandeConfirmee.date_soin} · {commandeConfirmee.creneau}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 border-t border-[#0A1633]/8 pt-2.5">
              <span className="text-[#0A1633]/60">
                {commandeConfirmee.statut_paiement === 'paye' ? 'Payé' : 'À régler à la visite'}
              </span>
              <span className="rounded-full bg-[#0F7A55]/15 px-3 py-1 text-xs font-bold text-[#0F7A55] tabular-nums">
                {formatFCFA(commandeConfirmee.montant_total)} ·{' '}
                {LIBELLE_PAIEMENT[commandeConfirmee.moyen_paiement]}
              </span>
            </div>
          </div>

          <div className="mt-7 flex flex-col gap-3">
            <Link
              to="/espace"
              className="flex min-h-[52px] items-center justify-center rounded-full bg-[#2340F5] text-base font-semibold text-white shadow-md shadow-[#2340F5]/25 hover:bg-[#1B33CC]"
            >
              Suivre ma commande
            </Link>
            <Link
              to="/"
              className="flex min-h-[48px] items-center justify-center rounded-full border border-[#0A1633]/12 text-sm font-semibold text-[#0A1633]"
            >
              Retour à l’accueil
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-ivoire-dots min-h-[80vh] py-8 sm:py-12">
      <div className="mx-auto max-w-2xl px-4">
        {/* En-tête + barre de progression */}
        <div className="mb-5 flex items-center justify-between gap-3">
          <div>
            <h1 className="font-editorial text-4xl text-[#0A1633]">Commander un soin</h1>
            <p className="text-sm text-[#0A1633]/65">
              {etape === 1
                ? 'Pour qui et quel soin'
                : etape === 2
                  ? 'Le jour et le créneau'
                  : etape === 3
                    ? 'L’adresse à Douala'
                    : 'Récapitulatif et paiement'}
            </p>
          </div>
          <span className="rounded-full bg-white px-4 py-2 text-sm font-bold text-[#2340F5] shadow-xs tabular-nums">
            {formatFCFA(montantTotal)}
          </span>
        </div>

        {/* Barre de progression visuelle en 4 traits */}
        <div className="mb-6 grid grid-cols-4 gap-2" aria-hidden="true">
          {[1, 2, 3, 4].map((step) => (
            <div
              key={step}
              className={`h-1.5 rounded-full transition-colors ${
                step <= etape ? 'bg-[#2340F5]' : 'bg-[#0A1633]/12'
              }`}
            />
          ))}
        </div>

        <div className="overflow-hidden rounded-[2rem] border border-[#0A1633]/10 bg-white p-6 shadow-sm sm:p-8">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={etape}
              initial={{ opacity: 0, x: direction * 28 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: direction * -28 }}
              transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
            >
              {/* ÉTAPE 1 : POUR QUI & QUEL SOIN */}
              {etape === 1 && (
                <div className="space-y-6">
                  <div>
                    <h2 className="text-base font-bold text-[#0A1633]">Pour qui ?</h2>
                    <div className="mt-3 flex flex-wrap gap-2.5">
                      {beneficiaires.map((b) => {
                        const actif = b.id === beneficiaireId;
                        const label =
                          b.lien === 'moi'
                            ? 'Moi'
                            : b.lien === 'mere'
                              ? `Maman (${b.prenom})`
                              : b.lien === 'pere'
                                ? `Papa (${b.prenom})`
                                : b.prenom;
                        return (
                          <motion.button
                            key={b.id}
                            type="button"
                            whileTap={{ scale: 0.97 }}
                            onClick={() => setBeneficiaireId(b.id)}
                            className={`min-h-[48px] rounded-full px-5 text-sm font-semibold transition ${
                              actif
                                ? 'bg-[#0A1633] text-white'
                                : 'border border-[#0A1633]/15 bg-[#FBF8F3] text-[#0A1633] hover:border-[#2340F5]'
                            }`}
                          >
                            {label}
                          </motion.button>
                        );
                      })}
                      <button
                        type="button"
                        onClick={() => setAjoutProcheOuvert((v) => !v)}
                        className="inline-flex min-h-[48px] items-center gap-1.5 rounded-full border border-dashed border-[#2340F5] px-4 text-sm font-semibold text-[#2340F5] hover:bg-[#2340F5]/5"
                      >
                        <Plus className="h-4 w-4" />
                        Ajouter
                      </button>
                    </div>

                    {ajoutProcheOuvert && (
                      <div className="mt-3 flex flex-wrap items-center gap-2 rounded-2xl bg-[#F3F5FA] p-3">
                        <input
                          value={nouveauPrenom}
                          onChange={(e) => setNouveauPrenom(e.target.value)}
                          placeholder="Prénom du proche"
                          className="min-h-[44px] flex-1 rounded-xl border border-[#0A1633]/15 bg-white px-3 text-sm text-[#0A1633] placeholder:text-[#0A1633]/40"
                        />
                        <select
                          value={nouveauLien}
                          onChange={(e) =>
                            setNouveauLien(
                              e.target.value as 'mere' | 'pere' | 'enfant' | 'conjoint' | 'autre',
                            )
                          }
                          className="min-h-[44px] rounded-xl border border-[#0A1633]/15 bg-white px-3 text-sm"
                        >
                          <option value="mere">Mère</option>
                          <option value="pere">Père</option>
                          <option value="enfant">Enfant</option>
                          <option value="conjoint">Conjoint</option>
                          <option value="autre">Autre</option>
                        </select>
                        <button
                          type="button"
                          onClick={validerNouveauProche}
                          className="min-h-[44px] rounded-xl bg-[#2340F5] px-4 text-sm font-semibold text-white"
                        >
                          Enregistrer
                        </button>
                      </div>
                    )}
                  </div>

                  <div>
                    <h2 className="text-base font-bold text-[#0A1633]">Quel soin ?</h2>
                    <div className="relative mt-2.5">
                      <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#0A1633]/45" />
                      <input
                        type="search"
                        value={filtreSoin}
                        onChange={(e) => setFiltreSoin(e.target.value)}
                        placeholder="Chercher un soin : injection, pansement, kiné…"
                        className="min-h-[46px] w-full rounded-2xl border border-[#0A1633]/12 bg-[#FBF8F3] py-2 pr-4 pl-10 text-sm text-[#0A1633] placeholder:text-[#0A1633]/40"
                      />
                    </div>

                    <div className="mt-3 max-h-72 space-y-2.5 overflow-y-auto pr-1">
                      {soinsFiltres.length === 0 ? (
                        <p className="rounded-2xl bg-[#FBF8F3] p-4 text-center text-sm text-[#0A1633]/65">
                          Aucun soin trouvé pour « {filtreSoin} ».
                        </p>
                      ) : (
                        soinsFiltres.map((soin) => {
                          const choisi = soin.id === soinId;
                          return (
                            <motion.button
                              key={soin.id}
                              type="button"
                              whileTap={{ scale: 0.99 }}
                              onClick={() => setSoinId(soin.id)}
                              className={`flex w-full items-center justify-between gap-4 rounded-2xl border p-4 text-left transition ${
                                choisi
                                  ? 'border-[#2340F5] bg-[#2340F5]/6 shadow-xs'
                                  : 'border-[#0A1633]/10 bg-[#FBF8F3] hover:border-[#0A1633]/25'
                              }`}
                            >
                              <div className="min-w-0">
                                <p className="font-semibold text-[#0A1633]">{soin.nom}</p>
                                <p className="mt-0.5 text-xs text-[#0A1633]/60">
                                  {formatDuree(soin.duree_min, soin.duree_max)}
                                  {soin.sur_ordonnance ? ' · Ordonnance requise' : ''}
                                </p>
                              </div>
                              <span className="shrink-0 text-base font-bold text-[#2340F5] tabular-nums">
                                {formatFCFA(soin.prix)}
                              </span>
                            </motion.button>
                          );
                        })
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* ÉTAPE 2 : JOUR & CRÉNEAU */}
              {etape === 2 && (
                <div className="space-y-6">
                  <div>
                    <h2 className="text-base font-bold text-[#0A1633]">Quel jour ?</h2>
                    <div className="mt-3 grid grid-cols-5 gap-2">
                      {joursDisponibles.map((j) => {
                        const actif = dateSoin === j.iso;
                        return (
                          <motion.button
                            key={j.iso}
                            type="button"
                            whileTap={{ scale: 0.96 }}
                            onClick={() => setDateSoin(j.iso)}
                            className={`flex min-h-[76px] flex-col items-center justify-center rounded-2xl border px-1 text-center transition ${
                              actif
                                ? 'border-[#2340F5] bg-[#2340F5] text-white shadow-md shadow-[#2340F5]/25'
                                : 'border-[#0A1633]/12 bg-[#FBF8F3] text-[#0A1633] hover:border-[#2340F5]'
                            }`}
                          >
                            <span className="text-[11px] font-medium opacity-80">
                              {j.etiquette}
                            </span>
                            <span className="mt-0.5 text-lg font-bold tabular-nums">{j.num}</span>
                          </motion.button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <h2 className="text-base font-bold text-[#0A1633]">Quel créneau ?</h2>
                    <p className="text-xs text-[#0A1633]/60">
                      Les créneaux déjà complets sont grisés et barrés.
                    </p>
                    <div className="mt-3 grid grid-cols-2 gap-3">
                      {CRENEAUX.map((c) => {
                        const actif = creneau === c.id && !c.complet;
                        return (
                          <motion.button
                            key={c.id}
                            type="button"
                            disabled={c.complet}
                            whileTap={c.complet ? undefined : { scale: 0.97 }}
                            onClick={() => setCreneau(c.id)}
                            className={`min-h-[52px] rounded-2xl border px-3 text-sm font-semibold tabular-nums transition ${
                              c.complet
                                ? 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400 line-through'
                                : actif
                                  ? 'border-[#2340F5] bg-[#2340F5]/10 text-[#2340F5]'
                                  : 'border-[#0A1633]/12 bg-[#FBF8F3] text-[#0A1633] hover:border-[#2340F5]'
                            }`}
                          >
                            {c.id}
                          </motion.button>
                        );
                      })}
                    </div>
                  </div>

                  {estUrgent && (
                    <div className="flex items-start gap-3 rounded-2xl bg-[#FFB547]/20 p-4 text-sm text-[#7A4B00]">
                      <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
                      <span>
                        <strong>Créneau rapide (&lt; 2 h) :</strong> votre demande sera traitée en
                        priorité si un soignant est disponible dans votre secteur.
                      </span>
                    </div>
                  )}
                </div>
              )}

              {/* ÉTAPE 3 : ADRESSE À DOUALA + CARTE LEAFLET */}
              {etape === 3 && (
                <div className="space-y-5">
                  {/* Raccourcis adresses enregistrées pour éviter de tout retaper */}
                  {adresses.length > 0 && (
                    <div>
                      <p className="text-xs font-semibold text-[#0A1633]/60">
                        Utiliser une adresse déjà enregistrée :
                      </p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {adresses.map((a) => (
                          <button
                            key={a.id}
                            type="button"
                            onClick={() => appliquerAdresseEnregistree(a.id)}
                            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[#0A1633]/12 bg-[#FBF8F3] px-3.5 text-xs font-semibold text-[#0A1633] transition hover:border-[#2340F5] hover:text-[#2340F5]"
                          >
                            <MapPin className="h-3.5 w-3.5 text-[#2340F5]" />
                            {a.libelle} · {a.quartier_nom}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <DoualaMapPicker
                    lat={position.lat}
                    lng={position.lng}
                    quartierNom={quartierActif.nom}
                    onChangePosition={(lat, lng) => setPosition({ lat, lng })}
                  />

                  <label className="block">
                    <span className="text-sm font-semibold text-[#0A1633]">
                      Quartier à Douala *
                    </span>
                    <select
                      value={quartierId}
                      onChange={(e) => {
                        const id = Number(e.target.value);
                        setQuartierId(id);
                        const found = quartiers.find((q) => q.id === id);
                        if (found) setPosition({ lat: found.lat, lng: found.lng });
                      }}
                      className="mt-1.5 min-h-[48px] w-full rounded-2xl border border-[#0A1633]/15 bg-[#FBF8F3] px-4 text-base"
                    >
                      <optgroup label="Quartiers desservis immédiatement">
                        {quartiers
                          .filter((q) => q.desservi)
                          .map((q) => (
                            <option key={q.id} value={q.id}>
                              {q.nom} (
                              {q.frais_deplacement === 0
                                ? 'déplacement inclus'
                                : `+${formatFCFA(q.frais_deplacement)}`}
                              )
                            </option>
                          ))}
                      </optgroup>
                      <optgroup label="Autres quartiers (sur demande WhatsApp)">
                        {quartiers
                          .filter((q) => !q.desservi)
                          .map((q) => (
                            <option key={q.id} value={q.id}>
                              {q.nom} — hors zone directe
                            </option>
                          ))}
                      </optgroup>
                    </select>
                  </label>

                  {!quartierActif.desservi ? (
                    <div
                      role="alert"
                      className="rounded-2xl border border-[#E2513A]/30 bg-[#E2513A]/8 p-5"
                    >
                      <h3 className="flex items-center gap-2 font-semibold text-[#B9321E]">
                        <MapPin className="h-5 w-5" />
                        {quartierActif.nom} n’est pas encore desservi en commande directe
                      </h3>
                      <p className="mt-2 text-sm text-[#0A1633]/75">
                        Quartiers actuellement couverts :{' '}
                        {quartiersDesservis.map((q) => q.nom).join(', ')}.
                      </p>
                      <div className="mt-4 flex flex-wrap gap-2">
                        <a
                          href={lienWhatsApp(
                            `Bonjour MedAssist+, je souhaite un soin (${soinActif.nom}) dans le quartier ${quartierActif.nom}. Est-ce possible ?`,
                          )}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex min-h-[48px] items-center gap-2 rounded-full bg-[#0F7A55] px-5 text-sm font-semibold text-white"
                        >
                          <MessageCircle className="h-4 w-4" />
                          Vérifier sur WhatsApp
                        </a>
                        <button
                          type="button"
                          onClick={() => {
                            const q = quartiersDesservis[0];
                            if (q) {
                              setQuartierId(q.id);
                              setPosition({ lat: q.lat, lng: q.lng });
                            }
                          }}
                          className="min-h-[48px] rounded-full border border-[#0A1633]/15 bg-white px-4 text-sm font-semibold text-[#0A1633]"
                        >
                          Choisir un quartier couvert
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <label className="block">
                        <span className="text-sm font-semibold text-[#0A1633]">
                          Repère pour trouver la maison *
                        </span>
                        <input
                          required
                          value={repere}
                          aria-invalid={Boolean(erreursEtape3.repere)}
                        onChange={(e) => {
                          setRepere(e.target.value);
                          setAdresseSelectionneeId(undefined);
                          if (erreursEtape3.repere) {
                            setErreursEtape3((p) => ({ ...p, repere: undefined }));
                          }
                        }}
                          placeholder="ex. Portail bleu après la pharmacie du carrefour"
                          className={`mt-1.5 min-h-[48px] w-full rounded-2xl border bg-[#FBF8F3] px-4 text-base text-[#0A1633] placeholder:text-[#0A1633]/40 ${
                            erreursEtape3.repere ? 'border-[#E2513A]' : 'border-[#2340F5]/45'
                          }`}
                        />
                        {erreursEtape3.repere && (
                          <p
                            role="alert"
                            className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#E2513A]"
                          >
                            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                            {erreursEtape3.repere}
                          </p>
                        )}
                      </label>

                      <div className="grid gap-4 sm:grid-cols-2">
                        <label className="block">
                          <span className="text-sm font-semibold text-[#0A1633]">
                            Téléphone joignable (+237) *
                          </span>
                          <input
                            required
                            type="tel"
                            value={telephone}
                            aria-invalid={Boolean(erreursEtape3.telephone)}
                            onChange={(e) => {
                              setTelephone(e.target.value);
                              if (erreursEtape3.telephone) {
                                setErreursEtape3((p) => ({ ...p, telephone: undefined }));
                              }
                            }}
                            placeholder="+237 6XX XX XX XX"
                            className={`mt-1.5 min-h-[48px] w-full rounded-2xl border bg-[#FBF8F3] px-4 text-base text-[#0A1633] placeholder:text-[#0A1633]/40 tabular-nums ${
                              erreursEtape3.telephone ? 'border-[#E2513A]' : 'border-[#0A1633]/15'
                            }`}
                          />
                          {erreursEtape3.telephone && (
                            <p
                              role="alert"
                              className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#E2513A]"
                            >
                              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                              {erreursEtape3.telephone}
                            </p>
                          )}
                        </label>
                        <label className="block">
                          <span className="text-sm font-semibold text-[#0A1633]">
                            Précisions (optionnel)
                          </span>
                          <input
                            value={besoin}
                            onChange={(e) => setBesoin(e.target.value)}
                            placeholder="Allergies, étage, ordonnance…"
                            className="mt-1.5 min-h-[48px] w-full rounded-2xl border border-[#0A1633]/15 bg-[#FBF8F3] px-4 text-base text-[#0A1633] placeholder:text-[#0A1633]/40"
                          />
                        </label>
                      </div>
                    </>
                  )}
                </div>
              )}

              {/* ÉTAPE 4 : RÉCAPITULATIF DÉTAILLÉ & PAIEMENT */}
              {etape === 4 && (
                <div className="space-y-6">
                  <div className="space-y-2 rounded-2xl bg-[#F3F5FA] p-5 text-sm">
                    <div className="flex justify-between gap-2">
                      <span className="text-[#0A1633]/65">Bénéficiaire</span>
                      <strong className="text-[#0A1633]">
                        {beneficiaireActif.prenom} {beneficiaireActif.nom}
                      </strong>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-[#0A1633]/65">Soin</span>
                      <strong className="text-right text-[#0A1633]">{soinActif.nom}</strong>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-[#0A1633]/65">Quand</span>
                      <span className="font-medium text-[#0A1633] tabular-nums">
                        {dateSoin} · {creneau}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-[#0A1633]/65">Lieu</span>
                      <span className="text-right font-medium text-[#0A1633]">
                        {quartierActif.nom} — {repere}
                      </span>
                    </div>
                    <div className="space-y-1 border-t border-[#0A1633]/10 pt-2.5 text-xs text-[#0A1633]/70">
                      <div className="flex justify-between tabular-nums">
                        <span>Tarif du soin</span>
                        <span>{formatFCFA(soinActif.prix)}</span>
                      </div>
                      <div className="flex justify-between tabular-nums">
                        <span>Déplacement ({quartierActif.nom})</span>
                        <span>
                          {fraisDeplacement === 0 ? 'Inclus' : `+${formatFCFA(fraisDeplacement)}`}
                        </span>
                      </div>
                    </div>
                    <div className="flex justify-between border-t border-[#0A1633]/10 pt-2.5 text-base font-bold text-[#0A1633]">
                      <span>Total à régler</span>
                      <span className="text-[#2340F5] tabular-nums">
                        {formatFCFA(montantTotal, false)}
                      </span>
                    </div>
                  </div>

                  <div>
                    <h2 className="text-base font-bold text-[#0A1633]">Mode de paiement</h2>
                    <div className="mt-3 grid gap-3 sm:grid-cols-2">
                      {(
                        [
                          {
                            id: 'mtn_momo',
                            label: 'MTN MoMo',
                            desc: 'Validation rapide sur votre téléphone',
                            badgeBg: 'bg-[#FFB547] text-[#0A1633]',
                            badgeTxt: 'MTN',
                            icone: Smartphone,
                          },
                          {
                            id: 'orange_money',
                            label: 'Orange Money',
                            desc: 'Validation par code secret',
                            badgeBg: 'bg-[#FF6B00] text-white',
                            badgeTxt: 'OM',
                            icone: Smartphone,
                          },
                          {
                            id: 'a_la_visite',
                            label: 'Paiement à la visite',
                            desc: 'En espèces lors du passage du soignant',
                            badgeBg: 'bg-[#0F7A55]/15 text-[#0F7A55]',
                            badgeTxt: 'Cash',
                            icone: Banknote,
                          },
                        ] as const
                      ).map((opt) => {
                        const actif = moyenPaiement === opt.id;
                        return (
                          <motion.button
                            key={opt.id}
                            type="button"
                            whileTap={{ scale: 0.98 }}
                            onClick={() => {
                              setMoyenPaiement(opt.id);
                              setErreurPaiement('');
                            }}
                            className={`flex items-start gap-3 rounded-2xl border p-4 text-left transition ${
                              actif
                                ? 'border-[#2340F5] bg-[#2340F5]/6 shadow-2xs'
                                : 'border-[#0A1633]/12 bg-[#FBF8F3] hover:border-[#0A1633]/25'
                            }`}
                          >
                            <span
                              className={`mt-0.5 rounded-lg px-2 py-1 text-[11px] font-extrabold ${opt.badgeBg}`}
                            >
                              {opt.badgeTxt}
                            </span>
                            <div>
                              <p className="font-semibold text-[#0A1633]">{opt.label}</p>
                              <p className="text-xs text-[#0A1633]/60">{opt.desc}</p>
                            </div>
                          </motion.button>
                        );
                      })}

                      {/* Carte bancaire grisée avec infobulle (cohérent avec Google sur /connexion) */}
                      <div className="group relative">
                        <button
                          type="button"
                          disabled
                          aria-disabled="true"
                          title="Pas encore disponible"
                          className="flex w-full cursor-not-allowed items-start gap-3 rounded-2xl border border-[#0A1633]/10 bg-[#F3F5FA] p-4 text-left opacity-60 grayscale"
                        >
                          <CreditCard className="mt-0.5 h-5 w-5 shrink-0 text-[#0A1633]/45" />
                          <div>
                            <p className="font-semibold text-[#0A1633]/65">Carte bancaire</p>
                            <p className="text-xs text-[#0A1633]/50">Bientôt disponible</p>
                          </div>
                        </button>
                        <span
                          role="tooltip"
                          className="pointer-events-none absolute -top-9 left-1/2 z-10 -translate-x-1/2 rounded-full bg-[#0A1633] px-3 py-1 text-xs font-semibold whitespace-nowrap text-white opacity-0 shadow-md transition-opacity duration-200 group-hover:opacity-100"
                        >
                          Pas encore disponible
                        </span>
                      </div>
                    </div>

                    {(moyenPaiement === 'mtn_momo' || moyenPaiement === 'orange_money') && (
                      <label className="mt-4 block">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-sm font-medium text-[#0A1633]">
                            Numéro Mobile Money à débiter *
                          </span>
                          {operateurDetecte && (
                            <span className="text-xs font-semibold text-[#0F7A55]">
                              Réseau détecté :{' '}
                              {operateurDetecte === 'mtn_momo' ? 'MTN Cameroun' : 'Orange Cameroun'}
                            </span>
                          )}
                        </div>
                        <input
                          type="tel"
                          value={telephonePaiement}
                          aria-invalid={Boolean(erreurPaiement)}
                          onChange={(e) => {
                            const val = e.target.value;
                            setTelephonePaiement(val);
                            setErreurPaiement('');
                            const detecte = detecterOperateurCameroun(val);
                            if (detecte) setMoyenPaiement(detecte);
                          }}
                          placeholder="+237 6XX XX XX XX"
                          className={`mt-1.5 min-h-[48px] w-full rounded-2xl border bg-[#FBF8F3] px-4 text-base text-[#0A1633] placeholder:text-[#0A1633]/40 tabular-nums ${
                            erreurPaiement ? 'border-[#E2513A]' : 'border-[#0A1633]/15'
                          }`}
                        />
                        {erreurPaiement && (
                          <p
                            role="alert"
                            className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#E2513A]"
                          >
                            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                            {erreurPaiement}
                          </p>
                        )}
                      </label>
                    )}

                      {erreurPaiement &&
                        moyenPaiement !== 'mtn_momo' &&
                        moyenPaiement !== 'orange_money' && (
                          <p
                            role="alert"
                            className="mt-4 flex items-center gap-1.5 rounded-2xl border border-[#E2513A]/30 bg-[#E2513A]/8 px-4 py-3 text-xs font-semibold text-[#B9321E]"
                          >
                            <AlertCircle className="h-4 w-4 shrink-0" />
                            {erreurPaiement}
                          </p>
                        )}

                      <p className="mt-4 flex items-center gap-2 text-xs text-[#0A1633]/60">
                      <ShieldCheck className="h-4 w-4 shrink-0 text-[#0F7A55]" />
                      Annulation gratuite avant le départ du soignant · Paiement protégé.
                    </p>
                  </div>
                </div>
              )}
            </motion.div>
          </AnimatePresence>

          {/* Actions bas de carte */}
          <div className="mt-8 flex items-center gap-3 border-t border-[#0A1633]/8 pt-5">
            {etape > 1 && (
              <button
                type="button"
                onClick={() => allerEtape((etape - 1) as 1 | 2 | 3)}
                className="inline-flex min-h-[52px] items-center gap-1.5 rounded-full border border-[#0A1633]/15 px-5 text-sm font-semibold text-[#0A1633] hover:bg-[#F3F5FA]"
              >
                <ArrowLeft className="h-4 w-4" />
                Retour
              </button>
            )}

            {etape < 4 ? (
              <button
                type="button"
                disabled={etape === 3 && !quartierActif.desservi}
                onClick={() => allerEtape((etape + 1) as 2 | 3 | 4)}
                className="flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-full bg-[#2340F5] px-6 text-base font-semibold text-white shadow-md shadow-[#2340F5]/25 transition hover:bg-[#1B33CC] disabled:cursor-not-allowed disabled:opacity-45"
              >
                <span>Continuer · {formatFCFA(montantTotal)}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            ) : (
              <button
                type="button"
                disabled={enEnvoi}
                onClick={finaliserCommande}
                className="flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-full bg-[#2340F5] px-6 text-base font-semibold text-white shadow-md shadow-[#2340F5]/25 transition hover:bg-[#1B33CC] disabled:cursor-wait disabled:opacity-75"
              >
                {enEnvoi
                  ? 'Validation en cours…'
                  : moyenPaiement === 'a_la_visite'
                    ? `Confirmer (${formatFCFA(montantTotal)} à la visite)`
                    : `Payer ${formatFCFA(montantTotal)}`}
                <ArrowRight className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        {/* Aide humaine toujours accessible en 1 clic */}
        <p className="mt-5 text-center text-xs text-[#0A1633]/60">
          Un doute pendant la commande ?{' '}
          <a
            href={lienWhatsApp(
              `Bonjour MedAssist+, j’ai besoin d’aide pour commander un soin (${soinActif?.nom ?? ''}) à Douala.`,
            )}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 font-semibold text-[#0F7A55] hover:underline"
          >
            <MessageCircle className="h-3.5 w-3.5" />
            Écrire sur WhatsApp
          </a>
        </p>
      </div>
    </div>
  );
}
