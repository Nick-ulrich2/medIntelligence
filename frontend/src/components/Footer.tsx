import { Mail, MapPin, MessageCircle, Phone, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { lienWhatsApp } from '../utils/format';
import { LogoMedAssist } from './LogoMedAssist';

export function Footer() {
  return (
    <footer className="border-t border-white/10 bg-[#0A1633] text-white/80">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-4 lg:px-8">
        <div className="space-y-4 md:col-span-2">
          <LogoMedAssist dark size="lg" />
          <p className="max-w-md text-base leading-relaxed text-white/70">
            Des soins de santé de proximité à Douala : infirmiers, kinésithérapeutes, médecins et
            aides aux seniors diplômés, chez vous en toute confiance.
          </p>
          <div className="flex flex-wrap gap-3 pt-1">
            <a
              href={lienWhatsApp('Bonjour MedAssist+, je souhaite des renseignements sur vos soins à domicile à Douala.')}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-[48px] items-center gap-2 rounded-full bg-[#0F7A55] px-5 text-sm font-semibold text-white transition hover:bg-[#0D6848]"
            >
              <MessageCircle className="h-4 w-4" />
              Écrire sur WhatsApp
            </a>
            <Link
              to="/commander"
              className="inline-flex min-h-[48px] items-center gap-2 rounded-full bg-[#2340F5] px-5 text-sm font-semibold text-white transition hover:bg-[#1B33CC]"
            >
              Commander un soin
            </Link>
          </div>
        </div>

        <div className="space-y-3">
          <h3 className="text-sm font-semibold tracking-wider text-white uppercase">Navigation</h3>
          <ul className="space-y-2.5 text-[15px]">
            <li>
              <Link to="/soins" className="hover:text-white">
                Soins à domicile & tarifs
              </Link>
            </li>
            <li>
              <Link to="/seniors" className="hover:text-white">
                Seniors & fin de vie
              </Link>
            </li>
            <li>
              <Link to="/entreprises" className="hover:text-white">
                Entreprises & événements
              </Link>
            </li>
            <li>
              <Link to="/espace" className="hover:text-white">
                Espace patient / aidant
              </Link>
            </li>
            <li>
              <Link to="/back-office" className="hover:text-white">
                Back-office coordinatrice
              </Link>
            </li>
          </ul>
        </div>

        <div className="space-y-3">
          <h3 className="text-sm font-semibold tracking-wider text-white uppercase">Contact Douala</h3>
          <ul className="space-y-2.5 text-[15px]">
            <li className="flex items-center gap-2">
              <MapPin className="h-4 w-4 shrink-0 text-[#FFB547]" />
              <span>Douala, Cameroun</span>
            </li>
            <li className="flex items-center gap-2">
              <Phone className="h-4 w-4 shrink-0 text-[#FFB547]" />
              <span className="tabular-nums">+237 698 18 58 32 / 671 57 58 01</span>
            </li>
            <li className="flex items-center gap-2">
              <Mail className="h-4 w-4 shrink-0 text-[#FFB547]" />
              <span>contactmedassistplus@gmail.com</span>
            </li>
            <li className="flex items-start gap-2 pt-2 text-xs text-white/60">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#0F7A55]" />
              <span>Données de santé protégées · Conformité loi camerounaise n° 2024/017.</span>
            </li>
          </ul>
        </div>
      </div>

      <div className="border-t border-white/10 px-4 py-5 text-center text-xs text-white/55">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-x-5 gap-y-2">
          <span>© 2026 MedAssist+ · La santé partout et pour tous</span>
          <Link to="/cgu" className="underline hover:text-white">
            CGU
          </Link>
          <Link to="/confidentialite" className="underline hover:text-white">
            Confidentialité (Loi 2024/017)
          </Link>
        </div>
      </div>
    </footer>
  );
}
