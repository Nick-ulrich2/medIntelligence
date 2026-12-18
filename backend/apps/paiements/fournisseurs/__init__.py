"""Connecteurs des agrégateurs de paiement (Campay, NotchPay…).

Chaque connecteur suit l'interface de base.Fournisseur. Le reste de l'app ne parle qu'à cette
interface : brancher un vrai agrégateur revient à écrire un fichier et à l'ajouter à FOURNISSEURS.
"""

from django.conf import settings

from paiements.fournisseurs.base import ErreurFournisseur, Fournisseur, Notification
from paiements.fournisseurs.simulateur import Simulateur

FOURNISSEURS = {
    Simulateur.nom: Simulateur,
}

__all__ = ['ErreurFournisseur', 'Fournisseur', 'Notification', 'FOURNISSEURS', 'fournisseur', 'fournisseur_actif']


def fournisseur(nom):
    """Connecteur par son nom. Lève KeyError s'il n'existe pas."""
    return FOURNISSEURS[nom]()


def fournisseur_actif():
    return fournisseur(settings.PAIEMENT_FOURNISSEUR)
