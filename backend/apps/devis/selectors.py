"""Lectures de devis, utilisées par l'API et par les autres apps."""

from devis.models import DemandeDevis


def demandes(statut=None):
    """Demandes de devis, les plus récentes d'abord (pour le back-office)."""
    demandes = DemandeDevis.objects.select_related('quartier').order_by('-date_creation', '-pk')
    return demandes.filter(statut=statut) if statut else demandes
