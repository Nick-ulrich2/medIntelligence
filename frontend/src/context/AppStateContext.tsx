import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  ADRESSES_DEMO,
  BENEFICIAIRES_DEMO,
  CATALOGUE_SOINS,
  CATEGORIES_SOINS,
  COMMANDES_INITIALES,
  DEVIS_INITIAUX,
  JOURNAL_VISITES,
  PLAN_SOINS_SEMAINE,
  QUARTIERS_DOUALA,
  SOIGNANTS_DEMO,
  UTILISATEURS_DEMO,
} from '../data/mockData';
import {
  API_MODE,
  apiCatalogue,
  apiComptes,
  apiDevis,
  apiGeo,
  apiOrdres,
  apiPaiements,
  definirJetonAcces,
  ErreurApi,
  extraireHeureDebutCreneau,
  mapperAdresseApi,
  mapperCatalogueApi,
  mapperCommandeApi,
  mapperProcheApi,
  mapperQuartierApi,
  mapperUtilisateurApi,
} from '../services/api';
import type {
  Adresse,
  Beneficiaire,
  CategorieSoin,
  Commande,
  DemandeDevis,
  MessageAdmin,
  MoyenPaiement,
  PlanSoinCellule,
  Quartier,
  RoleUtilisateur,
  Soignant,
  Soin,
  StatutCommande,
  StatutDevis,
  TypeDevis,
  Utilisateur,
  VisiteJournal,
} from '../types/medassist';

export interface ToastMessage {
  id: number;
  texte: string;
  variante: 'nuit' | 'foret' | 'corail';
}

export interface NouvelleCommandeInput {
  soin: Soin;
  beneficiaire: Beneficiaire;
  date_soin: string;
  creneau: string;
  urgence: boolean;
  quartier: Quartier;
  repere: string;
  telephone: string;
  telephone_paiement?: string;
  lat?: number;
  lng?: number;
  adresse_id?: number;
  besoin: string;
  moyen_paiement: MoyenPaiement;
}

export interface NouveauDevisInput {
  type_demande: TypeDevis;
  organisation: string;
  contact_nom: string;
  contact_email: string;
  contact_telephone: string;
  date_souhaitee: string;
  lieu: string;
  nombre_personnes: number;
  description: string;
}

export interface NouveauMessageAdminInput {
  nom: string;
  telephone: string;
  email?: string;
  sujet: string;
  message: string;
}

export interface InscriptionInput {
  prenom: string;
  nom: string;
  email: string;
  telephone: string;
  mot_de_passe: string;
}

const CLE_MESSAGES_ADMIN = 'medassist_messages_admin';
const CLE_COMPTES_DEMO = 'medassist_comptes_demo_v2';

interface CompteDemoStocke {
  utilisateur: Utilisateur;
  motDePasse: string;
}

const COMPTES_DEMO_INITIAUX: CompteDemoStocke[] = [
  {
    utilisateur: {
      ...UTILISATEURS_DEMO.patient,
      email: 'demo.patient@medintelligence.com',
    },
    motDePasse: 'securise123',
  },
  {
    utilisateur: {
      ...UTILISATEURS_DEMO.coordinatrice,
      email: 'brigitte.coordinator@medintelligence.com',
    },
    motDePasse: 'securise123',
  },
];

function chargerComptesDemo(): CompteDemoStocke[] {
  try {
    const brut = window.localStorage.getItem(CLE_COMPTES_DEMO);
    if (!brut) return COMPTES_DEMO_INITIAUX;
    const parsed = JSON.parse(brut) as CompteDemoStocke[];
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : COMPTES_DEMO_INITIAUX;
  } catch {
    return COMPTES_DEMO_INITIAUX;
  }
}

function sauvegarderComptesDemo(comptes: CompteDemoStocke[]) {
  try {
    window.localStorage.setItem(CLE_COMPTES_DEMO, JSON.stringify(comptes));
  } catch {
    // Ignore storage quota errors
  }
}

const MESSAGES_ADMIN_INITIAUX: MessageAdmin[] = [
  {
    id: 1,
    nom: 'Hervé Mbarga',
    telephone: '+237 6XX XX XX XX',
    email: 'herve.mbarga@exemple.cm',
    sujet: 'Suivi diabète 3 fois par semaine à Bonabéri',
    message:
      'Bonjour, je souhaiterais savoir si un infirmier peut passer chez mon père à Bonabéri trois matins par semaine pour le contrôle de glycémie.',
    lu: false,
    cree_le: '2026-12-20T09:15:00+01:00',
  },
];

function chargerMessagesAdmin(): MessageAdmin[] {
  try {
    const brut = window.localStorage.getItem(CLE_MESSAGES_ADMIN);
    if (!brut) return MESSAGES_ADMIN_INITIAUX;
    const parsed = JSON.parse(brut) as MessageAdmin[];
    return Array.isArray(parsed) ? parsed : MESSAGES_ADMIN_INITIAUX;
  } catch {
    return MESSAGES_ADMIN_INITIAUX;
  }
}

function genererOtpDemo(): string {
  return String(Math.floor(100000 + Math.random() * 900000));
}

interface AppStateContextValue {
  apiMode: 'demo' | 'live';
  backendConnecte: boolean | null;
  sessionChargee: boolean;
  utilisateur: Utilisateur | null;
  role: RoleUtilisateur;
  changerRoleDemo: (role: RoleUtilisateur) => void;

  connecter: (identifiant: string, motDePasse: string) => Promise<Utilisateur>;
  demanderCodeConnexion: (identifiant: string) => Promise<void>;
  connecterParCode: (identifiant: string, code: string) => Promise<Utilisateur>;
  demanderInscription: (data: InscriptionInput) => Promise<void>;
  validerInscription: (identifiant: string, code: string) => Promise<Utilisateur>;
  renvoyerCodeVerification: (identifiant: string) => Promise<void>;
  motDePasseOublie: (identifiant: string) => Promise<void>;
  reinitialiserMotDePasse: (
    identifiant: string,
    code: string,
    nouveauMotDePasse: string,
  ) => Promise<void>;
  changerMotDePasse: (ancienMotDePasse: string, nouveauMotDePasse: string) => Promise<void>;
  deconnecter: () => Promise<void>;
  mettreAJourProfil: (
    patch: Partial<Utilisateur> & { mot_de_passe?: string },
  ) => Promise<void>;

  categories: CategorieSoin[];
  soins: Soin[];
  basculerVisibiliteSoin: (soinId: number) => void;
  mettreAJourPrixSoin: (soinId: number, prix: number) => void;

  quartiers: Quartier[];
  basculerQuartierDesservi: (quartierId: number) => void;

  soignants: Soignant[];
  beneficiaires: Beneficiaire[];
  ajouterBeneficiaire: (b: Omit<Beneficiaire, 'id'>) => Promise<Beneficiaire>;
  supprimerBeneficiaire: (id: number) => Promise<void>;

  adresses: Adresse[];
  ajouterAdresse: (a: Omit<Adresse, 'id'>) => Promise<Adresse>;
  supprimerAdresse: (id: number) => Promise<void>;

  commandes: Commande[];
  creerCommande: (input: NouvelleCommandeInput) => Promise<Commande>;
  annulerCommande: (id: number, motif?: string) => Promise<void>;
  reprogrammerCommande: (id: number, date: string, creneau: string) => Promise<void>;
  affecterSoignant: (commandeId: number, soignantId: number) => void;
  changerStatutCommande: (commandeId: number, statut: StatutCommande) => void;

  planSoins: PlanSoinCellule[];
  journalVisites: VisiteJournal[];

  devis: DemandeDevis[];
  creerDevis: (input: NouveauDevisInput) => Promise<DemandeDevis>;
  changerStatutDevis: (id: number, statut: StatutDevis) => void;

  messagesAdmin: MessageAdmin[];
  envoyerMessageAdmin: (input: NouveauMessageAdminInput) => MessageAdmin;
  marquerMessageAdminLu: (id: number) => void;

  toasts: ToastMessage[];
  notifier: (texte: string, variante?: ToastMessage['variante']) => void;
}

const AppStateContext = createContext<AppStateContextValue | null>(null);

export function AppStateProvider({ children }: { children: ReactNode }) {
  const [backendConnecte, setBackendConnecte] = useState<boolean | null>(
    API_MODE === 'demo' ? false : null,
  );
  const [sessionChargee, setSessionChargee] = useState<boolean>(API_MODE === 'demo');
  const [utilisateur, setUtilisateur] = useState<Utilisateur | null>(null);
  const [categories, setCategories] = useState<CategorieSoin[]>(CATEGORIES_SOINS);
  const [soins, setSoins] = useState<Soin[]>(CATALOGUE_SOINS);
  const [quartiers, setQuartiers] = useState<Quartier[]>(QUARTIERS_DOUALA);
  const [beneficiaires, setBeneficiaires] = useState<Beneficiaire[]>(
    API_MODE === 'demo' ? BENEFICIAIRES_DEMO : [],
  );
  const [adresses, setAdresses] = useState<Adresse[]>(API_MODE === 'demo' ? ADRESSES_DEMO : []);
  const [commandes, setCommandes] = useState<Commande[]>(
    API_MODE === 'demo' ? COMMANDES_INITIALES : [],
  );
  const [devis, setDevis] = useState<DemandeDevis[]>(API_MODE === 'demo' ? DEVIS_INITIAUX : []);
  const [messagesAdmin, setMessagesAdmin] = useState<MessageAdmin[]>(chargerMessagesAdmin);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // État local strict pour le mode démo explicite (empêche les connexions/inscriptions fictives)
  const [inscriptionDemoEnCours, setInscriptionDemoEnCours] = useState<{
    data: InscriptionInput;
    code: string;
  } | null>(null);
  const [otpConnexionDemo, setOtpConnexionDemo] = useState<{
    identifiant: string;
    code: string;
  } | null>(null);

  const notifier = useCallback(
    (texte: string, variante: ToastMessage['variante'] = 'nuit') => {
      const id = Date.now() + Math.floor(Math.random() * 1000);
      setToasts((prev) => [...prev, { id, texte, variante }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4500);
    },
    [],
  );

  const chargerDonneesPatientConnecte = useCallback(
    async (quartiersActuels: Quartier[]) => {
      if (API_MODE !== 'live') return;
      try {
        const [prochesApi, commandesPage] = await Promise.all([
          apiComptes.listerProches(),
          apiOrdres.listerCommandes(),
        ]);
        const prochesMappes = prochesApi.map(mapperProcheApi);
        setBeneficiaires(prochesMappes);
        setCommandes(commandesPage.results.map(mapperCommandeApi));

        // Charger les adresses de tous les bénéficiaires rattachés au compte
        if (prochesMappes.length > 0) {
          const listesAdresses = await Promise.all(
            prochesMappes.map((p) => apiGeo.listerAdresses(p.id).catch(() => [])),
          );
          const toutesAdresses = listesAdresses
            .flat()
            .map((a) => mapperAdresseApi(a, quartiersActuels));
          setAdresses(toutesAdresses);
        } else {
          setAdresses([]);
        }
      } catch {
        // Si une route échoue ponctuellement, on ne casse pas la session utilisateur
      }
    },
    [],
  );

  // Initialisation en mode 'live' : catalogue public, quartiers Douala et restauration silencieuse JWT
  useEffect(() => {
    if (API_MODE !== 'live') return;
    let annule = false;

    const initialiser = async () => {
      let quartiersCharges = QUARTIERS_DOUALA;

      try {
        const [catalogueApi, quartiersApi] = await Promise.all([
          apiCatalogue.lister(),
          apiGeo.listerQuartiers(),
        ]);
        if (annule) return;
        setBackendConnecte(true);

        if (quartiersApi.length > 0) {
          quartiersCharges = quartiersApi.map(mapperQuartierApi);
          setQuartiers(quartiersCharges);
        }

        const mapped = mapperCatalogueApi(catalogueApi);
        if (mapped.soins.length > 0) {
          setCategories(mapped.categories);
          setSoins(mapped.soins);
        }
      } catch {
        if (!annule) {
          setBackendConnecte(false);
        }
      }

      // Restauration silencieuse de la session via le cookie HttpOnly SameSite=Strict
      try {
        const acces = await apiComptes.renouvelerJeton();
        if (annule) return;
        if (acces) {
          definirJetonAcces(acces);
          const moiApi = await apiComptes.moi();
          if (annule) return;
          setUtilisateur(mapperUtilisateurApi(moiApi));
          setBackendConnecte(true);
          await chargerDonneesPatientConnecte(quartiersCharges);
        }
      } catch {
        definirJetonAcces(null);
      } finally {
        if (!annule) {
          setSessionChargee(true);
        }
      }
    };

    void initialiser();
    return () => {
      annule = true;
    };
  }, [chargerDonneesPatientConnecte]);

  const role: RoleUtilisateur = utilisateur?.role ?? 'visiteur';

  const changerRoleDemo = (nouveauRole: RoleUtilisateur) => {
    if (API_MODE === 'live') {
      notifier('Mode réel actif : connectez-vous avec un compte vérifié.', 'corail');
      return;
    }
    if (nouveauRole === 'visiteur') {
      setUtilisateur(null);
      notifier('Mode visiteur activé');
    } else if (nouveauRole === 'patient') {
      setUtilisateur(UTILISATEURS_DEMO.patient);
      notifier('Connecté en tant que Clarisse (Patient / Aidant)');
    } else {
      setUtilisateur(UTILISATEURS_DEMO.coordinatrice);
      notifier('Connecté en tant que Brigitte (Coordinatrice Back-office)');
    }
  };

  // --- AUTHENTIFICATION ---

  const connecter = async (identifiant: string, motDePasse: string): Promise<Utilisateur> => {
    if (API_MODE === 'live') {
      const rep = await apiComptes.connexion(identifiant, motDePasse);
      definirJetonAcces(rep.acces);
      const user = mapperUtilisateurApi(rep.utilisateur);
      setUtilisateur(user);
      setBackendConnecte(true);
      await chargerDonneesPatientConnecte(quartiers);
      notifier(`Bienvenue ${user.prenom} !`, 'foret');
      return user;
    }

    // Mode démo strict : refuse tout compte inconnu ou mot de passe incorrect
    const idLower = identifiant.trim().toLowerCase();
    const comptes = chargerComptesDemo();
    const trouve = comptes.find(
      (c) =>
        (c.utilisateur.email.toLowerCase() === idLower ||
          c.utilisateur.telephone.replace(/\s+/g, '') === idLower.replace(/\s+/g, '')) &&
        c.motDePasse === motDePasse,
    );
    if (!trouve) {
      throw new ErreurApi(401, [
        {
          champ: null,
          code: 'identifiants_invalides',
          message: 'Adresse e-mail ou mot de passe incorrect.',
        },
      ]);
    }
    setUtilisateur(trouve.utilisateur);
    notifier(`Bienvenue ${trouve.utilisateur.prenom} !`, 'foret');
    return trouve.utilisateur;
  };

  const demanderCodeConnexion = async (identifiant: string): Promise<void> => {
    if (API_MODE === 'live') {
      await apiComptes.demanderCodeConnexion(identifiant);
      notifier('Code de connexion (6 chiffres) envoyé par e-mail · valide 10 min.');
      return;
    }

    const idLower = identifiant.trim().toLowerCase();
    const existe = chargerComptesDemo().some(
      (c) => c.utilisateur.email.toLowerCase() === idLower,
    );
    if (!existe) {
      throw new ErreurApi(400, [
        {
          champ: 'identifiant',
          code: 'compte_introuvable',
          message: 'Aucun compte n’est associé à cette adresse e-mail.',
        },
      ]);
    }
    const code = genererOtpDemo();
    setOtpConnexionDemo({ identifiant: idLower, code });
    notifier(`Code de connexion (mode démo) : ${code}`);
  };

  const connecterParCode = async (identifiant: string, code: string): Promise<Utilisateur> => {
    if (API_MODE === 'live') {
      const rep = await apiComptes.connexionParCode(identifiant, code);
      definirJetonAcces(rep.acces);
      const user = mapperUtilisateurApi(rep.utilisateur);
      setUtilisateur(user);
      setBackendConnecte(true);
      await chargerDonneesPatientConnecte(quartiers);
      notifier(`Bienvenue ${user.prenom} !`, 'foret');
      return user;
    }

    const idLower = identifiant.trim().toLowerCase();
    if (
      !otpConnexionDemo ||
      otpConnexionDemo.identifiant !== idLower ||
      otpConnexionDemo.code !== code.trim()
    ) {
      throw new ErreurApi(400, [
        {
          champ: 'code',
          code: 'code_invalide',
          message: 'Le code saisi est invalide ou expiré.',
        },
      ]);
    }
    const trouve = chargerComptesDemo().find((c) => c.utilisateur.email.toLowerCase() === idLower);
    if (!trouve) {
      throw new ErreurApi(400, [
        { champ: null, code: 'compte_introuvable', message: 'Compte introuvable.' },
      ]);
    }
    setOtpConnexionDemo(null);
    setUtilisateur(trouve.utilisateur);
    notifier(`Bienvenue ${trouve.utilisateur.prenom} !`, 'foret');
    return trouve.utilisateur;
  };

  const demanderInscription = async (data: InscriptionInput): Promise<void> => {
    if (API_MODE === 'live') {
      await apiComptes.inscrire(data);
      setBackendConnecte(true);
      notifier('Code de vérification envoyé par e-mail (valide 10 min · 5 essais max).');
      return;
    }

    const emailLower = data.email.trim().toLowerCase();
    const comptes = chargerComptesDemo();
    if (comptes.some((c) => c.utilisateur.email.toLowerCase() === emailLower)) {
      throw new ErreurApi(400, [
        {
          champ: 'email',
          code: 'deja_utilise',
          message: 'Un compte existe déjà avec cette adresse e-mail.',
        },
      ]);
    }
    const code = genererOtpDemo();
    setInscriptionDemoEnCours({ data, code });
    notifier(`Code de vérification (mode démo) : ${code}`);
  };

  const validerInscription = async (identifiant: string, code: string): Promise<Utilisateur> => {
    if (API_MODE === 'live') {
      const rep = await apiComptes.verifierEmail(identifiant, code);
      definirJetonAcces(rep.acces);
      const user = mapperUtilisateurApi(rep.utilisateur);
      setUtilisateur(user);
      setBackendConnecte(true);
      await chargerDonneesPatientConnecte(quartiers);
      notifier('Compte vérifié et créé avec succès !', 'foret');
      return user;
    }

    if (
      !inscriptionDemoEnCours ||
      inscriptionDemoEnCours.data.email.trim().toLowerCase() !== identifiant.trim().toLowerCase() ||
      inscriptionDemoEnCours.code !== code.trim()
    ) {
      throw new ErreurApi(400, [
        {
          champ: 'code',
          code: 'code_invalide',
          message: 'Code de vérification invalide. Vérifiez le code reçu.',
        },
      ]);
    }

    const { data } = inscriptionDemoEnCours;
    const nouvelUtilisateur: Utilisateur = {
      id: Date.now(),
      prenom: data.prenom.trim(),
      nom: data.nom.trim(),
      email: data.email.trim().toLowerCase(),
      telephone: data.telephone.trim(),
      role: 'patient',
      email_verifie: true,
      consentement_donnees_sante: true,
      consentement_date: new Date().toISOString(),
    };
    const comptes = chargerComptesDemo();
    sauvegarderComptesDemo([...comptes, { utilisateur: nouvelUtilisateur, motDePasse: data.mot_de_passe }]);
    setInscriptionDemoEnCours(null);
    setUtilisateur(nouvelUtilisateur);
    notifier('Compte vérifié et créé avec succès !', 'foret');
    return nouvelUtilisateur;
  };

  const renvoyerCodeVerification = async (identifiant: string): Promise<void> => {
    if (API_MODE === 'live') {
      await apiComptes.renvoyerVerification(identifiant);
      notifier(`Nouveau code envoyé à ${identifiant.trim()}.`);
      return;
    }
    if (inscriptionDemoEnCours) {
      const code = genererOtpDemo();
      setInscriptionDemoEnCours({ ...inscriptionDemoEnCours, code });
      notifier(`Nouveau code de vérification (mode démo) : ${code}`);
    }
  };

  const motDePasseOublie = async (identifiant: string): Promise<void> => {
    if (API_MODE === 'live') {
      await apiComptes.motDePasseOublie(identifiant);
      notifier('Si un compte correspond, un code de réinitialisation a été envoyé par e-mail.');
      return;
    }
    const code = genererOtpDemo();
    setOtpConnexionDemo({ identifiant: identifiant.trim().toLowerCase(), code });
    notifier(`Code de réinitialisation (mode démo) : ${code}`);
  };

  const reinitialiserMotDePasse = async (
    identifiant: string,
    code: string,
    nouveauMotDePasse: string,
  ): Promise<void> => {
    if (API_MODE === 'live') {
      const rep = await apiComptes.reinitialiserMotDePasse(identifiant, code, nouveauMotDePasse);
      definirJetonAcces(rep.acces);
      const user = mapperUtilisateurApi(rep.utilisateur);
      setUtilisateur(user);
      await chargerDonneesPatientConnecte(quartiers);
      notifier('Mot de passe réinitialisé avec succès !', 'foret');
      return;
    }

    const idLower = identifiant.trim().toLowerCase();
    if (!otpConnexionDemo || otpConnexionDemo.identifiant !== idLower || otpConnexionDemo.code !== code.trim()) {
      throw new ErreurApi(400, [
        { champ: 'code', code: 'code_invalide', message: 'Code invalide ou expiré.' },
      ]);
    }
    const comptes = chargerComptesDemo().map((c) =>
      c.utilisateur.email.toLowerCase() === idLower ? { ...c, motDePasse: nouveauMotDePasse } : c,
    );
    sauvegarderComptesDemo(comptes);
    setOtpConnexionDemo(null);
    notifier('Mot de passe réinitialisé avec succès ! Connectez-vous.', 'foret');
  };

  const changerMotDePasse = async (
    ancienMotDePasse: string,
    nouveauMotDePasse: string,
  ): Promise<void> => {
    if (API_MODE === 'live') {
      const rep = await apiComptes.changerMotDePasse(ancienMotDePasse, nouveauMotDePasse);
      definirJetonAcces(rep.acces);
      setUtilisateur(mapperUtilisateurApi(rep.utilisateur));
      notifier('Mot de passe modifié avec succès.', 'foret');
      return;
    }

    if (!utilisateur) return;
    const comptes = chargerComptesDemo();
    const cible = comptes.find(
      (c) => c.utilisateur.email.toLowerCase() === utilisateur.email.toLowerCase(),
    );
    if (cible && cible.motDePasse !== ancienMotDePasse) {
      throw new ErreurApi(400, [
        {
          champ: 'ancien_mot_de_passe',
          code: 'mot_de_passe_incorrect',
          message: 'Le mot de passe actuel est incorrect.',
        },
      ]);
    }
    sauvegarderComptesDemo(
      comptes.map((c) =>
        c.utilisateur.email.toLowerCase() === utilisateur.email.toLowerCase()
          ? { ...c, motDePasse: nouveauMotDePasse }
          : c,
      ),
    );
    notifier('Mot de passe modifié avec succès.', 'foret');
  };

  const deconnecter = async (): Promise<void> => {
    if (API_MODE === 'live') {
      try {
        await apiComptes.deconnexion();
      } catch {
        // Ignorer si la session était déjà expirée côté serveur
      }
      definirJetonAcces(null);
      setBeneficiaires([]);
      setAdresses([]);
      setCommandes([]);
    }
    setUtilisateur(null);
    notifier('Vous êtes déconnecté.');
  };

  const mettreAJourProfil = async (
    patch: Partial<Utilisateur> & { mot_de_passe?: string },
  ): Promise<void> => {
    if (API_MODE === 'live') {
      const maj = await apiComptes.modifierProfil({
        prenom: patch.prenom,
        nom: patch.nom,
        telephone: patch.telephone,
        mot_de_passe: patch.mot_de_passe,
      });
      setUtilisateur(mapperUtilisateurApi(maj));
      notifier('Profil mis à jour.', 'foret');
      return;
    }
    setUtilisateur((prev) => (prev ? { ...prev, ...patch } : prev));
    notifier('Profil mis à jour.', 'foret');
  };

  // --- CATALOGUE & QUARTIERS (Back-office local tant que US-131 n'est pas fusionné) ---

  const basculerVisibiliteSoin = (soinId: number) => {
    setSoins((prev) => prev.map((s) => (s.id === soinId ? { ...s, visible: !s.visible } : s)));
    notifier('Catalogue mis à jour.');
  };

  const mettreAJourPrixSoin = (soinId: number, prix: number) => {
    setSoins((prev) => prev.map((s) => (s.id === soinId ? { ...s, prix } : s)));
    notifier('Tarif mis à jour.', 'foret');
  };

  const basculerQuartierDesservi = (quartierId: number) => {
    setQuartiers((prev) =>
      prev.map((q) => (q.id === quartierId ? { ...q, desservi: !q.desservi } : q)),
    );
    notifier('Zone desservie mise à jour.');
  };

  // --- PROCHES & ADRESSES ---

  const ajouterBeneficiaire = async (b: Omit<Beneficiaire, 'id'>): Promise<Beneficiaire> => {
    if (API_MODE === 'live') {
      const anneeNaissance = b.age > 0 ? new Date().getFullYear() - b.age : null;
      const dateNaissance = anneeNaissance ? `${anneeNaissance}-01-01` : null;
      const cree = await apiComptes.ajouterProche({
        prenom: b.prenom,
        nom: b.nom,
        lien: b.lien,
        telephone: b.telephone,
        date_naissance: dateNaissance,
      });
      const mappe: Beneficiaire = {
        ...mapperProcheApi(cree),
        lien: b.lien,
        age: b.age,
        allergies: b.allergies,
        notes: b.notes,
      };
      setBeneficiaires((prev) => [...prev, mappe]);
      notifier(`${mappe.prenom} ajouté aux proches.`, 'foret');
      return mappe;
    }

    const nouveau: Beneficiaire = { ...b, id: Date.now() };
    setBeneficiaires((prev) => [...prev, nouveau]);
    notifier(`${nouveau.prenom} ajouté aux proches.`, 'foret');
    return nouveau;
  };

  const supprimerBeneficiaire = async (id: number): Promise<void> => {
    if (API_MODE === 'live') {
      await apiComptes.supprimerProche(id);
    }
    setBeneficiaires((prev) => prev.filter((b) => b.id !== id));
    notifier('Proche retiré du carnet.');
  };

  const ajouterAdresse = async (a: Omit<Adresse, 'id'>): Promise<Adresse> => {
    if (API_MODE === 'live') {
      const benefId = a.beneficiaire_id || beneficiaires[0]?.id;
      if (!benefId) {
        throw new ErreurApi(400, [
          { champ: null, code: 'beneficiaire_requis', message: 'Aucun bénéficiaire trouvé sur votre compte.' },
        ]);
      }
      const cree = await apiGeo.ajouterAdresse(benefId, {
        libelle: a.libelle,
        quartier: a.quartier_id,
        description: `${a.quartier_nom} — ${a.repere}`,
        repere: a.repere,
        telephone_sur_place: a.telephone,
        latitude: a.lat,
        longitude: a.lng,
      });
      const mappee = mapperAdresseApi(cree, quartiers);
      setAdresses((prev) => [...prev, mappee]);
      notifier('Adresse enregistrée.', 'foret');
      return mappee;
    }

    const nouvelle: Adresse = { ...a, id: Date.now() };
    setAdresses((prev) => [...prev, nouvelle]);
    notifier('Adresse enregistrée.', 'foret');
    return nouvelle;
  };

  const supprimerAdresse = async (id: number): Promise<void> => {
    if (API_MODE === 'live') {
      await apiGeo.supprimerAdresse(id);
    }
    setAdresses((prev) => prev.filter((a) => a.id !== id));
    notifier('Adresse supprimée.');
  };

  // --- COMMANDES & PAIEMENTS ---

  const creerCommande = async (input: NouvelleCommandeInput): Promise<Commande> => {
    if (API_MODE === 'live') {
      // 1. Utiliser l'adresse existante si sélectionnée, sinon enregistrer l'adresse pour ce bénéficiaire
      let adresseId = input.adresse_id;
      const existante = adresses.find(
        (a) =>
          a.beneficiaire_id === input.beneficiaire.id &&
          a.quartier_id === input.quartier.id &&
          a.repere.trim().toLowerCase() === input.repere.trim().toLowerCase(),
      );
      if (!adresseId && existante) {
        adresseId = existante.id;
      }
      if (!adresseId) {
        const cree = await apiGeo.ajouterAdresse(input.beneficiaire.id, {
          libelle: `Domicile ${input.quartier.nom}`,
          quartier: input.quartier.id,
          description: `${input.quartier.nom} — ${input.repere}`,
          repere: input.repere,
          telephone_sur_place: input.telephone,
          latitude: input.lat ?? input.quartier.lat,
          longitude: input.lng ?? input.quartier.lng,
        });
        adresseId = cree.id;
        setAdresses((prev) => [...prev, mapperAdresseApi(cree, quartiers)]);
      }

      // 2. Créer la commande côté Django
      const commandeApi = await apiOrdres.creerCommande({
        beneficiaire: input.beneficiaire.id,
        adresse: adresseId,
        soin: input.soin.id,
        date_soin: input.date_soin,
        heure_debut: extraireHeureDebutCreneau(input.creneau),
        besoin: input.besoin,
        urgente: input.urgence,
      });

      // 3. Lancer le paiement associé (à la visite ou Mobile Money)
      const numeroPayeur =
        input.moyen_paiement === 'mtn_momo' || input.moyen_paiement === 'orange_money'
          ? input.telephone_paiement || input.telephone
          : undefined;
      const paiementApi = await apiPaiements.payerCommande(
        commandeApi.id,
        input.moyen_paiement,
        numeroPayeur,
      );

      const commandeMappee = mapperCommandeApi({
        ...commandeApi,
        paiement: paiementApi,
      });
      setCommandes((prev) => [commandeMappee, ...prev]);
      notifier(`Commande ${commandeMappee.reference} enregistrée !`, 'foret');
      return commandeMappee;
    }

    const num = 422 + commandes.length;
    const estVisite = input.moyen_paiement === 'a_la_visite';
    const nouvelle: Commande = {
      id: Date.now(),
      reference: `MA-26-0${num}`,
      soin_id: input.soin.id,
      soin_nom: input.soin.nom,
      categorie_nom: input.soin.categorie_nom,
      beneficiaire_id: input.beneficiaire.id,
      beneficiaire_nom: `${input.beneficiaire.prenom} ${input.beneficiaire.nom}`,
      date_soin: input.date_soin,
      creneau: input.creneau,
      urgence: input.urgence,
      quartier_nom: input.quartier.nom,
      repere: input.repere,
      telephone: input.telephone,
      besoin: input.besoin,
      montant_soin: input.soin.prix,
      frais_deplacement: input.quartier.frais_deplacement,
      montant_total: input.soin.prix + input.quartier.frais_deplacement,
      moyen_paiement: input.moyen_paiement,
      statut_paiement: estVisite ? 'a_encaisser' : 'paye',
      statut: estVisite ? 'a_confirmer' : 'sans_soignant',
      cree_le: new Date().toISOString(),
    };
    setCommandes((prev) => [nouvelle, ...prev]);
    notifier(`Commande ${nouvelle.reference} confirmée ! E-mail envoyé.`, 'foret');
    return nouvelle;
  };

  const annulerCommande = async (id: number, motif?: string): Promise<void> => {
    if (API_MODE === 'live') {
      const maj = await apiOrdres.annulerCommande(id, motif);
      const mappee = mapperCommandeApi(maj);
      setCommandes((prev) => prev.map((c) => (c.id === id ? mappee : c)));
      notifier('Commande annulée. Un e-mail de confirmation a été envoyé.');
      return;
    }
    setCommandes((prev) => prev.map((c) => (c.id === id ? { ...c, statut: 'annulee' } : c)));
    notifier('Commande annulée. Un e-mail de confirmation a été envoyé.');
  };

  const reprogrammerCommande = async (
    id: number,
    date_soin: string,
    creneau: string,
  ): Promise<void> => {
    if (API_MODE === 'live') {
      const maj = await apiOrdres.reprogrammerCommande(
        id,
        date_soin,
        extraireHeureDebutCreneau(creneau),
      );
      const mappee = mapperCommandeApi(maj);
      setCommandes((prev) => prev.map((c) => (c.id === id ? mappee : c)));
      notifier('Créneau reprogrammé avec succès.', 'foret');
      return;
    }
    setCommandes((prev) => prev.map((c) => (c.id === id ? { ...c, date_soin, creneau } : c)));
    notifier('Créneau reprogrammé avec succès.', 'foret');
  };

  const affecterSoignant = (commandeId: number, soignantId: number) => {
    const soignant = SOIGNANTS_DEMO.find((s) => s.id === soignantId);
    if (!soignant) return;
    let benef = '';
    setCommandes((prev) =>
      prev.map((c) => {
        if (c.id !== commandeId) return c;
        benef = c.beneficiaire_nom;
        return {
          ...c,
          statut: 'affectee',
          soignant_id: soignant.id,
          soignant_nom: `${soignant.prenom} ${soignant.nom}`,
          soignant_metier: soignant.metier_libelle,
          soignant_note: soignant.note,
          eta_minutes: 15,
        };
      }),
    );
    notifier(`${soignant.prenom} est prévenu · ${benef} reçoit un e-mail.`, 'nuit');
  };

  const changerStatutCommande = (commandeId: number, statut: StatutCommande) => {
    setCommandes((prev) => prev.map((c) => (c.id === commandeId ? { ...c, statut } : c)));
    notifier('Statut de la commande mis à jour.');
  };

  // --- DEVIS ENTREPRISES ---

  const creerDevis = async (input: NouveauDevisInput): Promise<DemandeDevis> => {
    if (API_MODE === 'live') {
      const rep = await apiDevis.creerDemande(input);
      const nouveau: DemandeDevis = {
        id: Date.now(),
        reference: rep.reference ?? `DEV-${Date.now().toString().slice(-5)}`,
        ...input,
        statut: 'nouvelle',
        cree_le: new Date().toISOString(),
      };
      setDevis((prev) => [nouveau, ...prev]);
      notifier(rep.message || `Demande ${nouveau.reference} enregistrée.`, 'foret');
      return nouveau;
    }

    const num = 20 + devis.length;
    const nouveau: DemandeDevis = {
      id: Date.now(),
      reference: `DEV-26-0${num}`,
      ...input,
      statut: 'nouvelle',
      cree_le: new Date().toISOString(),
    };
    setDevis((prev) => [nouveau, ...prev]);
    notifier(`Demande ${nouveau.reference} enregistrée. La coordinatrice est prévenue.`, 'foret');
    return nouveau;
  };

  const changerStatutDevis = (id: number, statut: StatutDevis) => {
    setDevis((prev) => prev.map((d) => (d.id === id ? { ...d, statut } : d)));
    notifier('Statut du devis mis à jour.');
  };

  // --- MESSAGES ADMINISTRATEUR ---

  const envoyerMessageAdmin = (input: NouveauMessageAdminInput): MessageAdmin => {
    const nouveau: MessageAdmin = {
      id: Date.now(),
      nom: input.nom.trim(),
      telephone: input.telephone.trim(),
      email: input.email?.trim() || undefined,
      sujet: input.sujet.trim(),
      message: input.message.trim(),
      lu: false,
      cree_le: new Date().toISOString(),
    };
    setMessagesAdmin((prev) => {
      const maj = [nouveau, ...prev];
      try {
        window.localStorage.setItem(CLE_MESSAGES_ADMIN, JSON.stringify(maj));
      } catch {
        // Ignore storage quota errors
      }
      return maj;
    });
    notifier('Message envoyé à l’administrateur ! Il vous répondra rapidement.', 'foret');
    return nouveau;
  };

  const marquerMessageAdminLu = (id: number) => {
    setMessagesAdmin((prev) => {
      const maj = prev.map((m) => (m.id === id ? { ...m, lu: true } : m));
      try {
        window.localStorage.setItem(CLE_MESSAGES_ADMIN, JSON.stringify(maj));
      } catch {
        // Ignore storage quota errors
      }
      return maj;
    });
    notifier('Message marqué comme traité.');
  };

  const value = useMemo<AppStateContextValue>(
    () => ({
      apiMode: API_MODE,
      backendConnecte,
      sessionChargee,
      utilisateur,
      role,
      changerRoleDemo,
      connecter,
      demanderCodeConnexion,
      connecterParCode,
      demanderInscription,
      validerInscription,
      renvoyerCodeVerification,
      motDePasseOublie,
      reinitialiserMotDePasse,
      changerMotDePasse,
      deconnecter,
      mettreAJourProfil,
      categories,
      soins,
      basculerVisibiliteSoin,
      mettreAJourPrixSoin,
      quartiers,
      basculerQuartierDesservi,
      soignants: SOIGNANTS_DEMO,
      beneficiaires,
      ajouterBeneficiaire,
      supprimerBeneficiaire,
      adresses,
      ajouterAdresse,
      supprimerAdresse,
      commandes,
      creerCommande,
      annulerCommande,
      reprogrammerCommande,
      affecterSoignant,
      changerStatutCommande,
      planSoins: PLAN_SOINS_SEMAINE,
      journalVisites: JOURNAL_VISITES,
      devis,
      creerDevis,
      changerStatutDevis,
      messagesAdmin,
      envoyerMessageAdmin,
      marquerMessageAdminLu,
      toasts,
      notifier,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      backendConnecte,
      sessionChargee,
      utilisateur,
      categories,
      soins,
      quartiers,
      beneficiaires,
      adresses,
      commandes,
      devis,
      messagesAdmin,
      toasts,
    ],
  );

  return <AppStateContext.Provider value={value}>{children}</AppStateContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAppState() {
  const ctx = useContext(AppStateContext);
  if (!ctx) {
    throw new Error('useAppState doit être utilisé dans AppStateProvider');
  }
  return ctx;
}
