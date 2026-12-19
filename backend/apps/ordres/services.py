"""Commandes de soins à domicile (US-109, US-111, US-131).

Chaque action applique ses règles, enregistre le changement de statut dans l'historique et
prévient par e-mail le compte qui a passé la commande (jamais le compte guichet : la
coordinatrice prévient ces clients par téléphone ou WhatsApp).

Le paiement est géré par l'app paiements : c'est elle qui confirmera la commande
(confirmer_commande) et qui l'annulera faute de paiement (annuler_automatiquement).
"""

from datetime import datetime, timedelta

from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import transaction
from django.utils import formats, timezone
from django.utils.translation import gettext_lazy as _

from catalogue import selectors as catalogue_selectors
from catalogue import services as catalogue_services
from catalogue.tarification import CRENEAUX, taux_majoration
from comptes import selectors as comptes_selectors
from comptes.models import Consentement, LienAidant, Utilisateur
from core.telephone import normaliser_telephone_si_valide
from notifications.models import EnvoiEmail
from notifications.services import envoyer_email
from ordres import selectors
from ordres.models import (
    DELAI_MODIFICATION_CLIENT,
    FUSEAU_DOUALA,
    Commande,
    HistoriqueStatut,
    METIERS_COMPETENTS,
    LigneCommande,
    Soignant,
)

# Le créneau doit commencer au moins 30 minutes après la commande (le délai d'annulation),
# et au plus 90 jours après.
DELAI_MINIMUM = DELAI_MODIFICATION_CLIENT
HORIZON_JOURS = 90

LIBELLES_CRENEAUX = dict(CRENEAUX)

Statut = Commande.Statut

# Statuts où le client peut encore annuler ou reprogrammer (et seulement plus de 30 min avant).
STATUTS_MODIFIABLES_CLIENT = (Statut.NOUVELLE, Statut.CONFIRMEE, Statut.SOIGNANT_AFFECTE)



def _erreur(champ, message, code, **params):
    erreur = ValidationError(message, code=code, params=params or None)
    return ValidationError({champ: erreur}) if champ else erreur


# --- Contrôles ------------------------------------------------------------------------------


def _verifier_creneau(date_soin, heure_debut, maintenant=None):
    if heure_debut not in LIBELLES_CRENEAUX:
        raise _erreur('heure_debut', _('Choisissez un créneau de la liste.'), 'creneau_invalide')
    maintenant = maintenant or timezone.now()
    debut = datetime.combine(date_soin, heure_debut, tzinfo=FUSEAU_DOUALA)
    if debut < maintenant + DELAI_MINIMUM:
        raise _erreur(
            'heure_debut',
            _('Ce créneau commence trop tôt. Choisissez un créneau qui débute dans plus de 30 minutes.'),
            'creneau_trop_proche',
        )
    if date_soin > timezone.localdate(maintenant, FUSEAU_DOUALA) + timedelta(days=HORIZON_JOURS):
        raise _erreur(
            'date_soin',
            _('On peut réserver au plus %(jours)s jours à l\'avance.'),
            'date_trop_lointaine',
            jours=HORIZON_JOURS,
        )


def _verifier_client_peut_modifier(commande, action):
    if commande.statut not in STATUTS_MODIFIABLES_CLIENT or not commande.client_peut_modifier():
        raise _erreur(
            None,
            _("Cette commande ne peut plus être %(action)s. Contactez-nous sur WhatsApp."),
            'modification_impossible',
            action=action,
        )


def _est_guichet(compte):
    return compte.role == Utilisateur.Role.GUICHET


# --- E-mails --------------------------------------------------------------------------------


def _contexte_email(commande, **extra):
    ligne = selectors.premiere_ligne(commande)
    soignant = commande.soignant
    return {
        'prenom': commande.compte.prenom,
        'reference': commande.reference,
        'beneficiaire': str(commande.beneficiaire),
        'soin': ligne.nom_soin if ligne else '',
        'date': formats.date_format(commande.date_soin, 'l j F Y'),
        'creneau': str(LIBELLES_CRENEAUX[commande.heure_debut]),
        'adresse': f'{commande.adresse.nom_quartier}, {commande.adresse.description} ({commande.adresse.repere})',
        'total': commande.total,
        'soignant': f'{soignant.prenom} ({soignant.get_metier_display()})' if soignant else '',
        'besoin': commande.besoin,
        'urgente': commande.urgente,
        **extra,
    }


def _prevenir_compte(commande, type_email, **extra):
    if _est_guichet(commande.compte):
        return
    envoyer_email(type_email, commande.compte.email, _contexte_email(commande, **extra), commande=commande)


def _alerter_coordination(commande):
    if settings.EMAIL_COORDINATION:
        envoyer_email(
            EnvoiEmail.Type.ALERTE_NOUVELLE_COMMANDE,
            settings.EMAIL_COORDINATION,
            _contexte_email(commande, compte=str(commande.compte), guichet=_est_guichet(commande.compte)),
            commande=commande,
        )


# --- Historique -----------------------------------------------------------------------------


def _changer_statut(commande, nouveau_statut, auteur, commentaire='', champs=()):
    """Enregistre le nouveau statut (et les champs modifiés) puis la ligne d'historique."""
    ancien_statut = commande.statut
    commande.statut = nouveau_statut
    commande.full_clean()
    commande.save(update_fields=['statut', *champs, 'date_modification'])
    HistoriqueStatut.objects.create(
        commande=commande,
        ancien_statut=ancien_statut,
        nouveau_statut=nouveau_statut,
        auteur=auteur,
        commentaire=commentaire[:255],
    )


def _exiger_statut(commande, *statuts):
    if commande.statut not in statuts:
        raise _erreur(
            None,
            _('Action impossible : la commande est « %(statut)s ».'),
            'statut_incompatible',
            statut=commande.get_statut_display(),
        )


# --- Patient --------------------------------------------------------------------------------


def passer_commande(
    compte, *, beneficiaire, adresse, soin, date_soin, heure_debut, besoin='', urgente=False
):
    """Crée une commande au statut « nouvelle », avec ses montants figés.

    Le compte doit être aidant du bénéficiaire, l'adresse doit être une adresse active de ce
    bénéficiaire dans un quartier desservi, et le soin doit être visible.
    """
    if not _est_guichet(compte) and not comptes_selectors.a_consenti(compte, Consentement.Type.DONNEES_SANTE):
        raise _erreur(
            None,
            _(
                'Pour commander un soin, acceptez le traitement de vos données de santé '
                'dans votre profil.'
            ),
            'consentement_requis',
        )
    if not LienAidant.objects.filter(aidant=compte, beneficiaire=beneficiaire).exists():
        raise _erreur('beneficiaire', _('Choisissez une personne de votre liste.'), 'beneficiaire_inconnu')
    if adresse.beneficiaire_id != beneficiaire.pk or adresse.archivee:
        raise _erreur('adresse', _("Choisissez une adresse du carnet de cette personne."), 'adresse_invalide')
    if not adresse.quartier_id or not adresse.quartier.desservi:
        raise _erreur(
            'adresse', _("Nous n'intervenons pas encore dans ce quartier."), 'quartier_non_desservi'
        )
    if not catalogue_selectors.soins_visibles().filter(pk=soin.pk).exists():
        raise _erreur('soin', _("Ce soin n'est plus proposé."), 'soin_indisponible')
    _verifier_creneau(date_soin, heure_debut)
    if selectors.commande_en_double(beneficiaire, soin, date_soin, heure_debut):
        raise _erreur(
            None,
            _('Une commande identique existe déjà pour cette personne sur ce créneau.'),
            'commande_en_double',
        )
    prix = catalogue_services.calculer_prix(soin, adresse.quartier, date_soin, heure_debut)

    commande = Commande(
        compte=compte,
        beneficiaire=beneficiaire,
        adresse=adresse,
        date_soin=date_soin,
        heure_debut=heure_debut,
        besoin=besoin.strip(),
        urgente=urgente,
        frais_deplacement=prix.frais_deplacement,
        total=prix.total,
    )
    commande.full_clean()
    with transaction.atomic():
        commande.save()
        ligne = LigneCommande(
            commande=commande,
            soin=soin,
            nom_soin=soin.nom,
            nombre_visites=soin.nombre_visites,
            prix_soin=prix.prix_soin,
            taux_majoration=prix.taux_majoration,
            montant_majoration=prix.montant_majoration,
            montant=prix.montant_soin,
        )
        ligne.full_clean()
        ligne.save()
        HistoriqueStatut.objects.create(commande=commande, nouveau_statut=Statut.NOUVELLE, auteur=compte)
        _prevenir_compte(commande, EnvoiEmail.Type.COMMANDE_RECUE)
        _alerter_coordination(commande)
    return commande


def annuler_par_client(commande, *, motif):
    """Annulation par le compte qui a passé la commande, plus de 30 minutes avant le créneau."""
    _verifier_client_peut_modifier(commande, _('annulée'))
    return _annuler(commande, motif=motif, auteur=commande.compte)


def reprogrammer_commande(commande, *, date_soin, heure_debut, auteur=None):
    """Déplace la commande sur un autre jour ou créneau, au même tarif.

    Sans `auteur`, c'est le client : il doit s'y prendre plus de 30 minutes avant le créneau.
    Avec `auteur`, c'est la coordinatrice (client au téléphone, soignant en retard) : la limite
    des 30 minutes ne s'applique pas à l'ancien créneau.
    Si le nouveau créneau n'a pas la même majoration, le client annule et repasse une commande.
    Un soignant déjà affecté est retiré : la coordinatrice en affecte un pour le nouveau créneau.
    """
    if auteur is None:
        _verifier_client_peut_modifier(commande, _('reprogrammée'))
    else:
        _exiger_statut(commande, *STATUTS_MODIFIABLES_CLIENT)
    if (date_soin, heure_debut) == (commande.date_soin, commande.heure_debut):
        raise _erreur('heure_debut', _('Choisissez un autre jour ou un autre créneau.'), 'creneau_identique')
    _verifier_creneau(date_soin, heure_debut)
    ligne = selectors.premiere_ligne(commande)
    if selectors.commande_en_double(commande.beneficiaire, ligne.soin, date_soin, heure_debut, commande):
        raise _erreur(
            None,
            _('Une commande identique existe déjà pour cette personne sur ce créneau.'),
            'commande_en_double',
        )
    nouveau_taux = taux_majoration(
        heure_debut,
        catalogue_selectors.est_dimanche_ou_ferie(date_soin),
        ligne.soin.majoration_horaire_applicable,
    )
    if nouveau_taux != ligne.taux_majoration:
        raise _erreur(
            'heure_debut',
            _(
                "Ce créneau n'a pas le même tarif (majoration de soirée, de nuit, du dimanche ou d'un "
                'jour férié). Pour le choisir, annulez cette commande et passez-en une nouvelle.'
            ),
            'tarif_different',
        )

    ancien = f'{formats.date_format(commande.date_soin, "d/m/Y")} {LIBELLES_CRENEAUX[commande.heure_debut]}'
    commande.date_soin, commande.heure_debut = date_soin, heure_debut
    nouveau = f'{formats.date_format(date_soin, "d/m/Y")} {LIBELLES_CRENEAUX[heure_debut]}'
    commentaire = f'Reprogrammée : {ancien} → {nouveau}'
    nouveau_statut = commande.statut
    if commande.statut == Statut.SOIGNANT_AFFECTE:
        commande.soignant = None
        nouveau_statut = Statut.CONFIRMEE
    with transaction.atomic():
        _changer_statut(
            commande,
            nouveau_statut,
            auteur or commande.compte,
            commentaire,
            champs=('date_soin', 'heure_debut', 'soignant'),
        )
        _prevenir_compte(commande, EnvoiEmail.Type.COMMANDE_REPROGRAMMEE, ancien_creneau=ancien)
    return commande


# --- Coordination et automatismes -----------------------------------------------------------


def confirmer_commande(commande, auteur=None):
    """Passe la commande à « confirmée » (paiement réussi ou paiement à la visite choisi)."""
    _exiger_statut(commande, Statut.NOUVELLE)
    with transaction.atomic():
        _changer_statut(commande, Statut.CONFIRMEE, auteur)
    return commande


def affecter_soignant(commande, soignant, auteur):
    """Affecte (ou change) le soignant d'une commande confirmée."""
    _exiger_statut(commande, Statut.CONFIRMEE, Statut.SOIGNANT_AFFECTE)
    if not soignant.actif:
        raise _erreur('soignant', _("Ce soignant n'est plus actif."), 'soignant_inactif')
    ligne = selectors.premiere_ligne(commande)
    if soignant.metier not in METIERS_COMPETENTS[ligne.soin.intervenant]:
        raise _erreur(
            'soignant',
            _('Ce soin demande au minimum : %(metier)s.'),
            'soignant_non_qualifie',
            metier=ligne.soin.get_intervenant_display(),
        )
    if selectors.soignant_occupe(soignant, commande.date_soin, commande.heure_debut, commande):
        raise _erreur('soignant', _('Ce soignant a déjà une visite sur ce créneau.'), 'soignant_indisponible')
    if commande.soignant_id == soignant.pk:
        return commande
    commentaire = f'Soignant : {soignant}'
    commande.soignant = soignant
    with transaction.atomic():
        _changer_statut(commande, Statut.SOIGNANT_AFFECTE, auteur, commentaire, champs=('soignant',))
        _prevenir_compte(commande, EnvoiEmail.Type.SOIGNANT_AFFECTE)
    return commande


def demarrer_soin(commande, auteur):
    """Le soignant est sur place."""
    _exiger_statut(commande, Statut.SOIGNANT_AFFECTE)
    with transaction.atomic():
        _changer_statut(commande, Statut.EN_COURS, auteur)
    return commande


def terminer_soin(commande, auteur):
    """Le soin est fait. « Démarrer » peut être sauté si la coordinatrice ne l'a pas noté à temps."""
    _exiger_statut(commande, Statut.SOIGNANT_AFFECTE, Statut.EN_COURS)
    with transaction.atomic():
        _changer_statut(commande, Statut.TERMINEE, auteur)
        _prevenir_compte(commande, EnvoiEmail.Type.SOIN_TERMINE)
    return commande


def definir_urgence(commande, *, urgente, auteur):
    """Coche ou décoche « urgente ». La trace va dans l'historique (statut inchangé)."""
    _exiger_statut(commande, *[s for s in Statut if s not in Commande.STATUTS_FINAUX])
    if commande.urgente == urgente:
        return commande
    commande.urgente = urgente
    commentaire = 'Marquée urgente' if urgente else "N'est plus urgente"
    with transaction.atomic():
        _changer_statut(commande, commande.statut, auteur, commentaire, champs=('urgente',))
    return commande


def annuler_par_coordination(commande, *, motif, auteur):
    """Annulation par la coordinatrice, à tout moment avant la fin du soin."""
    _exiger_statut(commande, *[s for s in Statut if s not in Commande.STATUTS_FINAUX])
    return _annuler(commande, motif=motif, auteur=auteur)


def annuler_automatiquement(commande, *, motif):
    """Annulation sans auteur (ex. paiement non abouti après 30 minutes)."""
    _exiger_statut(commande, Statut.NOUVELLE)
    return _annuler(commande, motif=motif, auteur=None)


def _annuler(commande, *, motif, auteur):
    motif = (motif or '').strip()
    if not motif:
        raise _erreur('motif', _("Indiquez le motif d'annulation."), 'required')
    commande.motif_annulation = motif[:255]
    commande.annulee_par = auteur
    commande.date_annulation = timezone.now()
    with transaction.atomic():
        _changer_statut(
            commande,
            Statut.ANNULEE,
            auteur,
            motif,
            champs=('motif_annulation', 'annulee_par', 'date_annulation'),
        )
        _prevenir_compte(commande, EnvoiEmail.Type.COMMANDE_ANNULEE, motif=motif)
    return commande


# --- Soignants ------------------------------------------------------------------------------

CHAMPS_SOIGNANT = ('prenom', 'nom', 'metier', 'telephone', 'actif')


def _enregistrer_soignant(soignant, champs):
    inconnus = set(champs) - set(CHAMPS_SOIGNANT)
    if inconnus:
        raise TypeError(f'Champs non modifiables : {", ".join(sorted(inconnus))}')
    for champ, valeur in champs.items():
        if champ == 'telephone' and valeur:
            valeur = normaliser_telephone_si_valide(valeur.strip())
        setattr(soignant, champ, valeur.strip() if isinstance(valeur, str) else valeur)
    soignant.full_clean()
    soignant.save()
    return soignant


def creer_soignant(**champs):
    return _enregistrer_soignant(Soignant(), champs)


def modifier_soignant(soignant, **champs):
    """Modifie un soignant. Pour le désactiver, il ne doit plus avoir de visite à venir :
    la coordinatrice réaffecte d'abord ses commandes."""
    if champs.get('actif') is False and soignant.actif:
        a_venir = selectors.visites_a_venir(soignant).count()
        if a_venir:
            raise _erreur(
                'actif',
                _('Ce soignant a encore %(nombre)s visite(s) à venir : réaffectez-les avant de le désactiver.'),
                'soignant_a_des_visites',
                nombre=a_venir,
            )
    return _enregistrer_soignant(soignant, champs)
