"""Permissions partagées par les apps."""

from rest_framework.permissions import BasePermission

from comptes.models import Utilisateur

ROLES_GESTION = (Utilisateur.Role.COORDINATRICE, Utilisateur.Role.ADMINISTRATEUR)


class EstCoordination(BasePermission):
    """Back-office : réservé aux coordinatrices et aux administrateurs."""

    message = "Vous n'avez pas accès à cette action."

    def has_permission(self, request, view):
        utilisateur = request.user
        return bool(utilisateur and utilisateur.is_authenticated and utilisateur.role in ROLES_GESTION)
