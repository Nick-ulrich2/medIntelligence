from datetime import datetime, time, timedelta

from django.core import mail
from django.core.exceptions import ValidationError
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from catalogue.models import CategorieSoin, JourFerie, Soin
from comptes import services as comptes_services
from comptes.models import Beneficiaire, Consentement, LienAidant, Utilisateur
from geo.models import Adresse, Quartier
from notifications.models import EnvoiEmail
from ordres import services
from ordres.models import FUSEAU_DOUALA, Commande, Soignant

URL = '/api/v1/ordres/commandes/'
DONNEES_SANTE = Consentement.Type.DONNEES_SANTE
MATIN = time(8, 30)
SOIREE = time(18, 30)


def aujourd_hui():
    return timezone.localdate(timezone.now(), FUSEAU_DOUALA)


def jour(apres=3, dimanche=False):
    """Premier jour ouvrable (ou premier dimanche) au moins `apres` jours après aujourd'hui."""
    candidat = aujourd_hui() + timedelta(days=apres)
    while (candidat.weekday() == 6) != dimanche or JourFerie.objects.filter(date=candidat).exists():
        candidat += timedelta(days=1)
    return candidat


def creer_compte(telephone, email, role=Utilisateur.Role.PATIENT):
    compte = Utilisateur.objects.create_user(telephone, email, 'Douala-2026!', prenom='Awa', nom='Ngo', role=role)
    fiche = Beneficiaire.objects.create(prenom='Awa', nom='Ngo', compte=compte)
    LienAidant.objects.create(aidant=compte, beneficiaire=fiche, relation=LienAidant.Relation.MOI_MEME)
    comptes_services.donner_consentement(compte, DONNEES_SANTE)
    return compte, fiche


@override_settings(EMAIL_COORDINATION='coordination@medassist.cm')
class OutilsOrdres(TestCase):
    def setUp(self):
        self.compte, self.fiche = creer_compte('+237677112233', 'awa@exemple.cm')
        self.akwa = Quartier.objects.get(nom='Akwa')
        Quartier.objects.filter(pk=self.akwa.pk).update(desservi=True, frais_deplacement=1000)
        self.akwa.refresh_from_db()
        self.adresse = self.nouvelle_adresse(self.fiche)
        categorie = CategorieSoin.objects.create(nom='Tests')
        self.soin = Soin.objects.create(
            categorie=categorie, nom='Pansement test', description='-', intervenant='infirmier',
            duree_min=15, prix=5000,
        )
        self.infirmier = Soignant.objects.create(prenom='Paul', nom='Eto', metier='infirmier', telephone='+237699000001')
        self.coordinatrice = Utilisateur.objects.create_user(
            '+237699000009', 'coord@medassist.cm', 'Douala-2026!', role=Utilisateur.Role.COORDINATRICE
        )

    def nouvelle_adresse(self, beneficiaire):
        return Adresse.objects.create(
            beneficiaire=beneficiaire, quartier=self.akwa, description='Rue Joss', repere='Pharmacie',
            telephone_sur_place='+237677112233',
        )

    def commander(self, compte=None, **champs):
        donnees = {
            'beneficiaire': self.fiche, 'adresse': self.adresse, 'soin': self.soin,
            'date_soin': jour(), 'heure_debut': MATIN, **champs,
        }
        with self.captureOnCommitCallbacks(execute=True):
            return services.passer_commande(compte or self.compte, **donnees)

    def confirmee_avec_soignant(self, **champs):
        commande = self.commander(**champs)
        services.confirmer_commande(commande)
        with self.captureOnCommitCallbacks(execute=True):
            services.affecter_soignant(commande, self.infirmier, self.coordinatrice)
        return commande

    def code_erreur(self, fonction, *args, **kwargs):
        with self.assertRaises(ValidationError) as erreur:
            fonction(*args, **kwargs)
        exception = erreur.exception
        if hasattr(exception, 'error_dict'):
            return {champ: liste[0].code for champ, liste in exception.error_dict.items()}
        return exception.error_list[0].code

    def types_emails(self, commande):
        return list(EnvoiEmail.objects.filter(commande=commande).order_by('pk').values_list('type', 'destinataire'))


class PasserCommandeTests(OutilsOrdres):
    def test_commande_et_montants_figes(self):
        commande = self.commander(date_soin=jour(dimanche=True), heure_debut=SOIREE, besoin='  Plaie au pied  ')
        self.assertEqual(commande.statut, Commande.Statut.NOUVELLE)
        self.assertRegex(commande.reference, r'^CMD-\d{4}-\d{5}$')
        ligne = commande.lignes.get()
        self.assertEqual(
            (ligne.nom_soin, ligne.prix_soin, ligne.taux_majoration, ligne.montant_majoration, ligne.montant),
            ('Pansement test', 5000, 30, 1500, 6500),
        )
        self.assertEqual((commande.frais_deplacement, commande.total, commande.besoin), (1000, 7500, 'Plaie au pied'))
        self.assertEqual(list(commande.historique.values_list('ancien_statut', 'nouveau_statut')), [('', 'nouvelle')])
        # Un changement de tarif ne touche pas la commande.
        Soin.objects.filter(pk=self.soin.pk).update(prix=9000)
        commande.refresh_from_db()
        self.assertEqual(commande.total, 7500)

    def test_emails_au_compte_et_a_la_coordination(self):
        commande = self.commander(urgente=True)
        self.assertEqual(
            self.types_emails(commande),
            [('commande_recue', 'awa@exemple.cm'), ('alerte_nouvelle_commande', 'coordination@medassist.cm')],
        )
        self.assertEqual(mail.outbox[0].subject, f'MedAssist+ : commande {commande.reference} reçue')
        self.assertIn('Pansement test', mail.outbox[0].body)
        self.assertIn("L'équipe MedAssist+", mail.outbox[0].body)
        self.assertIn('URGENTE', mail.outbox[1].body)

    @override_settings(EMAIL_COORDINATION='')
    def test_sans_adresse_de_coordination(self):
        commande = self.commander()
        self.assertEqual([t for t, _ in self.types_emails(commande)], ['commande_recue'])

    def test_guichet_sans_email_ni_consentement(self):
        guichet = Utilisateur.objects.create_user(
            '+237699000010', 'guichet@medassist.cm', 'Douala-2026!', role=Utilisateur.Role.GUICHET
        )
        client = Beneficiaire.objects.create(prenom='Jean', nom='Mbarga', telephone='+237677000000')
        LienAidant.objects.create(aidant=guichet, beneficiaire=client, relation=LienAidant.Relation.AUTRE)
        adresse = self.nouvelle_adresse(client)
        commande = self.commander(guichet, beneficiaire=client, adresse=adresse)
        self.assertEqual([t for t, _ in self.types_emails(commande)], ['alerte_nouvelle_commande'])
        self.assertIn('saisie par le guichet', mail.outbox[0].body)

    def test_refus(self):
        autre_compte, autre_fiche = creer_compte('+237699887766', 'paul@exemple.cm')
        archivee = self.nouvelle_adresse(self.fiche)
        archivee.archivee = True
        archivee.save()
        masque = Soin.objects.create(
            categorie=self.soin.categorie, nom='Masqué', description='-', intervenant='infirmier', duree_min=10,
            prix=1000, visible=False,
        )
        cas = [
            ({'beneficiaire': autre_fiche}, {'beneficiaire': 'beneficiaire_inconnu'}),
            ({'adresse': self.nouvelle_adresse(autre_fiche)}, {'adresse': 'adresse_invalide'}),
            ({'adresse': archivee}, {'adresse': 'adresse_invalide'}),
            ({'soin': masque}, {'soin': 'soin_indisponible'}),
            ({'heure_debut': time(9, 0)}, {'heure_debut': 'creneau_invalide'}),
            ({'date_soin': aujourd_hui() - timedelta(days=1)}, {'heure_debut': 'creneau_trop_proche'}),
            ({'date_soin': aujourd_hui() + timedelta(days=91)}, {'date_soin': 'date_trop_lointaine'}),
        ]
        for champs, code in cas:
            with self.subTest(champs=champs):
                self.assertEqual(self.code_erreur(self.commander, **champs), code)
        self.assertFalse(Commande.objects.exists())

    def test_quartier_devenu_non_desservi(self):
        Quartier.objects.filter(pk=self.akwa.pk).update(desservi=False)
        self.adresse.refresh_from_db()
        self.assertEqual(self.code_erreur(self.commander), {'adresse': 'quartier_non_desservi'})

    def test_delai_de_30_minutes(self):
        date_soin = jour()
        debut = datetime.combine(date_soin, MATIN, tzinfo=FUSEAU_DOUALA)
        with self.assertRaises(ValidationError) as erreur:
            services._verifier_creneau(date_soin, MATIN, maintenant=debut - timedelta(minutes=29))
        self.assertEqual(erreur.exception.error_dict['heure_debut'][0].code, 'creneau_trop_proche')
        services._verifier_creneau(date_soin, MATIN, maintenant=debut - timedelta(minutes=31))

    def test_doublon_refuse_sauf_si_annule(self):
        premiere = self.commander()
        self.assertEqual(self.code_erreur(self.commander), 'commande_en_double')
        services.annuler_par_client(premiere, motif='Erreur')
        self.commander()

    def test_consentement_retire(self):
        comptes_services.retirer_consentement(self.compte, DONNEES_SANTE)
        self.assertEqual(self.code_erreur(self.commander), 'consentement_requis')


class AnnulationReprogrammationTests(OutilsOrdres):
    def test_annulation_par_le_client(self):
        commande = self.commander()
        with self.captureOnCommitCallbacks(execute=True):
            services.annuler_par_client(commande, motif='  Je ne suis plus disponible  ')
        commande.refresh_from_db()
        self.assertEqual(commande.statut, 'annulee')
        self.assertEqual((commande.motif_annulation, commande.annulee_par), ('Je ne suis plus disponible', self.compte))
        self.assertIsNotNone(commande.date_annulation)
        self.assertEqual(self.types_emails(commande)[-1][0], 'commande_annulee')
        self.assertIn('Je ne suis plus disponible', mail.outbox[-1].body)

    def test_annulation_refusee(self):
        commande = self.commander()
        self.assertEqual(self.code_erreur(services.annuler_par_client, commande, motif='  '), {'motif': 'required'})
        # Moins de 30 minutes avant le créneau.
        Commande.objects.filter(pk=commande.pk).update(date_soin=aujourd_hui() - timedelta(days=1))
        commande.refresh_from_db()
        self.assertEqual(self.code_erreur(services.annuler_par_client, commande, motif='x'), 'modification_impossible')
        # Commande déjà terminée.
        autre = self.confirmee_avec_soignant(date_soin=jour(5))
        services.terminer_soin(autre, self.coordinatrice)
        self.assertEqual(self.code_erreur(services.annuler_par_client, autre, motif='x'), 'modification_impossible')

    def test_reprogrammation_au_meme_tarif_retire_le_soignant(self):
        commande = self.confirmee_avec_soignant()
        nouvelle_date = jour(4)
        with self.captureOnCommitCallbacks(execute=True):
            services.reprogrammer_commande(commande, date_soin=nouvelle_date, heure_debut=time(10, 30))
        commande.refresh_from_db()
        self.assertEqual((commande.date_soin, commande.heure_debut), (nouvelle_date, time(10, 30)))
        self.assertEqual((commande.statut, commande.soignant), ('confirmee', None))
        derniere = commande.historique.order_by('-pk').first()
        self.assertEqual((derniere.ancien_statut, derniere.nouveau_statut), ('soignant_affecte', 'confirmee'))
        self.assertIn('Reprogrammée', derniere.commentaire)
        self.assertEqual(self.types_emails(commande)[-1][0], 'commande_reprogrammee')

    def test_reprogrammation_sans_soignant_garde_le_statut(self):
        commande = self.commander()
        services.reprogrammer_commande(commande, date_soin=jour(4), heure_debut=MATIN)
        derniere = commande.historique.order_by('-pk').first()
        self.assertEqual((derniere.ancien_statut, derniere.nouveau_statut), ('nouvelle', 'nouvelle'))

    def test_reprogrammation_refusee(self):
        commande = self.commander()
        cas = [
            ({'date_soin': commande.date_soin, 'heure_debut': MATIN}, {'heure_debut': 'creneau_identique'}),
            ({'date_soin': commande.date_soin, 'heure_debut': SOIREE}, {'heure_debut': 'tarif_different'}),
            ({'date_soin': jour(dimanche=True), 'heure_debut': MATIN}, {'heure_debut': 'tarif_different'}),
            ({'date_soin': jour(4), 'heure_debut': time(9, 0)}, {'heure_debut': 'creneau_invalide'}),
        ]
        for champs, code in cas:
            with self.subTest(champs=champs):
                self.assertEqual(self.code_erreur(services.reprogrammer_commande, commande, **champs), code)


class CoordinationTests(OutilsOrdres):
    def test_affectation_et_suivi(self):
        commande = self.confirmee_avec_soignant()
        self.assertEqual((commande.statut, commande.soignant), ('soignant_affecte', self.infirmier))
        self.assertIn('Paul (Infirmier(ère))', mail.outbox[-1].body)
        services.demarrer_soin(commande, self.coordinatrice)
        with self.captureOnCommitCallbacks(execute=True):
            services.terminer_soin(commande, self.coordinatrice)
        self.assertEqual(
            list(commande.historique.order_by('pk').values_list('nouveau_statut', flat=True)),
            ['nouvelle', 'confirmee', 'soignant_affecte', 'en_cours', 'terminee'],
        )
        self.assertEqual(
            [t for t, d in self.types_emails(commande) if d == 'awa@exemple.cm'],
            ['commande_recue', 'soignant_affecte', 'soin_termine'],
        )

    def test_metiers_competents(self):
        commande = self.commander()
        services.confirmer_commande(commande)
        aide = Soignant.objects.create(prenom='A', nom='B', metier='aide_soignant', telephone='+237699000002')
        kine = Soignant.objects.create(prenom='C', nom='D', metier='kinesitherapeute', telephone='+237699000003')
        medecin = Soignant.objects.create(prenom='E', nom='F', metier='medecin', telephone='+237699000004')
        for soignant in (aide, kine):
            with self.subTest(soignant=soignant):
                self.assertEqual(
                    self.code_erreur(services.affecter_soignant, commande, soignant, self.coordinatrice),
                    {'soignant': 'soignant_non_qualifie'},
                )
        services.affecter_soignant(commande, medecin, self.coordinatrice)
        self.assertEqual(commande.soignant, medecin)

    def test_affectation_refusee(self):
        commande = self.commander()
        self.assertEqual(
            self.code_erreur(services.affecter_soignant, commande, self.infirmier, self.coordinatrice),
            'statut_incompatible',
        )
        services.confirmer_commande(commande)
        inactif = Soignant.objects.create(prenom='G', nom='H', metier='infirmier', telephone='+237699000005', actif=False)
        self.assertEqual(
            self.code_erreur(services.affecter_soignant, commande, inactif, self.coordinatrice),
            {'soignant': 'soignant_inactif'},
        )
        # Le même soignant est déjà pris sur ce créneau pour un autre patient.
        autre_compte, autre_fiche = creer_compte('+237699887766', 'paul@exemple.cm')
        autre = self.commander(autre_compte, beneficiaire=autre_fiche, adresse=self.nouvelle_adresse(autre_fiche))
        services.confirmer_commande(autre)
        services.affecter_soignant(autre, self.infirmier, self.coordinatrice)
        self.assertEqual(
            self.code_erreur(services.affecter_soignant, commande, self.infirmier, self.coordinatrice),
            {'soignant': 'soignant_indisponible'},
        )

    def test_annulations_coordination_et_automatique(self):
        commande = self.confirmee_avec_soignant()
        services.demarrer_soin(commande, self.coordinatrice)
        services.annuler_par_coordination(commande, motif='Patient absent', auteur=self.coordinatrice)
        self.assertEqual((commande.statut, commande.annulee_par), ('annulee', self.coordinatrice))
        impayee = self.commander(date_soin=jour(6))
        services.annuler_automatiquement(impayee, motif='Paiement non abouti')
        self.assertIsNone(impayee.annulee_par)
        self.assertIsNone(impayee.historique.order_by('-pk').first().auteur)


class CommandesApiTests(OutilsOrdres):
    def setUp(self):
        super().setUp()
        self.client = APIClient()
        self.client.force_authenticate(self.compte)

    def post(self, chemin, donnees):
        with self.captureOnCommitCallbacks(execute=True):
            return self.client.post(chemin, donnees, format='json')

    def donnees(self, **champs):
        return {
            'beneficiaire': self.fiche.pk, 'adresse': self.adresse.pk, 'soin': self.soin.pk,
            'date_soin': jour().isoformat(), 'heure_debut': '08:30', **champs,
        }

    def erreurs(self, reponse):
        return [(e['champ'], e['code']) for e in reponse.json()['erreurs']]

    def test_passer_et_consulter(self):
        reponse = self.post(URL, self.donnees(besoin='Plaie', urgente=True))
        self.assertEqual(reponse.status_code, 201, reponse.content)
        self.assertEqual(reponse.data['statut'], {'code': 'nouvelle', 'libelle': 'Nouvelle'})
        self.assertEqual(reponse.data['total'], 6000)
        self.assertEqual(reponse.data['creneau'], '08 h 30 – 10 h 30')
        self.assertTrue(reponse.data['urgente'])
        self.assertTrue(reponse.data['peut_modifier'])
        self.assertEqual(reponse.data['lignes'][0]['nom_soin'], 'Pansement test')
        self.assertEqual(reponse.data['adresse']['nom_quartier'], 'Akwa')
        self.assertEqual([h['statut'] for h in reponse.data['historique']], ['nouvelle'])
        self.assertNotIn('auteur', reponse.data['historique'][0])
        detail = self.client.get(f'{URL}{reponse.data["id"]}/')
        self.assertEqual(detail.data['reference'], reponse.data['reference'])

    def test_soignant_prenom_et_metier_seulement(self):
        commande = self.confirmee_avec_soignant()
        reponse = self.client.get(f'{URL}{commande.pk}/')
        self.assertEqual(reponse.data['soignant'], {'prenom': 'Paul', 'metier': 'Infirmier(ère)'})

    def test_champs_d_un_autre_compte_refuses(self):
        autre_compte, autre_fiche = creer_compte('+237699887766', 'paul@exemple.cm')
        autre_adresse = self.nouvelle_adresse(autre_fiche)
        reponse = self.post(URL, self.donnees(beneficiaire=autre_fiche.pk, adresse=autre_adresse.pk))
        self.assertEqual(
            sorted(self.erreurs(reponse)), [('adresse', 'does_not_exist'), ('beneficiaire', 'does_not_exist')]
        )
        self.assertEqual(reponse.json()['erreurs'][0]['message'], 'Choisissez une personne de votre liste.')

    def test_regle_metier_en_erreur_400(self):
        reponse = self.post(URL, self.donnees(heure_debut='09:00'))
        self.assertEqual(reponse.status_code, 400)
        self.assertEqual(self.erreurs(reponse), [('heure_debut', 'creneau_invalide')])

    def test_liste_periodes_et_pagination(self):
        a_venir = self.commander()
        passee = self.commander(date_soin=jour(5))
        services.annuler_par_client(passee, motif='Erreur')
        reponse = self.client.get(URL)
        self.assertEqual(set(reponse.data), {'count', 'next', 'previous', 'results'})
        self.assertEqual(reponse.data['count'], 2)
        self.assertNotIn('historique', reponse.data['results'][0])
        self.assertEqual([c['id'] for c in self.client.get(f'{URL}?periode=a_venir').data['results']], [a_venir.pk])
        self.assertEqual([c['id'] for c in self.client.get(f'{URL}?periode=passees').data['results']], [passee.pk])
        self.assertEqual(self.client.get(f'{URL}?periode=hier').status_code, 400)

    def test_commande_d_un_autre_compte_introuvable(self):
        autre_compte, autre_fiche = creer_compte('+237699887766', 'paul@exemple.cm')
        autre = self.commander(autre_compte, beneficiaire=autre_fiche, adresse=self.nouvelle_adresse(autre_fiche))
        self.assertEqual(self.client.get(f'{URL}{autre.pk}/').status_code, 404)
        self.assertEqual(self.post(f'{URL}{autre.pk}/annuler/', {'motif': 'x'}).status_code, 404)
        autre.refresh_from_db()
        self.assertEqual(autre.statut, 'nouvelle')

    def test_annuler_et_reprogrammer(self):
        commande = self.commander()
        reponse = self.post(f'{URL}{commande.pk}/reprogrammer/', {'date_soin': jour(4).isoformat(), 'heure_debut': '10:30'})
        self.assertEqual(reponse.status_code, 200, reponse.content)
        self.assertEqual(reponse.data['heure_debut'], '10:30')
        reponse = self.post(f'{URL}{commande.pk}/annuler/', {})
        self.assertEqual(self.erreurs(reponse), [('motif', 'required')])
        reponse = self.post(f'{URL}{commande.pk}/annuler/', {'motif': 'Le patient est hospitalisé'})
        self.assertEqual(reponse.data['statut']['code'], 'annulee')
        self.assertFalse(reponse.data['peut_modifier'])
        self.assertEqual(reponse.data['motif_annulation'], 'Le patient est hospitalisé')

    def test_connexion_obligatoire(self):
        self.assertEqual(APIClient().get(URL).status_code, 401)
