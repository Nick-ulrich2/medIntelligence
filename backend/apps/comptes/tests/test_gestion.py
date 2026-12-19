from rest_framework.test import APIClient

from comptes.models import Beneficiaire, LienAidant, Utilisateur
from ordres.tests.test_commandes import OutilsOrdres, creer_compte

URL = '/api/v1/comptes/gestion/clients/'


class ClientsGestionTests(OutilsOrdres):
    def setUp(self):
        super().setUp()
        self.client = APIClient()
        self.client.force_authenticate(self.coordinatrice)
        self.mere = Beneficiaire.objects.create(prenom='Marie', nom='Ekwalla', telephone='+237699555444')
        LienAidant.objects.create(aidant=self.compte, beneficiaire=self.mere, relation=LienAidant.Relation.PARENT)
        self.autre, _ = creer_compte('+237699887766', 'paul@exemple.cm')
        Utilisateur.objects.filter(pk=self.autre.pk).update(prenom='Paul', nom='Biya')

    def ids(self, recherche):
        return [c['id'] for c in self.client.get(f'{URL}?recherche={recherche}').data['results']]

    def test_recherche(self):
        self.assertEqual(self.ids('699887766'), [self.autre.pk])
        self.assertEqual(self.ids('awa@exemple'), [self.compte.pk])
        # Par le nom ou le téléphone d'un proche.
        self.assertEqual(self.ids('ekwalla'), [self.compte.pk])
        self.assertEqual(self.ids('699555444'), [self.compte.pk])
        # Les comptes de l'équipe ne sont pas des clients.
        self.assertEqual(self.ids('coord@medassist'), [])

    def test_fiche(self):
        commande = self.commander()
        reponse = self.client.get(f'{URL}{self.compte.pk}/')
        self.assertEqual(reponse.status_code, 200)
        self.assertEqual(reponse.data['compte']['telephone'], '+237677112233')
        proches = reponse.data['proches']
        self.assertEqual([p['prenom'] for p in proches], ['Awa', 'Marie'])
        self.assertTrue(proches[0]['est_moi_meme'])
        self.assertEqual([a['id'] for a in proches[0]['adresses']], [self.adresse.pk])
        self.assertEqual([c['id'] for c in reponse.data['commandes']], [commande.pk])
        self.assertEqual(self.client.get(f'{URL}{self.coordinatrice.pk}/').status_code, 404)

    def test_acces_reserve(self):
        patient = APIClient()
        patient.force_authenticate(self.compte)
        self.assertEqual(patient.get(URL).status_code, 403)
        self.assertEqual(APIClient().get(URL).status_code, 401)
