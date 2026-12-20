import { motion } from 'framer-motion';
import {
  ArrowRight,
  Calendar,
  CalendarClock,
  CreditCard,
  Download,
  Eye,
  EyeOff,
  Home,
  KeyRound,
  LogOut,
  MapPin,
  MessageCircle,
  Plus,
  Receipt,
  RotateCcw,
  ShieldCheck,
  Trash2,
  User,
  Users,
  XCircle,
} from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { LogoMedAssist } from '../components/LogoMedAssist';
import { useAppState } from '../context/AppStateContext';
import { extraireErreursChamps } from '../services/api';
import type { StatutCommande } from '../types/medassist';
import { BADGE_STATUT_COMMANDE, formatFCFA, LIBELLE_PAIEMENT, lienWhatsApp } from '../utils/format';

type SectionPatient = 'accueil' | 'commandes' | 'proches' | 'adresses' | 'paiements' | 'profil';
type FiltreCommandes = 'toutes' | 'a_venir' | 'terminees' | 'annulees';

const JOURS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'] as const;
const MOMENTS = ['Matin', 'Midi', 'Nuit'] as const;

function indexEtapeStatut(statut: StatutCommande): number {
  switch (statut) {
    case 'sans_soignant':
      return 0;
    case 'affectee':
      return 0;
    case 'en_route':
      return 1;
    case 'sur_place':
      return 2;
    case 'terminee':
      return 3;
    default:
      return 0;
  }
}

export function EspacePatientPage() {
  const {
    utilisateur,
    soins,
    commandes,
    beneficiaires,
    adresses,
    quartiers,
    planSoins,
    journalVisites,
    annulerCommande,
    reprogrammerCommande,
    ajouterBeneficiaire,
    supprimerBeneficiaire,
    ajouterAdresse,
    supprimerAdresse,
    mettreAJourProfil,
    changerMotDePasse,
    deconnecter,
    notifier,
  } = useAppState();
  const navigate = useNavigate();

  const [section, setSection] = useState<SectionPatient>('accueil');
  const [beneficiaireActifId, setBeneficiaireActifId] = useState<number | 'tous'>('tous');

  // Filtre + confirmation d'annulation + reprogrammation des commandes
  const [filtreCommandes, setFiltreCommandes] = useState<FiltreCommandes>('toutes');
  const [confirmAnnulId, setConfirmAnnulId] = useState<number | null>(null);
  const [reprogId, setReprogId] = useState<number | null>(null);
  const [reprogDate, setReprogDate] = useState('');
  const [reprogCreneau, setReprogCreneau] = useState('08 h 30 – 10 h 30');

  // Formulaire proche (vide par défaut, sans valeur pré-remplie)
  const [prochePrenom, setProchePrenom] = useState('');
  const [procheNom, setProcheNom] = useState('');
  const [procheLien, setProcheLien] = useState<'mere' | 'pere' | 'enfant' | 'conjoint' | 'autre'>(
    'pere',
  );
  const [procheAge, setProcheAge] = useState('');
  const [procheAllergies, setProcheAllergies] = useState('');

  // Formulaire adresse
  const [adrLibelle, setAdrLibelle] = useState('');
  const [adrQuartierId, setAdrQuartierId] = useState(
    quartiers.find((q) => q.desservi)?.id ?? quartiers[0]?.id ?? 1,
  );
  const [adrRepere, setAdrRepere] = useState('');

  // Profil & changement de mot de passe (avec icônes œil)
  const [profilPrenom, setProfilPrenom] = useState(utilisateur?.prenom ?? '');
  const [profilNom, setProfilNom] = useState(utilisateur?.nom ?? '');
  const [profilTel, setProfilTel] = useState(utilisateur?.telephone ?? '');

  useEffect(() => {
    if (!utilisateur) return;
    setProfilPrenom(utilisateur.prenom);
    setProfilNom(utilisateur.nom);
    setProfilTel(utilisateur.telephone);
  }, [utilisateur]);
  const [mdpActuel, setMdpActuel] = useState('');
  const [mdpNouveau, setMdpNouveau] = useState('');
  const [mdpConfirm, setMdpConfirm] = useState('');
  const [voirMdpActuel, setVoirMdpActuel] = useState(false);
  const [voirMdpNouveau, setVoirMdpNouveau] = useState(false);
  const [voirMdpConfirm, setVoirMdpConfirm] = useState(false);
  const [confirmSuppression, setConfirmSuppression] = useState(false);

  const prenomAffiche = utilisateur?.prenom ?? 'Patient';
  const aujourdhuiISO = new Date().toISOString().slice(0, 10);
  const dateDuJour = useMemo(() => {
    const brut = new Intl.DateTimeFormat('fr-FR', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    }).format(new Date());
    return brut.charAt(0).toUpperCase() + brut.slice(1);
  }, []);

  const beneficiaireActif = beneficiaires.find((b) => b.id === beneficiaireActifId) ?? null;

  const commandesDuProfil = useMemo(() => {
    if (beneficiaireActifId === 'tous') return commandes;
    return commandes.filter((c) => c.beneficiaire_id === beneficiaireActifId);
  }, [commandes, beneficiaireActifId]);

  const commandesAVenir = useMemo(
    () =>
      commandesDuProfil.filter(
        (c) => c.statut !== 'terminee' && c.statut !== 'annulee',
      ),
    [commandesDuProfil],
  );

  const prochaineVisite = commandesAVenir[0] ?? null;

  const commandesFiltrees = useMemo(() => {
    if (filtreCommandes === 'a_venir') {
      return commandes.filter((c) => c.statut !== 'terminee' && c.statut !== 'annulee');
    }
    if (filtreCommandes === 'terminees') {
      return commandes.filter((c) => c.statut === 'terminee');
    }
    if (filtreCommandes === 'annulees') {
      return commandes.filter((c) => c.statut === 'annulee');
    }
    return commandes;
  }, [commandes, filtreCommandes]);

  const nbCommandesActives = useMemo(
    () => commandes.filter((c) => c.statut !== 'terminee' && c.statut !== 'annulee').length,
    [commandes],
  );

  const navItems: { id: SectionPatient; label: string; icone: typeof Home; badge?: number }[] = [
    { id: 'accueil', label: 'Accueil', icone: Home },
    { id: 'commandes', label: 'Commandes', icone: Calendar, badge: nbCommandesActives },
    { id: 'proches', label: 'Mes proches', icone: Users, badge: beneficiaires.length },
    { id: 'adresses', label: 'Mes adresses', icone: MapPin },
    { id: 'paiements', label: 'Paiements', icone: CreditCard },
    { id: 'profil', label: 'Profil & données', icone: User },
  ];

  const handleAjoutProche = async (e: FormEvent) => {
    e.preventDefault();
    if (!prochePrenom.trim()) return;
    try {
      await ajouterBeneficiaire({
        prenom: prochePrenom.trim(),
        nom: procheNom.trim() || profilNom || 'Famille',
        lien: procheLien,
        age: Number(procheAge) || 65,
        telephone: profilTel || '',
        allergies: procheAllergies.trim() || undefined,
      });
      setProchePrenom('');
      setProcheNom('');
      setProcheAge('');
      setProcheAllergies('');
    } catch (err) {
      const { global, champs } = extraireErreursChamps(err);
      notifier(global ?? Object.values(champs)[0] ?? 'Impossible d’ajouter ce proche.', 'corail');
    }
  };

  const handleAjoutAdresse = async (e: FormEvent) => {
    e.preventDefault();
    const q = quartiers.find((x) => x.id === adrQuartierId) ?? quartiers[0];
    if (!adrLibelle.trim() || !adrRepere.trim()) return;
    try {
      await ajouterAdresse({
        beneficiaire_id: beneficiaires[0]?.id ?? 0,
        libelle: adrLibelle.trim(),
        quartier_id: q.id,
        quartier_nom: q.nom,
        repere: adrRepere.trim(),
        telephone: profilTel || '',
        lat: q.lat,
        lng: q.lng,
      });
      setAdrLibelle('');
      setAdrRepere('');
    } catch (err) {
      const { global, champs } = extraireErreursChamps(err);
      notifier(
        global ?? Object.values(champs)[0] ?? 'Impossible d’enregistrer cette adresse.',
        'corail',
      );
    }
  };

  const handleDeconnexion = async () => {
    await deconnecter();
    navigate('/');
  };

  const exporterDonnees = () => {
    const payload = {
      exporte_le: new Date().toISOString(),
      utilisateur,
      beneficiaires,
      adresses,
      commandes,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'medassist-mes-donnees.json';
    a.click();
    URL.revokeObjectURL(url);
    notifier('Export JSON de vos données téléchargé.', 'foret');
  };

  const friseEtapes = ['Affecté', 'En route', 'Sur place', 'Terminé'];

  return (
    <div className="min-h-[82vh] overflow-x-hidden bg-[#F3F5FA]">
      <div className="mx-auto grid max-w-7xl gap-6 px-4 py-6 sm:px-6 lg:grid-cols-12 lg:px-8 lg:py-8">
        {/* Sidebar patient blanche */}
        <aside className="min-w-0 lg:col-span-3">
          <div className="rounded-3xl border border-[#0A1633]/8 bg-white p-4 shadow-xs">
            <div className="mb-4 hidden border-b border-[#0A1633]/8 px-2 pb-4 lg:block">
              <LogoMedAssist size="sm" subtitle="ESPACE PATIENT" />
            </div>
            <nav
              aria-label="Navigation espace patient"
              className="flex gap-1.5 overflow-x-auto lg:flex-col"
            >
              {navItems.map((item) => {
                const actif = section === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSection(item.id)}
                    className={`flex min-h-[48px] shrink-0 items-center justify-between gap-3 rounded-2xl px-4 text-sm font-semibold transition ${
                      actif
                        ? 'bg-[#2340F5]/10 text-[#2340F5]'
                        : 'text-[#0A1633]/75 hover:bg-[#F3F5FA]'
                    }`}
                  >
                    <span className="inline-flex items-center gap-3">
                      <item.icone className="h-4 w-4 shrink-0" />
                      <span>{item.label}</span>
                    </span>
                    {typeof item.badge === 'number' && item.badge > 0 && (
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-bold tabular-nums ${
                          actif ? 'bg-[#2340F5] text-white' : 'bg-[#F3F5FA] text-[#0A1633]/70'
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>

            <div className="mt-4 border-t border-[#0A1633]/8 pt-3">
              <button
                type="button"
                onClick={handleDeconnexion}
                className="flex min-h-[44px] w-full items-center gap-3 rounded-2xl px-4 text-sm font-semibold text-[#E2513A] transition hover:bg-[#E2513A]/8"
              >
                <LogOut className="h-4 w-4 shrink-0" />
                <span>Se déconnecter</span>
              </button>
            </div>
          </div>
        </aside>

        {/* Contenu principal */}
        <main className="min-w-0 space-y-6 lg:col-span-9">
          {/* En-tête éditorial personnalisé avec vraie date du jour */}
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <p className="text-sm font-medium text-[#0A1633]/55">{dateDuJour} · Douala</p>
              <h1 className="mt-0.5 font-editorial text-4xl text-[#0A1633] sm:text-5xl">
                Bonjour <span className="italic text-[#2340F5]">{prenomAffiche}</span>
              </h1>
            </div>
            <Link
              to="/commander"
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full bg-[#2340F5] px-6 text-sm font-semibold text-white shadow-md shadow-[#2340F5]/25 transition hover:bg-[#1B33CC]"
            >
              <Plus className="h-4 w-4" />
              Commander un soin
            </Link>
          </div>

          {/* SECTION ACCUEIL (Standards Epic MyChart / Doctolib / Alan / One Medical / NHS App) */}
          {section === 'accueil' && (
            <>
              {/* Sélecteur de profil familial (Moi / Mes proches) */}
              <div className="flex flex-wrap items-center gap-2">
                <span className="mr-1 text-xs font-semibold text-[#0A1633]/55">
                  Profil affiché :
                </span>
                <button
                  type="button"
                  onClick={() => setBeneficiaireActifId('tous')}
                  className={`min-h-[38px] rounded-full px-4 text-xs font-semibold transition ${
                    beneficiaireActifId === 'tous'
                      ? 'bg-[#0A1633] text-white'
                      : 'bg-white text-[#0A1633]/75 ring-1 ring-[#0A1633]/10 hover:ring-[#2340F5]/40'
                  }`}
                >
                  Toute la famille
                </button>
                {beneficiaires.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setBeneficiaireActifId(b.id)}
                    className={`min-h-[38px] rounded-full px-4 text-xs font-semibold transition ${
                      beneficiaireActifId === b.id
                        ? 'bg-[#2340F5] text-white'
                        : 'bg-white text-[#0A1633]/75 ring-1 ring-[#0A1633]/10 hover:ring-[#2340F5]/40'
                    }`}
                  >
                    {b.prenom} {b.lien === 'moi' ? '(Moi)' : `(${b.lien})`}
                  </button>
                ))}
              </div>

              {/* 4 compteurs / accès rapides */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <button
                  type="button"
                  onClick={() => {
                    setSection('commandes');
                    setFiltreCommandes('a_venir');
                  }}
                  className="rounded-2xl border border-[#0A1633]/8 bg-white p-4 text-left transition hover:border-[#2340F5]/40"
                >
                  <p className="text-xs font-medium text-[#0A1633]/60">Visites à venir</p>
                  <p className="mt-1 font-editorial text-3xl text-[#2340F5] tabular-nums">
                    {commandesAVenir.length}
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setSection('proches')}
                  className="rounded-2xl border border-[#0A1633]/8 bg-white p-4 text-left transition hover:border-[#2340F5]/40"
                >
                  <p className="text-xs font-medium text-[#0A1633]/60">Proches suivis</p>
                  <p className="mt-1 font-editorial text-3xl text-[#0A1633] tabular-nums">
                    {beneficiaires.length}
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setSection('adresses')}
                  className="rounded-2xl border border-[#0A1633]/8 bg-white p-4 text-left transition hover:border-[#2340F5]/40"
                >
                  <p className="text-xs font-medium text-[#0A1633]/60">Adresses</p>
                  <p className="mt-1 font-editorial text-3xl text-[#0A1633] tabular-nums">
                    {adresses.length}
                  </p>
                </button>
                <a
                  href={lienWhatsApp(
                    `Bonjour MedAssist+, je suis ${prenomAffiche} et j’ai besoin d’assistance depuis mon Espace Patient.`,
                  )}
                  target="_blank"
                  rel="noreferrer"
                  className="flex flex-col justify-between rounded-2xl border border-[#0F7A55]/25 bg-[#0F7A55]/8 p-4 text-left transition hover:bg-[#0F7A55]/14"
                >
                  <p className="text-xs font-semibold text-[#0F7A55]">Besoin d’aide ?</p>
                  <span className="mt-1 inline-flex items-center gap-1.5 text-sm font-bold text-[#0A1633]">
                    <MessageCircle className="h-4 w-4 text-[#0F7A55]" />
                    Coordinatrice
                  </span>
                </a>
              </div>

              {/* Grande carte de suivi en direct (lecture seule pour le patient) */}
              {prochaineVisite ? (
                <div className="relative overflow-hidden rounded-[2rem] bg-[#0A1633] p-6 text-white shadow-lg sm:p-8">
                  <div className="flex flex-col justify-between gap-6 md:flex-row md:items-center">
                    <div className="flex items-start gap-4">
                      <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-[#2340F5] text-lg font-bold text-white">
                        {prochaineVisite.soignant_nom
                          ? prochaineVisite.soignant_nom
                              .split(' ')
                              .map((p) => p[0])
                              .join('')
                              .slice(0, 2)
                              .toUpperCase()
                          : 'MA'}
                      </div>
                      <div>
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FFB547] px-3 py-1 text-xs font-bold text-[#0A1633]">
                          {BADGE_STATUT_COMMANDE[prochaineVisite.statut].label}
                        </span>
                        <h2 className="mt-2 font-editorial text-3xl sm:text-4xl">
                          {prochaineVisite.soignant_nom
                            ? `${prochaineVisite.soignant_nom.split(' ')[0]} · ${prochaineVisite.soin_nom}`
                            : `${prochaineVisite.soin_nom} · affectation en cours`}
                        </h2>
                        <p className="mt-1 text-sm text-white/75 tabular-nums">
                          Pour {prochaineVisite.beneficiaire_nom} · {prochaineVisite.date_soin} (
                          {prochaineVisite.creneau}) · {prochaineVisite.quartier_nom}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2.5">
                      <button
                        type="button"
                        onClick={() => setSection('commandes')}
                        className="inline-flex min-h-[48px] items-center gap-1.5 rounded-full bg-white px-5 text-sm font-semibold text-[#0A1633] transition hover:bg-[#FBF8F3]"
                      >
                        Voir la commande
                        <ArrowRight className="h-4 w-4" />
                      </button>
                      <a
                        href={lienWhatsApp(
                          `Bonjour MedAssist+, je souhaite des nouvelles de ma commande ${prochaineVisite.reference} (${prochaineVisite.soin_nom}).`,
                        )}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex min-h-[48px] items-center gap-2 rounded-full border border-white/25 bg-white/10 px-5 text-sm font-semibold text-white transition hover:bg-white/20"
                      >
                        <MessageCircle className="h-4 w-4 text-[#FFB547]" />
                        Contacter l’équipe
                      </a>
                    </div>
                  </div>

                  {/* Frise de progression en lecture seule (mise à jour par le soignant/la coordinatrice) */}
                  <div
                    className="mt-7 grid grid-cols-4 gap-2"
                    aria-label="Avancement de la visite en direct"
                  >
                    {friseEtapes.map((label, idx) => {
                      const etapeCourante = indexEtapeStatut(prochaineVisite.statut);
                      const atteint =
                        prochaineVisite.statut !== 'sans_soignant' && idx <= etapeCourante;
                      return (
                        <div key={label} className="text-left">
                          <div
                            className={`h-1.5 rounded-full transition-colors ${
                              atteint ? 'bg-[#2340F5]' : 'bg-white/15'
                            }`}
                          />
                          <span
                            className={`mt-2 block text-xs font-medium ${
                              atteint ? 'text-white' : 'text-white/45'
                            }`}
                          >
                            {label}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className="flex flex-col items-start justify-between gap-4 rounded-[2rem] border border-[#0A1633]/10 bg-white p-6 sm:flex-row sm:items-center sm:p-8">
                  <div>
                    <h2 className="font-editorial text-3xl text-[#0A1633]">
                      Aucune visite en cours{' '}
                      {beneficiaireActif ? `pour ${beneficiaireActif.prenom}` : 'pour le moment'}
                    </h2>
                    <p className="mt-1 text-sm text-[#0A1633]/65">
                      Commandez un soin à domicile en 2 minutes : un soignant diplômé vous est
                      affecté en général sous 30 minutes.
                    </p>
                  </div>
                  <Link
                    to="/commander"
                    className="inline-flex min-h-[48px] shrink-0 items-center gap-2 rounded-full bg-[#2340F5] px-6 text-sm font-semibold text-white hover:bg-[#1B33CC]"
                  >
                    <Plus className="h-4 w-4" />
                    Planifier une visite
                  </Link>
                </div>
              )}

              {/* Plan de soins de la semaine + Journal des visites */}
              <div className="grid gap-6 xl:grid-cols-12">
                <section className="rounded-3xl border border-[#0A1633]/8 bg-white p-6 xl:col-span-7">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-lg font-bold text-[#0A1633]">
                      Plan de soins{' '}
                      {beneficiaireActif ? `de ${beneficiaireActif.prenom}` : '· cette semaine'}
                    </h2>
                    <span className="text-xs font-semibold text-[#0A1633]/55 tabular-nums">
                      Semaine en cours
                    </span>
                  </div>

                  <div className="mt-5 overflow-x-auto">
                    <div className="min-w-[460px]">
                      <div className="grid grid-cols-8 gap-2 text-center text-xs font-semibold text-[#0A1633]/55">
                        <div />
                        {JOURS.map((j) => (
                          <div key={j}>{j}</div>
                        ))}
                      </div>

                      <div className="mt-2 space-y-2">
                        {MOMENTS.map((moment, mIdx) => (
                          <div key={moment} className="grid grid-cols-8 items-center gap-2">
                            <span className="text-xs font-semibold text-[#0A1633]/60">
                              {moment}
                            </span>
                            {JOURS.map((jour, jIdx) => {
                              const cell = planSoins.find(
                                (c) => c.jour === jour && c.moment === moment,
                              );
                              if (!cell) {
                                return (
                                  <div
                                    key={`${jour}-${moment}`}
                                    className="h-10 rounded-xl bg-[#F3F5FA]"
                                  />
                                );
                              }
                              const bg =
                                cell.couleur === 'cobalt'
                                  ? 'bg-[#2340F5] text-white'
                                  : cell.couleur === 'foret'
                                    ? 'bg-[#0F7A55] text-white'
                                    : 'bg-[#6D4AFF] text-white';
                              return (
                                <motion.div
                                  key={`${jour}-${moment}`}
                                  initial={{ opacity: 0, scale: 0.85 }}
                                  animate={{ opacity: 1, scale: 1 }}
                                  transition={{
                                    delay: (mIdx * 7 + jIdx) * 0.03,
                                    duration: 0.3,
                                    ease: [0.16, 1, 0.3, 1],
                                  }}
                                  className={`flex h-10 items-center justify-center rounded-xl text-[11px] font-semibold ${bg}`}
                                >
                                  {cell.libelle}
                                </motion.div>
                              );
                            })}
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </section>

                <section className="rounded-3xl border border-[#0A1633]/8 bg-white p-6 xl:col-span-5">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-lg font-bold text-[#0A1633]">Journal des visites</h2>
                    <button
                      type="button"
                      onClick={() => setSection('commandes')}
                      className="text-xs font-semibold text-[#2340F5] hover:underline"
                    >
                      Tout voir
                    </button>
                  </div>
                  <div className="mt-4 space-y-4">
                    {journalVisites.map((v) => (
                      <article
                        key={v.id}
                        className="rounded-2xl border border-[#0A1633]/8 bg-[#FBF8F3] p-4"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <strong className="font-bold text-[#0A1633]">
                            {v.soignant_prenom} · {v.soin_court}
                          </strong>
                          <span className="text-[#0A1633]/55">{v.horodatage}</span>
                        </div>
                        <p className="mt-1.5 text-sm leading-relaxed text-[#0A1633]/80">
                          {v.compte_rendu}
                        </p>
                        {v.constantes && (
                          <div className="mt-2.5 flex flex-wrap gap-2 text-xs font-semibold tabular-nums">
                            {v.constantes.glycemie && (
                              <span className="rounded-full bg-white px-2.5 py-1 text-[#2340F5]">
                                Glycémie {v.constantes.glycemie}
                              </span>
                            )}
                            {v.constantes.tension && (
                              <span className="rounded-full bg-white px-2.5 py-1 text-[#0F7A55]">
                                Tension {v.constantes.tension}
                              </span>
                            )}
                          </div>
                        )}
                      </article>
                    ))}
                  </div>
                </section>
              </div>
            </>
          )}

          {/* SECTION COMMANDES (filtres + confirmation annulation + commander à nouveau) */}
          {section === 'commandes' && (
            <section className="space-y-4">
              {/* Filtres par statut */}
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    { id: 'toutes', label: `Toutes (${commandes.length})` },
                    {
                      id: 'a_venir',
                      label: `À venir (${commandes.filter((c) => c.statut !== 'terminee' && c.statut !== 'annulee').length})`,
                    },
                    {
                      id: 'terminees',
                      label: `Terminées (${commandes.filter((c) => c.statut === 'terminee').length})`,
                    },
                    {
                      id: 'annulees',
                      label: `Annulées (${commandes.filter((c) => c.statut === 'annulee').length})`,
                    },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setFiltreCommandes(f.id)}
                    className={`min-h-[40px] rounded-full px-4 text-xs font-semibold transition tabular-nums ${
                      filtreCommandes === f.id
                        ? 'bg-[#0A1633] text-white'
                        : 'bg-white text-[#0A1633]/75 ring-1 ring-[#0A1633]/10 hover:ring-[#2340F5]/40'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              {commandesFiltrees.length === 0 ? (
                <div className="rounded-3xl border border-[#0A1633]/8 bg-white p-10 text-center text-sm text-[#0A1633]/65">
                  Aucune commande dans cette catégorie.
                </div>
              ) : (
                commandesFiltrees.map((cmd) => {
                  const badge = BADGE_STATUT_COMMANDE[cmd.statut];
                  const modifiable =
                    cmd.statut !== 'terminee' &&
                    cmd.statut !== 'annulee' &&
                    cmd.statut !== 'sur_place';
                  const soinLie = soins.find((s) => s.id === cmd.soin_id);
                  return (
                    <article
                      key={cmd.id}
                      className="rounded-3xl border border-[#0A1633]/8 bg-white p-5 shadow-xs"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-bold text-[#0A1633]/55 tabular-nums">
                              {cmd.reference}
                            </span>
                            <span
                              className={`rounded-full px-3 py-0.5 text-xs font-semibold ${badge.bg} ${badge.text}`}
                            >
                              {badge.label}
                            </span>
                          </div>
                          <h3 className="mt-1 text-lg font-semibold text-[#0A1633]">
                            {cmd.soin_nom} · {cmd.beneficiaire_nom}
                          </h3>
                          <p className="mt-1 text-sm text-[#0A1633]/65 tabular-nums">
                            {cmd.date_soin} · {cmd.creneau} · {cmd.quartier_nom} ({cmd.repere})
                          </p>
                          {cmd.soignant_nom && (
                            <p className="mt-1 text-sm font-medium text-[#0F7A55]">
                              Soignant : {cmd.soignant_nom} ({cmd.soignant_metier})
                            </p>
                          )}
                        </div>

                        <div className="text-right">
                          <p className="text-lg font-bold text-[#0A1633] tabular-nums">
                            {formatFCFA(cmd.montant_total)}
                          </p>
                          <p className="text-xs text-[#0A1633]/55">
                            {LIBELLE_PAIEMENT[cmd.moyen_paiement]}
                          </p>
                        </div>
                      </div>

                      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[#0A1633]/8 pt-4">
                        {modifiable ? (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmAnnulId(null);
                                setReprogId(reprogId === cmd.id ? null : cmd.id);
                                setReprogDate(cmd.date_soin);
                                setReprogCreneau(cmd.creneau);
                              }}
                              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-[#0A1633]/15 px-4 text-xs font-semibold text-[#0A1633] hover:border-[#2340F5] hover:text-[#2340F5]"
                            >
                              <CalendarClock className="h-4 w-4" />
                              Reprogrammer
                            </button>

                            {confirmAnnulId === cmd.id ? (
                              <div className="inline-flex flex-wrap items-center gap-2 rounded-full bg-[#E2513A]/10 px-3 py-1.5 text-xs font-semibold text-[#B9321E]">
                                <span>Confirmer l’annulation ?</span>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    try {
                                      await annulerCommande(cmd.id);
                                      setConfirmAnnulId(null);
                                    } catch (err) {
                                      const { global } = extraireErreursChamps(err);
                                      notifier(global ?? 'Impossible d’annuler cette commande.', 'corail');
                                    }
                                  }}
                                  className="rounded-full bg-[#E2513A] px-3 py-1 text-white"
                                >
                                  Oui, annuler
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmAnnulId(null)}
                                  className="rounded-full bg-white px-3 py-1 text-[#0A1633]"
                                >
                                  Non
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setReprogId(null);
                                  setConfirmAnnulId(cmd.id);
                                }}
                                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-[#E2513A]/25 px-4 text-xs font-semibold text-[#E2513A] hover:bg-[#E2513A]/8"
                              >
                                <XCircle className="h-4 w-4" />
                                Annuler
                              </button>
                            )}
                          </>
                        ) : (
                          <Link
                            to={soinLie ? `/commander?soin=${soinLie.slug}` : '/commander'}
                            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-[#2340F5]/25 bg-[#2340F5]/8 px-4 text-xs font-semibold text-[#2340F5] hover:bg-[#2340F5] hover:text-white"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            Commander à nouveau
                          </Link>
                        )}
                      </div>

                      {reprogId === cmd.id && (
                        <div className="mt-3 flex flex-wrap items-end gap-3 rounded-2xl bg-[#F3F5FA] p-4">
                          <label className="block text-xs font-semibold">
                            Nouvelle date
                            <input
                              type="date"
                              min={aujourdhuiISO}
                              value={reprogDate}
                              onChange={(e) => setReprogDate(e.target.value)}
                              className="mt-1 block min-h-[44px] rounded-xl border border-[#0A1633]/15 bg-white px-3 text-sm"
                            />
                          </label>
                          <label className="block text-xs font-semibold">
                            Nouveau créneau
                            <select
                              value={reprogCreneau}
                              onChange={(e) => setReprogCreneau(e.target.value)}
                              className="mt-1 block min-h-[44px] rounded-xl border border-[#0A1633]/15 bg-white px-3 text-sm"
                            >
                              <option value="06 h 30 – 08 h 30">06 h 30 – 08 h 30</option>
                              <option value="08 h 30 – 10 h 30">08 h 30 – 10 h 30</option>
                              <option value="10 h 30 – 12 h 30">10 h 30 – 12 h 30</option>
                              <option value="14 h 30 – 16 h 30">14 h 30 – 16 h 30</option>
                              <option value="16 h 30 – 18 h 30">16 h 30 – 18 h 30</option>
                              <option value="18 h 30 – 20 h 30">18 h 30 – 20 h 30</option>
                            </select>
                          </label>
                          <button
                            type="button"
                            onClick={async () => {
                              if (!reprogDate || reprogDate < aujourdhuiISO) {
                                notifier('Choisissez une date à partir d’aujourd’hui.', 'corail');
                                return;
                              }
                              try {
                                await reprogrammerCommande(cmd.id, reprogDate, reprogCreneau);
                                setReprogId(null);
                              } catch (err) {
                                const { global } = extraireErreursChamps(err);
                                notifier(
                                  global ?? 'Impossible de reprogrammer cette commande.',
                                  'corail',
                                );
                              }
                            }}
                            className="min-h-[44px] rounded-full bg-[#2340F5] px-5 text-xs font-semibold text-white"
                          >
                            Valider le créneau
                          </button>
                        </div>
                      )}
                    </article>
                  );
                })
              )}
            </section>
          )}

          {/* SECTION MES PROCHES */}
          {section === 'proches' && (
            <div className="grid gap-6 lg:grid-cols-12">
              <div className="space-y-3 lg:col-span-7">
                {beneficiaires.map((b) => (
                  <div
                    key={b.id}
                    className="flex items-start justify-between gap-4 rounded-3xl border border-[#0A1633]/8 bg-white p-5"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-lg font-semibold text-[#0A1633]">
                          {b.prenom} {b.nom}
                        </h3>
                        <span className="rounded-full bg-[#F3F5FA] px-2.5 py-0.5 text-xs font-semibold text-[#2340F5] capitalize">
                          {b.lien}
                        </span>
                      </div>
                      <p className="mt-1 text-sm text-[#0A1633]/65 tabular-nums">
                        {b.age} ans · {b.telephone}
                      </p>
                      {b.allergies && (
                        <p className="mt-2 inline-flex rounded-full bg-[#E2513A]/12 px-3 py-1 text-xs font-semibold text-[#B9321E]">
                          Allergie : {b.allergies}
                        </p>
                      )}
                      {b.notes && <p className="mt-1.5 text-sm text-[#0A1633]/75">{b.notes}</p>}
                    </div>

                    {b.lien !== 'moi' && (
                      <button
                        type="button"
                        aria-label={`Supprimer ${b.prenom}`}
                        onClick={async () => {
                          try {
                            await supprimerBeneficiaire(b.id);
                          } catch (err) {
                            const { global } = extraireErreursChamps(err);
                            notifier(global ?? 'Impossible de supprimer ce proche.', 'corail');
                          }
                        }}
                        className="flex h-10 w-10 items-center justify-center rounded-full text-[#0A1633]/45 hover:bg-[#E2513A]/10 hover:text-[#E2513A]"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>

              <form
                onSubmit={handleAjoutProche}
                className="space-y-4 rounded-3xl border border-[#0A1633]/8 bg-white p-6 lg:col-span-5"
              >
                <h2 className="text-lg font-bold text-[#0A1633]">Ajouter un proche</h2>
                <input
                  required
                  value={prochePrenom}
                  onChange={(e) => setProchePrenom(e.target.value)}
                  placeholder="Prénom *"
                  className="min-h-[48px] w-full rounded-2xl border border-[#0A1633]/15 bg-[#FBF8F3] px-4 text-base text-[#0A1633] placeholder:text-[#0A1633]/40"
                />
                <input
                  value={procheNom}
                  onChange={(e) => setProcheNom(e.target.value)}
                  placeholder="Nom"
                  className="min-h-[48px] w-full rounded-2xl border border-[#0A1633]/15 bg-[#FBF8F3] px-4 text-base text-[#0A1633] placeholder:text-[#0A1633]/40"
                />
                <div className="grid grid-cols-2 gap-3">
                  <select
                    value={procheLien}
                    onChange={(e) =>
                      setProcheLien(
                        e.target.value as 'mere' | 'pere' | 'enfant' | 'conjoint' | 'autre',
                      )
                    }
                    className="min-h-[48px] rounded-2xl border border-[#0A1633]/15 bg-[#FBF8F3] px-3 text-base"
                  >
                    <option value="mere">Mère</option>
                    <option value="pere">Père</option>
                    <option value="enfant">Enfant</option>
                    <option value="conjoint">Conjoint</option>
                    <option value="autre">Autre</option>
                  </select>
                  <input
                    type="number"
                    min={1}
                    max={120}
                    value={procheAge}
                    onChange={(e) => setProcheAge(e.target.value)}
                    placeholder="Âge (ex. 70)"
                    className="min-h-[48px] rounded-2xl border border-[#0A1633]/15 bg-[#FBF8F3] px-4 text-base text-[#0A1633] placeholder:text-[#0A1633]/40 tabular-nums"
                  />
                </div>
                <input
                  value={procheAllergies}
                  onChange={(e) => setProcheAllergies(e.target.value)}
                  placeholder="Allergies connues (ex. Pénicilline)"
                  className="min-h-[48px] w-full rounded-2xl border border-[#0A1633]/15 bg-[#FBF8F3] px-4 text-base text-[#0A1633] placeholder:text-[#0A1633]/40"
                />
                <button
                  type="submit"
                  className="flex min-h-[48px] w-full items-center justify-center rounded-full bg-[#2340F5] text-sm font-semibold text-white hover:bg-[#1B33CC]"
                >
                  Ajouter ce bénéficiaire
                </button>
              </form>
            </div>
          )}

          {/* SECTION ADRESSES (avec suppression) */}
          {section === 'adresses' && (
            <div className="grid gap-6 lg:grid-cols-12">
              <div className="space-y-3 lg:col-span-7">
                {adresses.map((a) => (
                  <div
                    key={a.id}
                    className="flex items-start justify-between gap-4 rounded-3xl border border-[#0A1633]/8 bg-white p-5"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <MapPin className="h-4 w-4 text-[#2340F5]" />
                        <h3 className="font-semibold text-[#0A1633]">{a.libelle}</h3>
                      </div>
                      <p className="mt-1 text-sm font-medium text-[#2340F5]">{a.quartier_nom}</p>
                      <p className="mt-1 text-sm text-[#0A1633]/70">{a.repere}</p>
                    </div>
                    <button
                      type="button"
                      aria-label={`Supprimer ${a.libelle}`}
                      onClick={async () => {
                        try {
                          await supprimerAdresse(a.id);
                        } catch (err) {
                          const { global } = extraireErreursChamps(err);
                          notifier(global ?? 'Impossible de supprimer cette adresse.', 'corail');
                        }
                      }}
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#0A1633]/45 hover:bg-[#E2513A]/10 hover:text-[#E2513A]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
              <form
                onSubmit={handleAjoutAdresse}
                className="space-y-4 rounded-3xl border border-[#0A1633]/8 bg-white p-6 lg:col-span-5"
              >
                <h2 className="text-lg font-bold text-[#0A1633]">Nouvelle adresse à Douala</h2>
                <input
                  required
                  value={adrLibelle}
                  onChange={(e) => setAdrLibelle(e.target.value)}
                  placeholder="Nom (ex. Maison Papa)"
                  className="min-h-[48px] w-full rounded-2xl border border-[#0A1633]/15 bg-[#FBF8F3] px-4 text-base text-[#0A1633] placeholder:text-[#0A1633]/40"
                />
                <select
                  value={adrQuartierId}
                  onChange={(e) => setAdrQuartierId(Number(e.target.value))}
                  className="min-h-[48px] w-full rounded-2xl border border-[#0A1633]/15 bg-[#FBF8F3] px-4 text-base"
                >
                  {quartiers
                    .filter((q) => q.desservi)
                    .map((q) => (
                      <option key={q.id} value={q.id}>
                        {q.nom}
                      </option>
                    ))}
                </select>
                <input
                  required
                  value={adrRepere}
                  onChange={(e) => setAdrRepere(e.target.value)}
                  placeholder="Repère (ex. Portail bleu après la pharmacie)"
                  className="min-h-[48px] w-full rounded-2xl border border-[#0A1633]/15 bg-[#FBF8F3] px-4 text-base text-[#0A1633] placeholder:text-[#0A1633]/40"
                />
                <button
                  type="submit"
                  className="flex min-h-[48px] w-full items-center justify-center rounded-full bg-[#2340F5] text-sm font-semibold text-white hover:bg-[#1B33CC]"
                >
                  Enregistrer l’adresse
                </button>
              </form>
            </div>
          )}

          {/* SECTION PAIEMENTS */}
          {section === 'paiements' && (
            <section className="rounded-3xl border border-[#0A1633]/8 bg-white p-6">
              <h2 className="text-lg font-bold text-[#0A1633]">Historique des paiements</h2>
              <div className="mt-4 divide-y divide-[#0A1633]/8">
                {commandes.map((cmd) => (
                  <div
                    key={cmd.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-4 text-sm"
                  >
                    <div>
                      <p className="font-semibold text-[#0A1633]">
                        {cmd.reference} · {cmd.soin_nom}
                      </p>
                      <p className="text-xs text-[#0A1633]/60">
                        {cmd.date_soin} · {LIBELLE_PAIEMENT[cmd.moyen_paiement]}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-semibold ${
                          cmd.statut_paiement === 'paye'
                            ? 'bg-[#0F7A55]/15 text-[#0F7A55]'
                            : 'bg-[#FFB547]/20 text-[#8A5600]'
                        }`}
                      >
                        {cmd.statut_paiement === 'paye' ? 'Payé' : 'À encaisser'}
                      </span>
                      <strong className="text-base font-bold text-[#0A1633] tabular-nums">
                        {formatFCFA(cmd.montant_total)}
                      </strong>
                      <button
                        type="button"
                        onClick={() => notifier(`Reçu ${cmd.reference} téléchargé.`)}
                        aria-label={`Reçu ${cmd.reference}`}
                        className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-[#F3F5FA] text-[#0A1633] hover:bg-[#2340F5] hover:text-white"
                      >
                        <Receipt className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* SECTION PROFIL & DONNÉES */}
          {section === 'profil' && (
            <div className="grid gap-6 lg:grid-cols-12">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  try {
                    await mettreAJourProfil({
                      prenom: profilPrenom,
                      nom: profilNom,
                      telephone: profilTel,
                    });
                  } catch (err) {
                    const { global, champs } = extraireErreursChamps(err);
                    notifier(
                      global ?? Object.values(champs)[0] ?? 'Impossible de mettre à jour le profil.',
                      'corail',
                    );
                  }
                }}
                className="space-y-4 rounded-3xl border border-[#0A1633]/8 bg-white p-6 lg:col-span-7"
              >
                <h2 className="text-lg font-bold text-[#0A1633]">Mes informations</h2>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block text-sm font-medium">
                    Prénom
                    <input
                      value={profilPrenom}
                      onChange={(e) => setProfilPrenom(e.target.value)}
                      placeholder="Votre prénom"
                      className="mt-1 min-h-[48px] w-full rounded-2xl border border-[#0A1633]/15 bg-[#FBF8F3] px-4 text-base text-[#0A1633] placeholder:text-[#0A1633]/40"
                    />
                  </label>
                  <label className="block text-sm font-medium">
                    Nom
                    <input
                      value={profilNom}
                      onChange={(e) => setProfilNom(e.target.value)}
                      placeholder="Votre nom"
                      className="mt-1 min-h-[48px] w-full rounded-2xl border border-[#0A1633]/15 bg-[#FBF8F3] px-4 text-base text-[#0A1633] placeholder:text-[#0A1633]/40"
                    />
                  </label>
                </div>
                <label className="block text-sm font-medium">
                  Téléphone (+237)
                  <input
                    value={profilTel}
                    onChange={(e) => setProfilTel(e.target.value)}
                    placeholder="+237 6XX XX XX XX"
                    className="mt-1 min-h-[48px] w-full rounded-2xl border border-[#0A1633]/15 bg-[#FBF8F3] px-4 text-base text-[#0A1633] placeholder:text-[#0A1633]/40 tabular-nums"
                  />
                </label>
                <button
                  type="submit"
                  className="min-h-[48px] rounded-full bg-[#2340F5] px-6 text-sm font-semibold text-white hover:bg-[#1B33CC]"
                >
                  Enregistrer mes modifications
                </button>
              </form>

              <div className="space-y-4 rounded-3xl border border-[#0A1633]/8 bg-white p-6 lg:col-span-5">
                <div className="flex items-center gap-2 text-[#0F7A55]">
                  <ShieldCheck className="h-5 w-5" />
                  <h2 className="text-lg font-bold text-[#0A1633]">
                    Confidentialité (Loi 2024/017)
                  </h2>
                </div>
                <p className="text-sm leading-relaxed text-[#0A1633]/70">
                  Consentement données de santé enregistré et daté. Vous gardez le contrôle total :
                  exportez vos données ou demandez la suppression de votre compte.
                </p>
                <button
                  type="button"
                  onClick={exporterDonnees}
                  className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full border border-[#0A1633]/15 text-sm font-semibold text-[#0A1633] hover:bg-[#F3F5FA]"
                >
                  <Download className="h-4 w-4" />
                  Exporter mes données (JSON)
                </button>

                <div className="border-t border-[#0A1633]/8 pt-4">
                  <p className="text-xs font-semibold text-[#0A1633]/60">Suppression du compte</p>
                  {!confirmSuppression ? (
                    <button
                      type="button"
                      onClick={() => setConfirmSuppression(true)}
                      className="mt-2 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full border border-[#E2513A]/35 text-xs font-semibold text-[#E2513A] hover:bg-[#E2513A]/8"
                    >
                      <Trash2 className="h-4 w-4" />
                      Supprimer mon compte
                    </button>
                  ) : (
                    <div className="mt-2 space-y-2 rounded-2xl bg-[#E2513A]/8 p-3 text-xs text-[#B9321E]">
                      <p className="font-semibold">
                        Confirmer la demande de suppression définitive ?
                      </p>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            deconnecter();
                            notifier('Demande de suppression de compte enregistrée.', 'corail');
                            navigate('/');
                          }}
                          className="min-h-[40px] flex-1 rounded-full bg-[#E2513A] px-3 font-bold text-white"
                        >
                          Confirmer
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmSuppression(false)}
                          className="min-h-[40px] rounded-full bg-white px-3 font-semibold text-[#0A1633]"
                        >
                          Annuler
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Changer mon mot de passe (avec icônes œil) */}
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (mdpNouveau.length < 8) {
                    notifier(
                      'Le nouveau mot de passe doit contenir au moins 8 caractères.',
                      'corail',
                    );
                    return;
                  }
                  if (mdpNouveau !== mdpConfirm) {
                    notifier('Les deux mots de passe ne correspondent pas.', 'corail');
                    return;
                  }
                  try {
                    await changerMotDePasse(mdpActuel, mdpNouveau);
                    setMdpActuel('');
                    setMdpNouveau('');
                    setMdpConfirm('');
                  } catch (err) {
                    const { global, champs } = extraireErreursChamps(err);
                    notifier(
                      global ??
                        Object.values(champs)[0] ??
                        'Impossible de modifier le mot de passe.',
                      'corail',
                    );
                  }
                }}
                className="space-y-4 rounded-3xl border border-[#0A1633]/8 bg-white p-6 lg:col-span-12"
              >
                <div className="flex items-center gap-2 text-[#2340F5]">
                  <KeyRound className="h-5 w-5" />
                  <h2 className="text-lg font-bold text-[#0A1633]">Changer mon mot de passe</h2>
                </div>
                <div className="grid gap-3 md:grid-cols-3">
                  <div className="relative">
                    <input
                      required
                      type={voirMdpActuel ? 'text' : 'password'}
                      value={mdpActuel}
                      onChange={(e) => setMdpActuel(e.target.value)}
                      placeholder="Mot de passe actuel"
                      className="min-h-[48px] w-full rounded-2xl border border-[#0A1633]/15 bg-[#FBF8F3] py-2.5 pr-11 pl-4 text-base text-[#0A1633] placeholder:text-[#0A1633]/40"
                    />
                    <button
                      type="button"
                      onClick={() => setVoirMdpActuel((v) => !v)}
                      aria-label={voirMdpActuel ? 'Masquer' : 'Afficher'}
                      className="absolute top-1/2 right-2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-xl text-[#0A1633]/55 hover:bg-[#0A1633]/6"
                    >
                      {voirMdpActuel ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>

                  <div className="relative">
                    <input
                      required
                      minLength={8}
                      type={voirMdpNouveau ? 'text' : 'password'}
                      value={mdpNouveau}
                      onChange={(e) => setMdpNouveau(e.target.value)}
                      placeholder="Nouveau mot de passe (8 car. min.)"
                      className="min-h-[48px] w-full rounded-2xl border border-[#0A1633]/15 bg-[#FBF8F3] py-2.5 pr-11 pl-4 text-base text-[#0A1633] placeholder:text-[#0A1633]/40"
                    />
                    <button
                      type="button"
                      onClick={() => setVoirMdpNouveau((v) => !v)}
                      aria-label={voirMdpNouveau ? 'Masquer' : 'Afficher'}
                      className="absolute top-1/2 right-2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-xl text-[#0A1633]/55 hover:bg-[#0A1633]/6"
                    >
                      {voirMdpNouveau ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>

                  <div className="relative">
                    <input
                      required
                      minLength={8}
                      type={voirMdpConfirm ? 'text' : 'password'}
                      value={mdpConfirm}
                      onChange={(e) => setMdpConfirm(e.target.value)}
                      placeholder="Confirmer le nouveau mot de passe"
                      className="min-h-[48px] w-full rounded-2xl border border-[#0A1633]/15 bg-[#FBF8F3] py-2.5 pr-11 pl-4 text-base text-[#0A1633] placeholder:text-[#0A1633]/40"
                    />
                    <button
                      type="button"
                      onClick={() => setVoirMdpConfirm((v) => !v)}
                      aria-label={voirMdpConfirm ? 'Masquer' : 'Afficher'}
                      className="absolute top-1/2 right-2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-xl text-[#0A1633]/55 hover:bg-[#0A1633]/6"
                    >
                      {voirMdpConfirm ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>
                <button
                  type="submit"
                  className="min-h-[48px] rounded-full bg-[#0A1633] px-6 text-sm font-semibold text-white hover:bg-[#2340F5]"
                >
                  Mettre à jour le mot de passe
                </button>
              </form>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
