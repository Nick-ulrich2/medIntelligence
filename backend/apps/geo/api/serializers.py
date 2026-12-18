from django.contrib.gis.geos import Point
from django.utils.translation import gettext_lazy as _
from rest_framework import serializers

from geo.models import Adresse, Quartier


class QuartierSerializer(serializers.ModelSerializer):
    class Meta:
        model = Quartier
        fields = ('id', 'nom', 'desservi', 'frais_deplacement')
        read_only_fields = fields


class AdresseSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    beneficiaire = serializers.IntegerField(source='beneficiaire_id')
    libelle = serializers.CharField()
    quartier = serializers.IntegerField(source='quartier_id', allow_null=True)
    nom_quartier = serializers.CharField()
    zone_desservie = serializers.SerializerMethodField()
    description = serializers.CharField()
    repere = serializers.CharField()
    instructions_acces = serializers.CharField()
    latitude = serializers.SerializerMethodField()
    longitude = serializers.SerializerMethodField()
    lien_localisation = serializers.CharField()
    telephone_sur_place = serializers.CharField()

    def get_zone_desservie(self, adresse) -> bool:
        return bool(adresse.quartier_id and adresse.quartier.desservi)

    def get_latitude(self, adresse) -> float | None:
        return adresse.position.y if adresse.position else None

    def get_longitude(self, adresse) -> float | None:
        return adresse.position.x if adresse.position else None


class AdresseEntreeSerializer(serializers.Serializer):
    libelle = serializers.CharField(max_length=50, required=False, allow_blank=True)
    quartier = serializers.PrimaryKeyRelatedField(queryset=Quartier.objects.all())
    description = serializers.CharField(max_length=255)
    repere = serializers.CharField(max_length=255)
    instructions_acces = serializers.CharField(max_length=255, required=False, allow_blank=True)
    latitude = serializers.FloatField(min_value=-90, max_value=90, required=False, allow_null=True)
    longitude = serializers.FloatField(min_value=-180, max_value=180, required=False, allow_null=True)
    lien_localisation = serializers.URLField(max_length=500, required=False, allow_blank=True)
    telephone_sur_place = serializers.CharField(max_length=30)

    def validate(self, donnees):
        """Latitude et longitude vont ensemble : elles deviennent le champ `position`."""
        if 'latitude' in donnees or 'longitude' in donnees:
            latitude = donnees.pop('latitude', None)
            longitude = donnees.pop('longitude', None)
            if (latitude is None) != (longitude is None):
                raise serializers.ValidationError(
                    {'position': _('Donnez la latitude et la longitude ensemble.')}, code='position_incomplete'
                )
            donnees['position'] = None if latitude is None else Point(longitude, latitude, srid=4326)
        return donnees
