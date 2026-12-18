from django.contrib.gis.db import models
from django.db.models import Q
from django.utils.translation import gettext_lazy as _

from core.models import ModeleHorodate
from core.telephone import normaliser_telephone_si_valide, valider_telephone


class Quartier(ModeleHorodate):
    """Quartier de Douala. L'administrateur coche ceux qui sont desservis (US-122)."""

    nom = models.CharField(_('nom'), max_length=100, unique=True)
    desservi = models.BooleanField(_('desservi'), default=False)
    frais_deplacement = models.PositiveIntegerField(
        _('frais de déplacement (FCFA)'),
        default=0,
        help_text=_('Ajoutés au prix du soin. 0 = pas de frais.'),
    )
    # Vide au lancement ; rempli quand les limites du quartier seront connues.
    contour = models.MultiPolygonField(_('contour'), srid=4326, null=True, blank=True)

    class Meta:
        verbose_name = _('quartier')
        verbose_name_plural = _('quartiers')
        ordering = ['nom']

    def __str__(self):
        return self.nom


class Adresse(ModeleHorodate):
    """Adresse de passage du soignant, enregistrée dans le carnet d'un bénéficiaire.

    Une adresse déjà utilisée par une commande n'est plus modifiée : le patient en crée
    une nouvelle. Pour la retirer de son carnet, on l'archive (les commandes la gardent).
    """

    beneficiaire = models.ForeignKey(
        'comptes.Beneficiaire',
        on_delete=models.CASCADE,
        related_name='adresses',
        verbose_name=_('bénéficiaire'),
    )
    libelle = models.CharField(
        _('libellé'),
        max_length=50,
        blank=True,
        help_text=_('Ex. « Maison », « Chez ma fille ».'),
    )
    # Soit un quartier de la liste, soit « Autre » avec le nom saisi dans quartier_precise.
    quartier = models.ForeignKey(
        Quartier,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name='adresses',
        verbose_name=_('quartier'),
    )
    quartier_precise = models.CharField(
        _('quartier précisé'),
        max_length=100,
        blank=True,
        help_text=_('Rempli seulement si le quartier n\'est pas dans la liste (« Autre »).'),
    )
    description = models.CharField(
        _('description'),
        max_length=255,
        help_text=_('Rue, immeuble, étage.'),
    )
    repere = models.CharField(
        _('point de repère'),
        max_length=255,
        help_text=_('Ex. « En face de la pharmacie du rond-point ».'),
    )
    instructions_acces = models.CharField(
        _("instructions d'accès"),
        max_length=255,
        blank=True,
        help_text=_('Portail, gardien, sonnette.'),
    )
    position = models.PointField(_('position GPS'), srid=4326, null=True, blank=True)
    lien_localisation = models.URLField(
        _('lien de localisation'),
        max_length=500,
        blank=True,
        help_text=_('Lien partagé depuis WhatsApp ou Google Maps, enregistré tel quel.'),
    )
    telephone_sur_place = models.CharField(
        _('téléphone sur place'),
        max_length=16,
        validators=[valider_telephone],
        help_text=_('Numéro joignable le jour de la visite, au format international.'),
    )
    archivee = models.BooleanField(_('archivée'), default=False)

    class Meta:
        verbose_name = _('adresse')
        verbose_name_plural = _('adresses')
        constraints = [
            models.CheckConstraint(
                condition=(
                    Q(quartier__isnull=False, quartier_precise='')
                    | (Q(quartier__isnull=True) & ~Q(quartier_precise=''))
                ),
                name='adresse_quartier_ou_quartier_precise',
                violation_error_message=_(
                    'Choisissez un quartier de la liste, ou précisez-le si vous choisissez « Autre ».'
                ),
            ),
        ]
        indexes = [
            models.Index(fields=['beneficiaire', 'archivee'], name='adresse_beneficiaire_active'),
        ]

    def __str__(self):
        if self.libelle:
            return f'{self.libelle} · {self.nom_quartier}'
        return f'{self.nom_quartier} · {self.repere}'

    @property
    def nom_quartier(self):
        return self.quartier.nom if self.quartier_id else self.quartier_precise

    @property
    def est_hors_liste(self):
        """Vrai si le patient a choisi « Autre » au lieu d'un quartier de la liste."""
        return self.quartier_id is None

    def clean(self):
        super().clean()
        if self.telephone_sur_place:
            self.telephone_sur_place = normaliser_telephone_si_valide(self.telephone_sur_place)
        self.quartier_precise = self.quartier_precise.strip()
