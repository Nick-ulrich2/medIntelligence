import { Building2, CalendarHeart, CheckCircle2, Send } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAppState } from '../context/AppStateContext';
import type { TypeDevis } from '../types/medassist';

export function EntreprisesPage() {
  const [searchParams] = useSearchParams();
  const initialType: TypeDevis =
    searchParams.get('type') === 'medecine_travail' ? 'medecine_travail' : 'couverture_evenement';

  const { creerDevis } = useAppState();
  const [typeDemande, setTypeDemande] = useState<TypeDevis>(initialType);
  const [organisation, setOrganisation] = useState('');
  const [contactNom, setContactNom] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactTel, setContactTel] = useState('+237 ');
  const [dateSouhaitee, setDateSouhaitee] = useState('');
  const [lieu, setLieu] = useState('Douala');
  const [nombrePersonnes, setNombrePersonnes] = useState('150');
  const [description, setDescription] = useState('');
  const [erreurDate, setErreurDate] = useState('');
  const [referenceCreee, setReferenceCreee] = useState<string | null>(null);

  const aujourdhuiISO = new Date().toISOString().slice(0, 10);

  const soumettre = (e: FormEvent) => {
    e.preventDefault();
    setErreurDate('');

    // Critère d'acceptation US-129 : refuser une date passée
    if (!dateSouhaitee || dateSouhaitee < aujourdhuiISO) {
      setErreurDate('La date souhaitée ne peut pas être dans le passé.');
      return;
    }

    const devis = creerDevis({
      type_demande: typeDemande,
      organisation: organisation.trim(),
      contact_nom: contactNom.trim(),
      contact_email: contactEmail.trim(),
      contact_telephone: contactTel.trim(),
      date_souhaitee: dateSouhaitee,
      lieu: lieu.trim(),
      nombre_personnes: Math.max(1, Number(nombrePersonnes) || 1),
      description: description.trim(),
    });
    setReferenceCreee(devis.reference);
  };

  return (
    <div className="bg-ivoire-dots py-10 sm:py-16">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="grid gap-10 lg:grid-cols-12">
          {/* Colonne gauche : présentation */}
          <div className="lg:col-span-5">
            <p className="text-xs font-bold tracking-[0.16em] text-[#2340F5] uppercase">
              ENTREPRISES & ORGANISATEURS
            </p>
            <h1 className="mt-2 font-editorial text-4xl leading-tight text-[#0A1633] sm:text-5xl">
              Votre équipe médicale <span className="italic text-[#2340F5]">sur mesure</span> à
              Douala.
            </h1>
            <p className="mt-4 text-base leading-relaxed text-[#0A1633]/75">
              Décrivez votre besoin en 2 minutes. Vous recevez un accusé de réception immédiat et
              notre coordinatrice vous transmet un devis chiffré sous 24 h.
            </p>

            <div className="mt-8 space-y-4">
              <div className="rounded-3xl bg-[#0A1633] p-6 text-white">
                <CalendarHeart className="h-6 w-6 text-[#FFB547]" />
                <h2 className="mt-3 text-lg font-semibold">Couverture sanitaire d’événements</h2>
                <p className="mt-1.5 text-sm text-white/75">
                  Concerts, séminaires, compétitions sportives, mariages : poste de secours,
                  infirmiers, médecins et matériel d’urgence.
                </p>
              </div>
              <div className="rounded-3xl border border-[#0A1633]/10 bg-white p-6">
                <Building2 className="h-6 w-6 text-[#2340F5]" />
                <h2 className="mt-3 text-lg font-semibold text-[#0A1633]">Médecine du travail</h2>
                <p className="mt-1.5 text-sm text-[#0A1633]/70">
                  Visites médicales d’embauche ou périodiques sur site, bilans collectifs et
                  campagnes de vaccination pour vos équipes.
                </p>
              </div>
            </div>
          </div>

          {/* Colonne droite : formulaire de devis */}
          <div className="lg:col-span-7">
            <div className="rounded-[2rem] border border-[#0A1633]/10 bg-white p-6 shadow-sm sm:p-8">
              {referenceCreee ? (
                <div className="py-8 text-center">
                  <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#0F7A55]/15 text-[#0F7A55]">
                    <CheckCircle2 className="h-9 w-9" />
                  </span>
                  <h2 className="mt-5 font-editorial text-4xl text-[#0A1633]">
                    Demande <span className="italic text-[#0F7A55]">envoyée</span>
                  </h2>
                  <p className="mx-auto mt-3 max-w-md text-base text-[#0A1633]/70">
                    Accusé de réception envoyé à <strong>{contactEmail}</strong>. Notre
                    coordinatrice a été prévenue et vous répond sous 24 h.
                  </p>
                  <div className="mx-auto mt-6 max-w-xs rounded-2xl bg-[#F3F5FA] p-4">
                    <p className="text-xs text-[#0A1633]/60">Référence du dossier</p>
                    <p className="mt-1 text-lg font-bold text-[#0A1633] tabular-nums">
                      {referenceCreee}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setReferenceCreee(null);
                      setOrganisation('');
                      setDescription('');
                    }}
                    className="mt-7 inline-flex min-h-[48px] items-center rounded-full bg-[#2340F5] px-6 text-sm font-semibold text-white"
                  >
                    Faire une autre demande
                  </button>
                </div>
              ) : (
                <form onSubmit={soumettre} className="space-y-5">
                  <div>
                    <p className="text-sm font-semibold text-[#0A1633]">Type de besoin</p>
                    <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {(
                        [
                          { id: 'couverture_evenement', label: 'Couverture d’événement' },
                          { id: 'medecine_travail', label: 'Médecine du travail' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setTypeDemande(opt.id)}
                          className={`min-h-[48px] rounded-2xl border px-4 text-sm font-semibold transition ${
                            typeDemande === opt.id
                              ? 'border-[#2340F5] bg-[#2340F5]/8 text-[#2340F5]'
                              : 'border-[#0A1633]/12 bg-[#FBF8F3] text-[#0A1633]/75'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="block">
                      <span className="text-sm font-medium text-[#0A1633]">
                        Entreprise / Organisation *
                      </span>
                      <input
                        required
                        value={organisation}
                        onChange={(e) => setOrganisation(e.target.value)}
                        placeholder="Ex. LogiPort Cameroun"
                        className="mt-1.5 min-h-[48px] w-full rounded-2xl border border-[#0A1633]/15 bg-[#FBF8F3] px-4 text-base"
                      />
                    </label>
                    <label className="block">
                      <span className="text-sm font-medium text-[#0A1633]">Nom du contact *</span>
                      <input
                        required
                        value={contactNom}
                        onChange={(e) => setContactNom(e.target.value)}
                        placeholder="Ex. M. Tchana"
                        className="mt-1.5 min-h-[48px] w-full rounded-2xl border border-[#0A1633]/15 bg-[#FBF8F3] px-4 text-base"
                      />
                    </label>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="block">
                      <span className="text-sm font-medium text-[#0A1633]">E-mail professionnel *</span>
                      <input
                        required
                        type="email"
                        value={contactEmail}
                        onChange={(e) => setContactEmail(e.target.value)}
                        placeholder="contact@entreprise.cm"
                        className="mt-1.5 min-h-[48px] w-full rounded-2xl border border-[#0A1633]/15 bg-[#FBF8F3] px-4 text-base"
                      />
                    </label>
                    <label className="block">
                      <span className="text-sm font-medium text-[#0A1633]">Téléphone *</span>
                      <input
                        required
                        type="tel"
                        value={contactTel}
                        onChange={(e) => setContactTel(e.target.value)}
                        className="mt-1.5 min-h-[48px] w-full rounded-2xl border border-[#0A1633]/15 bg-[#FBF8F3] px-4 text-base tabular-nums"
                      />
                    </label>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-3">
                    <label className="block">
                      <span className="text-sm font-medium text-[#0A1633]">Date souhaitée *</span>
                      <input
                        required
                        type="date"
                        min={aujourdhuiISO}
                        value={dateSouhaitee}
                        onChange={(e) => {
                          setDateSouhaitee(e.target.value);
                          setErreurDate('');
                        }}
                        className="mt-1.5 min-h-[48px] w-full rounded-2xl border border-[#0A1633]/15 bg-[#FBF8F3] px-3.5 text-base"
                      />
                    </label>
                    <label className="block">
                      <span className="text-sm font-medium text-[#0A1633]">Lieu *</span>
                      <input
                        required
                        value={lieu}
                        onChange={(e) => setLieu(e.target.value)}
                        placeholder="Akwa, Bonanjo…"
                        className="mt-1.5 min-h-[48px] w-full rounded-2xl border border-[#0A1633]/15 bg-[#FBF8F3] px-4 text-base"
                      />
                    </label>
                    <label className="block">
                      <span className="text-sm font-medium text-[#0A1633]">
                        {typeDemande === 'couverture_evenement' ? 'Participants' : 'Employés'} *
                      </span>
                      <input
                        required
                        type="number"
                        min={1}
                        value={nombrePersonnes}
                        onChange={(e) => setNombrePersonnes(e.target.value)}
                        className="mt-1.5 min-h-[48px] w-full rounded-2xl border border-[#0A1633]/15 bg-[#FBF8F3] px-4 text-base tabular-nums"
                      />
                    </label>
                  </div>

                  {erreurDate && (
                    <p role="alert" className="text-sm font-semibold text-[#E2513A]">
                      {erreurDate}
                    </p>
                  )}

                  <label className="block">
                    <span className="text-sm font-medium text-[#0A1633]">
                      Précisions sur votre besoin *
                    </span>
                    <textarea
                      required
                      rows={3}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Horaires, nombre de jours, type d’équipe souhaité ou visites médicales prévues…"
                      className="mt-1.5 w-full rounded-2xl border border-[#0A1633]/15 bg-[#FBF8F3] p-4 text-base"
                    />
                  </label>

                  <button
                    type="submit"
                    className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full bg-[#2340F5] text-base font-semibold text-white shadow-md shadow-[#2340F5]/25 transition hover:bg-[#1B33CC]"
                  >
                    <Send className="h-4 w-4" />
                    Envoyer ma demande de devis
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
