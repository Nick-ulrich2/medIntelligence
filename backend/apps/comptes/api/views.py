"""API des comptes (EP-01). Chaque vue vérifie la forme des données, appelle un service de
comptes/services.py et renvoie la réponse. Les erreurs suivent le format unique de core/api/erreurs.py."""

from django.utils.translation import gettext_lazy as _
from drf_spectacular.utils import extend_schema
from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from comptes import selectors, services
from comptes.api import jetons, limitation
from comptes.api.serializers import (
    AccesSerializer,
    ChangementMotDePasseSerializer,
    CodeSerializer,
    ConnexionReponseSerializer,
    ConnexionSerializer,
    ConsentementSerializer,
    IdentifiantSerializer,
    InscriptionSerializer,
    MessageSerializer,
    ProcheEntreeSerializer,
    ProcheSerializer,
    ProfilSerializer,
    ReinitialisationSerializer,
    UtilisateurSerializer,
)
from comptes.models import Consentement

MESSAGE_CODE_ENVOYE = _('Si ce compte existe, un code vient d\'être envoyé par e-mail.')


def _donnees(serializer_class, request, **options):
    serializer = serializer_class(data=request.data, **options)
    serializer.is_valid(raise_exception=True)
    return serializer.validated_data


def _message(texte, statut=status.HTTP_200_OK):
    return Response({'message': str(texte)}, status=statut)


class VueSansConnexion(APIView):
    """Route accessible sans être connecté. Un jeton d'accès expiré envoyé par erreur est ignoré,
    et une session expirée répond bien « 401 » (et non « 403 »)."""

    authentication_classes = []
    permission_classes = [AllowAny]

    def get_authenticate_header(self, request):
        return 'Bearer realm="api"'


class VuePublique(VueSansConnexion):
    """Route accessible sans être connecté, limitée par adresse IP."""

    throttle_classes = [ScopedRateThrottle]


# --- Inscription et vérification ------------------------------------------------------------


class InscriptionVue(VuePublique):
    throttle_scope = 'inscription'

    @extend_schema(request=InscriptionSerializer, responses={201: MessageSerializer}, tags=['Comptes'])
    def post(self, request):
        services.inscrire(**_donnees(InscriptionSerializer, request))
        return _message(
            _('Compte créé. Saisissez le code reçu par e-mail pour le vérifier.'), status.HTTP_201_CREATED
        )


class VerificationVue(VuePublique):
    throttle_scope = 'codes'

    @extend_schema(request=CodeSerializer, responses={200: ConnexionReponseSerializer}, tags=['Comptes'])
    def post(self, request):
        utilisateur = services.verifier_email(**_donnees(CodeSerializer, request))
        return jetons.reponse_connexion(utilisateur)


class RenvoiCodeVerificationVue(VuePublique):
    throttle_scope = 'codes'

    @extend_schema(request=IdentifiantSerializer, responses={200: MessageSerializer}, tags=['Comptes'])
    def post(self, request):
        services.renvoyer_code_verification(**_donnees(IdentifiantSerializer, request))
        return _message(MESSAGE_CODE_ENVOYE)


# --- Connexion et jetons --------------------------------------------------------------------


class ConnexionVue(VuePublique):
    throttle_scope = 'connexion'

    @extend_schema(request=ConnexionSerializer, responses={200: ConnexionReponseSerializer}, tags=['Comptes'])
    def post(self, request):
        donnees = _donnees(ConnexionSerializer, request)
        limitation.verifier(donnees['identifiant'])
        try:
            utilisateur = services.authentifier(**donnees)
        except Exception as erreur:
            if getattr(erreur, 'code', None) == 'identifiants_invalides':
                limitation.noter_echec(donnees['identifiant'])
            raise
        limitation.effacer(donnees['identifiant'])
        return jetons.reponse_connexion(utilisateur)


class DemandeCodeConnexionVue(VuePublique):
    throttle_scope = 'codes'

    @extend_schema(request=IdentifiantSerializer, responses={200: MessageSerializer}, tags=['Comptes'])
    def post(self, request):
        services.demander_code_connexion(**_donnees(IdentifiantSerializer, request))
        return _message(MESSAGE_CODE_ENVOYE)


class ConnexionParCodeVue(VuePublique):
    throttle_scope = 'codes'

    @extend_schema(request=CodeSerializer, responses={200: ConnexionReponseSerializer}, tags=['Comptes'])
    def post(self, request):
        utilisateur = services.connecter_par_code(**_donnees(CodeSerializer, request))
        return jetons.reponse_connexion(utilisateur)


class RenouvellementJetonVue(VueSansConnexion):
    """Le jeton de renouvellement est lu dans le cookie : aucun corps à envoyer."""

    @extend_schema(request=None, responses={200: AccesSerializer}, tags=['Comptes'])
    def post(self, request):
        return jetons.renouveler(request)


class DeconnexionVue(VueSansConnexion):

    @extend_schema(request=None, responses={204: None}, tags=['Comptes'])
    def post(self, request):
        jetons.revoquer(jetons.jeton_du_cookie(request))
        response = Response(status=status.HTTP_204_NO_CONTENT)
        jetons.effacer_cookie(response)
        return response


# --- Mot de passe ---------------------------------------------------------------------------


class MotDePasseOublieVue(VuePublique):
    throttle_scope = 'codes'

    @extend_schema(request=IdentifiantSerializer, responses={200: MessageSerializer}, tags=['Comptes'])
    def post(self, request):
        services.demander_reinitialisation(**_donnees(IdentifiantSerializer, request))
        return _message(MESSAGE_CODE_ENVOYE)


class ReinitialisationVue(VuePublique):
    throttle_scope = 'codes'

    @extend_schema(request=ReinitialisationSerializer, responses={200: ConnexionReponseSerializer}, tags=['Comptes'])
    def post(self, request):
        utilisateur = services.reinitialiser_mot_de_passe(**_donnees(ReinitialisationSerializer, request))
        # Tous les appareils sont déconnectés, puis celui-ci est reconnecté.
        jetons.deconnecter_partout(utilisateur)
        limitation.effacer(utilisateur.telephone)
        return jetons.reponse_connexion(utilisateur)


class ChangementMotDePasseVue(APIView):
    @extend_schema(
        request=ChangementMotDePasseSerializer, responses={200: ConnexionReponseSerializer}, tags=['Comptes']
    )
    def post(self, request):
        services.changer_mot_de_passe(request.user, **_donnees(ChangementMotDePasseSerializer, request))
        jetons.deconnecter_partout(request.user)
        return jetons.reponse_connexion(request.user)


# --- Profil ---------------------------------------------------------------------------------


class ProfilVue(APIView):
    @extend_schema(responses={200: UtilisateurSerializer}, tags=['Comptes'])
    def get(self, request):
        return Response(UtilisateurSerializer(request.user).data)

    @extend_schema(request=ProfilSerializer, responses={200: UtilisateurSerializer}, tags=['Comptes'])
    def patch(self, request):
        utilisateur = services.modifier_profil(request.user, **_donnees(ProfilSerializer, request))
        return Response(UtilisateurSerializer(utilisateur).data)


# --- Proches --------------------------------------------------------------------------------


class ProchesVue(APIView):
    @extend_schema(responses={200: ProcheSerializer(many=True)}, tags=['Proches'])
    def get(self, request):
        return Response(ProcheSerializer(selectors.liens_proches(request.user), many=True).data)

    @extend_schema(request=ProcheEntreeSerializer, responses={201: ProcheSerializer}, tags=['Proches'])
    def post(self, request):
        proche = services.ajouter_proche(request.user, **_donnees(ProcheEntreeSerializer, request))
        lien = selectors.liens_proches(request.user).get(beneficiaire=proche)
        return Response(ProcheSerializer(lien).data, status=status.HTTP_201_CREATED)


class ProcheVue(APIView):
    @extend_schema(request=ProcheEntreeSerializer, responses={200: ProcheSerializer}, tags=['Proches'])
    def patch(self, request, pk):
        donnees = _donnees(ProcheEntreeSerializer, request, partial=True)
        services.modifier_proche(request.user, pk, **donnees)
        return Response(ProcheSerializer(selectors.lien_proche(request.user, pk)).data)

    @extend_schema(responses={204: None}, tags=['Proches'])
    def delete(self, request, pk):
        services.retirer_proche(request.user, pk)
        return Response(status=status.HTTP_204_NO_CONTENT)


# --- Consentement aux données de santé ------------------------------------------------------


class ConsentementDonneesSanteVue(APIView):
    TYPE = Consentement.Type.DONNEES_SANTE

    def _etat(self, request):
        dernier = selectors.dernier_consentement(request.user, self.TYPE)
        return Response(
            ConsentementSerializer(
                {
                    'type': self.TYPE,
                    'accorde': bool(dernier and dernier.accorde),
                    'version_texte': dernier.version_texte if dernier else None,
                    'date': dernier.date if dernier else None,
                }
            ).data
        )

    @extend_schema(responses={200: ConsentementSerializer}, tags=['Consentements'])
    def get(self, request):
        return self._etat(request)

    @extend_schema(request=None, responses={200: ConsentementSerializer}, tags=['Consentements'])
    def post(self, request):
        services.donner_consentement(request.user, self.TYPE)
        return self._etat(request)

    @extend_schema(responses={200: ConsentementSerializer}, tags=['Consentements'])
    def delete(self, request):
        services.retirer_consentement(request.user, self.TYPE)
        return self._etat(request)
