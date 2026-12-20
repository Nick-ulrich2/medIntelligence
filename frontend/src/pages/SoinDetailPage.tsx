import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  Clock,
  FileText,
  MapPin,
  MessageCircle,
  PhoneCall,
  ShieldCheck,
  Stethoscope,
} from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAppState } from '../context/AppStateContext';
import { formatDuree, formatFCFA, LIBELLE_METIER, lienWhatsApp } from '../utils/format';

export function SoinDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const { soins, quartiers } = useAppState();
  const [quartierId, setQuartierId] = useState<string>('');

  const soin = soins.find((s) => s.slug === slug && s.visible);
  const quartiersDesservis = quartiers.filter((q) => q.desservi);
  const quartierChoisi = quartiersDesservis.find((q) => String(q.id) === quartierId);

  if (!soin) {
    return (
      <div className="bg-ivoire-dots flex min-h-[65vh] items-center justify-center px-4 py-16">
        <div className="max-w-md text-center">
          <h1 className="font-editorial text-4xl text-[#0A1633]">Soin introuvable</h1>
          <p className="mt-2 text-base text-[#0A1633]/70">
            Ce soin n’est pas disponible dans le catalogue actuel.
          </p>
          <Link
            to="/soins"
            className="mt-6 inline-flex min-h-[48px] items-center gap-2 rounded-full bg-[#2340F5] px-6 text-sm font-semibold text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            Voir tous les soins
          </Link>
        </div>
      </div>
    );
  }

  const autresSoins = soins
    .filter((s) => s.visible && s.categorie_id === soin.categorie_id && s.id !== soin.id)
    .slice(0, 3);

  const prixAffiche = quartierChoisi ? soin.prix + quartierChoisi.frais_deplacement : soin.prix;

  return (
    <div className="bg-ivoire-dots py-10 sm:py-16">
      <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
        <Link
          to="/soins"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#2340F5] hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          Retour au catalogue des soins
        </Link>

        <div className="mt-6 grid gap-8 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-7">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#2340F5]/10 px-3.5 py-1 text-xs font-bold text-[#2340F5]">
                <Stethoscope className="h-3.5 w-3.5" />
                {soin.categorie_nom}
              </span>
              <h1 className="mt-3 font-editorial text-4xl leading-tight text-[#0A1633] sm:text-5xl">
                {soin.nom}
              </h1>
              <p className="mt-4 text-lg leading-relaxed text-[#0A1633]/80">{soin.description}</p>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-2xl border border-[#0A1633]/10 bg-white p-4">
                <p className="text-xs font-semibold text-[#0A1633]/55">Intervenant</p>
                <p className="mt-1 font-bold text-[#0A1633]">{LIBELLE_METIER[soin.intervenant]}</p>
              </div>
              <div className="rounded-2xl border border-[#0A1633]/10 bg-white p-4">
                <p className="text-xs font-semibold text-[#0A1633]/55">Durée moyenne</p>
                <p className="mt-1 flex items-center gap-1 font-bold text-[#0A1633] tabular-nums">
                  <Clock className="h-4 w-4 text-[#2340F5]" />
                  {formatDuree(soin.duree_min, soin.duree_max)}
                </p>
              </div>
              <div className="rounded-2xl border border-[#0A1633]/10 bg-white p-4">
                <p className="text-xs font-semibold text-[#0A1633]/55">Ordonnance</p>
                <p className="mt-1 flex items-center gap-1 font-bold text-[#0A1633]">
                  <FileText className="h-4 w-4 text-[#FFB547]" />
                  {soin.sur_ordonnance ? 'Requise' : 'Non requise'}
                </p>
              </div>
            </div>

            <div className="rounded-3xl border border-[#0A1633]/10 bg-white p-6">
              <h2 className="text-lg font-bold text-[#0A1633]">Comment se déroule la visite ?</h2>
              <ul className="mt-4 space-y-3 text-sm text-[#0A1633]/80">
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#0F7A55]" />
                  <span>
                    Vous choisissez le créneau et votre repère à Douala. Un soignant diplômé est
                    affecté en général sous 30 minutes.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#0F7A55]" />
                  <span>
                    Vous recevez son prénom et la confirmation par e-mail avant son arrivée chez
                    vous.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#0F7A55]" />
                  <span>
                    Un compte rendu clair de la visite est disponible dans votre Espace Patient /
                    Aidant.
                  </span>
                </li>
              </ul>
            </div>

            {/* Bloc "À préparer avant la visite" (standard Libheros / Doctolib) */}
            <div className="rounded-3xl border border-[#0A1633]/10 bg-[#F3F5FA] p-6">
              <h2 className="flex items-center gap-2 text-base font-bold text-[#0A1633]">
                <ClipboardList className="h-4 w-4 text-[#2340F5]" />
                À préparer avant l’arrivée du soignant
              </h2>
              <ul className="mt-3 space-y-2 text-sm text-[#0A1633]/75">
                {soin.sur_ordonnance && (
                  <li>• Votre ordonnance médicale et les produits ou médicaments prescrits.</li>
                )}
                <li>• Un endroit calme, propre et bien éclairé pour réaliser le soin sereinement.</li>
                <li>• Votre téléphone joignable si le soignant a besoin d’un repère en arrivant.</li>
              </ul>
            </div>
          </div>

          {/* Carte réservation fixe à droite */}
          <div className="lg:col-span-5">
            <div className="sticky top-24 rounded-[2rem] border border-[#0A1633]/10 bg-white p-6 shadow-md sm:p-7">
              <p className="text-xs font-bold tracking-wider text-[#0A1633]/55 uppercase">
                Tarif transparent à Douala
              </p>
              <p className="mt-2 font-editorial text-5xl text-[#0A1633] tabular-nums">
                {formatFCFA(prixAffiche, false)}
              </p>
              <p className="mt-1 text-sm text-[#0A1633]/65">
                {quartierChoisi
                  ? `Total à ${quartierChoisi.nom} (déplacement inclus)`
                  : soin.nombre_visites > 1
                    ? `Forfait complet (${soin.nombre_visites} visites incluses)`
                    : 'Par visite · hors éventuels frais de zone'}
              </p>

              {/* Sélecteur rapide de quartier pour estimer le prix total */}
              <label className="mt-4 block">
                <span className="text-xs font-semibold text-[#0A1633]/65">
                  Estimer avec votre quartier à Douala
                </span>
                <select
                  value={quartierId}
                  onChange={(e) => setQuartierId(e.target.value)}
                  className="mt-1.5 min-h-[44px] w-full rounded-2xl border border-[#0A1633]/12 bg-[#FBF8F3] px-3.5 text-sm font-medium text-[#0A1633]"
                >
                  <option value="">Choisir un quartier…</option>
                  {quartiersDesservis.map((q) => (
                    <option key={q.id} value={String(q.id)}>
                      {q.nom} ({q.frais_deplacement === 0 ? 'inclus' : `+${q.frais_deplacement} F`})
                    </option>
                  ))}
                </select>
              </label>

              {soin.precision_tarif && (
                <p className="mt-3 rounded-xl bg-[#0F7A55]/10 px-3.5 py-2 text-xs font-semibold text-[#0F7A55]">
                  {soin.precision_tarif}
                </p>
              )}

              <div className="mt-6 flex flex-col gap-3">
                <Link
                  to={
                    quartierChoisi
                      ? `/commander?soin=${soin.slug}&quartier=${quartierChoisi.id}`
                      : `/commander?soin=${soin.slug}`
                  }
                  className="flex min-h-[52px] items-center justify-center gap-2 rounded-full bg-[#2340F5] text-base font-semibold text-white shadow-md shadow-[#2340F5]/25 hover:bg-[#1B33CC]"
                >
                  Commander ce soin
                  <ArrowRight className="h-5 w-5" />
                </Link>
                <a
                  href={lienWhatsApp(
                    `Bonjour MedAssist+, j’ai une question concernant le soin « ${soin.nom} » à Douala.`,
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex min-h-[48px] items-center justify-center gap-2 rounded-full border border-[#0A1633]/15 text-sm font-semibold text-[#0A1633] hover:bg-[#F3F5FA]"
                >
                  <MessageCircle className="h-4 w-4 text-[#0F7A55]" />
                  Poser une question sur WhatsApp
                </a>
              </div>

              <div className="mt-6 space-y-2 border-t border-[#0A1633]/8 pt-4 text-xs text-[#0A1633]/65">
                <p className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-[#0F7A55]" />
                  MTN MoMo, Orange Money ou paiement à la visite · Annulation gratuite avant départ
                </p>
                <p className="flex items-start gap-2">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#2340F5]" />
                  <span>
                    Disponible dans {quartiersDesservis.length} quartiers :{' '}
                    {quartiersDesservis
                      .slice(0, 6)
                      .map((q) => q.nom)
                      .join(', ')}
                    …
                  </span>
                </p>
                <p className="flex items-start gap-2 pt-1 text-[#B9321E]">
                  <PhoneCall className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>Urgence vitale : appelez le 119 (SAMU) ou allez aux urgences.</span>
                </p>
              </div>
            </div>
          </div>
        </div>

        {autresSoins.length > 0 && (
          <section className="mt-14">
            <h2 className="font-editorial text-3xl text-[#0A1633]">Soins similaires</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-3">
              {autresSoins.map((s) => (
                <Link
                  key={s.id}
                  to={`/soins/${s.slug}`}
                  className="rounded-3xl border border-[#0A1633]/10 bg-white p-5 transition hover:border-[#2340F5]/40"
                >
                  <p className="font-semibold text-[#0A1633]">{s.nom}</p>
                  <p className="mt-2 text-base font-bold text-[#2340F5] tabular-nums">
                    {formatFCFA(s.prix)}
                  </p>
                </Link>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
