from datetime import time, timedelta

from django.core import mail
from django.core.cache import cache
from django.core.exceptions import ValidationError
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from comptes.models import Utilisateur
from devis import services
from devis.models import DemandeDevis
from geo.models import Quartier
from notifications.models import EnvoiEmail

URL = '/api/v1/devis/'


def demain():
    return timezone.localdate() + timedelta(days=1)


@override_settings(EMAIL_COORDINATION='coordination@medassist.cm')
class OutilsDevis(TestCase):
    def setUp(self):
        cache.clear()
        self.akwa = Quartier.objects.get(nom='Akwa')
        self.coordinatrice = Utilisateur.objects.create_user(
            '+237699000009', 'coord@medassist.cm', 'Douala-2026!', role=Utilisateur.Role.COORDINATRICE
        )

    def evenement(self, **champs):
        return {
            'type': 'evenement',
            'organisation': 'Festival Ngondo',
            'nom_contact': 'Jean Mbarga',
            'telephone': '677 11 22 33',
            'email': 'Jean@Exemple.cm',
            'quartier': self.akwa,
            'adresse_lieu': 'Stade de la Réunification',
            'date_debut': demain(),
            'type_evenement': 'concert_festival',
            'nombre_participants': 5000,
            **champs,
        }

    def medecine(self, **champs):
        return {
            'type': 'medecine_travail',
            'organisation': 'BTP Wouri',
            'nom_contact': 'Awa Ngo',
            'telephone': '+237677112233',
            'email': 'rh@btp.cm',
            'quartier': None,
            'quartier_precise': 'Kribi',
            'adresse_lieu': 'Chantier du port',
            'nombre_employes': 120,
            'secteur': 'btp',
            **champs,
        }

    def soumettre(self, donnees):
        with self.captureOnCommitCallbacks(execute=True):
            return services.soumettre_demande(**donnees)

    def codes(self, donnees):
        with self.assertRaises(ValidationError) as erreur:
            services.soumettre_demande(**donnees)
        exception = erreur.exception
        if hasattr(exception, 'error_dict'):
            return {champ: liste[0].code for champ, liste in exception.error_dict.items()}
        return exception.error_list[0].code


class SoumettreTests(OutilsDevis):
    def test_evenement(self):
        demande = self.soumettre(self.evenement(nombre_employes=10, secteur='btp'))
        self.assertRegex(demande.reference, r'^DEV-\d{4}-\d{5}$')
        self.assertEqual((demande.telephone, demande.email, demande.canal), ('+237677112233', 'jean@exemple.cm', 'site'))
        # Les champs de la médecine du travail sont ignorés.
        self.assertEqual((demande.nombre_employes, demande.secteur), (None, ''))
        self.assertEqual(list(demande.historique.values_list('nouveau_statut', 'auteur')), [('nouvelle', None)])
        self.assertEqual(
            list(EnvoiEmail.objects.filter(demande_devis=demande).order_by('pk').values_list('type', 'destinataire')),
            [('accuse_reception_devis', 'jean@exemple.cm'), ('alerte_nouvelle_demande_devis', 'coordination@medassist.cm')],
        )
        accuse, alerte = mail.outbox
        self.assertEqual(accuse.subject, f'MedAssist+ : demande de devis {demande.reference} reçue')
        self.assertIn('sous 48 heures ouvrées', accuse.body)
        self.assertIn('5000 participants', accuse.body)
        self.assertIn("Couverture d'événement", alerte.subject)
        self.assertIn('Festival Ngondo', alerte.body)

    def test_medecine_du_travail_hors_liste_et_sans_date(self):
        demande = self.soumettre(self.medecine(date_fin=demain(), type_evenement='sport'))
        self.assertEqual((demande.nom_lieu, demande.date_debut, demande.date_fin, demande.type_evenement), ('Kribi', None, None, ''))
        self.assertIn('hors de la liste', mail.outbox[1].body)

    @override_settings(EMAIL_COORDINATION='')
    def test_sans_adresse_de_coordination(self):
        demande = self.soumettre(self.evenement())
        self.assertEqual(EnvoiEmail.objects.filter(demande_devis=demande).count(), 1)

    def test_champs_obligatoires_selon_le_type(self):
        self.assertEqual(
            self.codes(self.evenement(type_evenement='', date_debut=None, nombre_participants=None)),
            {'type_evenement': 'required', 'date_debut': 'required', 'nombre_participants': 'required'},
        )
        self.assertEqual(
            self.codes(self.medecine(nombre_employes=None, secteur='')),
            {'nombre_employes': 'required', 'secteur': 'required'},
        )
        self.assertEqual(self.codes(self.evenement(type_evenement='autre')), {'type_evenement_precise': 'required'})
        self.assertEqual(self.codes(self.medecine(secteur='autre')), {'secteur_precise': 'required'})

    def test_lieu_et_dates(self):
        self.assertEqual(self.codes(self.evenement(quartier_precise='Kribi')), {'quartier': 'lieu_invalide'})
        self.assertEqual(self.codes(self.evenement(quartier=None)), {'quartier': 'lieu_invalide'})
        hier = timezone.localdate() - timedelta(days=1)
        self.assertEqual(self.codes(self.evenement(date_debut=hier)), {'date_debut': 'date_passee'})
        self.assertEqual(self.codes(self.medecine(date_debut=hier)), {'date_debut': 'date_passee'})
        self.assertEqual(
            self.codes(self.evenement(date_debut=demain(), date_fin=timezone.localdate())), {'date_fin': 'date_fin_invalide'}
        )
        # Aujourd'hui est accepté, et un concert peut finir après minuit.
        self.soumettre(self.evenement(date_debut=timezone.localdate(), heure_debut=time(20), heure_fin=time(2)))

    def test_telephone_invalide(self):
        self.assertEqual(self.codes(self.evenement(telephone='123')), {'telephone': 'telephone_invalide'})


class SuiviTests(OutilsDevis):
    def test_parcours_gagne_avec_devis_revise(self):
        demande = self.soumettre(self.evenement())
        services.envoyer_devis(demande, montant=150000, auteur=self.coordinatrice)
        premier_envoi = demande.date_envoi_devis
        services.envoyer_devis(demande, montant=120000, auteur=self.coordinatrice)
        self.assertEqual(demande.montant_devis, 120000)
        self.assertGreaterEqual(demande.date_envoi_devis, premier_envoi)
        services.marquer_gagnee(demande, auteur=self.coordinatrice)
        historique = list(demande.historique.order_by('pk').values_list('ancien_statut', 'nouveau_statut', 'commentaire'))
        self.assertEqual(
            historique,
            [
                ('', 'nouvelle', ''),
                ('nouvelle', 'devis_envoye', 'Devis : 150 000 FCFA'),
                ('devis_envoye', 'devis_envoye', 'Devis révisé : 120 000 FCFA'),
                ('devis_envoye', 'gagnee', ''),
            ],
        )
        # Aucun e-mail automatique au demandeur pendant le suivi.
        self.assertEqual(EnvoiEmail.objects.filter(demande_devis=demande).count(), 2)

    def test_perdue_sans_devis(self):
        demande = self.soumettre(self.evenement())
        self.assertEqual(
            self._code(services.marquer_perdue, demande, motif='autre', auteur=self.coordinatrice), {'commentaire': 'required'}
        )
        services.marquer_perdue(demande, motif='hors_capacite', auteur=self.coordinatrice)
        self.assertEqual((demande.statut, demande.motif_perte), ('perdue', 'hors_capacite'))

    def test_transitions_refusees(self):
        demande = self.soumettre(self.evenement())
        self.assertEqual(self._code(services.marquer_gagnee, demande, auteur=self.coordinatrice), 'statut_incompatible')
        self.assertEqual(
            self._code(services.envoyer_devis, demande, montant=0, auteur=self.coordinatrice), {'montant': 'montant_invalide'}
        )
        services.marquer_perdue(demande, motif='sans_reponse', auteur=self.coordinatrice)
        self.assertEqual(
            self._code(services.envoyer_devis, demande, montant=1000, auteur=self.coordinatrice), 'statut_incompatible'
        )

    def _code(self, fonction, *args, **kwargs):
        with self.assertRaises(ValidationError) as erreur:
            fonction(*args, **kwargs)
        exception = erreur.exception
        if hasattr(exception, 'error_dict'):
            return {champ: liste[0].code for champ, liste in exception.error_dict.items()}
        return exception.error_list[0].code


class DevisApiTests(OutilsDevis):
    def setUp(self):
        super().setUp()
        self.client = APIClient()

    def donnees(self, **champs):
        donnees = self.evenement(**champs)
        donnees['quartier'] = donnees['quartier'].pk if donnees['quartier'] else None
        donnees['date_debut'] = donnees['date_debut'].isoformat() if donnees['date_debut'] else None
        return donnees

    def post(self, donnees, client=None):
        with self.captureOnCommitCallbacks(execute=True):
            return (client or self.client).post(f'{URL}demandes/', donnees, format='json')

    def test_choix(self):
        reponse = self.client.get(f'{URL}choix/')
        self.assertEqual(reponse.status_code, 200)
        self.assertEqual(reponse.data['types'][1], {'code': 'medecine_travail', 'libelle': 'Médecine du travail'})
        self.assertEqual(len(reponse.data['secteurs']), 9)

    def test_demande_publique(self):
        reponse = self.post(self.donnees())
        self.assertEqual(reponse.status_code, 201, reponse.content)
        demande = DemandeDevis.objects.get()
        self.assertEqual(reponse.data['reference'], demande.reference)
        self.assertIsNone(demande.compte)

    def test_demandeur_connecte_et_jeton_expire(self):
        compte = Utilisateur.objects.create_user('+237677998877', 'awa@exemple.cm', 'Douala-2026!')
        connecte = APIClient()
        connecte.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(compte)}')
        self.assertEqual(self.post(self.donnees(), connecte).status_code, 201)
        self.assertEqual(DemandeDevis.objects.get().compte, compte)
        expire = APIClient()
        expire.credentials(HTTP_AUTHORIZATION='Bearer jeton-invalide')
        self.assertEqual(self.post(self.donnees(date_debut=demain() + timedelta(days=1)), expire).status_code, 201)
        self.assertIsNone(DemandeDevis.objects.order_by('-pk').first().compte)

    def test_champ_piege(self):
        reponse = self.post(self.donnees(site_web='http://spam.example'))
        self.assertEqual(reponse.status_code, 201)
        self.assertIsNone(reponse.data['reference'])
        self.assertFalse(DemandeDevis.objects.exists())
        self.assertEqual(len(mail.outbox), 0)

    def test_erreurs(self):
        reponse = self.post(self.donnees(email='pas-un-email', type_evenement=''))
        champs = sorted((e['champ'], e['code']) for e in reponse.json()['erreurs'])
        self.assertEqual(champs, [('email', 'invalid')])
        reponse = self.post(self.donnees(type_evenement=''))
        self.assertEqual(
            [(e['champ'], e['code']) for e in reponse.json()['erreurs']], [('type_evenement', 'required')]
        )

    def test_limite_de_5_demandes_par_heure(self):
        for jour in range(5):
            self.assertEqual(self.post(self.donnees(date_debut=demain() + timedelta(days=jour))).status_code, 201)
        reponse = self.post(self.donnees())
        self.assertEqual(reponse.status_code, 429)
        self.assertEqual(reponse.json()['erreurs'][0]['code'], 'trop_de_tentatives')
