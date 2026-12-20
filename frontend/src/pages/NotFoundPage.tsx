import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router-dom';

export function NotFoundPage() {
  return (
    <div className="bg-ivoire-dots flex min-h-[70vh] items-center justify-center px-4 py-16">
      <div className="max-w-md text-center">
        <p className="text-sm font-bold tracking-[0.2em] text-[#2340F5] uppercase">Erreur 404</p>
        <h1 className="mt-2 font-editorial text-5xl text-[#0A1633]">
          Page <span className="italic text-[#2340F5]">introuvable</span>
        </h1>
        <p className="mt-3 text-base text-[#0A1633]/70">
          Cette page n’existe pas ou a été déplacée. Retournez à l’accueil pour commander un soin à
          Douala.
        </p>
        <Link
          to="/"
          className="mt-7 inline-flex min-h-[52px] items-center gap-2 rounded-full bg-[#2340F5] px-7 text-base font-semibold text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          Retour à l’accueil
        </Link>
      </div>
    </div>
  );
}
