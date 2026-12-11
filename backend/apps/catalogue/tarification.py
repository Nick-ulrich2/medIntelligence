"""Créneaux de passage et taux de majoration.

Les taux sont fixés ici pour la V1a ; ils deviendront modifiables dans l'admin plus tard.
La majoration s'applique au prix du soin seulement (pas aux frais de déplacement).
"""

from datetime import time

from django.db import models
from django.utils.translation import gettext_lazy as _

DUREE_CRENEAU_HEURES = 2

# Début de chaque créneau de 2 h ; les 12 créneaux couvrent toute la journée.
CRENEAUX = [
    (time(6, 30), _('06 h 30 – 08 h 30')),
    (time(8, 30), _('08 h 30 – 10 h 30')),
    (time(10, 30), _('10 h 30 – 12 h 30')),
    (time(12, 30), _('12 h 30 – 14 h 30')),
    (time(14, 30), _('14 h 30 – 16 h 30')),
    (time(16, 30), _('16 h 30 – 18 h 30')),
    (time(18, 30), _('18 h 30 – 20 h 30')),
    (time(20, 30), _('20 h 30 – 22 h 30')),
    (time(22, 30), _('22 h 30 – 00 h 30')),
    (time(0, 30), _('00 h 30 – 02 h 30')),
    (time(2, 30), _('02 h 30 – 04 h 30')),
    (time(4, 30), _('04 h 30 – 06 h 30')),
]


class Tranche(models.TextChoices):
    JOUR = 'jour', _('Jour (06 h 30 – 18 h 30)')
    SOIREE = 'soiree', _('Soirée (18 h 30 – 22 h 30)')
    NUIT = 'nuit', _('Nuit (22 h 30 – 06 h 30)')


# Taux en pourcentage : (tranche, dimanche ou jour férié) -> taux.
TAUX_MAJORATION = {
    (Tranche.JOUR, False): 0,
    (Tranche.SOIREE, False): 20,
    (Tranche.NUIT, False): 50,
    (Tranche.JOUR, True): 20,
    (Tranche.SOIREE, True): 30,
    (Tranche.NUIT, True): 50,
}

# Taux du dimanche et des jours fériés pour les soins sans majoration horaire (gardes-malades).
TAUX_DIMANCHE_FERIE_SANS_HORAIRE = 20


def tranche_du_creneau(heure_debut):
    """Tranche horaire d'un créneau, d'après son heure de début."""
    if time(6, 30) <= heure_debut < time(18, 30):
        return Tranche.JOUR
    if time(18, 30) <= heure_debut < time(22, 30):
        return Tranche.SOIREE
    return Tranche.NUIT


def taux_majoration(heure_debut, dimanche_ou_ferie, majoration_horaire_applicable=True):
    """Taux de majoration (en %) d'un créneau.

    `dimanche_ou_ferie` se juge sur le jour où le créneau commence. Les taux ne
    s'additionnent pas : un seul taux s'applique.
    """
    if not majoration_horaire_applicable:
        return TAUX_DIMANCHE_FERIE_SANS_HORAIRE if dimanche_ou_ferie else 0
    return TAUX_MAJORATION[(tranche_du_creneau(heure_debut), dimanche_ou_ferie)]


def montant_majoration(prix, taux):
    """Montant de la majoration en FCFA entiers, arrondi à l'unité la plus proche (0,5 vers le haut)."""
    return (prix * taux + 50) // 100
