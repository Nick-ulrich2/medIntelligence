import { ArrowRight, Clock, FileText, MapPin, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAppState } from '../context/AppStateContext';
import type { MetierIntervenant } from '../types/medassist';
import { formatDuree, formatFCFA, LIBELLE_METIER } from '../utils/format';

export function CataloguePage() {
  const { categories, soins, quartiers } = useAppState();
  const [recherche, setRecherche] = useState('');
  const [categorieId, setCategorieId] = useState<number | 'toutes'>('toutes');
  const [metier, setMetier] = useState<MetierIntervenant | 'tous'>('tous');

  const soinsFiltres = useMemo(() => {
    const q = recherche.trim().toLowerCase();
    return soins.filter((s) => {
      if (!s.visible) return false;
      if (categorieId !== 'toutes' && s.categorie_id !== categorieId) return false;
      if (metier !== 'tous' && s.intervenant !== metier) return false;
      if (q && !`${s.nom} ${s.description} ${s.categorie_nom}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [soins, recherche, categorieId, metier]);

  const quartiersDesservis = quartiers.filter((q) => q.desservi);

  return (
    <div className="bg-ivoire-dots py-10 sm:py-14">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-3xl">
          <p className="text-xs font-bold tracking-[0.16em] text-[#2340F5] uppercase">
            TARIFS TRANSPARENTS EN FCFA
          </p>
          <h1 className="mt-2 font-editorial text-4xl text-[#0A1633] sm:text-6xl">
            Soins à domicile <span className="italic text-[#2340F5]">et tarifs</span>
          </h1>
          <p className="mt-3 text-base text-[#0A1633]/75 sm:text-lg">
            Tous les prix sont affichés avant de commander. Paiement par MTN MoMo, Orange Money,
            carte ou directement à la visite.
          </p>
        </div>

        {/* Barre de recherche et filtres */}
        <div className="mt-8 space-y-4 rounded-3xl border border-[#0A1633]/10 bg-white p-5 shadow-xs">
          <div className="grid gap-4 md:grid-cols-12">
            <label className="relative md:col-span-7">
              <span className="sr-only">Rechercher un soin</span>
              <Search className="pointer-events-none absolute top-1/2 left-4 h-5 w-5 -translate-y-1/2 text-[#0A1633]/45" />
              <input
                type="search"
                value={recherche}
                onChange={(e) => setRecherche(e.target.value)}
                placeholder="Rechercher : injection, pansement, kiné, garde de nuit…"
                className="min-h-[48px] w-full rounded-2xl border border-[#0A1633]/15 bg-[#FBF8F3] py-2.5 pr-4 pl-12 text-base text-[#0A1633] placeholder:text-[#0A1633]/45"
              />
            </label>

            <div className="md:col-span-5">
              <select
                aria-label="Filtrer par professionnel"
                value={metier}
                onChange={(e) => setMetier(e.target.value as MetierIntervenant | 'tous')}
                className="min-h-[48px] w-full rounded-2xl border border-[#0A1633]/15 bg-[#FBF8F3] px-4 text-base text-[#0A1633]"
              >
                <option value="tous">Tous les professionnels</option>
                {(Object.keys(LIBELLE_METIER) as MetierIntervenant[]).map((m) => (
                  <option key={m} value={m}>
                    {LIBELLE_METIER[m]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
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
          </div>
        </div>

        {/* Liste des soins */}
        {soinsFiltres.length === 0 ? (
          <div className="mt-10 rounded-3xl border border-[#0A1633]/10 bg-white p-10 text-center">
            <p className="text-lg font-semibold text-[#0A1633]">Aucun soin ne correspond à votre recherche.</p>
            <button
              type="button"
              onClick={() => {
                setRecherche('');
                setCategorieId('toutes');
                setMetier('tous');
              }}
              className="mt-4 inline-flex min-h-[48px] items-center rounded-full bg-[#2340F5] px-6 text-sm font-semibold text-white"
            >
              Réinitialiser les filtres
            </button>
          </div>
        ) : (
          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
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

                  <div className="mt-3 flex flex-wrap gap-2">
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
                </div>

                <div className="mt-6 flex items-center justify-between border-t border-[#0A1633]/8 pt-4">
                  <div>
                    <p className="text-xl font-bold text-[#0A1633] tabular-nums">
                      {formatFCFA(soin.prix)}
                    </p>
                    <p className="text-xs text-[#0A1633]/55">
                      {soin.nombre_visites > 1
                        ? `Forfait ${soin.nombre_visites} visites`
                        : 'Par visite · hors frais de zone'}
                    </p>
                  </div>
                  <Link
                    to={`/commander?soin=${soin.slug}`}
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

        {/* Encart quartiers desservis */}
        <section className="mt-14 rounded-3xl border border-[#0A1633]/10 bg-white p-6 sm:p-8">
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
      </div>
    </div>
  );
}
