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

  toasts: ToastMessage[];
  notifier: (texte: string, variante?: ToastMessage['variante']) => void;
}

const AppStateContext = createContext<AppStateContextValue | null>(null);

export function AppStateProvider({ children }: { children: ReactNode }) {
  const [utilisateur, setUtilisateur] = useState<Utilisateur | null>(UTILISATEURS_DEMO.patient);
  const [soins, setSoins] = useState<Soin[]>(CATALOGUE_SOINS);
  const [quartiers, setQuartiers] = useState<Quartier[]>(QUARTIERS_DOUALA);
  const [beneficiaires, setBeneficiaires] = useState<Beneficiaire[]>(BENEFICIAIRES_DEMO);
  const [adresses, setAdresses] = useState<Adresse[]>(ADRESSES_DEMO);
  const [commandes, setCommandes] = useState<Commande[]>(COMMANDES_INITIALES);
  const [devis, setDevis] = useState<DemandeDevis[]>(DEVIS_INITIAUX);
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
      toasts,
      notifier,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [utilisateur, soins, quartiers, beneficiaires, adresses, commandes, devis, toasts],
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
