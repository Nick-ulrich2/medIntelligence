import { ArrowLeft, Lock, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';

export function ConfidentialitePage() {
  return (
    <div className="bg-ivoire-dots py-10 sm:py-16">
      <div className="mx-auto max-w-3xl px-4 sm:px-6">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#2340F5] hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          Retour à l’accueil
        </Link>

        <div className="mt-5 rounded-[2rem] border border-[#0A1633]/10 bg-white p-6 shadow-xs sm:p-10">
          <span className="inline-flex items-center gap-2 rounded-full bg-[#0F7A55]/12 px-3 py-1 text-xs font-bold text-[#0F7A55] uppercase">
            <ShieldCheck className="h-3.5 w-3.5" />
            Loi camerounaise n° 2024/017
          </span>
          <h1 className="mt-3 font-editorial text-4xl text-[#0A1633] sm:text-5xl">
            Politique de <span className="italic text-[#2340F5]">confidentialité</span>
          </h1>
          <p className="mt-2 text-sm text-[#0A1633]/55">
            Protection des données personnelles et de santé · MedAssist+ Douala.
          </p>

          <div className="mt-8 space-y-6 text-base leading-relaxed text-[#0A1633]/80">
            <section>
              <h2 className="text-lg font-bold text-[#0A1633]">1. Minimisation des données</h2>
              <p className="mt-2">
                Nous collectons uniquement les données strictement nécessaires à la réalisation de
                vos soins à domicile : identité, coordonnées joignables, adresse/repère à Douala,
                informations utiles sur le besoin de soin et allergies déclarées.
              </p>
            </section>

            <section>
              <h2 className="text-lg font-bold text-[#0A1633]">2. Consentement explicite & traçabilité</h2>
              <p className="mt-2">
                Conformément à la <strong>loi camerounaise n° 2024/017</strong>, tout traitement de
                données de santé repose sur votre consentement explicite et daté. Chaque consultation
                d’une donnée sensible est journalisée (qui, quoi, quand, pourquoi) et les données
                sont chiffrées en transit (HTTPS/TLS) et au repos.
              </p>
            </section>

            <section>
              <h2 className="text-lg font-bold text-[#0A1633]">3. Géolocalisation respectueuse</h2>
              <p className="mt-2">
                La position d’un soignant n’est partagée que pendant la durée exacte de sa mission en
                cours et s’interrompt automatiquement dès la clôture de la visite.
              </p>
            </section>

            <section>
              <h2 className="text-lg font-bold text-[#0A1633]">4. Vos droits (accès, export, effacement)</h2>
              <p className="mt-2">
                Vous pouvez à tout moment modifier vos informations, télécharger une copie complète
                de vos données (format JSON) ou demander la suppression de votre compte depuis votre{' '}
                <Link to="/espace" className="font-semibold text-[#2340F5] underline">
                  Espace Patient (onglet Profil & données)
                </Link>
                , ou en écrivant à <strong>contact.medassist.plus@gmail.com</strong>.
              </p>
            </section>
          </div>

          <div className="mt-8 flex items-center gap-2 rounded-2xl bg-[#0A1633] p-4 text-sm text-white/85">
            <Lock className="h-5 w-5 shrink-0 text-[#FFB547]" />
            <span>
              Aucune donnée de santé n’est revendue ni transmise à des services publicitaires ou
              d’IA gratuits externes.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
