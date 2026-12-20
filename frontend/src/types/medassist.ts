export type RoleUtilisateur = 'visiteur' | 'patient' | 'coordinatrice' | 'administrateur';

export type MetierIntervenant =
  | 'infirmier'
  | 'aide_soignant'
  | 'kinesitherapeute'
  | 'medecin'
  | 'sage_femme';

export interface ErreurChampApi {
  champ: string | null;
  code: string;
  message: string;
}

export interface ReponseErreurApi {
  erreurs: ErreurChampApi[];
}

export interface CategorieSoin {
  id: number;
  nom: string;
  ordre: number;
  couleur: string;
  resume: string;
}

export interface Soin {
  id: number;
  slug: string;
  categorie_id: number;
  categorie_nom: string;
  nom: string;
  description: string;
  intervenant: MetierIntervenant;
  duree_min: number;
  duree_max: number | null;
  prix: number;
  sur_ordonnance: boolean;
  precision_tarif: string;
  majoration_horaire_applicable: boolean;
  nombre_visites: number;
  visible: boolean;
  populaire?: boolean;
}

export interface Quartier {
  id: number;
  nom: string;
  desservi: boolean;
  frais_deplacement: number;
  lat: number;
  lng: number;
}

export interface Beneficiaire {
  id: number;
  prenom: string;
  nom: string;
  lien: 'moi' | 'mere' | 'pere' | 'enfant' | 'conjoint' | 'autre';
  age: number;
  telephone: string;
  allergies?: string;
  notes?: string;
}

export interface Adresse {
  id: number;
  beneficiaire_id: number;
  libelle: string;
  quartier_id: number;
  quartier_nom: string;
  repere: string;
  telephone: string;
  lat: number;
  lng: number;
}

export type StatutCommande =
  | 'en_attente_paiement'
  | 'sans_soignant'
  | 'a_confirmer'
  | 'affectee'
  | 'en_route'
  | 'sur_place'
  | 'terminee'
  | 'annulee';

export type MoyenPaiement = 'mtn_momo' | 'orange_money' | 'carte' | 'a_la_visite';

export type StatutPaiement = 'paye' | 'a_encaisser' | 'en_attente' | 'echoue' | 'rembourse';

export interface Soignant {
  id: number;
  prenom: string;
  nom: string;
  metier: MetierIntervenant;
  metier_libelle: string;
  note: number;
  visites: number;
  quartier_base: string;
  distance_km: number;
  disponibilite: string;
  telephone: string;
  score_matching: number;
  verifie: boolean;
  avatar_initiales: string;
  avatar_couleur: string;
}

export interface Commande {
  id: number;
  reference: string;
  soin_id: number;
  soin_nom: string;
  categorie_nom: string;
  beneficiaire_id: number;
  beneficiaire_nom: string;
  date_soin: string;
  creneau: string;
  urgence: boolean;
  quartier_nom: string;
  repere: string;
  telephone: string;
  besoin: string;
  montant_soin: number;
  frais_deplacement: number;
  montant_total: number;
  moyen_paiement: MoyenPaiement;
  statut_paiement: StatutPaiement;
  statut: StatutCommande;
  soignant_id?: number;
  soignant_nom?: string;
  soignant_metier?: string;
  soignant_note?: number;
  eta_minutes?: number;
  cree_le: string;
}

export interface PlanSoinCellule {
  jour: 'Lun' | 'Mar' | 'Mer' | 'Jeu' | 'Ven' | 'Sam' | 'Dim';
  moment: 'Matin' | 'Midi' | 'Nuit';
  libelle: string;
  couleur: 'cobalt' | 'foret' | 'violet';
}

export interface VisiteJournal {
  id: number;
  soignant_prenom: string;
  soin_court: string;
  horodatage: string;
  compte_rendu: string;
  constantes?: {
    glycemie?: string;
    tension?: string;
    temperature?: string;
    pouls?: string;
  };
}

export type StatutDevis = 'nouvelle' | 'devis_envoye' | 'gagnee' | 'perdue';
export type TypeDevis = 'couverture_evenement' | 'medecine_travail';

export interface DemandeDevis {
  id: number;
  reference: string;
  type_demande: TypeDevis;
  organisation: string;
  contact_nom: string;
  contact_email: string;
  contact_telephone: string;
  date_souhaitee: string;
  lieu: string;
  nombre_personnes: number;
  description: string;
  statut: StatutDevis;
  montant_estime?: number;
  cree_le: string;
}

export interface Utilisateur {
  id: number;
  prenom: string;
  nom: string;
  email: string;
  telephone: string;
  role: RoleUtilisateur;
  email_verifie: boolean;
  consentement_donnees_sante: boolean;
  consentement_date?: string;
}

export interface MessageAdmin {
  id: number;
  nom: string;
  telephone: string;
  email?: string;
  sujet: string;
  message: string;
  lu: boolean;
  cree_le: string;
}
