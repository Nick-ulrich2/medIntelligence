import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  ArrowRight,
  CalendarHeart,
  CheckCircle2,
  ChevronDown,
  Clock,
  FileText,
  Globe2,
  HeartHandshake,
  Loader2,
  MessageCircle,
  Moon,
  PhoneCall,
  Send,
  ShieldCheck,
  UserCheck,
  X,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAppState } from '../context/AppStateContext';
import { formatDuree, formatFCFA, LIBELLE_METIER, lienWhatsApp } from '../utils/format';

const ETAPES_SELECTION = [
  {
    num: '01',
    titre: 'Diplômes et identité vérifiés',
    texte: 'Chaque aide-soignant et infirmier présente son diplôme d’État, sa pièce d’identité et ses références avant d’être accepté.',
  },
  {
    num: '02',
    titre: 'Savoir-être et bienveillance',
    texte: 'Nous évaluons la patience, la douceur et le respect de la dignité lors d’un entretien individuel dédié aux aînés.',
  },
  {
    num: '03',
    titre: 'Même soignant autant que possible',
    texte: 'Nous privilégions un visage familier pour préserver les repères et la sérénité de votre parent.',
  },
  {
    num: '04',
    titre: 'Relais garanti & suivi coordinatrice',
    texte: 'En cas d’imprévu, la coordinatrice organise un remplacement et veille à la continuité du plan de soins.',
  },
];

const FAQ_SENIORS = [
  {
    question: 'Est-ce toujours le même soignant qui vient chez mon parent ?',
    reponse:
      'Oui, c’est notre priorité. Dès la mise en place du suivi, nous affectons un soignant référent afin que votre parent garde ses repères et se sente en confiance.',
  },
  {
    question: 'Que se passe-t-il si le soignant habituel est indisponible ?',
    reponse:
      'La coordinatrice vous prévient à l’avance et met en place un soignant remplaçant vérifié, informé du dossier et des habitudes de votre parent, sans interruption de prise en charge.',
  },
  {
    question: 'Comment suivre les visites si je vis à l’étranger ou dans une autre ville ?',
    reponse:
      'Vous commandez et suivez tout depuis votre espace aidant. Après chaque passage, vous recevez un compte rendu clair (constantes, humeur, appétit, soins effectués) et vous pouvez écrire à la coordinatrice à tout moment.',
  },
  {
    question: 'Comment se met en place un accompagnement en fin de vie ?',
    reponse:
      'Nous commençons toujours par un échange gratuit et confidentiel avec la famille (et, si besoin, en lien avec le médecin traitant) pour définir calmement le rythme des visites, les soins de confort et les gardes de nuit.',
  },
];

export function SeniorsPage() {
  const { soins, utilisateur, envoyerMessageAdmin } = useAppState();
  const navigate = useNavigate();
  const location = useLocation();
  const [faqOuverte, setFaqOuverte] = useState<number | null>(0);

  // Modale "Demander un bilan / rappel gratuit"
  const [modalBilanOuverte, setModalBilanOuverte] = useState(false);
  const [bilanNom, setBilanNom] = useState('');
  const [bilanTel, setBilanTel] = useState('');
  const [bilanLien, setBilanLien] = useState('Pour ma mère / mon père');
  const [bilanMessage, setBilanMessage] = useState('');
  const [bilanEnvoi, setBilanEnvoi] = useState(false);
  const [bilanEnvoye, setBilanEnvoye] = useState(false);
  const [erreursBilan, setErreursBilan] = useState<{
    nom?: string;
    telephone?: string;
    message?: string;
  }>({});

  const soinsSeniors = soins.filter(
    (s) => s.visible && (s.categorie_id === 3 || s.categorie_id === 4 || s.categorie_id === 6),
  );

  const ouvrirModalBilan = (contexte = 'Pour ma mère / mon père') => {
    if (!utilisateur) {
      navigate('/connexion', {
        state: { from: `${location.pathname}${location.search}`, raison: 'action' },
      });
      return;
    }
    setBilanNom(`${utilisateur.prenom} ${utilisateur.nom}`);
    setBilanTel(utilisateur.telephone ?? '');
    setBilanLien(contexte);
    setBilanMessage('');
    setErreursBilan({});
    setBilanEnvoye(false);
    setModalBilanOuverte(true);
  };

  const soumettreBilan = (e: FormEvent) => {
    e.preventDefault();
    const errs: typeof erreursBilan = {};
    if (!bilanNom.trim()) errs.nom = 'Entrez votre nom complet.';
    if (bilanTel.replace(/\D/g, '').length < 9) {
      errs.telephone = 'Entrez un numéro joignable (ex. +237 6XX XX XX XX).';
    }
    if (bilanMessage.trim().length < 10) {
      errs.message = 'Décrivez brièvement la situation ou le besoin (au moins 10 caractères).';
    }
    if (Object.keys(errs).length > 0) {
      setErreursBilan(errs);
      return;
    }

    setErreursBilan({});
    setBilanEnvoi(true);
    window.setTimeout(() => {
      envoyerMessageAdmin({
        nom: bilanNom,
        telephone: bilanTel,
        email: utilisateur?.email,
        sujet: `Bilan Seniors · ${bilanLien}`,
        message: bilanMessage,
      });
      setBilanEnvoi(false);
      setBilanEnvoye(true);
    }, 450);
  };

  return (
    <div className="bg-ivoire-dots py-10 sm:py-16">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* HERO SENIORS & FIN DE VIE */}
        <div className="grid items-center gap-10 lg:grid-cols-12">
          <div className="lg:col-span-6">
            <span className="inline-flex items-center gap-2 rounded-full bg-[#FFB547]/20 px-3.5 py-1.5 text-xs font-bold tracking-wider text-[#8A5600] uppercase">
              <HeartHandshake className="h-4 w-4" />
              Personnes âgées, dépendance & fin de vie
            </span>
            <h1 className="mt-4 font-editorial text-4xl leading-tight text-[#0A1633] sm:text-6xl">
              Veiller sur vos parents <span className="italic text-[#2340F5]">avec dignité</span>,
              chez eux.
            </h1>
            <p className="mt-5 text-lg leading-relaxed text-[#0A1633]/75">
              Que vous viviez à Douala ou à l’étranger, nous organisons des visites régulières, des
              gardes de jour ou de nuit et un accompagnement de fin de vie avec un compte rendu
              envoyé après chaque passage.
            </p>

            <div className="mt-7 flex flex-wrap gap-3">
              <Link
                to="/commander?soin=aide-aux-seniors-toilette-compagnie"
                className="inline-flex min-h-[52px] items-center gap-2 rounded-full bg-[#2340F5] px-7 text-base font-semibold text-white shadow-md shadow-[#2340F5]/25 transition hover:bg-[#1B33CC]"
              >
                Commander un accompagnement
                <ArrowRight className="h-5 w-5" />
              </Link>
              <button
                type="button"
                onClick={() => ouvrirModalBilan('Bilan gratuit seniors')}
                className="inline-flex min-h-[52px] items-center gap-2 rounded-full border border-[#0A1633]/15 bg-white px-6 text-base font-semibold text-[#0A1633] transition hover:border-[#2340F5]/40 hover:text-[#2340F5]"
              >
                <PhoneCall className="h-5 w-5 text-[#2340F5]" />
                Demander un bilan gratuit
              </button>
              <a
                href={lienWhatsApp(
                  'Bonjour MedAssist+, je souhaite organiser un suivi pour un parent âgé à Douala.',
                )}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-[52px] items-center gap-2 rounded-full border border-[#0F7A55]/25 bg-[#0F7A55]/8 px-5 text-sm font-semibold text-[#0F7A55] transition hover:bg-[#0F7A55]/15"
              >
                <MessageCircle className="h-4 w-4" />
                Parler sur WhatsApp
              </a>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="overflow-hidden rounded-[2rem] shadow-xl">
              <img
                src="/images/care-seniors-douala.webp"
                alt="Accompagnement bienveillant d’une personne âgée à Douala"
                className="aspect-[4/3] w-full object-cover"
              />
            </div>
          </div>
        </div>

        {/* 3 ENGAGEMENTS CLÉS */}
        <div className="mt-14 grid gap-5 md:grid-cols-3">
          {[
            {
              icone: ShieldCheck,
              titre: 'Soignants vérifiés et stables',
              texte:
                'Diplômes et identité contrôlés. Autant que possible, les mêmes visages rassurants interviennent chez votre proche.',
            },
            {
              icone: Moon,
              titre: 'Gardes de nuit sans surprise',
              texte:
                'Présence continue de 20 h à 7 h ou relais 24 h, avec tarif forfaitaire clair et sans majoration nocturne.',
            },
            {
              icone: CheckCircle2,
              titre: 'Nouvelles après chaque visite',
              texte:
                'Tension, glycémie, appétit et humeur : vous recevez le journal de visite directement dans votre espace aidant.',
            },
          ].map((bloc) => (
            <div
              key={bloc.titre}
              className="rounded-3xl border border-[#0A1633]/10 bg-white p-6"
            >
              <bloc.icone className="h-7 w-7 text-[#2340F5]" />
              <h2 className="mt-4 text-xl font-semibold text-[#0A1633]">{bloc.titre}</h2>
              <p className="mt-2 text-[15px] leading-relaxed text-[#0A1633]/70">{bloc.texte}</p>
            </div>
          ))}
        </div>

        {/* COMMENT NOUS CHOISISSONS LE SOIGNANT DE VOTRE PARENT */}
        <section className="mt-14 rounded-[2rem] border border-[#0A1633]/10 bg-white p-7 sm:p-10">
          <div className="max-w-2xl">
            <p className="text-xs font-bold tracking-[0.16em] text-[#2340F5] uppercase">
              CONFIANCE & SÉCURITÉ À DOMICILE
            </p>
            <h2 className="mt-2 font-editorial text-3xl text-[#0A1633] sm:text-5xl">
              Comment nous choisissons <span className="italic text-[#2340F5]">qui entre chez vos parents</span>
            </h2>
          </div>

          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {ETAPES_SELECTION.map((etape) => (
              <div
                key={etape.num}
                className="rounded-2xl border border-[#0A1633]/8 bg-[#FBF8F3] p-5"
              >
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-[#2340F5]/10 text-xs font-bold text-[#2340F5] tabular-nums">
                  {etape.num}
                </span>
                <h3 className="mt-3 text-base font-semibold text-[#0A1633]">{etape.titre}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-[#0A1633]/70">{etape.texte}</p>
              </div>
            ))}
          </div>
        </section>

        {/* BLOC APAISANT : ACCOMPAGNEMENT FIN DE VIE & SOINS PALLIATIFS */}
        <section className="mt-14 rounded-[2rem] bg-[#0A1633] p-8 text-white sm:p-12">
          <div className="grid items-center gap-8 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3.5 py-1.5 text-xs font-semibold text-[#FFB547]">
                <CalendarHeart className="h-4 w-4" />
                Soins palliatifs & accompagnement en fin de vie
              </span>
              <h2 className="mt-4 font-editorial text-3xl leading-tight sm:text-5xl">
                Un accompagnement calme et digne, entouré des siens.
              </h2>
              <p className="mt-4 text-base leading-relaxed text-white/75">
                Dans les moments les plus délicats, permettre à un proche de rester chez lui dans le
                confort fait toute la différence. Notre équipe intervient avec tact, discrétion et
                humanité.
              </p>

              <ul className="mt-6 space-y-2.5 text-sm text-white/85">
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#FFB547]" />
                  <span>Soins de confort, toilette douce et prévention des escarres à domicile.</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#FFB547]" />
                  <span>
                    Suivi des traitements et gestion de la douleur en lien avec le médecin traitant.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#FFB547]" />
                  <span>
                    Relais de jour et de nuit pour permettre à la famille de souffler sans jamais
                    laisser le proche seul.
                  </span>
                </li>
              </ul>
            </div>

            <div className="rounded-3xl border border-white/12 bg-white/6 p-6 lg:col-span-5">
              <p className="text-sm font-semibold text-[#FFB547]">
                Échange gratuit et confidentiel
              </p>
              <h3 className="mt-2 font-editorial text-3xl">
                Parlez-nous de la situation de votre proche
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-white/75">
                Avant toute réservation, la coordinatrice prend le temps d’écouter vos besoins et de
                construire un planning adapté à votre famille.
              </p>
              <div className="mt-6 flex flex-col gap-3">
                <button
                  type="button"
                  onClick={() => ouvrirModalBilan('Accompagnement fin de vie / soins palliatifs')}
                  className="inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-full bg-white px-5 text-sm font-semibold text-[#0A1633] transition hover:bg-[#FBF8F3]"
                >
                  <UserCheck className="h-4 w-4 text-[#2340F5]" />
                  Demander à être rappelé(e)
                </button>
                <a
                  href={lienWhatsApp(
                    'Bonjour MedAssist+, je souhaite un échange confidentiel pour un accompagnement en fin de vie à Douala.',
                  )}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full border border-white/20 px-5 text-sm font-semibold text-white transition hover:bg-white/10"
                >
                  <MessageCircle className="h-4 w-4 text-[#FFB547]" />
                  Écrire sur WhatsApp
                </a>
              </div>
            </div>
          </div>
        </section>

        {/* ENCART FAMILLES À DISTANCE / DIASPORA */}
        <section className="mt-14 rounded-[2rem] border border-[#2340F5]/15 bg-[#F3F5FA] p-7 sm:p-10">
          <div className="grid items-center gap-8 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <span className="inline-flex items-center gap-2 rounded-full bg-white px-3.5 py-1.5 text-xs font-bold text-[#2340F5] shadow-2xs">
                <Globe2 className="h-4 w-4" />
                Familles à distance & Diaspora
              </span>
              <h2 className="mt-3 font-editorial text-3xl text-[#0A1633] sm:text-4xl">
                Prenez soin de vos parents à Douala, même à des milliers de kilomètres.
              </h2>
            </div>
            <div className="grid gap-4 sm:grid-cols-3 lg:col-span-7">
              {[
                {
                  titre: 'Commande simple à distance',
                  texte: 'Vous choisissez le soin et le créneau pour votre parent depuis votre téléphone ou ordinateur.',
                },
                {
                  titre: 'Compte rendu après chaque visite',
                  texte: 'Vous voyez l’heure d’arrivée, les constantes relevées et les notes du soignant.',
                },
                {
                  titre: 'Un contact unique',
                  texte: 'La coordinatrice à Douala reste votre interlocutrice directe en cas de besoin.',
                },
              ].map((item) => (
                <div key={item.titre} className="rounded-2xl bg-white p-5 shadow-2xs">
                  <h3 className="text-sm font-bold text-[#0A1633]">{item.titre}</h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#0A1633]/70">{item.texte}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* SOINS, GARDES & FORFAITS SENIORS */}
        <section className="mt-14">
          <h2 className="font-editorial text-4xl text-[#0A1633]">
            Soins, gardes <span className="italic text-[#2340F5]">et forfaits</span>
          </h2>
          <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {soinsSeniors.map((soin) => (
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

                  <h3 className="mt-3 text-lg font-semibold text-[#0A1633]">
                    <Link to={`/soins/${soin.slug}`} className="hover:text-[#2340F5]">
                      {soin.nom}
                    </Link>
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#0A1633]/70">
                    {soin.description}
                  </p>

                  {soin.sur_ordonnance && (
                    <span className="mt-3 inline-flex items-center gap-1 rounded-full bg-[#FFB547]/20 px-2.5 py-0.5 text-xs font-semibold text-[#8A5600]">
                      <FileText className="h-3 w-3" />
                      Sur ordonnance
                    </span>
                  )}

                  <div>
                    <Link
                      to={`/soins/${soin.slug}`}
                      className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-[#2340F5] hover:underline"
                    >
                      Voir les détails
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-[#0A1633]/8 pt-4">
                  <div>
                    <span className="text-xl font-bold text-[#0A1633] tabular-nums">
                      {formatFCFA(soin.prix)}
                    </span>
                    <p className="text-xs text-[#0A1633]/55">
                      {soin.nombre_visites > 1
                        ? `Forfait ${soin.nombre_visites} visites`
                        : 'Par visite'}
                    </p>
                  </div>
                  <Link
                    to={`/commander?soin=${soin.slug}`}
                    className="inline-flex min-h-[48px] items-center gap-1.5 rounded-full bg-[#0A1633] px-5 text-sm font-semibold text-white transition hover:bg-[#2340F5]"
                  >
                    Réserver <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* COURTE FAQ DÉDIÉE SENIORS & FIN DE VIE */}
        <section className="mx-auto mt-14 max-w-4xl">
          <h2 className="text-center font-editorial text-3xl text-[#0A1633] sm:text-4xl">
            Questions fréquentes <span className="italic text-[#2340F5]">des familles</span>
          </h2>
          <div className="mt-6 space-y-3">
            {FAQ_SENIORS.map((item, idx) => {
              const ouverte = faqOuverte === idx;
              return (
                <div
                  key={item.question}
                  className="overflow-hidden rounded-2xl border border-[#0A1633]/10 bg-white"
                >
                  <button
                    type="button"
                    aria-expanded={ouverte}
                    onClick={() => setFaqOuverte(ouverte ? null : idx)}
                    className="flex min-h-[58px] w-full items-center justify-between gap-4 px-5 py-4 text-left text-base font-semibold text-[#0A1633]"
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
        </section>
      </div>

      {/* MODALE : DEMANDER UN BILAN / RAPPEL GRATUIT */}
      <AnimatePresence>
        {modalBilanOuverte && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setModalBilanOuverte(false)}
              className="fixed inset-0 bg-[#0A1633]/50 backdrop-blur-[2px]"
            />
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="titre-modal-bilan"
              initial={{ opacity: 0, y: 18, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.97 }}
              transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
              className="relative z-10 max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-[2rem] border border-[#0A1633]/10 bg-white p-6 shadow-2xl sm:p-8"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 id="titre-modal-bilan" className="font-editorial text-3xl text-[#0A1633]">
                    Bilan <span className="italic text-[#2340F5]">gratuit</span> & rappel
                  </h2>
                  <p className="mt-1 text-sm text-[#0A1633]/65">
                    Laissez vos coordonnées : la coordinatrice vous rappelle pour préparer un suivi
                    adapté.
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Fermer la fenêtre"
                  onClick={() => setModalBilanOuverte(false)}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#F3F5FA] text-[#0A1633]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {bilanEnvoye ? (
                <div className="mt-6 rounded-2xl border border-[#0F7A55]/25 bg-[#0F7A55]/8 p-6 text-center">
                  <CheckCircle2 className="mx-auto h-11 w-11 text-[#0F7A55]" />
                  <h3 className="mt-3 text-lg font-bold text-[#0A1633]">Demande enregistrée !</h3>
                  <p className="mt-1.5 text-sm text-[#0A1633]/75">
                    La coordinatrice a reçu votre message et vous rappellera rapidement au{' '}
                    <strong className="tabular-nums">{bilanTel}</strong>.
                  </p>
                  <button
                    type="button"
                    onClick={() => setModalBilanOuverte(false)}
                    className="mt-5 inline-flex min-h-[46px] items-center justify-center rounded-full bg-[#2340F5] px-7 text-sm font-semibold text-white"
                  >
                    Fermer
                  </button>
                </div>
              ) : (
                <form noValidate onSubmit={soumettreBilan} className="mt-5 space-y-4">
                  <label className="block">
                    <span className="text-sm font-medium text-[#0A1633]">Votre nom complet *</span>
                    <input
                      required
                      value={bilanNom}
                      aria-invalid={Boolean(erreursBilan.nom)}
                      onChange={(e) => {
                        setBilanNom(e.target.value);
                        if (erreursBilan.nom) setErreursBilan((p) => ({ ...p, nom: undefined }));
                      }}
                      placeholder="ex. Clarisse Ewodo"
                      className={`mt-1.5 min-h-[48px] w-full rounded-2xl border bg-[#FBF8F3] px-4 text-base text-[#0A1633] placeholder:text-[#0A1633]/40 ${
                        erreursBilan.nom ? 'border-[#E2513A]' : 'border-[#0A1633]/15'
                      }`}
                    />
                    {erreursBilan.nom && (
                      <p
                        role="alert"
                        className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#E2513A]"
                      >
                        <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                        {erreursBilan.nom}
                      </p>
                    )}
                  </label>

                  <label className="block">
                    <span className="text-sm font-medium text-[#0A1633]">
                      Téléphone ou WhatsApp *
                    </span>
                    <input
                      required
                      type="tel"
                      value={bilanTel}
                      aria-invalid={Boolean(erreursBilan.telephone)}
                      onChange={(e) => {
                        setBilanTel(e.target.value);
                        if (erreursBilan.telephone) {
                          setErreursBilan((p) => ({ ...p, telephone: undefined }));
                        }
                      }}
                      placeholder="+237 6XX XX XX XX"
                      className={`mt-1.5 min-h-[48px] w-full rounded-2xl border bg-[#FBF8F3] px-4 text-base text-[#0A1633] placeholder:text-[#0A1633]/40 tabular-nums ${
                        erreursBilan.telephone ? 'border-[#E2513A]' : 'border-[#0A1633]/15'
                      }`}
                    />
                    {erreursBilan.telephone && (
                      <p
                        role="alert"
                        className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#E2513A]"
                      >
                        <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                        {erreursBilan.telephone}
                      </p>
                    )}
                  </label>

                  <label className="block">
                    <span className="text-sm font-medium text-[#0A1633]">Type de besoin</span>
                    <select
                      value={bilanLien}
                      onChange={(e) => setBilanLien(e.target.value)}
                      className="mt-1.5 min-h-[48px] w-full rounded-2xl border border-[#0A1633]/15 bg-[#FBF8F3] px-4 text-base text-[#0A1633]"
                    >
                      <option value="Aide quotidienne pour un parent âgé">
                        Aide quotidienne pour un parent âgé
                      </option>
                      <option value="Garde de nuit ou relais 24 h">
                        Garde de nuit ou relais 24 h
                      </option>
                      <option value="Accompagnement fin de vie / soins palliatifs">
                        Accompagnement fin de vie / soins palliatifs
                      </option>
                      <option value="Suivi à distance depuis l’étranger (Diaspora)">
                        Suivi à distance depuis l’étranger (Diaspora)
                      </option>
                    </select>
                  </label>

                  <label className="block">
                    <span className="text-sm font-medium text-[#0A1633]">
                      Décrivez brièvement la situation *
                    </span>
                    <textarea
                      required
                      rows={4}
                      value={bilanMessage}
                      aria-invalid={Boolean(erreursBilan.message)}
                      onChange={(e) => {
                        setBilanMessage(e.target.value);
                        if (erreursBilan.message) {
                          setErreursBilan((p) => ({ ...p, message: undefined }));
                        }
                      }}
                      placeholder="Âge du parent, quartier à Douala, soins ou horaires souhaités…"
                      className={`mt-1.5 w-full rounded-2xl border bg-[#FBF8F3] p-4 text-base text-[#0A1633] placeholder:text-[#0A1633]/40 ${
                        erreursBilan.message ? 'border-[#E2513A]' : 'border-[#0A1633]/15'
                      }`}
                    />
                    {erreursBilan.message && (
                      <p
                        role="alert"
                        className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#E2513A]"
                      >
                        <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                        {erreursBilan.message}
                      </p>
                    )}
                  </label>

                  <div className="flex items-center justify-end gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => setModalBilanOuverte(false)}
                      className="min-h-[48px] rounded-full border border-[#0A1633]/15 px-5 text-sm font-semibold text-[#0A1633]"
                    >
                      Annuler
                    </button>
                    <button
                      type="submit"
                      disabled={bilanEnvoi}
                      className="inline-flex min-h-[48px] items-center gap-2 rounded-full bg-[#2340F5] px-6 text-sm font-semibold text-white shadow-md shadow-[#2340F5]/25 hover:bg-[#1B33CC] disabled:opacity-75"
                    >
                      {bilanEnvoi ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          <span>Envoi…</span>
                        </>
                      ) : (
                        <>
                          <Send className="h-4 w-4" />
                          <span>Envoyer ma demande</span>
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
