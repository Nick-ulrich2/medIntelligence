# Serializers DRF de l'app.
"""Les serializers d'entrée vérifient seulement la forme des données (types, champs présents).
Les règles métier sont dans comptes/services.py."""

from rest_framework import serializers

from comptes.models import Consentement, LienAidant, Utilisateur


class UtilisateurSerializer(serializers.ModelSerializer):
    class Meta:
        model = Utilisateur
        fields = ('id', 'telephone', 'email', 'prenom', 'nom', 'role', 'email_verifie')
        read_only_fields = fields


class ProcheSerializer(serializers.Serializer):
    """Un bénéficiaire de l'aidant, vu à travers son lien (relation)."""

    id = serializers.IntegerField(source='beneficiaire.id', read_only=True)
    prenom = serializers.CharField(source='beneficiaire.prenom', read_only=True)
    nom = serializers.CharField(source='beneficiaire.nom', read_only=True)
    date_naissance = serializers.DateField(source='beneficiaire.date_naissance', read_only=True)
    telephone = serializers.CharField(source='beneficiaire.telephone', read_only=True)
    relation = serializers.ChoiceField(choices=LienAidant.Relation.choices, read_only=True)
    est_moi_meme = serializers.SerializerMethodField()

    def get_est_moi_meme(self, lien) -> bool:
        return lien.relation == LienAidant.Relation.MOI_MEME


class ConsentementSerializer(serializers.Serializer):
    type = serializers.ChoiceField(choices=Consentement.Type.choices, read_only=True)
    accorde = serializers.BooleanField(read_only=True)
    version_texte = serializers.CharField(read_only=True, allow_null=True)
    date = serializers.DateTimeField(read_only=True, allow_null=True)


# --- Entrées ----------------------------------------------------------------------------------


class InscriptionSerializer(serializers.Serializer):
    telephone = serializers.CharField(max_length=30)
    email = serializers.CharField(max_length=254)
    prenom = serializers.CharField(max_length=150)
    nom = serializers.CharField(max_length=150)
    mot_de_passe = serializers.CharField(write_only=True, trim_whitespace=False, max_length=128)
    accepte_cgu = serializers.BooleanField()
    accepte_donnees_sante = serializers.BooleanField()


class IdentifiantSerializer(serializers.Serializer):
    identifiant = serializers.CharField(max_length=254, help_text='Téléphone ou adresse e-mail.')


class CodeSerializer(IdentifiantSerializer):
    code = serializers.CharField(max_length=10)


class ConnexionSerializer(IdentifiantSerializer):
    mot_de_passe = serializers.CharField(write_only=True, trim_whitespace=False, max_length=128)


class ReinitialisationSerializer(CodeSerializer):
    nouveau_mot_de_passe = serializers.CharField(write_only=True, trim_whitespace=False, max_length=128)


class ChangementMotDePasseSerializer(serializers.Serializer):
    ancien_mot_de_passe = serializers.CharField(write_only=True, trim_whitespace=False, max_length=128)
    nouveau_mot_de_passe = serializers.CharField(write_only=True, trim_whitespace=False, max_length=128)


class ProfilSerializer(serializers.Serializer):
    prenom = serializers.CharField(max_length=150, required=False)
    nom = serializers.CharField(max_length=150, required=False)
    telephone = serializers.CharField(max_length=30, required=False)
    mot_de_passe = serializers.CharField(
        write_only=True,
        trim_whitespace=False,
        max_length=128,
        required=False,
        help_text='Obligatoire pour changer de numéro de téléphone.',
    )


class ProcheEntreeSerializer(serializers.Serializer):
    prenom = serializers.CharField(max_length=150)
    nom = serializers.CharField(max_length=150)
    relation = serializers.ChoiceField(
        choices=[c for c in LienAidant.Relation.choices if c[0] != LienAidant.Relation.MOI_MEME]
    )
    date_naissance = serializers.DateField(required=False, allow_null=True)
    telephone = serializers.CharField(max_length=30, required=False, allow_blank=True)


class MessageSerializer(serializers.Serializer):
    message = serializers.CharField()


class ConnexionReponseSerializer(serializers.Serializer):
    acces = serializers.CharField(help_text="Jeton d'accès (15 min). Le jeton de renouvellement est dans un cookie.")
    utilisateur = UtilisateurSerializer()


class AccesSerializer(serializers.Serializer):
    acces = serializers.CharField()
