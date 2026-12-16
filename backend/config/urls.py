"""
URL configuration for config project.

The `urlpatterns` list routes URLs to views. For more information please see:
    https://docs.djangoproject.com/en/6.1/topics/http/urls/
Examples:
Function views
    1. Add an import:  from my_app import views
    2. Add a URL to urlpatterns:  path('', views.home, name='home')
Class-based views
    1. Add an import:  from other_app.views import Home
    2. Add a URL to urlpatterns:  path('', Home.as_view(), name='home')
Including another URLconf
    1. Import the include() function: from django.urls import include, path
    2. Add a URL to urlpatterns:  path('blog/', include('blog.urls'))
"""
from django.contrib import admin
from django.urls import include, path
from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView

urlpatterns = [
    path('admin/', admin.site.urls),
    # API, version 1. Le site React est servi sur le même domaine (montage A).
    path('api/v1/schema/', SpectacularAPIView.as_view(), name='schema'),
    path('api/v1/docs/', SpectacularSwaggerView.as_view(url_name='schema'), name='docs'),
    path('api/v1/core/', include('core.api.urls')),
    path('api/v1/comptes/', include('comptes.api.urls')),
    path('api/v1/geo/', include('geo.api.urls')),
    path('api/v1/catalogue/', include('catalogue.api.urls')),
    path('api/v1/ordres/', include('ordres.api.urls')),
    path('api/v1/paiements/', include('paiements.api.urls')),
    path('api/v1/devis/', include('devis.api.urls')),
    path('api/v1/notifications/', include('notifications.api.urls')),
]
