import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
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

interface NouvelleCommandeInput {
  soin: Soin;
  beneficiaire: Beneficiaire;
  date_soin: string;
  creneau: string;
  urgence: boolean;
  quartier: Quartier;
  repere: string;
  telephone: string;
  besoin: string;
  moyen_paiement: MoyenPaiement;
}

interface NouveauDevisInput {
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

const CLE_MESSAGES_ADMIN = 'medassist_messages_admin';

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

interface AppStateContextValue {
  utilisateur: Utilisateur | null;
  role: RoleUtilisateur;
  changerRoleDemo: (role: RoleUtilisateur) => void;
  connecter: (email: string, role?: 'patient' | 'coordinatrice') => void;
  inscrire: (data: { prenom: string; nom: string; email: string; telephone: string }) => void;
  deconnecter: () => void;
  mettreAJourProfil: (patch: Partial<Utilisateur>) => void;

  categories: CategorieSoin[];
  soins: Soin[];
  basculerVisibiliteSoin: (soinId: number) => void;
  mettreAJourPrixSoin: (soinId: number, prix: number) => void;

  quartiers: Quartier[];
  basculerQuartierDesservi: (quartierId: number) => void;

  soignants: Soignant[];
  beneficiaires: Beneficiaire[];
  ajouterBeneficiaire: (b: Omit<Beneficiaire, 'id'>) => Beneficiaire;
  supprimerBeneficiaire: (id: number) => void;

  adresses: Adresse[];
  ajouterAdresse: (a: Omit<Adresse, 'id'>) => void;
  supprimerAdresse: (id: number) => void;

  commandes: Commande[];
  creerCommande: (input: NouvelleCommandeInput) => Commande;
  annulerCommande: (id: number) => void;
  reprogrammerCommande: (id: number, date: string, creneau: string) => void;
  affecterSoignant: (commandeId: number, soignantId: number) => void;
  changerStatutCommande: (commandeId: number, statut: StatutCommande) => void;

  planSoins: PlanSoinCellule[];
  journalVisites: VisiteJournal[];

  devis: DemandeDevis[];
  creerDevis: (input: NouveauDevisInput) => DemandeDevis;
  changerStatutDevis: (id: number, statut: StatutDevis) => void;

  messagesAdmin: MessageAdmin[];
  envoyerMessageAdmin: (input: NouveauMessageAdminInput) => MessageAdmin;
  marquerMessageAdminLu: (id: number) => void;

  toasts: ToastMessage[];
  notifier: (texte: string, variante?: ToastMessage['variante']) => void;
}

const AppStateContext = createContext<AppStateContextValue | null>(null);

export function AppStateProvider({ children }: { children: ReactNode }) {
  const [utilisateur, setUtilisateur] = useState<Utilisateur | null>(null);
  const [soins, setSoins] = useState<Soin[]>(CATALOGUE_SOINS);
  const [quartiers, setQuartiers] = useState<Quartier[]>(QUARTIERS_DOUALA);
  const [beneficiaires, setBeneficiaires] = useState<Beneficiaire[]>(BENEFICIAIRES_DEMO);
  const [adresses, setAdresses] = useState<Adresse[]>(ADRESSES_DEMO);
  const [commandes, setCommandes] = useState<Commande[]>(COMMANDES_INITIALES);
  const [devis, setDevis] = useState<DemandeDevis[]>(DEVIS_INITIAUX);
  const [messagesAdmin, setMessagesAdmin] = useState<MessageAdmin[]>(chargerMessagesAdmin);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const notifier = (texte: string, variante: ToastMessage['variante'] = 'nuit') => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev, { id, texte, variante }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  };

  const role: RoleUtilisateur = utilisateur?.role ?? 'visiteur';

  const changerRoleDemo = (nouveauRole: RoleUtilisateur) => {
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

  const connecter = (email: string, cibleRole: 'patient' | 'coordinatrice' = 'patient') => {
    const base =
      email.toLowerCase().includes('brigitte') || email.toLowerCase().includes('admin')
        ? UTILISATEURS_DEMO.coordinatrice
        : UTILISATEURS_DEMO[cibleRole];
    setUtilisateur({ ...base, email });
    notifier(`Bienvenue ${base.prenom} !`, 'foret');
  };

  const inscrire = (data: { prenom: string; nom: string; email: string; telephone: string }) => {
    setUtilisateur({
      id: Date.now(),
      prenom: data.prenom,
      nom: data.nom,
      email: data.email,
      telephone: data.telephone,
      role: 'patient',
      email_verifie: true,
      consentement_donnees_sante: true,
      consentement_date: new Date().toISOString(),
    });
    notifier('Compte vérifié et créé avec succès !', 'foret');
  };

  const deconnecter = () => {
    setUtilisateur(null);
    notifier('Vous êtes déconnecté.');
  };

  const mettreAJourProfil = (patch: Partial<Utilisateur>) => {
    setUtilisateur((prev) => (prev ? { ...prev, ...patch } : prev));
    notifier('Profil mis à jour.', 'foret');
  };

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

  const ajouterBeneficiaire = (b: Omit<Beneficiaire, 'id'>): Beneficiaire => {
    const nouveau: Beneficiaire = { ...b, id: Date.now() };
    setBeneficiaires((prev) => [...prev, nouveau]);
    notifier(`${nouveau.prenom} ajouté aux proches.`, 'foret');
    return nouveau;
  };

  const supprimerBeneficiaire = (id: number) => {
    setBeneficiaires((prev) => prev.filter((b) => b.id !== id));
    notifier('Proche retiré du carnet.');
  };

  const ajouterAdresse = (a: Omit<Adresse, 'id'>) => {
    setAdresses((prev) => [...prev, { ...a, id: Date.now() }]);
    notifier('Adresse enregistrée.', 'foret');
  };

  const supprimerAdresse = (id: number) => {
    setAdresses((prev) => prev.filter((a) => a.id !== id));
    notifier('Adresse supprimée.');
  };

  const creerCommande = (input: NouvelleCommandeInput): Commande => {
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

  const annulerCommande = (id: number) => {
    setCommandes((prev) => prev.map((c) => (c.id === id ? { ...c, statut: 'annulee' } : c)));
    notifier('Commande annulée. Un e-mail de confirmation a été envoyé.');
  };

  const reprogrammerCommande = (id: number, date_soin: string, creneau: string) => {
    setCommandes((prev) =>
      prev.map((c) => (c.id === id ? { ...c, date_soin, creneau } : c)),
    );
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

  const creerDevis = (input: NouveauDevisInput): DemandeDevis => {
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
      utilisateur,
      role,
      changerRoleDemo,
      connecter,
      inscrire,
      deconnecter,
      mettreAJourProfil,
      categories: CATEGORIES_SOINS,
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
    [utilisateur, soins, quartiers, beneficiaires, adresses, commandes, devis, messagesAdmin, toasts],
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
