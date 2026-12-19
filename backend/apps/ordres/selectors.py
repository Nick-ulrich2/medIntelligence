"""Lectures de ordres, utilisées par l'API et par les autres apps."""

from django.db.models import Prefetch, Q, Sum
from django.db.models.functions import Coalesce

from ordres.models import METIERS_COMPETENTS, Commande, HistoriqueStatut, Soignant


def _commandes():
    return Commande.objects.select_related('beneficiaire', 'adresse__quartier', 'soignant').prefetch_related(
        'lignes', 'paiements'
    )


def commandes_du_compte(compte, periode=None):
    """Commandes passées par ce compte.

    `periode` : « a_venir » (pas encore terminées ni annulées, de la plus proche à la plus
    lointaine), « passees » (terminées ou annulées, de la plus récente à la plus ancienne),
    ou None pour toutes.
    """
    commandes = _commandes().filter(compte=compte)
    if periode == 'a_venir':
        return commandes.exclude(statut__in=Commande.STATUTS_FINAUX).order_by('date_soin', 'heure_debut', 'pk')
    if periode == 'passees':
        return commandes.filter(statut__in=Commande.STATUTS_FINAUX).order_by('-date_soin', '-heure_debut', '-pk')
    return commandes.order_by('-date_soin', '-heure_debut', '-pk')


def commande_du_compte(compte, commande_id):
    """Une commande de ce compte, avec son historique. Lève Commande.DoesNotExist sinon."""
    return (
        _commandes()
        .prefetch_related(Prefetch('historique', queryset=HistoriqueStatut.objects.order_by('date', 'pk')))
        .get(compte=compte, pk=commande_id)
    )


def premiere_ligne(commande):
    """Le soin commandé (une seule ligne par commande en V1a)."""
    lignes = list(commande.lignes.all())
    return lignes[0] if lignes else None


def soignant_occupe(soignant, date_soin, heure_debut, sauf_commande=None):
    """Vrai si le soignant a déjà une commande non annulée sur ce créneau."""
    commandes = Commande.objects.filter(soignant=soignant, date_soin=date_soin, heure_debut=heure_debut).exclude(
        statut=Commande.Statut.ANNULEE
    )
    if sauf_commande is not None:
        commandes = commandes.exclude(pk=sauf_commande.pk)
    return commandes.exists()


def commande_en_double(beneficiaire, soin, date_soin, heure_debut, sauf_commande=None):
    """Vrai si ce bénéficiaire a déjà une commande non annulée de ce soin sur ce créneau."""
    commandes = Commande.objects.filter(
        beneficiaire=beneficiaire, lignes__soin=soin, date_soin=date_soin, heure_debut=heure_debut
    ).exclude(statut=Commande.Statut.ANNULEE)
    if sauf_commande is not None:
        commandes = commandes.exclude(pk=sauf_commande.pk)
    return commandes.exists()


# --- Back-office ----------------------------------------------------------------------------


def commandes_gestion(*, statuts=None, date=None, date_min=None, date_max=None, urgente=None,
                      sans_soignant=False, recherche=''):
    """Toutes les commandes, pour la coordination : les urgentes d'abord, puis par date et créneau."""
    commandes = _commandes().select_related('compte')
    if statuts:
        commandes = commandes.filter(statut__in=statuts)
    if date:
        commandes = commandes.filter(date_soin=date)
    if date_min:
        commandes = commandes.filter(date_soin__gte=date_min)
    if date_max:
        commandes = commandes.filter(date_soin__lte=date_max)
    if urgente is not None:
        commandes = commandes.filter(urgente=urgente)
    if sans_soignant:
        commandes = commandes.filter(soignant__isnull=True).exclude(statut__in=Commande.STATUTS_FINAUX)
    recherche = (recherche or '').strip()
    if recherche:
        commandes = commandes.filter(
            Q(reference__icontains=recherche)
            | Q(compte__prenom__icontains=recherche)
            | Q(compte__nom__icontains=recherche)
            | Q(compte__telephone__icontains=recherche)
            | Q(compte__email__icontains=recherche)
            | Q(beneficiaire__prenom__icontains=recherche)
            | Q(beneficiaire__nom__icontains=recherche)
            | Q(beneficiaire__telephone__icontains=recherche)
        ).distinct()
    return commandes.order_by('-urgente', 'date_soin', 'heure_debut', 'pk')


def commande_gestion(commande_id):
    """Une commande avec son historique (et ses auteurs). Lève Commande.DoesNotExist sinon."""
    return (
        _commandes()
        .select_related('compte', 'annulee_par')
        .prefetch_related(
            Prefetch('historique', queryset=HistoriqueStatut.objects.select_related('auteur').order_by('date', 'pk'))
        )
        .get(pk=commande_id)
    )


def visites_a_venir(soignant):
    """Commandes encore à faire par ce soignant."""
    return Commande.objects.filter(
        soignant=soignant, statut__in=(Commande.Statut.SOIGNANT_AFFECTE, Commande.Statut.EN_COURS)
    )


def soignants(actif=None):
    soignants = Soignant.objects.order_by('prenom', 'nom', 'pk')
    return soignants if actif is None else soignants.filter(actif=actif)


def soignants_pour(commande):
    """Soignants actifs, compétents pour le soin et libres sur le créneau de la commande."""
    ligne = premiere_ligne(commande)
    occupes = (
        Commande.objects.filter(date_soin=commande.date_soin, heure_debut=commande.heure_debut)
        .exclude(statut=Commande.Statut.ANNULEE)
        .exclude(pk=commande.pk)
        .exclude(soignant__isnull=True)
        .values('soignant_id')
    )
    return soignants(actif=True).filter(metier__in=METIERS_COMPETENTS[ligne.soin.intervenant]).exclude(pk__in=occupes)


def tableau_de_bord(aujourd_hui, debut_mois, fin_mois):
    """Chiffres du jour et du mois pour la coordination (US-133). `fin_mois` est exclue.

    Chiffre d'affaires du mois : paiements reçus dans le mois (Mobile Money réussis, paiements
    à la visite encaissés, y compris ceux remboursés depuis), moins les remboursements du mois.
    """
    from devis.models import DemandeDevis
    from paiements.models import Paiement

    actives = Commande.objects.exclude(statut__in=Commande.STATUTS_FINAUX)
    Statut = Paiement.Statut
    recus_mobile = Paiement.objects.filter(
        date_paiement__gte=debut_mois, date_paiement__lt=fin_mois,
        statut__in=(Statut.REUSSI, Statut.REMBOURSE),
    ).exclude(moyen=Paiement.Moyen.A_LA_VISITE)
    recus_visite = Paiement.objects.filter(
        moyen=Paiement.Moyen.A_LA_VISITE, date_encaissement__gte=debut_mois, date_encaissement__lt=fin_mois,
        statut__in=(Statut.ENCAISSE, Statut.REMBOURSE),
    )
    rembourses = Paiement.objects.filter(
        statut=Statut.REMBOURSE, date_remboursement__gte=debut_mois, date_remboursement__lt=fin_mois
    )
    a_encaisser = Paiement.objects.filter(statut=Statut.A_ENCAISSER).exclude(
        commande__statut=Commande.Statut.ANNULEE
    )

    def somme(queryset, champ):
        return queryset.aggregate(total=Coalesce(Sum(champ), 0))['total']

    encaisse = somme(recus_mobile, 'montant') + somme(recus_visite, 'montant')
    rembourse = somme(rembourses, 'montant_rembourse')
    return {
        'commandes_du_jour': Commande.objects.filter(date_soin=aujourd_hui).exclude(
            statut=Commande.Statut.ANNULEE
        ).count(),
        'urgentes': actives.filter(urgente=True).count(),
        'en_attente_de_paiement': actives.filter(statut=Commande.Statut.NOUVELLE).count(),
        'sans_soignant': actives.filter(statut=Commande.Statut.CONFIRMEE).count(),
        'paiements_a_encaisser': {'nombre': a_encaisser.count(), 'montant': somme(a_encaisser, 'montant')},
        'devis_nouveaux': DemandeDevis.objects.filter(statut=DemandeDevis.Statut.NOUVELLE).count(),
        'mois': {
            'encaisse': encaisse,
            'rembourse': rembourse,
            'chiffre_affaires': encaisse - rembourse,
            'commissions': somme(recus_mobile, 'commission'),
            'commandes_terminees': Commande.objects.filter(
                statut=Commande.Statut.TERMINEE, date_soin__gte=debut_mois.date(), date_soin__lt=fin_mois.date()
            ).count(),
        },
    }
