from django.contrib import admin
from django.contrib.auth.admin import UserAdmin
from django.contrib.auth.forms import AdminUserCreationForm, UserChangeForm
from django.utils.translation import gettext_lazy as _

from comptes.models import Utilisateur, Beneficiaire, LienAidant, Consentement, CodeEmail


class FormulaireCreationUtilisateur(AdminUserCreationForm):
    """Création d'un compte dans l'admin : le mot de passe est haché, jamais stocké en clair."""

    class Meta:
        model = Utilisateur
        fields = ('telephone', 'email', 'prenom', 'nom', 'role')


class FormulaireModificationUtilisateur(UserChangeForm):
    """Modification d'un compte : le mot de passe n'est pas affiché, seulement un lien pour le changer."""

    class Meta:
        model = Utilisateur
        fields = '__all__'


@admin.register(Utilisateur)
class UtilisateurAdmin(UserAdmin):
    form = FormulaireModificationUtilisateur
    add_form = FormulaireCreationUtilisateur
    fieldsets = (
        (None, {'fields': ('telephone', 'password')}),
        (_('Informations personnelles'), {'fields': ('prenom', 'nom', 'email', 'email_verifie')}),
        (
            _('Rôle et permissions'),
            {'fields': ('role', 'is_active', 'is_staff', 'is_superuser', 'groups', 'user_permissions')},
        ),
        (_('Dates'), {'fields': ('last_login', 'date_inscription')}),
    )
    add_fieldsets = (
        (
            None,
            {
                'classes': ('wide',),
                'fields': (
                    'telephone',
                    'email',
                    'prenom',
                    'nom',
                    'role',
                    'usable_password',
                    'password1',
                    'password2',
                ),
            },
        ),
    )
    list_display = ('telephone', 'prenom', 'nom', 'email', 'role', 'is_active')
    list_filter = ('role', 'is_active', 'is_staff', 'email_verifie')
    search_fields = ('telephone', 'prenom', 'nom', 'email')
    ordering = ('nom', 'prenom')
    readonly_fields = ('last_login', 'date_inscription')


admin.site.register(Beneficiaire)
admin.site.register(LienAidant)
admin.site.register(Consentement)
admin.site.register(CodeEmail)
