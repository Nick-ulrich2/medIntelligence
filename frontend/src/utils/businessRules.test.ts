import { describe, expect, it } from 'vitest';
import { CATALOGUE_SOINS, QUARTIERS_DOUALA } from '../data/mockData';
import { formatDuree, formatFCFA, lienWhatsApp } from './format';

describe('Règles métier MedAssist+ V1a', () => {
  it('formate les montants en FCFA avec séparateur français', () => {
    expect(formatFCFA(5000)).toMatch(/5[\s\u202f]000 F/);
    expect(formatFCFA(12500, false)).toMatch(/12[\s\u202f]500 FCFA/);
  });

  it('formate les durées en minutes et en heures', () => {
    expect(formatDuree(15, 20)).toBe('15–20 min');
    expect(formatDuree(45, null)).toBe('45 min');
    expect(formatDuree(660, 720)).toBe('11–12 h');
  });

  it('génère un lien WhatsApp encodé vers le numéro Douala', () => {
    const url = lienWhatsApp('Bonjour Douala');
    expect(url).toContain('https://wa.me/237698185832?text=');
    expect(url).toContain('Bonjour%20Douala');
  });

  it('contient bien les 30 quartiers de Douala dont les zones desservies et hors zone (US-109)', () => {
    expect(QUARTIERS_DOUALA).toHaveLength(30);
    const desservis = QUARTIERS_DOUALA.filter((q) => q.desservi);
    const horsZone = QUARTIERS_DOUALA.filter((q) => !q.desservi);
    expect(desservis.length).toBeGreaterThanOrEqual(10);
    expect(horsZone.length).toBeGreaterThan(0);
  });

  it('calcule correctement le total soin + frais de déplacement sans majoration sur garde de nuit', () => {
    const gardeNuit = CATALOGUE_SOINS.find((s) => s.slug === 'garde-malade-de-nuit');
    const bonamoussadi = QUARTIERS_DOUALA.find((q) => q.nom === 'Bonamoussadi');
    expect(gardeNuit).toBeDefined();
    expect(gardeNuit?.majoration_horaire_applicable).toBe(false);
    expect((gardeNuit?.prix ?? 0) + (bonamoussadi?.frais_deplacement ?? 0)).toBe(20500);
  });
});
