import type { ErreurChampApi, ReponseErreurApi } from '../types/medassist';

/**
 * Client HTTP prêt pour le raccordement direct à l'API Django (/api/v1/).
 * En mode démonstration (par défaut tant que le backend local n'est pas démarré),
 * l'application utilise les données réalistes Douala de AppStateContext.
 * Pour basculer sur le vrai backend Django : définir VITE_API_MODE=live dans frontend/.env.
 */
export const API_MODE: 'demo' | 'live' =
  import.meta.env.VITE_API_MODE === 'live' ? 'live' : 'demo';

const API_BASE = '/api/v1';

let accessTokenEnMemoire: string | null = null;

export function definirJetonAcces(token: string | null) {
  accessTokenEnMemoire = token;
}

export class ErreurApi extends Error {
  status: number;
  erreurs: ErreurChampApi[];

  constructor(status: number, erreurs: ErreurChampApi[]) {
    super(erreurs[0]?.message ?? 'Une erreur est survenue.');
    this.status = status;
    this.erreurs = erreurs;
  }
}

export async function requeteApi<T>(
  chemin: string,
  options: RequestInit = {},
): Promise<T> {
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (accessTokenEnMemoire) {
    headers.set('Authorization', `Bearer ${accessTokenEnMemoire}`);
  }

  const reponse = await fetch(`${API_BASE}${chemin}`, {
    ...options,
    headers,
    credentials: 'include', // Indispensable pour le cookie HttpOnly SameSite=Strict (refresh token)
  });

  if (reponse.status === 204) {
    return undefined as T;
  }

  const contenu = (await reponse.json().catch(() => null)) as T | ReponseErreurApi | null;

  if (!reponse.ok) {
    const erreurs =
      contenu && typeof contenu === 'object' && 'erreurs' in contenu
        ? contenu.erreurs
        : [{ champ: null, code: 'erreur_reseau', message: 'Impossible de joindre le serveur.' }];
    throw new ErreurApi(reponse.status, erreurs);
  }

  return contenu as T;
}

/** Catalogue des routes Django V1a prêtes à être branchées */
export const ENDPOINTS_V1A = {
  comptes: {
    inscription: '/comptes/inscription/',
    verification: '/comptes/verification/',
    connexion: '/comptes/connexion/',
    connexionCodeDemander: '/comptes/connexion/code/demander/',
    connexionCode: '/comptes/connexion/code/',
    renouveler: '/comptes/jeton/renouveler/',
    deconnexion: '/comptes/deconnexion/',
    motDePasseOublie: '/comptes/mot-de-passe/oublie/',
    reinitialiser: '/comptes/mot-de-passe/reinitialiser/',
    moi: '/comptes/moi/',
    proches: '/comptes/proches/',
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
