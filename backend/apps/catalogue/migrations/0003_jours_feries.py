"""Jours fériés du Cameroun, de Noël 2026 à fin 2027.

Seuls les jours à date fixe et ceux qui se calculent (Vendredi saint, Ascension) sont ajoutés.
Les fêtes musulmanes (Aïd el-Fitr, Aïd el-Kébir), dont la date est annoncée chaque année,
sont saisies par l'administrateur dans l'admin, comme les années suivantes.
"""

from datetime import date

from django.db import migrations

JOURS_FERIES = [
    (date(2026, 12, 25), 'Noël'),
    (date(2027, 1, 1), 'Nouvel An'),
    (date(2027, 2, 11), 'Fête de la jeunesse'),
    (date(2027, 3, 26), 'Vendredi saint'),
    (date(2027, 5, 1), 'Fête du travail'),
    (date(2027, 5, 6), 'Ascension'),
    (date(2027, 5, 20), 'Fête nationale'),
    (date(2027, 8, 15), 'Assomption'),
    (date(2027, 12, 25), 'Noël'),
]


def ajouter_jours_feries(apps, schema_editor):
    JourFerie = apps.get_model('catalogue', 'JourFerie')
    for jour, nom in JOURS_FERIES:
        JourFerie.objects.get_or_create(date=jour, defaults={'nom': nom})


def retirer_jours_feries(apps, schema_editor):
    JourFerie = apps.get_model('catalogue', 'JourFerie')
    JourFerie.objects.filter(date__in=[jour for jour, _ in JOURS_FERIES]).delete()


class Migration(migrations.Migration):
    dependencies = [
        ('catalogue', '0002_catalogue_initial'),
    ]

    operations = [
        migrations.RunPython(ajouter_jours_feries, retirer_jours_feries),
    ]
