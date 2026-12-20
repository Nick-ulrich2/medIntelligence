import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Banknote,
  Check,
  CreditCard,
  MapPin,
  MessageCircle,
  Plus,
  Smartphone,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { DoualaMapPicker } from '../components/DoualaMapPicker';
import { LogoMedAssist } from '../components/LogoMedAssist';
import { useAppState } from '../context/AppStateContext';
import type { Commande, MoyenPaiement } from '../types/medassist';
import { formatDuree, formatFCFA, LIBELLE_PAIEMENT, lienWhatsApp } from '../utils/format';

const JOURS_DISPONIBLES = [
  { iso: '2026-12-20', jour: 'Dim', num: '20' },
  { iso: '2026-12-21', jour: 'Lun', num: '21' },
  { iso: '2026-12-22', jour: 'Mar', num: '22' },
  { iso: '2026-12-23', jour: 'Mer', num: '23' },
  { iso: '2026-12-24', jour: 'Jeu', num: '24' },
];

const CRENEAUX = [
  { id: '07:00 – 09:00', complet: true, urgentSiAujourdhui: false },
  { id: '09:00 – 11:00', complet: false, urgentSiAujourdhui: true },
  { id: '11:00 – 13:00', complet: false, urgentSiAujourdhui: false },
  { id: '14:00 – 16:00', complet: false, urgentSiAujourdhui: false },
  { id: '16:00 – 18:00', complet: true, urgentSiAujourdhui: false },
  { id: '18:00 – 20:00', complet: false, urgentSiAujourdhui: false },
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
  const { soins, beneficiaires, ajouterBeneficiaire, quartiers, creerCommande } = useAppState();

  const soinsVisibles = useMemo(() => soins.filter((s) => s.visible), [soins]);
  const soinInitial =
    soinsVisibles.find((s) => s.slug === searchParams.get('soin')) ?? soinsVisibles[0];

  const [etape, setEtape] = useState<1 | 2 | 3 | 4>(1);
  const [direction, setDirection] = useState<1 | -1>(1);

  // Étape 1 : bénéficiaire & soin
  const [beneficiaireId, setBeneficiaireId] = useState<number>(beneficiaires[0]?.id ?? 1);
  const [soinId, setSoinId] = useState<number>(soinInitial?.id ?? 1);
  const [ajoutProcheOuvert, setAjoutProcheOuvert] = useState(false);
  const [nouveauPrenom, setNouveauPrenom] = useState('');
  const [nouveauLien, setNouveauLien] = useState<'mere' | 'pere' | 'enfant' | 'conjoint' | 'autre'>(
    'pere',
  );

  // Étape 2 : jour & créneau
  const [dateSoin, setDateSoin] = useState(JOURS_DISPONIBLES[0].iso);
  const [creneau, setCreneau] = useState('09:00 – 11:00');

  // Étape 3 : adresse à Douala
  const quartierParam = Number(searchParams.get('quartier'));
  const quartierInitial = quartiers.find((q) => q.id === quartierParam) ?? quartiers.find((q) => q.id === 6) ?? quartiers[0];
  const [quartierId, setQuartierId] = useState<number>(quartierInitial?.id ?? 6);
  const [position, setPosition] = useState({
    lat: quartierInitial?.lat ?? 4.0882,
    lng: quartierInitial?.lng ?? 9.7396,
  });
  const [repere, setRepere] = useState('Portail bleu après la pharmacie du carrefour');
  const [telephone, setTelephone] = useState('+237 6 99 41 20 18');
  const [besoin, setBesoin] = useState('');

  // Étape 4 : paiement & confirmation
  const [moyenPaiement, setMoyenPaiement] = useState<MoyenPaiement>('mtn_momo');
  const [telephonePaiement, setTelephonePaiement] = useState('+237 6 77 00 11 22');
  const [attenteMobileMoney, setAttenteMobileMoney] = useState(false);
  const [commandeConfirmee, setCommandeConfirmee] = useState<Commande | null>(null);

  const soinActif = soinsVisibles.find((s) => s.id === soinId) ?? soinsVisibles[0];
  const beneficiaireActif =
    beneficiaires.find((b) => b.id === beneficiaireId) ?? beneficiaires[0];
  const quartierActif = quartiers.find((q) => q.id === quartierId) ?? quartiers[0];
  const quartiersDesservis = useMemo(() => quartiers.filter((q) => q.desservi), [quartiers]);

  const estUrgent =
    dateSoin === JOURS_DISPONIBLES[0].iso &&
    Boolean(CRENEAUX.find((c) => c.id === creneau)?.urgentSiAujourdhui);

  const montantTotal = (soinActif?.prix ?? 0) + (quartierActif?.desservi ? quartierActif.frais_deplacement : 0);

  const allerEtape = (cible: 1 | 2 | 3 | 4) => {
    setDirection(cible >= etape ? 1 : -1);
    setEtape(cible);
  };

  const validerNouveauProche = () => {
    if (!nouveauPrenom.trim()) return;
    const b = ajouterBeneficiaire({
      prenom: nouveauPrenom.trim(),
      nom: beneficiaireActif?.nom ?? 'Ewodo',
      lien: nouveauLien,
      age: 65,
      telephone,
    });
    setBeneficiaireId(b.id);
    setNouveauPrenom('');
    setAjoutProcheOuvert(false);
  };

  const finaliserCommande = () => {
    if (!soinActif || !beneficiaireActif || !quartierActif || !quartierActif.desservi) return;

    const creerEtAfficher = () => {
      const cmd = creerCommande({
        soin: soinActif,
        beneficiaire: beneficiaireActif,
        date_soin: dateSoin,
        creneau,
        urgence: estUrgent,
        quartier: quartierActif,
        repere: repere.trim() || 'Précisé par téléphone',
        telephone: telephone.trim(),
        besoin: besoin.trim(),
        moyen_paiement: moyenPaiement,
      });
      setAttenteMobileMoney(false);
      setCommandeConfirmee(cmd);
    };

    if (moyenPaiement === 'mtn_momo' || moyenPaiement === 'orange_money') {
      setAttenteMobileMoney(true);
      window.setTimeout(creerEtAfficher, 2000);
    } else {
      creerEtAfficher();
    }
  };

  // ÉCRAN D'ATTENTE MOBILE MONEY (Design v2 p. 9)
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
              estMtn ? 'bg-[#FFB547] text-[#0A1633]' : 'bg-[#FF6600] text-white'
            }`}
          >
            {estMtn ? 'MTN MoMo' : 'Orange Money'}
          </span>

          <div className="mx-auto my-8 h-16 w-16 animate-spin rounded-full border-4 border-[#2340F5]/20 border-t-[#2340F5]" />

          <h1 className="font-editorial text-3xl text-[#0A1633]">Validez sur votre téléphone</h1>
          <p className="mt-2 text-base text-[#0A1633]/70">
            Saisissez votre code secret sur <strong>{telephonePaiement}</strong> pour valider{' '}
            <strong className="tabular-nums">{formatFCFA(montantTotal)}</strong> sans quitter cette
            page.
          </p>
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
            Vous recevez un e-mail dès qu’un soignant est affecté, en général sous 30 minutes.
          </p>

          <div className="mt-6 space-y-2.5 rounded-2xl bg-[#F3F5FA] p-5 text-left text-sm">
            <div className="flex justify-between">
              <span className="text-[#0A1633]/60">N° de commande</span>
              <strong className="font-bold text-[#0A1633] tabular-nums">
                {commandeConfirmee.reference}
              </strong>
            </div>
            <div className="flex justify-between">
              <span className="text-[#0A1633]/60">Soin</span>
              <strong className="text-right font-semibold text-[#0A1633]">
                {commandeConfirmee.soin_nom}
              </strong>
            </div>
            <div className="flex justify-between">
              <span className="text-[#0A1633]/60">Date & créneau</span>
              <span className="font-medium text-[#0A1633] tabular-nums">
                {commandeConfirmee.date_soin} · {commandeConfirmee.creneau}
              </span>
            </div>
            <div className="flex items-center justify-between border-t border-[#0A1633]/8 pt-2.5">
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
        <div className="mb-6 flex items-center justify-between">
          <div>
            <h1 className="font-editorial text-4xl text-[#0A1633]">Commander un soin</h1>
            <p className="text-sm text-[#0A1633]/65">
              Étape {etape} sur 4 ·{' '}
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
              transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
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
                          <button
                            key={b.id}
                            type="button"
                            onClick={() => setBeneficiaireId(b.id)}
                            className={`min-h-[48px] rounded-full px-5 text-sm font-semibold transition ${
                              actif
                                ? 'bg-[#0A1633] text-white'
                                : 'border border-[#0A1633]/15 bg-[#FBF8F3] text-[#0A1633] hover:border-[#2340F5]'
                            }`}
                          >
                            {label}
                          </button>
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
                          className="min-h-[44px] flex-1 rounded-xl border border-[#0A1633]/15 bg-white px-3 text-sm"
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
                    <div className="mt-3 max-h-80 space-y-2.5 overflow-y-auto pr-1">
                      {soinsVisibles.map((soin) => {
                        const choisi = soin.id === soinId;
                        return (
                          <button
                            key={soin.id}
                            type="button"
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
                          </button>
                        );
                      })}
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
                      {JOURS_DISPONIBLES.map((j) => {
                        const actif = dateSoin === j.iso;
                        return (
                          <button
                            key={j.iso}
                            type="button"
                            onClick={() => setDateSoin(j.iso)}
                            className={`flex min-h-[72px] flex-col items-center justify-center rounded-2xl border transition ${
                              actif
                                ? 'border-[#2340F5] bg-[#2340F5] text-white shadow-md shadow-[#2340F5]/25'
                                : 'border-[#0A1633]/12 bg-[#FBF8F3] text-[#0A1633] hover:border-[#2340F5]'
                            }`}
                          >
                            <span className="text-xs opacity-75">{j.jour}</span>
                            <span className="mt-0.5 text-lg font-bold tabular-nums">{j.num}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <h2 className="text-base font-bold text-[#0A1633]">Quel créneau ?</h2>
                    <p className="text-xs text-[#0A1633]/60">
                      Les créneaux complets restent visibles et barrés pour plus de clarté.
                    </p>
                    <div className="mt-3 grid grid-cols-2 gap-3">
                      {CRENEAUX.map((c) => {
                        const actif = creneau === c.id && !c.complet;
                        return (
                          <button
                            key={c.id}
                            type="button"
                            disabled={c.complet}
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
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Critère d'acceptation US-109 : créneau < 2 h */}
                  {estUrgent && (
                    <div className="flex items-start gap-3 rounded-2xl bg-[#FFB547]/20 p-4 text-sm text-[#7A4B00]">
                      <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
                      <span>
                        <strong>Créneau rapide (&lt; 2 h) :</strong> votre demande sera traitée en
                        urgence si un soignant est disponible dans votre secteur.
                      </span>
                    </div>
                  )}
                </div>
              )}

              {/* ÉTAPE 3 : ADRESSE À DOUALA + CARTE LEAFLET */}
              {etape === 3 && (
                <div className="space-y-5">
                  <DoualaMapPicker
                    lat={position.lat}
                    lng={position.lng}
                    quartierNom={quartierActif.nom}
                    onChangePosition={(lat, lng) => setPosition({ lat, lng })}
                  />

                  <label className="block">
                    <span className="text-sm font-semibold text-[#0A1633]">Quartier à Douala *</span>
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

                  {/* Critère d'acceptation US-109 : adresse hors des quartiers desservis */}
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
                          onChange={(e) => setRepere(e.target.value)}
                          placeholder="Ex. Portail bleu après la pharmacie"
                          className="mt-1.5 min-h-[48px] w-full rounded-2xl border border-[#2340F5]/45 bg-[#FBF8F3] px-4 text-base"
                        />
                      </label>

                      <div className="grid gap-4 sm:grid-cols-2">
                        <label className="block">
                          <span className="text-sm font-semibold text-[#0A1633]">
                            Téléphone joignable *
                          </span>
                          <input
                            required
                            type="tel"
                            value={telephone}
                            onChange={(e) => setTelephone(e.target.value)}
                            className="mt-1.5 min-h-[48px] w-full rounded-2xl border border-[#0A1633]/15 bg-[#FBF8F3] px-4 text-base tabular-nums"
                          />
                        </label>
                        <label className="block">
                          <span className="text-sm font-semibold text-[#0A1633]">
                            Précisions (optionnel)
                          </span>
                          <input
                            value={besoin}
                            onChange={(e) => setBesoin(e.target.value)}
                            placeholder="Allergies, étage, ordonnance…"
                            className="mt-1.5 min-h-[48px] w-full rounded-2xl border border-[#0A1633]/15 bg-[#FBF8F3] px-4 text-base"
                          />
                        </label>
                      </div>
                    </>
                  )}
                </div>
              )}

              {/* ÉTAPE 4 : RÉCAPITULATIF & PAIEMENT */}
              {etape === 4 && (
                <div className="space-y-6">
                  <div className="space-y-2 rounded-2xl bg-[#F3F5FA] p-5 text-sm">
                    <div className="flex justify-between">
                      <span className="text-[#0A1633]/65">Bénéficiaire</span>
                      <strong className="text-[#0A1633]">
                        {beneficiaireActif.prenom} {beneficiaireActif.nom}
                      </strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#0A1633]/65">Soin</span>
                      <strong className="text-right text-[#0A1633]">{soinActif.nom}</strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#0A1633]/65">Quand</span>
                      <span className="font-medium text-[#0A1633] tabular-nums">
                        {dateSoin} · {creneau}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#0A1633]/65">Lieu</span>
                      <span className="text-right font-medium text-[#0A1633]">
                        {quartierActif.nom} — {repere}
                      </span>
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
                            desc: 'Validation USSD sur votre téléphone',
                            icone: Smartphone,
                          },
                          {
                            id: 'orange_money',
                            label: 'Orange Money',
                            desc: 'Validation rapide par code secret',
                            icone: Smartphone,
                          },
                          {
                            id: 'a_la_visite',
                            label: 'Paiement à la visite',
                            desc: 'Statut « à encaisser » · espèces ou MoMo',
                            icone: Banknote,
                          },
                          {
                            id: 'carte',
                            label: 'Carte bancaire',
                            desc: 'Visa / Mastercard sécurisée',
                            icone: CreditCard,
                          },
                        ] as const
                      ).map((opt) => {
                        const actif = moyenPaiement === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setMoyenPaiement(opt.id)}
                            className={`flex items-start gap-3 rounded-2xl border p-4 text-left transition ${
                              actif
                                ? 'border-[#2340F5] bg-[#2340F5]/6'
                                : 'border-[#0A1633]/12 bg-[#FBF8F3]'
                            }`}
                          >
                            <opt.icone
                              className={`mt-0.5 h-5 w-5 shrink-0 ${
                                actif ? 'text-[#2340F5]' : 'text-[#0A1633]/55'
                              }`}
                            />
                            <div>
                              <p className="font-semibold text-[#0A1633]">{opt.label}</p>
                              <p className="text-xs text-[#0A1633]/60">{opt.desc}</p>
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    {(moyenPaiement === 'mtn_momo' || moyenPaiement === 'orange_money') && (
                      <label className="mt-4 block">
                        <span className="text-sm font-medium text-[#0A1633]">
                          Numéro Mobile Money à débiter
                        </span>
                        <input
                          type="tel"
                          value={telephonePaiement}
                          onChange={(e) => setTelephonePaiement(e.target.value)}
                          className="mt-1.5 min-h-[48px] w-full rounded-2xl border border-[#0A1633]/15 bg-[#FBF8F3] px-4 text-base tabular-nums"
                        />
                      </label>
                    )}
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
                onClick={finaliserCommande}
                className="flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-full bg-[#2340F5] px-6 text-base font-semibold text-white shadow-md shadow-[#2340F5]/25 transition hover:bg-[#1B33CC]"
              >
                {moyenPaiement === 'a_la_visite'
                  ? `Confirmer (${formatFCFA(montantTotal)} à la visite)`
                  : `Payer ${formatFCFA(montantTotal)}`}
                <ArrowRight className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
