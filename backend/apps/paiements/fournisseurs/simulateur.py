"""Agrégateur simulé, pour le développement et les tests.

La demande de paiement reste « en attente » jusqu'à ce qu'on simule la réponse du patient avec
la route de développement POST /api/v1/paiements/simulateur/<référence>/ (seulement en DEBUG).
"""

import uuid

from django.conf import settings

from paiements.fournisseurs.base import Fournisseur, Notification


class Simulateur(Fournisseur):
    nom = 'simulateur'

    def demander_paiement(self, paiement):
        return f'SIM-{uuid.uuid4().hex[:12]}'

    def consulter(self, paiement):
        return 'en_attente'

    def lire_notification(self, request):
        contenu = request.data if isinstance(request.data, dict) else {}
        return self.notification(contenu, signature_valide=settings.DEBUG)

    def notification(self, contenu, signature_valide=True):
        return Notification(
            identifiant=str(contenu.get('identifiant') or uuid.uuid4()),
            contenu=contenu,
            signature_valide=signature_valide,
            reference=str(contenu.get('reference', '')),
            resultat=str(contenu.get('resultat', '')),
        )
