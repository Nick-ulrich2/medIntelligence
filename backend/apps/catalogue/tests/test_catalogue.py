from datetime import date, time

from django.core.exceptions import ValidationError
from django.test import TestCase
from rest_framework.test import APIClient

from catalogue import services
from catalogue.models import CategorieSoin, JourFerie, Soin
from geo.models import Quartier

URL = '/api/v1/catalogue/'
LUNDI = date(2027, 1, 4)
DIMANCHE = date(2027, 1, 3)


class OutilsCatalogue(TestCase):
    """Les migrations créent le catalogue masqué ; chaque test rend visible ce dont il a besoin."""

    def setUp(self):
        self.client = APIClient()
        CategorieSoin.objects.update(visible=True)
        self.categorie = CategorieSoin.objects.create(nom='Tests', ordre=0)
        self.pansement = Soin.objects.create(
            categorie=self.categorie, nom='Pansement test', description='Pansement.', intervenant='infirmier',
            duree_min=15, duree_max=20, prix=5000, ordre=2,
        )
        self.garde = Soin.objects.create(
            categorie=self.categorie, nom='Garde test', description='Garde.', intervenant='aide_soignant',
            duree_min=480, duree_max=720, prix=15000, majoration_horaire_applicable=False, ordre=1,
        )
        self.masque = Soin.objects.create(
            categorie=self.categorie, nom='Soin masque', description='-', intervenant='infirmier',
            duree_min=10, prix=1000, visible=False,
        )
        self.akwa = Quartier.objects.get(nom='Akwa')
        self.akwa.desservi = True
        self.akwa.frais_deplacement = 1000
        self.akwa.save()


class CalculerPrixTests(OutilsCatalogue):
    def test_jour_de_semaine_sans_majoration(self):
        prix = services.calculer_prix(self.pansement, self.akwa, LUNDI, time(8, 30))
        self.assertEqual((prix.prix_soin, prix.taux_majoration, prix.montant_majoration), (5000, 0, 0))
        self.assertEqual((prix.frais_deplacement, prix.total), (1000, 6000))

    def test_soiree_nuit_dimanche_et_jour_ferie(self):
        cas = [
            (LUNDI, time(18, 30), 20),
            (LUNDI, time(22, 30), 50),
            (LUNDI, time(0, 30), 50),
            (DIMANCHE, time(8, 30), 20),
            (DIMANCHE, time(18, 30), 30),
        ]
        for jour, heure, taux in cas:
            with self.subTest(jour=jour, heure=heure):
                self.assertEqual(services.calculer_prix(self.pansement, self.akwa, jour, heure).taux_majoration, taux)
        JourFerie.objects.create(date=LUNDI, nom='Férié de test')
        prix = services.calculer_prix(self.pansement, self.akwa, LUNDI, time(8, 30))
        self.assertEqual((prix.taux_majoration, prix.montant_majoration, prix.total), (20, 1000, 7000))

    def test_soin_sans_majoration_horaire(self):
        self.assertEqual(services.calculer_prix(self.garde, self.akwa, LUNDI, time(22, 30)).taux_majoration, 0)
        self.assertEqual(services.calculer_prix(self.garde, self.akwa, DIMANCHE, time(22, 30)).taux_majoration, 20)

    def test_quartier_non_desservi_et_creneau_invalide(self):
        bonaberi = Quartier.objects.get(nom='Bonabéri')
        with self.assertRaises(ValidationError) as erreur:
            services.calculer_prix(self.pansement, bonaberi, LUNDI, time(8, 30))
        self.assertEqual(erreur.exception.error_dict['quartier'][0].code, 'quartier_non_desservi')
        with self.assertRaises(ValidationError) as erreur:
            services.calculer_prix(self.pansement, self.akwa, LUNDI, time(9, 0))
        self.assertEqual(erreur.exception.error_dict['heure_debut'][0].code, 'creneau_invalide')


class CatalogueApiTests(OutilsCatalogue):
    def test_catalogue_seulement_le_visible(self):
        reponse = self.client.get(URL)
        self.assertEqual(reponse.status_code, 200)
        # Les catégories des migrations n'ont que des soins masqués : elles n'apparaissent pas.
        self.assertEqual([c['nom'] for c in reponse.data], ['Tests'])
        soins = reponse.data[0]['soins']
        self.assertEqual([s['nom'] for s in soins], ['Garde test', 'Pansement test'])
        pansement = soins[1]
        self.assertEqual(pansement['intervenant'], {'code': 'infirmier', 'libelle': 'Infirmier(ère)'})
        self.assertEqual(pansement['duree'], {'min': 15, 'max': 20, 'texte': '15 – 20 min'})
        self.assertNotIn('majoration_horaire_applicable', pansement)
        self.assertFalse(pansement['est_forfait'])

    def test_categorie_masquee_cache_ses_soins(self):
        self.categorie.visible = False
        self.categorie.save()
        self.assertEqual(self.client.get(URL).data, [])
        self.assertEqual(self.client.get(f'{URL}soins/pansement-test/').status_code, 404)

    def test_fiche_soin(self):
        reponse = self.client.get(f'{URL}soins/pansement-test/')
        self.assertEqual(reponse.status_code, 200)
        self.assertEqual(reponse.data['categorie'], {'id': self.categorie.pk, 'nom': 'Tests'})
        reponse = self.client.get(f'{URL}soins/soin-masque/')
        self.assertEqual(reponse.status_code, 404)
        self.assertEqual(reponse.json()['erreurs'][0]['code'], 'not_found')

    def test_creneaux(self):
        reponse = self.client.get(f'{URL}creneaux/')
        self.assertEqual(len(reponse.data), 12)
        self.assertEqual(
            reponse.data[0], {'heure_debut': '06:30', 'libelle': '06 h 30 – 08 h 30', 'tranche': 'jour'}
        )
        self.assertEqual(reponse.data[6]['tranche'], 'soiree')
        self.assertEqual(reponse.data[8]['tranche'], 'nuit')

    def test_estimation(self):
        donnees = {'soin': self.pansement.pk, 'quartier': self.akwa.pk, 'date': '2027-01-03', 'heure_debut': '18:30'}
        reponse = self.client.post(f'{URL}estimation/', donnees, format='json')
        self.assertEqual(reponse.status_code, 200, reponse.content)
        self.assertEqual(
            reponse.data,
            {'prix_soin': 5000, 'taux_majoration': 30, 'montant_majoration': 1500, 'frais_deplacement': 1000,
             'total': 7500},
        )

    def test_estimation_refusee(self):
        bonaberi = Quartier.objects.get(nom='Bonabéri')
        donnees = {'soin': self.pansement.pk, 'quartier': bonaberi.pk, 'date': '2027-01-04', 'heure_debut': '08:30'}
        reponse = self.client.post(f'{URL}estimation/', donnees, format='json')
        self.assertEqual(reponse.status_code, 400)
        self.assertEqual(reponse.json()['erreurs'][0]['champ'], 'quartier')
        self.assertEqual(reponse.json()['erreurs'][0]['code'], 'quartier_non_desservi')
        donnees = {'soin': self.masque.pk, 'quartier': self.akwa.pk, 'date': '2027-01-04', 'heure_debut': '08:30'}
        reponse = self.client.post(f'{URL}estimation/', donnees, format='json')
        self.assertEqual([(e['champ'], e['code']) for e in reponse.json()['erreurs']], [('soin', 'does_not_exist')])
