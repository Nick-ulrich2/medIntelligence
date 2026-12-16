# Lectures (requêtes) exposées aux autres apps.
from django.core.exceptions import ValidationError
from django.db.models import Case, When

from comptes.models import Consentement, LienAidant, Utilisateur
from core.telephone import normaliser_telephone


def utilisateur_par_identifiant(identifiant):
    """Retrouve un compte par téléphone ou par e-mail (un « @ » désigne un e-mail).
    Renvoie None si aucun compte ne correspond."""
    identifiant = (identifiant or '').strip()
    if not identifiant:
        return None
    if '@' in identifiant:
        return Utilisateur.objects.filter(email__iexact=identifiant).first()
    try:
        telephone = normaliser_telephone(identifiant)
    except ValidationError:
        return None
    return Utilisateur.objects.filter(telephone=telephone).first()


def liens_proches(aidant):
    """Liens de l'aidant avec ses bénéficiaires (fiche et relation), « moi-même » en premier."""
    return (
        LienAidant.objects.filter(aidant=aidant)
        .select_related('beneficiaire')
        .order_by(
            Case(When(relation=LienAidant.Relation.MOI_MEME, then=0), default=1),
            'beneficiaire__prenom',
            'beneficiaire__nom',
        )
    )


def lien_proche(aidant, beneficiaire_id):
    """Lien entre l'aidant et un de ses proches (hors « moi-même »).
    Lève LienAidant.DoesNotExist si ce bénéficiaire n'est pas un proche de l'aidant."""
    return (
        LienAidant.objects.select_related('beneficiaire')
        .exclude(relation=LienAidant.Relation.MOI_MEME)
        .get(aidant=aidant, beneficiaire_id=beneficiaire_id)
    )


def dernier_consentement(utilisateur, type_consentement):
    return Consentement.objects.filter(utilisateur=utilisateur, type=type_consentement).order_by('-date', '-pk').first()


def a_consenti(utilisateur, type_consentement):
    """Vrai si le dernier choix de l'utilisateur pour ce consentement est un accord."""
    dernier = dernier_consentement(utilisateur, type_consentement)
    return dernier is not None and dernier.accorde
