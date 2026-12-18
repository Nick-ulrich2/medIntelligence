"""Calcul du prix d'un soin à domicile (US-108).

Ce calcul sert à l'estimation affichée avant la commande, puis à `ordres`, qui fige les
montants dans la commande au moment où elle est passée.
"""

from dataclasses import dataclass

from django.core.exceptions import ValidationError
from django.utils.translation import gettext_lazy as _

from catalogue import selectors
from catalogue.tarification import CRENEAUX, montant_majoration, taux_majoration

HEURES_CRENEAUX = {heure for heure, _libelle in CRENEAUX}


@dataclass(frozen=True)
class Prix:
    prix_soin: int
    taux_majoration: int
    montant_majoration: int
    frais_deplacement: int

    @property
    def montant_soin(self):
        """Prix du soin majoré (sans les frais de déplacement)."""
        return self.prix_soin + self.montant_majoration

    @property
    def total(self):
        return self.montant_soin + self.frais_deplacement


def calculer_prix(soin, quartier, date_soin, heure_debut):
    """Prix d'un soin pour un quartier, un jour et un créneau.

    La majoration (soirée, nuit, dimanche, jour férié) s'applique au prix du soin seulement ;
    les frais de déplacement du quartier s'ajoutent ensuite. Le jour qui compte est celui où
    le créneau commence. Lève ValidationError si le quartier n'est pas desservi ou si l'heure
    n'est pas le début d'un créneau.
    """
    if heure_debut not in HEURES_CRENEAUX:
        raise ValidationError(
            {'heure_debut': ValidationError(_('Choisissez un créneau de la liste.'), code='creneau_invalide')}
        )
    if not quartier.desservi:
        raise ValidationError(
            {
                'quartier': ValidationError(
                    _("Nous n'intervenons pas encore dans ce quartier."), code='quartier_non_desservi'
                )
            }
        )
    taux = taux_majoration(
        heure_debut,
        selectors.est_dimanche_ou_ferie(date_soin),
        soin.majoration_horaire_applicable,
    )
    return Prix(
        prix_soin=soin.prix,
        taux_majoration=taux,
        montant_majoration=montant_majoration(soin.prix, taux),
        frais_deplacement=quartier.frais_deplacement,
    )
