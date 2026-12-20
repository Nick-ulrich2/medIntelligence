import { ArrowLeft, FileText, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';

export function CguPage() {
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
          <span className="inline-flex items-center gap-2 rounded-full bg-[#2340F5]/10 px-3 py-1 text-xs font-bold text-[#2340F5] uppercase">
            <FileText className="h-3.5 w-3.5" />
            Conditions Générales d’Utilisation
          </span>
          <h1 className="mt-3 font-editorial text-4xl text-[#0A1633] sm:text-5xl">
            CGU <span className="italic text-[#2340F5]">MedAssist+</span>
          </h1>
          <p className="mt-2 text-sm text-[#0A1633]/55">
            Version V1a · Douala, Cameroun · Soumise à validation juridique avant mise en production.
          </p>

          <div className="mt-8 space-y-6 text-base leading-relaxed text-[#0A1633]/80">
            <section>
              <h2 className="text-lg font-bold text-[#0A1633]">1. Objet du service</h2>
              <p className="mt-2">
                MedAssist+ met en relation les patients, aidants et entreprises de Douala avec des
                professionnels de santé diplômés (médecins spécialistes, médecins, infirmiers,
                kinésithérapeutes, sages-femmes, aides-soignants et aides aux seniors) pour des
                soins à domicile, des gardes et des couvertures sanitaires.
              </p>
            </section>

            <section>
              <h2 className="text-lg font-bold text-[#0A1633]">2. Urgences vitales</h2>
              <p className="mt-2">
                MedAssist+ <strong>ne remplace pas les services d’urgences hospitalières</strong>. En
                cas de détresse vitale (douleur thoracique, perte de connaissance, hémorragie grave,
                détresse respiratoire), appelez immédiatement le <strong>119 (SAMU)</strong> ou
                rendez-vous à l’hôpital le plus proche.
              </p>
            </section>

            <section>
              <h2 className="text-lg font-bold text-[#0A1633]">3. Commande, tarifs et paiements</h2>
              <p className="mt-2">
                Les tarifs en FCFA (soin + éventuels frais de déplacement selon le quartier desservi)
                sont affichés avant validation. Le règlement s’effectue par MTN MoMo, Orange Money
                ou à la visite (« à encaisser »). Un paiement Mobile Money échoué maintient la
                commande en attente 30 minutes avant annulation automatique.
              </p>
            </section>

            <section>
              <h2 className="text-lg font-bold text-[#0A1633]">4. Annulation et reprogrammation</h2>
              <p className="mt-2">
                Une commande peut être annulée ou reprogrammée depuis votre Espace Patient tant que
                le soignant n’est pas encore arrivé sur place. Les soins sur ordonnance exigent la
                présentation de la prescription médicale valide lors de la visite.
              </p>
            </section>

            <section>
              <h2 className="text-lg font-bold text-[#0A1633]">5. Vérification des intervenants</h2>
              <p className="mt-2">
                Seuls des praticiens inscrits à leur Ordre et des soignants dont les diplômes et
                pièces d’identité ont été vérifiés par la coordination MedAssist+ interviennent à
                domicile.
              </p>
            </section>
          </div>

          <div className="mt-8 flex items-center gap-2 rounded-2xl bg-[#F3F5FA] p-4 text-sm text-[#0A1633]/75">
            <ShieldCheck className="h-5 w-5 shrink-0 text-[#0F7A55]" />
            <span>
              Consultez également notre{' '}
              <Link to="/confidentialite" className="font-semibold text-[#2340F5] underline">
                Politique de confidentialité et protection des données de santé
              </Link>
              .
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
