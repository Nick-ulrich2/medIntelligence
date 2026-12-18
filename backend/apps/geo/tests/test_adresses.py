from datetime import date, time

from django.core.exceptions import ValidationError
from django.test import TestCase
from rest_framework.test import APIClient

from comptes.models import Beneficiaire, LienAidant, Utilisateur
from geo import services
from geo.models import Adresse, Quartier
from ordres.models import Commande

URL = '/api/v1/geo/'


def creer_compte(telephone, email):
    utilisateur = Utilisateur.objects.create_user(telephone, email, 'Douala-2026!', prenom='Awa', nom='Ngo')
    fiche = Beneficiaire.objects.create(prenom='Awa', nom='Ngo', compte=utilisateur)
    LienAidant.objects.create(aidant=utilisateur, beneficiaire=fiche, relation=LienAidant.Relation.MOI_MEME)
    return utilisateur, fiche


class OutilsGeo(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.utilisateur, self.fiche = creer_compte('+237677112233', 'awa@exemple.cm')
        self.mere = Beneficiaire.objects.create(prenom='Marie', nom='Ngo')
        LienAidant.objects.create(aidant=self.utilisateur, beneficiaire=self.mere, relation=LienAidant.Relation.PARENT)
        self.akwa = Quartier.objects.get(nom='Akwa')
        self.deido = Quartier.objects.get(nom='Deïdo')
        Quartier.objects.filter(pk__in=[self.akwa.pk, self.deido.pk]).update(desservi=True, frais_deplacement=1000)
        self.akwa.refresh_from_db()
        self.deido.refresh_from_db()
        self.bonaberi = Quartier.objects.get(nom='Bonabéri')
        self.client.force_authenticate(self.utilisateur)

    def donnees(self, **champs):
        return {
            'libelle': 'Maison',
            'quartier': self.akwa.pk,
            'description': 'Rue Joss, immeuble bleu, 2e étage',
            'repere': 'En face de la pharmacie',
            'telephone_sur_place': '677 11 22 33',
            **champs,
        }

    def ajouter(self, beneficiaire=None, **champs):
        donnees = self.donnees(**champs)
        donnees['quartier'] = Quartier.objects.get(pk=donnees['quartier'])
        return services.ajouter_adresse(beneficiaire or self.fiche, **donnees)

    def commander(self, adresse):
        return Commande.objects.create(
            compte=self.utilisateur, beneficiaire=adresse.beneficiaire, adresse=adresse,
            date_soin=date(2027, 1, 4), heure_debut=time(8, 30), frais_deplacement=1000, total=6000,
        )

    def erreurs(self, reponse):
        return [(e['champ'], e['code']) for e in reponse.json()['erreurs']]


class QuartiersApiTests(OutilsGeo):
    def test_liste_publique_des_30_quartiers(self):
        reponse = APIClient().get(f'{URL}quartiers/')
        self.assertEqual(reponse.status_code, 200)
        self.assertEqual(len(reponse.data), 30)
        akwa = next(q for q in reponse.data if q['nom'] == 'Akwa')
        self.assertEqual(akwa, {'id': self.akwa.pk, 'nom': 'Akwa', 'desservi': True, 'frais_deplacement': 1000})


class AdressesServicesTests(OutilsGeo):
    def test_ajout_normalise(self):
        adresse = self.ajouter(libelle='  Maison  ')
        self.assertEqual(adresse.libelle, 'Maison')
        self.assertEqual(adresse.telephone_sur_place, '+237677112233')

    def test_modification_sans_commande(self):
        adresse = self.ajouter()
        modifiee = services.modifier_adresse(adresse, repere='Derrière le marché')
        self.assertEqual(modifiee.pk, adresse.pk)
        self.assertEqual(Adresse.objects.count(), 1)

    def test_modification_d_une_adresse_utilisee_cree_une_copie(self):
        adresse = self.ajouter()
        commande = self.commander(adresse)
        nouvelle = services.modifier_adresse(adresse, repere='Derrière le marché', quartier=self.deido)
        self.assertNotEqual(nouvelle.pk, commande.adresse_id)
        ancienne = Adresse.objects.get(pk=commande.adresse_id)
        self.assertTrue(ancienne.archivee)
        self.assertEqual((ancienne.repere, ancienne.quartier), ('En face de la pharmacie', self.akwa))
        self.assertEqual((nouvelle.repere, nouvelle.quartier, nouvelle.archivee), ('Derrière le marché', self.deido, False))

    def test_modification_refusee_ne_touche_a_rien(self):
        adresse = self.ajouter()
        self.commander(adresse)
        with self.assertRaises(ValidationError):
            services.modifier_adresse(adresse, telephone_sur_place='123')
        self.assertEqual(Adresse.objects.filter(archivee=False).count(), 1)
        self.assertEqual(Adresse.objects.count(), 1)

    def test_retrait(self):
        libre = self.ajouter()
        services.retirer_adresse(libre)
        self.assertFalse(Adresse.objects.filter(pk=libre.pk).exists())
        utilisee = self.ajouter()
        self.commander(utilisee)
        services.retirer_adresse(utilisee)
        self.assertTrue(Adresse.objects.get(pk=utilisee.pk).archivee)

    def test_quartier_devenu_non_desservi_reste_modifiable(self):
        adresse = self.ajouter()
        Quartier.objects.filter(pk=self.akwa.pk).update(desservi=False)
        adresse.refresh_from_db()
        modifiee = services.modifier_adresse(adresse, repere='Nouveau repère')
        self.assertEqual(modifiee.repere, 'Nouveau repère')


class AdressesApiTests(OutilsGeo):
    def test_ajout_et_liste(self):
        reponse = self.client.post(
            f'{URL}beneficiaires/{self.fiche.pk}/adresses/',
            self.donnees(latitude=4.05, longitude=9.70, lien_localisation='https://maps.app.goo.gl/abc'),
            format='json',
        )
        self.assertEqual(reponse.status_code, 201, reponse.content)
        self.assertEqual(reponse.data['nom_quartier'], 'Akwa')
        self.assertTrue(reponse.data['zone_desservie'])
        self.assertEqual((reponse.data['latitude'], reponse.data['longitude']), (4.05, 9.70))
        self.assertEqual(reponse.data['telephone_sur_place'], '+237677112233')
        liste = self.client.get(f'{URL}beneficiaires/{self.fiche.pk}/adresses/')
        self.assertEqual([a['id'] for a in liste.data], [reponse.data['id']])

    def test_adresses_d_un_proche(self):
        reponse = self.client.post(f'{URL}beneficiaires/{self.mere.pk}/adresses/', self.donnees(), format='json')
        self.assertEqual(reponse.status_code, 201)
        self.assertEqual(reponse.data['beneficiaire'], self.mere.pk)

    def test_quartier_non_desservi_refuse(self):
        reponse = self.client.post(
            f'{URL}beneficiaires/{self.fiche.pk}/adresses/', self.donnees(quartier=self.bonaberi.pk), format='json'
        )
        self.assertEqual(reponse.status_code, 400)
        self.assertEqual(self.erreurs(reponse), [('quartier', 'quartier_non_desservi')])

    def test_champs_obligatoires(self):
        reponse = self.client.post(f'{URL}beneficiaires/{self.fiche.pk}/adresses/', {}, format='json')
        self.assertEqual(
            sorted(self.erreurs(reponse)),
            [('description', 'required'), ('quartier', 'required'), ('repere', 'required'),
             ('telephone_sur_place', 'required')],
        )

    def test_position(self):
        chemin = f'{URL}beneficiaires/{self.fiche.pk}/adresses/'
        # Latitude et longitude inversées : le point tombe au Nigeria.
        reponse = self.client.post(chemin, self.donnees(latitude=9.70, longitude=4.05), format='json')
        self.assertEqual(self.erreurs(reponse), [('position', 'position_hors_zone')])
        reponse = self.client.post(chemin, self.donnees(latitude=0, longitude=0), format='json')
        self.assertEqual(self.erreurs(reponse), [('position', 'position_hors_zone')])
        reponse = self.client.post(chemin, self.donnees(latitude=4.05), format='json')
        self.assertEqual(self.erreurs(reponse), [('position', 'position_incomplete')])

    def test_lien_https(self):
        reponse = self.client.post(
            f'{URL}beneficiaires/{self.fiche.pk}/adresses/',
            self.donnees(lien_localisation='http://maps.google.com/?q=4.05,9.70'),
            format='json',
        )
        self.assertEqual(self.erreurs(reponse), [('lien_localisation', 'lien_invalide')])

    def test_limite_de_10_adresses(self):
        for _ in range(10):
            self.ajouter()
        reponse = self.client.post(f'{URL}beneficiaires/{self.fiche.pk}/adresses/', self.donnees(), format='json')
        self.assertEqual(reponse.status_code, 400)
        self.assertEqual(self.erreurs(reponse), [(None, 'trop_d_adresses')])
        self.assertIn('10 adresses', reponse.json()['erreurs'][0]['message'])
        # Une adresse archivée ne compte plus.
        services.retirer_adresse(Adresse.objects.first())
        reponse = self.client.post(f'{URL}beneficiaires/{self.fiche.pk}/adresses/', self.donnees(), format='json')
        self.assertEqual(reponse.status_code, 201)

    def test_modification_et_retrait(self):
        adresse = self.ajouter()
        reponse = self.client.patch(
            f'{URL}adresses/{adresse.pk}/', {'repere': 'Derrière le marché', 'latitude': 4.05, 'longitude': 9.7},
            format='json',
        )
        self.assertEqual(reponse.status_code, 200, reponse.content)
        self.assertEqual((reponse.data['id'], reponse.data['repere']), (adresse.pk, 'Derrière le marché'))
        reponse = self.client.patch(f'{URL}adresses/{adresse.pk}/', {'latitude': None, 'longitude': None}, format='json')
        self.assertIsNone(reponse.data['latitude'])
        self.assertEqual(self.client.delete(f'{URL}adresses/{adresse.pk}/').status_code, 204)
        self.assertEqual(self.client.get(f'{URL}adresses/{adresse.pk}/').status_code, 404)

    def test_modification_d_une_adresse_utilisee_donne_un_nouvel_id(self):
        adresse = self.ajouter()
        self.commander(adresse)
        reponse = self.client.patch(f'{URL}adresses/{adresse.pk}/', {'repere': 'Autre repère'}, format='json')
        self.assertNotEqual(reponse.data['id'], adresse.pk)
        # L'ancienne adresse est archivée : elle n'est plus visible dans le carnet.
        self.assertEqual(self.client.get(f'{URL}adresses/{adresse.pk}/').status_code, 404)

    def test_acces_reserve_aux_aidants(self):
        autre, fiche_autre = creer_compte('+237699887766', 'paul@exemple.cm')
        adresse_autre = self.ajouter(beneficiaire=fiche_autre)
        self.assertEqual(self.client.get(f'{URL}beneficiaires/{fiche_autre.pk}/adresses/').status_code, 404)
        reponse = self.client.post(f'{URL}beneficiaires/{fiche_autre.pk}/adresses/', self.donnees(), format='json')
        self.assertEqual(reponse.status_code, 404)
        self.assertEqual(self.client.get(f'{URL}adresses/{adresse_autre.pk}/').status_code, 404)
        self.assertEqual(self.client.delete(f'{URL}adresses/{adresse_autre.pk}/').status_code, 404)
        self.assertTrue(Adresse.objects.filter(pk=adresse_autre.pk).exists())

    def test_connexion_obligatoire(self):
        reponse = APIClient().get(f'{URL}beneficiaires/{self.fiche.pk}/adresses/')
        self.assertEqual(reponse.status_code, 401)
