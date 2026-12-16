"""Limitation des essais de connexion : 5 échecs par identifiant en 15 minutes, puis attente.

Le compteur est gardé dans le cache (PostgreSQL en V1a, Valkey plus tard). Il compte les échecs,
pas les requêtes : un patient qui se connecte normalement n'est jamais bloqué.
"""

import hashlib
import time

from django.core.cache import cache
from rest_framework.exceptions import Throttled

from comptes import selectors

ECHECS_MAX = 5
FENETRE_SECONDES = 15 * 60


def _cle(identifiant):
    utilisateur = selectors.utilisateur_par_identifiant(identifiant)
    # Un même compte a la même clé, qu'on saisisse son téléphone ou son e-mail.
    base = f'compte:{utilisateur.pk}' if utilisateur else f'saisie:{(identifiant or "").strip().lower()}'
    return 'connexion_echecs:' + hashlib.sha256(base.encode()).hexdigest()


def verifier(identifiant):
    """Lève Throttled si l'identifiant a déjà échoué 5 fois dans les 15 dernières minutes."""
    echecs = cache.get(_cle(identifiant))
    if echecs and echecs['nombre'] >= ECHECS_MAX:
        attente = max(1, int(echecs['debut'] + FENETRE_SECONDES - time.time()))
        raise Throttled(wait=attente)


def noter_echec(identifiant):
    cle = _cle(identifiant)
    maintenant = time.time()
    echecs = cache.get(cle) or {'nombre': 0, 'debut': maintenant}
    echecs['nombre'] += 1
    restant = max(1, int(echecs['debut'] + FENETRE_SECONDES - maintenant))
    cache.set(cle, echecs, timeout=restant)


def effacer(identifiant):
    cache.delete(_cle(identifiant))
