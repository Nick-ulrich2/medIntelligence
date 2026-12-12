"""Catalogue de départ tiré du document CODEX : 10 catégories et 56 soins.

- Prix : le bas de chaque fourchette indicative du document, en FCFA.
- Tous les soins sont masqués : l'administrateur valide les prix avant de les afficher.
- La téléconsultation et le conseil infirmier par téléphone ne sont pas repris.
- Les gardes-malades n'ont pas de majoration horaire (seulement dimanche et jours fériés).
"""

from django.db import migrations
from django.utils.text import slugify

INFIRMIER = 'infirmier'
AIDE_SOIGNANT = 'aide_soignant'
KINESITHERAPEUTE = 'kinesitherapeute'
MEDECIN = 'medecin'
SAGE_FEMME = 'sage_femme'

ANALYSES_A_PART = 'Analyses facturées à part'
MATERIEL_A_PART = 'Matériel facturé à part'
VACCIN_EN_PLUS = 'Prix du vaccin en plus'


def soin(nom, description, intervenant, duree_min, duree_max, prix, *, ordonnance=False,
         precision='', majoration_horaire=True, visites=1):
    return {
        'nom': nom,
        'description': description,
        'intervenant': intervenant,
        'duree_min': duree_min,
        'duree_max': duree_max,
        'prix': prix,
        'sur_ordonnance': ordonnance,
        'precision_tarif': precision,
        'majoration_horaire_applicable': majoration_horaire,
        'nombre_visites': visites,
    }


# (catégorie, [soins]) dans l'ordre d'affichage. Durées en minutes.
CATALOGUE = [
    ('Soins infirmiers courants', [
        soin('Prise des constantes',
             "Mesure de la tension, du pouls, de la température, de la respiration et du taux d'oxygène "
             "pour surveiller l'état de santé.",
             INFIRMIER, 15, 20, 3000),
        soin('Injection intramusculaire (IM)',
             "Injection d'un médicament dans le muscle (fesse ou cuisse) sur ordonnance.",
             INFIRMIER, 10, 15, 2000, ordonnance=True),
        soin('Injection sous-cutanée',
             'Injection sous la peau (ex. insuline, anticoagulant), sur ordonnance.',
             INFIRMIER, 10, 15, 2000, ordonnance=True),
        soin('Injection intraveineuse directe (IVD)',
             "Injection d'un médicament directement dans la veine, sur ordonnance.",
             INFIRMIER, 15, 20, 3000, ordonnance=True),
        soin('Pose de perfusion et surveillance',
             "Mise en place d'une perfusion (sérum, médicaments) avec surveillance pendant le passage.",
             INFIRMIER, 45, 90, 8000, ordonnance=True),
        soin('Changement de poche ou retrait de perfusion',
             "Remplacement d'une poche de perfusion ou retrait du cathéter en fin de traitement.",
             INFIRMIER, 15, 20, 3000, ordonnance=True),
        soin('Prélèvement de sang à domicile',
             'Prise de sang à la maison, puis transmission au laboratoire partenaire (analyses facturées à part).',
             INFIRMIER, 15, 20, 5000, ordonnance=True, precision=ANALYSES_A_PART),
        soin('Glycémie capillaire',
             'Mesure rapide du sucre dans le sang avec une piqûre au bout du doigt.',
             INFIRMIER, 10, None, 2000),
        soin('Test rapide de paludisme (TDR)',
             'Test rapide pour savoir si la fièvre est due au paludisme.',
             INFIRMIER, 15, 20, 3000),
        soin('Nébulisation (aérosol)',
             "Administration d'un médicament respiratoire par masque, utile en cas d'asthme ou de toux sévère.",
             INFIRMIER, 20, 30, 3000),
        soin('Oxygénothérapie : installation et surveillance',
             "Installation de l'oxygène et surveillance de la respiration (matériel facturé à part).",
             INFIRMIER, 30, 60, 5000, ordonnance=True, precision=MATERIEL_A_PART),
        soin('Aspiration des sécrétions',
             "Dégagement des voies respiratoires d'un patient qui n'arrive pas à tousser ou cracher seul.",
             INFIRMIER, 15, 20, 4000),
        soin('Électrocardiogramme (ECG) à domicile',
             "Enregistrement de l'activité du cœur, interprété ensuite par le médecin référent.",
             INFIRMIER, 20, 30, 10000, ordonnance=True),
        soin('Vaccination à domicile (administration)',
             "Vaccin administré à la maison, pour l'enfant ou l'adulte (prix du vaccin en plus).",
             INFIRMIER, 15, 20, 3000, ordonnance=True, precision=VACCIN_EN_PLUS),
    ]),
    ('Pansements et soins de plaies', [
        soin('Pansement simple',
             "Nettoyage et protection d'une petite plaie propre.",
             INFIRMIER, 15, 20, 3000),
        soin('Pansement complexe',
             "Soin d'une plaie importante ou difficile : brûlure, plaie du diabétique, plaie infectée.",
             INFIRMIER, 30, 45, 7000),
        soin('Soins de plaie post-opératoire',
             'Surveillance et nettoyage de la cicatrice après une opération.',
             INFIRMIER, 20, 40, 5000),
        soin("Soins d'escarres",
             "Traitement des plaies dues à un long alitement, avec conseils pour éviter qu'elles reviennent.",
             INFIRMIER, 30, 45, 7000),
        soin("Ablation de fils ou d'agrafes",
             "Retrait des fils ou agrafes d'une cicatrice, sur ordonnance.",
             INFIRMIER, 15, 20, 5000, ordonnance=True),
        soin('Soins de stomie',
             'Changement de poche et soin de la peau autour de la stomie (matériel facturé à part).',
             INFIRMIER, 30, 45, 8000, precision=MATERIEL_A_PART),
    ]),
    ('Soins urinaires et digestifs', [
        soin('Pose de sonde urinaire',
             "Mise en place d'une sonde pour vider la vessie quand le patient n'y arrive pas.",
             INFIRMIER, 20, 30, 8000, ordonnance=True),
        soin('Entretien de sonde urinaire',
             'Vérification, nettoyage et changement du sac de la sonde.',
             INFIRMIER, 15, 20, 4000),
        soin('Lavement',
             "Nettoyage de l'intestin en cas de constipation sévère ou avant un examen.",
             INFIRMIER, 30, None, 5000),
        soin('Pose de sonde nasogastrique',
             "Petit tuyau passé par le nez jusqu'à l'estomac pour nourrir ou donner des médicaments.",
             INFIRMIER, 20, 30, 8000, ordonnance=True),
        soin('Alimentation par sonde',
             'Administration des repas liquides ou des médicaments par la sonde.',
             INFIRMIER, 20, 30, 4000),
    ]),
    ('Hygiène, confort et aide à la vie quotidienne', [
        soin('Toilette complète au lit',
             "Toilette complète d'un patient qui ne peut pas se lever, avec soins de la peau.",
             AIDE_SOIGNANT, 30, 45, 5000),
        soin('Aide à la toilette ou à la douche',
             'Accompagnement du patient qui peut se lever mais a besoin d\'aide pour se laver.',
             AIDE_SOIGNANT, 30, 45, 4000),
        soin('Soins de bouche',
             "Nettoyage de la bouche et des dents d'un patient alité.",
             AIDE_SOIGNANT, 15, None, 2000),
        soin('Prévention des escarres',
             'Changement de position, massages et installation confortable pour protéger la peau.',
             AIDE_SOIGNANT, 20, 30, 4000),
        soin('Aide au lever et à la marche',
             "Aide pour se lever, s'asseoir, marcher en sécurité et éviter les chutes.",
             AIDE_SOIGNANT, 20, 30, 3000),
        soin("Aide à l'habillage et aux repas",
             "Aide pour s'habiller et manger, avec surveillance de l'alimentation.",
             AIDE_SOIGNANT, 30, 45, 3000),
        soin('Garde-malade de jour (aide-soignant)',
             'Présence continue auprès du malade pendant la journée (8 à 12 h).',
             AIDE_SOIGNANT, 8 * 60, 12 * 60, 15000, majoration_horaire=False),
        soin('Garde-malade de nuit',
             'Présence continue et surveillance du malade pendant la nuit (12 h).',
             AIDE_SOIGNANT, 12 * 60, None, 15000, majoration_horaire=False),
        soin('Garde-malade 24 h',
             'Présence continue jour et nuit, avec relais de personnel.',
             AIDE_SOIGNANT, 24 * 60, None, 30000, majoration_horaire=False),
    ]),
    ('Mère et nouveau-né', [
        soin('Suivi de grossesse à domicile',
             'Contrôle de la tension, du poids, du ventre et des conseils pour une grossesse sereine.',
             SAGE_FEMME, 30, 45, 7000),
        soin('Visite post-natale (maman)',
             "Contrôle de la santé de la maman après l'accouchement : saignements, cicatrice, moral.",
             SAGE_FEMME, 45, 60, 10000),
        soin('Soins du nouveau-né',
             'Bain, soin du cordon ombilical, pesée et conseils aux parents.',
             SAGE_FEMME, 30, 45, 5000),
        soin("Aide et conseils à l'allaitement",
             'Accompagnement pour bien mettre le bébé au sein et résoudre les difficultés.',
             SAGE_FEMME, 30, 45, 5000),
        soin('Soins post-césarienne',
             'Surveillance et pansement de la cicatrice, aide pour les premiers mouvements.',
             SAGE_FEMME, 30, 45, 5000),
    ]),
    ('Suivi des maladies chroniques et des personnes âgées', [
        soin('Suivi du diabète',
             "Glycémie, injection d'insuline si besoin, contrôle des pieds et conseils d'alimentation.",
             INFIRMIER, 30, 45, 5000),
        soin("Suivi de l'hypertension",
             'Contrôle régulier de la tension et rappel des conseils et du traitement.',
             INFIRMIER, 20, 30, 3000),
        soin('Suivi après AVC ou alitement prolongé',
             'Surveillance, mobilisation, prévention des complications et soutien de la famille.',
             INFIRMIER, 45, 60, 8000),
        soin('Bilan de santé de la personne âgée',
             'Évaluation complète : tension, mémoire, mobilité, nutrition, sécurité à la maison.',
             MEDECIN, 45, 60, 10000),
        soin('Soins palliatifs et accompagnement',
             'Soulagement de la douleur et soutien du malade en fin de vie et de ses proches.',
             INFIRMIER, 45, 90, 10000, ordonnance=True),
        soin('Séance de rééducation (kinésithérapie)',
             'Exercices pour retrouver la force et la mobilité (avec kinésithérapeute partenaire).',
             KINESITHERAPEUTE, 45, None, 10000),
    ]),
    ("Soins de l'enfant", [
        soin("Surveillance d'un enfant fiévreux",
             'Contrôle de la fièvre, hydratation et conseils aux parents sur les signes de danger.',
             INFIRMIER, 20, 30, 4000),
        soin('Pesée et suivi de croissance',
             "Poids, taille et conseils sur l'alimentation et le développement de l'enfant.",
             INFIRMIER, 20, 30, 3000),
    ]),
    ('Consultations et avis à distance', [
        soin('Consultation médicale à domicile',
             'Visite du médecin référent chez le patient, avec examen et ordonnance.',
             MEDECIN, 30, 45, 15000),
    ]),
    ('Prévention, dépistage et éducation à la santé', [
        soin('Test de grossesse',
             "Test rapide d'urine ou de sang, avec conseils.",
             INFIRMIER, 10, 15, 2000),
        soin('Dépistage rapide VIH (avec conseil)',
             'Test rapide confidentiel avec explication avant et après le résultat.',
             INFIRMIER, 20, 30, 3000),
        soin('Dépistage rapide hépatite B',
             'Test rapide pour savoir si la personne est atteinte ou protégée.',
             INFIRMIER, 20, 30, 5000),
        soin('Conseil en planning familial',
             'Information sur les méthodes pour espacer les naissances et éviter les grossesses non désirées.',
             SAGE_FEMME, 30, None, 3000),
        soin('Éducation thérapeutique et conseils nutritionnels',
             "Explications simples sur la maladie, le traitement et l'alimentation adaptée.",
             INFIRMIER, 30, 45, 5000),
    ]),
    # Forfaits : le prix couvre toutes les visites ; la durée est celle d'une visite.
    ('Forfaits de suivi', [
        soin('Forfait suivi hebdomadaire',
             'Une visite par semaine : constantes, conseils, suivi du traitement (4 visites par mois).',
             INFIRMIER, 30, 45, 20000, visites=4),
        soin('Forfait suivi post-opératoire (7 jours)',
             'Une visite par jour pendant 7 jours : pansement, constantes, injections si besoin.',
             INFIRMIER, 20, 40, 30000, visites=7),
        soin('Forfait mère et bébé (post-natal)',
             "Visites après l'accouchement : soins de maman, soins du bébé, allaitement.",
             SAGE_FEMME, 45, 60, 25000, visites=3),
    ]),
]


def ajouter_catalogue(apps, schema_editor):
    CategorieSoin = apps.get_model('catalogue', 'CategorieSoin')
    Soin = apps.get_model('catalogue', 'Soin')
    for ordre_categorie, (nom_categorie, soins) in enumerate(CATALOGUE, start=1):
        categorie, _ = CategorieSoin.objects.get_or_create(nom=nom_categorie, defaults={'ordre': ordre_categorie})
        for ordre_soin, donnees in enumerate(soins, start=1):
            # Le modèle historique n'appelle pas Soin.save() : le slug est calculé ici.
            Soin.objects.get_or_create(
                nom=donnees['nom'],
                defaults={
                    **donnees,
                    'categorie': categorie,
                    'slug': slugify(donnees['nom']),
                    'ordre': ordre_soin,
                    'visible': False,
                },
            )


def retirer_catalogue(apps, schema_editor):
    CategorieSoin = apps.get_model('catalogue', 'CategorieSoin')
    Soin = apps.get_model('catalogue', 'Soin')
    Soin.objects.filter(nom__in=[s['nom'] for _, soins in CATALOGUE for s in soins]).delete()
    CategorieSoin.objects.filter(nom__in=[nom for nom, _ in CATALOGUE]).delete()


class Migration(migrations.Migration):
    dependencies = [
        ('catalogue', '0001_initial'),
    ]

    operations = [
        migrations.RunPython(ajouter_catalogue, retirer_catalogue),
    ]
