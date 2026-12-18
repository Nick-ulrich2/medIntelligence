"""Lectures du catalogue, utilisées par l'API et par les autres apps."""

from django.db.models import Exists, OuterRef, Prefetch

from catalogue.models import CategorieSoin, JourFerie, Soin


def soins_visibles():
    """Soins que le patient peut voir et commander : le soin et sa catégorie sont visibles."""
    return Soin.objects.filter(visible=True, categorie__visible=True).select_related('categorie')


def categories_visibles():
    """Catégories visibles qui contiennent au moins un soin visible, avec leurs soins visibles
    (attribut `soins_visibles`), dans l'ordre d'affichage."""
    soins = Soin.objects.filter(visible=True).order_by('ordre', 'nom')
    return (
        CategorieSoin.objects.filter(visible=True)
        .filter(Exists(Soin.objects.filter(categorie=OuterRef('pk'), visible=True)))
        .prefetch_related(Prefetch('soins', queryset=soins, to_attr='soins_visibles'))
    )


def soin_visible(slug):
    """Soin visible par son slug. Lève Soin.DoesNotExist s'il n'existe pas ou s'il est masqué."""
    return soins_visibles().get(slug=slug)


def est_dimanche_ou_ferie(jour):
    return jour.weekday() == 6 or JourFerie.objects.filter(date=jour).exists()
