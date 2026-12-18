"""Lectures de geo, utilisées par l'API et par les autres apps."""

from comptes.models import Beneficiaire
from geo.models import Adresse, Quartier


def quartiers():
    """Les quartiers de la liste, desservis ou non, par ordre alphabétique."""
    return Quartier.objects.order_by('nom')


def beneficiaire_de(utilisateur, beneficiaire_id):
    """Bénéficiaire dont l'utilisateur est aidant (sa fiche « moi-même » comprise).
    Lève Beneficiaire.DoesNotExist sinon."""
    return Beneficiaire.objects.filter(liens_aidant__aidant=utilisateur).distinct().get(pk=beneficiaire_id)


def adresses_actives(beneficiaire):
    """Carnet d'adresses du bénéficiaire, sans les adresses archivées."""
    return (
        Adresse.objects.filter(beneficiaire=beneficiaire, archivee=False)
        .select_related('quartier')
        .order_by('date_creation', 'pk')
    )


def adresse_de(utilisateur, adresse_id):
    """Adresse active d'un bénéficiaire dont l'utilisateur est aidant.
    Lève Adresse.DoesNotExist sinon."""
    return (
        Adresse.objects.filter(archivee=False, beneficiaire__liens_aidant__aidant=utilisateur)
        .select_related('quartier')
        .distinct()
        .get(pk=adresse_id)
    )


def adresse_utilisee(adresse):
    """Vrai si une commande a déjà été passée à cette adresse."""
    return adresse.commandes.exists()
