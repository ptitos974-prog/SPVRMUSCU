# MuscuPro

Application web (PWA) de musculation : programmes prêts à l'emploi classés par niveau, plan de chaque entraînement, fiches exercices illustrées,
suivi (calendrier, poids, mensurations) et analyse des muscles travaillés. Fonctionne hors-ligne, données stockées sur l'appareil.

## Écrans

- **Entraînements** : tableau de bord (programme de la semaine jour par jour, calendrier, courbe de poids, réglages), « Mes séances », historique et **Programmes**.
- **Programmes** : on choisit le niveau (Débutant / Avancé), éventuellement le lieu, puis un des 11 programmes ; chaque programme liste ses jours d'entraînement.
- **Plan du jour** : liste des exercices avec vignette du muscle ciblé, séries × reps × kg, % réalisé, bouton « Commencer l'entraînement ».
- **Séance** : saisie kg / reps, cases à cocher, progression, reprise si l'app est fermée.
- **Exercices** : catégories, recherche, feuille « Personnalise tes entraînements » (lieu, muscles, équipement), création d'une séance depuis les filtres, favoris.
- **Fiche exercice** : Infos (schéma face/dos + instructions), Muscles, Historique, Progrès (courbes kg et reps, record).
- **Analyse** : Statistiques (volume, records), Muscles (silhouette avec % par muscle + anneau par groupe, période dernière/semaine/mois/tout), Mensurations (poids, tour de taille, etc.).
- **Sauvegarde** (Analyse › Statistiques) : export / import / effacement des données.

## Structure

```
index.html            page
css/style.css         styles
js/data.js            exercices, programmes, niveaux (à enrichir ici)
js/body.js            silhouettes anatomiques SVG (dessin original)
js/core.js            utilitaires, validation des données, état, navigation, rendu
js/train.js           tableau de bord, programmes, mes séances, séance et mode guidé
js/library.js         bibliothèque d'exercices, fiche exercice, création d'exercice
js/analysis.js        statistiques, muscles, mensurations, réglages, sauvegarde
js/timers.js          sons, minuteur de repos entre les séries, planning, cadre du minuteur
tabata.html           minuteur Tabata / Rounds / Chronomètre / Minuteur (page autonome affichée dans l'app)
js/app.js             événements et démarrage
tests/run.js          tests des fonctions pures (node tests/run.js)
sw.js                 service worker (hors-ligne)
manifest.webmanifest  installation sur l'écran d'accueil
icon-*.png            icônes
```

## Publier sur GitHub Pages

1. Envoie **tout le contenu** de ce dossier à la racine du dépôt (branche `main`).
2. *Settings → Pages* → Source : **Deploy from a branch**, branche `main`, dossier `/ (root)`.
3. L'app est disponible sur `https://<ton-user>.github.io/<depot>/`.
4. iPhone : Safari → Partager → *Sur l'écran d'accueil* (plein écran, sans barre Safari).

Si tu avais un ancien raccourci, supprime-le puis recrée-le.

## Mettre à jour

À chaque publication, change `CACHE_VERSION` dans `sw.js` (ex. `muscupro-v10`) et ajoute tout nouveau fichier de `js/` à `ASSETS`. L'app se recharge d'elle-même une fois.

## Personnaliser

- Exercices : `EXERCISES` dans `js/data.js` (muscles principaux `main`, secondaires `sec`, étapes).
- Programmes : `PROGRAMS` (jours, séries, charges). Le niveau Avancé ajoute une série, +15 % de charge et +5 min de cardio.

## Avertissement

Repères indicatifs : ne remplace pas l'avis d'un coach ou d'un médecin.


## Nouveautés v3
- **Créer mes séances** : onglet Entraînements › « Mes séances » (ou bouton « Créer ma séance » du tableau de bord). Nom, exercices, séries/reps/kg, ordre, modification, suppression.
- **Créer mes exercices** : onglet Exercices › « Créer mon exercice » (catégorie, lieu, équipement, muscles, instructions, lien vidéo).
- **Planning** : « Planifier » sur une séance ou depuis le tableau de bord ; touche un jour du calendrier pour voir / ajouter ; section « Prévu ».
- **Vidéo** : fiche d'exercice › « Voir une vidéo » (recherche YouTube par défaut) ou colle ton propre lien.
- **149 exercices** dont de nombreuses machines (pec deck, presse, hack squat, poulies, Smith machine…).
- **Minuteurs** : repos automatique entre les séries (réglable) et minuteur travail / repos / tours (Tabata, HIIT, Circuit…).

## v4
- Mode guidé : exercice par exercice, série par série, avec reps/charge réalisées, repos automatique et aperçu de la suite.
- Sélecteur d'exercices : recherche multi-mots, bouton AJOUTER toujours visible en haut.

## v5
- Boutons d'action (Enregistrer, Ajouter, Commencer…) placés dans une barre fixe hors de la zone défilante (corrige la disparition sur iPhone).
- Sélecteur d'exercices avec filtres Muscles / Équipement / Lieu, recherche renforcée, bannière de filtres actifs.

## v6
- Onglet « Plus » supprimé : réglages (repos, sons, vibration) dans Entraînements, sauvegarde dans Analyse.
- Repos réglable par exercice (séance, mode guidé, création de séance).
- Charges évolutives : +2,5 kg proposés après une série réussie.
- Mode guidé : charge et répétitions saisies après la série.

## v7
- Correctifs d'affichage et de mise à jour (cache).

## v8
- **Tableau de bord épuré** : plus de programme prédéfini imposé sur la première page.
- **Page Programmes par niveau** : Débutant / Avancé, filtre de lieu, détail de chaque programme (jours, durée, progression). La planification propose aussi les programmes par niveau.
- **Import sécurisé** : le fichier est entièrement validé (séances, entrées, mesures, dates) avant de remplacer les données ; le format est versionné (`version` 4).
- **Charges** : paliers adaptés (1 kg isolation aux haltères, 2 kg haltères, 2,5 kg sinon) et allègement de 10 % après deux séances ratées de suite.
- **Semaines calendaires** (lundi → dimanche) dans les graphiques ; périodes « 7 jours / 30 jours » dans l'analyse des muscles.
- **Accessibilité** : éléments cliquables atteignables au clavier (Entrée / Espace), minuteur annoncé aux lecteurs d'écran, focus visible.
- Barre d'actions fixe déclarée par chaque vue (`foot(...)`) au lieu d'une extraction par expression régulière.
- Code découpé en modules (`js/core.js`, `train.js`, `library.js`, `analysis.js`, `timers.js`, `app.js`) et tests automatiques (`node tests/run.js`).
- Avertissement de sécurité dans l'app et taille des données affichée dans la sauvegarde.

## v9 : 7 nouveaux programmes (11 au total)
| Programme | Lieu | Séances / sem. | Niveau |
|---|---|---|---|
| Renforcement musculaire général | Salle | 4 | Débutant, Avancé |
| Prise de masse (machines) | Salle | 3 | Débutant, Avancé |
| Perte de poids | Maison | 4 | Débutant, Avancé |
| Fessiers & jambes | Salle | 3 | Débutant, Avancé |
| **Full body 3 jours** | Salle | 3 | Débutant |
| **Haut / bas du corps** | Salle | 4 | Débutant, Avancé |
| **Push / Pull / Legs** | Salle | 6 | Avancé |
| **Maison avec haltères** | Maison | 3 | Débutant, Avancé |
| **Poids du corps (sans matériel)** | Maison | 4 | Débutant, Avancé |
| **Cardio & HIIT** | Salle | 3 | Débutant, Avancé |
| **Dos & posture** | Maison | 3 | Débutant, Avancé |

- Un programme peut être réservé à un niveau avec `levels: [0]` (débutant) ou `levels: [1]` (avancé) dans `PROGRAMS` ; sans cette propriété il apparaît aux deux niveaux.
- Les tests vérifient que chaque exercice existe, que le cardio est exprimé en minutes et la musculation en séries × répétitions.

## v10
- **Minuteur Tabata** : le minuteur d'intervalles est remplacé par ta page Tabata (Tabata, Rounds, Chronomètre, Minuteur ; sons, vibration, flash, notifications, écran allumé). Elle s'ouvre plein écran depuis « Minuteur » ; ses réglages sont enregistrés à part. Le minuteur de repos automatique entre les séries est conservé.
- **Programme de la semaine** en première page : lundi → dimanche, séances faites et prévues, navigation de semaine en semaine, « Programmer » pour répartir un programme sur les jours restants de la semaine (aussi depuis la fiche d'un programme).
- **Suppression d'une séance effectuée** depuis l'historique ou depuis un jour du calendrier (corbeille + confirmation) : statistiques, records et charges proposées sont recalculés.
