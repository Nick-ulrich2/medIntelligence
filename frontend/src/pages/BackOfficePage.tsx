import { AnimatePresence, motion } from 'framer-motion';
import {
  BarChart3,
  BriefcaseMedical,
  CheckCircle2,
  ClipboardList,
  FileSpreadsheet,
  LogOut,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  Plus,
  Search,
  Settings2,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Bar,
  BarChart,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { LogoMedAssist } from '../components/LogoMedAssist';
import { useAppState } from '../context/AppStateContext';
import { CA_PAR_SERVICE_7J, TENDANCE_COMMANDES_7J } from '../data/mockData';
import type { Commande, StatutCommande, StatutDevis } from '../types/medassist';
import {
  BADGE_STATUT_COMMANDE,
  BADGE_STATUT_DEVIS,
  formatFCFA,
  LIBELLE_PAIEMENT,
  lienWhatsApp,
} from '../utils/format';

type SectionBO = 'dashboard' | 'commandes' | 'devis' | 'messages' | 'soignants' | 'catalogue';

export function BackOfficePage() {
  const {
    utilisateur,
    commandes,
    soignants,
    devis,
    messagesAdmin,
    soins,
    quartiers,
    affecterSoignant,
    changerStatutCommande,
    changerStatutDevis,
    marquerMessageAdminLu,
    basculerVisibiliteSoin,
    mettreAJourPrixSoin,
    basculerQuartierDesservi,
    deconnecter,
  } = useAppState();
  const navigate = useNavigate();

  const [section, setSection] = useState<SectionBO>('dashboard');
  const [commandeSelectionnee, setCommandeSelectionnee] = useState<Commande | null>(null);
  const [soignantChoisiId, setSoignantChoisiId] = useState<number>(soignants[0]?.id ?? 1);

  // Filtres et recherches rapides pour la coordinatrice
  const [rechercheCmd, setRechercheCmd] = useState('');
  const [filtreStatutCmd, setFiltreStatutCmd] = useState<'toutes' | 'sans_soignant' | 'en_cours' | 'terminee' | 'annulee'>('toutes');
  const [rechercheSoin, setRechercheSoin] = useState('');
  const [rechercheQuartier, setRechercheQuartier] = useState('');

  useEffect(() => {
    if (!commandeSelectionnee) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCommandeSelectionnee(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [commandeSelectionnee]);

  const dateDuJour = useMemo(() => {
    const brut = new Intl.DateTimeFormat('fr-FR', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    }).format(new Date());
    return brut.charAt(0).toUpperCase() + brut.slice(1);
  }, []);

  const prenomCoordinatrice = utilisateur?.prenom ?? 'Coordinatrice';
  const quartiersActifsCount = useMemo(
    () => quartiers.filter((q) => q.desservi).length,
    [quartiers],
  );

  const commandesFiltrees = useMemo(() => {
    const q = rechercheCmd.trim().toLowerCase();
    return commandes.filter((c) => {
      if (filtreStatutCmd === 'sans_soignant' && c.statut !== 'sans_soignant' && c.statut !== 'a_confirmer') {
        return false;
      }
      if (
        filtreStatutCmd === 'en_cours' &&
        c.statut !== 'affectee' &&
        c.statut !== 'en_route' &&
        c.statut !== 'sur_place'
      ) {
        return false;
      }
      if (filtreStatutCmd === 'terminee' && c.statut !== 'terminee') return false;
      if (filtreStatutCmd === 'annulee' && c.statut !== 'annulee') return false;
      if (
        q &&
        !`${c.reference} ${c.soin_nom} ${c.beneficiaire_nom} ${c.quartier_nom}`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [commandes, rechercheCmd, filtreStatutCmd]);

  const soinsFiltres = useMemo(() => {
    const q = rechercheSoin.trim().toLowerCase();
    if (!q) return soins;
    return soins.filter((s) => `${s.nom} ${s.categorie_nom}`.toLowerCase().includes(q));
  }, [soins, rechercheSoin]);

  const quartiersFiltres = useMemo(() => {
    const q = rechercheQuartier.trim().toLowerCase();
    if (!q) return quartiers;
    return quartiers.filter((x) => x.nom.toLowerCase().includes(q));
  }, [quartiers, rechercheQuartier]);

  const sansSoignantCount = useMemo(
    () => commandes.filter((c) => c.statut === 'sans_soignant').length,
    [commandes],
  );
  const devisNouveauxCount = useMemo(
    () => devis.filter((d) => d.statut === 'nouvelle').length,
    [devis],
  );
  const messagesNonLusCount = useMemo(
    () => messagesAdmin.filter((m) => !m.lu).length,
    [messagesAdmin],
  );
  const chiffreAffaires7j = useMemo(
    () => 612500 + commandes.reduce((acc, c) => acc + (c.id > 105 ? c.montant_total : 0), 0),
    [commandes],
  );

  const soignantChoisi =
    soignants.find((s) => s.id === soignantChoisiId) ?? soignants[0];

  const ouvrirAffectation = (cmd: Commande) => {
    setCommandeSelectionnee(cmd);
    setSoignantChoisiId(soignants[0]?.id ?? 1);
  };

  const confirmerAffectation = () => {
    if (!commandeSelectionnee || !soignantChoisi) return;
    affecterSoignant(commandeSelectionnee.id, soignantChoisi.id);
    setCommandeSelectionnee(null);
  };

  const navItems: { id: SectionBO; label: string; icone: typeof BarChart3; badge?: number }[] = [
    { id: 'dashboard', label: 'Tableau de bord', icone: BarChart3 },
    { id: 'commandes', label: 'Commandes', icone: ClipboardList, badge: sansSoignantCount },
    { id: 'devis', label: 'Devis', icone: FileSpreadsheet, badge: devisNouveauxCount },
    { id: 'messages', label: 'Messages', icone: Mail, badge: messagesNonLusCount },
    { id: 'soignants', label: 'Soignants', icone: BriefcaseMedical, badge: soignants.length },
    { id: 'catalogue', label: 'Catalogue & quartiers', icone: Settings2 },
  ];

  return (
    <div className="min-h-[85vh] overflow-x-hidden bg-[#F3F5FA]">
      <div className="mx-auto grid max-w-[1440px] lg:grid-cols-12">
        {/* Sidebar sombre Nuit (Écran 06 Design v2) */}
        <aside className="min-w-0 bg-[#0A1633] p-5 text-white lg:col-span-3 lg:min-h-[85vh] xl:col-span-2">
          <div className="mb-6 hidden lg:block">
            <LogoMedAssist dark size="sm" subtitle="BACK-OFFICE" />
          </div>

          <nav aria-label="Navigation back-office" className="flex gap-2 overflow-x-auto lg:flex-col">
            {navItems.map((item) => {
              const actif = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSection(item.id)}
                  className={`flex min-h-[48px] shrink-0 items-center justify-between gap-2 rounded-2xl px-4 text-sm font-semibold transition ${
                    actif
                      ? 'bg-[#2340F5] text-white'
                      : 'text-white/70 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <span className="inline-flex items-center gap-2.5">
                    <item.icone className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </span>
                  {item.badge !== undefined && item.badge > 0 && (
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-bold tabular-nums ${
                        actif ? 'bg-white/20 text-white' : 'bg-[#2340F5] text-white'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="mt-6 border-t border-white/12 pt-4">
            <button
              type="button"
              onClick={() => {
                deconnecter();
                navigate('/');
              }}
              className="flex min-h-[44px] w-full items-center gap-2.5 rounded-2xl px-4 text-sm font-semibold text-[#FFB547] transition hover:bg-white/10"
            >
              <LogOut className="h-4 w-4 shrink-0" />
              <span>Se déconnecter</span>
            </button>
          </div>
        </aside>

        {/* Zone principale Brume */}
        <main className="min-w-0 space-y-6 p-4 sm:p-6 lg:col-span-9 lg:p-8 xl:col-span-10">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <p className="text-sm font-medium text-[#0A1633]/55">
                {dateDuJour} · Coordination Douala
              </p>
              <h1 className="mt-0.5 font-editorial text-4xl text-[#0A1633] sm:text-5xl">
                Bonjour <span className="italic text-[#2340F5]">{prenomCoordinatrice}</span>
              </h1>
            </div>
            <Link
              to="/commander"
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full bg-[#2340F5] px-5 text-sm font-semibold text-white shadow-md shadow-[#2340F5]/25 hover:bg-[#1B33CC]"
            >
              <Plus className="h-4 w-4" />
              Nouvelle commande
            </Link>
          </div>

          {/* TABLEAU DE BORD (Écran 06 Design v2) */}
          {section === 'dashboard' && (
            <>
              {/* 4 KPI cards avec courbes fines */}
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <div className="rounded-3xl border border-[#0A1633]/8 bg-white p-5">
                  <div className="flex items-center justify-between text-xs font-medium text-[#0A1633]/60">
                    <span>Commandes · 7 j</span>
                    <span className="rounded-full bg-[#0F7A55]/12 px-2 py-0.5 font-bold text-[#0F7A55]">
                      +12 %
                    </span>
                  </div>
                  <p className="mt-2 text-3xl font-bold text-[#0A1633] tabular-nums">
                    {42 + commandes.length}
                  </p>
                  <div className="mt-2 h-10">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={TENDANCE_COMMANDES_7J}>
                        <Line
                          type="monotone"
                          dataKey="commandes"
                          stroke="#2340F5"
                          strokeWidth={2.2}
                          dot={false}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="rounded-3xl border border-[#0A1633]/8 bg-white p-5">
                  <div className="flex items-center justify-between text-xs font-medium text-[#0A1633]/60">
                    <span>Chiffre d’affaires · 7 j</span>
                    <span className="rounded-full bg-[#0F7A55]/12 px-2 py-0.5 font-bold text-[#0F7A55]">
                      +18 %
                    </span>
                  </div>
                  <p className="mt-2 text-3xl font-bold text-[#0A1633] tabular-nums">
                    {formatFCFA(chiffreAffaires7j)}
                  </p>
                  <div className="mt-2 h-10">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={TENDANCE_COMMANDES_7J}>
                        <Line
                          type="monotone"
                          dataKey="ca"
                          stroke="#0F7A55"
                          strokeWidth={2.2}
                          dot={false}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="rounded-3xl border border-[#0A1633]/8 bg-white p-5">
                  <div className="flex items-center justify-between text-xs font-medium text-[#0A1633]/60">
                    <span>Devis gagnés</span>
                    <span className="rounded-full bg-[#2340F5]/10 px-2 py-0.5 font-bold text-[#2340F5]">
                      {devis.length} actifs
                    </span>
                  </div>
                  <p className="mt-2 text-3xl font-bold text-[#0A1633] tabular-nums">
                    {devis.filter((d) => d.statut === 'gagnee').length}
                    <span className="text-lg font-medium text-[#0A1633]/45">/{devis.length}</span>
                  </p>
                  <p className="mt-3 text-xs text-[#0A1633]/60">
                    {devisNouveauxCount} nouvelle(s) demande(s) à chiffrer
                  </p>
                </div>

                <div className="rounded-3xl border border-[#0A1633]/8 bg-white p-5">
                  <div className="flex items-center justify-between text-xs font-medium text-[#0A1633]/60">
                    <span>Note des familles</span>
                    <span className="rounded-full bg-[#FFB547]/25 px-2 py-0.5 font-bold text-[#8A5600]">
                      212 avis
                    </span>
                  </div>
                  <p className="mt-2 flex items-center gap-1.5 text-3xl font-bold text-[#0A1633] tabular-nums">
                    4,8<span className="text-lg font-medium text-[#0A1633]/45">/5</span>
                    <Star className="h-5 w-5 fill-[#FFB547] text-[#FFB547]" />
                  </p>
                  <p className="mt-3 text-xs text-[#0A1633]/60 tabular-nums">
                    Douala · {quartiersActifsCount} quartiers actifs
                  </p>
                </div>
              </div>

              {/* Tableau "À traiter maintenant" + CA par service */}
              <div className="grid gap-6 xl:grid-cols-12">
                <section className="rounded-3xl border border-[#0A1633]/8 bg-white p-6 xl:col-span-8">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-lg font-bold text-[#0A1633]">À traiter maintenant</h2>
                    {sansSoignantCount > 0 && (
                      <span className="pulse-corail rounded-full bg-[#E2513A]/15 px-3 py-1 text-xs font-bold text-[#B9321E] tabular-nums">
                        {sansSoignantCount} sans soignant
                      </span>
                    )}
                  </div>

                  <div className="mt-4 overflow-x-auto">
                    <table className="w-full min-w-[560px] text-left text-sm">
                      <thead>
                        <tr className="border-b border-[#0A1633]/8 text-xs font-semibold tracking-wider text-[#0A1633]/50 uppercase">
                          <th className="py-3 pr-3">Quand</th>
                          <th className="py-3 pr-3">Commande</th>
                          <th className="py-3 pr-3">Quartier</th>
                          <th className="py-3 pr-3">Statut</th>
                          <th className="py-3 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#0A1633]/6">
                        {commandes.map((cmd) => {
                          const badge = BADGE_STATUT_COMMANDE[cmd.statut];
                          return (
                            <tr key={cmd.id} className="hover:bg-[#F3F5FA]/60">
                              <td className="py-3.5 pr-3 whitespace-nowrap font-medium text-[#0A1633] tabular-nums">
                                {cmd.creneau}
                                <span className="block text-xs text-[#0A1633]/50">
                                  {cmd.date_soin}
                                </span>
                              </td>
                              <td className="py-3.5 pr-3">
                                <p className="font-semibold text-[#0A1633]">
                                  {cmd.soin_nom} · {cmd.beneficiaire_nom}
                                </p>
                                <span className="text-xs text-[#0A1633]/50 tabular-nums">
                                  {cmd.reference} · {formatFCFA(cmd.montant_total)}
                                </span>
                              </td>
                              <td className="py-3.5 pr-3 text-[#0A1633]/75">{cmd.quartier_nom}</td>
                              <td className="py-3.5 pr-3">
                                <span
                                  className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${badge.bg} ${badge.text} ${
                                    badge.pulse ? 'pulse-corail' : ''
                                  }`}
                                >
                                  {cmd.statut === 'affectee' && cmd.soignant_nom
                                    ? `Affectée · ${cmd.soignant_nom.split(' ')[0]}`
                                    : badge.label}
                                </span>
                              </td>
                              <td className="py-3.5 text-right">
                                {cmd.statut === 'sans_soignant' || cmd.statut === 'a_confirmer' ? (
                                  <button
                                    type="button"
                                    onClick={() => ouvrirAffectation(cmd)}
                                    className="min-h-[40px] rounded-full bg-[#2340F5]/10 px-4 text-xs font-bold text-[#2340F5] transition hover:bg-[#2340F5] hover:text-white"
                                  >
                                    Affecter
                                  </button>
                                ) : (
                                  <span className="text-xs text-[#0A1633]/45">—</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </section>

                <section className="rounded-3xl border border-[#0A1633]/8 bg-white p-6 xl:col-span-4">
                  <h2 className="text-lg font-bold text-[#0A1633]">Chiffre d’affaires par service</h2>
                  <div className="mt-4 h-52">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={CA_PAR_SERVICE_7J} layout="vertical" margin={{ left: 0, right: 12 }}>
                        <XAxis type="number" hide />
                        <YAxis
                          type="category"
                          dataKey="service"
                          width={118}
                          tick={{ fontSize: 12, fill: '#0A1633' }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <Tooltip formatter={(val: number) => formatFCFA(val)} />
                        <Bar dataKey="montant" fill="#2340F5" radius={[0, 8, 8, 0]} barSize={16} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="mt-2 space-y-2 border-t border-[#0A1633]/8 pt-3 text-sm">
                    {CA_PAR_SERVICE_7J.map((row) => (
                      <div key={row.service} className="flex justify-between">
                        <span className="text-[#0A1633]/70">{row.service}</span>
                        <strong className="font-semibold text-[#0A1633] tabular-nums">
                          {formatFCFA(row.montant)}
                        </strong>
                      </div>
                    ))}
                  </div>
                </section>
              </div>
            </>
          )}

          {/* SECTION COMMANDES COMPLÈTES (avec recherche et filtres) */}
          {section === 'commandes' && (
            <section className="rounded-3xl border border-[#0A1633]/8 bg-white p-6">
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <h2 className="text-lg font-bold text-[#0A1633]">
                  Toutes les commandes ({commandesFiltrees.length}/{commandes.length})
                </h2>
                <div className="relative w-full sm:w-72">
                  <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#0A1633]/45" />
                  <input
                    type="search"
                    value={rechercheCmd}
                    onChange={(e) => setRechercheCmd(e.target.value)}
                    placeholder="Référence, patient, quartier…"
                    className="min-h-[42px] w-full rounded-full border border-[#0A1633]/12 bg-[#FBF8F3] py-1.5 pr-4 pl-10 text-sm text-[#0A1633] placeholder:text-[#0A1633]/45"
                  />
                </div>
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                {(
                  [
                    { id: 'toutes', label: 'Toutes' },
                    { id: 'sans_soignant', label: 'À affecter' },
                    { id: 'en_cours', label: 'En cours' },
                    { id: 'terminee', label: 'Terminées' },
                    { id: 'annulee', label: 'Annulées' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setFiltreStatutCmd(f.id)}
                    className={`min-h-[38px] rounded-full px-4 text-xs font-semibold transition ${
                      filtreStatutCmd === f.id
                        ? 'bg-[#0A1633] text-white'
                        : 'bg-[#F3F5FA] text-[#0A1633]/75 hover:bg-[#0A1633]/10'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <div className="mt-4 space-y-3">
                {commandesFiltrees.length === 0 ? (
                  <p className="rounded-2xl bg-[#FBF8F3] p-6 text-center text-sm text-[#0A1633]/60">
                    Aucune commande ne correspond à ce filtre.
                  </p>
                ) : (
                  commandesFiltrees.map((cmd) => (
                    <div
                      key={cmd.id}
                      className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#0A1633]/8 bg-[#FBF8F3] p-4"
                    >
                      <div>
                        <p className="font-semibold text-[#0A1633]">
                          {cmd.reference} · {cmd.soin_nom} ({cmd.beneficiaire_nom})
                        </p>
                        <p className="text-xs text-[#0A1633]/65 tabular-nums">
                          {cmd.date_soin} · {cmd.creneau} · {cmd.quartier_nom} ·{' '}
                          {formatFCFA(cmd.montant_total)} ({LIBELLE_PAIEMENT[cmd.moyen_paiement]})
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          aria-label={`Statut commande ${cmd.reference}`}
                          value={cmd.statut}
                          onChange={(e) =>
                            changerStatutCommande(cmd.id, e.target.value as StatutCommande)
                          }
                          className="min-h-[42px] rounded-full border border-[#0A1633]/15 bg-white px-3 text-xs font-semibold"
                        >
                          <option value="sans_soignant">Sans soignant</option>
                          <option value="a_confirmer">À confirmer</option>
                          <option value="affectee">Affectée</option>
                          <option value="en_route">En route</option>
                          <option value="sur_place">Sur place</option>
                          <option value="terminee">Terminée</option>
                          <option value="annulee">Annulée</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => ouvrirAffectation(cmd)}
                          className="min-h-[42px] rounded-full bg-[#2340F5] px-4 text-xs font-semibold text-white hover:bg-[#1B33CC]"
                        >
                          Affecter soignant
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </section>
          )}

          {/* SECTION DEVIS ENTREPRISES */}
          {section === 'devis' && (
            <section className="rounded-3xl border border-[#0A1633]/8 bg-white p-6">
              <h2 className="text-lg font-bold text-[#0A1633]">
                Demandes de devis entreprises & événements ({devis.length})
              </h2>
              <div className="mt-4 space-y-4">
                {devis.map((d) => {
                  const badge = BADGE_STATUT_DEVIS[d.statut];
                  return (
                    <article
                      key={d.id}
                      className="rounded-2xl border border-[#0A1633]/8 bg-[#FBF8F3] p-5"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-bold text-[#0A1633]/55 tabular-nums">
                              {d.reference}
                            </span>
                            <span
                              className={`rounded-full px-3 py-0.5 text-xs font-semibold ${badge.bg} ${badge.text}`}
                            >
                              {badge.label}
                            </span>
                            <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-medium text-[#0A1633]/70">
                              {d.type_demande === 'couverture_evenement'
                                ? 'Couverture événement'
                                : 'Médecine du travail'}
                            </span>
                          </div>
                          <h3 className="mt-1.5 text-lg font-semibold text-[#0A1633]">
                            {d.organisation} · {d.contact_nom}
                          </h3>
                          <p className="mt-1 text-sm text-[#0A1633]/70">
                            {d.date_souhaitee} · {d.lieu} ·{' '}
                            <strong className="tabular-nums">{d.nombre_personnes}</strong> personnes
                          </p>
                          <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#0A1633]/60 tabular-nums">
                            <span>{d.contact_email}</span>
                            <span>{d.contact_telephone}</span>
                          </p>
                          <p className="mt-1.5 text-sm text-[#0A1633]/80">{d.description}</p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <a
                            href={lienWhatsApp(
                              `Bonjour ${d.contact_nom}, suite à votre demande de devis MedAssist+ (${d.reference} pour ${d.organisation}) : `,
                            )}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[#0F7A55] px-4 text-xs font-semibold text-white hover:bg-[#0C6546]"
                          >
                            <MessageCircle className="h-3.5 w-3.5" />
                            WhatsApp
                          </a>
                          <select
                            aria-label={`Statut devis ${d.reference}`}
                            value={d.statut}
                            onChange={(e) => changerStatutDevis(d.id, e.target.value as StatutDevis)}
                            className="min-h-[44px] rounded-full border border-[#0A1633]/15 bg-white px-4 text-xs font-semibold"
                          >
                            <option value="nouvelle">Nouvelle</option>
                            <option value="devis_envoye">Devis envoyé</option>
                            <option value="gagnee">Gagnée</option>
                            <option value="perdue">Perdue</option>
                          </select>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          )}

          {/* SECTION SOIGNANTS */}
          {section === 'soignants' && (
            <section className="grid gap-4 sm:grid-cols-2">
              {soignants.map((s) => (
                <div
                  key={s.id}
                  className="flex items-start justify-between gap-4 rounded-3xl border border-[#0A1633]/8 bg-white p-5"
                >
                  <div className="flex items-start gap-3.5">
                    <span
                      className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-sm font-bold text-white"
                      style={{ backgroundColor: s.avatar_couleur }}
                    >
                      {s.avatar_initiales}
                    </span>
                    <div>
                      <h3 className="font-semibold text-[#0A1633]">
                        {s.prenom} {s.nom}
                      </h3>
                      <p className="text-xs text-[#0A1633]/65">{s.metier_libelle}</p>
                      <p className="mt-1.5 text-xs font-medium text-[#0F7A55] tabular-nums">
                        ★ {s.note} ({s.visites} visites) · {s.quartier_base} · {s.disponibilite}
                      </p>
                    </div>
                  </div>
                  <a
                    href={lienWhatsApp(`Bonjour ${s.prenom}, ici la coordination MedAssist+.`)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[#0F7A55]/12 px-3.5 text-xs font-semibold text-[#0F7A55]"
                  >
                    <MessageCircle className="h-4 w-4" />
                    WhatsApp
                  </a>
                </div>
              ))}
            </section>
          )}

          {/* SECTION CATALOGUE, TARIFS & QUARTIERS (avec recherches rapides) */}
          {section === 'catalogue' && (
            <div className="grid gap-6 xl:grid-cols-12">
              <section className="rounded-3xl border border-[#0A1633]/8 bg-white p-6 xl:col-span-7">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-lg font-bold text-[#0A1633]">
                    Catalogue & tarifs ({soinsFiltres.length}/{soins.length})
                  </h2>
                  <div className="relative w-full sm:w-56">
                    <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#0A1633]/45" />
                    <input
                      type="search"
                      value={rechercheSoin}
                      onChange={(e) => setRechercheSoin(e.target.value)}
                      placeholder="Filtrer un soin…"
                      className="min-h-[38px] w-full rounded-full border border-[#0A1633]/12 bg-[#FBF8F3] py-1 pr-3 pl-9 text-xs text-[#0A1633]"
                    />
                  </div>
                </div>
                <div className="mt-4 max-h-[520px] space-y-2.5 overflow-y-auto pr-1">
                  {soinsFiltres.map((s) => (
                    <div
                      key={s.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#FBF8F3] px-4 py-3 text-sm"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold text-[#0A1633]">{s.nom}</p>
                        <p className="text-xs text-[#0A1633]/55">{s.categorie_nom}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          step={500}
                          value={s.prix}
                          onChange={(e) => mettreAJourPrixSoin(s.id, Number(e.target.value) || 0)}
                          aria-label={`Prix de ${s.nom}`}
                          className="w-24 rounded-xl border border-[#0A1633]/15 bg-white px-2.5 py-1.5 text-right text-sm font-bold tabular-nums"
                        />
                        <button
                          type="button"
                          onClick={() => basculerVisibiliteSoin(s.id)}
                          className={`min-h-[38px] rounded-full px-3 text-xs font-bold ${
                            s.visible
                              ? 'bg-[#0F7A55]/15 text-[#0F7A55]'
                              : 'bg-slate-200 text-slate-600'
                          }`}
                        >
                          {s.visible ? 'Visible' : 'Masqué'}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              <section className="rounded-3xl border border-[#0A1633]/8 bg-white p-6 xl:col-span-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-lg font-bold text-[#0A1633]">
                    Quartiers ({quartiersActifsCount}/{quartiers.length} actifs)
                  </h2>
                  <div className="relative w-full sm:w-44">
                    <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#0A1633]/45" />
                    <input
                      type="search"
                      value={rechercheQuartier}
                      onChange={(e) => setRechercheQuartier(e.target.value)}
                      placeholder="Quartier…"
                      className="min-h-[38px] w-full rounded-full border border-[#0A1633]/12 bg-[#FBF8F3] py-1 pr-3 pl-9 text-xs text-[#0A1633]"
                    />
                  </div>
                </div>
                <div className="mt-4 max-h-[520px] space-y-2 overflow-y-auto pr-1">
                  {quartiersFiltres.map((q) => (
                    <div
                      key={q.id}
                      className="flex items-center justify-between rounded-2xl bg-[#FBF8F3] px-4 py-2.5 text-sm"
                    >
                      <span className="inline-flex items-center gap-2 font-medium text-[#0A1633]">
                        <MapPin className="h-3.5 w-3.5 text-[#2340F5]" />
                        {q.nom}
                      </span>
                      <button
                        type="button"
                        onClick={() => basculerQuartierDesservi(q.id)}
                        className={`min-h-[36px] rounded-full px-3 text-xs font-bold ${
                          q.desservi
                            ? 'bg-[#2340F5] text-white'
                            : 'border border-[#0A1633]/15 bg-white text-[#0A1633]/65'
                        }`}
                      >
                        {q.desservi ? 'Desservi' : 'Hors zone'}
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          )}

          {/* MESSAGES DES PATIENTS & VISITEURS */}
          {section === 'messages' && (
            <div className="space-y-6">
              <div>
                <h1 className="font-editorial text-4xl text-[#0A1633]">
                  Messages <span className="italic text-[#2340F5]">reçus</span>
                </h1>
                <p className="mt-1 text-sm text-[#0A1633]/65">
                  Demandes envoyées depuis le bouton « Demander à l’administrateur » du catalogue.
                </p>
              </div>

              {messagesAdmin.length === 0 ? (
                <div className="rounded-3xl border border-[#0A1633]/10 bg-white p-10 text-center text-sm text-[#0A1633]/65">
                  Aucun message reçu pour le moment.
                </div>
              ) : (
                <div className="space-y-4">
                  {messagesAdmin.map((msg) => (
                    <article
                      key={msg.id}
                      className={`rounded-3xl border bg-white p-6 shadow-2xs transition ${
                        msg.lu ? 'border-[#0A1633]/10' : 'border-[#2340F5]/40 ring-1 ring-[#2340F5]/15'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-lg font-bold text-[#0A1633]">{msg.sujet}</span>
                            {!msg.lu ? (
                              <span className="rounded-full bg-[#2340F5] px-2.5 py-0.5 text-xs font-bold text-white">
                                Nouveau
                              </span>
                            ) : (
                              <span className="rounded-full bg-[#0F7A55]/12 px-2.5 py-0.5 text-xs font-semibold text-[#0F7A55]">
                                Traité
                              </span>
                            )}
                          </div>
                          <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#0A1633]/65">
                            <strong className="font-semibold text-[#0A1633]">{msg.nom}</strong>
                            <span className="inline-flex items-center gap-1 tabular-nums">
                              <Phone className="h-3.5 w-3.5 text-[#2340F5]" />
                              {msg.telephone}
                            </span>
                            {msg.email && <span>{msg.email}</span>}
                            <span className="tabular-nums">
                              {new Date(msg.cree_le).toLocaleString('fr-FR', {
                                day: '2-digit',
                                month: 'short',
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <a
                            href={lienWhatsApp(
                              `Bonjour ${msg.nom}, suite à votre demande MedAssist+ (« ${msg.sujet} ») : `,
                            )}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-[#0F7A55] px-4 text-xs font-semibold text-white transition hover:bg-[#0C6546]"
                          >
                            <MessageCircle className="h-3.5 w-3.5" />
                            Répondre WhatsApp
                          </a>
                          {!msg.lu && (
                            <button
                              type="button"
                              onClick={() => marquerMessageAdminLu(msg.id)}
                              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-[#0A1633]/15 bg-[#FBF8F3] px-4 text-xs font-semibold text-[#0A1633] transition hover:bg-[#0A1633]/8"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5 text-[#0F7A55]" />
                              Marquer traité
                            </button>
                          )}
                        </div>
                      </div>

                      <p className="mt-4 rounded-2xl bg-[#FBF8F3] p-4 text-sm leading-relaxed text-[#0A1633]/85">
                        {msg.message}
                      </p>
                    </article>
                  ))}
                </div>
              )}
            </div>
          )}
        </main>
      </div>

      {/* PANNEAU LATÉRAL COULISSANT D'AFFECTATION (Écran 06 Design v2 : x: 100% -> 0) */}
      <AnimatePresence>
        {commandeSelectionnee && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setCommandeSelectionnee(null)}
              className="fixed inset-0 z-40 bg-[#0A1633]/40 backdrop-blur-[2px]"
            />
            <motion.aside
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
              aria-label="Affecter un soignant"
              className="fixed top-0 right-0 bottom-0 z-50 flex w-full max-w-md flex-col justify-between bg-white p-6 shadow-2xl"
            >
              <div className="overflow-y-auto pr-1">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <span className="text-xs font-bold text-[#0A1633]/50 tabular-nums">
                      {commandeSelectionnee.reference}
                    </span>
                    <h2 className="mt-1 font-editorial text-3xl text-[#0A1633]">
                      {commandeSelectionnee.soin_nom} · {commandeSelectionnee.beneficiaire_nom}
                    </h2>
                  </div>
                  <button
                    type="button"
                    aria-label="Fermer le panneau"
                    onClick={() => setCommandeSelectionnee(null)}
                    className="flex h-10 w-10 items-center justify-center rounded-full bg-[#F3F5FA] text-[#0A1633]"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>

                <div className="mt-4 space-y-1.5 rounded-2xl bg-[#F3F5FA] p-4 text-xs text-[#0A1633]/75">
                  <p className="tabular-nums">
                    <strong>Date :</strong> {commandeSelectionnee.date_soin} ·{' '}
                    {commandeSelectionnee.creneau}
                  </p>
                  <p>
                    <strong>Lieu :</strong> {commandeSelectionnee.quartier_nom} —{' '}
                    {commandeSelectionnee.repere}
                  </p>
                  <p className="tabular-nums">
                    <strong>Montant :</strong> {formatFCFA(commandeSelectionnee.montant_total)} ·{' '}
                    {LIBELLE_PAIEMENT[commandeSelectionnee.moyen_paiement]}
                  </p>
                </div>

                <div className="mt-6 flex items-center justify-between">
                  <h3 className="text-sm font-bold text-[#0A1633]">Soignants proposés</h3>
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#2340F5]/10 px-2.5 py-1 text-xs font-bold text-[#2340F5]">
                    <Sparkles className="h-3.5 w-3.5" />
                    Matching
                  </span>
                </div>

                <div className="mt-3 space-y-3">
                  {soignants.map((s) => {
                    const choisi = s.id === soignantChoisiId;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setSoignantChoisiId(s.id)}
                        className={`w-full rounded-2xl border p-4 text-left transition ${
                          choisi
                            ? 'border-[#2340F5] bg-[#2340F5]/5 shadow-xs'
                            : 'border-[#0A1633]/10 bg-white hover:border-[#0A1633]/25'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3">
                            <span
                              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
                              style={{ backgroundColor: s.avatar_couleur }}
                            >
                              {s.avatar_initiales}
                            </span>
                            <div>
                              <p className="font-semibold text-[#0A1633]">
                                {s.prenom} {s.nom}
                              </p>
                              <p className="text-xs text-[#0A1633]/60 tabular-nums">
                                {s.metier_libelle} · {s.distance_km} km · {s.disponibilite}
                              </p>
                            </div>
                          </div>
                          <span className="text-xl font-bold text-[#2340F5] tabular-nums">
                            {s.score_matching}
                          </span>
                        </div>

                        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-[#0A1633]/10">
                          <motion.div
                            initial={{ width: 0 }}
                            animate={{ width: `${s.score_matching}%` }}
                            transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
                            className="h-full rounded-full bg-[#2340F5]"
                          />
                        </div>
                      </button>
                    );
                  })}
                </div>

                <p className="mt-3 text-xs text-[#0A1633]/55">
                  Score = compétence, distance, disponibilité, avis. Vous décidez toujours.
                </p>
              </div>

              <div className="mt-6 flex items-center gap-3 border-t border-[#0A1633]/10 pt-4">
                <a
                  href={lienWhatsApp(
                    `Bonjour ${soignantChoisi.prenom}, mission MedAssist+ : ${commandeSelectionnee.soin_nom} à ${commandeSelectionnee.quartier_nom} (${commandeSelectionnee.creneau}).`,
                  )}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full border border-[#0A1633]/15 px-4 text-sm font-semibold text-[#0A1633]"
                >
                  <MessageCircle className="h-4 w-4 text-[#0F7A55]" />
                  Prévenir
                </a>
                <button
                  type="button"
                  onClick={confirmerAffectation}
                  className="flex min-h-[48px] flex-1 items-center justify-center rounded-full bg-[#2340F5] px-5 text-sm font-semibold text-white shadow-md shadow-[#2340F5]/25 hover:bg-[#1B33CC]"
                >
                  Affecter {soignantChoisi.prenom}
                </button>
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
