# Déploiement local et publication

## Serveur embarqué

Le projet embarque désormais un petit serveur Python :

- il sert le kiosque sur `/`
- il sert le back-office sur `/admin/`
- il expose le contenu sur `/api/content`
- il réécrit `content/content.json` et `kiosk/content.json` lors d'une publication

## Démarrage rapide

```bash
cd /Users/M.WAFIK/Documents/musé/cartel-app
./start.sh
```

Le port local par défaut est `8095`.

## Docker local

```bash
cd /Users/M.WAFIK/Documents/musé/cartel-app
docker compose up --build
```

## Vérifications utiles

- `GET /api/health`
- `GET /api/content`
- `PUT /api/content`
- ouverture du kiosque sur `http://localhost:8095/`
- ouverture du back-office sur `http://localhost:8095/admin/`
