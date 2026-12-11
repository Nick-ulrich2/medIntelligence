from django.db import models
from django.db.models import F, Q
from django.utils.text import slugify
from django.utils.translation import gettext_lazy as _

from core.models import ModeleHorodate


class Metier(models.TextChoices):
    """Métiers des intervenants. Liste fixe : ajouter un métier demande un développeur."""

    INFIRMIER = 'infirmier', _('Infirmier(ère)')
    AIDE_SOIGNANT = 'aide_soignant', _('Aide-soignant(e)')
    KINESITHERAPEUTE = 'kinesitherapeute', _('Kinésithérapeute')
    MEDECIN = 'medecin', _('Médecin')
    SAGE_FEMME = 'sage_femme', _('Sage-femme')


class CategorieSoin(ModeleHorodate):
    """Groupe de soins affiché sur le site (ex. « Pansements et soins de plaies »)."""

    nom = models.CharField(_('nom'), max_length=100, unique=True)
    ordre = models.PositiveSmallIntegerField(
        _("ordre d'affichage"),
        default=0,
        help_text=_('Les catégories sont affichées de la plus petite à la plus grande valeur.'),
    )
    visible = models.BooleanField(_('visible'), default=True)

    class Meta:
        verbose_name = _('catégorie de soins')
        verbose_name_plural = _('catégories de soins')
        ordering = ['ordre', 'nom']

    def __str__(self):
        return self.nom


class Soin(ModeleHorodate):
    """Soin à domicile proposé au catalogue (US-108, US-122).

    Le prix est figé dans la commande au moment où elle est passée : le modifier ici
    ne change pas les commandes existantes.
    """

    categorie = models.ForeignKey(
        CategorieSoin,
        on_delete=models.PROTECT,
        related_name='soins',
        verbose_name=_('catégorie'),
    )
    nom = models.CharField(_('nom'), max_length=150, unique=True)
    slug = models.SlugField(
        _('slug'),
        max_length=160,
        unique=True,
        blank=True,
        help_text=_("Nom dans l'adresse de la page (ex. pansement-complexe). Rempli automatiquement si vide."),
    )
    description = models.TextField(_('description'), help_text=_('Explication simple pour les patients et leurs familles.'))
    intervenant = models.CharField(
        _('intervenant requis'),
        max_length=20,
        choices=Metier.choices,
        help_text=_('Métier minimum requis ; la coordinatrice peut envoyer plus qualifié.'),
    )
    duree_min = models.PositiveIntegerField(_('durée minimum (minutes)'))
    duree_max = models.PositiveIntegerField(
        _('durée maximum (minutes)'),
        null=True,
        blank=True,
        help_text=_('Laisser vide si la durée est fixe.'),
    )
    prix = models.PositiveIntegerField(_('prix (FCFA)'), help_text=_('Prix par passage, frais de déplacement non compris.'))
    precision_tarif = models.CharField(
        _('précision sur le tarif'),
        max_length=255,
        blank=True,
        help_text=_('Ex. « Prix du vaccin en plus », « Matériel facturé à part ».'),
    )
    sur_ordonnance = models.BooleanField(
        _('sur ordonnance'),
        default=False,
        help_text=_("Affiché au patient : il doit présenter une ordonnance ou l'avis du médecin."),
    )
    majoration_horaire_applicable = models.BooleanField(
        _('majoration de soirée et de nuit applicable'),
        default=True,
        help_text=_('Décocher pour les gardes-malades : seule la majoration du dimanche et des jours fériés s\'applique.'),
    )
    nombre_visites = models.PositiveSmallIntegerField(
        _('nombre de visites'),
        default=1,
        help_text=_('1 pour un soin simple ; plus pour un forfait (ex. 7 visites).'),
    )
    ordre = models.PositiveSmallIntegerField(_("ordre d'affichage"), default=0)
    visible = models.BooleanField(
        _('visible'),
        default=True,
        help_text=_('Un soin masqué n\'apparaît pas sur le site et ne peut pas être commandé.'),
    )

    class Meta:
        verbose_name = _('soin')
        verbose_name_plural = _('soins')
        ordering = ['categorie__ordre', 'ordre', 'nom']
        constraints = [
            models.CheckConstraint(
                condition=Q(duree_min__gt=0),
                name='soin_duree_min_positive',
                violation_error_message=_('La durée minimum doit être supérieure à 0.'),
            ),
            models.CheckConstraint(
                condition=Q(duree_max__isnull=True) | Q(duree_max__gte=F('duree_min')),
                name='soin_duree_max_superieure_min',
                violation_error_message=_('La durée maximum doit être supérieure ou égale à la durée minimum.'),
            ),
            models.CheckConstraint(
                condition=Q(nombre_visites__gte=1),
                name='soin_au_moins_une_visite',
                violation_error_message=_('Un soin comprend au moins une visite.'),
            ),
        ]
        indexes = [
            models.Index(fields=['visible', 'categorie'], name='soin_visible_categorie'),
        ]

    def __str__(self):
        return self.nom

    def save(self, *args, **kwargs):
        if not self.slug:
            self.slug = slugify(self.nom)[:160]
        super().save(*args, **kwargs)

    @property
    def est_forfait(self):
        return self.nombre_visites > 1

    @property
    def duree_affichee(self):
        """Durée lisible : « 15 – 20 min », « 45 min », « 8 – 12 h »."""

        def formater(minutes):
            if minutes >= 60 and minutes % 60 == 0:
                return minutes // 60, 'h'
            return minutes, 'min'

        debut, unite_debut = formater(self.duree_min)
        if not self.duree_max or self.duree_max == self.duree_min:
            return f'{debut} {unite_debut}'
        fin, unite_fin = formater(self.duree_max)
        if unite_debut == unite_fin:
            return f'{debut} – {fin} {unite_fin}'
        return f'{debut} {unite_debut} – {fin} {unite_fin}'


class JourFerie(ModeleHorodate):
    """Jour férié : majoré comme un dimanche. À compléter chaque année dans l'admin
    (certaines fêtes, comme l'Ascension ou l'Aïd, changent de date)."""

    date = models.DateField(_('date'), unique=True)
    nom = models.CharField(_('nom'), max_length=100)

    class Meta:
        verbose_name = _('jour férié')
        verbose_name_plural = _('jours fériés')
        ordering = ['date']

    def __str__(self):
        return f'{self.nom} ({self.date:%d/%m/%Y})'
