from django.conf import settings
from django.db import models
from django.db.models import Q
from django.utils import timezone
from django.utils.translation import gettext_lazy as _

from core.models import ModeleHorodate
from core.telephone import normaliser_telephone_si_valide, valider_telephone

# Les dates et années sont exprimées à l'heure de Douala (TIME_ZONE du projet).


class DemandeDevis(ModeleHorodate):
    """Demande de devis d'une entreprise ou d'un organisateur (US-129, US-130).

    Un seul modèle pour les deux types : les champs propres à l'autre type restent vides.
    Le formulaire est public : le demandeur n'a pas besoin de compte.
    """

    class Type(models.TextChoices):
        EVENEMENT = 'evenement', _("Couverture d'événement")
        MEDECINE_TRAVAIL = 'medecine_travail', _('Médecine du travail')

    class TypeEvenement(models.TextChoices):
        CONCERT_FESTIVAL = 'concert_festival', _('Concert ou festival')
        SPORT = 'sport', _('Compétition sportive')
        CONFERENCE_SALON = 'conference_salon', _('Conférence ou salon')
        MARIAGE_FETE = 'mariage_fete', _('Mariage ou fête')
        RELIGIEUX = 'religieux', _('Cérémonie religieuse')
        FUNERAILLES = 'funerailles', _('Funérailles')
        AUTRE = 'autre', _('Autre')

    class Secteur(models.TextChoices):
        BTP = 'btp', _('BTP')
        INDUSTRIE = 'industrie', _('Industrie')
        COMMERCE = 'commerce', _('Commerce')
        BANQUE_ASSURANCE = 'banque_assurance', _('Banque ou assurance')
        TRANSPORT_LOGISTIQUE = 'transport_logistique', _('Transport ou logistique')
        SANTE = 'sante', _('Santé')
        EDUCATION = 'education', _('Éducation')
        ADMINISTRATION = 'administration', _('Administration')
        AUTRE = 'autre', _('Autre')

    class Statut(models.TextChoices):
        NOUVELLE = 'nouvelle', _('Nouvelle')
        DEVIS_ENVOYE = 'devis_envoye', _('Devis envoyé')
        GAGNEE = 'gagnee', _('Gagnée')
        PERDUE = 'perdue', _('Perdue')

    # Statuts où un devis a été chiffré : le montant et la date d'envoi sont obligatoires.
    STATUTS_AVEC_DEVIS = (Statut.DEVIS_ENVOYE, Statut.GAGNEE)

    class MotifPerte(models.TextChoices):
        PRIX = 'prix', _('Prix trop élevé')
        CONCURRENT = 'concurrent', _('Concurrent choisi')
        SANS_REPONSE = 'sans_reponse', _('Pas de réponse du client')
        EVENEMENT_ANNULE = 'evenement_annule', _('Événement ou projet annulé')
        HORS_CAPACITE = 'hors_capacite', _('Hors de nos capacités')
        AUTRE = 'autre', _('Autre')

    class Canal(models.TextChoices):
        SITE = 'site', _('Site')
        TELEPHONE = 'telephone', _('Téléphone')
        WHATSAPP = 'whatsapp', _('WhatsApp')
        EMAIL = 'email', _('E-mail')

    reference = models.CharField(
        _('référence'),
        max_length=20,
        unique=True,
        editable=False,
        null=True,
        help_text=_('Ex. DEV-2026-00042, générée automatiquement.'),
    )
    type = models.CharField(_('type de demande'), max_length=20, choices=Type.choices)
    canal = models.CharField(_('canal'), max_length=20, choices=Canal.choices, default=Canal.SITE)
    # Rempli si le demandeur était connecté. La demande garde ses propres coordonnées.
    compte = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='demandes_devis',
        verbose_name=_('compte'),
    )

    # Contact.
    organisation = models.CharField(
        _('organisation ou entreprise'),
        max_length=150,
        blank=True,
        help_text=_('Facultatif pour un particulier.'),
    )
    nom_contact = models.CharField(_('nom du contact'), max_length=150)
    fonction_contact = models.CharField(_('fonction du contact'), max_length=100, blank=True)
    telephone = models.CharField(
        _('téléphone'),
        max_length=16,
        validators=[valider_telephone],
        help_text=_('Au format international, ex. +237690000000.'),
    )
    email = models.EmailField(_('e-mail'), help_text=_("L'accusé de réception et le devis y sont envoyés."))

    # Lieu : soit un quartier de la liste (desservi ou non), soit « Autre » avec le nom saisi.
    quartier = models.ForeignKey(
        'geo.Quartier',
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name='demandes_devis',
        verbose_name=_('quartier'),
    )
    quartier_precise = models.CharField(
        _('quartier ou ville précisé'),
        max_length=100,
        blank=True,
        help_text=_('Rempli seulement si le lieu n\'est pas dans la liste (« Autre »), ex. « Kribi ».'),
    )
    adresse_lieu = models.CharField(
        _('adresse ou nom du lieu'),
        max_length=255,
        help_text=_('Ex. « Stade de Japoma », « Siège, immeuble X, 3e étage ».'),
    )

    # Événement : date de l'événement (obligatoire).
    # Médecine du travail : date de démarrage souhaitée (facultative).
    date_debut = models.DateField(_('date de début'), null=True, blank=True)
    date_fin = models.DateField(
        _('date de fin'),
        null=True,
        blank=True,
        help_text=_('Événement sur plusieurs jours seulement.'),
    )
    heure_debut = models.TimeField(_('heure de début'), null=True, blank=True)
    heure_fin = models.TimeField(_('heure de fin'), null=True, blank=True)

    # Couverture d'événement.
    type_evenement = models.CharField(
        _("type d'événement"),
        max_length=20,
        choices=TypeEvenement.choices,
        blank=True,
    )
    type_evenement_precise = models.CharField(
        _("type d'événement précisé"),
        max_length=100,
        blank=True,
        help_text=_('Rempli seulement si le type est « Autre ».'),
    )
    nombre_participants = models.PositiveIntegerField(_('nombre de participants'), null=True, blank=True)

    # Médecine du travail.
    nombre_employes = models.PositiveIntegerField(_("nombre d'employés"), null=True, blank=True)
    secteur = models.CharField(_("secteur d'activité"), max_length=20, choices=Secteur.choices, blank=True)
    secteur_precise = models.CharField(
        _('secteur précisé'),
        max_length=100,
        blank=True,
        help_text=_('Rempli seulement si le secteur est « Autre ».'),
    )

    besoin = models.CharField(
        _('besoin'),
        max_length=1000,
        blank=True,
        help_text=_('Facultatif. Ex. « une ambulance et deux infirmiers », « visites tous les 6 mois ».'),
    )

    # Suivi par la coordinatrice.
    statut = models.CharField(_('statut'), max_length=20, choices=Statut.choices, default=Statut.NOUVELLE)
    montant_devis = models.PositiveIntegerField(_('montant du devis (FCFA)'), null=True, blank=True)
    date_envoi_devis = models.DateTimeField(_("date d'envoi du devis"), null=True, blank=True)
    motif_perte = models.CharField(_('motif de perte'), max_length=20, choices=MotifPerte.choices, blank=True)
    commentaire_perte = models.CharField(_('commentaire sur la perte'), max_length=255, blank=True)

    class Meta:
        verbose_name = _('demande de devis')
        verbose_name_plural = _('demandes de devis')
        ordering = ['-date_creation']
        constraints = [
            models.CheckConstraint(
                condition=(
                    Q(quartier__isnull=False, quartier_precise='')
                    | (Q(quartier__isnull=True) & ~Q(quartier_precise=''))
                ),
                name='devis_quartier_ou_quartier_precise',
                violation_error_message=_(
                    'Choisissez un quartier de la liste, ou précisez le lieu si vous choisissez « Autre ».'
                ),
            ),
            # En SQL, « NULL > 0 » n'est ni vrai ni faux : on exige donc aussi « non vide ».
            # Couverture d'événement : type, date et participants obligatoires ; rien de la médecine du travail.
            models.CheckConstraint(
                condition=~Q(type='evenement') | (
                    ~Q(type_evenement='')
                    & Q(date_debut__isnull=False, nombre_participants__isnull=False, nombre_participants__gt=0)
                    & Q(nombre_employes__isnull=True, secteur='', secteur_precise='')
                ),
                name='devis_evenement_complet',
                violation_error_message=_(
                    "Une demande d'événement doit avoir un type, une date et un nombre de participants."
                ),
            ),
            # Médecine du travail : employés et secteur obligatoires ; rien de l'événement.
            models.CheckConstraint(
                condition=~Q(type='medecine_travail') | (
                    ~Q(secteur='')
                    & Q(nombre_employes__isnull=False, nombre_employes__gt=0)
                    & Q(
                        type_evenement='',
                        type_evenement_precise='',
                        nombre_participants__isnull=True,
                        date_fin__isnull=True,
                        heure_debut__isnull=True,
                        heure_fin__isnull=True,
                    )
                ),
                name='devis_medecine_travail_complet',
                violation_error_message=_(
                    "Une demande de médecine du travail doit avoir un nombre d'employés et un secteur."
                ),
            ),
            models.CheckConstraint(
                condition=~Q(type_evenement='autre') | ~Q(type_evenement_precise=''),
                name='devis_type_evenement_autre_precise',
                violation_error_message=_("Précisez le type d'événement."),
            ),
            models.CheckConstraint(
                condition=~Q(secteur='autre') | ~Q(secteur_precise=''),
                name='devis_secteur_autre_precise',
                violation_error_message=_("Précisez le secteur d'activité."),
            ),
            models.CheckConstraint(
                condition=Q(date_fin__isnull=True) | Q(date_fin__gte=models.F('date_debut')),
                name='devis_date_fin_apres_debut',
                violation_error_message=_('La date de fin doit être le jour du début ou après.'),
            ),
            models.CheckConstraint(
                condition=Q(montant_devis__isnull=True) | Q(montant_devis__gt=0),
                name='devis_montant_positif',
                violation_error_message=_('Le montant du devis doit être supérieur à 0.'),
            ),
            models.CheckConstraint(
                condition=~Q(statut__in=['devis_envoye', 'gagnee']) | Q(
                    montant_devis__isnull=False, date_envoi_devis__isnull=False
                ),
                name='devis_envoye_avec_montant',
                violation_error_message=_("Un devis envoyé doit avoir un montant et une date d'envoi."),
            ),
            models.CheckConstraint(
                condition=~Q(statut='perdue') | ~Q(motif_perte=''),
                name='devis_perdu_avec_motif',
                violation_error_message=_('Une demande perdue doit avoir un motif de perte.'),
            ),
            models.CheckConstraint(
                condition=~Q(motif_perte='autre') | ~Q(commentaire_perte=''),
                name='devis_motif_autre_commente',
                violation_error_message=_('Expliquez le motif de perte « Autre » dans le commentaire.'),
            ),
        ]
        indexes = [
            models.Index(fields=['statut', '-date_creation'], name='devis_statut_date'),
            models.Index(fields=['type', 'statut'], name='devis_type_statut'),
        ]

    def __str__(self):
        return self.reference or _('Demande de devis sans référence')

    def save(self, *args, **kwargs):
        super().save(*args, **kwargs)
        if not self.reference:
            # La référence dépend de l'identifiant, connu seulement après le premier enregistrement.
            annee = timezone.localtime(self.date_creation).year
            self.reference = f'DEV-{annee}-{self.pk:05d}'
            type(self).objects.filter(pk=self.pk).update(reference=self.reference)

    @property
    def est_evenement(self):
        return self.type == self.Type.EVENEMENT

    @property
    def nom_lieu(self):
        return self.quartier.nom if self.quartier_id else self.quartier_precise

    @property
    def est_hors_liste(self):
        """Vrai si le demandeur a choisi « Autre » au lieu d'un quartier de la liste."""
        return self.quartier_id is None

    def clean(self):
        super().clean()
        if self.telephone:
            self.telephone = normaliser_telephone_si_valide(self.telephone)
        if self.email:
            self.email = self.email.strip().lower()
        self.quartier_precise = self.quartier_precise.strip()
        # Une précision n'a de sens qu'avec le choix « Autre ».
        self.type_evenement_precise = (
            self.type_evenement_precise.strip() if self.type_evenement == self.TypeEvenement.AUTRE else ''
        )
        self.secteur_precise = self.secteur_precise.strip() if self.secteur == self.Secteur.AUTRE else ''


class HistoriqueDevis(models.Model):
    """Trace de chaque changement de statut d'une demande de devis : qui, quand."""

    demande = models.ForeignKey(
        DemandeDevis,
        on_delete=models.CASCADE,
        related_name='historique',
        verbose_name=_('demande de devis'),
    )
    ancien_statut = models.CharField(
        _('ancien statut'),
        max_length=20,
        choices=DemandeDevis.Statut.choices,
        blank=True,
        help_text=_('Vide pour la création de la demande.'),
    )
    nouveau_statut = models.CharField(_('nouveau statut'), max_length=20, choices=DemandeDevis.Statut.choices)
    # Vide quand la demande arrive par le formulaire public.
    auteur = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name='+',
        verbose_name=_('auteur'),
    )
    commentaire = models.CharField(_('commentaire'), max_length=255, blank=True)
    date = models.DateTimeField(_('date'), auto_now_add=True)

    class Meta:
        verbose_name = _('historique de devis')
        verbose_name_plural = _('historique des devis')
        ordering = ['date']

    def __str__(self):
        return f'{self.demande} : {self.ancien_statut or "—"} → {self.nouveau_statut}'
