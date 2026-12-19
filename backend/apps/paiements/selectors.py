"""Lectures de paiements, utilisées par l'API et par les autres apps."""

from django.db.models import Q

from paiements.models import EvenementPaiement, Paiement


def paiements_du_compte(compte):
    """Tentatives de paiement des commandes passées par ce compte, les plus récentes d'abord."""
    return (
        Paiement.objects.filter(commande__compte=compte)
        .select_related('commande')
        .order_by('-date_creation', '-pk')
    )


def paiement_du_compte(compte, reference):
    """Lève Paiement.DoesNotExist si la tentative n'existe pas ou n'est pas à ce compte."""
    return paiements_du_compte(compte).get(reference=reference)


def paiement_actuel(paiements):
    """Parmi les tentatives d'une commande (déjà chargées), celle à montrer au patient :
    la tentative valable s'il y en a une, sinon la plus récente."""
    paiements = sorted(paiements, key=lambda p: (p.date_creation, p.pk), reverse=True)
    for paiement in paiements:
        if paiement.statut in Paiement.STATUTS_VALABLES or paiement.statut == Paiement.Statut.REMBOURSE:
            return paiement
    return paiements[0] if paiements else None


def tentative_en_attente(commande):
    return commande.paiements.filter(statut=Paiement.Statut.EN_ATTENTE).order_by('-date_creation').first()


def a_un_paiement_valable(commande, sauf=None):
    paiements = commande.paiements.filter(statut__in=Paiement.STATUTS_VALABLES)
    if sauf is not None:
        paiements = paiements.exclude(pk=sauf.pk)
    return paiements.exists()


# --- Back-office ----------------------------------------------------------------------------


def paiements_gestion(*, statuts=None, moyen=None, recherche=''):
    """Toutes les tentatives, les plus récentes d'abord."""
    paiements = Paiement.objects.select_related('commande__compte', 'encaisse_par', 'rembourse_par')
    if statuts:
        paiements = paiements.filter(statut__in=statuts)
    if moyen:
        paiements = paiements.filter(moyen=moyen)
    recherche = (recherche or '').strip()
    if recherche:
        paiements = paiements.filter(
            Q(commande__reference__icontains=recherche)
            | Q(numero_payeur__icontains=recherche)
            | Q(reference_fournisseur__icontains=recherche)
            | Q(commande__compte__nom__icontains=recherche)
            | Q(commande__compte__telephone__icontains=recherche)
        )
    return paiements.order_by('-date_creation', '-pk')


def evenements_gestion(*, a_verifier=True):
    """Notifications de l'agrégateur. `a_verifier` : seulement celles en erreur ou non traitées."""
    evenements = EvenementPaiement.objects.select_related('paiement__commande').order_by('-date_reception', '-pk')
    if a_verifier:
        evenements = evenements.filter(Q(traite=False) | ~Q(erreur=''))
    return evenements
