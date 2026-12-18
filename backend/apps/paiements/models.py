import uuid

from django.conf import settings
from django.db import models
from django.db.models import F, Q
from django.utils.translation import gettext_lazy as _

from core.models import ModeleHorodate
from core.telephone import normaliser_telephone_si_valide, valider_telephone


class Paiement(ModeleHorodate):
    """Tentative de paiement d'une commande (US-120).

    Une commande peut avoir plusieurs tentatives (ex. un Mobile Money échoué puis réussi),
    mais une seule tentative valable à la fois. Le patient paie le total en une seule fois.
    """

    class Moyen(models.TextChoices):
        MTN_MOMO = 'mtn_momo', _('MTN Mobile Money')
        ORANGE_MONEY = 'orange_money', _('Orange Money')
        CARTE = 'carte', _('Carte bancaire')
        A_LA_VISITE = 'a_la_visite', _('À la visite')

    MOYENS_MOBILE_MONEY = (Moyen.MTN_MOMO, Moyen.ORANGE_MONEY)

    class Statut(models.TextChoices):
        EN_ATTENTE = 'en_attente', _('En attente')
        REUSSI = 'reussi', _('Réussi')
        ECHOUE = 'echoue', _('Échoué')
        EXPIRE = 'expire', _('Expiré')
        A_ENCAISSER = 'a_encaisser', _('À encaisser')
        ENCAISSE = 'encaisse', _('Encaissé')
        REMBOURSE = 'rembourse', _('Remboursé')

    # Statuts d'une tentative valable : une seule par commande.
    STATUTS_VALABLES = (Statut.REUSSI, Statut.A_ENCAISSER, Statut.ENCAISSE)

    class ModeEncaissement(models.TextChoices):
        ESPECES = 'especes', _('Espèces')
        MOBILE_MONEY = 'mobile_money', _('Mobile Money sur le numéro de MedAssist+')

    # Référence envoyée à l'agrégateur : identifie la tentative de façon unique.
    reference = models.UUIDField(_('référence'), default=uuid.uuid4, unique=True, editable=False)
    commande = models.ForeignKey(
        'ordres.Commande',
        on_delete=models.PROTECT,
        related_name='paiements',
        verbose_name=_('commande'),
    )
    moyen = models.CharField(_('moyen de paiement'), max_length=20, choices=Moyen.choices)
    statut = models.CharField(_('statut'), max_length=20, choices=Statut.choices, default=Statut.EN_ATTENTE)
    montant = models.PositiveIntegerField(_('montant (FCFA)'), help_text=_('Total de la commande, copié au lancement.'))
    # Numéro qui reçoit la demande Mobile Money ; peut différer de celui du compte.
    numero_payeur = models.CharField(
        _('numéro du payeur'),
        max_length=16,
        blank=True,
        validators=[valider_telephone],
        help_text=_('Obligatoire pour MTN MoMo et Orange Money, au format international.'),
    )

    # Informations de l'agrégateur (ex. Campay, NotchPay).
    fournisseur = models.CharField(_('fournisseur'), max_length=30, blank=True)
    reference_fournisseur = models.CharField(_('référence du fournisseur'), max_length=100, blank=True)
    commission = models.PositiveIntegerField(
        _('commission du fournisseur (FCFA)'),
        null=True,
        blank=True,
        help_text=_("Prélevée par l'agrégateur, quand il la communique."),
    )
    date_paiement = models.DateTimeField(_('date du paiement'), null=True, blank=True)

    # Paiement à la visite : marqué « encaissé » par la coordinatrice.
    mode_encaissement = models.CharField(
        _("mode d'encaissement"),
        max_length=20,
        choices=ModeEncaissement.choices,
        blank=True,
    )
    encaisse_par = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name='paiements_encaisses',
        verbose_name=_('encaissé par'),
    )
    date_encaissement = models.DateTimeField(_("date d'encaissement"), null=True, blank=True)

    # Remboursement manuel en V1a : fait hors plateforme puis enregistré ici.
    montant_rembourse = models.PositiveIntegerField(_('montant remboursé (FCFA)'), null=True, blank=True)
    motif_remboursement = models.CharField(_('motif du remboursement'), max_length=255, blank=True)
    rembourse_par = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name='paiements_rembourses',
        verbose_name=_('remboursé par'),
    )
    date_remboursement = models.DateTimeField(_('date du remboursement'), null=True, blank=True)

    class Meta:
        verbose_name = _('paiement')
        verbose_name_plural = _('paiements')
        ordering = ['-date_creation']
        constraints = [
            models.UniqueConstraint(
                fields=['commande'],
                condition=Q(statut__in=['reussi', 'a_encaisser', 'encaisse']),
                name='paiement_un_seul_valable_par_commande',
                violation_error_message=_('Cette commande a déjà un paiement valable.'),
            ),
            models.UniqueConstraint(
                fields=['fournisseur', 'reference_fournisseur'],
                condition=~Q(reference_fournisseur=''),
                name='paiement_reference_fournisseur_unique',
            ),
            models.CheckConstraint(
                condition=~Q(moyen__in=['mtn_momo', 'orange_money']) | ~Q(numero_payeur=''),
                name='paiement_mobile_money_avec_numero',
                violation_error_message=_('Le numéro du payeur est obligatoire pour un paiement Mobile Money.'),
            ),
            models.CheckConstraint(
                condition=~Q(statut__in=['a_encaisser', 'encaisse']) | Q(moyen='a_la_visite'),
                name='paiement_encaissement_seulement_a_la_visite',
                violation_error_message=_('Seul un paiement à la visite peut être « à encaisser » ou « encaissé ».'),
            ),
            models.CheckConstraint(
                condition=~Q(statut='encaisse') | ~Q(mode_encaissement=''),
                name='paiement_encaisse_avec_mode',
                violation_error_message=_("Indiquez le mode d'encaissement (espèces ou Mobile Money)."),
            ),
            models.CheckConstraint(
                condition=~Q(statut='rembourse') | (
                    Q(montant_rembourse__isnull=False, montant_rembourse__gt=0)
                    & Q(montant_rembourse__lte=F('montant'))
                    & ~Q(motif_remboursement='')
                ),
                name='paiement_rembourse_complet',
                violation_error_message=_(
                    'Un remboursement demande un montant (au plus le montant payé) et un motif.'
                ),
            ),
        ]
        indexes = [
            models.Index(fields=['statut', 'date_creation'], name='paiement_statut_date'),
        ]

    def __str__(self):
        return f'{self.commande} · {self.get_moyen_display()} · {self.get_statut_display()}'

    @property
    def est_mobile_money(self):
        return self.moyen in self.MOYENS_MOBILE_MONEY

    def clean(self):
        super().clean()
        if self.numero_payeur:
            self.numero_payeur = normaliser_telephone_si_valide(self.numero_payeur)


class EvenementPaiement(models.Model):
    """Message reçu de l'agrégateur (webhook), gardé tel quel.

    Sert à ignorer les doublons et à comprendre un litige (« j'ai payé mais ma commande
    est annulée »).
    """

    fournisseur = models.CharField(_('fournisseur'), max_length=30)
    # Identifiant donné par l'agrégateur ; s'il n'en donne pas, le service en calcule un.
    identifiant = models.CharField(_("identifiant de l'événement"), max_length=100)
    paiement = models.ForeignKey(
        Paiement,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name='evenements',
        verbose_name=_('paiement'),
        help_text=_('Vide si le message ne correspond à aucun paiement connu.'),
    )
    contenu = models.JSONField(_('contenu reçu'))
    signature_valide = models.BooleanField(_('signature valide'))
    traite = models.BooleanField(_('traité'), default=False)
    erreur = models.TextField(_('erreur de traitement'), blank=True)
    date_reception = models.DateTimeField(_('date de réception'), auto_now_add=True)
    date_traitement = models.DateTimeField(_('date de traitement'), null=True, blank=True)

    class Meta:
        verbose_name = _('événement de paiement')
        verbose_name_plural = _('événements de paiement')
        ordering = ['-date_reception']
        constraints = [
            models.UniqueConstraint(fields=['fournisseur', 'identifiant'], name='evenement_paiement_unique'),
        ]
        indexes = [
            models.Index(fields=['traite', 'date_reception'], name='evenement_a_traiter'),
        ]

    def __str__(self):
        return f'{self.fournisseur} · {self.identifiant}'
