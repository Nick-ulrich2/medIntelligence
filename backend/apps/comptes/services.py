# Seule porte d'entrée pour les autres apps (logique métier, écritures).
"""Services des comptes (EP-01) : inscription, codes e-mail, connexion, mot de passe,
proches et consentements.

Les erreurs sont des ValidationError avec un code stable (ex. « code_incorrect ») et, quand
c'est utile, le champ concerné : l'API les traduit en un format d'erreur unique.

Les demandes faites sans être connecté (renvoi de code, connexion par code, mot de passe oublié)
répondent toujours de la même façon, que le compte existe ou non : on ne peut pas s'en servir
pour savoir quels numéros sont inscrits. Pour la même raison, elles ignorent sans le dire une
demande trop rapprochée ; le site bloque le bouton « renvoyer » pendant ce délai.

Attention : la vérification d'un code enregistre un essai faux avant de lever l'erreur.
Ne pas activer ATOMIC_REQUESTS, qui annulerait cet enregistrement et permettrait d'essayer
des codes sans limite.
"""

import secrets
from datetime import timedelta

from django.contrib.auth.hashers import check_password, make_password
from django.contrib.auth.models import update_last_login
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.db import transaction
from django.utils import timezone
from django.utils.translation import gettext_lazy as _

from comptes import selectors
from comptes.models import Beneficiaire, CodeEmail, Consentement, LienAidant, Utilisateur
from core.telephone import normaliser_telephone_si_valide
from notifications.models import EnvoiEmail
from notifications.services import envoyer_email

# Délai minimum entre deux codes de même objet, et nombre maximum de codes par heure.
DELAI_ENTRE_CODES = timedelta(seconds=60)
CODES_MAX_PAR_HEURE = 5

# Version des textes acceptés. À changer à chaque nouvelle version du texte affiché.
VERSIONS_TEXTES = {
    Consentement.Type.CGU: '1.0',
    Consentement.Type.DONNEES_SANTE: '1.0',
}

TYPE_EMAIL_PAR_OBJET = {
    CodeEmail.Objet.VERIFICATION_EMAIL: EnvoiEmail.Type.CODE_VERIFICATION_EMAIL,
    CodeEmail.Objet.REINITIALISATION_MOT_DE_PASSE: EnvoiEmail.Type.CODE_REINITIALISATION_MDP,
    CodeEmail.Objet.CONNEXION: EnvoiEmail.Type.CODE_CONNEXION,
}

CHAMPS_PROCHE = ('prenom', 'nom', 'date_naissance', 'telephone', 'relation')


def _erreur_identifiants():
    return ValidationError(
        _('Identifiant ou mot de passe incorrect.'),
        code='identifiants_invalides',
    )


def _erreur_code_invalide():
    return ValidationError(
        {'code': ValidationError(_('Code incorrect ou expiré. Demandez un nouveau code.'), code='code_invalide')}
    )


def _valider_mot_de_passe(mot_de_passe, utilisateur, champ):
    try:
        validate_password(mot_de_passe, utilisateur)
    except ValidationError as erreur:
        raise ValidationError({champ: erreur.error_list}) from erreur


# --- Codes envoyés par e-mail ---------------------------------------------------------------


def _envoyer_code(utilisateur, objet):
    """Crée un code, annule les précédents et l'envoie. Renvoie False si la demande est trop
    rapprochée (60 s) ou si 5 codes ont déjà été envoyés dans l'heure."""
    maintenant = timezone.now()
    codes = CodeEmail.objects.filter(utilisateur=utilisateur, objet=objet)
    dernier = codes.order_by('-date_creation').first()
    if dernier and maintenant - dernier.date_creation < DELAI_ENTRE_CODES:
        return False
    if codes.filter(date_creation__gte=maintenant - timedelta(hours=1)).count() >= CODES_MAX_PAR_HEURE:
        return False

    # Un nouveau code annule les précédents encore valables.
    codes.filter(date_utilisation__isnull=True, date_expiration__gt=maintenant).update(date_expiration=maintenant)
    code = f'{secrets.randbelow(10**6):06d}'
    CodeEmail.objects.create(
        utilisateur=utilisateur,
        objet=objet,
        code_hache=make_password(code),
        date_expiration=maintenant + CodeEmail.DUREE_VALIDITE,
    )
    envoyer_email(
        TYPE_EMAIL_PAR_OBJET[objet],
        utilisateur.email,
        {
            'prenom': utilisateur.prenom,
            'code': code,
            'minutes': int(CodeEmail.DUREE_VALIDITE.total_seconds() // 60),
        },
    )
    return True


def _consommer_code(utilisateur, objet, code):
    """Vérifie le code et le marque comme utilisé. Un essai faux est enregistré avant l'erreur ;
    au 3e essai faux, le code est grillé."""
    if utilisateur is None:
        raise _erreur_code_invalide()
    erreur = None
    with transaction.atomic():
        code_email = (
            CodeEmail.objects.select_for_update()
            .filter(utilisateur=utilisateur, objet=objet, date_utilisation__isnull=True)
            .order_by('-date_creation')
            .first()
        )
        if code_email is None or not code_email.est_utilisable:
            raise _erreur_code_invalide()
        if check_password(str(code).strip(), code_email.code_hache):
            code_email.date_utilisation = timezone.now()
            code_email.save(update_fields=['date_utilisation', 'date_modification'])
            return code_email
        code_email.nombre_essais += 1
        code_email.save(update_fields=['nombre_essais', 'date_modification'])
        restants = CodeEmail.ESSAIS_MAX - code_email.nombre_essais
        if restants > 0:
            erreur = ValidationError(
                {
                    'code': ValidationError(
                        _('Code incorrect. Il vous reste %(restants)s essai(s).'),
                        code='code_incorrect',
                        params={'restants': restants},
                    )
                }
            )
        else:
            erreur = ValidationError(
                {'code': ValidationError(_('Code incorrect. Demandez un nouveau code.'), code='code_epuise')}
            )
    # Levée hors du bloc atomique : l'essai faux reste enregistré.
    raise erreur


# --- Inscription et vérification de l'e-mail (US-101) ---------------------------------------


def inscrire(*, telephone, email, prenom, nom, mot_de_passe, accepte_cgu, accepte_donnees_sante):
    """Crée le compte, la fiche « moi-même », les consentements datés, et envoie le code de
    vérification. Le compte ne peut pas se connecter avant d'avoir vérifié son e-mail."""
    erreurs = {}
    if not accepte_cgu:
        erreurs['accepte_cgu'] = ValidationError(
            _("Vous devez accepter les conditions générales d'utilisation."), code='cgu_requises'
        )
    if not accepte_donnees_sante:
        erreurs['accepte_donnees_sante'] = ValidationError(
            _('Vous devez accepter le traitement de vos données de santé pour commander des soins.'),
            code='donnees_sante_requises',
        )

    utilisateur = Utilisateur(
        # Normalisé avant la vérification de longueur : « +237 6 77 11 22 33 » est accepté.
        telephone=normaliser_telephone_si_valide(telephone),
        email=email,
        prenom=prenom.strip(),
        nom=nom.strip(),
        role=Utilisateur.Role.PATIENT,
    )
    try:
        utilisateur.full_clean(exclude=['password'])
    except ValidationError as erreur:
        erreurs.update(erreur.error_dict)
    try:
        _valider_mot_de_passe(mot_de_passe, utilisateur, 'mot_de_passe')
    except ValidationError as erreur:
        erreurs.update(erreur.error_dict)
    if erreurs:
        raise ValidationError(erreurs)

    with transaction.atomic():
        utilisateur.set_password(mot_de_passe)
        utilisateur.save()
        fiche = Beneficiaire.objects.create(
            prenom=utilisateur.prenom,
            nom=utilisateur.nom,
            telephone=utilisateur.telephone,
            compte=utilisateur,
        )
        LienAidant.objects.create(aidant=utilisateur, beneficiaire=fiche, relation=LienAidant.Relation.MOI_MEME)
        for type_consentement in (Consentement.Type.CGU, Consentement.Type.DONNEES_SANTE):
            Consentement.objects.create(
                utilisateur=utilisateur,
                type=type_consentement,
                accorde=True,
                version_texte=VERSIONS_TEXTES[type_consentement],
            )
        _envoyer_code(utilisateur, CodeEmail.Objet.VERIFICATION_EMAIL)
    return utilisateur


def verifier_email(*, identifiant, code):
    """Valide le code de vérification. Renvoie l'utilisateur : l'API le connecte directement."""
    utilisateur = selectors.utilisateur_par_identifiant(identifiant)
    if utilisateur is not None and not utilisateur.is_active:
        utilisateur = None
    _consommer_code(utilisateur, CodeEmail.Objet.VERIFICATION_EMAIL, code)
    if not utilisateur.email_verifie:
        utilisateur.email_verifie = True
        utilisateur.save(update_fields=['email_verifie'])
    update_last_login(None, utilisateur)
    return utilisateur


def renvoyer_code_verification(*, identifiant):
    """Renvoie un code si le compte existe et n'est pas encore vérifié. Ne dit jamais rien."""
    utilisateur = selectors.utilisateur_par_identifiant(identifiant)
    if utilisateur is not None and utilisateur.is_active and not utilisateur.email_verifie:
        _envoyer_code(utilisateur, CodeEmail.Objet.VERIFICATION_EMAIL)


# --- Connexion (US-102) ---------------------------------------------------------------------


def authentifier(*, identifiant, mot_de_passe):
    """Connexion par téléphone ou e-mail et mot de passe. Renvoie l'utilisateur."""
    utilisateur = selectors.utilisateur_par_identifiant(identifiant)
    if utilisateur is None:
        # Même temps de calcul qu'un vrai compte : on ne devine pas les comptes à la durée.
        make_password(mot_de_passe)
        raise _erreur_identifiants()
    if not utilisateur.check_password(mot_de_passe) or not utilisateur.is_active:
        raise _erreur_identifiants()
    if not utilisateur.email_verifie:
        raise ValidationError(
            _('Vérifiez votre adresse e-mail avec le code reçu avant de vous connecter.'),
            code='email_non_verifie',
        )
    update_last_login(None, utilisateur)
    return utilisateur


def demander_code_connexion(*, identifiant):
    """Envoie un code de connexion si le compte existe et est vérifié. Ne dit jamais rien."""
    utilisateur = selectors.utilisateur_par_identifiant(identifiant)
    if utilisateur is not None and utilisateur.is_active and utilisateur.email_verifie:
        _envoyer_code(utilisateur, CodeEmail.Objet.CONNEXION)


def connecter_par_code(*, identifiant, code):
    """Connexion sans mot de passe, avec le code reçu par e-mail. Renvoie l'utilisateur."""
    utilisateur = selectors.utilisateur_par_identifiant(identifiant)
    if utilisateur is not None and not (utilisateur.is_active and utilisateur.email_verifie):
        utilisateur = None
    _consommer_code(utilisateur, CodeEmail.Objet.CONNEXION, code)
    update_last_login(None, utilisateur)
    return utilisateur


# --- Mot de passe (US-103) ------------------------------------------------------------------


def demander_reinitialisation(*, identifiant):
    """Envoie un code de réinitialisation si le compte existe. Ne dit jamais rien."""
    utilisateur = selectors.utilisateur_par_identifiant(identifiant)
    if utilisateur is not None and utilisateur.is_active:
        _envoyer_code(utilisateur, CodeEmail.Objet.REINITIALISATION_MOT_DE_PASSE)


def reinitialiser_mot_de_passe(*, identifiant, code, nouveau_mot_de_passe):
    """Change le mot de passe avec le code reçu. L'e-mail est alors considéré comme vérifié."""
    utilisateur = selectors.utilisateur_par_identifiant(identifiant)
    if utilisateur is None or not utilisateur.is_active:
        raise _erreur_code_invalide()
    # Le mot de passe est contrôlé avant le code : un mot de passe trop faible ne coûte pas d'essai.
    _valider_mot_de_passe(nouveau_mot_de_passe, utilisateur, 'nouveau_mot_de_passe')
    _consommer_code(utilisateur, CodeEmail.Objet.REINITIALISATION_MOT_DE_PASSE, code)
    utilisateur.set_password(nouveau_mot_de_passe)
    utilisateur.email_verifie = True
    utilisateur.save(update_fields=['password', 'email_verifie'])
    return utilisateur


def changer_mot_de_passe(utilisateur, *, ancien_mot_de_passe, nouveau_mot_de_passe):
    if not utilisateur.check_password(ancien_mot_de_passe):
        raise ValidationError(
            {'ancien_mot_de_passe': ValidationError(_('Mot de passe actuel incorrect.'), code='mot_de_passe_incorrect')}
        )
    _valider_mot_de_passe(nouveau_mot_de_passe, utilisateur, 'nouveau_mot_de_passe')
    utilisateur.set_password(nouveau_mot_de_passe)
    utilisateur.save(update_fields=['password'])
    return utilisateur


# --- Profil ---------------------------------------------------------------------------------


def modifier_profil(utilisateur, *, prenom=None, nom=None, telephone=None, mot_de_passe=None):
    """Prénom et nom modifiables librement ; le téléphone (identifiant) demande le mot de passe.
    L'e-mail n'est pas modifiable en V1a. La fiche « moi-même » suit le profil."""
    if prenom is not None:
        utilisateur.prenom = prenom.strip()
    if nom is not None:
        utilisateur.nom = nom.strip()
    if telephone is not None:
        ancien = utilisateur.telephone
        utilisateur.telephone = normaliser_telephone_si_valide(telephone)
        utilisateur.full_clean(exclude=['password'])
        if utilisateur.telephone != ancien and not utilisateur.check_password(mot_de_passe or ''):
            raise ValidationError(
                {
                    'mot_de_passe': ValidationError(
                        _('Confirmez votre mot de passe pour changer de numéro.'), code='mot_de_passe_requis'
                    )
                }
            )
    else:
        utilisateur.full_clean(exclude=['password'])

    with transaction.atomic():
        utilisateur.save(update_fields=['prenom', 'nom', 'telephone'])
        Beneficiaire.objects.filter(compte=utilisateur).update(
            prenom=utilisateur.prenom,
            nom=utilisateur.nom,
            telephone=utilisateur.telephone,
            date_modification=timezone.now(),
        )
    return utilisateur


# --- Proches (US-104) -----------------------------------------------------------------------


def _verifier_relation(relation):
    if relation == LienAidant.Relation.MOI_MEME:
        raise ValidationError(
            {'relation': ValidationError(_('Choisissez votre lien avec ce proche.'), code='relation_invalide')}
        )


def ajouter_proche(aidant, *, prenom, nom, relation, date_naissance=None, telephone=''):
    """Crée la fiche d'un proche, propre à cet aidant (pas de partage entre aidants en V1a)."""
    _verifier_relation(relation)
    proche = Beneficiaire(
        prenom=prenom.strip(),
        nom=nom.strip(),
        date_naissance=date_naissance,
        telephone=normaliser_telephone_si_valide(telephone) if telephone else '',
    )
    proche.full_clean()
    lien = LienAidant(aidant=aidant, relation=relation)
    lien.full_clean(exclude=['beneficiaire'])
    with transaction.atomic():
        proche.save()
        lien.beneficiaire = proche
        lien.save()
    return proche


def modifier_proche(aidant, beneficiaire_id, **champs):
    """Modifie un proche de l'aidant. La fiche « moi-même » se modifie par le profil."""
    inconnus = set(champs) - set(CHAMPS_PROCHE)
    if inconnus:
        raise TypeError(f'Champs non modifiables : {", ".join(sorted(inconnus))}')
    lien = selectors.lien_proche(aidant, beneficiaire_id)
    proche = lien.beneficiaire
    if 'relation' in champs:
        _verifier_relation(champs['relation'])
        lien.relation = champs.pop('relation')
    if champs.get('telephone'):
        champs['telephone'] = normaliser_telephone_si_valide(champs['telephone'])
    for champ, valeur in champs.items():
        setattr(proche, champ, valeur.strip() if isinstance(valeur, str) else valeur)
    proche.full_clean()
    with transaction.atomic():
        proche.save()
        lien.save(update_fields=['relation', 'date_modification'])
    return proche


def retirer_proche(aidant, beneficiaire_id):
    """Retire un proche de la liste de l'aidant. Sa fiche est supprimée seulement si elle n'a
    aucune commande et aucun autre aidant ; sinon elle est gardée pour l'historique."""
    lien = selectors.lien_proche(aidant, beneficiaire_id)
    proche = lien.beneficiaire
    with transaction.atomic():
        lien.delete()
        if not proche.commandes.exists() and not proche.liens_aidant.exists():
            proche.delete()


# --- Consentements --------------------------------------------------------------------------


def donner_consentement(utilisateur, type_consentement):
    """Ajoute un accord daté, sauf si le dernier choix est déjà un accord à la même version."""
    version = VERSIONS_TEXTES[type_consentement]
    dernier = selectors.dernier_consentement(utilisateur, type_consentement)
    if dernier is not None and dernier.accorde and dernier.version_texte == version:
        return dernier
    return Consentement.objects.create(
        utilisateur=utilisateur, type=type_consentement, accorde=True, version_texte=version
    )


def retirer_consentement(utilisateur, type_consentement):
    """Ajoute un retrait daté. Seul le consentement aux données de santé peut être retiré :
    sans lui, le patient ne peut plus commander jusqu'à ce qu'il le redonne."""
    if type_consentement != Consentement.Type.DONNEES_SANTE:
        raise ValidationError(_('Ce consentement ne peut pas être retiré.'), code='consentement_non_retirable')
    dernier = selectors.dernier_consentement(utilisateur, type_consentement)
    if dernier is not None and not dernier.accorde:
        return dernier
    return Consentement.objects.create(
        utilisateur=utilisateur,
        type=type_consentement,
        accorde=False,
        version_texte=VERSIONS_TEXTES[type_consentement],
    )
