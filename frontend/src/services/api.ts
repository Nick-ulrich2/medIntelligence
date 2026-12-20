import { CATEGORIES_SOINS, QUARTIERS_DOUALA } from '../data/mockData';
import type {
  Adresse,
  Beneficiaire,
  CategorieSoin,
  Commande,
  ErreurChampApi,
  MetierIntervenant,
  MoyenPaiement,
  Quartier,
  ReponseErreurApi,
  RoleUtilisateur,
  Soin,
  StatutCommande,
  StatutPaiement,
  TypeDevis,
  Utilisateur,
} from '../types/medassist';

/**
 * Client HTTP branché nativement sur l'API Django (/api/v1/).
 * Par défaut en mode 'live' (réel) lorsque VITE_API_MODE=live.
 * En mode 'demo' explicite, les opérations locales restent strictes (aucune connexion sans compte valide).
 */
export const API_MODE: 'demo' | 'live' =
  import.meta.env.VITE_API_MODE === 'demo' ? 'demo' : 'live';

const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined) || '/api/v1';

let accessTokenEnMemoire: string | null = null;
let promesseRenouvellement: Promise<string | null> | null = null;

export function definirJetonAcces(token: string | null) {
  accessTokenEnMemoire = token;
}

export function obtenirJetonAcces(): string | null {
  return accessTokenEnMemoire;
}

export class ErreurApi extends Error {
  status: number;
  erreurs: ErreurChampApi[];
  estReseau: boolean;

  constructor(status: number, erreurs: ErreurChampApi[], estReseau = false) {
    super(erreurs[0]?.message ?? 'Une erreur est survenue.');
    this.name = 'ErreurApi';
    this.status = status;
    this.erreurs = erreurs;
    this.estReseau = estReseau;
  }
}

/** Normalise un numéro camerounais vers le format E.164 attendu par Django (+2376XXXXXXXX). */
export function normaliserTelephoneCameroun(brut: string): string {
  const nettoye = brut.trim().replace(/[\s().-]+/g, '');
  if (!nettoye) return '';
  if (nettoye.startsWith('+')) {
    return nettoye;
  }
  if (nettoye.startsWith('00')) {
    return `+${nettoye.slice(2)}`;
  }
  if (/^237\d{9}$/.test(nettoye)) {
    return `+${nettoye}`;
  }
  if (/^[26]\d{8}$/.test(nettoye)) {
    return `+237${nettoye}`;
  }
  return nettoye;
}

/** Extrait l'heure de début HH:MM attendue par Django depuis un libellé de créneau. */
export function extraireHeureDebutCreneau(creneau: string): string {
  const match = creneau.match(/(\d{1,2})\s*(?:h|:)\s*(\d{2})/i);
  if (!match) return '08:30';
  const hh = match[1].padStart(2, '0');
  const mm = match[2];
  return `${hh}:${mm}`;
}

/** Formate un objet ErreurApi en dictionnaire { [champ]: message } pour affichage sous chaque champ. */
export function extraireErreursChamps(
  err: unknown,
  correspondances: Record<string, string> = {},
): { global?: string; champs: Record<string, string> } {
  if (!(err instanceof ErreurApi)) {
    return { global: 'Une erreur inattendue est survenue. Veuillez réessayer.', champs: {} };
  }
  const champs: Record<string, string> = {};
  let global: string | undefined;

  for (const item of err.erreurs) {
    if (!item.champ) {
      if (!global) global = item.message;
      continue;
    }
    const cible = correspondances[item.champ] ?? item.champ;
    if (!champs[cible]) {
      champs[cible] = item.message;
    }
  }

  if (!global && Object.keys(champs).length === 0) {
    global = err.message;
  }
  return { global, champs };
}

/** Renouvelle silencieusement le jeton d'accès via le cookie HttpOnly SameSite=Strict. */
async function renouvelerJetonInterne(): Promise<string | null> {
  if (promesseRenouvellement) return promesseRenouvellement;

  promesseRenouvellement = (async () => {
    try {
      const reponse = await fetch(`${API_BASE}/comptes/jeton/renouveler/`, {
        method: 'POST',
        credentials: 'include',
      });
      if (!reponse.ok) {
        accessTokenEnMemoire = null;
        return null;
      }
      const data = (await reponse.json().catch(() => null)) as { acces?: string } | null;
      if (data?.acces) {
        accessTokenEnMemoire = data.acces;
        return data.acces;
      }
      accessTokenEnMemoire = null;
      return null;
    } catch {
      return null;
    } finally {
      promesseRenouvellement = null;
    }
  })();

  return promesseRenouvellement;
}

interface OptionsRequete extends RequestInit {
  sansRenouvellement?: boolean;
}

export async function requeteApi<T>(chemin: string, options: OptionsRequete = {}): Promise<T> {
  const { sansRenouvellement = false, ...fetchOptions } = options;

  const executer = async (): Promise<Response> => {
    const headers = new Headers(fetchOptions.headers);
    if (!headers.has('Content-Type') && fetchOptions.body) {
      headers.set('Content-Type', 'application/json');
    }
    if (accessTokenEnMemoire) {
      headers.set('Authorization', `Bearer ${accessTokenEnMemoire}`);
    }
    try {
      return await fetch(`${API_BASE}${chemin}`, {
        ...fetchOptions,
        headers,
        credentials: 'include',
      });
    } catch {
      throw new ErreurApi(
        0,
        [
          {
            champ: null,
            code: 'serveur_injoignable',
            message:
              'Impossible de joindre le serveur MedAssist+. Vérifiez que le backend Django est bien démarré.',
          },
        ],
        true,
      );
    }
  };

  let reponse = await executer();

  // Si le jeton d'accès (15 min) a expiré, tenter 1 renouvellement automatique via le cookie HttpOnly
  if (
    reponse.status === 401 &&
    !sansRenouvellement &&
    !chemin.startsWith('/comptes/connexion') &&
    !chemin.startsWith('/comptes/inscription') &&
    !chemin.startsWith('/comptes/verification') &&
    !chemin.startsWith('/comptes/jeton/')
  ) {
    const nouveauJeton = await renouvelerJetonInterne();
    if (nouveauJeton) {
      reponse = await executer();
    }
  }

  if (reponse.status === 204) {
    return undefined as T;
  }

  const contenu = (await reponse.json().catch(() => null)) as T | ReponseErreurApi | null;

  if (!reponse.ok) {
    const aDesErreurs =
      contenu !== null &&
      typeof contenu === 'object' &&
      'erreurs' in contenu &&
      Array.isArray(contenu.erreurs);

    if (reponse.status >= 502 && reponse.status <= 504 && !aDesErreurs) {
      throw new ErreurApi(
        reponse.status,
        [
          {
            champ: null,
            code: 'serveur_injoignable',
            message:
              'Le serveur MedAssist+ ne répond pas encore. Vérifiez que le backend Django tourne sur le port 8000.',
          },
        ],
        true,
      );
    }
    const erreurs = aDesErreurs
      ? (contenu as ReponseErreurApi).erreurs
      : [
          {
            champ: null,
            code: `http_${reponse.status}`,
            message: 'Une erreur est survenue lors de la communication avec le serveur.',
          },
        ];
    throw new ErreurApi(reponse.status, erreurs);
  }

  return contenu as T;
}

/** Catalogue des routes Django V1a */
export const ENDPOINTS_V1A = {
  comptes: {
    inscription: '/comptes/inscription/',
    verification: '/comptes/verification/',
    renvoyerVerification: '/comptes/verification/renvoyer/',
    connexion: '/comptes/connexion/',
    connexionCodeDemander: '/comptes/connexion/code/demander/',
    connexionCode: '/comptes/connexion/code/',
    renouveler: '/comptes/jeton/renouveler/',
    deconnexion: '/comptes/deconnexion/',
    motDePasseOublie: '/comptes/mot-de-passe/oublie/',
    reinitialiser: '/comptes/mot-de-passe/reinitialiser/',
    changerMotDePasse: '/comptes/mot-de-passe/changer/',
    moi: '/comptes/moi/',
    proches: '/comptes/proches/',
    supprimerProche: (id: number) => `/comptes/proches/${id}/`,
    consentement: '/comptes/consentements/donnees-sante/',
  },
  catalogue: {
    liste: '/catalogue/',
    creneaux: '/catalogue/creneaux/',
    estimation: '/catalogue/estimation/',
  },
  geo: {
    quartiers: '/geo/quartiers/',
    adresses: (beneficiaireId: number) => `/geo/beneficiaires/${beneficiaireId}/adresses/`,
    supprimerAdresse: (id: number) => `/geo/adresses/${id}/`,
  },
  ordres: {
    commandes: '/ordres/commandes/',
    annuler: (id: number) => `/ordres/commandes/${id}/annuler/`,
    reprogrammer: (id: number) => `/ordres/commandes/${id}/reprogrammer/`,
  },
  paiements: {
    moyens: '/paiements/moyens/',
    payer: (commandeId: number) => `/paiements/commandes/${commandeId}/payer/`,
    liste: '/paiements/',
  },
  devis: {
    choix: '/devis/choix/',
    demandes: '/devis/demandes/',
  },
} as const;

// ---------------------------------------------------------------------------
// Types bruts renvoyés par les serializers Django DRF
// ---------------------------------------------------------------------------

export interface UtilisateurApi {
  id: number;
  telephone: string;
  email: string;
  prenom: string;
  nom: string;
  role: string;
  email_verifie: boolean;
}

export interface ConnexionApiReponse {
  acces: string;
  utilisateur: UtilisateurApi;
}

export interface ProcheApi {
  id: number;
  prenom: string;
  nom: string;
  date_naissance: string | null;
  telephone: string;
  relation: 'moi_meme' | 'parent' | 'enfant' | 'conjoint' | 'autre';
  est_moi_meme: boolean;
}

export interface QuartierApi {
  id: number;
  nom: string;
  desservi: boolean;
  frais_deplacement: number;
}

export interface AdresseApi {
  id: number;
  beneficiaire: number;
  libelle: string;
  quartier: number | null;
  nom_quartier: string;
  zone_desservie: boolean;
  description: string;
  repere: string;
  instructions_acces: string;
  latitude: number | null;
  longitude: number | null;
  lien_localisation: string;
  telephone_sur_place: string;
}

export interface SoinApi {
  id: number;
  nom: string;
  slug: string;
  description: string;
  intervenant: { code: string; libelle: string };
  duree: { min: number; max: number | null; texte: string };
  prix: number;
  precision_tarif: string;
  sur_ordonnance: boolean;
  nombre_visites: number;
  est_forfait: boolean;
}

export interface CategorieApi {
  id: number;
  nom: string;
  soins: SoinApi[];
}

export interface CommandeApi {
  id: number;
  reference: string;
  statut: { code: string; libelle: string };
  beneficiaire: { id: number; prenom: string; nom: string };
  adresse: AdresseApi;
  lignes: Array<{
    soin: number;
    nom_soin: string;
    nombre_visites: number;
    prix_soin: number;
    taux_majoration: number;
    montant_majoration: number;
    montant: number;
  }>;
  date_soin: string;
  heure_debut: string;
  creneau: string;
  besoin: string;
  urgente: boolean;
  frais_deplacement: number;
  total: number;
  soignant: { prenom: string; metier: string } | null;
  paiement: {
    reference: string;
    moyen: { code: string; libelle: string };
    statut: { code: string; libelle: string };
    montant: number;
  } | null;
  peut_modifier: boolean;
  motif_annulation: string;
  date_annulation: string | null;
  date_creation: string;
}

export interface PageApi<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

export interface EstimationApi {
  prix_soin: number;
  taux_majoration: number;
  montant_majoration: number;
  frais_deplacement: number;
  total: number;
}

// ---------------------------------------------------------------------------
// Mappers Django API -> Modèles Frontend
// ---------------------------------------------------------------------------

export function mapperUtilisateurApi(u: UtilisateurApi): Utilisateur {
  const roleValide: RoleUtilisateur =
    u.role === 'coordinatrice' || u.role === 'administrateur' ? u.role : 'patient';
  return {
    id: u.id,
    prenom: u.prenom,
    nom: u.nom,
    email: u.email,
    telephone: u.telephone,
    role: roleValide,
    email_verifie: u.email_verifie,
    consentement_donnees_sante: true,
  };
}

export function mapperRelationVersDjango(
  lien: Beneficiaire['lien'],
): 'parent' | 'enfant' | 'conjoint' | 'autre' {
  if (lien === 'mere' || lien === 'pere') return 'parent';
  if (lien === 'enfant' || lien === 'conjoint') return lien;
  return 'autre';
}

export function mapperProcheApi(p: ProcheApi): Beneficiaire {
  let age = 0;
  if (p.date_naissance) {
    const naissance = new Date(p.date_naissance);
    if (!Number.isNaN(naissance.getTime())) {
      age = Math.max(0, new Date().getFullYear() - naissance.getFullYear());
    }
  }
  const lien: Beneficiaire['lien'] =
    p.est_moi_meme || p.relation === 'moi_meme'
      ? 'moi'
      : p.relation === 'parent'
        ? 'mere'
        : p.relation === 'enfant'
          ? 'enfant'
          : p.relation === 'conjoint'
            ? 'conjoint'
            : 'autre';

  return {
    id: p.id,
    prenom: p.prenom,
    nom: p.nom,
    lien,
    age,
    telephone: p.telephone || '',
  };
}

export function mapperQuartierApi(q: QuartierApi): Quartier {
  const ref = QUARTIERS_DOUALA.find(
    (item) => item.nom.toLowerCase() === q.nom.trim().toLowerCase(),
  );
  return {
    id: q.id,
    nom: q.nom,
    desservi: q.desservi,
    frais_deplacement: q.frais_deplacement,
    lat: ref?.lat ?? 4.0511,
    lng: ref?.lng ?? 9.7679,
  };
}

export function mapperAdresseApi(a: AdresseApi, quartiers: Quartier[]): Adresse {
  const qRef =
    quartiers.find((q) => q.id === a.quartier) ??
    quartiers.find((q) => q.nom.toLowerCase() === a.nom_quartier.toLowerCase());
  return {
    id: a.id,
    beneficiaire_id: a.beneficiaire,
    libelle: a.libelle || a.nom_quartier || 'Adresse',
    quartier_id: a.quartier ?? qRef?.id ?? 0,
    quartier_nom: a.nom_quartier || qRef?.nom || 'Douala',
    repere: a.repere || a.description,
    telephone: a.telephone_sur_place,
    lat: a.latitude ?? qRef?.lat ?? 4.0511,
    lng: a.longitude ?? qRef?.lng ?? 9.7679,
  };
}

const COULEURS_CATEGORIES = ['#2340F5', '#0F7A55', '#FFB547', '#E2513A', '#6D4AFF', '#0EA5E9'];

export function mapperCatalogueApi(categoriesApi: CategorieApi[]): {
  categories: CategorieSoin[];
  soins: Soin[];
} {
  const categories: CategorieSoin[] = [];
  const soins: Soin[] = [];

  categoriesApi.forEach((cat, idx) => {
    const refCat = CATEGORIES_SOINS.find(
      (c) => c.nom.toLowerCase() === cat.nom.trim().toLowerCase(),
    );
    categories.push({
      id: cat.id,
      nom: cat.nom,
      ordre: idx + 1,
      couleur: refCat?.couleur ?? COULEURS_CATEGORIES[idx % COULEURS_CATEGORIES.length],
      resume: refCat?.resume ?? `${cat.soins.length} soins disponibles à domicile.`,
    });

    cat.soins.forEach((s) => {
      const codeIntervenant = s.intervenant.code as MetierIntervenant;
      const intervenant: MetierIntervenant = (
        ['infirmier', 'aide_soignant', 'kinesitherapeute', 'medecin', 'sage_femme'] as const
      ).includes(codeIntervenant)
        ? codeIntervenant
        : 'infirmier';

      soins.push({
        id: s.id,
        slug: s.slug,
        categorie_id: cat.id,
        categorie_nom: cat.nom,
        nom: s.nom,
        description: s.description,
        intervenant,
        duree_min: s.duree.min,
        duree_max: s.duree.max,
        prix: s.prix,
        sur_ordonnance: s.sur_ordonnance,
        precision_tarif: s.precision_tarif,
        majoration_horaire_applicable: true,
        nombre_visites: s.nombre_visites,
        visible: true,
      });
    });
  });

  return { categories, soins };
}

export function mapperStatutCommandeApi(
  code: string,
  paiementStatut?: string,
): StatutCommande {
  switch (code) {
    case 'nouvelle':
      return paiementStatut === 'en_attente' ? 'en_attente_paiement' : 'a_confirmer';
    case 'confirmee':
      return 'sans_soignant';
    case 'soignant_affecte':
      return 'affectee';
    case 'en_cours':
      return 'sur_place';
    case 'terminee':
      return 'terminee';
    case 'annulee':
      return 'annulee';
    default:
      return 'a_confirmer';
  }
}

export function mapperStatutPaiementApi(code?: string): StatutPaiement {
  switch (code) {
    case 'reussi':
    case 'encaisse':
      return 'paye';
    case 'a_encaisser':
      return 'a_encaisser';
    case 'echoue':
    case 'expire':
      return 'echoue';
    case 'rembourse':
      return 'rembourse';
    default:
      return 'en_attente';
  }
}

export function mapperCommandeApi(c: CommandeApi): Commande {
  const premiereLigne = c.lignes[0];
  const moyenCode = (c.paiement?.moyen.code ?? 'a_la_visite') as MoyenPaiement;
  const moyenPaiement: MoyenPaiement = (
    ['mtn_momo', 'orange_money', 'carte', 'a_la_visite'] as const
  ).includes(moyenCode)
    ? moyenCode
    : 'a_la_visite';

  return {
    id: c.id,
    reference: c.reference,
    soin_id: premiereLigne?.soin ?? 0,
    soin_nom: premiereLigne?.nom_soin ?? 'Soin à domicile',
    categorie_nom: '',
    beneficiaire_id: c.beneficiaire.id,
    beneficiaire_nom: `${c.beneficiaire.prenom} ${c.beneficiaire.nom}`.trim(),
    date_soin: c.date_soin,
    creneau: c.creneau || c.heure_debut,
    urgence: c.urgente,
    quartier_nom: c.adresse.nom_quartier || 'Douala',
    repere: c.adresse.repere || c.adresse.description,
    telephone: c.adresse.telephone_sur_place,
    besoin: c.besoin,
    montant_soin: premiereLigne?.montant ?? Math.max(0, c.total - c.frais_deplacement),
    frais_deplacement: c.frais_deplacement,
    montant_total: c.total,
    moyen_paiement: moyenPaiement,
    statut_paiement: mapperStatutPaiementApi(c.paiement?.statut.code),
    statut: mapperStatutCommandeApi(c.statut.code, c.paiement?.statut.code),
    soignant_nom: c.soignant?.prenom,
    soignant_metier: c.soignant?.metier,
    cree_le: c.date_creation,
  };
}

export function mapperTypeDevisVersDjango(type: TypeDevis): 'evenement' | 'medecine_travail' {
  return type === 'medecine_travail' ? 'medecine_travail' : 'evenement';
}

// ---------------------------------------------------------------------------
// Appels API Django V1a typés
// ---------------------------------------------------------------------------

export const apiComptes = {
  inscrire(payload: {
    prenom: string;
    nom: string;
    email: string;
    telephone: string;
    mot_de_passe: string;
  }) {
    return requeteApi<{ message: string }>(ENDPOINTS_V1A.comptes.inscription, {
      method: 'POST',
      body: JSON.stringify({
        prenom: payload.prenom.trim(),
        nom: payload.nom.trim(),
        email: payload.email.trim().toLowerCase(),
        telephone: normaliserTelephoneCameroun(payload.telephone),
        mot_de_passe: payload.mot_de_passe,
        accepte_cgu: true,
        accepte_donnees_sante: true,
      }),
    });
  },

  verifierEmail(identifiant: string, code: string) {
    return requeteApi<ConnexionApiReponse>(ENDPOINTS_V1A.comptes.verification, {
      method: 'POST',
      body: JSON.stringify({ identifiant: identifiant.trim(), code: code.trim() }),
    });
  },

  renvoyerVerification(identifiant: string) {
    return requeteApi<{ message: string }>(ENDPOINTS_V1A.comptes.renvoyerVerification, {
      method: 'POST',
      body: JSON.stringify({ identifiant: identifiant.trim() }),
    });
  },

  connexion(identifiant: string, motDePasse: string) {
    return requeteApi<ConnexionApiReponse>(ENDPOINTS_V1A.comptes.connexion, {
      method: 'POST',
      body: JSON.stringify({ identifiant: identifiant.trim(), mot_de_passe: motDePasse }),
    });
  },

  demanderCodeConnexion(identifiant: string) {
    return requeteApi<{ message: string }>(ENDPOINTS_V1A.comptes.connexionCodeDemander, {
      method: 'POST',
      body: JSON.stringify({ identifiant: identifiant.trim() }),
    });
  },

  connexionParCode(identifiant: string, code: string) {
    return requeteApi<ConnexionApiReponse>(ENDPOINTS_V1A.comptes.connexionCode, {
      method: 'POST',
      body: JSON.stringify({ identifiant: identifiant.trim(), code: code.trim() }),
    });
  },

  renouvelerJeton() {
    return renouvelerJetonInterne();
  },

  deconnexion() {
    return requeteApi<void>(ENDPOINTS_V1A.comptes.deconnexion, {
      method: 'POST',
      sansRenouvellement: true,
    });
  },

  motDePasseOublie(identifiant: string) {
    return requeteApi<{ message: string }>(ENDPOINTS_V1A.comptes.motDePasseOublie, {
      method: 'POST',
      body: JSON.stringify({ identifiant: identifiant.trim() }),
    });
  },

  reinitialiserMotDePasse(identifiant: string, code: string, nouveauMotDePasse: string) {
    return requeteApi<ConnexionApiReponse>(ENDPOINTS_V1A.comptes.reinitialiser, {
      method: 'POST',
      body: JSON.stringify({
        identifiant: identifiant.trim(),
        code: code.trim(),
        nouveau_mot_de_passe: nouveauMotDePasse,
      }),
    });
  },

  changerMotDePasse(ancienMotDePasse: string, nouveauMotDePasse: string) {
    return requeteApi<ConnexionApiReponse>(ENDPOINTS_V1A.comptes.changerMotDePasse, {
      method: 'POST',
      body: JSON.stringify({
        ancien_mot_de_passe: ancienMotDePasse,
        nouveau_mot_de_passe: nouveauMotDePasse,
      }),
    });
  },

  moi() {
    return requeteApi<UtilisateurApi>(ENDPOINTS_V1A.comptes.moi);
  },

  modifierProfil(patch: {
    prenom?: string;
    nom?: string;
    telephone?: string;
    mot_de_passe?: string;
  }) {
    const corps: Record<string, string> = {};
    if (patch.prenom !== undefined) corps.prenom = patch.prenom.trim();
    if (patch.nom !== undefined) corps.nom = patch.nom.trim();
    if (patch.telephone !== undefined) corps.telephone = normaliserTelephoneCameroun(patch.telephone);
    if (patch.mot_de_passe !== undefined) corps.mot_de_passe = patch.mot_de_passe;
    return requeteApi<UtilisateurApi>(ENDPOINTS_V1A.comptes.moi, {
      method: 'PATCH',
      body: JSON.stringify(corps),
    });
  },

  listerProches() {
    return requeteApi<ProcheApi[]>(ENDPOINTS_V1A.comptes.proches);
  },

  ajouterProche(payload: {
    prenom: string;
    nom: string;
    lien: Beneficiaire['lien'];
    telephone?: string;
    date_naissance?: string | null;
  }) {
    return requeteApi<ProcheApi>(ENDPOINTS_V1A.comptes.proches, {
      method: 'POST',
      body: JSON.stringify({
        prenom: payload.prenom.trim(),
        nom: payload.nom.trim(),
        relation: mapperRelationVersDjango(payload.lien),
        telephone: payload.telephone ? normaliserTelephoneCameroun(payload.telephone) : '',
        date_naissance: payload.date_naissance ?? null,
      }),
    });
  },

  supprimerProche(id: number) {
    return requeteApi<void>(ENDPOINTS_V1A.comptes.supprimerProche(id), { method: 'DELETE' });
  },
};

export const apiCatalogue = {
  lister() {
    return requeteApi<CategorieApi[]>(ENDPOINTS_V1A.catalogue.liste, { sansRenouvellement: true });
  },

  estimer(payload: { soin: number; quartier: number; date: string; heure_debut: string }) {
    return requeteApi<EstimationApi>(ENDPOINTS_V1A.catalogue.estimation, {
      method: 'POST',
      body: JSON.stringify(payload),
      sansRenouvellement: true,
    });
  },
};

export const apiGeo = {
  listerQuartiers() {
    return requeteApi<QuartierApi[]>(ENDPOINTS_V1A.geo.quartiers, { sansRenouvellement: true });
  },

  listerAdresses(beneficiaireId: number) {
    return requeteApi<AdresseApi[]>(ENDPOINTS_V1A.geo.adresses(beneficiaireId));
  },

  ajouterAdresse(
    beneficiaireId: number,
    payload: {
      libelle?: string;
      quartier: number;
      description: string;
      repere: string;
      telephone_sur_place: string;
      latitude?: number | null;
      longitude?: number | null;
    },
  ) {
    return requeteApi<AdresseApi>(ENDPOINTS_V1A.geo.adresses(beneficiaireId), {
      method: 'POST',
      body: JSON.stringify({
        libelle: payload.libelle?.trim() ?? '',
        quartier: payload.quartier,
        description: payload.description.trim(),
        repere: payload.repere.trim(),
        telephone_sur_place: normaliserTelephoneCameroun(payload.telephone_sur_place),
        latitude: payload.latitude ?? null,
        longitude: payload.longitude ?? null,
      }),
    });
  },

  supprimerAdresse(id: number) {
    return requeteApi<void>(ENDPOINTS_V1A.geo.supprimerAdresse(id), { method: 'DELETE' });
  },
};

export const apiOrdres = {
  listerCommandes() {
    return requeteApi<PageApi<CommandeApi>>(ENDPOINTS_V1A.ordres.commandes);
  },

  creerCommande(payload: {
    beneficiaire: number;
    adresse: number;
    soin: number;
    date_soin: string;
    heure_debut: string;
    besoin: string;
    urgente: boolean;
  }) {
    return requeteApi<CommandeApi>(ENDPOINTS_V1A.ordres.commandes, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  annulerCommande(id: number, motif = 'Annulée par le patient depuis son espace') {
    return requeteApi<CommandeApi>(ENDPOINTS_V1A.ordres.annuler(id), {
      method: 'POST',
      body: JSON.stringify({ motif }),
    });
  },

  reprogrammerCommande(id: number, dateSoin: string, heureDebut: string) {
    return requeteApi<CommandeApi>(ENDPOINTS_V1A.ordres.reprogrammer(id), {
      method: 'POST',
      body: JSON.stringify({ date_soin: dateSoin, heure_debut: heureDebut }),
    });
  },
};

export const apiPaiements = {
  payerCommande(commandeId: number, moyen: MoyenPaiement, numeroPayeur?: string) {
    return requeteApi<{
      reference: string;
      moyen: { code: string; libelle: string };
      statut: { code: string; libelle: string };
      montant: number;
    }>(ENDPOINTS_V1A.paiements.payer(commandeId), {
      method: 'POST',
      body: JSON.stringify({
        moyen,
        numero_payeur: numeroPayeur ? normaliserTelephoneCameroun(numeroPayeur) : '',
      }),
    });
  },
};

export const apiDevis = {
  creerDemande(payload: {
    type_demande: TypeDevis;
    organisation: string;
    contact_nom: string;
    contact_email: string;
    contact_telephone: string;
    date_souhaitee: string;
    lieu: string;
    nombre_personnes: number;
    description: string;
  }) {
    const typeDjango = mapperTypeDevisVersDjango(payload.type_demande);
    return requeteApi<{ reference: string | null; message: string }>(
      ENDPOINTS_V1A.devis.demandes,
      {
        method: 'POST',
        sansRenouvellement: true,
        body: JSON.stringify({
          type: typeDjango,
          organisation: payload.organisation.trim(),
          nom_contact: payload.contact_nom.trim(),
          telephone: normaliserTelephoneCameroun(payload.contact_telephone),
          email: payload.contact_email.trim().toLowerCase(),
          quartier_precise: payload.lieu.trim(),
          adresse_lieu: payload.lieu.trim(),
          date_debut: payload.date_souhaitee || null,
          besoin: payload.description.trim(),
          nombre_participants: typeDjango === 'evenement' ? payload.nombre_personnes : null,
          nombre_employes: typeDjango === 'medecine_travail' ? payload.nombre_personnes : null,
          site_web: '',
        }),
      },
    );
  },
};
