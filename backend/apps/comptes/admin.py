from django.contrib import admin

from comptes.models import Utilisateur, Beneficiaire, LienAidant, Consentement, CodeEmail

admin.site.register(Utilisateur)
admin.site.register(Beneficiaire)
admin.site.register(LienAidant)
admin.site.register(Consentement)
admin.site.register(CodeEmail)
