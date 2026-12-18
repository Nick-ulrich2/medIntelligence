"""Lectures de paiements, utilisées par l'API et par les autres apps."""

from paiements.models import Paiement


def paiements_du_compte(compte):
    """Tentatives de paiement des commandes passées par ce compte, les plus récentes d'abord."""
    return (
        Paiement.objects.filter(commande__compte=compte)
        .select_related('commande')
        .order_by('-date_creation', '-pk')
    )


def paiement_du_compte(compte, reference):
    """Lève Paiement.DoesNotExist si la tentative n'existe pas ou n'est pas à ce compte."""
    return paiements_du_compte(compte).get(reference=reference)


def paiement_actuel(paiements):
    """Parmi les tentatives d'une commande (déjà chargées), celle à montrer au patient :
    la tentative valable s'il y en a une, sinon la plus récente."""
    paiements = sorted(paiements, key=lambda p: (p.date_creation, p.pk), reverse=True)
    for paiement in paiements:
        if paiement.statut in Paiement.STATUTS_VALABLES or paiement.statut == Paiement.Statut.REMBOURSE:
            return paiement
    return paiements[0] if paiements else None


def tentative_en_attente(commande):
    return commande.paiements.filter(statut=Paiement.Statut.EN_ATTENTE).order_by('-date_creation').first()


def a_un_paiement_valable(commande, sauf=None):
    paiements = commande.paiements.filter(statut__in=Paiement.STATUTS_VALABLES)
    if sauf is not None:
        paiements = paiements.exclude(pk=sauf.pk)
    return paiements.exists()
