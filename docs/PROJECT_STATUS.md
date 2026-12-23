# Project Status

Photographie du dépôt au 23 décembre 2026, après un second audit et ses
corrections.
Établi en lisant le code, pas l'historique de conversation.

## Current state

Application fonctionnelle en local, utilisée au quotidien par son auteur.
`npx tsc -b --noEmit` passe sans erreur, `npm run build` réussit, `npm run lint`
renvoie **0 avertissement, 0 erreur** (une seule exception motivée en
commentaire, dans `usePortfolio.ts`). `npm audit --omit=dev` : 0 vulnérabilité.
Dernière version publiée : tag `v1.3.2` ; `package.json` prépare la `1.4.0`.

Huit comptes sont gérés (PEA, DEGIRO, Trade Republic, compte-titres Boursorama,
Ledger, or, Livret A, cash), cinq formats de fichiers sont reconnus.

Les calculs, les parseurs, la synchronisation, les sauvegardes et le serveur ont
leurs tests (`npm test`, vitest), exécutés par la CI avant toute publication.
L'interface se vérifie à la main dans le navigateur.

Limite : les données vivent dans le `localStorage` d'**un** navigateur. Elles se
transfèrent par la synchronisation Google Drive ou un fichier de sauvegarde.

## Completed

Vérifié dans le code.

**Import et données**
- Parseur CSV DEGIRO (`src/parsers/degiroCsv.ts`).
- Parseur PDF Boursorama via pdf.js (`src/parsers/boursoramaPdf.ts`).
- Parseur CSV Ledger Live (`src/parsers/ledgerCsv.ts`).
- Parseur relevé de compte Boursorama, intérêts compris
  (`src/parsers/boursoramaAccountCsv.ts`).
- Détection du format au contenu, import multi-fichiers.
- Déduplication par occurrences (`src/parsers/shared.ts`).
- Persistance `localStorage` avec clés versionnées (`src/utils/store.ts`).
- Page Données : toutes les transactions groupées par compte, filtre texte,
  sélection multiple et suppression par position (`src/pages/Data.tsx`).
- Historique des imports et réinitialisation.
- Sauvegarde : export du portefeuille dans un fichier, import par fusion ou
  remplacement, avec validation (`src/utils/backup.ts`, page Données).
- Synchronisation Google Drive (`src/utils/sync.ts`, `src/api/googleDrive.ts`,
  `src/hooks/useDriveSync.ts`) : un appareil vide se remplit depuis Drive à
  la connexion ; après chaque modification, une fenêtre propose d'envoyer
  (`src/components/SyncPrompt.tsx`).
- Page Données : liste des données compatibles et de leurs limites, tenue à
  jour à la main dans `src/pages/Data.tsx` (`FILE_SOURCES`, `MANUAL_SOURCES`).

**Valorisation**
- Résolution ISIN → symbole en trois niveaux, avec cache (`server/api.js`).
- Cours, historiques et taux de change via Yahoo (`src/api/stockApi.ts`).
- Multi-devises, conversion au taux du jour dans les séries historiques.
- Cotations synthétiques pour l'or, le Livret A et le cash.
- Taux du Livret A depuis les données ouvertes de la Caisse des Dépôts.

**Calculs**
- Positions, P&L, pondérations, frais, CAGR conditionnel
  (`src/utils/calculations.ts`).
- TWR avec report des flux et des indices, plus diagnostics
  (`src/utils/performance.ts`).
- TRI par bissection et projection à 10 ans (`src/utils/projection.ts`).
- Échéancier d'emprunt : échéances constantes ou in fine, différé partiel ou
  total, assurance, frais ; capital restant dû et coût total
  (`src/utils/loans.ts`). Validé sur cas publics et implémentation de référence.

**Interface**
- Six pages : Patrimoine, Investissements, Or, Épargne, Emprunts, Données.
- Patrimoine net et courbe brut/net, affichés seulement s'il y a un emprunt.
- Fiche d'un titre à la Google Finance, depuis le tableau des positions ou le
  camembert de répartition (part, étiquette ou ligne de la liste) : intraday
  avec après-clôture, 8 périodes, statistiques du jour.
- Barre latérale, sélecteur de compte limité à Investissements.
- Graphes : TWR vs S&P 500 et Nasdaq 100, valeur en euros, donut étiqueté,
  distribution, projection.
- Thème clair/sombre mémorisé, graphes et infobulles inclus ; aucune classe de
  couleur sans variante `dark:` (vérifié par balayage des fichiers).
- Mode discret mémorisé : montants et quantités masqués, graphes inclus ;
  vérifié page par page, seuls les cours de marché restent visibles.
- Aucun appel à un service tiers depuis l'interface (police système).

**Distribution**
- Exécutables autonomes Windows, macOS (arm64, x64) et Linux, fabriqués par
  Bun et publiés par GitHub Actions sur tag `v*`.
- Licence AGPL-3.0 ; mentions des licences tierces (dépendances et Bun)
  générées à chaque build, servies par l'application et jointes aux releases.
- Linux testé de bout en bout (import, résolution, cours). Windows et macOS
  arm64 testés en CI au démarrage seulement ; macOS x64 non testé.
- Responsive vérifié à la main (mobile, tablette, large).

## In progress

Rien n'est en chantier dans le code : aucun `TODO`/`FIXME` en commentaire, aucun
module inachevé repéré.

Le projet est versionné sur GitHub, dans un dépôt **public**. Les fichiers de
données (`*.csv`, `*.pdf`, `*.xlsx`) sont exclus par `.gitignore`.

Le dernier travail terminé est un audit complet du code (voir *Recently
changed*), après l'ajout des emprunts, de la fiche d'un titre et du clic depuis
le camembert.

## Known issues

### 1. `public/Transactions.csv` part dans un build local

- **Description** : le fichier n'est plus versionné, mais s'il existe dans
  `public/` au moment d'un `vite build`, il est copié tel quel dans `dist/`.
- **Impact** : un `dist/` construit sur le poste et déployé exposerait
  l'historique réel des ordres. Sans effet en local ni sur le dépôt.
- **Parade en place** : `scripts/embed-dist.mjs` exclut tout fichier de données
  de l'exécutable, et les releases ne se fabriquent qu'en CI, où le fichier
  n'existe pas.
- **Piste** : sortir l'amorçage de `public/`, ou supprimer le fichier avant de
  construire pour un déploiement.

### 2. Fragilités de dépendances

- **Recharts 2.15 + React 19** : les formes ne se rendent pas si les animations
  sont actives, d'où `isAnimationActive={false}` partout. Une montée de version
  doit être revérifiée graphe par graphe.
- **Yahoo Finance** : API non officielle. Des erreurs `fetch failed` passagères
  ont été observées sous rafale de requêtes ; le serveur les retente désormais
  deux fois (`withRetry`), et un échec persistant répond 502.
- **Recharts et conteneur de largeur nulle** : un graphe monté dans un conteneur
  à 0 px reste vide jusqu'au rechargement. Observé uniquement dans un panneau de
  test replié.

### 3. Lectures à confirmer, cotation de Londres

Export DEGIRO anglais, quantités à quatre chiffres de Boursorama et splits inscrits
par le courtier : testés sur des fichiers inventés seulement. Un ETF irlandais peut
encore être coté en dollars à Londres (`docs/TODO.md`) ; son symbole se corrige
maintenant à la main.

### 4. Actions GitHub en Node 20

`actions/checkout`, `setup-node`, `upload-artifact` et `download-artifact` sont
en `@v4`, qui tournent sur Node 20, déprécié par GitHub. Sans effet tant que
GitHub les accepte ; à monter de version à la prochaine alerte de la CI.

## Recently changed

Du plus récent au plus ancien.

- **Second audit (décembre 2026)** : 38 points relevés, corrigés sauf ceux qui
  demandent une décision, un exemple réel ou un compte de l'auteur.
  - totaux : titre sans cours exclu au lieu de compté à zéro, prix de Londres en
    livres et non en pence, splits, achats et ventes de la même minute, frais
    inclus partout, rendement annuel pondéré par les dates ;
  - courbes : TWR juste malgré un gros versement, indices en euros, intérêts d'un
    solde saisi, pas de projection avant un an ;
  - Livret A : relevé et saisies ne s'additionnent plus, le solde saisi avance avec
    les versements ; relevé d'un autre compte refusé ;
  - imports : relevé de compte DEGIRO refusé, export anglais accepté, compte-titres
    Boursorama à part, transferts Ledger internes, cryptos renommées par Yahoo ;
  - données : plus d'écrasement entre onglets ni pendant un import ;
  - vie privée : l'extrait d'une demande de banque ne laisse plus passer ni titre,
    ni nom, ni première ligne sans en-tête ;
  - serveur : cours demandés en une fois, relais limité par adresse ;
  - interface : bandeau des cours manquants, heure et actualisation, symboles
    corrigeables, menu du téléphone entier, numéro de version ;
  - 15 vulnérabilités de dépendances corrigées, tests et `strict` en place.

- **Ventes** (DEGIRO, Trade Republic) : une vente est une transaction à
  quantité négative ; les positions la sortent au prix moyen pondéré, la
  plus-value réalisée (nette de frais) entre dans le gain total, la TWR et la
  courbe de patrimoine la traitent comme une sortie d'argent. Vérifié sur les
  vrais exports (hors dépôt) et sur des cas fictifs dont le résultat est connu.
- **Demande d'ajout d'une banque** (page Données) : extrait anonymisé dans le
  navigateur, relu, puis ticket GitHub prérempli. Anonymisation vérifiée sur un
  vrai export (ni nom, ni IBAN, ni ISIN, ni montant ne ressort).
- **Trade Republic** : import de l'export des transactions ; ventes déduites
  au prix moyen pondéré, seuls les titres encore détenus restent ; un nouvel
  export remplace l'ancien. Vérifié sur un vrai export (titres soldés retirés,
  frais inclus) et sur un cas fictif de vente partielle. Logos des courtiers
  dans la liste des données compatibles.
- **Synchro Drive plus naturelle** : plus d'envoi automatique ; une fenêtre en
  bas à droite propose de récupérer (appareil vide), d'envoyer (après une
  modification) ou de mettre à jour (page ouverte sans connexion Google). Un
  appareil vide prend la copie Drive telle quelle, sans jamais l'effacer. La
  connexion Google survit au rechargement de l'onglet, et la page se met alors
  à jour seule.
- **Version en ligne** (étape 3) : interface sur GitHub Pages
  (`https://edouardlexx.github.io/portfolio-tracker/`), relais des cours sur
  Vercel, synchro Drive disponible pour les utilisateurs tests de l'appli
  Google en attendant sa publication.
- **Synchronisation Google Drive** (étape 2) : fusion à trois voies, connexion
  Google sans script, carte dans Données et état dans la barre latérale.
  Testée de bout en bout avec un faux Google ; inactive tant que le client
  Google n'est pas créé (`docs/GOOGLE_DRIVE.md`).
- **Sauvegarde et transfert** : carte « Sauvegarde » dans Données (exporter,
  importer en fusionnant ou en remplaçant) ; fichiers de sauvegarde ignorés par
  git et exclus de l'exécutable.

- **Audit complet (septembre 2026)** :
  - positions : le nom affiché est enfin le plus récent ; la clé d'agrégation
    est une seule fonction (`positionKey`), ce qui corrige la répartition par
    compte d'une ligne à symbole détenue sur deux comptes ;
  - saisie : `parseDecimalInput` remplace `parseFloat`, qui lisait « 1 200 »
    comme 1 € (Épargne, Or, Emprunts) ;
  - dates locales dans les formulaires Or et Épargne et dans les périodes des
    graphes ;
  - Données : la colonne « Cours » ne montre plus le montant d'un versement
    Livret A ou cash (fuite en mode discret) ; la sélection se vide si la
    liste change ;
  - Livret A : intérêts importés affichés avec leur montant (et non
    « +0,00 € ») ; calcul du solde partagé (`savingsBalance`) ;
  - thème sombre : bandeaux de résultat, zone de dépôt et pastilles corrigés,
    plus de flash clair au chargement ;
  - `usePortfolio` : état initial lu une fois, chargements périmés écartés ;
  - serveur : nouvelle tentative sur coupure réseau, 502 en cas de panne amont,
    validation de tous les paramètres, requêtes simultanées partagées ;
  - police système au lieu de Google Fonts ; pdf.js chargé à la demande
    (script principal de 1,25 Mo à 820 ko) ; code mort supprimé.
- Camembert : infobulle lisible en thème sombre, clic vers la fiche du titre.
- Fiche d'un titre à la Google Finance (`InstrumentDetail`, `useInstrument`,
  `/api/instrument`, `/api/chart`).
- Livret A : un solde saisi sans mouvement devient un « Solde de départ »,
  compté partout (Patrimoine, Données).
- Onglet Emprunts et patrimoine net.
- Licence AGPL-3.0, mentions des licences tierces.
- Exécutables autonomes multi-plateformes publiés par la CI.
- Mode discret.

## Current focus

Consolidation en local et diffusion aux spectateurs d'un tutoriel YouTube, par
les exécutables. L'auteur a explicitement écarté l'hébergement distant pour
l'instant, au profit d'un fonctionnement propre sur son poste.

## Next steps

Ordre logique, sans engagement :

1. Publier la `1.4.0` (tag `v1.4.0`).
2. Ventes des avis Boursorama : attendre un exemple réel.
3. Envois Ledger et dividendes : règles à décider avec l'auteur.
4. Publier l'application Google, pour ouvrir la synchronisation à tous.
