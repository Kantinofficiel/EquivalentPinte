# EP Tracker, l'Équivalent Pinte

1 EP = une pinte de 50 cl à 5 % (2,5 cl d'alcool pur). On crée une soirée, on partage le code, chacun ajoute ses verres.

- `app.js` : écrans. `logic.js` : boissons, paliers, calculs. `style.css` : apparence.
- `store-local.js` : mode solo. `store-firebase.js` : mode partagé.
- `config.js` : réglages Firebase. Avec `null`, l'appli reste en mode solo.
- `firestore.rules` : règles d'accès, à coller dans Firebase (Firestore > Rules).
- `vendor-*.js` : bibliothèques Firebase et QR code, déjà empaquetées.

Aucune étape de build : GitHub Pages sert les fichiers tels quels.
