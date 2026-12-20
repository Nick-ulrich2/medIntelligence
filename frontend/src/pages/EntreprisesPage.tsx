import {
  AlertCircle,
  Building2,
  CalendarHeart,
  CheckCircle2,
  ClipboardCheck,
  FileSpreadsheet,
  Loader2,
  MessageCircle,
  Send,
  ShieldCheck,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAppState } from '../context/AppStateContext';
import { extraireErreursChamps } from '../services/api';
import type { TypeDevis } from '../types/medassist';
import { lienWhatsApp } from '../utils/format';

const OPTIONS_EVENEMENT = [
  'Conférence / Séminaire',
  'Concert / Festival',
  'Compétition sportive',
  'Mariage / Gala',
] as const;

const DUREES_EVENEMENT = ['Demi-journée', '1 journée', 'Plusieurs jours'] as const;

const OPTIONS_TRAVAIL = [
  'Visites d’embauche',
  'Bilan annuel sur site',
  'Campagne de vaccination',
  'Poste infirmier dédié',
] as const;

export function EntreprisesPage() {
  const [searchParams] = useSearchParams();
  const initialType: TypeDevis =
    searchParams.get('type') === 'medecine_travail' ? 'medecine_travail' : 'couverture_evenement';

  const { creerDevis } = useAppState();
  const [typeDemande, setTypeDemande] = useState<TypeDevis>(initialType);
  const [sousOption, setSousOption] = useState<string>(
    initialType === 'medecine_travail' ? OPTIONS_TRAVAIL[0] : OPTIONS_EVENEMENT[0],
  );
  const [dureeEvenement, setDureeEvenement] = useState<string>(DUREES_EVENEMENT[1]);

  // Champs vides par défaut avec placeholders discrets
  const [organisation, setOrganisation] = useState('');
  const [contactNom, setContactNom] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactTel, setContactTel] = useState('');
  const [dateSouhaitee, setDateSouhaitee] = useState('');
  const [lieu, setLieu] = useState('');
  const [nombrePersonnes, setNombrePersonnes] = useState('');
  const [description, setDescription] = useState('');

  const [enChargement, setEnChargement] = useState(false);
  const [referenceCreee, setReferenceCreee] = useState<string | null>(null);
  const [erreurGlobale, setErreurGlobale] = useState<string | null>(null);
  const [erreurs, setErreurs] = useState<{
    organisation?: string;
    contactNom?: string;
    contactEmail?: string;
    contactTel?: string;
    dateSouhaitee?: string;
    lieu?: string;
    nombrePersonnes?: string;
    description?: string;
  }>({});

  const aujourdhuiISO = new Date().toISOString().slice(0, 10);

  const changerType = (nouveauType: TypeDevis) => {
    setTypeDemande(nouveauType);
    setSousOption(
      nouveauType === 'medecine_travail' ? OPTIONS_TRAVAIL[0] : OPTIONS_EVENEMENT[0],
    );
  };

  const soumettre = async (e: FormEvent) => {
    e.preventDefault();
    const errs: typeof erreurs = {};

    if (!organisation.trim()) errs.organisation = 'Indiquez le nom de votre entreprise ou organisation.';
    if (!contactNom.trim()) errs.contactNom = 'Entrez le nom du responsable à contacter.';
    if (!contactEmail.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail.trim())) {
      errs.contactEmail = 'Entrez une adresse e-mail professionnelle valide.';
    }
    if (contactTel.replace(/\D/g, '').length < 9) {
      errs.contactTel = 'Entrez un numéro joignable (ex. +237 6XX XX XX XX).';
    }
    if (!dateSouhaitee) {
      errs.dateSouhaitee = 'Choisissez la date souhaitée.';
    } else if (dateSouhaitee < aujourdhuiISO) {
      errs.dateSouhaitee = 'La date ne peut pas être dans le passé.';
    }
    if (!lieu.trim()) errs.lieu = 'Précisez le lieu ou quartier à Douala.';
    const nb = Number(nombrePersonnes);
    if (!nombrePersonnes.trim() || Number.isNaN(nb) || nb < 1) {
      errs.nombrePersonnes = 'Indiquez un nombre valide (au moins 1).';
    }
    if (description.trim().length < 10) {
      errs.description = 'Ajoutez quelques précisions (au moins 10 caractères).';
    }

    if (Object.keys(errs).length > 0) {
      setErreurs(errs);
      return;
    }

    setErreurs({});
    setErreurGlobale(null);
    setEnChargement(true);

    const contexte =
      typeDemande === 'couverture_evenement'
        ? `[${sousOption} · ${dureeEvenement}] `
        : `[${sousOption}] `;

    try {
      const devis = await creerDevis({
        type_demande: typeDemande,
        organisation: organisation.trim(),
        contact_nom: contactNom.trim(),
        contact_email: contactEmail.trim(),
        contact_telephone: contactTel.trim(),
        date_souhaitee: dateSouhaitee,
        lieu: lieu.trim(),
        nombre_personnes: Math.max(1, nb),
        description: `${contexte}${description.trim()}`,
      });
      setReferenceCreee(devis.reference);
    } catch (err) {
      const { global, champs } = extraireErreursChamps(err, {
        nom_contact: 'contactNom',
        email: 'contactEmail',
        telephone: 'contactTel',
        date_debut: 'dateSouhaitee',
        adresse_lieu: 'lieu',
        quartier_precise: 'lieu',
        nombre_participants: 'nombrePersonnes',
        nombre_employes: 'nombrePersonnes',
        besoin: 'description',
      });
      if (Object.keys(champs).length > 0) {
        setErreurs(champs);
      }
      if (global) {
        setErreurGlobale(global);
      }
    } finally {
      setEnChargement(false);
    }
  };

  return (
    <div className="bg-ivoire-dots py-10 sm:py-16">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="grid gap-10 lg:grid-cols-12">
          {/* Colonne gauche : présentation, garanties B2B et déroulé */}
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
              un devis détaillé sous 24 h ouvrées.
            </p>

            {/* 2 offres principales */}
            <div className="mt-7 space-y-4">
              <div className="rounded-3xl bg-[#0A1633] p-6 text-white">
                <CalendarHeart className="h-6 w-6 text-[#FFB547]" />
                <h2 className="mt-3 text-lg font-semibold">Couverture sanitaire d’événements</h2>
                <p className="mt-1.5 text-sm text-white/75">
                  Concerts, séminaires, compétitions sportives, mariages : poste de secours,
                  médecins, infirmiers et matériel d’urgence sur site.
                </p>
              </div>
              <div className="rounded-3xl border border-[#0A1633]/10 bg-white p-6">
                <Building2 className="h-6 w-6 text-[#2340F5]" />
                <h2 className="mt-3 text-lg font-semibold text-[#0A1633]">Médecine du travail</h2>
                <p className="mt-1.5 text-sm text-[#0A1633]/70">
                  Visites d’embauche ou périodiques sur site, bilans collectifs et campagnes de
                  vaccination pour vos équipes.
                </p>
              </div>
            </div>

            {/* Garanties concrètes pour les entreprises */}
            <div className="mt-6 rounded-3xl border border-[#0A1633]/10 bg-white p-6">
              <h2 className="text-sm font-bold tracking-wider text-[#0A1633] uppercase">
                Inclus dans nos interventions pro
              </h2>
              <ul className="mt-4 space-y-3 text-sm text-[#0A1633]/80">
                <li className="flex items-start gap-2.5">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#0F7A55]" />
                  <span>Matériel de premiers secours et d’urgence apporté sur site.</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <ClipboardCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#2340F5]" />
                  <span>Rapport d’intervention ou fiches d’aptitude remis à la direction RH.</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <FileSpreadsheet className="mt-0.5 h-4 w-4 shrink-0 text-[#FFB547]" />
                  <span>Devis détaillé, bon de commande et facturation entreprise conformes.</span>
                </li>
              </ul>

              <div className="mt-5 border-t border-[#0A1633]/8 pt-4">
                <p className="text-xs font-semibold text-[#0A1633]/55 uppercase">
                  Comment se passe la suite
                </p>
                <ol className="mt-2.5 space-y-2 text-xs text-[#0A1633]/75">
                  <li>
                    <strong className="text-[#2340F5]">1.</strong> Vous envoyez votre demande en 2
                    min.
                  </li>
                  <li>
                    <strong className="text-[#2340F5]">2.</strong> Devis chiffré envoyé sous 24 h
                    ouvrées.
                  </li>
                  <li>
                    <strong className="text-[#2340F5]">3.</strong> Équipe déployée sur site +
                    rapport final.
                  </li>
                </ol>
              </div>
            </div>

            {/* Contact rapide pour événement urgent */}
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#0F7A55]/25 bg-[#0F7A55]/8 px-5 py-4 text-sm">
              <span className="font-medium text-[#0A1633]">
                Événement urgent (moins de 72 h) ?
              </span>
              <a
                href={lienWhatsApp(
                  'Bonjour MedAssist+, nous avons un besoin urgent de couverture médicale entreprise / événement à Douala.',
                )}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full bg-[#0F7A55] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#0C6546]"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                Contacter sur WhatsApp
              </a>
            </div>
          </div>

          {/* Colonne droite : formulaire de devis adaptatif */}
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
                    coordinatrice a reçu votre dossier et vous transmet votre devis sous 24 h.
                  </p>
                  <div className="mx-auto mt-6 max-w-xs rounded-2xl bg-[#F3F5FA] p-4">
                    <p className="text-xs text-[#0A1633]/60">Référence du dossier</p>
                    <p className="mt-1 text-lg font-bold text-[#0A1633] tabular-nums">
                      {referenceCreee}
                    </p>
                  </div>
                  <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setReferenceCreee(null);
                        setOrganisation('');
                        setDescription('');
                      }}
                      className="inline-flex min-h-[48px] items-center rounded-full bg-[#2340F5] px-6 text-sm font-semibold text-white hover:bg-[#1B33CC]"
                    >
                      Faire une autre demande
                    </button>
                    <a
                      href={lienWhatsApp(
                        `Bonjour MedAssist+, nous venons d’envoyer la demande de devis ${referenceCreee} pour ${organisation}.`,
                      )}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex min-h-[48px] items-center gap-2 rounded-full border border-[#0F7A55]/30 bg-[#0F7A55]/8 px-5 text-sm font-semibold text-[#0F7A55] hover:bg-[#0F7A55]/15"
                    >
                      <MessageCircle className="h-4 w-4" />
                      Suivre sur WhatsApp
                    </a>
                  </div>
                </div>
              ) : (
                <form noValidate onSubmit={soumettre} className="space-y-5">
                  {erreurGlobale && (
                    <div
                      role="alert"
                      className="flex items-start gap-2.5 rounded-2xl border border-[#E2513A]/30 bg-[#E2513A]/8 px-4 py-3 text-sm font-medium text-[#B9321E]"
                    >
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>{erreurGlobale}</span>
                    </div>
                  )}
                  <div>
                    <p className="text-sm font-semibold text-[#0A1633]">Type de besoin *</p>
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
                          onClick={() => changerType(opt.id)}
                          className={`min-h-[48px] rounded-2xl border px-4 text-sm font-semibold transition ${
                            typeDemande === opt.id
                              ? 'border-[#2340F5] bg-[#2340F5]/8 text-[#2340F5]'
                              : 'border-[#0A1633]/12 bg-[#FBF8F3] text-[#0A1633]/75 hover:border-[#0A1633]/25'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Options adaptées au besoin choisi */}
                  <div className="space-y-3 rounded-2xl border border-[#0A1633]/8 bg-[#FBF8F3] p-4">
                    <div>
                      <p className="text-xs font-semibold text-[#0A1633]/65">
                        {typeDemande === 'couverture_evenement'
                          ? 'Nature de l’événement'
                          : 'Prestation souhaitée'}
                      </p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {(typeDemande === 'couverture_evenement'
                          ? OPTIONS_EVENEMENT
                          : OPTIONS_TRAVAIL
                        ).map((opt) => (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => setSousOption(opt)}
                            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                              sousOption === opt
                                ? 'bg-[#0A1633] text-white'
                                : 'bg-white text-[#0A1633]/75 ring-1 ring-[#0A1633]/10 hover:ring-[#2340F5]/40'
                            }`}
                          >
                            {opt}
                          </button>
                        ))}
                      </div>
                    </div>

                    {typeDemande === 'couverture_evenement' && (
                      <div>
                        <p className="text-xs font-semibold text-[#0A1633]/65">Durée prévue</p>
                        <div className="mt-2 flex flex-wrap gap-2">
                          {DUREES_EVENEMENT.map((d) => (
                            <button
                              key={d}
                              type="button"
                              onClick={() => setDureeEvenement(d)}
                              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                                dureeEvenement === d
                                  ? 'bg-[#2340F5] text-white'
                                  : 'bg-white text-[#0A1633]/75 ring-1 ring-[#0A1633]/10 hover:ring-[#2340F5]/40'
                              }`}
                            >
                              {d}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="block">
                      <span className="text-sm font-medium text-[#0A1633]">
                        Entreprise / Organisation *
                      </span>
                      <input
                        required
                        value={organisation}
                        aria-invalid={Boolean(erreurs.organisation)}
                        onChange={(e) => {
                          setOrganisation(e.target.value);
                          if (erreurs.organisation) {
                            setErreurs((p) => ({ ...p, organisation: undefined }));
                          }
                        }}
                        placeholder="ex. LogiPort Cameroun"
                        className={`mt-1.5 min-h-[48px] w-full rounded-2xl border bg-[#FBF8F3] px-4 text-base text-[#0A1633] placeholder:text-[#0A1633]/40 ${
                          erreurs.organisation ? 'border-[#E2513A]' : 'border-[#0A1633]/15'
                        }`}
                      />
                      {erreurs.organisation && (
                        <p
                          role="alert"
                          className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#E2513A]"
                        >
                          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                          {erreurs.organisation}
                        </p>
                      )}
                    </label>
                    <label className="block">
                      <span className="text-sm font-medium text-[#0A1633]">Nom du contact *</span>
                      <input
                        required
                        value={contactNom}
                        aria-invalid={Boolean(erreurs.contactNom)}
                        onChange={(e) => {
                          setContactNom(e.target.value);
                          if (erreurs.contactNom) {
                            setErreurs((p) => ({ ...p, contactNom: undefined }));
                          }
                        }}
                        placeholder="ex. M. Tchana"
                        className={`mt-1.5 min-h-[48px] w-full rounded-2xl border bg-[#FBF8F3] px-4 text-base text-[#0A1633] placeholder:text-[#0A1633]/40 ${
                          erreurs.contactNom ? 'border-[#E2513A]' : 'border-[#0A1633]/15'
                        }`}
                      />
                      {erreurs.contactNom && (
                        <p
                          role="alert"
                          className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#E2513A]"
                        >
                          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                          {erreurs.contactNom}
                        </p>
                      )}
                    </label>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="block">
                      <span className="text-sm font-medium text-[#0A1633]">
                        E-mail professionnel *
                      </span>
                      <input
                        required
                        type="email"
                        value={contactEmail}
                        aria-invalid={Boolean(erreurs.contactEmail)}
                        onChange={(e) => {
                          setContactEmail(e.target.value);
                          if (erreurs.contactEmail) {
                            setErreurs((p) => ({ ...p, contactEmail: undefined }));
                          }
                        }}
                        placeholder="ex. contact@entreprise.cm"
                        className={`mt-1.5 min-h-[48px] w-full rounded-2xl border bg-[#FBF8F3] px-4 text-base text-[#0A1633] placeholder:text-[#0A1633]/40 ${
                          erreurs.contactEmail ? 'border-[#E2513A]' : 'border-[#0A1633]/15'
                        }`}
                      />
                      {erreurs.contactEmail && (
                        <p
                          role="alert"
                          className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#E2513A]"
                        >
                          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                          {erreurs.contactEmail}
                        </p>
                      )}
                    </label>
                    <label className="block">
                      <span className="text-sm font-medium text-[#0A1633]">Téléphone (+237) *</span>
                      <input
                        required
                        type="tel"
                        value={contactTel}
                        aria-invalid={Boolean(erreurs.contactTel)}
                        onChange={(e) => {
                          setContactTel(e.target.value);
                          if (erreurs.contactTel) {
                            setErreurs((p) => ({ ...p, contactTel: undefined }));
                          }
                        }}
                        placeholder="+237 6XX XX XX XX"
                        className={`mt-1.5 min-h-[48px] w-full rounded-2xl border bg-[#FBF8F3] px-4 text-base text-[#0A1633] placeholder:text-[#0A1633]/40 tabular-nums ${
                          erreurs.contactTel ? 'border-[#E2513A]' : 'border-[#0A1633]/15'
                        }`}
                      />
                      {erreurs.contactTel && (
                        <p
                          role="alert"
                          className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#E2513A]"
                        >
                          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                          {erreurs.contactTel}
                        </p>
                      )}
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
                        aria-invalid={Boolean(erreurs.dateSouhaitee)}
                        onChange={(e) => {
                          setDateSouhaitee(e.target.value);
                          if (erreurs.dateSouhaitee) {
                            setErreurs((p) => ({ ...p, dateSouhaitee: undefined }));
                          }
                        }}
                        className={`mt-1.5 min-h-[48px] w-full rounded-2xl border bg-[#FBF8F3] px-3.5 text-base text-[#0A1633] ${
                          erreurs.dateSouhaitee ? 'border-[#E2513A]' : 'border-[#0A1633]/15'
                        }`}
                      />
                      {erreurs.dateSouhaitee && (
                        <p
                          role="alert"
                          className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#E2513A]"
                        >
                          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                          {erreurs.dateSouhaitee}
                        </p>
                      )}
                    </label>
                    <label className="block">
                      <span className="text-sm font-medium text-[#0A1633]">Lieu *</span>
                      <input
                        required
                        value={lieu}
                        aria-invalid={Boolean(erreurs.lieu)}
                        onChange={(e) => {
                          setLieu(e.target.value);
                          if (erreurs.lieu) setErreurs((p) => ({ ...p, lieu: undefined }));
                        }}
                        placeholder="ex. Akwa, Bonanjo…"
                        className={`mt-1.5 min-h-[48px] w-full rounded-2xl border bg-[#FBF8F3] px-4 text-base text-[#0A1633] placeholder:text-[#0A1633]/40 ${
                          erreurs.lieu ? 'border-[#E2513A]' : 'border-[#0A1633]/15'
                        }`}
                      />
                      {erreurs.lieu && (
                        <p
                          role="alert"
                          className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#E2513A]"
                        >
                          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                          {erreurs.lieu}
                        </p>
                      )}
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
                        aria-invalid={Boolean(erreurs.nombrePersonnes)}
                        onChange={(e) => {
                          setNombrePersonnes(e.target.value);
                          if (erreurs.nombrePersonnes) {
                            setErreurs((p) => ({ ...p, nombrePersonnes: undefined }));
                          }
                        }}
                        placeholder="ex. 150"
                        className={`mt-1.5 min-h-[48px] w-full rounded-2xl border bg-[#FBF8F3] px-4 text-base text-[#0A1633] placeholder:text-[#0A1633]/40 tabular-nums ${
                          erreurs.nombrePersonnes ? 'border-[#E2513A]' : 'border-[#0A1633]/15'
                        }`}
                      />
                      {erreurs.nombrePersonnes && (
                        <p
                          role="alert"
                          className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#E2513A]"
                        >
                          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                          {erreurs.nombrePersonnes}
                        </p>
                      )}
                    </label>
                  </div>

                  <label className="block">
                    <span className="text-sm font-medium text-[#0A1633]">
                      Précisions sur votre besoin *
                    </span>
                    <textarea
                      required
                      rows={3}
                      value={description}
                      aria-invalid={Boolean(erreurs.description)}
                      onChange={(e) => {
                        setDescription(e.target.value);
                        if (erreurs.description) {
                          setErreurs((p) => ({ ...p, description: undefined }));
                        }
                      }}
                      placeholder="Horaires, nombre de postes souhaités, matériel particulier ou visites médicales prévues…"
                      className={`mt-1.5 w-full rounded-2xl border bg-[#FBF8F3] p-4 text-base text-[#0A1633] placeholder:text-[#0A1633]/40 ${
                        erreurs.description ? 'border-[#E2513A]' : 'border-[#0A1633]/15'
                      }`}
                    />
                    {erreurs.description && (
                      <p
                        role="alert"
                        className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#E2513A]"
                      >
                        <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                        {erreurs.description}
                      </p>
                    )}
                  </label>

                  <button
                    type="submit"
                    disabled={enChargement}
                    className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full bg-[#2340F5] text-base font-semibold text-white shadow-md shadow-[#2340F5]/25 transition hover:bg-[#1B33CC] disabled:cursor-wait disabled:opacity-75"
                  >
                    {enChargement ? (
                      <>
                        <Loader2 className="h-5 w-5 animate-spin" />
                        <span>Envoi en cours…</span>
                      </>
                    ) : (
                      <>
                        <Send className="h-4 w-4" />
                        <span>Envoyer ma demande de devis</span>
                      </>
                    )}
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
