import re
from datetime import date, time, timedelta

from django.core import mail
from django.core.exceptions import ValidationError
from django.db.models import F
from django.test import TestCase

from comptes import selectors, services
from comptes.models import Beneficiaire, CodeEmail, Consentement, LienAidant, Utilisateur
from notifications.models import EnvoiEmail

MOT_DE_PASSE = 'Douala-2026!'


class OutilsComptes(TestCase):
    def inscrire(self, **champs):
        donnees = {
            'telephone': '677112233',
            'email': 'Awa@Exemple.cm',
            'prenom': 'Awa',
            'nom': 'Ngo',
            'mot_de_passe': MOT_DE_PASSE,
            'accepte_cgu': True,
            'accepte_donnees_sante': True,
            **champs,
        }
        with self.captureOnCommitCallbacks(execute=True):
            return services.inscrire(**donnees)

    def creer_verifie(self, **champs):
        utilisateur = self.inscrire(**champs)
        utilisateur.email_verifie = True
        utilisateur.save(update_fields=['email_verifie'])
        mail.outbox.clear()
        return utilisateur

    def dernier_code(self):
        return re.search(r'\b(\d{6})\b', mail.outbox[-1].body).group(1)

    def vieillir_codes(self, secondes=61):
        """Fait comme si les codes avaient été envoyés il y a quelques secondes de plus."""
        CodeEmail.objects.update(date_creation=F('date_creation') - timedelta(seconds=secondes))

    def demander(self, fonction, **arguments):
        with self.captureOnCommitCallbacks(execute=True):
            return fonction(**arguments)

    def codes_erreur(self, contexte):
        erreur = contexte.exception
        if hasattr(erreur, 'error_dict'):
            return {champ: [e.code for e in erreurs] for champ, erreurs in erreur.error_dict.items()}
        return [e.code for e in erreur.error_list]


class InscriptionTests(OutilsComptes):
    def test_inscription_cree_compte_fiche_consentements_et_code(self):
        utilisateur = self.inscrire()

        self.assertEqual(utilisateur.telephone, '+237677112233')
        self.assertEqual(utilisateur.email, 'awa@exemple.cm')
        self.assertEqual(utilisateur.role, Utilisateur.Role.PATIENT)
        self.assertFalse(utilisateur.email_verifie)
        self.assertTrue(utilisateur.password.startswith('argon2'))

        fiche = Beneficiaire.objects.get(compte=utilisateur)
        self.assertEqual((fiche.prenom, fiche.nom, fiche.telephone), ('Awa', 'Ngo', '+237677112233'))
        self.assertTrue(LienAidant.objects.filter(aidant=utilisateur, beneficiaire=fiche, relation='moi_meme').exists())

        self.assertTrue(selectors.a_consenti(utilisateur, Consentement.Type.CGU))
        self.assertTrue(selectors.a_consenti(utilisateur, Consentement.Type.DONNEES_SANTE))
        self.assertEqual(set(utilisateur.consentements.values_list('version_texte', flat=True)), {'1.0'})

        self.assertEqual(len(mail.outbox), 1)
        self.assertEqual(mail.outbox[0].to, ['awa@exemple.cm'])
        code = self.dernier_code()
        envoi = EnvoiEmail.objects.get()
        self.assertEqual((envoi.type, envoi.statut), (EnvoiEmail.Type.CODE_VERIFICATION_EMAIL, EnvoiEmail.Statut.ENVOYE))
        # Le code n'est stocké nulle part en clair.
        self.assertNotIn(code, str(EnvoiEmail.objects.values().get()))
        self.assertNotIn(code, CodeEmail.objects.get().code_hache)

    def test_consentements_obligatoires(self):
        with self.assertRaises(ValidationError) as contexte:
            self.inscrire(accepte_cgu=False, accepte_donnees_sante=False)
        self.assertEqual(
            self.codes_erreur(contexte),
            {'accepte_cgu': ['cgu_requises'], 'accepte_donnees_sante': ['donnees_sante_requises']},
        )
        self.assertFalse(Utilisateur.objects.exists())
        self.assertEqual(len(mail.outbox), 0)

    def test_doublons_refuses_meme_ecrits_autrement(self):
        self.inscrire()
        with self.assertRaises(ValidationError) as contexte:
            self.inscrire(telephone='+237 6 77 11 22 33', email='AWA@exemple.CM')
        self.assertEqual(self.codes_erreur(contexte), {'telephone': ['unique'], 'email': ['unique']})

    def test_telephone_invalide_signale_une_seule_fois(self):
        with self.assertRaises(ValidationError) as contexte:
            self.inscrire(telephone='123')
        self.assertEqual(self.codes_erreur(contexte), {'telephone': ['telephone_invalide']})

    def test_mot_de_passe_faible(self):
        with self.assertRaises(ValidationError) as contexte:
            self.inscrire(mot_de_passe='12345')
        self.assertIn('mot_de_passe', self.codes_erreur(contexte))
        self.assertFalse(Utilisateur.objects.exists())

    def test_echec_envoi_email_ne_bloque_pas_inscription(self):
        from unittest import mock

        with (
            mock.patch('notifications.services.send_mail', side_effect=OSError('fournisseur injoignable')),
            self.assertLogs('notifications.services', 'ERROR'),
        ):
            utilisateur = self.inscrire()
        self.assertTrue(Utilisateur.objects.filter(pk=utilisateur.pk).exists())
        envoi = EnvoiEmail.objects.get()
        self.assertEqual(envoi.statut, EnvoiEmail.Statut.ECHOUE)
        self.assertEqual(envoi.erreur, 'fournisseur injoignable')
        self.assertEqual(envoi.nombre_essais, 1)


class VerificationEtCodesTests(OutilsComptes):
    def test_connexion_refusee_avant_verification_puis_verification(self):
        self.inscrire()
        with self.assertRaises(ValidationError) as contexte:
            services.authentifier(identifiant='677112233', mot_de_passe=MOT_DE_PASSE)
        self.assertEqual(self.codes_erreur(contexte), ['email_non_verifie'])

        utilisateur = services.verifier_email(identifiant='awa@exemple.cm', code=self.dernier_code())
        self.assertTrue(utilisateur.email_verifie)
        self.assertIsNotNone(utilisateur.last_login)
        self.assertEqual(services.authentifier(identifiant='677112233', mot_de_passe=MOT_DE_PASSE), utilisateur)

    def test_trois_essais_faux_grillent_le_code(self):
        self.inscrire()
        bon_code = self.dernier_code()
        faux = '000000' if bon_code != '000000' else '111111'
        restants = []
        for _ in range(3):
            with self.assertRaises(ValidationError) as contexte:
                services.verifier_email(identifiant='677112233', code=faux)
            erreur = contexte.exception.error_dict['code'][0]
            restants.append((erreur.code, (erreur.params or {}).get('restants')))
        self.assertEqual(restants, [('code_incorrect', 2), ('code_incorrect', 1), ('code_epuise', None)])
        # Même le bon code ne marche plus : il faut en demander un nouveau.
        with self.assertRaises(ValidationError) as contexte:
            services.verifier_email(identifiant='677112233', code=bon_code)
        self.assertEqual(self.codes_erreur(contexte), {'code': ['code_invalide']})

    def test_code_expire(self):
        self.inscrire()
        CodeEmail.objects.update(date_expiration=F('date_creation'))
        with self.assertRaises(ValidationError) as contexte:
            services.verifier_email(identifiant='677112233', code=self.dernier_code())
        self.assertEqual(self.codes_erreur(contexte), {'code': ['code_invalide']})

    def test_renvoi_limite_et_nouveau_code_annule_ancien(self):
        self.inscrire()
        ancien = self.dernier_code()

        # Moins de 60 secondes : rien n'est envoyé, sans erreur.
        self.demander(services.renvoyer_code_verification, identifiant='677112233')
        self.assertEqual(len(mail.outbox), 1)

        self.vieillir_codes()
        self.demander(services.renvoyer_code_verification, identifiant='677112233')
        self.assertEqual(len(mail.outbox), 2)
        nouveau = self.dernier_code()

        if ancien != nouveau:
            with self.assertRaises(ValidationError):
                services.verifier_email(identifiant='677112233', code=ancien)
        self.assertTrue(services.verifier_email(identifiant='677112233', code=nouveau).email_verifie)

    def test_cinq_codes_par_heure_au_maximum(self):
        self.inscrire()
        for _ in range(6):
            self.vieillir_codes()
            self.demander(services.renvoyer_code_verification, identifiant='677112233')
        self.assertEqual(CodeEmail.objects.count(), 5)
        self.assertEqual(len(mail.outbox), 5)

    def test_demandes_anonymes_ne_disent_rien(self):
        self.demander(services.renvoyer_code_verification, identifiant='690000000')
        self.demander(services.demander_code_connexion, identifiant='inconnu@exemple.cm')
        self.demander(services.demander_reinitialisation, identifiant='pas-un-numero')
        self.assertEqual(len(mail.outbox), 0)
        with self.assertRaises(ValidationError) as contexte:
            services.verifier_email(identifiant='690000000', code='123456')
        self.assertEqual(self.codes_erreur(contexte), {'code': ['code_invalide']})


class ConnexionTests(OutilsComptes):
    def test_identifiant_telephone_ou_email(self):
        utilisateur = self.creer_verifie()
        for identifiant in ('677112233', '6 77 11 22 33', '+237677112233', 'AWA@exemple.cm', ' awa@exemple.cm '):
            self.assertEqual(services.authentifier(identifiant=identifiant, mot_de_passe=MOT_DE_PASSE), utilisateur)

    def test_meme_erreur_pour_compte_inconnu_ou_mauvais_mot_de_passe(self):
        self.creer_verifie()
        for identifiant, mot_de_passe in (('677112233', 'Faux-2026!'), ('690000000', MOT_DE_PASSE)):
            with self.assertRaises(ValidationError) as contexte:
                services.authentifier(identifiant=identifiant, mot_de_passe=mot_de_passe)
            self.assertEqual(self.codes_erreur(contexte), ['identifiants_invalides'])

    def test_compte_desactive_refuse(self):
        utilisateur = self.creer_verifie()
        utilisateur.is_active = False
        utilisateur.save()
        with self.assertRaises(ValidationError) as contexte:
            services.authentifier(identifiant='677112233', mot_de_passe=MOT_DE_PASSE)
        self.assertEqual(self.codes_erreur(contexte), ['identifiants_invalides'])

    def test_connexion_par_code(self):
        utilisateur = self.creer_verifie()
        self.demander(services.demander_code_connexion, identifiant='awa@exemple.cm')
        self.assertEqual(mail.outbox[-1].subject, 'MedAssist+ : votre code de connexion')
        code = self.dernier_code()
        self.assertEqual(services.connecter_par_code(identifiant='677112233', code=code), utilisateur)
        # Un code ne sert qu'une fois.
        with self.assertRaises(ValidationError):
            services.connecter_par_code(identifiant='677112233', code=code)

    def test_pas_de_code_de_connexion_sans_email_verifie(self):
        self.inscrire()
        mail.outbox.clear()
        self.vieillir_codes()
        self.demander(services.demander_code_connexion, identifiant='677112233')
        self.assertEqual(len(mail.outbox), 0)


class MotDePasseTests(OutilsComptes):
    def test_reinitialisation(self):
        utilisateur = self.inscrire()  # e-mail pas encore vérifié
        self.vieillir_codes()
        self.demander(services.demander_reinitialisation, identifiant='677112233')
        code = self.dernier_code()

        # Un mot de passe trop faible ne coûte pas d'essai.
        with self.assertRaises(ValidationError) as contexte:
            services.reinitialiser_mot_de_passe(identifiant='677112233', code=code, nouveau_mot_de_passe='123')
        self.assertIn('nouveau_mot_de_passe', self.codes_erreur(contexte))
        self.assertEqual(CodeEmail.objects.order_by('-date_creation').first().nombre_essais, 0)

        services.reinitialiser_mot_de_passe(identifiant='677112233', code=code, nouveau_mot_de_passe='Nouveau-2027!')
        utilisateur.refresh_from_db()
        self.assertTrue(utilisateur.email_verifie)
        self.assertTrue(utilisateur.check_password('Nouveau-2027!'))
        self.assertFalse(utilisateur.check_password(MOT_DE_PASSE))

    def test_changer_mot_de_passe(self):
        utilisateur = self.creer_verifie()
        with self.assertRaises(ValidationError) as contexte:
            services.changer_mot_de_passe(utilisateur, ancien_mot_de_passe='Faux', nouveau_mot_de_passe='Nouveau-2027!')
        self.assertEqual(self.codes_erreur(contexte), {'ancien_mot_de_passe': ['mot_de_passe_incorrect']})
        services.changer_mot_de_passe(utilisateur, ancien_mot_de_passe=MOT_DE_PASSE, nouveau_mot_de_passe='Nouveau-2027!')
        self.assertTrue(Utilisateur.objects.get().check_password('Nouveau-2027!'))


class ProfilTests(OutilsComptes):
    def test_nom_et_prenom_suivis_par_la_fiche_moi_meme(self):
        utilisateur = self.creer_verifie()
        services.modifier_profil(utilisateur, prenom=' Awa Marie ', nom='Ngo Bassa')
        fiche = Beneficiaire.objects.get(compte=utilisateur)
        self.assertEqual((fiche.prenom, fiche.nom), ('Awa Marie', 'Ngo Bassa'))

    def test_changer_de_telephone_demande_le_mot_de_passe(self):
        utilisateur = self.creer_verifie()
        with self.assertRaises(ValidationError) as contexte:
            services.modifier_profil(utilisateur, telephone='690000001')
        self.assertEqual(self.codes_erreur(contexte), {'mot_de_passe': ['mot_de_passe_requis']})
        self.assertEqual(Utilisateur.objects.get().telephone, '+237677112233')

        services.modifier_profil(utilisateur, telephone='+237 6 90 00 00 01', mot_de_passe=MOT_DE_PASSE)
        self.assertEqual(Utilisateur.objects.get().telephone, '+237690000001')
        self.assertEqual(Beneficiaire.objects.get(compte=utilisateur).telephone, '+237690000001')

    def test_telephone_deja_pris(self):
        self.creer_verifie(telephone='690000001', email='autre@exemple.cm')
        utilisateur = self.creer_verifie()
        with self.assertRaises(ValidationError) as contexte:
            services.modifier_profil(utilisateur, telephone='690000001', mot_de_passe=MOT_DE_PASSE)
        self.assertEqual(self.codes_erreur(contexte), {'telephone': ['unique']})


class ProchesTests(OutilsComptes):
    def test_ajouter_lister_modifier(self):
        awa = self.creer_verifie()
        rose = services.ajouter_proche(awa, prenom='Rose', nom='Ngo', relation='parent', telephone='+237 6 99 00 00 01')
        self.assertEqual(rose.telephone, '+237699000001')
        liens = list(selectors.liens_proches(awa))
        self.assertEqual([(l.beneficiaire.prenom, l.relation) for l in liens], [('Awa', 'moi_meme'), ('Rose', 'parent')])

        services.modifier_proche(awa, rose.pk, prenom='Mama Rose', date_naissance=date(1950, 3, 1), relation='autre')
        rose.refresh_from_db()
        self.assertEqual((rose.prenom, rose.date_naissance), ('Mama Rose', date(1950, 3, 1)))
        self.assertEqual(LienAidant.objects.get(beneficiaire=rose).relation, 'autre')

    def test_relation_moi_meme_refusee_pour_un_proche(self):
        awa = self.creer_verifie()
        with self.assertRaises(ValidationError) as contexte:
            services.ajouter_proche(awa, prenom='Rose', nom='Ngo', relation='moi_meme')
        self.assertEqual(self.codes_erreur(contexte), {'relation': ['relation_invalide']})

    def test_un_aidant_ne_touche_pas_aux_proches_d_un_autre(self):
        awa = self.creer_verifie()
        paul = self.creer_verifie(telephone='690000002', email='paul@exemple.cm', prenom='Paul')
        rose = services.ajouter_proche(awa, prenom='Rose', nom='Ngo', relation='parent')
        with self.assertRaises(LienAidant.DoesNotExist):
            services.modifier_proche(paul, rose.pk, prenom='Pirate')
        with self.assertRaises(LienAidant.DoesNotExist):
            services.retirer_proche(paul, rose.pk)

    def test_fiche_moi_meme_non_retirable(self):
        awa = self.creer_verifie()
        with self.assertRaises(LienAidant.DoesNotExist):
            services.retirer_proche(awa, Beneficiaire.objects.get(compte=awa).pk)

    def test_retirer_un_proche_sans_commande_supprime_la_fiche(self):
        awa = self.creer_verifie()
        rose = services.ajouter_proche(awa, prenom='Rose', nom='Ngo', relation='parent')
        services.retirer_proche(awa, rose.pk)
        self.assertFalse(Beneficiaire.objects.filter(pk=rose.pk).exists())

    def test_retirer_un_proche_avec_commande_garde_la_fiche(self):
        from geo.models import Adresse, Quartier
        from ordres.models import Commande

        awa = self.creer_verifie()
        rose = services.ajouter_proche(awa, prenom='Rose', nom='Ngo', relation='parent')
        adresse = Adresse.objects.create(
            beneficiaire=rose,
            quartier=Quartier.objects.get(nom='Akwa'),
            description='Rue 1',
            repere='Pharmacie',
            telephone_sur_place='+237699000001',
        )
        Commande.objects.create(
            compte=awa, beneficiaire=rose, adresse=adresse, date_soin=date(2027, 1, 5),
            heure_debut=time(8, 30), frais_deplacement=0, total=3000,
        )
        services.retirer_proche(awa, rose.pk)
        self.assertTrue(Beneficiaire.objects.filter(pk=rose.pk).exists())
        self.assertFalse(LienAidant.objects.filter(beneficiaire=rose).exists())
        self.assertEqual([l.relation for l in selectors.liens_proches(awa)], ['moi_meme'])


class ConsentementsTests(OutilsComptes):
    def test_retirer_puis_redonner_donnees_sante(self):
        awa = self.creer_verifie()
        services.retirer_consentement(awa, Consentement.Type.DONNEES_SANTE)
        self.assertFalse(selectors.a_consenti(awa, Consentement.Type.DONNEES_SANTE))
        services.donner_consentement(awa, Consentement.Type.DONNEES_SANTE)
        self.assertTrue(selectors.a_consenti(awa, Consentement.Type.DONNEES_SANTE))
        # Historique complet : accord à l'inscription, retrait, nouvel accord.
        self.assertEqual(
            list(awa.consentements.filter(type='donnees_sante').order_by('date', 'pk').values_list('accorde', flat=True)),
            [True, False, True],
        )

    def test_choix_repete_sans_nouvelle_ligne(self):
        awa = self.creer_verifie()
        services.donner_consentement(awa, Consentement.Type.DONNEES_SANTE)
        services.retirer_consentement(awa, Consentement.Type.DONNEES_SANTE)
        services.retirer_consentement(awa, Consentement.Type.DONNEES_SANTE)
        self.assertEqual(awa.consentements.filter(type='donnees_sante').count(), 2)

    def test_cgu_non_retirables(self):
        awa = self.creer_verifie()
        with self.assertRaises(ValidationError) as contexte:
            services.retirer_consentement(awa, Consentement.Type.CGU)
        self.assertEqual(self.codes_erreur(contexte), ['consentement_non_retirable'])
