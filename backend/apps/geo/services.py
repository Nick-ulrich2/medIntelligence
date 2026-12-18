"""Carnet d'adresses des bénéficiaires (US-109).

Règles :
- une adresse est toujours dans un quartier desservi de la liste (pas de « Autre » dans le carnet) ;
- au plus ADRESSES_MAX adresses actives par bénéficiaire ;
- la position GPS, si elle est donnée, doit être dans la zone de Douala ;
- une adresse déjà utilisée par une commande n'est jamais modifiée ni supprimée : on l'archive,
  et la modification crée une nouvelle adresse. Les commandes passées gardent l'ancienne.
"""

from django.core.exceptions import ValidationError
from django.db import transaction
from django.utils import timezone
from django.utils.translation import gettext_lazy as _

from core.telephone import normaliser_telephone_si_valide
from geo import selectors
from geo.models import Adresse

ADRESSES_MAX = 10

# Rectangle large autour de Douala (de Bonabéri à PK 14, de Youpwé à Logbessou), en degrés.
# Il attrape une latitude et une longitude inversées, ou une position (0, 0) sans GPS.
ZONE_DOUALA = {'latitude_min': 3.90, 'latitude_max': 4.20, 'longitude_min': 9.55, 'longitude_max': 9.90}

CHAMPS_ADRESSE = (
    'libelle',
    'quartier',
    'description',
    'repere',
    'instructions_acces',
    'position',
    'lien_localisation',
    'telephone_sur_place',
)


def _verifier_quartier(quartier):
    if quartier is None:
        raise ValidationError({'quartier': ValidationError(_('Choisissez un quartier.'), code='required')})
    if not quartier.desservi:
        raise ValidationError(
            {
                'quartier': ValidationError(
                    _("Nous n'intervenons pas encore dans ce quartier."), code='quartier_non_desservi'
                )
            }
        )


def _verifier_position(position):
    if position is None:
        return
    zone = ZONE_DOUALA
    if not (
        zone['latitude_min'] <= position.y <= zone['latitude_max']
        and zone['longitude_min'] <= position.x <= zone['longitude_max']
    ):
        raise ValidationError(
            {
                'position': ValidationError(
                    _("Cette position n'est pas à Douala. Vérifiez la latitude et la longitude."),
                    code='position_hors_zone',
                )
            }
        )


def _verifier_lien(lien):
    if lien and not lien.lower().startswith('https://'):
        raise ValidationError(
            {
                'lien_localisation': ValidationError(
                    _('Le lien doit commencer par https://.'), code='lien_invalide'
                )
            }
        )


def _nettoyer(champs):
    inconnus = set(champs) - set(CHAMPS_ADRESSE)
    if inconnus:
        raise TypeError(f'Champs non modifiables : {", ".join(sorted(inconnus))}')
    propres = {cle: valeur.strip() if isinstance(valeur, str) else valeur for cle, valeur in champs.items()}
    if propres.get('telephone_sur_place'):
        propres['telephone_sur_place'] = normaliser_telephone_si_valide(propres['telephone_sur_place'])
    return propres


def ajouter_adresse(beneficiaire, **champs):
    """Ajoute une adresse au carnet du bénéficiaire."""
    champs = _nettoyer(champs)
    _verifier_quartier(champs.get('quartier'))
    _verifier_position(champs.get('position'))
    _verifier_lien(champs.get('lien_localisation'))
    if selectors.adresses_actives(beneficiaire).count() >= ADRESSES_MAX:
        raise ValidationError(
            _('Ce carnet contient déjà %(max)s adresses. Supprimez-en une pour en ajouter une autre.'),
            code='trop_d_adresses',
            params={'max': ADRESSES_MAX},
        )
    adresse = Adresse(beneficiaire=beneficiaire, **champs)
    adresse.full_clean()
    adresse.save()
    return adresse


def modifier_adresse(adresse, **champs):
    """Modifie une adresse et la renvoie.

    Si une commande l'a déjà utilisée, elle est archivée et une nouvelle adresse est créée avec
    les modifications : c'est cette nouvelle adresse qui est renvoyée (avec un nouvel id).
    """
    champs = _nettoyer(champs)
    if 'quartier' in champs and champs['quartier'] != adresse.quartier:
        _verifier_quartier(champs['quartier'])
    if 'position' in champs:
        _verifier_position(champs['position'])
    if 'lien_localisation' in champs:
        _verifier_lien(champs['lien_localisation'])

    utilisee = selectors.adresse_utilisee(adresse)
    ancienne_id = adresse.pk
    if utilisee:
        adresse.pk = None
        adresse._state.adding = True
    for champ, valeur in champs.items():
        setattr(adresse, champ, valeur)
    adresse.full_clean()
    with transaction.atomic():
        if utilisee:
            Adresse.objects.filter(pk=ancienne_id).update(archivee=True, date_modification=timezone.now())
        adresse.save()
    return adresse


def retirer_adresse(adresse):
    """Retire une adresse du carnet : supprimée si aucune commande ne l'a utilisée, archivée sinon."""
    if selectors.adresse_utilisee(adresse):
        adresse.archivee = True
        adresse.save(update_fields=['archivee', 'date_modification'])
    else:
        adresse.delete()
