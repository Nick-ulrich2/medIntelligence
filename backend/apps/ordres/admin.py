from django.contrib import admin

from ordres.models import Soignant, Commande, LigneCommande, HistoriqueStatut

admin.site.register(Soignant)
admin.site.register(Commande)
admin.site.register(LigneCommande)
admin.site.register(HistoriqueStatut)

