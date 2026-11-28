# Capture Produits — application locale de traitement d'images

Application web **100 % locale** (aucun cloud, aucune connexion internet à l'usage) pour photographier
des produits depuis un téléphone, nettoyer l'image et l'enregistrer dans un dossier du serveur.

Le flux complet, tel qu'il a été demandé :

```
Photo (téléphone) → recadrage → code produit → détourage (auto ou zone)
   → fond (blanc / noir / transparent) → texte incrusté (couleur, position)
   → format (PNG / JPEG / WebP) → écriture dans le dossier choisi
```

---

## 1. Ce dont tu as besoin

| Élément | Version |
|---|---|
| Node.js | ≥ 20 (testé avec 22.20) |
| npm | ≥ 10 |
| Un serveur local (PC fixe ou portable) | Windows, macOS ou Linux |
| Un téléphone | sur le **même réseau Wi-Fi** que le serveur |

Aucune base de données, aucun Docker : les métadonnées sont dans des fichiers JSON et les images
sur le disque.

---

## 2. Installation (une seule fois, avec internet)

```bash
npm install                 # installe client + serveur (workspaces npm)
npm run models:fetch        # télécharge le modèle de détourage (167 Mo) une seule fois
cp server/.env.sample server/.env     # prêt à l'emploi (images dans server/output)
```

> Le dossier de destination par défaut est `server/output`. Mets le tien quand tu veux :
> `OUTPUT_DIR=D:\Photos\Produits` dans `server/.env`.

> `npm run models:fetch` accepte des arguments : `silueta` (42 Mo), `u2netp` (4 Mo),
> `isnet-general-use` (170 Mo), ou `--all`.
> Après cette étape, **plus aucune connexion internet n'est nécessaire**.

---

## 3. Démarrer et se connecter depuis le téléphone

### Mode « utilisation réelle » (recommandé)

```bash
npm run build      # compile le serveur et l'application React
npm start          # démarre tout sur un seul port (3310 par défaut)
```

Le serveur affiche au démarrage les adresses à ouvrir :

```
Local      : http://localhost:3310
Téléphone  : http://192.168.1.24:3310
```

Tu peux aussi lancer `npm run lan:info` à tout moment pour retrouver ces adresses.

Sur le téléphone : ouvre `http://<IP-du-serveur>:3310`, ajoute la page à l'écran d'accueil si tu
veux, et c'est prêt.

### Mode développement (avec rechargement à chaud)

```bash
npm run dev        # Vite sur :5173 + Express sur :3310 (proxy /api automatique)
```

### ⚠️ Le point important : caméra et HTTPS

Les navigateurs n'autorisent la **caméra live dans la page** que sur un « contexte sécurisé »
(HTTPS ou `localhost`). En HTTP simple sur le réseau local, la page propose donc deux modes :

| Mode dans l'app | Fonctionne en HTTP | Ce qu'il fait |
|---|---|---|
| **Appareil photo** | ✅ oui | Ouvre l'application photo native du téléphone (`<input capture>`), plein capteur |
| **Caméra live** | ❌ non (nécessite HTTPS) | Aperçu vidéo dans la page, avec bouton de prise de vue |

Pour activer la caméra live :

```bash
npm run cert       # certificat auto-signé (localhost + toutes les IP du réseau)
# puis dans server/.env : HTTPS_ENABLED=true
npm start
```

Le téléphone affichera un avertissement de certificat : accepte-le une fois
(« Avancé » → « Continuer »). Si l'IP du serveur change, régénère le certificat.

**Pare-feu Windows** : autorise le port 3310 sur le réseau privé, sinon le téléphone ne pourra pas
se connecter :

```powershell
New-NetFirewallRule -DisplayName "Capture Produits 3310" -Direction Inbound -LocalPort 3310 -Protocol TCP -Action Allow -Profile Private
```

---

## 4. Le flux d'utilisation dans l'application

1. **Prendre la photo** — onglet « Appareil photo » (natif) ou « Caméra live » si HTTPS.
2. **Recadrer** — cadre libre ou formats 1:1 / 4:3 / 3:4, zoom. Ce cadre devient l'image finale.
3. **Code produit** — champ avec autocomplétion des codes déjà utilisés ; le nom du produit est
   optionnel. Le code sert de nom de fichier.
4. **Détourage** — trois choix :
   - **Aucun** : la photo reste telle quelle.
   - **Auto** : le modèle détecte le produit sur toute l'image.
   - **Zone** : tu encadres le produit au doigt ; le modèle ne travaille que dans cette zone
     (utile quand le fond est chargé ou qu'il y a plusieurs objets), puis le résultat est replacé
     dans le cadre complet.
5. **Fond** — une fois détouré : **blanc**, **noir**, **transparent** (PNG/WebP) ou couleur
   personnalisée. Sans détourage, le choix « photo d'origine » s'applique.
6. **Texte** — texte libre multi-lignes (ex. `TAILLE : XL`), couleur, position (4 coins + centre),
   taille, et option pour incruster aussi le code produit. Un contour contrasté est ajouté
   automatiquement pour rester lisible sur fond blanc comme sur fond noir.
7. **Fichier** — format (PNG / JPEG / WebP), qualité, taille maximale (800 → 2000 px),
   option « cadre carré » (padding autour du produit).
8. **Enregistrer** — l'aperçu à l'écran **est** le fichier écrit (même rendu canvas), avec un
   bouton « Recadrer sur le produit » qui supprime automatiquement les marges transparentes.

Après l'enregistrement : « Nouvelle photo (même code) » pour enchaîner les variantes d'un même
produit, ou « Autre produit ».

L'onglet **Historique** liste les images archivées (vignette, code, dimensions, poids, date),
avec téléchargement et suppression. L'onglet **Réglages** affiche l'état du serveur : adresses
d'accès, dossier de destination, modèle de détourage, compteurs.

---

## 5. Où vont les fichiers

```
OUTPUT_DIR/
└── ART-1234.png
└── CHEMISE-BLEUE.jpg
```

- Nom : `CODE.ext` (`jpg`, `png` ou `webp` selon le format choisi).
- **Écrasement par code** : enregistrer deux fois le même code remplace l’image précédente.
- Aucun sous-dossier date n’est créé.

---

## 6. Configuration — `server/.env`

| Variable | Défaut | Rôle |
|---|---|---|
| `PORT` | `3310` | Port unique (API + application) |
| `HOST` | `0.0.0.0` | Écoute sur le réseau local |
| `OUTPUT_DIR` | `./output` | **Dossier de destination des images** — mets le tien, ex. `D:\Photos\Produits` |
| `OUTPUT_MAX_SIZE` | `1600` | Taille max du plus grand côté (px) |
| `BG_MODEL` | `u2net` | Modèle de détourage (voir §7) |
| `BG_MODEL_DIR` | `./models` | Dossier des fichiers `.onnx` |
| `BG_MAX_INPUT_SIZE` | `1600` | Résolution max envoyée au modèle |
| `BG_CACHE_ENABLED` | `true` | Réutilise un détourage déjà calculé |
| `DATA_DIR` | `./storage/data` | Dossier des JSON (historique, produits) |
| `UPLOAD_MAX_MB` | `30` | Taille max d'une photo envoyée |
| `HTTPS_ENABLED` | `false` | Active HTTPS (caméra live) |
| `HTTPS_KEY_PATH` / `HTTPS_CERT_PATH` | `../certs/…` | Certificat généré par `npm run cert` |
| `CORS_ORIGINS` | `localhost:5173,3310` | Origines autorisées (dev) |

`server/.env.local` (optionnel, prioritaire sur `.env`, non versionné) permet de tester un autre
dossier de sortie. Les variables réellement présentes dans l'environnement (shell, service) sont
toujours prioritaires sur les fichiers.

---

## 7. Modèles de détourage (hors-ligne)

| Modèle | Taille | Vitesse (CPU) | Qualité | À choisir si… |
|---|---|---|---|---|
| `u2net` *(défaut)* | 167 Mo | ~1,5–2,5 s | très bonne | usage normal |
| `silueta` | 42 Mo | ~1,5 s | bonne | serveur avec peu de RAM |
| `u2netp` | 4 Mo | ~0,5 s | correcte | machine très limitée, aperçu rapide |
| `isnet-general-use` | 170 Mo | ~3–5 s | la meilleure | produits fins/transparents, qualité maximale |

```bash
npm run models:fetch -- isnet-general-use   # télécharge le modèle
# puis BG_MODEL=isnet-general-use dans server/.env, et redémarre
```

Le modèle est chargé **une seule fois** au démarrage (préchauffage automatique) et les inférences
sont sérialisées pour ne pas saturer le CPU du serveur.

> Mémoire : si le serveur est très juste en RAM, `BG_MODEL=silueta` divise l'empreinte par ~4.
> Un message explicite s'affiche dans l'application si le chargement échoue par manque de mémoire.

---

## 8. API REST

Toutes les routes sont sous `/api` (le serveur sert aussi l'application React compilée).

| Méthode | URL | Rôle |
|---|---|---|
| `GET` | `/api/system/status` | État complet (dossier, modèle, compteurs, URLs d'accès) |
| `GET` | `/api/background/status` | État du modèle de détourage |
| `GET` | `/api/background/models` | Modèles présents sur le disque |
| `POST` | `/api/background/remove` | `multipart: image`, `zone?` → **PNG détouré** (alpha) |
| `POST` | `/api/images` | `multipart: image` (image finale) + `meta` JSON → `201` + enregistrement |
| `GET` | `/api/images?limit=&offset=&code=&q=` | Historique paginé |
| `GET` | `/api/images/:id` | Une fiche |
| `GET` | `/api/images/:id/file[?download=1]` | Le fichier (affichage ou téléchargement) |
| `DELETE` | `/api/images/:id[?deleteFile=0]` | Supprime la fiche (et le fichier) |
| `GET` | `/api/products?q=` | Codes produits (autocomplétion) |
| `GET` | `/api/products/:code` | Un produit + ses derniers réglages |
| `POST` | `/api/products` | Création/mise à jour `{ code, name }` |
| `DELETE` | `/api/system/bg-cache` | Vide le cache de détourage |

Exemple :

```bash
# Détourage automatique d'une photo
curl -X POST http://localhost:3310/api/background/remove -F "image=@photo.jpg" -o detoure.png

# Détourage d'une zone précise (x, y, largeur, hauteur en pixels de l'image envoyée)
curl -X POST http://localhost:3310/api/background/remove \
  -F "image=@photo.jpg" -F 'zone={"x":300,"y":100,"width":600,"height":600}' -o detoure.png
```

---

## 9. Organisation du code

```
Images-Appli/
├── package.json              workspaces npm : client + serveur, scripts racine
├── biome.json                lint + format (Biome 1.9.4)
├── bin/                      lanInfo.js (adresses LAN), clean.js
├── client/                   React 19 + Vite 6 + React Router 7 + TanStack Query 5
│   └── src/
│       ├── components/       layout/ capture/ editor/
│       ├── pages/            Capture/ History/ Settings/
│       ├── hooks/            useSystemStatus, useProducts, useHistory
│       ├── lib/              api.ts, imageProcessing.ts, textLayout.ts, queryClient.ts
│       ├── types/            types partagés (meta d'enregistrement, ImageRecord…)
│       └── main.tsx          routes + providers
└── server/                   Express 4 + TypeScript strict
    ├── models/               fichiers .onnx (non versionnés)
    ├── scripts/              fetchModels.ts, makeCert.ts
    ├── storage/data/         images.json, products.json
    ├── tmp/bg-cache/         cache des détourages
    ├── tests/                Jest + Supertest
    └── src/
        ├── app.ts            middlewares (helmet, CORS, statique, erreurs)
        ├── main.ts           démarrage HTTP/HTTPS + préchauffage du modèle
        ├── router.ts         déclaration des routes
        ├── modules/<feature>/ XxxActions.ts (HTTP) + XxxRepository.ts (données)
        ├── services/         backgroundModel.ts (ONNX), bgCache, outputStorage (sharp),
        │                     jsonStore, validation, logger
        └── config/env.ts     configuration validée par Zod
```

Le pattern de la méthodologie du monorepo est respecté : **route → action → repository**, TypeScript
strict, Biome pour lint/format, Jest + Supertest pour les tests.

### Détail technique du rendu

- Le **client** compose l'image finale sur un `<canvas>` (fond, produit, texte, cadre, redimensionnement,
  encodage). L'aperçu affiché et le fichier envoyé sont **le même blob** → ce que tu vois est ce qui est écrit.
- Le **serveur** ne fait que le travail lourd : inférence ONNX (détourage), normalisation finale
  (format, poids, taille max, suppression des métadonnées EXIF) et écriture disque.
- Le détourage est **caché** par empreinte (image + zone + modèle) dans `server/tmp/bg-cache` :
  changer le texte, la couleur ou le fond ne relance jamais le modèle.

---

## 10. Scripts npm

| Commande | Effet |
|---|---|
| `npm run dev` | Vite (5173) + Express (3310) en parallèle |
| `npm run build` | Compile serveur (`tsc`) puis client (`vite build`) |
| `npm start` | Démarre le serveur compilé (sert l'app + l'API sur un seul port) |
| `npm run models:fetch` | Télécharge le(s) modèle(s) ONNX |
| `npm run cert` | Génère le certificat HTTPS auto-signé |
| `npm run lan:info` | Affiche les adresses à ouvrir depuis le téléphone |
| `npm run check` | Biome + vérification TypeScript des deux workspaces |
| `npm run check:fix` | Corrige automatiquement (Biome) |
| `npm run test` | Jest + Supertest (22 tests) |
| `npm run clean` | Supprime `node_modules`, `dist` et les lockfiles |

---

## 11. Dépannage

| Symptôme | Cause / solution |
|---|---|
| Bandeau « Dossier de destination non configuré » | `OUTPUT_DIR` vide dans `server/.env` |
| « Modèle introuvable » / détourage grisé | `npm run models:fetch`, puis redémarrer |
| Le téléphone n'ouvre pas la page | Même Wi-Fi ? pare-feu Windows ? bonne IP (`npm run lan:info`) |
| « Caméra inaccessible… » | HTTP simple : utilise l'onglet « Appareil photo » ou active HTTPS (`npm run cert`) |
| Avertissement de certificat | Normal avec un certificat auto-signé : accepter une fois |
| Détourage imprécis | Utilise le mode **Zone**, ou `BG_MODEL=isnet-general-use` |
| « Mémoire insuffisante » | `BG_MODEL=silueta` ou `u2netp` dans `server/.env` |
| Détourage lent | Normal sur CPU (1,5–5 s) ; le cache évite de le refaire |
| Page blanche après `npm start` | Le client n'est pas compilé : `npm run build` |
| Fichiers absents du dossier | Vérifie `OUTPUT_DIR` dans Réglages (existe / écriture) |

---

## 12. Ce qui nécessite internet

Uniquement, et une seule fois :

1. `npm install` (dépendances) ;
2. `npm run models:fetch` (modèles ONNX).

Ensuite, tout fonctionne hors-ligne : détourage, traitement, écriture, historique.
