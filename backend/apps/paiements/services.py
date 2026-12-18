"""Paiement des commandes (US-120, critère 4 de l'US-109).

- À la visite : la tentative est « à encaisser » et la commande est confirmée tout de suite.
  La coordinatrice la marque « encaissée » après la visite.
- Mobile Money : la tentative est « en attente » pendant que le payeur valide sur son téléphone.
  L'agrégateur répond par une notification (webhook) : « réussi » confirme la commande.
- Une commande encore « nouvelle » 30 minutes après sa création est annulée
  (annuler_commandes_impayees, lancée toutes les 5 minutes par le serveur).
- Le remboursement est fait à la main hors de la plateforme, puis enregistré ici.
"""

import logging
from dataclasses import dataclass
from datetime import timedelta

from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import transaction
from django.utils import timezone
from django.utils.translation import gettext_lazy as _

from comptes.models import Utilisateur
from core.telephone import normaliser_telephone_si_valide
from notifications.models import EnvoiEmail
from notifications.services import envoyer_email
from ordres import services as ordres_services
from ordres.models import Commande
from paiements import selectors
from paiements.fournisseurs import ErreurFournisseur, Notification, fournisseur, fournisseur_actif
from paiements.models import EvenementPaiement, Paiement

logger = logging.getLogger(__name__)

Moyen = Paiement.Moyen
Statut = Paiement.Statut

# Une tentative Mobile Money sans réponse au bout de 5 minutes est vérifiée, puis expirée.
DELAI_EXPIRATION_TENTATIVE = timedelta(minutes=5)
# Une commande toujours « nouvelle » 30 minutes après sa création est annulée.
DELAI_PAIEMENT_COMMANDE = timedelta(minutes=30)
MOTIF_PAIEMENT_NON_ABOUTI = 'Paiement non abouti'

# Statuts de commande où la coordinatrice peut marquer un paiement à la visite comme encaissé.
STATUTS_COMMANDE_ENCAISSEMENT = (
    Commande.Statut.SOIGNANT_AFFECTE,
    Commande.Statut.EN_COURS,
    Commande.Statut.TERMINEE,
)


def _erreur(champ, message, code, **params):
    erreur = ValidationError(message, code=code, params=params or None)
    return ValidationError({champ: erreur}) if champ else erreur


def moyens_disponibles():
    """Moyens proposés au patient : le Mobile Money seulement si l'interrupteur est activé."""
    moyens = [Moyen.A_LA_VISITE]
    if settings.PAIEMENT_MOBILE_MONEY_ACTIF:
        moyens = [*Paiement.MOYENS_MOBILE_MONEY, *moyens]
    return moyens


# --- E-mails --------------------------------------------------------------------------------


def _envoyer_recu(paiement):
    commande = paiement.commande
    if commande.compte.role == Utilisateur.Role.GUICHET:
        return
    envoyer_email(
        EnvoiEmail.Type.PAIEMENT_RECU,
        commande.compte.email,
        {
            'prenom': commande.compte.prenom,
            'reference': commande.reference,
            'montant': paiement.montant,
            'moyen': paiement.get_moyen_display(),
            'mode_encaissement': paiement.get_mode_encaissement_display() if paiement.mode_encaissement else '',
            'reference_paiement': paiement.reference_fournisseur or str(paiement.reference),
            'date': timezone.localtime(paiement.date_paiement or paiement.date_encaissement).strftime('%d/%m/%Y %H:%M'),
            'commande_annulee': commande.statut == Commande.Statut.ANNULEE,
        },
        commande=commande,
    )


def _alerter_paiement_commande_annulee(paiement, double=False):
    if not settings.EMAIL_COORDINATION:
        return
    envoyer_email(
        EnvoiEmail.Type.ALERTE_PAIEMENT_COMMANDE_ANNULEE,
        settings.EMAIL_COORDINATION,
        {
            'reference': paiement.commande.reference,
            'montant': paiement.montant,
            'moyen': paiement.get_moyen_display(),
            'numero_payeur': paiement.numero_payeur,
            'reference_paiement': paiement.reference_fournisseur or str(paiement.reference),
            'double': double,
        },
        commande=paiement.commande,
    )


# --- Patient --------------------------------------------------------------------------------


def payer_commande(commande, *, moyen, numero_payeur=''):
    """Lance le paiement d'une commande « nouvelle » et renvoie la tentative créée."""
    if commande.statut != Commande.Statut.NOUVELLE:
        raise _erreur(None, _('Cette commande ne peut plus être payée.'), 'commande_non_payable')
    if moyen not in moyens_disponibles():
        raise _erreur('moyen', _("Ce moyen de paiement n'est pas disponible pour le moment."), 'moyen_indisponible')
    if selectors.a_un_paiement_valable(commande):
        raise _erreur(None, _('Cette commande est déjà payée.'), 'deja_payee')
    en_attente = selectors.tentative_en_attente(commande)
    if en_attente is not None:
        verifier_tentative(en_attente)
        if en_attente.statut == Statut.EN_ATTENTE:
            raise _erreur(
                None,
                _('Un paiement est déjà en cours : validez-le sur votre téléphone, ou réessayez dans quelques minutes.'),
                'paiement_en_cours',
            )
        if en_attente.statut == Statut.REUSSI:
            raise _erreur(None, _('Cette commande est déjà payée.'), 'deja_payee')

    paiement = Paiement(commande=commande, moyen=moyen, montant=commande.total)
    if moyen == Moyen.A_LA_VISITE:
        paiement.statut = Statut.A_ENCAISSER
        paiement.full_clean()
        with transaction.atomic():
            paiement.save()
            ordres_services.confirmer_commande(commande, auteur=commande.compte)
        return paiement

    paiement.numero_payeur = normaliser_telephone_si_valide(numero_payeur.strip()) if numero_payeur else ''
    if not paiement.numero_payeur:
        raise _erreur('numero_payeur', _('Indiquez le numéro qui va payer.'), 'required')
    connecteur = fournisseur_actif()
    paiement.fournisseur = connecteur.nom
    paiement.full_clean()
    paiement.save()
    try:
        paiement.reference_fournisseur = connecteur.demander_paiement(paiement)
    except ErreurFournisseur:
        logger.exception('Demande de paiement refusée par %s', connecteur.nom)
        paiement.statut = Statut.ECHOUE
        paiement.save(update_fields=['statut', 'date_modification'])
        raise _erreur(
            None,
            _(
                'Le paiement Mobile Money est momentanément indisponible. Réessayez dans quelques minutes '
                'ou choisissez le paiement à la visite.'
            ),
            'fournisseur_indisponible',
        )
    paiement.save(update_fields=['reference_fournisseur', 'date_modification'])
    return paiement


# --- Réponses de l'agrégateur ---------------------------------------------------------------


# Issue de appliquer_resultat.
APPLIQUE, IGNORE, EN_DOUBLE = 'applique', 'ignore', 'en_double'


def appliquer_resultat(paiement, resultat, *, commission=None, reference_fournisseur=''):
    """Applique la réponse de l'agrégateur à une tentative.

    Renvoie APPLIQUE, IGNORE (tentative déjà réglée) ou EN_DOUBLE (l'argent est reçu alors que
    la commande a déjà un paiement valable : la tentative ne change pas, la coordination est
    prévenue et rembourse).
    """
    with transaction.atomic():
        paiement = Paiement.objects.select_for_update().get(pk=paiement.pk)
        if resultat == 'reussi' and paiement.statut in (Statut.EN_ATTENTE, Statut.ECHOUE, Statut.EXPIRE):
            return _paiement_reussi(paiement, commission, reference_fournisseur)
        if resultat == 'echoue' and paiement.statut == Statut.EN_ATTENTE:
            paiement.statut = Statut.ECHOUE
            paiement.save(update_fields=['statut', 'date_modification'])
            return APPLIQUE
    return IGNORE


def _paiement_reussi(paiement, commission, reference_fournisseur):
    commande = Commande.objects.select_for_update().select_related('compte').get(pk=paiement.commande_id)
    paiement.commande = commande
    if selectors.a_un_paiement_valable(commande, sauf=paiement):
        logger.error('Paiement en double pour la commande %s (%s)', commande.reference, paiement.reference)
        _alerter_paiement_commande_annulee(paiement, double=True)
        return EN_DOUBLE
    paiement.statut = Statut.REUSSI
    paiement.date_paiement = timezone.now()
    if commission is not None:
        paiement.commission = commission
    if reference_fournisseur:
        paiement.reference_fournisseur = reference_fournisseur
    paiement.full_clean()
    paiement.save()
    if commande.statut == Commande.Statut.NOUVELLE:
        ordres_services.confirmer_commande(commande)
    elif commande.statut == Commande.Statut.ANNULEE:
        _alerter_paiement_commande_annulee(paiement)
    _envoyer_recu(paiement)
    return APPLIQUE


def traiter_notification(nom_fournisseur, notification: Notification):
    """Enregistre la notification reçue telle quelle, puis l'applique. Un doublon est ignoré."""
    evenement, cree = EvenementPaiement.objects.get_or_create(
        fournisseur=nom_fournisseur,
        identifiant=notification.identifiant[:100],
        defaults={'contenu': notification.contenu, 'signature_valide': notification.signature_valide},
    )
    if not cree and evenement.traite:
        return evenement
    if not notification.signature_valide:
        evenement.erreur = 'Signature invalide : message ignoré.'
        evenement.save(update_fields=['erreur'])
        return evenement
    paiement = _paiement_de_la_notification(nom_fournisseur, notification)
    if paiement is None:
        evenement.erreur = 'Aucun paiement ne correspond à ce message.'
        evenement.save(update_fields=['erreur'])
        return evenement
    issue = appliquer_resultat(
        paiement,
        notification.resultat,
        commission=notification.commission,
        reference_fournisseur=notification.reference_fournisseur,
    )
    evenement.paiement = paiement
    evenement.erreur = (
        'Paiement en double : la commande a déjà un paiement valable. À rembourser.' if issue == EN_DOUBLE else ''
    )
    evenement.traite = True
    evenement.date_traitement = timezone.now()
    evenement.save(update_fields=['paiement', 'traite', 'erreur', 'date_traitement'])
    return evenement


def _paiement_de_la_notification(nom_fournisseur, notification):
    paiements = Paiement.objects.filter(fournisseur=nom_fournisseur)
    if notification.reference:
        try:
            return paiements.get(reference=notification.reference)
        except (Paiement.DoesNotExist, ValidationError):
            pass
    if notification.reference_fournisseur:
        return paiements.filter(reference_fournisseur=notification.reference_fournisseur).first()
    return None


def verifier_tentative(paiement, maintenant=None):
    """Tentative en attente depuis plus de 5 minutes : on demande son état à l'agrégateur,
    et on la note « expirée » s'il n'a toujours pas de réponse."""
    maintenant = maintenant or timezone.now()
    if paiement.statut != Statut.EN_ATTENTE or paiement.date_creation > maintenant - DELAI_EXPIRATION_TENTATIVE:
        return paiement
    try:
        resultat = fournisseur(paiement.fournisseur).consulter(paiement)
    except (ErreurFournisseur, KeyError):
        logger.exception('Impossible de consulter la tentative %s', paiement.reference)
        resultat = 'en_attente'
    if resultat in ('reussi', 'echoue'):
        appliquer_resultat(paiement, resultat)
        paiement.refresh_from_db()
        return paiement
    Paiement.objects.filter(pk=paiement.pk, statut=Statut.EN_ATTENTE).update(
        statut=Statut.EXPIRE, date_modification=timezone.now()
    )
    paiement.refresh_from_db()
    return paiement


@dataclass
class Bilan:
    tentatives_expirees: int = 0
    commandes_annulees: int = 0


def annuler_commandes_impayees(maintenant=None):
    """Expire les tentatives sans réponse, puis annule les commandes encore « nouvelles »
    30 minutes après leur création. Une commande dont une tentative vient d'être lancée
    attend la fin de cette tentative (au plus 5 minutes de plus)."""
    maintenant = maintenant or timezone.now()
    bilan = Bilan()
    for paiement in Paiement.objects.filter(
        statut=Statut.EN_ATTENTE, date_creation__lte=maintenant - DELAI_EXPIRATION_TENTATIVE
    ):
        if verifier_tentative(paiement, maintenant).statut == Statut.EXPIRE:
            bilan.tentatives_expirees += 1
    commandes = Commande.objects.filter(
        statut=Commande.Statut.NOUVELLE, date_creation__lte=maintenant - DELAI_PAIEMENT_COMMANDE
    ).exclude(paiements__statut=Statut.EN_ATTENTE)
    for commande in commandes:
        ordres_services.annuler_automatiquement(commande, motif=MOTIF_PAIEMENT_NON_ABOUTI)
        bilan.commandes_annulees += 1
    return bilan


# --- Coordination ---------------------------------------------------------------------------


def marquer_encaisse(paiement, *, mode_encaissement, auteur):
    """La coordinatrice note qu'un paiement à la visite a été reçu (espèces ou Mobile Money)."""
    if paiement.moyen != Moyen.A_LA_VISITE or paiement.statut != Statut.A_ENCAISSER:
        raise _erreur(None, _("Ce paiement n'est pas à encaisser."), 'statut_incompatible')
    if paiement.commande.statut not in STATUTS_COMMANDE_ENCAISSEMENT:
        raise _erreur(
            None,
            _("Le paiement s'encaisse une fois le soignant affecté (commande « %(statut)s »)."),
            'statut_incompatible',
            statut=paiement.commande.get_statut_display(),
        )
    paiement.statut = Statut.ENCAISSE
    paiement.mode_encaissement = mode_encaissement
    paiement.encaisse_par = auteur
    paiement.date_encaissement = timezone.now()
    paiement.full_clean()
    with transaction.atomic():
        paiement.save()
        _envoyer_recu(paiement)
    return paiement


def enregistrer_remboursement(paiement, *, montant, motif, auteur):
    """Enregistre un remboursement fait à la main (transfert Mobile Money, espèces)."""
    if paiement.statut not in (Statut.REUSSI, Statut.ENCAISSE):
        raise _erreur(None, _("Seul un paiement reçu peut être remboursé."), 'statut_incompatible')
    if not 0 < montant <= paiement.montant:
        raise _erreur(
            'montant',
            _('Le montant remboursé doit être compris entre 1 et %(montant)s FCFA.'),
            'montant_invalide',
            montant=paiement.montant,
        )
    motif = (motif or '').strip()
    if not motif:
        raise _erreur('motif', _('Indiquez le motif du remboursement.'), 'required')
    paiement.statut = Statut.REMBOURSE
    paiement.montant_rembourse = montant
    paiement.motif_remboursement = motif[:255]
    paiement.rembourse_par = auteur
    paiement.date_remboursement = timezone.now()
    paiement.full_clean()
    paiement.save()
    return paiement
