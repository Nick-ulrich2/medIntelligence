# Seule porte d'entrée pour les autres apps (logique métier, écritures).
"""Envoi des e-mails de la plateforme (US-123).

V1a : l'e-mail part directement, juste après l'enregistrement en base (transaction.on_commit).
Un échec d'envoi est noté dans la trace EnvoiEmail et ne bloque jamais l'action de l'utilisateur.
Quand Celery sera ajouté, seule la fonction _expedier passera dans une tâche (tasks.py).
"""

import logging

from django.core.mail import send_mail
from django.db import transaction
from django.template.loader import render_to_string
from django.utils import timezone
from django.utils.translation import gettext_lazy as _

from notifications.models import EnvoiEmail

logger = logging.getLogger(__name__)

# Objet de chaque e-mail. Le texte est dans templates/notifications/emails/<type>.txt.
OBJETS = {
    EnvoiEmail.Type.CODE_VERIFICATION_EMAIL: _('MedAssist+ : votre code de vérification'),
    EnvoiEmail.Type.CODE_REINITIALISATION_MDP: _('MedAssist+ : réinitialisation de votre mot de passe'),
    EnvoiEmail.Type.CODE_CONNEXION: _('MedAssist+ : votre code de connexion'),
    EnvoiEmail.Type.COMMANDE_RECUE: _('MedAssist+ : commande %(reference)s reçue'),
    EnvoiEmail.Type.SOIGNANT_AFFECTE: _('MedAssist+ : votre soignant pour la commande %(reference)s'),
    EnvoiEmail.Type.SOIN_TERMINE: _('MedAssist+ : soin terminé (commande %(reference)s)'),
    EnvoiEmail.Type.COMMANDE_ANNULEE: _('MedAssist+ : commande %(reference)s annulée'),
    EnvoiEmail.Type.COMMANDE_REPROGRAMMEE: _('MedAssist+ : commande %(reference)s reprogrammée'),
    EnvoiEmail.Type.ALERTE_NOUVELLE_COMMANDE: _('Nouvelle commande %(reference)s'),
    EnvoiEmail.Type.PAIEMENT_RECU: _('MedAssist+ : reçu de paiement (commande %(reference)s)'),
    EnvoiEmail.Type.ACCUSE_RECEPTION_DEVIS: _('MedAssist+ : demande de devis %(reference)s reçue'),
    EnvoiEmail.Type.ALERTE_NOUVELLE_DEMANDE_DEVIS: _('Nouvelle demande de devis %(reference)s (%(type)s)'),
    EnvoiEmail.Type.ALERTE_PAIEMENT_COMMANDE_ANNULEE: _('À rembourser : paiement reçu pour la commande %(reference)s'),
}


def envoyer_email(type_email, destinataire, contexte, *, commande=None, demande_devis=None):
    """Enregistre la trace et envoie l'e-mail une fois la transaction validée.

    Le contexte (qui peut contenir un code) sert seulement à écrire l'e-mail : il n'est jamais
    stocké. Si la transaction est annulée, aucun e-mail ne part.
    """
    envoi = EnvoiEmail.objects.create(
        type=type_email,
        destinataire=destinataire.strip().lower(),
        commande=commande,
        demande_devis=demande_devis,
    )
    transaction.on_commit(lambda: _expedier(envoi.pk, contexte))
    return envoi


def _expedier(envoi_id, contexte):
    envoi = EnvoiEmail.objects.get(pk=envoi_id)
    if envoi.est_envoye:
        # Déjà parti (tâche relancée) : on ne renvoie pas.
        return
    envoi.nombre_essais += 1
    try:
        texte = render_to_string(f'notifications/emails/{envoi.type}.txt', contexte)
        send_mail(str(OBJETS[envoi.type]) % contexte, texte, None, [envoi.destinataire])
    except Exception as erreur:  # Le fournisseur peut échouer de mille façons : on note et on continue.
        logger.exception("Échec de l'envoi de l'e-mail %s", envoi.pk)
        envoi.statut = EnvoiEmail.Statut.ECHOUE
        envoi.erreur = (str(erreur) or erreur.__class__.__name__)[:500]
    else:
        envoi.statut = EnvoiEmail.Statut.ENVOYE
        envoi.erreur = ''
        envoi.date_envoi = timezone.now()
    envoi.save(update_fields=['statut', 'nombre_essais', 'erreur', 'date_envoi', 'date_modification'])
