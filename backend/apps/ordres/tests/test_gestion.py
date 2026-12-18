from datetime import timedelta

from django.utils import timezone
from rest_framework.test import APIClient

from comptes.models import Utilisateur
from devis.models import DemandeDevis
from geo.models import Quartier
from ordres import services
from ordres.models import Commande, Soignant
from ordres.tests.test_commandes import MATIN, OutilsOrdres, aujourd_hui, creer_compte, jour
from paiements import services as paiements_services
from paiements.models import Paiement

URL = '/api/v1/ordres/gestion/'


class OutilsGestion(OutilsOrdres):
    def setUp(self):
        super().setUp()
        self.client = APIClient()
        self.client.force_authenticate(self.coordinatrice)

    def post(self, chemin, donnees=None):
        with self.captureOnCommitCallbacks(execute=True):
            return self.client.post(URL + chemin, donnees or {}, format='json')

    def confirmee(self, **champs):
        commande = self.commander(**champs)
        services.confirmer_commande(commande)
        return commande

    def erreurs(self, reponse):
        return [(e['champ'], e['code']) for e in reponse.json()['erreurs']]


class AccesTests(OutilsGestion):
    def test_reserve_a_la_coordination_et_aux_administrateurs(self):
        chemins = ['commandes/', 'soignants/', 'tableau-de-bord/']
        patient = APIClient()
        patient.force_authenticate(self.compte)
        guichet = APIClient()
        guichet.force_authenticate(
            Utilisateur.objects.create_user('+237699000010', 'g@medassist.cm', 'x', role=Utilisateur.Role.GUICHET)
        )
        admin = APIClient()
        admin.force_authenticate(
            Utilisateur.objects.create_user('+237699000011', 'a@medassist.cm', 'x', role=Utilisateur.Role.ADMINISTRATEUR)
        )
        for chemin in chemins:
            with self.subTest(chemin=chemin):
                self.assertEqual(APIClient().get(URL + chemin).status_code, 401)
                reponse = patient.get(URL + chemin)
                self.assertEqual(reponse.status_code, 403)
                self.assertEqual(reponse.json()['erreurs'][0]['code'], 'permission_denied')
                self.assertEqual(guichet.get(URL + chemin).status_code, 403)
                self.assertEqual(admin.get(URL + chemin).status_code, 200)
                self.assertEqual(self.client.get(URL + chemin).status_code, 200)


class CommandesGestionTests(OutilsGestion):
    def test_liste_filtres_et_ordre(self):
        normale = self.commander(date_soin=jour(3))
        urgente = self.commander(date_soin=jour(5), urgente=True)
        autre_compte, autre_fiche = creer_compte('+237699887766', 'paul@exemple.cm')
        autre = self.commander(autre_compte, beneficiaire=autre_fiche, adresse=self.nouvelle_adresse(autre_fiche))
        services.confirmer_commande(autre)

        def ids(parametres=''):
            return [c['id'] for c in self.client.get(f'{URL}commandes/{parametres}').data['results']]

        # Les urgentes d'abord, puis par date.
        self.assertEqual(ids(), [urgente.pk, normale.pk, autre.pk])
        self.assertEqual(ids('?statut=confirmee'), [autre.pk])
        self.assertEqual(ids('?statut=nouvelle,confirmee'), [urgente.pk, normale.pk, autre.pk])
        self.assertEqual(ids('?urgente=true'), [urgente.pk])
        self.assertEqual(ids(f'?date={jour(5).isoformat()}'), [urgente.pk])
        self.assertEqual(ids(f'?date_min={jour(4).isoformat()}'), [urgente.pk])
        self.assertEqual(ids('?recherche=699887766'), [autre.pk])
        self.assertEqual(ids(f'?recherche={urgente.reference}'), [urgente.pk])
        services.affecter_soignant(autre, self.infirmier, self.coordinatrice)
        self.assertEqual(ids('?sans_soignant=true'), [urgente.pk, normale.pk])
        reponse = self.client.get(f'{URL}commandes/?statut=inconnu')
        self.assertEqual(self.erreurs(reponse), [('statut', 'invalid_choice')])
        self.assertEqual(self.client.get(f'{URL}commandes/?date=hier').status_code, 400)

    def test_detail_complet(self):
        commande = self.confirmee(besoin='Plaie au pied')
        services.affecter_soignant(commande, self.infirmier, self.coordinatrice)
        reponse = self.client.get(f'{URL}commandes/{commande.pk}/')
        self.assertEqual(reponse.data['besoin'], 'Plaie au pied')
        self.assertEqual(reponse.data['compte']['telephone'], '+237677112233')
        self.assertEqual(reponse.data['soignant']['telephone'], '+237699000001')
        self.assertEqual(reponse.data['adresse']['telephone_sur_place'], '+237677112233')
        historique = reponse.data['historique']
        self.assertEqual(historique[0]['auteur']['id'], self.compte.pk)
        self.assertIsNone(historique[1]['auteur'])  # Confirmation automatique.
        self.assertEqual(historique[2]['auteur']['id'], self.coordinatrice.pk)
        self.assertEqual(reponse.data['paiements'], [])

    def test_actions(self):
        commande = self.confirmee()
        reponse = self.post(f'commandes/{commande.pk}/affecter/', {'soignant': self.infirmier.pk})
        self.assertEqual(reponse.status_code, 200, reponse.content)
        self.assertEqual(reponse.data['statut']['code'], 'soignant_affecte')
        self.assertEqual(self.post(f'commandes/{commande.pk}/demarrer/').data['statut']['code'], 'en_cours')
        self.assertEqual(self.post(f'commandes/{commande.pk}/terminer/').data['statut']['code'], 'terminee')
        reponse = self.post(f'commandes/{commande.pk}/annuler/', {'motif': 'x'})
        self.assertEqual(self.erreurs(reponse), [(None, 'statut_incompatible')])

    def test_affectation_refusee_et_soignant_inconnu(self):
        commande = self.commander()
        reponse = self.post(f'commandes/{commande.pk}/affecter/', {'soignant': self.infirmier.pk})
        self.assertEqual(self.erreurs(reponse), [(None, 'statut_incompatible')])
        reponse = self.post(f'commandes/{commande.pk}/affecter/', {'soignant': 9999})
        self.assertEqual(self.erreurs(reponse), [('soignant', 'does_not_exist')])
        self.assertEqual(self.post('commandes/9999/demarrer/').status_code, 404)

    def test_annulation_par_la_coordination(self):
        commande = self.confirmee()
        reponse = self.post(f'commandes/{commande.pk}/annuler/', {'motif': 'Client injoignable'})
        self.assertEqual(reponse.data['statut']['code'], 'annulee')
        self.assertEqual(reponse.data['annulee_par']['id'], self.coordinatrice.pk)

    def test_urgence(self):
        commande = self.commander()
        reponse = self.post(f'commandes/{commande.pk}/urgence/', {'urgente': True})
        self.assertTrue(reponse.data['urgente'])
        self.assertEqual(reponse.data['historique'][-1]['commentaire'], 'Marquée urgente')
        self.assertEqual(reponse.data['statut']['code'], 'nouvelle')
        self.post(f'commandes/{commande.pk}/urgence/', {'urgente': True})
        self.assertEqual(commande.historique.count(), 2)  # Pas de doublon si rien ne change.


class ReprogrammationGestionTests(OutilsGestion):
    def test_sans_la_limite_des_30_minutes(self):
        commande = self.confirmee()
        services.affecter_soignant(commande, self.infirmier, self.coordinatrice)
        # Le créneau commence dans moins de 30 minutes : le client ne peut plus rien changer.
        Commande.objects.filter(pk=commande.pk).update(date_soin=aujourd_hui() - timedelta(days=1))
        commande.refresh_from_db()
        self.assertEqual(
            self.code_erreur(services.reprogrammer_commande, commande, date_soin=jour(4), heure_debut=MATIN),
            'modification_impossible',
        )
        reponse = self.post(
            f'commandes/{commande.pk}/reprogrammer/', {'date_soin': jour(4).isoformat(), 'heure_debut': '10:30'}
        )
        self.assertEqual(reponse.status_code, 200, reponse.content)
        self.assertEqual((reponse.data['statut']['code'], reponse.data['soignant']), ('confirmee', None))
        dernier = reponse.data['historique'][-1]
        self.assertEqual(dernier['auteur']['id'], self.coordinatrice.pk)
        self.assertIn('Reprogrammée', dernier['commentaire'])

    def test_meme_tarif_obligatoire(self):
        commande = self.confirmee()
        reponse = self.post(
            f'commandes/{commande.pk}/reprogrammer/', {'date_soin': commande.date_soin.isoformat(), 'heure_debut': '18:30'}
        )
        self.assertEqual(self.erreurs(reponse), [('heure_debut', 'tarif_different')])

    def test_pas_apres_le_debut_du_soin(self):
        commande = self.confirmee()
        services.affecter_soignant(commande, self.infirmier, self.coordinatrice)
        services.demarrer_soin(commande, self.coordinatrice)
        reponse = self.post(
            f'commandes/{commande.pk}/reprogrammer/', {'date_soin': jour(4).isoformat(), 'heure_debut': '08:30'}
        )
        self.assertEqual(self.erreurs(reponse), [(None, 'statut_incompatible')])


class SoignantsGestionTests(OutilsGestion):
    def test_creer_modifier(self):
        reponse = self.post('soignants/', {'prenom': ' Marie ', 'nom': 'Ekané', 'metier': 'sage_femme', 'telephone': '699 00 00 07'})
        self.assertEqual(reponse.status_code, 201, reponse.content)
        self.assertEqual((reponse.data['prenom'], reponse.data['telephone']), ('Marie', '+237699000007'))
        self.assertEqual(reponse.data['metier_libelle'], 'Sage-femme')
        pk = reponse.data['id']
        reponse = self.client.patch(f'{URL}soignants/{pk}/', {'nom': 'Ekane'}, format='json')
        self.assertEqual(reponse.data['nom'], 'Ekane')
        reponse = self.post('soignants/', {'prenom': 'X', 'nom': 'Y', 'metier': 'infirmier', 'telephone': '12'})
        self.assertEqual(self.erreurs(reponse), [('telephone', 'telephone_invalide')])

    def test_desactivation_refusee_avec_des_visites(self):
        commande = self.confirmee()
        services.affecter_soignant(commande, self.infirmier, self.coordinatrice)
        reponse = self.client.patch(f'{URL}soignants/{self.infirmier.pk}/', {'actif': False}, format='json')
        self.assertEqual(self.erreurs(reponse), [('actif', 'soignant_a_des_visites')])
        self.assertIn('1 visite', reponse.json()['erreurs'][0]['message'])
        services.terminer_soin(commande, self.coordinatrice)
        reponse = self.client.patch(f'{URL}soignants/{self.infirmier.pk}/', {'actif': False}, format='json')
        self.assertFalse(reponse.data['actif'])
        self.assertEqual([s['id'] for s in self.client.get(f'{URL}soignants/?actif=true').data], [])

    def test_soignants_competents_et_libres(self):
        medecin = Soignant.objects.create(prenom='E', nom='F', metier='medecin', telephone='+237699000004')
        Soignant.objects.create(prenom='A', nom='B', metier='aide_soignant', telephone='+237699000002')
        Soignant.objects.create(prenom='G', nom='H', metier='infirmier', telephone='+237699000005', actif=False)
        commande = self.confirmee()
        # Le médecin est pris sur le même créneau par une autre commande.
        autre_compte, autre_fiche = creer_compte('+237699887766', 'paul@exemple.cm')
        autre = self.commander(autre_compte, beneficiaire=autre_fiche, adresse=self.nouvelle_adresse(autre_fiche))
        services.confirmer_commande(autre)
        services.affecter_soignant(autre, medecin, self.coordinatrice)
        reponse = self.client.get(f'{URL}soignants/?pour_commande={commande.pk}')
        self.assertEqual([s['id'] for s in reponse.data], [self.infirmier.pk])
        self.assertEqual(self.client.get(f'{URL}soignants/?pour_commande=9999').status_code, 404)


class TableauDeBordTests(OutilsGestion):
    def test_chiffres(self):
        Quartier.objects.filter(pk=self.akwa.pk).update(frais_deplacement=0)
        self.adresse.refresh_from_db()
        self.commander(urgente=True)  # Impayée et urgente.
        visite = self.commander(date_soin=jour(4))
        paiement_visite = paiements_services.payer_commande(visite, moyen='a_la_visite')
        momo = self.commander(date_soin=jour(5))
        Paiement.objects.create(
            commande=momo, moyen='mtn_momo', numero_payeur='+237677112233', montant=5000, statut='reussi',
            date_paiement=timezone.now(), commission=100,
        )
        services.confirmer_commande(momo)
        Paiement.objects.create(
            commande=self.commander(date_soin=jour(6)), moyen='orange_money', numero_payeur='+237677112233',
            montant=5000, statut='rembourse', date_paiement=timezone.now(), commission=100,
            montant_rembourse=2000, motif_remboursement='Geste', date_remboursement=timezone.now(),
        )
        DemandeDevis.objects.create(
            type='medecine_travail', nom_contact='X', telephone='+237677112233', email='x@x.cm',
            quartier_precise='Kribi', adresse_lieu='Port', nombre_employes=10, secteur='btp',
        )
        reponse = self.client.get(f'{URL}tableau-de-bord/')
        self.assertEqual(reponse.status_code, 200)
        chiffres = reponse.data
        self.assertEqual(chiffres['urgentes'], 1)
        self.assertEqual(chiffres['en_attente_de_paiement'], 2)
        self.assertEqual(chiffres['sans_soignant'], 2)
        self.assertEqual(chiffres['paiements_a_encaisser'], {'nombre': 1, 'montant': paiement_visite.montant})
        self.assertEqual(chiffres['devis_nouveaux'], 1)
        self.assertEqual(
            chiffres['mois'],
            {'encaisse': 10000, 'rembourse': 2000, 'chiffre_affaires': 8000, 'commissions': 200, 'commandes_terminees': 0},
        )
        self.assertEqual(self.client.get(f'{URL}tableau-de-bord/?mois=2020-01').data['mois']['encaisse'], 0)
        self.assertEqual(self.client.get(f'{URL}tableau-de-bord/?mois=janvier').status_code, 400)
