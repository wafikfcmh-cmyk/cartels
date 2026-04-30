# Cartel interactif — Musée de la Pêche Maritime

Refonte locale de l’application `cartel-app` autour de deux surfaces :

- un **kiosque visiteur responsive**
- un **back-office curatoriel**

Le contenu initial a été reconstruit à partir des quatre fiches `.docx` présentes dans :

`data/fichesespcespourtesterlapplicationdegestiondescart`

## Architecture

```text
cartel-app/
├── admin/                 Back-office
├── content/               Contenu publié
├── data/                  Fiches source + note d'analyse
├── kiosk/                 Application visiteur
├── server/server.py       Serveur local + API JSON
├── Dockerfile
├── docker-compose.yml
└── start.sh
```

## Lancer en local

### Option 1 — Python

```bash
cd /Users/M.WAFIK/Documents/musé/cartel-app
./start.sh
```

### Option 2 — Docker

```bash
cd /Users/M.WAFIK/Documents/musé/cartel-app
docker compose up --build
```

## URLs

- Kiosque : [http://localhost:8095/](http://localhost:8095/)
- Back-office : [http://localhost:8095/admin/](http://localhost:8095/admin/)

Mot de passe par défaut :

```text
cartel-admin
```

## Publication

- `Enregistrer brouillon` garde les modifications dans le navigateur.
- `Publier sur le kiosque` envoie le contenu vers `content/content.json` via l’API locale.
- `Exporter` télécharge une copie du JSON éditorial.

## Sources documentaires intégrées

- Murène méditerranéenne
- Congre d'Europe
- Mérou brun
- Triton noueux

Une synthèse de l’analyse est disponible dans :

[`data/ANALYSE_FICHES.md`](/Users/M.WAFIK/Documents/musé/cartel-app/data/ANALYSE_FICHES.md)
