import type { MetierIntervenant, MoyenPaiement, StatutCommande, StatutDevis } from '../types/medassist';

export function formatFCFA(montant: number, court = true): string {
  const formatted = new Intl.NumberFormat('fr-FR').format(montant);
  return court ? `${formatted} F` : `${formatted} FCFA`;
}

export function formatDuree(min: number, max: number | null): string {
  if (min >= 60) {
    const hMin = Math.round(min / 60);
    if (!max) return `${hMin} h`;
    const hMax = Math.round(max / 60);
    return hMin === hMax ? `${hMin} h` : `${hMin}–${hMax} h`;
  }
  if (!max || max === min) return `${min} min`;
  return `${min}–${max} min`;
}

export function lienWhatsApp(message: string): string {
  const numero = '237698185832';
  return `https://wa.me/${numero}?text=${encodeURIComponent(message)}`;
}

export const LIBELLE_METIER: Record<MetierIntervenant, string> = {
  infirmier: 'Infirmier',
  aide_soignant: 'Aide-soignant',
  kinesitherapeute: 'Kinésithérapeute',
  medecin: 'Médecin',
  sage_femme: 'Sage-femme',
};

export const LIBELLE_PAIEMENT: Record<MoyenPaiement, string> = {
  mtn_momo: 'MTN MoMo',
  orange_money: 'Orange Money',
  carte: 'Carte bancaire',
  a_la_visite: 'À la visite',
};

export const BADGE_STATUT_COMMANDE: Record<
  StatutCommande,
  { label: string; bg: string; text: string; pulse?: boolean }
> = {
  en_attente_paiement: { label: 'Paiement en attente', bg: 'bg-[#FFB547]/20', text: 'text-[#8A5600]' },
  sans_soignant: { label: 'Sans soignant', bg: 'bg-[#E2513A]/15', text: 'text-[#B9321E]', pulse: true },
  a_confirmer: { label: 'À confirmer', bg: 'bg-[#FFB547]/20', text: 'text-[#8A5600]' },
  affectee: { label: 'Affectée', bg: 'bg-[#0F7A55]/15', text: 'text-[#0F7A55]' },
  en_route: { label: 'En route', bg: 'bg-[#2340F5]/12', text: 'text-[#2340F5]' },
  sur_place: { label: 'Sur place', bg: 'bg-[#0F7A55]/15', text: 'text-[#0F7A55]' },
  terminee: { label: 'Terminée', bg: 'bg-[#0A1633]/10', text: 'text-[#0A1633]' },
  annulee: { label: 'Annulée', bg: 'bg-slate-200', text: 'text-slate-600' },
};

export const BADGE_STATUT_DEVIS: Record<StatutDevis, { label: string; bg: string; text: string }> = {
  nouvelle: { label: 'Nouvelle', bg: 'bg-[#2340F5]/12', text: 'text-[#2340F5]' },
  devis_envoye: { label: 'Devis envoyé', bg: 'bg-[#FFB547]/25', text: 'text-[#8A5600]' },
  gagnee: { label: 'Gagnée', bg: 'bg-[#0F7A55]/15', text: 'text-[#0F7A55]' },
  perdue: { label: 'Perdue', bg: 'bg-slate-200', text: 'text-slate-600' },
};
