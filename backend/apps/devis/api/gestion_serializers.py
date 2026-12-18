"""Serializers du back-office des devis (coordination)."""

from rest_framework import serializers

from devis.api.serializers import DemandeDevisEntreeSerializer
from devis.models import DemandeDevis


def _choix(code, libelle):
    return {'code': code, 'libelle': str(libelle)} if code else None


class DemandeDevisSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    reference = serializers.CharField()
    type = serializers.SerializerMethodField()
    canal = serializers.SerializerMethodField()
    statut = serializers.SerializerMethodField()
    organisation = serializers.CharField()
    nom_contact = serializers.CharField()
    telephone = serializers.CharField()
    email = serializers.EmailField()
    lieu = serializers.CharField(source='nom_lieu')
    hors_liste = serializers.BooleanField(source='est_hors_liste')
    date_debut = serializers.DateField(allow_null=True)
    montant_devis = serializers.IntegerField(allow_null=True)
    date_envoi_devis = serializers.DateTimeField(allow_null=True)
    date_creation = serializers.DateTimeField()

    def get_type(self, demande) -> dict:
        return _choix(demande.type, demande.get_type_display())

    def get_canal(self, demande) -> dict:
        return _choix(demande.canal, demande.get_canal_display())

    def get_statut(self, demande) -> dict:
        return _choix(demande.statut, demande.get_statut_display())


class HistoriqueDevisSerializer(serializers.Serializer):
    ancien_statut = serializers.CharField()
    statut = serializers.CharField(source='nouveau_statut')
    libelle = serializers.CharField(source='get_nouveau_statut_display')
    commentaire = serializers.CharField()
    date = serializers.DateTimeField()
    auteur = serializers.SerializerMethodField(help_text='Vide pour une demande venue du formulaire public.')

    def get_auteur(self, historique) -> dict | None:
        auteur = historique.auteur
        if auteur is None:
            return None
        return {'id': auteur.pk, 'nom': f'{auteur.prenom} {auteur.nom}'.strip() or str(auteur)}


class DemandeDevisDetailSerializer(DemandeDevisSerializer):
    fonction_contact = serializers.CharField()
    quartier = serializers.IntegerField(source='quartier_id', allow_null=True)
    adresse_lieu = serializers.CharField()
    date_fin = serializers.DateField(allow_null=True)
    heure_debut = serializers.TimeField(allow_null=True, format='%H:%M')
    heure_fin = serializers.TimeField(allow_null=True, format='%H:%M')
    type_evenement = serializers.SerializerMethodField()
    type_evenement_precise = serializers.CharField()
    nombre_participants = serializers.IntegerField(allow_null=True)
    nombre_employes = serializers.IntegerField(allow_null=True)
    secteur = serializers.SerializerMethodField()
    secteur_precise = serializers.CharField()
    besoin = serializers.CharField()
    motif_perte = serializers.SerializerMethodField()
    commentaire_perte = serializers.CharField()
    compte = serializers.IntegerField(source='compte_id', allow_null=True)
    historique = HistoriqueDevisSerializer(many=True)

    def get_type_evenement(self, demande) -> dict | None:
        return _choix(demande.type_evenement, demande.get_type_evenement_display())

    def get_secteur(self, demande) -> dict | None:
        return _choix(demande.secteur, demande.get_secteur_display())

    def get_motif_perte(self, demande) -> dict | None:
        return _choix(demande.motif_perte, demande.get_motif_perte_display())


class PageDemandesSerializer(serializers.Serializer):
    count = serializers.IntegerField()
    next = serializers.URLField(allow_null=True)
    previous = serializers.URLField(allow_null=True)
    results = DemandeDevisSerializer(many=True)


class SaisieDemandeSerializer(DemandeDevisEntreeSerializer):
    """Demande reçue par téléphone ou WhatsApp, saisie par la coordinatrice."""

    canal = serializers.ChoiceField(
        choices=[c for c in DemandeDevis.Canal.choices if c[0] != DemandeDevis.Canal.SITE]
    )
    site_web = None


class EnvoiDevisSerializer(serializers.Serializer):
    montant = serializers.IntegerField(min_value=1, help_text='En FCFA.')


class PerteSerializer(serializers.Serializer):
    motif = serializers.ChoiceField(choices=DemandeDevis.MotifPerte.choices)
    commentaire = serializers.CharField(max_length=255, required=False, allow_blank=True)
