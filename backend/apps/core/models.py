from django.db import models
from django.utils.translation import gettext_lazy as _


class ModeleHorodate(models.Model):
    """Modèle de base : ajoute la date de création et la date de dernière modification.

    Abstrait : il ne crée pas de table, ses champs sont copiés dans chaque modèle qui en hérite.
    """

    date_creation = models.DateTimeField(_('date de création'), auto_now_add=True, editable=False)
    date_modification = models.DateTimeField(_('date de modification'), auto_now=True, editable=False)

    class Meta:
        abstract = True
