import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  ArrowUpDown,
  CheckCircle2,
  Clock,
  FileText,
  Loader2,
  Mail,
  MapPin,
  MessageCircle,
  PhoneCall,
  Search,
  Send,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAppState } from '../context/AppStateContext';
import type { MetierIntervenant } from '../types/medassist';
import { formatDuree, formatFCFA, LIBELLE_METIER, lienWhatsApp } from '../utils/format';

type TriCatalogue = 'populaire' | 'prix_asc' | 'prix_desc';

export function CataloguePage() {
  const { categories, soins, quartiers, utilisateur, envoyerMessageAdmin } = useAppState();
  const navigate = useNavigate();
  const location = useLocation();
  const [recherche, setRecherche] = useState('');
  const [categorieId, setCategorieId] = useState<number | 'toutes'>('toutes');
  const [metier, setMetier] = useState<MetierIntervenant | 'tous'>('tous');
  const [sansOrdonnanceSeulement, setSansOrdonnanceSeulement] = useState(false);
  const [tri, setTri] = useState<TriCatalogue>('populaire');
  const [quartierId, setQuartierId] = useState<string>('');

  // Formulaire "Demander à l'administrateur"
  const [modalAdminOuverte, setModalAdminOuverte] = useState(false);
  const [adminNom, setAdminNom] = useState('');
  const [adminTel, setAdminTel] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminSujet, setAdminSujet] = useState('');
  const [adminMessage, setAdminMessage] = useState('');
  const [adminEnvoi, setAdminEnvoi] = useState(false);
  const [adminEnvoye, setAdminEnvoye] = useState(false);
  const [erreursAdmin, setErreursAdmin] = useState<{
    nom?: string;
    telephone?: string;
    sujet?: string;
    message?: string;
  }>({});

  const ouvrirModalAdmin = () => {
    if (!utilisateur) {
      navigate('/connexion', {
        state: { from: `${location.pathname}${location.search}`, raison: 'action' },
      });
      return;
    }
    setAdminNom(`${utilisateur.prenom} ${utilisateur.nom}`);
    setAdminTel(utilisateur.telephone ?? '');
    setAdminEmail(utilisateur.email ?? '');
    setAdminSujet(recherche.trim() ? `Demande sur : ${recherche.trim()}` : '');
    setAdminMessage('');
    setErreursAdmin({});
    setAdminEnvoye(false);
    setModalAdminOuverte(true);
  };

  const soumettreMessageAdmin = (e: FormEvent) => {
    e.preventDefault();
    const errs: typeof erreursAdmin = {};
    if (!adminNom.trim()) errs.nom = 'Entrez votre nom complet.';
    if (adminTel.replace(/\D/g, '').length < 9) {
      errs.telephone = 'Entrez un numéro joignable (ex. +237 6XX XX XX XX).';
    }
    if (!adminSujet.trim()) errs.sujet = 'Indiquez le soin recherché ou votre sujet.';
    if (adminMessage.trim().length < 10) {
      errs.message = 'Écrivez quelques précisions (au moins 10 caractères).';
    }
    if (Object.keys(errs).length > 0) {
      setErreursAdmin(errs);
      return;
    }

    setErreursAdmin({});
    setAdminEnvoi(true);
    window.setTimeout(() => {
      envoyerMessageAdmin({
        nom: adminNom,
        telephone: adminTel,
        email: adminEmail,
        sujet: adminSujet,
        message: adminMessage,
      });
      setAdminEnvoi(false);
      setAdminEnvoye(true);
    }, 450);
  };

  const quartierSelectionne = quartiers.find((q) => String(q.id) === quartierId);

  const soinsFiltres = useMemo(() => {
    const q = recherche.trim().toLowerCase();
    const filtres = soins.filter((s) => {
      if (!s.visible) return false;
      if (categorieId !== 'toutes' && s.categorie_id !== categorieId) return false;
      if (metier !== 'tous' && s.intervenant !== metier) return false;
      if (sansOrdonnanceSeulement && s.sur_ordonnance) return false;
      if (q && !`${s.nom} ${s.description} ${s.categorie_nom}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });

    if (tri === 'prix_asc') {
      return [...filtres].sort((a, b) => a.prix - b.prix);
    }
    if (tri === 'prix_desc') {
      return [...filtres].sort((a, b) => b.prix - a.prix);
    }
    return [...filtres].sort((a, b) => Number(Boolean(b.populaire)) - Number(Boolean(a.populaire)));
  }, [soins, recherche, categorieId, metier, sansOrdonnanceSeulement, tri]);

  const quartiersDesservis = quartiers.filter((q) => q.desservi);
  const filtresActifs =
    recherche.trim() !== '' ||
    categorieId !== 'toutes' ||
    metier !== 'tous' ||
    sansOrdonnanceSeulement ||
    quartierId !== '';

  const reinitialiserFiltres = () => {
    setRecherche('');
    setCategorieId('toutes');
    setMetier('tous');
    setSansOrdonnanceSeulement(false);
    setTri('populaire');
    setQuartierId('');
  };

  return (
    <div className="bg-ivoire-dots py-10 sm:py-14">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-3xl">
          <h1 className="font-editorial text-4xl text-[#0A1633] sm:text-6xl">
            Soins à domicile <span className="italic text-[#2340F5]">et tarifs</span>
          </h1>
          <p className="mt-3 text-base text-[#0A1633]/75 sm:text-lg">
            Tarifs clairs et sans surprise. Réglez vos soins par MTN MoMo, Orange Money ou
            directement en espèces lors de la visite.
          </p>

          {/* Garanties clés (standard international : DispatchHealth / Medicalib / Libheros) */}
          <div className="mt-5 flex flex-wrap gap-2.5 text-xs font-semibold text-[#0A1633]/80">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#0A1633]/10 bg-white px-3.5 py-1.5">
              <ShieldCheck className="h-4 w-4 text-[#0F7A55]" />
              Soignants diplômés et vérifiés
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#0A1633]/10 bg-white px-3.5 py-1.5">
              <Clock className="h-4 w-4 text-[#2340F5]" />
              Affectation en général sous 30 min
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#0A1633]/10 bg-white px-3.5 py-1.5">
              <CheckCircle2 className="h-4 w-4 text-[#0F7A55]" />
              Annulation gratuite avant départ
            </span>
          </div>
        </div>

        {/* Barre de recherche, quartier (prix total en direct), tri et filtres */}
        <div className="mt-8 space-y-4 rounded-3xl border border-[#0A1633]/10 bg-white p-5 shadow-xs">
          <div className="grid gap-3 md:grid-cols-12">
            <label className="relative md:col-span-4">
              <span className="sr-only">Rechercher un soin</span>
              <Search className="pointer-events-none absolute top-1/2 left-4 h-5 w-5 -translate-y-1/2 text-[#0A1633]/45" />
              <input
                type="search"
                value={recherche}
                onChange={(e) => setRecherche(e.target.value)}
                placeholder="Rechercher : injection, pansement, kiné…"
                className="min-h-[48px] w-full rounded-2xl border border-[#0A1633]/15 bg-[#FBF8F3] py-2.5 pr-4 pl-12 text-base text-[#0A1633] placeholder:text-[#0A1633]/45"
              />
            </label>

            <div className="relative md:col-span-3">
              <MapPin className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#0F7A55]" />
              <select
                aria-label="Choisir votre quartier à Douala pour calculer le prix total"
                value={quartierId}
                onChange={(e) => setQuartierId(e.target.value)}
                className="min-h-[48px] w-full rounded-2xl border border-[#0A1633]/15 bg-[#FBF8F3] py-2.5 pr-3 pl-9 text-sm font-medium text-[#0A1633]"
              >
                <option value="">Quartier (prix total)</option>
                {quartiers.map((q) => (
                  <option key={q.id} value={String(q.id)}>
                    {q.nom} {q.desservi ? `(+${q.frais_deplacement} F)` : '(sur demande)'}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-3">
              <select
                aria-label="Filtrer par professionnel"
                value={metier}
                onChange={(e) => setMetier(e.target.value as MetierIntervenant | 'tous')}
                className="min-h-[48px] w-full rounded-2xl border border-[#0A1633]/15 bg-[#FBF8F3] px-3.5 py-2.5 text-sm font-medium text-[#0A1633]"
              >
                <option value="tous">Tous les professionnels</option>
                {(Object.keys(LIBELLE_METIER) as MetierIntervenant[]).map((m) => (
                  <option key={m} value={m}>
                    {LIBELLE_METIER[m]}
                  </option>
                ))}
              </select>
            </div>

            <div className="relative md:col-span-2">
              <ArrowUpDown className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#0A1633]/50" />
              <select
                aria-label="Trier les soins"
                value={tri}
                onChange={(e) => setTri(e.target.value as TriCatalogue)}
                className="min-h-[48px] w-full rounded-2xl border border-[#0A1633]/15 bg-[#FBF8F3] py-2.5 pr-3 pl-9 text-sm font-medium text-[#0A1633]"
              >
                <option value="populaire">Populaires</option>
                <option value="prix_asc">Prix ↑</option>
                <option value="prix_desc">Prix ↓</option>
              </select>
            </div>
          </div>

          {quartierSelectionne && !quartierSelectionne.desservi && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#FFB547]/50 bg-[#FFB547]/12 px-4 py-3 text-sm text-[#0A1633]">
              <span className="inline-flex items-center gap-2 font-medium">
                <AlertTriangle className="h-4 w-4 shrink-0 text-[#B26B00]" />
                <strong>{quartierSelectionne.nom}</strong> n’est pas encore ouvert en commande
                directe. Vérifiez une disponibilité avec notre équipe.
              </span>
              <a
                href={lienWhatsApp(
                  `Bonjour MedAssist+, est-il possible d’avoir un soin à domicile à ${quartierSelectionne.nom} ?`,
                )}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full bg-[#0F7A55] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#0C6546]"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                Vérifier sur WhatsApp
              </a>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setCategorieId('toutes')}
              className={`min-h-[42px] rounded-full px-4 text-sm font-semibold transition ${
                categorieId === 'toutes'
                  ? 'bg-[#0A1633] text-white'
                  : 'bg-[#F3F5FA] text-[#0A1633]/75 hover:bg-[#0A1633]/10'
              }`}
            >
              Toutes ({soins.filter((s) => s.visible).length})
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategorieId(cat.id)}
                className={`min-h-[42px] rounded-full px-4 text-sm font-semibold transition ${
                  categorieId === cat.id
                    ? 'bg-[#2340F5] text-white'
                    : 'bg-[#F3F5FA] text-[#0A1633]/75 hover:bg-[#0A1633]/10'
                }`}
              >
                {cat.nom}
              </button>
            ))}

            <button
              type="button"
              aria-pressed={sansOrdonnanceSeulement}
              onClick={() => setSansOrdonnanceSeulement((v) => !v)}
              className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-full border px-4 text-sm font-semibold transition ${
                sansOrdonnanceSeulement
                  ? 'border-[#0F7A55] bg-[#0F7A55] text-white'
                  : 'border-[#0F7A55]/30 bg-[#0F7A55]/8 text-[#0F7A55] hover:bg-[#0F7A55]/15'
              }`}
            >
              <CheckCircle2 className="h-4 w-4" />
              Sans ordonnance
            </button>
          </div>
        </div>

        {/* Compteur de résultats */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-2 text-sm text-[#0A1633]/70">
          <p className="font-medium tabular-nums">
            <strong className="font-bold text-[#0A1633]">{soinsFiltres.length}</strong>{' '}
            {soinsFiltres.length > 1 ? 'soins affichés' : 'soin affiché'}
          </p>
          {filtresActifs && (
            <button
              type="button"
              onClick={reinitialiserFiltres}
              className="font-semibold text-[#2340F5] hover:underline"
            >
              Réinitialiser les filtres
            </button>
          )}
        </div>

        {/* Liste des soins */}
        {soinsFiltres.length === 0 ? (
          <div className="mt-6 rounded-3xl border border-[#0A1633]/10 bg-white p-10 text-center">
            <p className="text-lg font-semibold text-[#0A1633]">
              Aucun soin ne correspond à votre recherche.
            </p>
            <p className="mt-1.5 text-sm text-[#0A1633]/65">
              Essayez un autre mot-clé ou demandez directement à notre équipe sur WhatsApp.
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={reinitialiserFiltres}
                className="inline-flex min-h-[48px] items-center rounded-full bg-[#2340F5] px-6 text-sm font-semibold text-white transition hover:bg-[#1B33CC]"
              >
                Réinitialiser les filtres
              </button>
              <a
                href={lienWhatsApp(
                  `Bonjour MedAssist+, je recherche un soin à domicile à Douala (${recherche || 'demande particulière'}).`,
                )}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-[48px] items-center gap-2 rounded-full border border-[#0F7A55]/30 bg-[#0F7A55]/8 px-5 text-sm font-semibold text-[#0F7A55] transition hover:bg-[#0F7A55]/15"
              >
                <MessageCircle className="h-4 w-4" />
                Demander sur WhatsApp
              </a>
              <button
                type="button"
                onClick={ouvrirModalAdmin}
                className="inline-flex min-h-[48px] items-center gap-2 rounded-full border border-[#0A1633]/15 bg-white px-5 text-sm font-semibold text-[#0A1633] transition hover:border-[#2340F5]/40 hover:text-[#2340F5]"
              >
                <Mail className="h-4 w-4" />
                Demander à l’administrateur
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {soinsFiltres.map((soin) => (
              <article
                key={soin.id}
                className="flex flex-col justify-between rounded-3xl border border-[#0A1633]/10 bg-white p-6 transition hover:border-[#2340F5]/35 hover:shadow-md"
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="rounded-full bg-[#F3F5FA] px-3 py-1 text-xs font-semibold text-[#2340F5]">
                      {LIBELLE_METIER[soin.intervenant]}
                    </span>
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-[#0A1633]/60 tabular-nums">
                      <Clock className="h-3.5 w-3.5" />
                      {formatDuree(soin.duree_min, soin.duree_max)}
                    </span>
                  </div>

                  <h2 className="mt-3 text-lg font-semibold text-[#0A1633]">
                    <Link to={`/soins/${soin.slug}`} className="hover:text-[#2340F5]">
                      {soin.nom}
                    </Link>
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-[#0A1633]/70">
                    {soin.description}
                  </p>

                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    {soin.sur_ordonnance && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#FFB547]/20 px-2.5 py-0.5 text-xs font-semibold text-[#8A5600]">
                        <FileText className="h-3 w-3" />
                        Sur ordonnance
                      </span>
                    )}
                    {soin.precision_tarif && (
                      <span className="rounded-full bg-[#0F7A55]/10 px-2.5 py-0.5 text-xs font-medium text-[#0F7A55]">
                        {soin.precision_tarif}
                      </span>
                    )}
                  </div>

                  <Link
                    to={`/soins/${soin.slug}`}
                    className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-[#2340F5] hover:underline"
                  >
                    Voir les détails du soin
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-[#0A1633]/8 pt-4">
                  <div>
                    <p className="text-xl font-bold text-[#0A1633] tabular-nums">
                      {quartierSelectionne?.desservi
                        ? formatFCFA(soin.prix + quartierSelectionne.frais_deplacement)
                        : formatFCFA(soin.prix)}
                    </p>
                    <p className="text-xs text-[#0A1633]/55">
                      {quartierSelectionne?.desservi
                        ? `Total à ${quartierSelectionne.nom} (dépl. inclus)`
                        : soin.nombre_visites > 1
                          ? `Forfait ${soin.nombre_visites} visites`
                          : 'Par visite · hors frais de zone'}
                    </p>
                  </div>
                  <Link
                    to={
                      quartierSelectionne?.desservi
                        ? `/commander?soin=${soin.slug}&quartier=${quartierSelectionne.id}`
                        : `/commander?soin=${soin.slug}`
                    }
                    className="inline-flex min-h-[48px] items-center gap-1.5 rounded-full bg-[#2340F5] px-5 text-sm font-semibold text-white transition hover:bg-[#1B33CC]"
                  >
                    Commander
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              </article>
            ))}
          </div>
        )}

        {/* Assistance : WhatsApp + Demander à l'administrateur */}
        <section className="mt-10 flex flex-col items-start justify-between gap-4 rounded-3xl border border-[#0F7A55]/20 bg-[#0F7A55]/6 p-6 lg:flex-row lg:items-center">
          <div>
            <h2 className="text-lg font-semibold text-[#0A1633]">
              Vous ne trouvez pas votre soin ou avez un doute ?
            </h2>
            <p className="mt-1 text-sm text-[#0A1633]/70">
              Notre équipe à Douala vous oriente gratuitement et prépare un soin sur mesure si
              besoin.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <a
              href={lienWhatsApp(
                'Bonjour MedAssist+, j’aimerais demander un renseignement sur un soin à domicile à Douala.',
              )}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-[48px] shrink-0 items-center gap-2 rounded-full bg-[#0F7A55] px-5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#0C6546]"
            >
              <MessageCircle className="h-4 w-4" />
              Demander sur WhatsApp
            </a>
            <button
              type="button"
              onClick={ouvrirModalAdmin}
              className="inline-flex min-h-[48px] shrink-0 items-center gap-2 rounded-full border border-[#0A1633]/15 bg-white px-5 text-sm font-semibold text-[#0A1633] shadow-2xs transition hover:border-[#2340F5]/40 hover:text-[#2340F5]"
            >
              <Mail className="h-4 w-4 text-[#2340F5]" />
              Demander à l’administrateur
            </button>
          </div>
        </section>

        {/* Encart quartiers desservis */}
        <section className="mt-10 rounded-3xl border border-[#0A1633]/10 bg-white p-6 sm:p-8">
          <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
            <div>
              <h2 className="font-editorial text-3xl text-[#0A1633]">
                Quartiers desservis à Douala ({quartiersDesservis.length})
              </h2>
              <p className="text-sm text-[#0A1633]/65">
                Frais de déplacement transparents affichés avant validation.
              </p>
            </div>
          </div>
          <div className="mt-5 grid gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
            {quartiersDesservis.map((q) => (
              <div
                key={q.id}
                className="flex items-center justify-between rounded-2xl bg-[#FBF8F3] px-4 py-3 text-sm"
              >
                <span className="inline-flex items-center gap-2 font-medium text-[#0A1633]">
                  <MapPin className="h-4 w-4 text-[#2340F5]" />
                  {q.nom}
                </span>
                <span className="font-semibold text-[#0F7A55] tabular-nums">
                  {q.frais_deplacement === 0 ? 'Inclus' : `+${formatFCFA(q.frais_deplacement)}`}
                </span>
              </div>
            ))}
          </div>
        </section>
        {/* Mention urgence vitale (standard santé international) */}
        <div
          role="note"
          className="mt-8 flex items-start gap-3.5 rounded-2xl border border-[#E2513A]/25 bg-[#E2513A]/5 p-4 text-sm text-[#0A1633]/85 sm:items-center sm:p-5"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E2513A]/15 text-[#E2513A]">
            <PhoneCall className="h-5 w-5" />
          </span>
          <p className="leading-relaxed">
            <strong className="font-semibold text-[#0A1633]">En cas d’urgence vitale</strong>{' '}
            (douleur thoracique, perte de connaissance, difficulté respiratoire), appelez
            immédiatement le{' '}
            <strong className="font-semibold text-[#E2513A] tabular-nums">119 (SAMU)</strong> ou
            rendez-vous aux urgences les plus proches.
          </p>
        </div>
      </div>

      {/* MODALE : DEMANDER À L'ADMINISTRATEUR */}
      <AnimatePresence>
        {modalAdminOuverte && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setModalAdminOuverte(false)}
              className="fixed inset-0 bg-[#0A1633]/50 backdrop-blur-[2px]"
            />

            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="titre-modal-admin"
              initial={{ opacity: 0, y: 18, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.97 }}
              transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
              className="relative z-10 max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-[2rem] border border-[#0A1633]/10 bg-white p-6 shadow-2xl sm:p-8"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2
                    id="titre-modal-admin"
                    className="font-editorial text-3xl text-[#0A1633] sm:text-4xl"
                  >
                    Écrire à <span className="italic text-[#2340F5]">l’administrateur</span>
                  </h2>
                  <p className="mt-1 text-sm text-[#0A1633]/65">
                    Votre message arrive directement dans la boîte de réception de l’équipe
                    MedAssist+.
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Fermer la fenêtre"
                  onClick={() => setModalAdminOuverte(false)}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#F3F5FA] text-[#0A1633] transition hover:bg-[#0A1633]/10"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {adminEnvoye ? (
                <div className="mt-6 rounded-2xl border border-[#0F7A55]/25 bg-[#0F7A55]/8 p-6 text-center">
                  <CheckCircle2 className="mx-auto h-11 w-11 text-[#0F7A55]" />
                  <h3 className="mt-3 text-lg font-bold text-[#0A1633]">Message envoyé !</h3>
                  <p className="mt-1.5 text-sm text-[#0A1633]/75">
                    L’administrateur a bien reçu votre demande et vous répondra rapidement au{' '}
                    <strong className="tabular-nums">{adminTel}</strong>.
                  </p>
                  <button
                    type="button"
                    onClick={() => setModalAdminOuverte(false)}
                    className="mt-5 inline-flex min-h-[46px] items-center justify-center rounded-full bg-[#2340F5] px-7 text-sm font-semibold text-white transition hover:bg-[#1B33CC]"
                  >
                    Fermer
                  </button>
                </div>
              ) : (
                <form noValidate onSubmit={soumettreMessageAdmin} className="mt-5 space-y-4">
                  <label className="block">
                    <span className="text-sm font-medium text-[#0A1633]">Nom complet *</span>
                    <input
                      required
                      value={adminNom}
                      aria-invalid={Boolean(erreursAdmin.nom)}
                      onChange={(e) => {
                        setAdminNom(e.target.value);
                        if (erreursAdmin.nom) setErreursAdmin((p) => ({ ...p, nom: undefined }));
                      }}
                      placeholder="ex. Clarisse Ewodo"
                      className={`mt-1.5 min-h-[48px] w-full rounded-2xl border bg-[#FBF8F3] px-4 text-base text-[#0A1633] placeholder:text-[#0A1633]/40 ${
                        erreursAdmin.nom ? 'border-[#E2513A]' : 'border-[#0A1633]/15'
                      }`}
                    />
                    {erreursAdmin.nom && (
                      <p
                        role="alert"
                        className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#E2513A]"
                      >
                        <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                        {erreursAdmin.nom}
                      </p>
                    )}
                  </label>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="block">
                      <span className="text-sm font-medium text-[#0A1633]">Téléphone (+237) *</span>
                      <input
                        required
                        type="tel"
                        value={adminTel}
                        aria-invalid={Boolean(erreursAdmin.telephone)}
                        onChange={(e) => {
                          setAdminTel(e.target.value);
                          if (erreursAdmin.telephone) {
                            setErreursAdmin((p) => ({ ...p, telephone: undefined }));
                          }
                        }}
                        placeholder="+237 6XX XX XX XX"
                        className={`mt-1.5 min-h-[48px] w-full rounded-2xl border bg-[#FBF8F3] px-4 text-base text-[#0A1633] placeholder:text-[#0A1633]/40 tabular-nums ${
                          erreursAdmin.telephone ? 'border-[#E2513A]' : 'border-[#0A1633]/15'
                        }`}
                      />
                      {erreursAdmin.telephone && (
                        <p
                          role="alert"
                          className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#E2513A]"
                        >
                          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                          {erreursAdmin.telephone}
                        </p>
                      )}
                    </label>

                    <label className="block">
                      <span className="text-sm font-medium text-[#0A1633]">E-mail (optionnel)</span>
                      <input
                        type="email"
                        value={adminEmail}
                        onChange={(e) => setAdminEmail(e.target.value)}
                        placeholder="ex. vous@exemple.cm"
                        className="mt-1.5 min-h-[48px] w-full rounded-2xl border border-[#0A1633]/15 bg-[#FBF8F3] px-4 text-base text-[#0A1633] placeholder:text-[#0A1633]/40"
                      />
                    </label>
                  </div>

                  <label className="block">
                    <span className="text-sm font-medium text-[#0A1633]">
                      Soin recherché ou sujet *
                    </span>
                    <input
                      required
                      value={adminSujet}
                      aria-invalid={Boolean(erreursAdmin.sujet)}
                      onChange={(e) => {
                        setAdminSujet(e.target.value);
                        if (erreursAdmin.sujet) {
                          setErreursAdmin((p) => ({ ...p, sujet: undefined }));
                        }
                      }}
                      placeholder="ex. Soin spécifique, question sur un tarif ou un quartier"
                      className={`mt-1.5 min-h-[48px] w-full rounded-2xl border bg-[#FBF8F3] px-4 text-base text-[#0A1633] placeholder:text-[#0A1633]/40 ${
                        erreursAdmin.sujet ? 'border-[#E2513A]' : 'border-[#0A1633]/15'
                      }`}
                    />
                    {erreursAdmin.sujet && (
                      <p
                        role="alert"
                        className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#E2513A]"
                      >
                        <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                        {erreursAdmin.sujet}
                      </p>
                    )}
                  </label>

                  <label className="block">
                    <span className="text-sm font-medium text-[#0A1633]">Votre message *</span>
                    <textarea
                      required
                      rows={4}
                      value={adminMessage}
                      aria-invalid={Boolean(erreursAdmin.message)}
                      onChange={(e) => {
                        setAdminMessage(e.target.value);
                        if (erreursAdmin.message) {
                          setErreursAdmin((p) => ({ ...p, message: undefined }));
                        }
                      }}
                      placeholder="Expliquez votre besoin, le quartier à Douala ou vos questions…"
                      className={`mt-1.5 w-full rounded-2xl border bg-[#FBF8F3] p-4 text-base text-[#0A1633] placeholder:text-[#0A1633]/40 ${
                        erreursAdmin.message ? 'border-[#E2513A]' : 'border-[#0A1633]/15'
                      }`}
                    />
                    {erreursAdmin.message && (
                      <p
                        role="alert"
                        className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#E2513A]"
                      >
                        <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                        {erreursAdmin.message}
                      </p>
                    )}
                  </label>

                  <div className="flex items-center justify-end gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => setModalAdminOuverte(false)}
                      className="min-h-[48px] rounded-full border border-[#0A1633]/15 px-5 text-sm font-semibold text-[#0A1633] transition hover:bg-[#F3F5FA]"
                    >
                      Annuler
                    </button>
                    <button
                      type="submit"
                      disabled={adminEnvoi}
                      className="inline-flex min-h-[48px] items-center gap-2 rounded-full bg-[#2340F5] px-6 text-sm font-semibold text-white shadow-md shadow-[#2340F5]/25 transition hover:bg-[#1B33CC] disabled:cursor-wait disabled:opacity-75"
                    >
                      {adminEnvoi ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          <span>Envoi…</span>
                        </>
                      ) : (
                        <>
                          <Send className="h-4 w-4" />
                          <span>Envoyer le message</span>
                        </>
                      )}
                    </button>
                  </div>
                </form>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
