import { describe, expect, it } from 'vitest';
import {
  ErreurApi,
  extraireErreursChamps,
  extraireHeureDebutCreneau,
  mapperCatalogueApi,
  mapperCommandeApi,
  mapperProcheApi,
  mapperQuartierApi,
  mapperRelationVersDjango,
  mapperTypeDevisVersDjango,
  mapperUtilisateurApi,
  normaliserTelephoneCameroun,
} from '../services/api';

describe('Normalisation et mappers API Django (/api/v1/)', () => {
  it('normalise les numéros camerounais vers le format E.164 attendu par Django', () => {
    expect(normaliserTelephoneCameroun('699 41 20 18')).toBe('+237699412018');
    expect(normaliserTelephoneCameroun('+237 6 99 41 20 18')).toBe('+237699412018');
    expect(normaliserTelephoneCameroun('237677112233')).toBe('+237677112233');
    expect(normaliserTelephoneCameroun('00237 655-00-11-22')).toBe('+237655001122');
  });

  it("extrait l'heure de début HH:MM depuis un libellé de créneau", () => {
    expect(extraireHeureDebutCreneau('08 h 30 – 10 h 30')).toBe('08:30');
    expect(extraireHeureDebutCreneau('6 h 30 – 08 h 30')).toBe('06:30');
    expect(extraireHeureDebutCreneau('14:30 – 16:30')).toBe('14:30');
  });

  it('extrait proprement les erreurs par champ et globales renvoyées par Django', () => {
    const err = new ErreurApi(400, [
      { champ: 'email', code: 'deja_utilise', message: 'Cet e-mail est déjà pris.' },
      { champ: 'mot_de_passe', code: 'trop_court', message: 'Au moins 8 caractères.' },
      { champ: null, code: 'invalide', message: 'Vérifiez votre saisie.' },
    ]);
    const res = extraireErreursChamps(err, { mot_de_passe: 'motDePasse' });
    expect(res.global).toBe('Vérifiez votre saisie.');
    expect(res.champs).toEqual({
      email: 'Cet e-mail est déjà pris.',
      motDePasse: 'Au moins 8 caractères.',
    });
  });

  it('convertit un utilisateur, un proche et un quartier Django vers le modèle frontend', () => {
    const user = mapperUtilisateurApi({
      id: 7,
      telephone: '+237699412018',
      email: 'clarisse@medassist.cm',
      prenom: 'Clarisse',
      nom: 'Ewodo',
      role: 'patient',
      email_verifie: true,
    });
    expect(user.role).toBe('patient');
    expect(user.email_verifie).toBe(true);

    expect(mapperRelationVersDjango('mere')).toBe('parent');
    expect(mapperRelationVersDjango('pere')).toBe('parent');
    expect(mapperRelationVersDjango('conjoint')).toBe('conjoint');

    const proche = mapperProcheApi({
      id: 12,
      prenom: 'Clarisse',
      nom: 'Ewodo',
      date_naissance: null,
      telephone: '+237699412018',
      relation: 'moi_meme',
      est_moi_meme: true,
    });
    expect(proche.lien).toBe('moi');

    const quartier = mapperQuartierApi({
      id: 3,
      nom: 'Bonapriso',
      desservi: true,
      frais_deplacement: 2500,
    });
    expect(quartier.lat).toBeGreaterThan(3.9);
    expect(quartier.lng).toBeGreaterThan(9.6);
  });

  it('convertit le catalogue, les commandes et les types de devis Django', () => {
    const { categories, soins } = mapperCatalogueApi([
      {
        id: 1,
        nom: 'Soins infirmiers',
        soins: [
          {
            id: 10,
            nom: 'Injection IM',
            slug: 'injection-im',
            description: 'Injection intramusculaire.',
            intervenant: { code: 'infirmier', libelle: 'Infirmier' },
            duree: { min: 15, max: 20, texte: '15 – 20 min' },
            prix: 8000,
            precision_tarif: 'Matériel inclus',
            sur_ordonnance: true,
            nombre_visites: 1,
            est_forfait: false,
          },
        ],
      },
    ]);
    expect(categories).toHaveLength(1);
    expect(soins[0].intervenant).toBe('infirmier');

    const cmd = mapperCommandeApi({
      id: 42,
      reference: 'MA-26-0042',
      statut: { code: 'soignant_affecte', libelle: 'Soignant affecté' },
      beneficiaire: { id: 12, prenom: 'Paul', nom: 'Ewodo' },
      adresse: {
        id: 5,
        beneficiaire: 12,
        libelle: 'Maison',
        quartier: 3,
        nom_quartier: 'Bonapriso',
        zone_desservie: true,
        description: 'Bonapriso — Portail bleu',
        repere: 'Portail bleu',
        instructions_acces: '',
        latitude: 4.02,
        longitude: 9.7,
        lien_localisation: '',
        telephone_sur_place: '+237699412018',
      },
      lignes: [
        {
          soin: 10,
          nom_soin: 'Injection IM',
          nombre_visites: 1,
          prix_soin: 8000,
          taux_majoration: 0,
          montant_majoration: 0,
          montant: 8000,
        },
      ],
      date_soin: '2026-12-22',
      heure_debut: '08:30',
      creneau: '08 h 30 – 10 h 30',
      besoin: 'Ordonnance prête',
      urgente: false,
      frais_deplacement: 2500,
      total: 10500,
      soignant: { prenom: 'Jean', metier: 'Infirmier' },
      paiement: {
        reference: 'uuid-123',
        moyen: { code: 'mtn_momo', libelle: 'MTN Mobile Money' },
        statut: { code: 'reussi', libelle: 'Réussi' },
        montant: 10500,
      },
      peut_modifier: true,
      motif_annulation: '',
      date_annulation: null,
      date_creation: '2026-12-20T22:00:00Z',
    });

    expect(cmd.statut).toBe('affectee');
    expect(cmd.statut_paiement).toBe('paye');
    expect(cmd.montant_total).toBe(10500);
    expect(cmd.soignant_nom).toBe('Jean');

    expect(mapperTypeDevisVersDjango('couverture_evenement')).toBe('evenement');
    expect(mapperTypeDevisVersDjango('medecine_travail')).toBe('medecine_travail');
  });
});
