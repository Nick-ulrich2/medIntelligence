# Configuration réalisée

J'ai réalisé les étapes suivantes :

1. J'ai initialisé le projet Django avec [manage.py](backend/manage.py) et la configuration principale dans [config/settings.py](backend/config/settings.py).
2. J'ai déclaré les applications `core`, `comptes`, `geo`, `catalogue`, `ordres`, `paiements`, `quotes` et `notifications` dans [config/settings.py](backend/config/settings.py#L43-L54).
3. J'ai activé GeoDjango avec `django.contrib.gis` dans [config/settings.py](backend/config/settings.py#L43-L47).
4. J'ai remplacé SQLite par PostgreSQL + PostGIS dans [config/settings.py](backend/config/settings.py#L88-L99).
5. J'ai ajouté le chargement des variables d'environnement depuis `.env` dans [config/settings.py](backend/config/settings.py#L17-L23).
6. J'ai déplacé la clé secrète, le mode debug et les hôtes autorisés dans les variables d'environnement dans [config/settings.py](backend/config/settings.py#L25-L40).
7. J'ai ajouté les variables nécessaires dans [.env.example](backend/.env.example#L1-L8), sans y mettre de secret réel.
8. J'ai protégé les fichiers locaux sensibles et SQLite avec [.gitignore](.gitignore#L1-L3).
9. J'ai ajouté et figé les dépendances Python nécessaires dans [requirements.txt](backend/requirements.txt#L1-L3).
10. J'ai ajouté les routes principales de chaque application dans [config/urls.py](backend/config/urls.py#L17-L30).
11. J'ai créé un fichier `urls.py` par application avec un nom d'espace dédié, par exemple [apps/core/urls.py](backend/apps/core/urls.py#L1-L9).
12. J'ai ajouté les vues JSON temporaires de vérification, par exemple [apps/core/views.py](backend/apps/core/views.py#L1-L5).
13. J'ai créé l'extension PostGIS dans la base PostgreSQL `medintelligence`.
14. J'ai exécuté les migrations Django et vérifié qu'il n'y avait plus de migration en attente.
15. J'ai vérifié la configuration avec `manage.py check` sans erreur.

j'ai un probleme ici, vu que postgreSQL est dans ma machine est ce que les infos de la base de donnees seront partagees entre nos deux machines pendant l'implementation du projet ?
## Pour installer le projet sur une autre machine

1. Installer Python, PostgreSQL et l'extension système PostGIS.
2. Créer la base PostgreSQL `medintelligence`, l'utilisateur associé et activer l'extension `postgis`.
3. Créer un environnement virtuel et installer [requirements.txt](backend/requirements.txt#L1-L3) :

   python -m venv .venv
   .venv/bin/python -m pip install -r backend/requirements.txt
   

4. Copier [.env.example](backend/.env.example#L1-L8) vers `backend/.env` et remplacer les valeurs `change-me`.
5. Appliquer les migrations :

   .venv/bin/python backend/manage.py migrate
   

6. Vérifier le projet :

   .venv/bin/python backend/manage.py check

## Ce qui reste à faire

Les modèles métier sont encore à définir dans les applications. Les fichiers `models.py` sont actuellement des squelettes, par exemple [apps/comptes/models.py](backend/apps/comptes/models.py#L1-L3). Il reste donc à concevoir les comptes, la géolocalisation, le catalogue, les commandes, les devis, les paiements et les notifications, puis à créer leurs migrations.
