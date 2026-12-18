from rest_framework.test import APIClient

from devis.models import DemandeDevis
from devis.tests.test_devis import OutilsDevis, demain
from comptes.models import Utilisateur

URL = '/api/v1/devis/gestion/demandes/'


class DevisGestionTests(OutilsDevis):
    def setUp(self):
        super().setUp()
        self.client = APIClient()
        self.client.force_authenticate(self.coordinatrice)

    def post(self, chemin, donnees=None):
        with self.captureOnCommitCallbacks(execute=True):
            return self.client.post(URL + chemin, donnees or {}, format='json')

    def saisie(self, **champs):
        donnees = self.evenement(**champs)
        donnees['quartier'] = donnees['quartier'].pk
        donnees['date_debut'] = donnees['date_debut'].isoformat()
        return donnees

    def test_acces_reserve(self):
        patient = APIClient()
        patient.force_authenticate(Utilisateur.objects.create_user('+237677998877', 'p@exemple.cm', 'x'))
        self.assertEqual(patient.get(URL).status_code, 403)

    def test_saisie_par_telephone(self):
        reponse = self.post('', self.saisie(canal='telephone'))
        self.assertEqual(reponse.status_code, 201, reponse.content)
        self.assertEqual(reponse.data['canal'], {'code': 'telephone', 'libelle': 'Téléphone'})
        self.assertEqual(reponse.data['historique'][0]['auteur']['id'], self.coordinatrice.pk)
        reponse = self.post('', self.saisie(canal='site'))
        self.assertEqual(reponse.json()['erreurs'][0]['champ'], 'canal')

    def test_liste_filtres(self):
        evenement = self.soumettre(self.evenement())
        medecine = self.soumettre(self.medecine())
        self.soumettre(self.evenement(date_debut=demain(), organisation='Mariage Eto'))

        def refs(parametres=''):
            return [d['reference'] for d in self.client.get(URL + parametres).data['results']]

        self.assertEqual(len(refs()), 3)
        self.assertEqual(refs('?type=medecine_travail'), [medecine.reference])
        self.assertEqual(len(refs('?recherche=eto')), 1)
        self.client.post(f'{URL}{evenement.pk}/envoyer-devis/', {'montant': 1000}, format='json')
        self.assertEqual(refs('?statut=devis_envoye'), [evenement.reference])
        self.assertEqual(self.client.get(URL + '?type=autre').status_code, 400)

    def test_suivi_complet(self):
        demande = self.soumettre(self.evenement())
        reponse = self.post(f'{demande.pk}/envoyer-devis/', {'montant': 250000})
        self.assertEqual(reponse.status_code, 200, reponse.content)
        self.assertEqual((reponse.data['statut']['code'], reponse.data['montant_devis']), ('devis_envoye', 250000))
        reponse = self.post(f'{demande.pk}/gagnee/')
        self.assertEqual(reponse.data['statut']['code'], 'gagnee')
        self.assertEqual(
            [h['statut'] for h in reponse.data['historique']], ['nouvelle', 'devis_envoye', 'gagnee']
        )
        self.assertEqual(reponse.data['type_evenement'], {'code': 'concert_festival', 'libelle': 'Concert ou festival'})
        reponse = self.post(f'{demande.pk}/perdue/', {'motif': 'prix'})
        self.assertEqual(reponse.json()['erreurs'][0]['code'], 'statut_incompatible')

    def test_perdue(self):
        demande = self.soumettre(self.medecine())
        reponse = self.post(f'{demande.pk}/perdue/', {'motif': 'autre'})
        self.assertEqual([(e['champ'], e['code']) for e in reponse.json()['erreurs']], [('commentaire', 'required')])
        reponse = self.post(f'{demande.pk}/perdue/', {'motif': 'autre', 'commentaire': 'Budget gelé'})
        self.assertEqual(reponse.data['motif_perte'], {'code': 'autre', 'libelle': 'Autre'})
        self.assertEqual(self.client.get(f'{URL}9999/').status_code, 404)
        self.assertEqual(DemandeDevis.objects.get().statut, 'perdue')
