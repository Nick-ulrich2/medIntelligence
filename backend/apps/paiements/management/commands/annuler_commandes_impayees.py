"""À lancer toutes les 5 minutes par le serveur (cron), en attendant Celery :

    */5 * * * * cd /chemin/backend && python manage.py annuler_commandes_impayees
"""

from django.core.management.base import BaseCommand

from paiements.services import annuler_commandes_impayees


class Command(BaseCommand):
    help = 'Expire les paiements Mobile Money sans réponse et annule les commandes impayées après 30 minutes.'

    def handle(self, *args, **options):
        bilan = annuler_commandes_impayees()
        self.stdout.write(
            f'{bilan.tentatives_expirees} tentative(s) expirée(s), {bilan.commandes_annulees} commande(s) annulée(s).'
        )
