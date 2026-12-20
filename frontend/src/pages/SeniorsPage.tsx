import { ArrowRight, CheckCircle2, HeartHandshake, MessageCircle, Moon, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAppState } from '../context/AppStateContext';
import { formatFCFA, lienWhatsApp } from '../utils/format';

export function SeniorsPage() {
  const { soins } = useAppState();
  const soinsSeniors = soins.filter(
    (s) => s.visible && (s.categorie_id === 3 || s.categorie_id === 4 || s.categorie_id === 6),
  );

  return (
    <div className="bg-ivoire-dots py-10 sm:py-16">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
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
              gardes de jour ou de nuit et des soins palliatifs avec un compte rendu envoyé après
              chaque passage.
            </p>

            <div className="mt-7 flex flex-wrap gap-3">
              <Link
                to="/commander?soin=aide-aux-seniors-toilette-compagnie"
                className="inline-flex min-h-[52px] items-center gap-2 rounded-full bg-[#2340F5] px-7 text-base font-semibold text-white shadow-md shadow-[#2340F5]/25 hover:bg-[#1B33CC]"
              >
                Commander un accompagnement
                <ArrowRight className="h-5 w-5" />
              </Link>
              <a
                href={lienWhatsApp(
                  'Bonjour MedAssist+, je souhaite organiser un suivi pour un parent âgé à Douala.',
                )}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-[52px] items-center gap-2 rounded-full border border-[#0A1633]/15 bg-white px-6 text-base font-semibold text-[#0A1633] hover:bg-[#F3F5FA]"
              >
                <MessageCircle className="h-5 w-5 text-[#0F7A55]" />
                Parler à la coordinatrice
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

        {/* 3 engagements clés */}
        <div className="mt-14 grid gap-5 md:grid-cols-3">
          {[
            {
              icone: ShieldCheck,
              titre: 'Soignants vérifiés et stables',
              texte: 'Diplômes et identité contrôlés. Autant que possible, les mêmes visages rassurants interviennent chez votre proche.',
            },
            {
              icone: Moon,
              titre: 'Gardes de nuit sans surprise',
              texte: 'Présence continue de 20 h à 7 h ou relais 24 h, avec tarif forfaitaire clair et sans majoration nocturne.',
            },
            {
              icone: CheckCircle2,
              titre: 'Nouvelles après chaque visite',
              texte: 'Tension, glycémie, appétit et humeur : vous recevez le journal de visite directement dans votre espace aidant.',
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

        {/* Soins & forfaits seniors */}
        <section className="mt-14">
          <h2 className="font-editorial text-4xl text-[#0A1633]">
            Soins, gardes <span className="italic text-[#2340F5]">et forfaits</span>
          </h2>
          <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {soinsSeniors.map((soin) => (
              <div
                key={soin.id}
                className="flex flex-col justify-between rounded-3xl border border-[#0A1633]/10 bg-white p-6"
              >
                <div>
                  <span className="text-xs font-semibold text-[#2340F5]">{soin.categorie_nom}</span>
                  <h3 className="mt-1.5 text-lg font-semibold text-[#0A1633]">{soin.nom}</h3>
                  <p className="mt-2 text-sm text-[#0A1633]/70">{soin.description}</p>
                </div>
                <div className="mt-5 flex items-center justify-between border-t border-[#0A1633]/8 pt-4">
                  <span className="text-xl font-bold text-[#0A1633] tabular-nums">
                    {formatFCFA(soin.prix)}
                  </span>
                  <Link
                    to={`/commander?soin=${soin.slug}`}
                    className="inline-flex min-h-[48px] items-center gap-1.5 rounded-full bg-[#0A1633] px-5 text-sm font-semibold text-white hover:bg-[#2340F5]"
                  >
                    Réserver <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
