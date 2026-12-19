# Jet Arena

Jeu de tir en jetpack, vu de côté. On joue seul contre des robots, ou entre amis sur le même Wi-Fi, **sans internet**.

- **Appli Android** : https://github.com/najimoujja281-sys/mes-taches/releases/download/jet-arena/jet-arena.apk
- **Version web (solo)** : https://najimoujja281-sys.github.io/mes-taches/jet-arena/

## Jouer entre amis

1. Tout le monde se connecte au même Wi-Fi. Pas besoin d'internet : le partage de connexion d'un téléphone suffit.
2. Un joueur ouvre l'appli et appuie sur **Créer une salle**. Il choisit le mode (chacun pour soi ou équipes), la carte et le nombre de robots.
3. Les autres ouvrent l'appli et appuient sur **Rejoindre** : la salle apparaît toute seule dans la liste.
   Sans l'appli (iPhone, PC), on ouvre dans le navigateur l'adresse affichée dans la salle, par exemple `http://192.168.1.10:8080`.
4. En mode équipes, chacun choisit rouges ou bleus ; les robots complètent les équipes.

Jusqu'à 12 joueurs (amis et robots). Le téléphone qui crée la salle fait tourner la partie : il doit garder l'appli ouverte.

## Commandes

- Tactile : joystick gauche pour bouger (vers le haut = jetpack), joystick droit pour viser et tirer, boutons grenade, coup de poing et recharger. Toucher l'arme en haut à droite pour changer d'arme.
- Clavier : A/Q et D pour bouger, W/Z ou Espace pour le jetpack, souris pour viser et tirer, clic droit ou G grenade, F coup de poing, R recharger, X ou molette pour changer d'arme, E ramasser, Tab scores.

## Fonctionnement

- `js/core.js` : cartes, physique, armes, chemins et intelligence des robots.
- `js/host.js` : la partie (vies, scores, objets, robots), sur le téléphone qui héberge.
- `js/view.js` : affichage, effets, son propre personnage.
- `js/app.js` : menus, salon, commandes, réseau.
- `native/` : serveur de la salle pour Android (fichiers du jeu en HTTP, relais WebSocket, annonce de la salle sur le Wi-Fi en UDP).

L'APK est construit par GitHub Actions (`.github/workflows/jet-arena.yml`).
