"""Demandes de devis : couverture d'événement (US-129) et médecine du travail (US-130).

Le formulaire est public. La coordinatrice prépare le devis hors de la plateforme, l'envoie
elle-même par e-mail, puis note ici le montant et la suite (gagnée ou perdue).
"""

from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import transaction
from django.utils import formats, timezone
from django.utils.translation import gettext_lazy as _

from core.telephone import normaliser_telephone_si_valide
from devis.models import DemandeDevis, HistoriqueDevis
from notifications.models import EnvoiEmail
from notifications.services import envoyer_email

Statut = DemandeDevis.Statut
Type = DemandeDevis.Type

CHAMPS_COMMUNS = (
    'organisation',
    'nom_contact',
    'fonction_contact',
    'telephone',
    'email',
    'quartier',
    'quartier_precise',
    'adresse_lieu',
    'date_debut',
    'besoin',
)
CHAMPS_PAR_TYPE = {
    Type.EVENEMENT: (
        'date_fin',
        'heure_debut',
        'heure_fin',
        'type_evenement',
        'type_evenement_precise',
        'nombre_participants',
    ),
    Type.MEDECINE_TRAVAIL: ('nombre_employes', 'secteur', 'secteur_precise'),
}
OBLIGATOIRES_PAR_TYPE = {
    Type.EVENEMENT: ('type_evenement', 'date_debut', 'nombre_participants'),
    Type.MEDECINE_TRAVAIL: ('nombre_employes', 'secteur'),
}
DELAI_REPONSE = _('sous 48 heures ouvrées')


def _erreur(champ, message, code, **params):
    erreur = ValidationError(message, code=code, params=params or None)
    return ValidationError({champ: erreur}) if champ else erreur


def _requis():
    return ValidationError(_('Ce champ est obligatoire.'), code='required')


def _verifier(type_demande, champs):
    erreurs = {}
    for champ in OBLIGATOIRES_PAR_TYPE[type_demande]:
        if champs.get(champ) in (None, ''):
            erreurs[champ] = [_requis()]
    quartier, precise = champs.get('quartier'), champs.get('quartier_precise', '')
    if (quartier is None) == (not precise):
        erreurs['quartier'] = [
            ValidationError(
                _('Choisissez un quartier de la liste, ou précisez le lieu si vous choisissez « Autre ».'),
                code='lieu_invalide',
            )
        ]
    if champs.get('type_evenement') == DemandeDevis.TypeEvenement.AUTRE and not champs.get('type_evenement_precise'):
        erreurs['type_evenement_precise'] = [_requis()]
    if champs.get('secteur') == DemandeDevis.Secteur.AUTRE and not champs.get('secteur_precise'):
        erreurs['secteur_precise'] = [_requis()]
    date_debut = champs.get('date_debut')
    if date_debut and date_debut < timezone.localdate():
        erreurs['date_debut'] = [ValidationError(_('Cette date est déjà passée.'), code='date_passee')]
    date_fin = champs.get('date_fin')
    if date_debut and date_fin and date_fin < date_debut:
        erreurs['date_fin'] = [
            ValidationError(_('La date de fin doit être le jour du début ou après.'), code='date_fin_invalide')
        ]
    if erreurs:
        raise ValidationError(erreurs)


def _contexte_email(demande):
    lieu = f'{demande.nom_lieu}, {demande.adresse_lieu}'
    if demande.est_evenement:
        detail = demande.type_evenement_precise or demande.get_type_evenement_display()
        effectif = f'{demande.nombre_participants} participants'
    else:
        detail = demande.secteur_precise or demande.get_secteur_display()
        effectif = f'{demande.nombre_employes} employés'
    return {
        'nom_contact': demande.nom_contact,
        'organisation': demande.organisation,
        'reference': demande.reference,
        'type': demande.get_type_display(),
        'detail': detail,
        'effectif': effectif,
        'lieu': lieu,
        'date': formats.date_format(demande.date_debut, 'l j F Y') if demande.date_debut else '',
        'date_fin': formats.date_format(demande.date_fin, 'l j F Y') if demande.date_fin else '',
        'besoin': demande.besoin,
        'telephone': demande.telephone,
        'email': demande.email,
        'canal': demande.get_canal_display(),
        'hors_liste': demande.est_hors_liste,
        'delai': str(DELAI_REPONSE),
    }


def soumettre_demande(*, type, compte=None, canal=DemandeDevis.Canal.SITE, auteur=None, **champs):
    """Enregistre une demande de devis, envoie l'accusé de réception au demandeur et l'alerte à
    la coordination. Les champs propres à l'autre type de demande sont ignorés.

    `compte` : le compte du demandeur, s'il était connecté. `auteur` : la coordinatrice qui
    saisit une demande reçue par téléphone ou WhatsApp (vide pour le formulaire public).
    """
    if type not in CHAMPS_PAR_TYPE:
        raise _erreur('type', _('Choisissez un type de demande.'), 'invalid_choice')
    autorises = set(CHAMPS_COMMUNS) | set(CHAMPS_PAR_TYPE[type])
    champs = {
        cle: (valeur.strip() if isinstance(valeur, str) else valeur)
        for cle, valeur in champs.items()
        if cle in autorises
    }
    if champs.get('telephone'):
        champs['telephone'] = normaliser_telephone_si_valide(champs['telephone'])
    _verifier(type, champs)

    demande = DemandeDevis(type=type, compte=compte, canal=canal, **champs)
    demande.full_clean()
    with transaction.atomic():
        demande.save()
        HistoriqueDevis.objects.create(demande=demande, nouveau_statut=Statut.NOUVELLE, auteur=auteur)
        contexte = _contexte_email(demande)
        envoyer_email(EnvoiEmail.Type.ACCUSE_RECEPTION_DEVIS, demande.email, contexte, demande_devis=demande)
        if settings.EMAIL_COORDINATION:
            envoyer_email(
                EnvoiEmail.Type.ALERTE_NOUVELLE_DEMANDE_DEVIS,
                settings.EMAIL_COORDINATION,
                contexte,
                demande_devis=demande,
            )
    return demande


# --- Suivi par la coordinatrice -------------------------------------------------------------


def _changer_statut(demande, nouveau_statut, auteur, commentaire=''):
    ancien_statut = demande.statut
    demande.statut = nouveau_statut
    demande.full_clean()
    with transaction.atomic():
        demande.save()
        HistoriqueDevis.objects.create(
            demande=demande,
            ancien_statut=ancien_statut,
            nouveau_statut=nouveau_statut,
            auteur=auteur,
            commentaire=commentaire[:255],
        )
    return demande


def _exiger_statut(demande, *statuts):
    if demande.statut not in statuts:
        raise _erreur(
            None,
            _('Action impossible : la demande est « %(statut)s ».'),
            'statut_incompatible',
            statut=demande.get_statut_display(),
        )


def envoyer_devis(demande, *, montant, auteur):
    """Note le devis envoyé par la coordinatrice. Un nouvel envoi remplace le montant (devis révisé)."""
    _exiger_statut(demande, Statut.NOUVELLE, Statut.DEVIS_ENVOYE)
    if not montant or montant <= 0:
        raise _erreur('montant', _('Le montant du devis doit être supérieur à 0.'), 'montant_invalide')
    revise = demande.statut == Statut.DEVIS_ENVOYE
    demande.montant_devis = montant
    demande.date_envoi_devis = timezone.now()
    montant_lisible = f'{montant:,} FCFA'.replace(',', ' ')
    commentaire = f'Devis révisé : {montant_lisible}' if revise else f'Devis : {montant_lisible}'
    return _changer_statut(demande, Statut.DEVIS_ENVOYE, auteur, commentaire)


def marquer_gagnee(demande, *, auteur):
    _exiger_statut(demande, Statut.DEVIS_ENVOYE)
    return _changer_statut(demande, Statut.GAGNEE, auteur)


def marquer_perdue(demande, *, motif, auteur, commentaire=''):
    """Demande perdue, avec ou sans devis envoyé. Un commentaire est obligatoire pour « Autre »."""
    _exiger_statut(demande, Statut.NOUVELLE, Statut.DEVIS_ENVOYE)
    if motif not in DemandeDevis.MotifPerte.values:
        raise _erreur('motif', _('Choisissez un motif de perte.'), 'invalid_choice')
    commentaire = (commentaire or '').strip()
    if motif == DemandeDevis.MotifPerte.AUTRE and not commentaire:
        raise _erreur('commentaire', _('Expliquez le motif « Autre ».'), 'required')
    demande.motif_perte = motif
    demande.commentaire_perte = commentaire[:255]
    return _changer_statut(demande, Statut.PERDUE, auteur, demande.get_motif_perte_display())
