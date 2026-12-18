from rest_framework import serializers

from catalogue import selectors
from catalogue.tarification import tranche_du_creneau
from geo.models import Quartier


class IntervenantSerializer(serializers.Serializer):
    code = serializers.CharField(source='intervenant')
    libelle = serializers.CharField(source='get_intervenant_display')


class DureeSerializer(serializers.Serializer):
    min = serializers.IntegerField(source='duree_min', help_text='En minutes.')
    max = serializers.IntegerField(source='duree_max', allow_null=True, help_text='En minutes ; vide si la durée est fixe.')
    texte = serializers.CharField(source='duree_affichee', help_text='Ex. « 15 – 20 min ».')


class SoinSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    nom = serializers.CharField()
    slug = serializers.SlugField()
    description = serializers.CharField()
    intervenant = IntervenantSerializer(source='*')
    duree = DureeSerializer(source='*')
    prix = serializers.IntegerField(help_text='En FCFA, par passage, sans majoration ni frais de déplacement.')
    precision_tarif = serializers.CharField()
    sur_ordonnance = serializers.BooleanField()
    nombre_visites = serializers.IntegerField()
    est_forfait = serializers.BooleanField()


class SoinDetailSerializer(SoinSerializer):
    categorie = serializers.SerializerMethodField()

    def get_categorie(self, soin) -> dict:
        return {'id': soin.categorie_id, 'nom': soin.categorie.nom}


class CategorieSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    nom = serializers.CharField()
    soins = SoinSerializer(source='soins_visibles', many=True)


class CreneauSerializer(serializers.Serializer):
    heure_debut = serializers.TimeField(format='%H:%M')
    libelle = serializers.CharField()
    tranche = serializers.SerializerMethodField()

    def get_tranche(self, creneau) -> str:
        return tranche_du_creneau(creneau['heure_debut']).value


class EstimationEntreeSerializer(serializers.Serializer):
    soin = serializers.PrimaryKeyRelatedField(queryset=selectors.soins_visibles())
    quartier = serializers.PrimaryKeyRelatedField(queryset=Quartier.objects.all())
    date = serializers.DateField()
    heure_debut = serializers.TimeField(help_text='Début du créneau, ex. « 18:30 ».')


class EstimationSerializer(serializers.Serializer):
    prix_soin = serializers.IntegerField()
    taux_majoration = serializers.IntegerField(help_text='En pourcentage.')
    montant_majoration = serializers.IntegerField()
    frais_deplacement = serializers.IntegerField()
    total = serializers.IntegerField()
