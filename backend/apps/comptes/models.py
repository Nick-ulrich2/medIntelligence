from datetime import timedelta

import phonenumbers
from django.conf import settings
from django.contrib.auth.models import AbstractBaseUser, BaseUserManager, PermissionsMixin
from django.core.exceptions import ValidationError
from django.db import models
from django.db.models.functions import Lower
from django.utils import timezone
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
    normaliser_telephone(valeur)


class GestionnaireUtilisateur(BaseUserManager):
    """Création des comptes : le téléphone sert d'identifiant de connexion,
    l'e-mail sert à recevoir les codes (pas de SMS)."""

    use_in_migrations = True

    def _creer(self, telephone, email, password, **champs):
        if not telephone:
            raise ValueError(_('Le numéro de téléphone est obligatoire.'))
        if not email:
            raise ValueError(_("L'adresse e-mail est obligatoire."))
        utilisateur = self.model(
            telephone=normaliser_telephone(telephone),
            email=self.normalize_email(email).lower(),
            **champs,
        )
        utilisateur.set_password(password)
        utilisateur.save(using=self._db)
        return utilisateur

    def create_user(self, telephone, email, password=None, **champs):
        champs.setdefault('role', Utilisateur.Role.PATIENT)
        champs.setdefault('is_staff', False)
        champs.setdefault('is_superuser', False)
        return self._creer(telephone, email, password, **champs)

    def create_superuser(self, telephone, email, password=None, **champs):
        champs.setdefault('role', Utilisateur.Role.ADMINISTRATEUR)
        champs.setdefault('is_staff', True)
        champs.setdefault('is_superuser', True)
        champs.setdefault('email_verifie', True)
        if not champs['is_staff'] or not champs['is_superuser']:
            raise ValueError(_('Un superutilisateur doit avoir is_staff et is_superuser.'))
        return self._creer(telephone, email, password, **champs)

    def get_by_natural_key(self, telephone):
        # Retrouve le compte même si le numéro est saisi sans indicatif ou avec des espaces.
        try:
            telephone = normaliser_telephone(telephone)
        except ValidationError:
            pass
        return super().get_by_natural_key(telephone)


class Utilisateur(AbstractBaseUser, PermissionsMixin):
    """Compte de connexion (EP-01). Connexion par téléphone et mot de passe."""

    class Role(models.TextChoices):
        PATIENT = 'patient', _('Patient')
        COORDINATRICE = 'coordinatrice', _('Coordinatrice')
        ADMINISTRATEUR = 'administrateur', _('Administrateur')

    telephone = models.CharField(
        _('téléphone'),
        max_length=16,
        unique=True,
        validators=[valider_telephone],
        help_text=_('Enregistré au format international, ex. +237690000000.'),
    )
    email = models.EmailField(_('adresse e-mail'), unique=True)
    prenom = models.CharField(_('prénom'), max_length=150)
    nom = models.CharField(_('nom'), max_length=150)
    role = models.CharField(_('rôle'), max_length=20, choices=Role.choices, default=Role.PATIENT)
    email_verifie = models.BooleanField(_('e-mail vérifié'), default=False)
    is_active = models.BooleanField(_('actif'), default=True)
    is_staff = models.BooleanField(_("accès à l'administration"), default=False)
    date_inscription = models.DateTimeField(_("date d'inscription"), default=timezone.now)

    objects = GestionnaireUtilisateur()

    USERNAME_FIELD = 'telephone'
    EMAIL_FIELD = 'email'
    REQUIRED_FIELDS = ['email', 'prenom', 'nom']

    class Meta:
        verbose_name = _('utilisateur')
        verbose_name_plural = _('utilisateurs')
        constraints = [
            models.UniqueConstraint(Lower('email'), name='utilisateur_email_unique_insensible_casse'),
        ]

    def __str__(self):
        return self.telephone

    def clean(self):
        super().clean()
        if self.telephone:
            self.telephone = normaliser_telephone(self.telephone)
        if self.email:
            self.email = self.__class__.objects.normalize_email(self.email).lower()

    def get_full_name(self):
        return f'{self.prenom} {self.nom}'.strip()

    def get_short_name(self):
        return self.prenom


class Beneficiaire(models.Model):
    """Personne qui reçoit les soins : le patient lui-même ou un proche (US-104)."""

    prenom = models.CharField(_('prénom'), max_length=150)
    nom = models.CharField(_('nom'), max_length=150)
    date_naissance = models.DateField(_('date de naissance'), null=True, blank=True)
    telephone = models.CharField(
        _('téléphone'),
        max_length=16,
        blank=True,
        validators=[valider_telephone],
        help_text=_('Enregistré au format international, ex. +237690000000.'),
    )
    # Renseigné seulement pour la fiche « moi-même » du titulaire du compte.
    compte = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name='fiche_beneficiaire',
        verbose_name=_('compte du titulaire'),
    )
    aidants = models.ManyToManyField(
        settings.AUTH_USER_MODEL,
        through='LienAidant',
        related_name='beneficiaires',
        verbose_name=_('aidants'),
    )
    date_creation = models.DateTimeField(_('date de création'), auto_now_add=True)
    date_modification = models.DateTimeField(_('date de modification'), auto_now=True)

    class Meta:
        verbose_name = _('bénéficiaire')
        verbose_name_plural = _('bénéficiaires')

    def __str__(self):
        return f'{self.prenom} {self.nom}'.strip()

    def clean(self):
        super().clean()
        if self.telephone:
            self.telephone = normaliser_telephone(self.telephone)


class LienAidant(models.Model):
    """Lien entre un compte (l'aidant) et un bénéficiaire dont il commande les soins."""

    class Relation(models.TextChoices):
        MOI_MEME = 'moi_meme', _('Moi-même')
        PARENT = 'parent', _('Parent')
        ENFANT = 'enfant', _('Enfant')
        CONJOINT = 'conjoint', _('Conjoint')
        AUTRE = 'autre', _('Autre')

    aidant = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='liens_aidant',
        verbose_name=_('aidant'),
    )
    beneficiaire = models.ForeignKey(
        Beneficiaire,
        on_delete=models.CASCADE,
        related_name='liens_aidant',
        verbose_name=_('bénéficiaire'),
    )
    relation = models.CharField(_('relation'), max_length=20, choices=Relation.choices)
    date_creation = models.DateTimeField(_('date de création'), auto_now_add=True)

    class Meta:
        verbose_name = _("lien d'aidant")
        verbose_name_plural = _("liens d'aidant")
        constraints = [
            models.UniqueConstraint(fields=['aidant', 'beneficiaire'], name='lien_aidant_unique'),
        ]

    def __str__(self):
        return f'{self.aidant} → {self.beneficiaire} ({self.get_relation_display()})'


class CodeEmail(models.Model):
    """Code à usage unique envoyé par e-mail : 6 chiffres, 10 minutes, 5 essais."""

    DUREE_VALIDITE = timedelta(minutes=10)
    ESSAIS_MAX = 5

    class Objet(models.TextChoices):
        VERIFICATION_EMAIL = 'verification_email', _("Vérification de l'e-mail")
        REINITIALISATION_MOT_DE_PASSE = 'reinitialisation_mdp', _('Réinitialisation du mot de passe')
        CONNEXION = 'connexion', _('Connexion par code')

    utilisateur = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='codes_email',
        verbose_name=_('utilisateur'),
    )
    objet = models.CharField(_('objet'), max_length=30, choices=Objet.choices)
    # Le code n'est jamais stocké en clair.
    code_hache = models.CharField(_('code haché'), max_length=128)
    nombre_essais = models.PositiveSmallIntegerField(_("nombre d'essais"), default=0)
    date_creation = models.DateTimeField(_('date de création'), auto_now_add=True)
    date_expiration = models.DateTimeField(_("date d'expiration"))
    date_utilisation = models.DateTimeField(_("date d'utilisation"), null=True, blank=True)

    class Meta:
        verbose_name = _('code e-mail')
        verbose_name_plural = _('codes e-mail')
        indexes = [
            models.Index(fields=['utilisateur', 'objet'], name='code_email_utilisateur_objet'),
        ]

    def __str__(self):
        return f'{self.utilisateur} · {self.get_objet_display()}'

    @property
    def est_expire(self):
        return timezone.now() >= self.date_expiration

    @property
    def est_epuise(self):
        return self.nombre_essais >= self.ESSAIS_MAX

    @property
    def est_utilisable(self):
        return self.date_utilisation is None and not self.est_expire and not self.est_epuise


class Consentement(models.Model):
    """Historique daté des consentements : chaque accord ou retrait ajoute une ligne."""

    class Type(models.TextChoices):
        DONNEES_SANTE = 'donnees_sante', _('Traitement des données de santé')

    utilisateur = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='consentements',
        verbose_name=_('utilisateur'),
    )
    type = models.CharField(_('type'), max_length=30, choices=Type.choices)
    accorde = models.BooleanField(_('accordé'))
    version_texte = models.CharField(_('version du texte'), max_length=20)
    date = models.DateTimeField(_('date'), auto_now_add=True)

    class Meta:
        verbose_name = _('consentement')
        verbose_name_plural = _('consentements')
        ordering = ['-date']
        indexes = [
            models.Index(fields=['utilisateur', 'type', '-date'], name='consentement_dernier'),
        ]

    def __str__(self):
        etat = _('accordé') if self.accorde else _('retiré')
        return f'{self.utilisateur} · {self.get_type_display()} · {etat}'
