import re

from django.conf import settings
from django.core import mail
from django.core.cache import cache
from django.test import TestCase
from rest_framework.test import APIClient

from comptes.models import Beneficiaire, Utilisateur

MOT_DE_PASSE = 'Douala-2026!'
URL = '/api/v1/comptes/'
COOKIE = settings.COOKIE_JETON_RENOUVELLEMENT['key']


class OutilsApi(TestCase):
    def setUp(self):
        cache.clear()
        self.client = APIClient()

    def post(self, chemin, donnees=None, client=None, **options):
        with self.captureOnCommitCallbacks(execute=True):
            return (client or self.client).post(URL + chemin, donnees or {}, format='json', **options)

    def dernier_code(self):
        return re.search(r'\b(\d{6})\b', mail.outbox[-1].body).group(1)

    def inscrire(self, telephone='677112233', email='awa@exemple.cm', **champs):
        return self.post(
            'inscription/',
            {
                'telephone': telephone,
                'email': email,
                'prenom': 'Awa',
                'nom': 'Ngo',
                'mot_de_passe': MOT_DE_PASSE,
                'accepte_cgu': True,
                'accepte_donnees_sante': True,
                **champs,
            },
        )

    def compte_connecte(self, telephone='677112233', email='awa@exemple.cm', client=None):
        """Inscrit et vérifie un compte ; le client garde le cookie et le jeton d'accès."""
        client = client or self.client
        self.inscrire(telephone, email)
        reponse = self.post('verification/', {'identifiant': telephone, 'code': self.dernier_code()}, client=client)
        self.assertEqual(reponse.status_code, 200, reponse.content)
        client.credentials(HTTP_AUTHORIZATION=f'Bearer {reponse.data["acces"]}')
        return reponse

    def erreurs(self, reponse):
        return [(e['champ'], e['code']) for e in reponse.json()['erreurs']]


class InscriptionConnexionApiTests(OutilsApi):
    def test_parcours_complet(self):
        reponse = self.inscrire()
        self.assertEqual(reponse.status_code, 201)
        self.assertNotIn('acces', reponse.data)

        # Pas de connexion avant la vérification de l'e-mail.
        reponse = self.post('connexion/', {'identifiant': '677112233', 'mot_de_passe': MOT_DE_PASSE})
        self.assertEqual(reponse.status_code, 400)
        self.assertEqual(self.erreurs(reponse), [(None, 'email_non_verifie')])

        reponse = self.post('verification/', {'identifiant': 'awa@exemple.cm', 'code': self.dernier_code()})
        self.assertEqual(reponse.status_code, 200)
        self.assertEqual(reponse.data['utilisateur']['telephone'], '+237677112233')
        self.assertTrue(reponse.data['utilisateur']['email_verifie'])
        self.assertNotIn('refresh', reponse.data)

        # Le jeton de renouvellement est dans un cookie protégé, pas dans la réponse.
        cookie = reponse.cookies[COOKIE]
        self.assertTrue(cookie['httponly'])
        self.assertEqual(cookie['samesite'], 'Strict')
        self.assertEqual(cookie['path'], '/api/v1/comptes/')
        self.assertEqual(int(cookie['max-age']), 7 * 24 * 3600)

        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {reponse.data["acces"]}')
        self.assertEqual(self.client.get(URL + 'moi/').data['prenom'], 'Awa')

    def test_format_d_erreur_unique(self):
        self.inscrire()
        reponse = self.inscrire(telephone='+237 6 77 11 22 33', email='AWA@exemple.cm')
        self.assertEqual(reponse.status_code, 400)
        self.assertEqual(
            reponse.json(),
            {
                'erreurs': [
                    {'champ': 'telephone', 'code': 'unique', 'message': 'Ce numéro est déjà utilisé par un compte.'},
                    {
                        'champ': 'email',
                        'code': 'unique',
                        'message': 'Cette adresse e-mail est déjà utilisée par un compte.',
                    },
                ]
            },
        )

    def test_champs_manquants(self):
        reponse = self.post('inscription/', {'telephone': '677112233'})
        self.assertEqual(reponse.status_code, 400)
        self.assertIn(('email', 'required'), self.erreurs(reponse))
        self.assertIn(('accepte_cgu', 'required'), self.erreurs(reponse))

    def test_connexion_par_telephone_ou_email(self):
        self.compte_connecte()
        for identifiant in ('6 77 11 22 33', 'AWA@exemple.cm'):
            reponse = self.post('connexion/', {'identifiant': identifiant, 'mot_de_passe': MOT_DE_PASSE})
            self.assertEqual(reponse.status_code, 200)
            self.assertIn(COOKIE, reponse.cookies)

    def test_connexion_par_code(self):
        self.compte_connecte()
        reponse = self.post('connexion/code/demander/', {'identifiant': '677112233'})
        self.assertEqual(reponse.status_code, 200)
        reponse = self.post('connexion/code/', {'identifiant': '677112233', 'code': self.dernier_code()})
        self.assertEqual(reponse.status_code, 200)
        self.assertIn('acces', reponse.data)

    def test_demandes_anonymes_meme_reponse(self):
        self.compte_connecte()
        connu = self.post('mot-de-passe/oublie/', {'identifiant': '677112233'})
        inconnu = self.post('mot-de-passe/oublie/', {'identifiant': '690000000'})
        self.assertEqual((connu.status_code, connu.data), (inconnu.status_code, inconnu.data))


class LimitationApiTests(OutilsApi):
    def test_cinq_echecs_bloquent_l_identifiant(self):
        self.compte_connecte()
        # Le même compte, saisi par téléphone ou par e-mail, partage le compteur.
        for identifiant in ('677112233', 'awa@exemple.cm', '6 77 11 22 33', '+237677112233', 'AWA@exemple.cm'):
            reponse = self.post('connexion/', {'identifiant': identifiant, 'mot_de_passe': 'Faux-2026!'})
            self.assertEqual(self.erreurs(reponse), [(None, 'identifiants_invalides')])
        # Même le bon mot de passe est refusé pendant 15 minutes.
        reponse = self.post('connexion/', {'identifiant': '677112233', 'mot_de_passe': MOT_DE_PASSE})
        self.assertEqual(reponse.status_code, 429)
        self.assertEqual(self.erreurs(reponse), [(None, 'trop_de_tentatives')])
        self.assertIn('Retry-After', reponse.headers)

    def test_une_connexion_reussie_remet_le_compteur_a_zero(self):
        self.compte_connecte()
        for _ in range(4):
            self.post('connexion/', {'identifiant': '677112233', 'mot_de_passe': 'Faux-2026!'})
        self.assertEqual(self.post('connexion/', {'identifiant': '677112233', 'mot_de_passe': MOT_DE_PASSE}).status_code, 200)
        for _ in range(4):
            self.post('connexion/', {'identifiant': '677112233', 'mot_de_passe': 'Faux-2026!'})
        self.assertEqual(self.post('connexion/', {'identifiant': '677112233', 'mot_de_passe': MOT_DE_PASSE}).status_code, 200)

    def test_dix_inscriptions_par_heure_et_par_adresse_ip(self):
        for numero in range(10):
            self.assertEqual(self.inscrire(f'69000000{numero}', f'p{numero}@exemple.cm').status_code, 201)
        reponse = self.inscrire('677000000', 'trop@exemple.cm')
        self.assertEqual(reponse.status_code, 429)


class JetonsApiTests(OutilsApi):
    def test_renouvellement_et_rotation(self):
        self.compte_connecte()
        ancien = self.client.cookies[COOKIE].value
        reponse = self.client.post(URL + 'jeton/renouveler/')
        self.assertEqual(reponse.status_code, 200)
        self.assertIn('acces', reponse.data)
        self.assertNotEqual(reponse.cookies[COOKIE].value, ancien)

        # L'ancien jeton ne marche plus : il est sur liste noire.
        autre = APIClient()
        autre.cookies[COOKIE] = ancien
        reponse = autre.post(URL + 'jeton/renouveler/')
        self.assertEqual(reponse.status_code, 401)
        self.assertEqual(self.erreurs(reponse), [(None, 'session_expiree')])

    def test_renouvellement_sans_cookie(self):
        reponse = APIClient().post(URL + 'jeton/renouveler/')
        self.assertEqual(reponse.status_code, 401)

    def test_deconnexion(self):
        self.compte_connecte()
        jeton = self.client.cookies[COOKIE].value
        reponse = self.client.post(URL + 'deconnexion/')
        self.assertEqual(reponse.status_code, 204)
        self.assertEqual(reponse.cookies[COOKIE].value, '')
        autre = APIClient()
        autre.cookies[COOKIE] = jeton
        self.assertEqual(autre.post(URL + 'jeton/renouveler/').status_code, 401)

    def test_non_connecte_et_jeton_invalide(self):
        reponse = APIClient().get(URL + 'moi/')
        self.assertEqual(reponse.status_code, 401)
        self.assertEqual(reponse.json()['erreurs'][0]['message'], 'Connectez-vous pour continuer.')
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION='Bearer faux')
        self.assertEqual(client.get(URL + 'moi/').status_code, 401)

    def test_changer_mot_de_passe_deconnecte_les_autres_appareils(self):
        self.compte_connecte()
        telephone = APIClient()
        reponse = self.post('connexion/', {'identifiant': '677112233', 'mot_de_passe': MOT_DE_PASSE}, client=telephone)
        self.assertEqual(reponse.status_code, 200)

        reponse = self.post(
            'mot-de-passe/changer/',
            {'ancien_mot_de_passe': MOT_DE_PASSE, 'nouveau_mot_de_passe': 'Nouveau-2027!'},
        )
        self.assertEqual(reponse.status_code, 200)
        # Cet appareil reçoit de nouveaux jetons ; l'autre doit se reconnecter.
        self.assertEqual(self.client.post(URL + 'jeton/renouveler/').status_code, 200)
        self.assertEqual(telephone.post(URL + 'jeton/renouveler/').status_code, 401)

    def test_reinitialisation_reconnecte_et_deconnecte_les_autres(self):
        self.compte_connecte()
        ancien_appareil = self.client.cookies[COOKIE].value
        nouveau = APIClient()
        self.post('mot-de-passe/oublie/', {'identifiant': '677112233'}, client=nouveau)
        reponse = self.post(
            'mot-de-passe/reinitialiser/',
            {'identifiant': '677112233', 'code': self.dernier_code(), 'nouveau_mot_de_passe': 'Nouveau-2027!'},
            client=nouveau,
        )
        self.assertEqual(reponse.status_code, 200)
        self.assertIn('acces', reponse.data)
        autre = APIClient()
        autre.cookies[COOKIE] = ancien_appareil
        self.assertEqual(autre.post(URL + 'jeton/renouveler/').status_code, 401)


class ProfilProchesConsentementsApiTests(OutilsApi):
    def test_profil(self):
        self.compte_connecte()
        reponse = self.client.patch(URL + 'moi/', {'prenom': 'Awa Marie'}, format='json')
        self.assertEqual(reponse.status_code, 200)
        self.assertEqual(reponse.data['prenom'], 'Awa Marie')
        reponse = self.client.patch(URL + 'moi/', {'telephone': '690000001'}, format='json')
        self.assertEqual(self.erreurs(reponse), [('mot_de_passe', 'mot_de_passe_requis')])
        # L'e-mail n'est pas modifiable : le champ est ignoré.
        self.client.patch(URL + 'moi/', {'email': 'pirate@exemple.cm'}, format='json')
        self.assertEqual(Utilisateur.objects.get().email, 'awa@exemple.cm')

    def test_proches(self):
        self.compte_connecte()
        reponse = self.client.post(
            URL + 'proches/',
            {'prenom': 'Rose', 'nom': 'Ngo', 'relation': 'parent', 'telephone': '+237 6 99 00 00 01'},
            format='json',
        )
        self.assertEqual(reponse.status_code, 201)
        rose_id = reponse.data['id']
        self.assertEqual(reponse.data['telephone'], '+237699000001')

        liste = self.client.get(URL + 'proches/').data
        self.assertEqual([(p['prenom'], p['est_moi_meme']) for p in liste], [('Awa', True), ('Rose', False)])

        reponse = self.client.patch(URL + f'proches/{rose_id}/', {'prenom': 'Mama Rose'}, format='json')
        self.assertEqual((reponse.status_code, reponse.data['prenom']), (200, 'Mama Rose'))

        reponse = self.client.post(URL + 'proches/', {'prenom': 'X', 'nom': 'Y', 'relation': 'moi_meme'}, format='json')
        self.assertEqual(self.erreurs(reponse), [('relation', 'invalid_choice')])

        moi_id = liste[0]['id']
        self.assertEqual(self.client.delete(URL + f'proches/{moi_id}/').status_code, 404)
        self.assertEqual(self.client.delete(URL + f'proches/{rose_id}/').status_code, 204)
        self.assertFalse(Beneficiaire.objects.filter(pk=rose_id).exists())

    def test_proche_d_un_autre_aidant_introuvable(self):
        self.compte_connecte()
        rose_id = self.client.post(
            URL + 'proches/', {'prenom': 'Rose', 'nom': 'Ngo', 'relation': 'parent'}, format='json'
        ).data['id']
        paul = APIClient()
        self.compte_connecte('690000002', 'paul@exemple.cm', client=paul)
        reponse = paul.patch(URL + f'proches/{rose_id}/', {'prenom': 'Pirate'}, format='json')
        self.assertEqual(reponse.status_code, 404)
        self.assertEqual(self.erreurs(reponse), [(None, 'not_found')])

    def test_consentement_donnees_sante(self):
        self.compte_connecte()
        self.assertTrue(self.client.get(URL + 'consentements/donnees-sante/').data['accorde'])
        self.assertFalse(self.client.delete(URL + 'consentements/donnees-sante/').data['accorde'])
        reponse = self.client.post(URL + 'consentements/donnees-sante/')
        self.assertEqual((reponse.data['accorde'], reponse.data['version_texte']), (True, '1.0'))


class DocumentationApiTests(TestCase):
    def test_documentation_reservee_a_l_equipe_en_production(self):
        self.assertFalse(settings.DEBUG)
        self.assertEqual(self.client.get('/api/v1/schema/').status_code, 403)
        equipe = Utilisateur.objects.create_superuser('699999999', 'admin@medassist.cm', MOT_DE_PASSE, prenom='A', nom='B')
        self.client.force_login(equipe)
        self.assertEqual(self.client.get('/api/v1/schema/').status_code, 200)
        self.assertEqual(self.client.get('/api/v1/docs/').status_code, 200)
