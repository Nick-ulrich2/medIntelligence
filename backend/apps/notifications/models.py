from datetime import timedelta

from django.db import models
from django.db.models import Q
from django.utils.translation import gettext_lazy as _

from core.models import ModeleHorodate

# Les traces d'envoi sont supprimées au bout de 6 mois par une tâche Celery (minimisation des données).
DUREE_CONSERVATION = timedelta(days=183)


class EnvoiEmail(ModeleHorodate):
    """Trace d'un e-mail envoyé par la plateforme (US-123).

    Le texte de l'e-mail n'est jamais stocké : il peut contenir le besoin médical ou le nom du
    soignant. Pour les codes à usage unique, le code lui-même n'apparaît pas non plus.
    La tâche Celery reçoit l'identifiant de la trace et ne renvoie pas un e-mail déjà envoyé.
    """

    class Type(models.TextChoices):
        # Patient : le compte qui a passé la commande (jamais le compte guichet).
        COMMANDE_RECUE = 'commande_recue', _('Commande reçue')
        PAIEMENT_RECU = 'paiement_recu', _('Paiement reçu')
        SOIGNANT_AFFECTE = 'soignant_affecte', _('Soignant affecté')
        SOIN_TERMINE = 'soin_termine', _('Soin terminé')
        COMMANDE_ANNULEE = 'commande_annulee', _('Commande annulée')
        COMMANDE_REPROGRAMMEE = 'commande_reprogrammee', _('Commande reprogrammée')
        # Compte : codes à usage unique.
        CODE_VERIFICATION_EMAIL = 'code_verification_email', _("Code de vérification de l'e-mail")
        CODE_REINITIALISATION_MDP = 'code_reinitialisation_mdp', _('Code de réinitialisation du mot de passe')
        CODE_CONNEXION = 'code_connexion', _('Code de connexion')
        # Demandeur de devis.
        ACCUSE_RECEPTION_DEVIS = 'accuse_reception_devis', _('Accusé de réception de devis')
        # Coordination : adresse fixe de la configuration.
        ALERTE_NOUVELLE_COMMANDE = 'alerte_nouvelle_commande', _('Alerte : nouvelle commande')
        ALERTE_NOUVELLE_DEMANDE_DEVIS = 'alerte_nouvelle_demande_devis', _('Alerte : nouvelle demande de devis')
        ALERTE_PAIEMENT_COMMANDE_ANNULEE = (
            'alerte_paiement_commande_annulee',
            _('Alerte : paiement reçu pour une commande annulée'),
        )

    TYPES_COMMANDE = (
        Type.COMMANDE_RECUE,
        Type.PAIEMENT_RECU,
        Type.SOIGNANT_AFFECTE,
        Type.SOIN_TERMINE,
        Type.COMMANDE_ANNULEE,
        Type.COMMANDE_REPROGRAMMEE,
        Type.ALERTE_NOUVELLE_COMMANDE,
        Type.ALERTE_PAIEMENT_COMMANDE_ANNULEE,
    )
    TYPES_DEVIS = (Type.ACCUSE_RECEPTION_DEVIS, Type.ALERTE_NOUVELLE_DEMANDE_DEVIS)
    TYPES_CODE = (Type.CODE_VERIFICATION_EMAIL, Type.CODE_REINITIALISATION_MDP, Type.CODE_CONNEXION)

    class Statut(models.TextChoices):
        EN_ATTENTE = 'en_attente', _('En attente')
        ENVOYE = 'envoye', _('Envoyé')
        ECHOUE = 'echoue', _('Échoué')

    type = models.CharField(_("type d'e-mail"), max_length=40, choices=Type.choices)
    destinataire = models.EmailField(_('destinataire'))
    # L'objet concerné : une commande, une demande de devis, ou rien pour les codes.
    commande = models.ForeignKey(
        'ordres.Commande',
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name='envois_email',
        verbose_name=_('commande'),
    )
    demande_devis = models.ForeignKey(
        'devis.DemandeDevis',
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name='envois_email',
        verbose_name=_('demande de devis'),
    )
    statut = models.CharField(_('statut'), max_length=20, choices=Statut.choices, default=Statut.EN_ATTENTE)
    nombre_essais = models.PositiveSmallIntegerField(_("nombre d'essais"), default=0)
    erreur = models.CharField(_('dernière erreur'), max_length=500, blank=True)
    identifiant_fournisseur = models.CharField(
        _('identifiant chez le fournisseur'),
        max_length=255,
        blank=True,
        help_text=_("Identifiant du message renvoyé par le fournisseur d'e-mails."),
    )
    date_envoi = models.DateTimeField(_("date d'envoi"), null=True, blank=True)

    class Meta:
        verbose_name = _("envoi d'e-mail")
        verbose_name_plural = _("envois d'e-mails")
        ordering = ['-date_creation']
        # Les listes de types reprennent TYPES_COMMANDE, TYPES_DEVIS et TYPES_CODE
        # (la classe Meta ne voit pas les attributs de la classe qui la contient).
        constraints = [
            models.CheckConstraint(
                condition=~Q(
                    type__in=[
                        'commande_recue',
                        'paiement_recu',
                        'soignant_affecte',
                        'soin_termine',
                        'commande_annulee',
                        'commande_reprogrammee',
                        'alerte_nouvelle_commande',
                        'alerte_paiement_commande_annulee',
                    ]
                ) | Q(commande__isnull=False, demande_devis__isnull=True),
                name='envoi_email_type_commande',
                violation_error_message=_('Cet e-mail doit être relié à une commande, et à elle seule.'),
            ),
            models.CheckConstraint(
                condition=~Q(type__in=['accuse_reception_devis', 'alerte_nouvelle_demande_devis']) | Q(
                    commande__isnull=True, demande_devis__isnull=False
                ),
                name='envoi_email_type_devis',
                violation_error_message=_('Cet e-mail doit être relié à une demande de devis, et à elle seule.'),
            ),
            models.CheckConstraint(
                condition=~Q(
                    type__in=['code_verification_email', 'code_reinitialisation_mdp', 'code_connexion']
                ) | Q(commande__isnull=True, demande_devis__isnull=True),
                name='envoi_email_type_code',
                violation_error_message=_("Un e-mail de code n'est relié ni à une commande ni à un devis."),
            ),
            models.CheckConstraint(
                condition=~Q(statut='envoye') | Q(date_envoi__isnull=False),
                name='envoi_email_envoye_avec_date',
                violation_error_message=_("Un e-mail envoyé doit avoir une date d'envoi."),
            ),
            models.CheckConstraint(
                condition=~Q(statut='echoue') | ~Q(erreur=''),
                name='envoi_email_echoue_avec_erreur',
                violation_error_message=_("Un e-mail en échec doit indiquer l'erreur."),
            ),
        ]
        indexes = [
            # Reprise des e-mails en attente ou en échec.
            models.Index(fields=['statut', 'date_creation'], name='envoi_email_statut_date'),
            # Purge des traces de plus de 6 mois.
            models.Index(fields=['date_creation'], name='envoi_email_date'),
        ]

    def __str__(self):
        return f'{self.get_type_display()} → {self.destinataire} ({self.get_statut_display()})'

    @property
    def est_envoye(self):
        return self.statut == self.Statut.ENVOYE

    def clean(self):
        super().clean()
        if self.destinataire:
            self.destinataire = self.destinataire.strip().lower()
