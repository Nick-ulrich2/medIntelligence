from datetime import timedelta
from uuid import uuid4

from rest_framework.test import APIClient

from comptes.models import Utilisateur
from ordres import services as ordres_services
from paiements import services
from paiements.fournisseurs import Notification
from paiements.tests.test_paiements import OutilsPaiements

URL = '/api/v1/paiements/gestion/'


class PaiementsGestionTests(OutilsPaiements):
    def setUp(self):
        super().setUp()
        self.client = APIClient()
        self.client.force_authenticate(self.coordinatrice)

    def post(self, chemin, donnees):
        with self.captureOnCommitCallbacks(execute=True):
            return self.client.post(URL + chemin, donnees, format='json')

    def test_acces_reserve(self):
        patient = APIClient()
        patient.force_authenticate(self.compte)
        self.assertEqual(patient.get(f'{URL}paiements/').status_code, 403)
        self.assertEqual(patient.get(f'{URL}notifications/').status_code, 403)

    def test_liste_et_filtres(self):
        visite = services.payer_commande(self.commander(), moyen='a_la_visite')
        momo = self.payer_momo(self.commander(date_soin=visite.commande.date_soin + timedelta(days=1)))
        reponse = self.client.get(f'{URL}paiements/?statut=a_encaisser')
        self.assertEqual([p['reference'] for p in reponse.data['results']], [str(visite.reference)])
        self.assertEqual(reponse.data['results'][0]['compte']['telephone'], '+237677112233')
        reponse = self.client.get(f'{URL}paiements/?moyen=mtn_momo')
        self.assertEqual([p['reference'] for p in reponse.data['results']], [str(momo.reference)])
        reponse = self.client.get(f'{URL}paiements/?recherche={momo.commande.reference}')
        self.assertEqual(reponse.data['count'], 1)
        self.assertEqual(self.client.get(f'{URL}paiements/?statut=paye').status_code, 400)

    def test_encaisser(self):
        commande = self.commander()
        paiement = services.payer_commande(commande, moyen='a_la_visite')
        reponse = self.post(f'paiements/{paiement.reference}/encaisser/', {'mode_encaissement': 'especes'})
        self.assertEqual([e['code'] for e in reponse.json()['erreurs']], ['statut_incompatible'])
        ordres_services.affecter_soignant(commande, self.infirmier, self.coordinatrice)
        reponse = self.post(f'paiements/{paiement.reference}/encaisser/', {'mode_encaissement': 'especes'})
        self.assertEqual(reponse.status_code, 200, reponse.content)
        self.assertEqual(reponse.data['statut']['code'], 'encaisse')
        self.assertEqual(reponse.data['encaisse_par']['id'], self.coordinatrice.pk)

    def test_rembourser(self):
        paiement = self.payer_momo()
        self.notifier(paiement, 'reussi')
        reponse = self.post(f'paiements/{paiement.reference}/rembourser/', {'montant': 0, 'motif': 'x'})
        self.assertEqual(reponse.json()['erreurs'][0]['champ'], 'montant')
        reponse = self.post(f'paiements/{paiement.reference}/rembourser/', {'montant': 3000, 'motif': 'Annulation tardive'})
        self.assertEqual(reponse.status_code, 200, reponse.content)
        self.assertEqual((reponse.data['statut']['code'], reponse.data['montant_rembourse']), ('rembourse', 3000))
        self.assertEqual(reponse.data['rembourse_par']['id'], self.coordinatrice.pk)
        self.assertEqual(self.client.get(f'{URL}paiements/{uuid4()}/').status_code, 404)

    def test_notifications_a_verifier(self):
        paiement = self.payer_momo()
        self.notifier(paiement, 'reussi')  # Traitée sans erreur : pas à vérifier.
        services.traiter_notification(
            'simulateur', Notification(identifiant='inconnu', contenu={'x': 1}, signature_valide=True, reference=str(uuid4()))
        )
        reponse = self.client.get(f'{URL}notifications/')
        self.assertEqual([e['identifiant'] for e in reponse.data['results']], ['inconnu'])
        self.assertIn('Aucun paiement', reponse.data['results'][0]['erreur'])
        self.assertEqual(reponse.data['results'][0]['contenu'], {'x': 1})
        self.assertEqual(self.client.get(f'{URL}notifications/?tous=true').data['count'], 2)
        admin = APIClient()
        admin.force_authenticate(
            Utilisateur.objects.create_user('+237699000011', 'a@medassist.cm', 'x', role=Utilisateur.Role.ADMINISTRATEUR)
        )
        self.assertEqual(admin.get(f'{URL}notifications/').status_code, 200)
