from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

from django.conf import settings
from django.db import models
from django.db.models import Q
from django.utils import timezone
from django.utils.translation import gettext_lazy as _

from catalogue.models import Metier
from catalogue.tarification import CRENEAUX, DUREE_CRENEAU_HEURES
from core.models import ModeleHorodate
from core.telephone import normaliser_telephone_si_valide, valider_telephone

# Les créneaux sont exprimés à l'heure de Douala.
FUSEAU_DOUALA = ZoneInfo('Africa/Douala')

# Métiers qui peuvent faire un soin, selon le métier minimum demandé par le soin.
METIERS_COMPETENTS = {
    Metier.AIDE_SOIGNANT: {Metier.AIDE_SOIGNANT, Metier.INFIRMIER, Metier.MEDECIN},
    Metier.INFIRMIER: {Metier.INFIRMIER, Metier.MEDECIN},
    Metier.MEDECIN: {Metier.MEDECIN},
    Metier.KINESITHERAPEUTE: {Metier.KINESITHERAPEUTE},
    Metier.SAGE_FEMME: {Metier.SAGE_FEMME, Metier.MEDECIN},
}

# Le client ne peut plus annuler ni reprogrammer dans les 30 minutes avant le début du créneau.
DELAI_MODIFICATION_CLIENT = timedelta(minutes=30)


class Soignant(ModeleHorodate):
    """Soignant minimal de la V1a : la coordinatrice l'affecte à la main.
    Il sera remplacé par un vrai profil (compte, diplômes, disponibilités) en V1b."""

    prenom = models.CharField(_('prénom'), max_length=150)
    nom = models.CharField(_('nom'), max_length=150)
    metier = models.CharField(_('métier'), max_length=20, choices=Metier.choices)
    telephone = models.CharField(
        _('téléphone'),
        max_length=16,
        validators=[valider_telephone],
        help_text=_('Au format international, ex. +237690000000.'),
    )
    actif = models.BooleanField(_('actif'), default=True)

    class Meta:
        verbose_name = _('soignant')
        verbose_name_plural = _('soignants')
        ordering = ['prenom', 'nom']

    def __str__(self):
        return f'{self.prenom} {self.nom} ({self.get_metier_display()})'

    def clean(self):
        super().clean()
        if self.telephone:
            self.telephone = normaliser_telephone_si_valide(self.telephone)


class Commande(ModeleHorodate):
    """Commande de soin à domicile (US-109).

    Le statut suit le soin ; le paiement a son propre statut dans l'app paiements.
    Les montants sont figés à la création : un changement de tarif ne modifie pas la commande.
    """

    class Statut(models.TextChoices):
        NOUVELLE = 'nouvelle', _('Nouvelle')
        CONFIRMEE = 'confirmee', _('Confirmée')
        SOIGNANT_AFFECTE = 'soignant_affecte', _('Soignant affecté')
        EN_COURS = 'en_cours', _('En cours')
        TERMINEE = 'terminee', _('Terminée')
        ANNULEE = 'annulee', _('Annulée')

    STATUTS_FINAUX = (Statut.TERMINEE, Statut.ANNULEE)

    reference = models.CharField(
        _('référence'),
        max_length=20,
        unique=True,
        editable=False,
        null=True,
        help_text=_('Ex. CMD-2026-00042, générée automatiquement.'),
    )
    # Le compte qui a passé la commande (le patient, l'aidant ou le compte guichet).
    compte = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name='commandes',
        verbose_name=_('compte'),
    )
    beneficiaire = models.ForeignKey(
        'comptes.Beneficiaire',
        on_delete=models.PROTECT,
        related_name='commandes',
        verbose_name=_('bénéficiaire'),
    )
    adresse = models.ForeignKey(
        'geo.Adresse',
        on_delete=models.PROTECT,
        related_name='commandes',
        verbose_name=_('adresse'),
    )
    date_soin = models.DateField(_('date du soin'))
    heure_debut = models.TimeField(_('créneau'), choices=CRENEAUX)
    besoin = models.CharField(
        _('précisions sur le besoin'),
        max_length=500,
        blank=True,
        help_text=_('Facultatif. Ex. « plaie au pied droit », « le médicament est à la maison ».'),
    )
    urgente = models.BooleanField(_('urgente'), default=False)
    statut = models.CharField(_('statut'), max_length=20, choices=Statut.choices, default=Statut.NOUVELLE)
    soignant = models.ForeignKey(
        Soignant,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name='commandes',
        verbose_name=_('soignant affecté'),
    )
    # Montants figés à la création, en FCFA.
    frais_deplacement = models.PositiveIntegerField(_('frais de déplacement (FCFA)'))
    total = models.PositiveIntegerField(_('total (FCFA)'))
    # Annulation.
    motif_annulation = models.CharField(_("motif d'annulation"), max_length=255, blank=True)
    annulee_par = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name='commandes_annulees',
        verbose_name=_('annulée par'),
    )
    date_annulation = models.DateTimeField(_("date d'annulation"), null=True, blank=True)

    class Meta:
        verbose_name = _('commande')
        verbose_name_plural = _('commandes')
        ordering = ['date_soin', 'heure_debut']
        constraints = [
            models.CheckConstraint(
                condition=~Q(statut='annulee') | ~Q(motif_annulation=''),
                name='commande_annulee_avec_motif',
                violation_error_message=_("Une commande annulée doit avoir un motif d'annulation."),
            ),
        ]
        indexes = [
            models.Index(fields=['statut', 'date_soin'], name='commande_statut_date'),
            models.Index(fields=['compte', '-date_soin'], name='commande_compte_date'),
        ]

    def __str__(self):
        return self.reference or _('Commande sans référence')

    def save(self, *args, **kwargs):
        super().save(*args, **kwargs)
        if not self.reference:
            # La référence dépend de l'identifiant, connu seulement après le premier enregistrement.
            annee = timezone.localtime(self.date_creation, FUSEAU_DOUALA).year
            self.reference = f'CMD-{annee}-{self.pk:05d}'
            type(self).objects.filter(pk=self.pk).update(reference=self.reference)

    @property
    def debut(self):
        """Début du créneau (date et heure, fuseau de Douala)."""
        return datetime.combine(self.date_soin, self.heure_debut, tzinfo=FUSEAU_DOUALA)

    @property
    def fin(self):
        return self.debut + timedelta(hours=DUREE_CRENEAU_HEURES)

    @property
    def est_terminee_ou_annulee(self):
        return self.statut in self.STATUTS_FINAUX

    def client_peut_modifier(self, maintenant=None):
        """Vrai si le client peut encore annuler ou reprogrammer (plus de 30 min avant le créneau)."""
        maintenant = maintenant or timezone.now()
        return not self.est_terminee_ou_annulee and maintenant < self.debut - DELAI_MODIFICATION_CLIENT


class LigneCommande(ModeleHorodate):
    """Soin commandé, avec son prix figé. Une seule ligne par commande en V1a ;
    plusieurs quand le panier arrivera."""

    commande = models.ForeignKey(
        Commande,
        on_delete=models.CASCADE,
        related_name='lignes',
        verbose_name=_('commande'),
    )
    soin = models.ForeignKey(
        'catalogue.Soin',
        on_delete=models.PROTECT,
        related_name='lignes_commande',
        verbose_name=_('soin'),
    )
    # Copies figées au moment de la commande.
    nom_soin = models.CharField(_('nom du soin'), max_length=150)
    nombre_visites = models.PositiveSmallIntegerField(_('nombre de visites'), default=1)
    prix_soin = models.PositiveIntegerField(_('prix du soin (FCFA)'))
    taux_majoration = models.PositiveSmallIntegerField(_('taux de majoration (%)'), default=0)
    montant_majoration = models.PositiveIntegerField(_('majoration (FCFA)'), default=0)
    montant = models.PositiveIntegerField(_('montant (FCFA)'), help_text=_('Prix du soin + majoration.'))

    class Meta:
        verbose_name = _('ligne de commande')
        verbose_name_plural = _('lignes de commande')
        constraints = [
            models.CheckConstraint(
                condition=Q(montant=models.F('prix_soin') + models.F('montant_majoration')),
                name='ligne_montant_coherent',
                violation_error_message=_('Le montant doit être égal au prix du soin plus la majoration.'),
            ),
        ]

    def __str__(self):
        return f'{self.nom_soin} · {self.montant} FCFA'


class HistoriqueStatut(models.Model):
    """Trace de chaque changement de statut d'une commande : qui, quand (US-131)."""

    commande = models.ForeignKey(
        Commande,
        on_delete=models.CASCADE,
        related_name='historique',
        verbose_name=_('commande'),
    )
    ancien_statut = models.CharField(
        _('ancien statut'),
        max_length=20,
        choices=Commande.Statut.choices,
        blank=True,
        help_text=_('Vide pour la création de la commande.'),
    )
    nouveau_statut = models.CharField(_('nouveau statut'), max_length=20, choices=Commande.Statut.choices)
    # Vide quand le changement est automatique (ex. annulation faute de paiement).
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
        verbose_name = _('historique de statut')
        verbose_name_plural = _('historique des statuts')
        ordering = ['date']

    def __str__(self):
        return f'{self.commande} : {self.ancien_statut or "—"} → {self.nouveau_statut}'
