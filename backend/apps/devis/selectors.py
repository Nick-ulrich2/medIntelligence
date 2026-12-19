"""Lectures de devis, utilisées par l'API et par les autres apps."""

from django.db.models import Prefetch, Q

from devis.models import DemandeDevis, HistoriqueDevis


def demandes(*, statuts=None, type_demande=None, recherche=''):
    """Demandes de devis, les plus récentes d'abord (pour le back-office)."""
    demandes = DemandeDevis.objects.select_related('quartier').order_by('-date_creation', '-pk')
    if statuts:
        demandes = demandes.filter(statut__in=statuts)
    if type_demande:
        demandes = demandes.filter(type=type_demande)
    recherche = (recherche or '').strip()
    if recherche:
        demandes = demandes.filter(
            Q(reference__icontains=recherche)
            | Q(organisation__icontains=recherche)
            | Q(nom_contact__icontains=recherche)
            | Q(telephone__icontains=recherche)
            | Q(email__icontains=recherche)
        )
    return demandes


def demande(demande_id):
    """Une demande avec son historique (et ses auteurs). Lève DemandeDevis.DoesNotExist sinon."""
    return (
        DemandeDevis.objects.select_related('quartier', 'compte')
        .prefetch_related(
            Prefetch('historique', queryset=HistoriqueDevis.objects.select_related('auteur').order_by('date', 'pk'))
        )
        .get(pk=demande_id)
    )
