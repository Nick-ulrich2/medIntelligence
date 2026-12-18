from datetime import timedelta
from io import StringIO
from uuid import uuid4

from django.core import mail
from django.core.exceptions import ValidationError
from django.core.management import call_command
from django.test import override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from comptes.models import Utilisateur
from notifications.models import EnvoiEmail
from ordres import services as ordres_services
from ordres.models import Commande
from ordres.tests.test_commandes import OutilsOrdres
from paiements import services
from paiements.fournisseurs import ErreurFournisseur, Notification
from paiements.fournisseurs.simulateur import Simulateur
from paiements.models import EvenementPaiement, Paiement

URL = '/api/v1/paiements/'
NUMERO = '677 11 22 33'


def vieillir(objet, minutes):
    """Recule la date de création (auto_now_add) pour simuler le temps qui passe."""
    type(objet).objects.filter(pk=objet.pk).update(date_creation=timezone.now() - timedelta(minutes=minutes))
    objet.refresh_from_db()


@override_settings(PAIEMENT_MOBILE_MONEY_ACTIF=True, PAIEMENT_FOURNISSEUR='simulateur')
class OutilsPaiements(OutilsOrdres):
    def payer_momo(self, commande=None):
        commande = commande or self.commander()
        return services.payer_commande(commande, moyen='mtn_momo', numero_payeur=NUMERO)

    def notifier(self, paiement, resultat, identifiant=None, **extra):
        notification = Notification(
            identifiant=identifiant or str(uuid4()),
            contenu={'reference': str(paiement.reference), 'resultat': resultat},
            signature_valide=True,
            reference=str(paiement.reference),
            resultat=resultat,
            **extra,
        )
        with self.captureOnCommitCallbacks(execute=True):
            return services.traiter_notification('simulateur', notification)

    def emails(self, commande, type_email):
        return EnvoiEmail.objects.filter(commande=commande, type=type_email).count()


class MoyensTests(OutilsPaiements):
    @override_settings(PAIEMENT_MOBILE_MONEY_ACTIF=False)
    def test_interrupteur_desactive(self):
        self.assertEqual(services.moyens_disponibles(), ['a_la_visite'])
        self.assertEqual(
            self.code_erreur(services.payer_commande, self.commander(), moyen='mtn_momo', numero_payeur=NUMERO),
            {'moyen': 'moyen_indisponible'},
        )

    def test_carte_jamais_proposee(self):
        self.assertEqual(services.moyens_disponibles(), ['mtn_momo', 'orange_money', 'a_la_visite'])
        self.assertEqual(
            self.code_erreur(services.payer_commande, self.commander(), moyen='carte'), {'moyen': 'moyen_indisponible'}
        )


class PayerTests(OutilsPaiements):
    def test_a_la_visite_confirme_la_commande(self):
        commande = self.commander()
        paiement = services.payer_commande(commande, moyen='a_la_visite')
        commande.refresh_from_db()
        self.assertEqual((paiement.statut, paiement.montant), ('a_encaisser', commande.total))
        self.assertEqual(commande.statut, 'confirmee')

    def test_mobile_money_en_attente(self):
        paiement = self.payer_momo()
        self.assertEqual((paiement.statut, paiement.numero_payeur, paiement.fournisseur), ('en_attente', '+237677112233', 'simulateur'))
        self.assertTrue(paiement.reference_fournisseur.startswith('SIM-'))
        self.assertEqual(paiement.commande.statut, 'nouvelle')

    def test_refus(self):
        commande = self.commander()
        self.assertEqual(
            self.code_erreur(services.payer_commande, commande, moyen='orange_money'), {'numero_payeur': 'required'}
        )
        self.assertEqual(
            self.code_erreur(services.payer_commande, commande, moyen='orange_money', numero_payeur='123'),
            {'numero_payeur': 'telephone_invalide'},
        )
        self.payer_momo(commande)
        # Une seule tentative en attente à la fois.
        self.assertEqual(self.code_erreur(services.payer_commande, commande, moyen='a_la_visite'), 'paiement_en_cours')
        ordres_services.annuler_par_client(commande, motif='Erreur')
        self.assertEqual(self.code_erreur(services.payer_commande, commande, moyen='a_la_visite'), 'commande_non_payable')

    def test_nouvelle_tentative_apres_5_minutes(self):
        commande = self.commander()
        premiere = self.payer_momo(commande)
        vieillir(premiere, 6)
        seconde = services.payer_commande(commande, moyen='a_la_visite')
        premiere.refresh_from_db()
        self.assertEqual((premiere.statut, seconde.statut), ('expire', 'a_encaisser'))

    def test_agregateur_en_panne(self):
        class EnPanne(Simulateur):
            def demander_paiement(self, paiement):
                raise ErreurFournisseur('panne')

        with self.settings(PAIEMENT_FOURNISSEUR='en_panne'):
            from paiements import fournisseurs

            fournisseurs.FOURNISSEURS['en_panne'] = EnPanne
            try:
                commande = self.commander()
                with self.assertLogs('paiements.services', 'ERROR'):
                    self.assertEqual(self.code_erreur(self.payer_momo, commande), 'fournisseur_indisponible')
            finally:
                del fournisseurs.FOURNISSEURS['en_panne']
        self.assertEqual(commande.paiements.get().statut, 'echoue')
        services.payer_commande(commande, moyen='a_la_visite')


class NotificationsTests(OutilsPaiements):
    def test_reussi_confirme_et_envoie_le_recu(self):
        paiement = self.payer_momo()
        evenement = self.notifier(paiement, 'reussi', commission=150, reference_fournisseur='CP-42')
        paiement.refresh_from_db()
        self.assertEqual((paiement.statut, paiement.commission, paiement.reference_fournisseur), ('reussi', 150, 'CP-42'))
        self.assertIsNotNone(paiement.date_paiement)
        self.assertEqual(paiement.commande.statut, 'confirmee')
        self.assertTrue(evenement.traite)
        self.assertEqual(evenement.paiement, paiement)
        self.assertEqual(mail.outbox[-1].subject, f'MedAssist+ : reçu de paiement (commande {paiement.commande.reference})')
        self.assertIn('CP-42', mail.outbox[-1].body)

    def test_doublon_ignore(self):
        paiement = self.payer_momo()
        self.notifier(paiement, 'reussi', identifiant='evt-1')
        self.notifier(paiement, 'reussi', identifiant='evt-1')
        self.assertEqual(EvenementPaiement.objects.count(), 1)
        self.assertEqual(self.emails(paiement.commande, 'paiement_recu'), 1)

    def test_echec_puis_nouvelle_tentative(self):
        commande = self.commander()
        premiere = self.payer_momo(commande)
        self.notifier(premiere, 'echoue')
        premiere.refresh_from_db()
        self.assertEqual(premiere.statut, 'echoue')
        seconde = self.payer_momo(commande)
        self.notifier(seconde, 'reussi')
        commande.refresh_from_db()
        self.assertEqual(commande.statut, 'confirmee')

    def test_signature_invalide_ou_paiement_inconnu(self):
        paiement = self.payer_momo()
        invalide = services.traiter_notification(
            'simulateur',
            Notification(identifiant='x', contenu={}, signature_valide=False, reference=str(paiement.reference), resultat='reussi'),
        )
        self.assertFalse(invalide.traite)
        self.assertIn('Signature', invalide.erreur)
        inconnu = services.traiter_notification(
            'simulateur', Notification(identifiant='y', contenu={}, signature_valide=True, reference=str(uuid4()), resultat='reussi')
        )
        self.assertIn('Aucun paiement', inconnu.erreur)
        paiement.refresh_from_db()
        self.assertEqual(paiement.statut, 'en_attente')

    def test_paiement_recu_apres_annulation(self):
        commande = self.commander()
        paiement = self.payer_momo(commande)
        vieillir(paiement, 6)
        vieillir(commande, 31)
        services.annuler_commandes_impayees()
        commande.refresh_from_db()
        self.assertEqual(commande.statut, 'annulee')
        self.notifier(paiement, 'reussi')
        paiement.refresh_from_db()
        commande.refresh_from_db()
        self.assertEqual((paiement.statut, commande.statut), ('reussi', 'annulee'))
        self.assertEqual(self.emails(commande, 'alerte_paiement_commande_annulee'), 1)
        recu = next(m for m in mail.outbox if 'reçu de paiement' in m.subject)
        self.assertIn('vous rembourser', recu.body)

    def test_paiement_en_double(self):
        commande = self.commander()
        premiere = self.payer_momo(commande)
        vieillir(premiere, 6)
        seconde = self.payer_momo(commande)  # La première est expirée au passage.
        self.notifier(seconde, 'reussi')
        with self.assertLogs('paiements.services', 'ERROR'):
            evenement = self.notifier(premiere, 'reussi')
        premiere.refresh_from_db()
        self.assertEqual(premiere.statut, 'expire')
        self.assertIn('double', evenement.erreur)
        self.assertEqual(self.emails(commande, 'alerte_paiement_commande_annulee'), 1)

    def test_route_de_notification(self):
        paiement = self.payer_momo()
        client = APIClient()
        donnees = {'reference': str(paiement.reference), 'resultat': 'reussi'}
        # Hors DEBUG, la signature du simulateur n'est jamais valide.
        self.assertEqual(client.post(f'{URL}notifications/simulateur/', donnees, format='json').status_code, 200)
        paiement.refresh_from_db()
        self.assertEqual(paiement.statut, 'en_attente')
        self.assertEqual(client.post(f'{URL}notifications/inconnu/', donnees, format='json').status_code, 404)


class AnnulationAutomatiqueTests(OutilsPaiements):
    def test_commande_annulee_apres_30_minutes(self):
        impayee = self.commander()
        recente = self.commander(date_soin=impayee.date_soin + timedelta(days=1))
        payee = self.commander(date_soin=impayee.date_soin + timedelta(days=2))
        services.payer_commande(payee, moyen='a_la_visite')
        en_cours = self.commander(date_soin=impayee.date_soin + timedelta(days=3))
        tentative = self.payer_momo(en_cours)
        for commande in (impayee, payee, en_cours):
            vieillir(commande, 31)
        vieillir(tentative, 2)
        sortie = StringIO()
        with self.captureOnCommitCallbacks(execute=True):
            call_command('annuler_commandes_impayees', stdout=sortie)
        self.assertIn('1 commande(s) annulée(s)', sortie.getvalue())
        etats = dict(Commande.objects.values_list('pk', 'statut'))
        self.assertEqual(
            [etats[c.pk] for c in (impayee, recente, payee, en_cours)], ['annulee', 'nouvelle', 'confirmee', 'nouvelle']
        )
        impayee.refresh_from_db()
        self.assertEqual((impayee.motif_annulation, impayee.annulee_par), ('Paiement non abouti', None))
        # La tentative en cours finit par expirer : la commande est annulée au passage suivant.
        vieillir(tentative, 6)
        bilan = services.annuler_commandes_impayees()
        self.assertEqual((bilan.tentatives_expirees, bilan.commandes_annulees), (1, 1))


class CoordinationPaiementsTests(OutilsPaiements):
    def test_encaissement(self):
        commande = self.commander()
        paiement = services.payer_commande(commande, moyen='a_la_visite')
        self.assertEqual(
            self.code_erreur(services.marquer_encaisse, paiement, mode_encaissement='especes', auteur=self.coordinatrice),
            'statut_incompatible',
        )
        ordres_services.affecter_soignant(commande, self.infirmier, self.coordinatrice)
        paiement.commande.refresh_from_db()
        with self.captureOnCommitCallbacks(execute=True):
            services.marquer_encaisse(paiement, mode_encaissement='mobile_money', auteur=self.coordinatrice)
        self.assertEqual((paiement.statut, paiement.encaisse_par), ('encaisse', self.coordinatrice))
        self.assertIn('Mobile Money sur le numéro de MedAssist+', mail.outbox[-1].body)

    def test_remboursement(self):
        paiement = self.payer_momo()
        self.notifier(paiement, 'reussi')
        paiement.refresh_from_db()
        self.assertEqual(
            self.code_erreur(services.enregistrer_remboursement, paiement, montant=paiement.montant + 1, motif='x', auteur=self.coordinatrice),
            {'montant': 'montant_invalide'},
        )
        self.assertEqual(
            self.code_erreur(services.enregistrer_remboursement, paiement, montant=100, motif=' ', auteur=self.coordinatrice),
            {'motif': 'required'},
        )
        services.enregistrer_remboursement(paiement, montant=paiement.montant, motif='Annulation', auteur=self.coordinatrice)
        self.assertEqual((paiement.statut, paiement.rembourse_par), ('rembourse', self.coordinatrice))


class PaiementsApiTests(OutilsPaiements):
    def setUp(self):
        super().setUp()
        self.client = APIClient()
        self.client.force_authenticate(self.compte)

    def post(self, chemin, donnees):
        with self.captureOnCommitCallbacks(execute=True):
            return self.client.post(chemin, donnees, format='json')

    def test_moyens_publics(self):
        reponse = APIClient().get(f'{URL}moyens/')
        self.assertEqual([m['code'] for m in reponse.data], ['mtn_momo', 'orange_money', 'a_la_visite'])
        self.assertEqual(reponse.data[0]['libelle'], 'MTN Mobile Money')

    def test_parcours_mobile_money_avec_simulateur(self):
        commande = self.commander()
        reponse = self.post(f'{URL}commandes/{commande.pk}/payer/', {'moyen': 'mtn_momo', 'numero_payeur': NUMERO})
        self.assertEqual(reponse.status_code, 201, reponse.content)
        self.assertEqual(reponse.data['statut']['code'], 'en_attente')
        reference = reponse.data['reference']
        # Hors DEBUG, la route du simulateur n'existe pas.
        self.assertEqual(self.post(f'{URL}simulateur/{reference}/', {'resultat': 'reussi'}).status_code, 404)
        with self.settings(DEBUG=True):
            self.assertEqual(self.post(f'{URL}simulateur/{reference}/', {'resultat': 'reussi'}).status_code, 200)
        reponse = self.client.get(f'{URL}{reference}/')
        self.assertEqual(reponse.data['statut'], {'code': 'reussi', 'libelle': 'Réussi'})
        self.assertEqual(reponse.data['commande'], {'id': commande.pk, 'reference': commande.reference})
        detail = self.client.get(f'/api/v1/ordres/commandes/{commande.pk}/')
        self.assertEqual(detail.data['statut']['code'], 'confirmee')
        self.assertEqual(detail.data['paiement']['statut']['code'], 'reussi')

    def test_interrogation_expire_une_vieille_tentative(self):
        paiement = self.payer_momo()
        vieillir(paiement, 6)
        self.assertEqual(self.client.get(f'{URL}{paiement.reference}/').data['statut']['code'], 'expire')

    def test_liste_et_acces(self):
        payee = self.commander()
        self.post(f'{URL}commandes/{payee.pk}/payer/', {'moyen': 'a_la_visite'})
        reponse = self.client.get(URL)
        self.assertEqual(reponse.data['count'], 1)
        self.assertEqual(reponse.data['results'][0]['statut']['code'], 'a_encaisser')
        self.assertEqual(self.client.get(f'/api/v1/ordres/commandes/{payee.pk}/').data['paiement']['moyen']['code'], 'a_la_visite')
        sans_paiement = self.commander(date_soin=payee.date_soin + timedelta(days=1))
        self.assertIsNone(self.client.get(f'/api/v1/ordres/commandes/{sans_paiement.pk}/').data['paiement'])
        # Paiements et commandes d'un autre compte.
        autre = APIClient()
        autre.force_authenticate(Utilisateur.objects.create_user('+237699111222', 'x@exemple.cm', 'Douala-2026!'))
        self.assertEqual(autre.get(URL).data['count'], 0)
        paiement = payee.paiements.get()
        self.assertEqual(autre.get(f'{URL}{paiement.reference}/').status_code, 404)
        reponse = autre.post(f'{URL}commandes/{sans_paiement.pk}/payer/', {'moyen': 'a_la_visite'}, format='json')
        self.assertEqual(reponse.status_code, 404)
        self.assertEqual(APIClient().get(URL).status_code, 401)

    def test_erreurs(self):
        commande = self.commander()
        reponse = self.post(f'{URL}commandes/{commande.pk}/payer/', {'moyen': 'cheque'})
        self.assertEqual(reponse.json()['erreurs'][0]['code'], 'invalid_choice')
        reponse = self.post(f'{URL}commandes/{commande.pk}/payer/', {'moyen': 'mtn_momo'})
        self.assertEqual(
            [(e['champ'], e['code']) for e in reponse.json()['erreurs']], [('numero_payeur', 'required')]
        )
