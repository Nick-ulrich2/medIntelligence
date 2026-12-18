from dataclasses import dataclass, field


class ErreurFournisseur(Exception):
    """L'agrégateur ne répond pas ou refuse la demande (panne, clé invalide…)."""


@dataclass(frozen=True)
class Notification:
    """Message de l'agrégateur, traduit dans nos termes.

    `resultat` vaut « reussi », « echoue » ou « en_attente ». `reference` est notre référence
    de tentative (Paiement.reference), quand l'agrégateur la renvoie.
    """

    identifiant: str
    contenu: dict
    signature_valide: bool
    reference: str = ''
    reference_fournisseur: str = ''
    resultat: str = ''
    commission: int | None = None
    extra: dict = field(default_factory=dict)


class Fournisseur:
    nom = ''

    def demander_paiement(self, paiement):
        """Envoie la demande de paiement sur le téléphone du payeur. Renvoie la référence de
        l'agrégateur. Lève ErreurFournisseur en cas de panne ou de refus."""
        raise NotImplementedError

    def consulter(self, paiement):
        """État de la tentative chez l'agrégateur : « reussi », « echoue » ou « en_attente »."""
        raise NotImplementedError

    def lire_notification(self, request):
        """Traduit la requête reçue (webhook) en Notification, en vérifiant sa signature."""
        raise NotImplementedError
