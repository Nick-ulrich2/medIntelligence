"""Lectures de ordres, utilisées par l'API et par les autres apps."""

from django.db.models import Prefetch

from ordres.models import Commande, HistoriqueStatut


def _commandes():
    return Commande.objects.select_related('beneficiaire', 'adresse__quartier', 'soignant').prefetch_related(
        'lignes', 'paiements'
    )


def commandes_du_compte(compte, periode=None):
    """Commandes passées par ce compte.

    `periode` : « a_venir » (pas encore terminées ni annulées, de la plus proche à la plus
    lointaine), « passees » (terminées ou annulées, de la plus récente à la plus ancienne),
    ou None pour toutes.
    """
    commandes = _commandes().filter(compte=compte)
    if periode == 'a_venir':
        return commandes.exclude(statut__in=Commande.STATUTS_FINAUX).order_by('date_soin', 'heure_debut', 'pk')
    if periode == 'passees':
        return commandes.filter(statut__in=Commande.STATUTS_FINAUX).order_by('-date_soin', '-heure_debut', '-pk')
    return commandes.order_by('-date_soin', '-heure_debut', '-pk')


def commande_du_compte(compte, commande_id):
    """Une commande de ce compte, avec son historique. Lève Commande.DoesNotExist sinon."""
    return (
        _commandes()
        .prefetch_related(Prefetch('historique', queryset=HistoriqueStatut.objects.order_by('date', 'pk')))
        .get(compte=compte, pk=commande_id)
    )


def premiere_ligne(commande):
    """Le soin commandé (une seule ligne par commande en V1a)."""
    lignes = list(commande.lignes.all())
    return lignes[0] if lignes else None


def soignant_occupe(soignant, date_soin, heure_debut, sauf_commande=None):
    """Vrai si le soignant a déjà une commande non annulée sur ce créneau."""
    commandes = Commande.objects.filter(soignant=soignant, date_soin=date_soin, heure_debut=heure_debut).exclude(
        statut=Commande.Statut.ANNULEE
    )
    if sauf_commande is not None:
        commandes = commandes.exclude(pk=sauf_commande.pk)
    return commandes.exists()


def commande_en_double(beneficiaire, soin, date_soin, heure_debut, sauf_commande=None):
    """Vrai si ce bénéficiaire a déjà une commande non annulée de ce soin sur ce créneau."""
    commandes = Commande.objects.filter(
        beneficiaire=beneficiaire, lignes__soin=soin, date_soin=date_soin, heure_debut=heure_debut
    ).exclude(statut=Commande.Statut.ANNULEE)
    if sauf_commande is not None:
        commandes = commandes.exclude(pk=sauf_commande.pk)
    return commandes.exists()
