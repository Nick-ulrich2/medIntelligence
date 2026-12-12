"""Les 30 quartiers de Douala de la liste du document CODEX.

Ils sont tous « non desservi », sans frais de déplacement : l'administrateur coche ceux
qui sont desservis et fixe leurs frais dans l'admin (US-122).
"""

from django.db import migrations

QUARTIERS = [
    'Akwa',
    'Akwa Nord',
    'Bali',
    'Bassa',
    'Bépanda',
    'Bessengue',
    'Bonabéri',
    'Bonadibong',
    'Bonamoussadi',
    'Bonanjo',
    'Bonapriso',
    'Brazzaville',
    'Cité des Palmiers',
    'Cité Sic',
    'Deïdo',
    'Japoma',
    'Kotto',
    'Logbaba',
    'Logbessou',
    'Logpom',
    'Makèpè (Missoké)',
    'Mboppi',
    'New Bell',
    'Ndogbong',
    'Ndokotti',
    'Ndogpassi',
    'Nkongmondo',
    'Nyalla',
    'PK 8 – PK 14',
    'Yassa',
]


def ajouter_quartiers(apps, schema_editor):
    Quartier = apps.get_model('geo', 'Quartier')
    for nom in QUARTIERS:
        Quartier.objects.get_or_create(nom=nom, defaults={'desservi': False, 'frais_deplacement': 0})


def retirer_quartiers(apps, schema_editor):
    Quartier = apps.get_model('geo', 'Quartier')
    Quartier.objects.filter(nom__in=QUARTIERS).delete()


class Migration(migrations.Migration):
    dependencies = [
        ('geo', '0001_initial'),
    ]

    operations = [
        migrations.RunPython(ajouter_quartiers, retirer_quartiers),
    ]
