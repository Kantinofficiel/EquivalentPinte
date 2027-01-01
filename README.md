# EP Tracker, l'Équivalent Pinte

Une pinte de 50 cl à 10 % vaut 10 EP (EP = cl × degré ÷ 50). On crée une soirée, on partage le code, chacun ajoute ses verres.

- `app.js` : écrans. `ui.js` : petits outils d'affichage. `style.css` : apparence.
- `logic.js` : paliers et calculs. `catalog.js` : liste des alcools. `chart.js` : courbes. `games.js`, `games-more.js`, `games-crowd.js`, `games-party.js` : les jeux ; `games-words.js` : leurs questions et mots.
- `store-local.js` : mode solo. `store-firebase.js` : mode partagé.
- `config.js` : réglages Firebase. Avec `null`, l'appli reste en mode solo.
- `firestore.rules` : règles d'accès, à coller dans Firebase (Firestore > Rules).
- `vendor-*.js` : bibliothèques Firebase et QR code, déjà empaquetées.

Aucune étape de build : GitHub Pages sert les fichiers tels quels.

Après chaque changement, augmenter le numéro `CACHE` dans `sw.js` : sinon les téléphones gardent l’ancienne version.
