from django.contrib import admin

from paiements.models import Paiement, EvenementPaiement

admin.site.register(Paiement)
admin.site.register(EvenementPaiement)

