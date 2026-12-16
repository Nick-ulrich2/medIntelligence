import phonenumbers
from django.core.exceptions import ValidationError
from django.utils.translation import gettext_lazy as _

# Pays utilisé quand un numéro est saisi sans indicatif (ex. « 690 00 00 00 »).
REGION_TELEPHONE_PAR_DEFAUT = 'CM'


def normaliser_telephone(valeur):
    """Renvoie le numéro au format international E.164 (ex. « +237690000000 »).

    Lève ValidationError si le numéro n'est pas valide.
    """
    try:
        numero = phonenumbers.parse(str(valeur), REGION_TELEPHONE_PAR_DEFAUT)
    except phonenumbers.NumberParseException:
        numero = None
    if numero is None or not phonenumbers.is_valid_number(numero):
        raise ValidationError(_('Numéro de téléphone invalide.'), code='telephone_invalide')
    return phonenumbers.format_number(numero, phonenumbers.PhoneNumberFormat.E164)


def valider_telephone(valeur):
    """Validateur de champ Django : refuse un numéro invalide."""
    normaliser_telephone(valeur)


def normaliser_telephone_si_valide(valeur):
    """Pour la méthode clean() d'un modèle : normalise un numéro valide et laisse un numéro
    invalide tel quel. Le validateur du champ signale déjà l'erreur, une seule fois."""
    try:
        return normaliser_telephone(valeur)
    except ValidationError:
        return valeur
