import { motion } from 'framer-motion';
import {
  Calendar,
  CalendarClock,
  CreditCard,
  Download,
  Home,
  KeyRound,
  MapPin,
  Phone,
  Plus,
  Receipt,
  ShieldCheck,
  Trash2,
  User,
  Users,
  XCircle,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { LogoMedAssist } from '../components/LogoMedAssist';
import { useAppState } from '../context/AppStateContext';
import { BADGE_STATUT_COMMANDE, formatFCFA, LIBELLE_PAIEMENT } from '../utils/format';

type SectionPatient = 'accueil' | 'commandes' | 'proches' | 'adresses' | 'paiements' | 'profil';

const JOURS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'] as const;
const MOMENTS = ['Matin', 'Midi', 'Nuit'] as const;

export function EspacePatientPage() {
  const {
    utilisateur,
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
    mettreAJourProfil,
    deconnecter,
    notifier,
  } = useAppState();
  const navigate = useNavigate();

  const [section, setSection] = useState<SectionPatient>('accueil');
  const [etapeLive, setEtapeLive] = useState<number>(2); // 0 Affecté, 1 En route, 2 Sur place, 3 Terminé
  const [reprogId, setReprogId] = useState<number | null>(null);
  const [reprogDate, setReprogDate] = useState('2026-12-22');
  const [reprogCreneau, setReprogCreneau] = useState('09:00 – 11:00');

  // Formulaire proche
  const [prochePrenom, setProchePrenom] = useState('');
  const [procheNom, setProcheNom] = useState('');
  const [procheLien, setProcheLien] = useState<'mere' | 'pere' | 'enfant' | 'conjoint' | 'autre'>('pere');
  const [procheAge, setProcheAge] = useState('70');
  const [procheAllergies, setProcheAllergies] = useState('');

  // Formulaire adresse
  const [adrLibelle, setAdrLibelle] = useState('');
  const [adrQuartierId, setAdrQuartierId] = useState(6);
  const [adrRepere, setAdrRepere] = useState('');

  // Profil
  const [profilPrenom, setProfilPrenom] = useState(utilisateur?.prenom ?? 'Clarisse');
  const [profilNom, setProfilNom] = useState(utilisateur?.nom ?? 'Ewodo');
  const [profilTel, setProfilTel] = useState(utilisateur?.telephone ?? '+237 6 99 41 20 18');
  const [mdpActuel, setMdpActuel] = useState('');
  const [mdpNouveau, setMdpNouveau] = useState('');
  const [mdpConfirm, setMdpConfirm] = useState('');
  const [confirmSuppression, setConfirmSuppression] = useState(false);

  const prenomAffiche = utilisateur?.prenom ?? 'Clarisse';

  const navItems: { id: SectionPatient; label: string; icone: typeof Home }[] = [
    { id: 'accueil', label: 'Accueil', icone: Home },
    { id: 'commandes', label: 'Commandes', icone: Calendar },
    { id: 'proches', label: 'Mes proches', icone: Users },
    { id: 'adresses', label: 'Mes adresses', icone: MapPin },
    { id: 'paiements', label: 'Paiements', icone: CreditCard },
    { id: 'profil', label: 'Profil & données', icone: User },
  ];

  const handleAjoutProche = (e: FormEvent) => {
    e.preventDefault();
    if (!prochePrenom.trim()) return;
    ajouterBeneficiaire({
      prenom: prochePrenom.trim(),
      nom: procheNom.trim() || profilNom,
      lien: procheLien,
      age: Number(procheAge) || 65,
      telephone: profilTel,
      allergies: procheAllergies.trim() || undefined,
    });
    setProchePrenom('');
    setProcheNom('');
    setProcheAllergies('');
  };

  const handleAjoutAdresse = (e: FormEvent) => {
    e.preventDefault();
    const q = quartiers.find((x) => x.id === adrQuartierId) ?? quartiers[0];
    if (!adrLibelle.trim() || !adrRepere.trim()) return;
    ajouterAdresse({
      beneficiaire_id: beneficiaires[0]?.id ?? 1,
      libelle: adrLibelle.trim(),
      quartier_id: q.id,
      quartier_nom: q.nom,
      repere: adrRepere.trim(),
      telephone: profilTel,
      lat: q.lat,
      lng: q.lng,
    });
    setAdrLibelle('');
    setAdrRepere('');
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
    <div className="min-h-[82vh] bg-[#F3F5FA]">
      <div className="mx-auto grid max-w-7xl gap-6 px-4 py-6 sm:px-6 lg:grid-cols-12 lg:px-8 lg:py-8">
        {/* Sidebar patient blanche */}
        <aside className="lg:col-span-3">
          <div className="rounded-3xl border border-[#0A1633]/8 bg-white p-4 shadow-xs">
            <div className="mb-4 hidden border-b border-[#0A1633]/8 px-2 pb-4 lg:block">
              <LogoMedAssist size="sm" subtitle="ESPACE PATIENT" />
            </div>
            <nav aria-label="Navigation espace patient" className="flex gap-1.5 overflow-x-auto lg:flex-col">
              {navItems.map((item) => {
                const actif = section === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSection(item.id)}
                    className={`flex min-h-[48px] shrink-0 items-center gap-3 rounded-2xl px-4 text-sm font-semibold transition ${
                      actif
                        ? 'bg-[#2340F5]/10 text-[#2340F5]'
                        : 'text-[#0A1633]/75 hover:bg-[#F3F5FA]'
                    }`}
                  >
                    <item.icone className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>
        </aside>

        {/* Contenu principal */}
        <main className="space-y-6 lg:col-span-9">
          {/* En-tête éditorial personnalisé (Design v2 p. 12) */}
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <p className="text-sm font-medium text-[#0A1633]/55">Samedi 19 décembre · Douala</p>
              <h1 className="mt-0.5 font-editorial text-4xl text-[#0A1633] sm:text-5xl">
                Bonjour <span className="italic text-[#2340F5]">{prenomAffiche}</span>
              </h1>
            </div>
            <Link
              to="/commander"
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full bg-[#2340F5] px-6 text-sm font-semibold text-white shadow-md shadow-[#2340F5]/25 hover:bg-[#1B33CC]"
            >
              <Plus className="h-4 w-4" />
              Commander un soin
            </Link>
          </div>

          {/* SECTION ACCUEIL (Écran 05 Design v2) */}
          {section === 'accueil' && (
            <>
              {/* Grande carte de suivi en direct sur fond Nuit */}
              <div className="relative overflow-hidden rounded-[2rem] bg-[#0A1633] p-6 text-white shadow-lg sm:p-8">
                <div className="flex flex-col justify-between gap-6 md:flex-row md:items-center">
                  <div className="flex items-start gap-4">
                    <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-[#2340F5] text-lg font-bold text-white">
                      PN
                    </div>
                    <div>
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FFB547] px-3 py-1 text-xs font-bold text-[#0A1633]">
                        {friseEtapes[etapeLive]}
                      </span>
                      <h2 className="mt-2 font-editorial text-3xl sm:text-4xl">
                        {etapeLive === 3
                          ? 'Visite terminée chez Esther'
                          : 'Paul arrive chez Esther vers 7 h 40'}
                      </h2>
                      <p className="mt-1 text-sm text-white/70">
                        Injection d’insuline · Bonamoussadi · Infirmier diplômé 4,9 ★
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2.5">
                    <button
                      type="button"
                      onClick={() => setEtapeLive((e) => (e + 1) % friseEtapes.length)}
                      className="min-h-[48px] rounded-full bg-white px-5 text-sm font-semibold text-[#0A1633] transition hover:bg-[#FBF8F3]"
                    >
                      Avancer le statut
                    </button>
                    <a
                      href="tel:+237677123456"
                      className="inline-flex min-h-[48px] items-center gap-2 rounded-full border border-white/25 bg-white/10 px-5 text-sm font-semibold text-white hover:bg-white/20"
                    >
                      <Phone className="h-4 w-4" />
                      Appeler
                    </a>
                  </div>
                </div>

                {/* Frise de progression Affecté -> Terminé */}
                <div className="mt-7 grid grid-cols-4 gap-2">
                  {friseEtapes.map((label, idx) => {
                    const atteint = idx <= etapeLive;
                    return (
                      <button
                        key={label}
                        type="button"
                        onClick={() => setEtapeLive(idx)}
                        className="text-left"
                      >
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
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Plan de soins de la semaine + Journal des visites */}
              <div className="grid gap-6 xl:grid-cols-12">
                <section className="rounded-3xl border border-[#0A1633]/8 bg-white p-6 xl:col-span-7">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-lg font-bold text-[#0A1633]">
                      Plan de soins d’Esther · cette semaine
                    </h2>
                    <span className="text-xs font-semibold text-[#0A1633]/55 tabular-nums">
                      120 000 F / sem.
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
                            <span className="text-xs font-semibold text-[#0A1633]/60">{moment}</span>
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
                  <h2 className="text-lg font-bold text-[#0A1633]">Journal des visites</h2>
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

          {/* SECTION COMMANDES (US-111 : historique, annuler, reprogrammer) */}
          {section === 'commandes' && (
            <section className="space-y-4">
              {commandes.map((cmd) => {
                const badge = BADGE_STATUT_COMMANDE[cmd.statut];
                const modifiable =
                  cmd.statut !== 'terminee' && cmd.statut !== 'annulee' && cmd.statut !== 'sur_place';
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

                    {modifiable && (
                      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[#0A1633]/8 pt-4">
                        <button
                          type="button"
                          onClick={() => {
                            setReprogId(reprogId === cmd.id ? null : cmd.id);
                            setReprogDate(cmd.date_soin);
                            setReprogCreneau(cmd.creneau);
                          }}
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-[#0A1633]/15 px-4 text-xs font-semibold text-[#0A1633] hover:border-[#2340F5] hover:text-[#2340F5]"
                        >
                          <CalendarClock className="h-4 w-4" />
                          Reprogrammer
                        </button>
                        <button
                          type="button"
                          onClick={() => annulerCommande(cmd.id)}
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-[#E2513A]/25 px-4 text-xs font-semibold text-[#E2513A] hover:bg-[#E2513A]/8"
                        >
                          <XCircle className="h-4 w-4" />
                          Annuler
                        </button>
                      </div>
                    )}

                    {reprogId === cmd.id && (
                      <div className="mt-3 flex flex-wrap items-end gap-3 rounded-2xl bg-[#F3F5FA] p-4">
                        <label className="block text-xs font-semibold">
                          Nouvelle date
                          <input
                            type="date"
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
                            <option value="09:00 – 11:00">09:00 – 11:00</option>
                            <option value="11:00 – 13:00">11:00 – 13:00</option>
                            <option value="14:00 – 16:00">14:00 – 16:00</option>
                            <option value="18:00 – 20:00">18:00 – 20:00</option>
                          </select>
                        </label>
                        <button
                          type="button"
                          onClick={() => {
                            reprogrammerCommande(cmd.id, reprogDate, reprogCreneau);
                            setReprogId(null);
                          }}
                          className="min-h-[44px] rounded-full bg-[#2340F5] px-5 text-xs font-semibold text-white"
                        >
                          Valider le créneau
                        </button>
                      </div>
                    )}
                  </article>
                );
              })}
            </section>
          )}

          {/* SECTION MES PROCHES (US-104) */}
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
                        onClick={() => supprimerBeneficiaire(b.id)}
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
                  className="min-h-[48px] w-full rounded-2xl border border-[#0A1633]/15 bg-[#FBF8F3] px-4 text-base"
                />
                <input
                  value={procheNom}
                  onChange={(e) => setProcheNom(e.target.value)}
                  placeholder="Nom"
                  className="min-h-[48px] w-full rounded-2xl border border-[#0A1633]/15 bg-[#FBF8F3] px-4 text-base"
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
                    value={procheAge}
                    onChange={(e) => setProcheAge(e.target.value)}
                    placeholder="Âge"
                    className="min-h-[48px] rounded-2xl border border-[#0A1633]/15 bg-[#FBF8F3] px-4 text-base tabular-nums"
                  />
                </div>
                <input
                  value={procheAllergies}
                  onChange={(e) => setProcheAllergies(e.target.value)}
                  placeholder="Allergies connues (ex. Pénicilline)"
                  className="min-h-[48px] w-full rounded-2xl border border-[#0A1633]/15 bg-[#FBF8F3] px-4 text-base"
                />
                <button
                  type="submit"
                  className="flex min-h-[48px] w-full items-center justify-center rounded-full bg-[#2340F5] text-sm font-semibold text-white"
                >
                  Ajouter ce bénéficiaire
                </button>
              </form>
            </div>
          )}

          {/* SECTION ADRESSES */}
          {section === 'adresses' && (
            <div className="grid gap-6 lg:grid-cols-12">
              <div className="space-y-3 lg:col-span-7">
                {adresses.map((a) => (
                  <div
                    key={a.id}
                    className="rounded-3xl border border-[#0A1633]/8 bg-white p-5"
                  >
                    <div className="flex items-center gap-2">
                      <MapPin className="h-4 w-4 text-[#2340F5]" />
                      <h3 className="font-semibold text-[#0A1633]">{a.libelle}</h3>
                    </div>
                    <p className="mt-1 text-sm font-medium text-[#2340F5]">{a.quartier_nom}</p>
                    <p className="mt-1 text-sm text-[#0A1633]/70">{a.repere}</p>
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
                  className="min-h-[48px] w-full rounded-2xl border border-[#0A1633]/15 bg-[#FBF8F3] px-4 text-base"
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
                  className="min-h-[48px] w-full rounded-2xl border border-[#0A1633]/15 bg-[#FBF8F3] px-4 text-base"
                />
                <button
                  type="submit"
                  className="flex min-h-[48px] w-full items-center justify-center rounded-full bg-[#2340F5] text-sm font-semibold text-white"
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

          {/* SECTION PROFIL & DONNÉES (US-105) */}
          {section === 'profil' && (
            <div className="grid gap-6 lg:grid-cols-12">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  mettreAJourProfil({ prenom: profilPrenom, nom: profilNom, telephone: profilTel });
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
                      className="mt-1 min-h-[48px] w-full rounded-2xl border border-[#0A1633]/15 bg-[#FBF8F3] px-4 text-base"
                    />
                  </label>
                  <label className="block text-sm font-medium">
                    Nom
                    <input
                      value={profilNom}
                      onChange={(e) => setProfilNom(e.target.value)}
                      className="mt-1 min-h-[48px] w-full rounded-2xl border border-[#0A1633]/15 bg-[#FBF8F3] px-4 text-base"
                    />
                  </label>
                </div>
                <label className="block text-sm font-medium">
                  Téléphone
                  <input
                    value={profilTel}
                    onChange={(e) => setProfilTel(e.target.value)}
                    className="mt-1 min-h-[48px] w-full rounded-2xl border border-[#0A1633]/15 bg-[#FBF8F3] px-4 text-base tabular-nums"
                  />
                </label>
                <button
                  type="submit"
                  className="min-h-[48px] rounded-full bg-[#2340F5] px-6 text-sm font-semibold text-white"
                >
                  Enregistrer mes modifications
                </button>
              </form>

              <div className="space-y-4 rounded-3xl border border-[#0A1633]/8 bg-white p-6 lg:col-span-5">
                <div className="flex items-center gap-2 text-[#0F7A55]">
                  <ShieldCheck className="h-5 w-5" />
                  <h2 className="text-lg font-bold text-[#0A1633]">Confidentialité (Loi 2024/017)</h2>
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

              {/* Changer mon mot de passe (US-105) */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (mdpNouveau.length < 8) {
                    notifier('Le nouveau mot de passe doit contenir au moins 8 caractères.', 'corail');
                    return;
                  }
                  if (mdpNouveau !== mdpConfirm) {
                    notifier('Les deux mots de passe ne correspondent pas.', 'corail');
                    return;
                  }
                  setMdpActuel('');
                  setMdpNouveau('');
                  setMdpConfirm('');
                  notifier('Mot de passe modifié avec succès.', 'foret');
                }}
                className="space-y-4 rounded-3xl border border-[#0A1633]/8 bg-white p-6 lg:col-span-12"
              >
                <div className="flex items-center gap-2 text-[#2340F5]">
                  <KeyRound className="h-5 w-5" />
                  <h2 className="text-lg font-bold text-[#0A1633]">Changer mon mot de passe</h2>
                </div>
                <div className="grid gap-3 md:grid-cols-3">
                  <input
                    required
                    type="password"
                    value={mdpActuel}
                    onChange={(e) => setMdpActuel(e.target.value)}
                    placeholder="Mot de passe actuel"
                    className="min-h-[48px] rounded-2xl border border-[#0A1633]/15 bg-[#FBF8F3] px-4 text-base"
                  />
                  <input
                    required
                    minLength={8}
                    type="password"
                    value={mdpNouveau}
                    onChange={(e) => setMdpNouveau(e.target.value)}
                    placeholder="Nouveau mot de passe (8 car. min.)"
                    className="min-h-[48px] rounded-2xl border border-[#0A1633]/15 bg-[#FBF8F3] px-4 text-base"
                  />
                  <input
                    required
                    minLength={8}
                    type="password"
                    value={mdpConfirm}
                    onChange={(e) => setMdpConfirm(e.target.value)}
                    placeholder="Confirmer le nouveau mot de passe"
                    className="min-h-[48px] rounded-2xl border border-[#0A1633]/15 bg-[#FBF8F3] px-4 text-base"
                  />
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
