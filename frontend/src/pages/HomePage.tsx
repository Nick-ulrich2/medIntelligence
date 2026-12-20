import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowRight,
  Banknote,
  Building2,
  CalendarHeart,
  Check,
  ChevronDown,
  Clock,
  HeartPulse,
  MapPin,
  MessageCircle,
  Moon,
  PhoneCall,
  Plus,
  Search,
  ShieldCheck,
  Smartphone,
  Star,
  Stethoscope,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import { FilDuSoin } from '../components/FilDuSoin';
import { useAppState } from '../context/AppStateContext';
import { AVIS_FAMILLES } from '../data/mockData';
import { formatFCFA, lienWhatsApp } from '../utils/format';

const CARTES_STATUT = [
  {
    titre: 'Paul est affecté',
    sousTitre: 'Infirmier diplômé · 4,9 ★',
    badge: 'MTN Payé',
    couleurBadge: 'bg-[#FFB547] text-[#0A1633]',
  },
  {
    titre: 'En route · 8 min',
    sousTitre: 'Paul arrive chez Esther à Bonamoussadi',
    badge: 'En direct',
    couleurBadge: 'bg-[#2340F5] text-white',
  },
  {
    titre: 'Visite terminée',
    sousTitre: 'Compte rendu envoyé · Glycémie 1,32 g/L',
    badge: 'Confirmé',
    couleurBadge: 'bg-[#0F7A55] text-white',
  },
];

const ETAPES_RECIT = [
  {
    num: '1',
    titre: 'Choisissez le soin',
    texte: 'Le prix en FCFA est affiché avant de commander. Pour vous ou pour un proche.',
    ecranTitre: 'Quel soin ?',
    lignes: [
      { nom: 'Injection d’insuline', prix: '5 000 F', actif: true },
      { nom: 'Pansement complexe', prix: '7 500 F', actif: false },
      { nom: 'Aide aux seniors', prix: '12 000 F', actif: false },
      { nom: 'Garde de nuit', prix: '20 000 F', actif: false },
      { nom: 'Kinésithérapie', prix: '15 000 F', actif: false },
    ],
  },
  {
    num: '2',
    titre: 'Indiquez où et quand',
    texte: 'Un point sur la carte, un repère (« portail bleu après la pharmacie ») et votre créneau.',
    ecranTitre: 'Adresse à Douala',
    lignes: [
      { nom: 'Quartier · Bonamoussadi', prix: '+500 F', actif: true },
      { nom: 'Repère · Portail bleu après pharmacie', prix: 'Carte', actif: false },
      { nom: 'Créneau · Demain 09:00 – 11:00', prix: 'Libre', actif: false },
      { nom: 'Paiement · MTN MoMo ou visite', prix: 'Sécurisé', actif: false },
    ],
  },
  {
    num: '3',
    titre: 'Suivez le soignant',
    texte: 'Son prénom, son arrivée en direct, puis le compte rendu clair de la visite par e-mail.',
    ecranTitre: 'Suivi · MA-26-0418',
    lignes: [
      { nom: 'Paul Nkeng · Infirmier 4,9 ★', prix: 'Affecté', actif: true },
      { nom: 'Arrivée estimée chez Esther', prix: '8 min', actif: false },
      { nom: 'Glycémie & tension', prix: '1,32 g/L', actif: false },
      { nom: 'Compte rendu envoyé à la famille', prix: 'Reçu ✓', actif: false },
    ],
  },
];

function EtoilesNote({ note }: { note: number }) {
  return (
    <div className="flex items-center gap-2">
      <div className="flex items-center gap-0.5" aria-label={`Note ${note} sur 5`}>
        {[1, 2, 3, 4, 5].map((index) => {
          const pleine = note >= index;
          const demie = !pleine && note >= index - 0.5;
          return (
            <span key={index} className="relative inline-flex h-4 w-4">
              <Star className="h-4 w-4 text-[#0A1633]/15" />
              {pleine && (
                <Star className="absolute inset-0 h-4 w-4 fill-[#FFB547] text-[#FFB547]" />
              )}
              {demie && (
                <span className="absolute inset-y-0 left-0 w-1/2 overflow-hidden">
                  <Star className="h-4 w-4 fill-[#FFB547] text-[#FFB547]" />
                </span>
              )}
            </span>
          );
        })}
      </div>
      <span className="text-xs font-bold text-[#0A1633]/70 tabular-nums">
        {note.toFixed(1).replace('.', ',')}
      </span>
    </div>
  );
}

const FAQ_ACCUEIL = [
  {
    question: 'Faut-il une ordonnance pour commander un soin ?',
    reponse:
      'Pour les soins courants (toilette, aide aux seniors, prise de tension, garde de nuit), aucune ordonnance n’est nécessaire. Pour une injection, une perfusion ou un soin médical prescrit, il suffit d’avoir votre ordonnance à présenter au soignant lors de sa visite.',
  },
  {
    question: 'Quels moyens de paiement acceptez-vous ?',
    reponse:
      'Vous pouvez payer en toute simplicité par MTN MoMo, Orange Money ou directement en espèces à la visite. Le montant exact en FCFA (soin + déplacement) est toujours affiché avant de confirmer.',
  },
  {
    question: 'Les soignants sont-ils vraiment diplômés et vérifiés ?',
    reponse:
      'Oui. Chaque infirmier, kinésithérapeute, médecin et aide-soignant est recruté avec vérification de son diplôme d’État, de son inscription à l’Ordre et de sa pièce d’identité avant sa première visite.',
  },
  {
    question: 'Puis-je commander un soin pour mes parents ou un proche âgé ?',
    reponse:
      'Tout à fait. Vous pouvez commander depuis Douala ou depuis l’étranger pour votre maman, votre papa ou un proche. Vous recevez le suivi en direct et le compte rendu de chaque visite.',
  },
  {
    question: 'Puis-je annuler ou déplacer un rendez-vous ?',
    reponse:
      'Oui, vous pouvez reprogrammer ou annuler gratuitement depuis votre espace patient ou sur WhatsApp avant le départ du soignant.',
  },
  {
    question: 'Dans quels quartiers de Douala intervenez-vous ?',
    reponse:
      'Nous intervenons dans plus de 25 quartiers de Douala (Bonamoussadi, Akwa, Bonapriso, Makepe, Logpom, Bonabéri, Kotto, Bali, Deido, Ndogbong…). Si votre quartier n’apparaît pas encore, écrivez-nous sur WhatsApp pour vérifier une disponibilité.',
  },
];

export function HomePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { quartiers, soins } = useAppState();
  const [statutIndex, setStatutIndex] = useState(0);
  const [etapeActive, setEtapeActive] = useState(0);
  const [faqOuverte, setFaqOuverte] = useState<number | null>(0);

  const quartiersDesservis = quartiers.filter((q) => q.desservi);
  const soinsVisibles = soins.filter((s) => s.visible);
  const soinsPopulaires = soinsVisibles.filter((s) => s.populaire).slice(0, 6);

  const [rechercheSoinSlug, setRechercheSoinSlug] = useState<string>(soinsVisibles[0]?.slug ?? '');
  const [rechercheQuartierId, setRechercheQuartierId] = useState<string>('');

  const quartierSelectionne = quartiers.find((q) => String(q.id) === rechercheQuartierId);

  const soumettreRechercheRapide = (e: FormEvent) => {
    e.preventDefault();
    if (quartierSelectionne && !quartierSelectionne.desservi) {
      window.open(
        lienWhatsApp(
          `Bonjour MedAssist+, j’aimerais vérifier si vous intervenez dans le quartier ${quartierSelectionne.nom} à Douala.`,
        ),
        '_blank',
        'noreferrer',
      );
      return;
    }
    const params = new URLSearchParams();
    if (rechercheSoinSlug) params.set('soin', rechercheSoinSlug);
    if (rechercheQuartierId) params.set('quartier', rechercheQuartierId);
    const qs = params.toString();
    navigate(qs ? `/commander?${qs}` : '/commander');
  };

  useEffect(() => {
    const timer = window.setInterval(() => {
      setStatutIndex((i) => (i + 1) % CARTES_STATUT.length);
    }, 3600);
    return () => window.clearInterval(timer);
  }, []);

  const statutCourant = CARTES_STATUT[statutIndex];
  const etapeCourante = ETAPES_RECIT[etapeActive];

  return (
    <div className="bg-ivoire-dots pb-20 lg:pb-0">
      {/* ÉCRAN 01 · HERO ÉDITORIAL CHALEUREUX + PRODUIT VIVANT */}
      <section className="relative overflow-hidden pt-8 pb-14 sm:pt-12 lg:pt-16 lg:pb-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-12">
            {/* Colonne gauche : titre éditorial + actions */}
            <div className="lg:col-span-6">
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                className="inline-flex items-center gap-2 rounded-full border border-[#0A1633]/10 bg-white px-3.5 py-1.5 text-sm font-medium text-[#0A1633] shadow-xs"
              >
                <span className="h-2.5 w-2.5 rounded-full bg-[#0F7A55]" />
                <span>{t('hero.liveBadge')}</span>
              </motion.div>

              <h1 className="mt-6 font-editorial text-5xl leading-[1.02] text-[#0A1633] sm:text-6xl lg:text-[4.5rem]">
                <span className="inline-block overflow-hidden align-bottom">
                  <motion.span
                    initial={{ y: '100%', opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1], delay: 0.08 }}
                    className="inline-block"
                  >
                    {t('hero.titlePart1')}
                  </motion.span>
                </span>{' '}
                <span className="inline-block overflow-hidden align-bottom">
                  <motion.span
                    initial={{ y: '100%', opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1], delay: 0.2 }}
                    className="inline-block italic text-[#2340F5]"
                  >
                    {t('hero.titleAccent')}
                  </motion.span>
                </span>
                <br />
                <span className="inline-block overflow-hidden align-bottom">
                  <motion.span
                    initial={{ y: '100%', opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1], delay: 0.32 }}
                    className="inline-block"
                  >
                    {t('hero.titlePart2')}
                  </motion.span>
                </span>
              </h1>

              <motion.p
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1], delay: 0.42 }}
                className="mt-6 max-w-xl text-lg leading-relaxed text-[#0A1633]"
              >
                <span className="font-medium">{t('hero.subtitlePrimary')}</span>{' '}
                <span className="text-[#0A1633]/60">{t('hero.subtitleSecondary')}</span>
              </motion.p>

              <motion.div
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1], delay: 0.52 }}
                className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center"
              >
                <Link
                  to="/commander"
                  className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-full bg-[#2340F5] px-7 text-base font-semibold text-white shadow-lg shadow-[#2340F5]/25 transition hover:bg-[#1B33CC]"
                >
                  <Plus className="h-5 w-5" />
                  {t('hero.ctaBook')}
                </Link>

                <a
                  href={lienWhatsApp(
                    'Bonjour MedAssist+, j’aimerais poser une question avant de commander un soin à Douala.',
                  )}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-full border border-[#0A1633]/15 bg-white px-6 text-base font-semibold text-[#0A1633] transition hover:border-[#0A1633]/35 hover:bg-[#F3F5FA]"
                >
                  <MessageCircle className="h-5 w-5 text-[#0F7A55]" />
                  {t('hero.ctaWhatsapp')}
                </a>
              </motion.div>

              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.6, delay: 0.65 }}
                className="mt-7 flex items-center gap-3 text-sm text-[#0A1633]/75"
              >
                <div className="flex -space-x-2">
                  {['CE', 'MR', 'SN', 'AK'].map((init, i) => (
                    <span
                      key={init}
                      className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-[#FBF8F3] text-xs font-bold text-white"
                      style={{
                        backgroundColor: ['#2340F5', '#0F7A55', '#0A1633', '#E2513A'][i],
                      }}
                    >
                      {init}
                    </span>
                  ))}
                </div>
                <p>
                  <strong className="font-semibold text-[#0A1633] tabular-nums">
                    {t('hero.trustScore')}
                  </strong>{' '}
                  · {t('hero.trustCount')}
                </p>
              </motion.div>
            </div>

            {/* Colonne droite : photo éditoriale Douala + cartes de statut vivantes */}
            <motion.div
              initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.75, ease: [0.16, 1, 0.3, 1], delay: 0.18 }}
              className="relative lg:col-span-6"
            >
              <div className="relative overflow-hidden rounded-[2rem] bg-[#0A1633]/5 shadow-2xl shadow-[#0A1633]/12">
                <img
                  src="/images/hero-douala-nurse.webp"
                  alt="Infirmier diplômé MedAssist+ en route pour un soin à domicile à Douala"
                  className="aspect-[4/3] w-full object-cover"
                />

                {/* Badge paiement Mobile Money en haut à droite */}
                <div className="absolute top-4 right-4 flex items-center gap-2 rounded-full bg-white/95 px-3.5 py-2 text-xs font-semibold text-[#0A1633] shadow-md backdrop-blur-sm">
                  <span className="rounded bg-[#FFB547] px-1.5 py-0.5 text-[10px] font-bold text-[#0A1633]">
                    MTN
                  </span>
                  <span>Payé</span>
                  <Check className="h-3.5 w-3.5 text-[#0F7A55]" />
                </div>

                {/* Carte statut produit vivant en boucle */}
                <div className="absolute right-4 bottom-4 left-4 sm:right-auto sm:w-80">
                  <AnimatePresence mode="wait">
                    <motion.div
                      key={statutIndex}
                      initial={{ opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -10 }}
                      transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                      className="flex items-center gap-3 rounded-2xl bg-white/95 p-3.5 shadow-xl backdrop-blur-md"
                    >
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#2340F5]/10 text-[#2340F5]">
                        <Stethoscope className="h-5 w-5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <p className="truncate text-sm font-semibold text-[#0A1633]">
                            {statutCourant.titre}
                          </p>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${statutCourant.couleurBadge}`}
                          >
                            {statutCourant.badge}
                          </span>
                        </div>
                        <p className="truncate text-xs text-[#0A1633]/65">
                          {statutCourant.sousTitre}
                        </p>
                      </div>
                    </motion.div>
                  </AnimatePresence>
                </div>
              </div>
            </motion.div>
          </div>

          {/* Signature visuelle : Le fil du soin */}
          <div className="mt-8 sm:mt-10">
            <FilDuSoin />
          </div>

          {/* Barre de recherche rapide (Soin + Quartier à Douala) */}
          <form
            onSubmit={soumettreRechercheRapide}
            aria-label="Recherche rapide d’un soin à Douala"
            className="mt-8 rounded-3xl border border-[#0A1633]/10 bg-white p-3 shadow-md shadow-[#0A1633]/5 sm:p-4"
          >
            <div className="grid items-center gap-3 md:grid-cols-12">
              <label className="block md:col-span-5">
                <span className="mb-1 block px-1 text-xs font-semibold text-[#0A1633]/60">
                  Quel soin recherchez-vous ?
                </span>
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#2340F5]" />
                  <select
                    value={rechercheSoinSlug}
                    onChange={(e) => setRechercheSoinSlug(e.target.value)}
                    className="h-[48px] w-full appearance-none rounded-2xl border border-[#0A1633]/12 bg-[#FBF8F3] bg-none py-2.5 pr-9 pl-10 text-sm font-medium text-[#0A1633]"
                  >
                    {soinsVisibles.map((s) => (
                      <option key={s.id} value={s.slug}>
                        {s.nom} · {formatFCFA(s.prix)}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-[#0A1633]/50" />
                </div>
              </label>

              <label className="block md:col-span-4">
                <span className="mb-1 block px-1 text-xs font-semibold text-[#0A1633]/60">
                  Votre quartier à Douala
                </span>
                <div className="relative">
                  <MapPin className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#0F7A55]" />
                  <select
                    value={rechercheQuartierId}
                    onChange={(e) => setRechercheQuartierId(e.target.value)}
                    className="h-[48px] w-full appearance-none rounded-2xl border border-[#0A1633]/12 bg-[#FBF8F3] bg-none py-2.5 pr-9 pl-10 text-sm font-medium text-[#0A1633]"
                  >
                    <option value="">Choisir mon quartier…</option>
                    {quartiers.map((q) => (
                      <option key={q.id} value={String(q.id)}>
                        {q.nom} {q.desservi ? '' : '(sur demande)'}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-[#0A1633]/50" />
                </div>
              </label>

              <div className="md:col-span-3 md:self-end">
                <button
                  type="submit"
                  className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-[#2340F5] px-5 text-sm font-semibold text-white shadow-sm shadow-[#2340F5]/20 transition hover:bg-[#1B33CC]"
                >
                  <span>
                    {quartierSelectionne && !quartierSelectionne.desservi
                      ? 'Vérifier sur WhatsApp'
                      : 'Commander'}
                  </span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>

            {quartierSelectionne && (
              <p
                className={`mt-2.5 flex items-center gap-1.5 px-1 text-xs font-medium ${
                  quartierSelectionne.desservi ? 'text-[#0F7A55]' : 'text-[#B26B00]'
                }`}
              >
                {quartierSelectionne.desservi ? (
                  <>
                    <Check className="h-3.5 w-3.5 shrink-0" />
                    <span>
                      <strong>{quartierSelectionne.nom}</strong> est couvert · frais de déplacement{' '}
                      <span className="tabular-nums">
                        +{formatFCFA(quartierSelectionne.frais_deplacement)}
                      </span>
                    </span>
                  </>
                ) : (
                  <>
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    <span>
                      <strong>{quartierSelectionne.nom}</strong> n’est pas encore en commande
                      directe : cliquez pour vérifier une disponibilité sur WhatsApp.
                    </span>
                  </>
                )}
              </p>
            )}
          </form>
        </div>
      </section>

      {/* BANDEAU DES QUARTIERS DESSERVIS À DOUALA */}
      <section
        aria-label="Quartiers desservis à Douala"
        className="overflow-hidden border-y border-[#0A1633]/8 bg-white py-4"
      >
        <div className="flex w-max animate-marquee gap-4">
          {[...quartiersDesservis, ...quartiersDesservis].map((q, idx) => (
            <span
              key={`${q.id}-${idx}`}
              className="inline-flex items-center gap-2 rounded-full border border-[#0A1633]/10 bg-[#FBF8F3] px-4 py-1.5 text-sm font-medium text-[#0A1633]"
            >
              <MapPin className="h-3.5 w-3.5 text-[#2340F5]" />
              {q.nom}
            </span>
          ))}
        </div>
      </section>

      {/* BANDEAU MOYENS DE PAIEMENT & RÉASSURANCE */}
      <section
        aria-label="Moyens de paiement et garanties"
        className="border-b border-[#0A1633]/8 bg-[#F3F5FA]/70 py-4"
      >
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-x-6 gap-y-2.5 px-4 text-xs font-semibold text-[#0A1633]/80 sm:px-6 sm:text-sm lg:justify-between lg:px-8">
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <span className="text-[#0A1633]/55">Paiement accepté :</span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 shadow-2xs ring-1 ring-[#0A1633]/8">
              <span className="h-2.5 w-2.5 rounded-full bg-[#FFB547]" />
              MTN MoMo
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 shadow-2xs ring-1 ring-[#0A1633]/8">
              <span className="h-2.5 w-2.5 rounded-full bg-[#FF6B00]" />
              Orange Money
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 shadow-2xs ring-1 ring-[#0A1633]/8">
              <Banknote className="h-3.5 w-3.5 text-[#0F7A55]" />
              Paiement à la visite
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1.5 text-xs text-[#0A1633]/70">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-[#0F7A55]" />
              Soignants diplômés vérifiés
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Smartphone className="h-4 w-4 text-[#2340F5]" />
              Données de santé protégées
            </span>
          </div>
        </div>
      </section>

      {/* SECTION : TROIS GESTES, AUCUNE FILE D'ATTENTE */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
        <div className="grid items-center gap-12 lg:grid-cols-12">
          <div className="lg:col-span-6">
            <p className="text-xs font-bold tracking-[0.16em] text-[#2340F5] uppercase">
              {t('howItWorks.eyebrow')}
            </p>
            <h2 className="mt-3 font-editorial text-4xl leading-tight text-[#0A1633] sm:text-5xl">
              {t('howItWorks.titleLine1')}
              <br />
              <span className="italic text-[#2340F5]">{t('howItWorks.titleLine2')}</span>
            </h2>

            <div className="mt-8 space-y-3">
              {ETAPES_RECIT.map((etape, idx) => {
                const active = etapeActive === idx;
                return (
                  <button
                    key={etape.num}
                    type="button"
                    onClick={() => setEtapeActive(idx)}
                    className={`flex w-full items-start gap-4 rounded-2xl border p-5 text-left transition ${
                      active
                        ? 'border-[#2340F5]/30 bg-white shadow-md shadow-[#0A1633]/5'
                        : 'border-transparent bg-transparent hover:bg-white/60'
                    }`}
                  >
                    <span
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-bold tabular-nums ${
                        active
                          ? 'bg-[#2340F5] text-white'
                          : 'bg-[#0A1633]/8 text-[#0A1633]/65'
                      }`}
                    >
                      {etape.num}
                    </span>
                    <div>
                      <h3 className="text-lg font-semibold text-[#0A1633]">{etape.titre}</h3>
                      <p className="mt-1 text-[15px] leading-relaxed text-[#0A1633]/70">
                        {etape.texte}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Téléphone fixe interactif qui change d'étape */}
          <div className="flex justify-center lg:col-span-6">
            <div className="w-full max-w-[340px] rounded-[2.6rem] border-[8px] border-[#0A1633] bg-white p-5 shadow-2xl shadow-[#0A1633]/18">
              <div className="mx-auto mb-5 h-5 w-24 rounded-full bg-[#0A1633]" />
              <AnimatePresence mode="wait">
                <motion.div
                  key={etapeActive}
                  initial={{ opacity: 0, x: 18 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -18 }}
                  transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                >
                  <p className="text-xs font-semibold tracking-wider text-[#2340F5] uppercase">
                    Étape {etapeCourante.num} / 3
                  </p>
                  <h4 className="mt-1 font-editorial text-3xl text-[#0A1633]">
                    {etapeCourante.ecranTitre}
                  </h4>

                  <div className="mt-5 space-y-2.5">
                    {etapeCourante.lignes.map((ligne) => (
                      <div
                        key={ligne.nom}
                        className={`flex items-center justify-between rounded-xl border px-3.5 py-3 text-sm ${
                          ligne.actif
                            ? 'border-[#2340F5] bg-[#2340F5]/6 font-semibold text-[#0A1633]'
                            : 'border-[#0A1633]/10 bg-[#FBF8F3] text-[#0A1633]/80'
                        }`}
                      >
                        <span className="pr-2">{ligne.nom}</span>
                        <span className="shrink-0 font-semibold text-[#2340F5] tabular-nums">
                          {ligne.prix}
                        </span>
                      </div>
                    ))}
                  </div>

                  <Link
                    to="/commander"
                    className="mt-6 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-[#2340F5] text-sm font-semibold text-white"
                  >
                    Essayer maintenant
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </motion.div>
              </AnimatePresence>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION : NOS SOINS À DOMICILE EN GRANDES CARTES */}
      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 lg:py-20">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-bold tracking-[0.16em] text-[#2340F5] uppercase">
              {t('services.eyebrow')}
            </p>
            <h2 className="mt-2 font-editorial text-4xl text-[#0A1633] sm:text-5xl">
              {t('services.title')}{' '}
              <span className="italic text-[#2340F5]">{t('services.titleAccent')}</span>
            </h2>
          </div>
          <Link
            to="/soins"
            className="inline-flex min-h-[48px] items-center gap-2 rounded-full border border-[#0A1633]/15 bg-white px-5 text-sm font-semibold text-[#0A1633] transition hover:bg-[#0A1633] hover:text-white"
          >
            {t('services.allPrices')}
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        {/* Bento éditorial inspiré de la planche 5 du Design v2 */}
        <div className="mt-8 grid gap-5 md:grid-cols-12">
          {/* Carte 1 : Aide aux seniors avec vraie photo */}
          <Link
            to="/seniors"
            className="group relative overflow-hidden rounded-3xl bg-[#0A1633] md:col-span-7"
          >
            <img
              src="/images/care-seniors-douala.webp"
              alt="Aide aux seniors à domicile à Douala"
              className="h-72 w-full object-cover opacity-85 transition duration-500 group-hover:scale-105 sm:h-80"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0A1633]/90 via-[#0A1633]/30 to-transparent" />
            <div className="absolute right-6 bottom-6 left-6 flex items-end justify-between gap-4 text-white">
              <div>
                <span className="rounded-full bg-[#FFB547] px-3 py-1 text-xs font-bold text-[#0A1633]">
                  Seniors & fin de vie
                </span>
                <h3 className="mt-2 font-editorial text-3xl sm:text-4xl">
                  Aide aux personnes âgées
                </h3>
                <p className="mt-1 text-sm text-white/80">
                  Toilette, repas, compagnie et suivi diabète / tension chez maman ou papa.
                </p>
              </div>
              <span className="shrink-0 rounded-full bg-white/15 px-3.5 py-1.5 text-sm font-semibold backdrop-blur-sm tabular-nums">
                dès 12 000 F
              </span>
            </div>
          </Link>

          {/* Carte 2 : Garde de nuit (carte Nuit sombre comme Design v2) */}
          <Link
            to="/commander?soin=garde-malade-de-nuit"
            className="flex flex-col justify-between rounded-3xl bg-[#0A1633] p-7 text-white transition hover:bg-[#10204A] md:col-span-5"
          >
            <div className="flex items-center justify-between">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FFB547]/15 text-[#FFB547]">
                <Moon className="h-6 w-6" />
              </span>
              <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-white/80">
                Sans majoration nocturne
              </span>
            </div>
            <div className="mt-10">
              <h3 className="font-editorial text-4xl">Garde de nuit</h3>
              <p className="mt-2 text-base text-white/75">
                De 20 h à 7 h : présence rassurante et surveillance continue d’un proche fragile.
              </p>
              <div className="mt-5 flex items-center justify-between border-t border-white/15 pt-4">
                <span className="text-lg font-bold text-[#FFB547] tabular-nums">20 000 F</span>
                <span className="inline-flex items-center gap-1 text-sm font-semibold">
                  Commander <ArrowRight className="h-4 w-4" />
                </span>
              </div>
            </div>
          </Link>

          {/* Carte 3 : Kinésithérapie avec photo */}
          <Link
            to="/commander?soin=seance-kinesitherapie-domicile"
            className="group relative overflow-hidden rounded-3xl bg-[#0A1633] md:col-span-5"
          >
            <img
              src="/images/care-kine-douala.webp"
              alt="Kinésithérapie à domicile à Douala"
              className="h-64 w-full object-cover opacity-85 transition duration-500 group-hover:scale-105"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0A1633]/90 via-[#0A1633]/25 to-transparent" />
            <div className="absolute right-6 bottom-6 left-6 text-white">
              <h3 className="font-editorial text-3xl">Kinésithérapie</h3>
              <p className="mt-1 text-sm text-white/80">
                Rééducation après fracture ou AVC · dès 15 000 F
              </p>
            </div>
          </Link>

          {/* Cartes rapides des soins populaires */}
          <div className="grid gap-4 sm:grid-cols-2 md:col-span-7">
            {soinsPopulaires.slice(0, 4).map((soin) => (
              <Link
                key={soin.id}
                to={`/commander?soin=${soin.slug}`}
                className="flex flex-col justify-between rounded-3xl border border-[#0A1633]/10 bg-white p-5 transition hover:border-[#2340F5]/40 hover:shadow-md"
              >
                <div>
                  <span className="text-xs font-semibold text-[#2340F5]">{soin.categorie_nom}</span>
                  <h3 className="mt-1.5 text-lg font-semibold text-[#0A1633]">{soin.nom}</h3>
                  <p className="mt-1 line-clamp-2 text-sm text-[#0A1633]/65">{soin.description}</p>
                </div>
                <div className="mt-4 flex items-center justify-between pt-2">
                  <span className="text-base font-bold text-[#0A1633] tabular-nums">
                    {formatFCFA(soin.prix)}
                  </span>
                  <span className="inline-flex items-center gap-1 text-sm font-semibold text-[#2340F5]">
                    Choisir <ArrowRight className="h-4 w-4" />
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* PREUVES & AVIS DES FAMILLES DE DOUALA */}
      <section className="border-y border-[#0A1633]/8 bg-white py-16 lg:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 gap-6 lg:grid-cols-4">
            {[
              { val: '2 400+', label: 'visites à domicile' },
              { val: '4,9 / 5', label: 'note moyenne des familles' },
              { val: '33', label: 'soignants diplômés vérifiés' },
              { val: String(quartiersDesservis.length), label: 'quartiers desservis à Douala' },
            ].map((item) => (
              <div key={item.label} className="rounded-2xl bg-[#FBF8F3] p-5">
                <p className="font-editorial text-4xl text-[#0A1633] tabular-nums sm:text-5xl">
                  {item.val}
                </p>
                <p className="mt-1 text-sm text-[#0A1633]/65">{item.label}</p>
              </div>
            ))}
          </div>

          <div className="mt-12">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-bold tracking-[0.16em] text-[#2340F5] uppercase">
                ILS NOUS FONT CONFIANCE À DOUALA
              </p>
              <span className="text-xs text-[#0A1633]/50">
                Passez la souris sur un avis pour mettre en pause
              </span>
            </div>

            {/* Carrousel continu limité à la largeur de la section, très lent, pause au survol */}
            <div className="relative mt-5 overflow-hidden">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-0 z-10 w-8 bg-gradient-to-r from-white to-transparent sm:w-12"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 right-0 z-10 w-8 bg-gradient-to-l from-white to-transparent sm:w-12"
              />

              <div className="flex w-max animate-marquee-avis gap-5 py-1">
                {[...AVIS_FAMILLES, ...AVIS_FAMILLES].map((avis, idx) => (
                  <article
                    key={`${avis.nom}-${idx}`}
                    className="flex w-[290px] shrink-0 flex-col justify-between rounded-2xl border border-[#0A1633]/8 bg-[#FBF8F3] p-5 transition hover:border-[#2340F5]/30 hover:shadow-sm sm:w-[320px]"
                  >
                    <div>
                      <EtoilesNote note={avis.note} />
                      <p className="mt-3 text-[15px] leading-relaxed text-[#0A1633]/85">
                        {avis.texte}
                      </p>
                    </div>
                    <p className="mt-4 text-xs font-semibold text-[#0A1633]/65">
                      {avis.nom} · {avis.quartier}
                    </p>
                  </article>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION SOMBRE : ENTREPRISES & ÉVÉNEMENTS (Planche 5 du Design v2) */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="rounded-[2rem] bg-[#0A1633] p-8 text-white sm:p-12 lg:p-14">
          <p className="text-xs font-bold tracking-[0.16em] text-[#FFB547] uppercase">
            {t('businessSection.eyebrow')}
          </p>
          <h2 className="mt-3 max-w-2xl font-editorial text-4xl leading-tight sm:text-5xl">
            {t('businessSection.title')}
          </h2>

          <div className="mt-10 grid gap-6 md:grid-cols-2">
            <div className="rounded-2xl border border-white/12 bg-white/5 p-6">
              <Building2 className="h-7 w-7 text-[#FFB547]" />
              <h3 className="mt-4 text-xl font-semibold">{t('businessSection.workMedTitle')}</h3>
              <p className="mt-2 text-base text-white/75">{t('businessSection.workMedDesc')}</p>
              <Link
                to="/entreprises?type=medecine_travail"
                className="mt-6 inline-flex min-h-[48px] items-center gap-2 rounded-full bg-white px-5 text-sm font-semibold text-[#0A1633] transition hover:bg-[#FBF8F3]"
              >
                {t('businessSection.ctaQuote')}
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>

            <div className="rounded-2xl border border-white/12 bg-white/5 p-6">
              <CalendarHeart className="h-7 w-7 text-[#FFB547]" />
              <h3 className="mt-4 text-xl font-semibold">{t('businessSection.eventsTitle')}</h3>
              <p className="mt-2 text-base text-white/75">{t('businessSection.eventsDesc')}</p>
              <Link
                to="/entreprises?type=couverture_evenement"
                className="mt-6 inline-flex min-h-[48px] items-center gap-2 rounded-full bg-[#2340F5] px-5 text-sm font-semibold text-white transition hover:bg-[#1B33CC]"
              >
                {t('businessSection.ctaQuote')}
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-6 border-t border-white/12 pt-6 text-sm text-white/70">
            <span className="inline-flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#0F7A55]" />
              Praticiens diplômés et inscrits à leur Ordre
            </span>
            <span className="inline-flex items-center gap-2">
              <Clock className="h-4 w-4 text-[#FFB547]" />
              Réponse sous 24 h ouvrées
            </span>
            <span className="inline-flex items-center gap-2">
              <HeartPulse className="h-4 w-4 text-[#2340F5]" />
              Douala et environs
            </span>
          </div>
        </div>
      </section>

      {/* SECTION FAQ EN ACCORDÉON */}
      <section aria-labelledby="titre-faq" className="mx-auto max-w-4xl px-4 pb-12 sm:px-6 lg:px-8">
        <div className="text-center">
          <p className="text-xs font-bold tracking-[0.16em] text-[#2340F5] uppercase">
            QUESTIONS FRÉQUENTES
          </p>
          <h2 id="titre-faq" className="mt-2 font-editorial text-4xl text-[#0A1633] sm:text-5xl">
            Tout savoir avant{' '}
            <span className="italic text-[#2340F5]">votre première visite</span>
          </h2>
        </div>

        <div className="mt-8 space-y-3">
          {FAQ_ACCUEIL.map((item, idx) => {
            const ouverte = faqOuverte === idx;
            return (
              <div
                key={item.question}
                className="overflow-hidden rounded-2xl border border-[#0A1633]/10 bg-white transition hover:border-[#2340F5]/30"
              >
                <button
                  type="button"
                  aria-expanded={ouverte}
                  onClick={() => setFaqOuverte(ouverte ? null : idx)}
                  className="flex min-h-[60px] w-full items-center justify-between gap-4 px-5 py-4 text-left text-base font-semibold text-[#0A1633]"
                >
                  <span>{item.question}</span>
                  <ChevronDown
                    className={`h-5 w-5 shrink-0 text-[#2340F5] transition-transform duration-200 ${
                      ouverte ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                <AnimatePresence initial={false}>
                  {ouverte && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                      className="overflow-hidden"
                    >
                      <p className="border-t border-[#0A1633]/6 px-5 pt-3 pb-5 text-[15px] leading-relaxed text-[#0A1633]/75">
                        {item.reponse}
                      </p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>

        {/* MENTION URGENCE VITALE (Standard santé international) */}
        <div
          role="note"
          className="mt-8 flex items-start gap-3.5 rounded-2xl border border-[#E2513A]/25 bg-[#E2513A]/5 p-4 text-sm text-[#0A1633]/85 sm:items-center sm:p-5"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E2513A]/15 text-[#E2513A]">
            <PhoneCall className="h-5 w-5" />
          </span>
          <p className="leading-relaxed">
            <strong className="font-semibold text-[#0A1633]">En cas d’urgence vitale</strong>{' '}
            (douleur thoracique, perte de connaissance, difficulté respiratoire), ne commandez pas
            en ligne : appelez immédiatement le{' '}
            <strong className="font-semibold text-[#E2513A] tabular-nums">119 (SAMU)</strong> ou
            rendez-vous aux urgences les plus proches.
          </p>
        </div>
      </section>

      {/* CTA STICKY MOBILE TOUJOURS À PORTÉE DU POUCE (Écran 02 Design v2) */}
      <div className="fixed right-0 bottom-0 left-0 z-30 border-t border-[#0A1633]/10 bg-[#FBF8F3]/95 px-4 py-3 backdrop-blur-md lg:hidden">
        <div className="flex gap-2.5">
          <Link
            to="/commander"
            className="flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-full bg-[#2340F5] text-sm font-semibold text-white shadow-md shadow-[#2340F5]/25"
          >
            <Plus className="h-4 w-4" />
            Commander un soin
          </Link>
          <a
            href={lienWhatsApp('Bonjour MedAssist+, j’ai besoin d’un soin à domicile à Douala.')}
            target="_blank"
            rel="noreferrer"
            aria-label="Contacter sur WhatsApp"
            className="flex min-h-[48px] items-center justify-center rounded-full border border-[#0A1633]/15 bg-white px-4 text-[#0F7A55]"
          >
            <MessageCircle className="h-5 w-5" />
          </a>
        </div>
      </div>
    </div>
  );
}
