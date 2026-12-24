# CLAUDE.md

Mémoire permanente du projet. À lire au début de chaque session.
Détails : `docs/ARCHITECTURE.md`, `docs/PROJECT_STATUS.md`, `docs/DECISIONS.md`,
`docs/TODO.md`.

## Project overview

Suivi de patrimoine personnel, mono-utilisateur, en local. L'application agrège
plusieurs comptes (PEA, CTO, crypto, or physique, Livret A, cash), valorise les
positions avec des cours en direct et calcule performance et répartition.

Fonctionnalités réellement présentes :

- import de relevés (CSV DEGIRO français ou anglais, CSV Trade Republic, PDF
  Boursorama PEA et compte-titres, CSV Ledger Live, CSV Livret A Boursorama) et saisie manuelle (or, cash, versements Livret A) ;
- déduplication à l'import, historique cumulatif ;
- valorisation multi-devises via Yahoo Finance ;
- ventes (DEGIRO, Trade Republic) au prix moyen pondéré, plus-values réalisées
  comptées dans le gain ;
- divisions d'actions (splits) appliquées aux quantités (`src/utils/splits.ts`) ;
- performance TWR comparée au S&P 500 et au Nasdaq 100, convertis en euros ;
- derniers cours connus gardés en cache, titres sans cours signalés et exclus
  des totaux, symbole Yahoo corrigeable à la main (page Données) ;
- courbe du patrimoine et répartition par classe d'actifs, séance du jour,
  versé et gagné séparés (`src/utils/strata.ts`, `today.ts`) ; carte des positions, frais,
  objectif daté, projection à 10 ans et simulateur (versement, rendement, durée) ;
- bilan de chaque mois : versé, gagné, meilleur et moins bon titre (`src/utils/recap.ts`) ;
- exposition réelle, fonds ouverts : pays, secteurs, devises, sociétés
  (`src/utils/exposure.ts`, `marketIndexes.ts`) ;
- thème clair/sombre ;
- mode discret : masque montants et quantités, garde les pourcentages ;
- emprunts (hors immobilier) : échéancier, capital restant dû, coût total,
  patrimoine net dans Patrimoine ;
- fiche d'un titre à la Google Finance (courbe intraday à 10 ans, statistiques
  du jour), ouverte depuis la carte, les positions ou la recherche, avec la
  position et les achats sur la courbe ;
- sauvegarde : export du portefeuille dans un fichier, import par fusion ou
  remplacement (`src/utils/backup.ts`) ;
- synchronisation Google Drive facultative (`src/utils/sync.ts`,
  `src/api/googleDrive.ts`, `src/hooks/useDriveSync.ts`) : un appareil vide
  se remplit depuis Drive, et après chaque modification une fenêtre propose
  de synchroniser (`src/components/SyncPrompt.tsx`) ; rien ne part sans clic ;
- version en ligne pour le téléphone : GitHub Pages et relais Vercel.

Utilisateur visé : le propriétaire du portefeuille, seul. Aucune authentification,
aucun multi-utilisateur.

État : fonctionnel en local, utilisé au quotidien. Calculs, parseurs, synchro et
serveur couverts par des tests (`npm test`), exécutés avant toute publication.

Licence : **AGPL-3.0-or-later**, titulaire EdouardLexx (`LICENSE`).

## Tech stack

- **Langage** : TypeScript (front), JavaScript (serveur `server/`).
- **Front** : React 19, Vite 8, Tailwind CSS 4 ; graphiques maison
  (`src/components/ui/SmoothChart.tsx`), aucune librairie.
- **Back** : Node + Express 5, proxy vers Yahoo Finance (`yahoo-finance2` v4).
- **Base de données** : aucune. Persistance = `localStorage` du navigateur.
- **Librairies clés** : `papaparse` (CSV), `pdfjs-dist` (PDF).
- **Outils** : `oxlint`, `tsc -b` (strict), `vitest`, `concurrently` ; Bun pour fabriquer les
  exécutables.
- **Exécution** : Node via nvm. En développement, front sur `:5173` et API sur
  `:3001` ; l'exécutable et `npm start` servent tout sur `127.0.0.1:4719`.

## Project structure

```
server.js            entrée de développement : l'API sur :3001
server/api.js        routes Express (proxy Yahoo + taux Livret A) ;
                     units.js = pence et centimes, crypto.js = noms Yahoo
server/standalone.js entrée de l'exécutable : API + interface sur :4719
api/index.js         relais des cours en ligne (Vercel) : server/api.js
                     derrière un filtre d'origine et une limite par adresse ;
                     vercel.json, vercel/
scripts/             licences tierces, embarquement de dist/, compilation
                     des exécutables ; licenses/bun.md = licence de Bun
.github/workflows/   fabrication, test et publication des exécutables
public/              statique ; Transactions.csv = amorçage local, ignoré par git
src/types/           modèle de données unique (Transaction, Position…)
src/parsers/         un fichier par source + shared.ts (fusion dédupliquée)
src/utils/           calculs purs : positions, TWR, projection, emprunts,
                     stockage, formats, saisie des montants, dates locales ;
                     marketData = chargement des cours, importFiles = imports
src/hooks/           usePortfolio (orchestrateur), usePortfolioStore
                     (stockage), useMarketData (cours), useDriveSync,
                     useTheme, useDiscreet, useInstrument (fiche d'un titre),
                     useRoute (page dans l'adresse), useGoal (objectif)
src/api/             client HTTP vers /api ; googleDrive.ts = connexion
                     Google et dossier « Portfolio Manager » du Drive
src/pages/           Wealth, Investments, Gold, Savings, Loans, Data
src/components/      ui/ = briques communes, shell/ = navigation et recherche,
                     entry/ = tout ce qui s'ajoute, home/ et placements/ =
                     blocs de ces pages ; datapage/ = blocs de la page
                     Données (jamais « data/ », ignoré par git)
src/test/            lignes fictives pour les tests ; tests à côté du code
```

## Development commands

```bash
npm install                 # dépendances
npm run dev                 # API (3001) + front (5173) ensemble
npm start                   # build + app complète sur 127.0.0.1:4719
npm run package             # exécutables des 4 plateformes (demande Bun)
npm run server              # API seule
npm run build               # tsc -b && vite build
npm run lint                # oxlint
npm test                    # tests (vitest)
npx tsc -b --noEmit         # vérification de types seule
```

Node doit être disponible (`export PATH="$HOME/.local/bin:$PATH"` si nvm n'est
pas chargé).

## Architecture rules

1. **Un seul modèle de données.** Toute source se normalise en `Transaction`
   (`src/types/index.ts`). Les pages, calculs et graphes ne connaissent que ce
   modèle ; les spécificités d'un courtier s'arrêtent à son parseur.
2. **Les calculs financiers restent purs et hors composants** (`src/utils/`),
   pour être testables et réutilisables.
3. **Un parseur par source** dans `src/parsers/`, détection du format **au
   contenu du fichier**, jamais au nom.
   Toute évolution d'un parseur met à jour la liste des données compatibles
   (`FILE_SOURCES` dans `src/components/datapage/SupportedData.tsx`) et le tableau du README.
4. **Les identifiants de transaction** se construisent avec `makeTransactionId`
   (`src/parsers/shared.ts`) pour hériter de la déduplication.
5. `usePortfolio` est le seul orchestrateur ; il délègue le stockage à
   `usePortfolioStore`, les cours à `useMarketData` et la synchronisation à
   `useDriveSync` (qui ne modifie les données que par son `applyData`).
   `useInstrument` (fiche d'un titre) ne touche pas le portefeuille.
   **Toute modification passe par un `commit…` de `usePortfolioStore`**, qui
   repart de ce qui est stocké à cet instant : partir de l'état affiché
   effacerait ce qu'un autre onglet, ou l'utilisateur pendant un import, vient
   d'écrire.
6. Le serveur ne fait que **proxy + cache** (et, dans l'exécutable, servir
   l'interface). Aucune logique métier côté serveur : il ne corrige que les
   bizarreries de Yahoo (unités, dates, noms de cryptos).
7. **Une panne n'est jamais une valeur.** Prix, taux ou devise inconnus valent
   `null` ou « sans cours », jamais 0 ni 1 : un titre sans cours sort des totaux
   avec son coût, et l'interface le dit (`PriceNotice`).

## Financial/business rules

Règles réellement implémentées. Toute modification ici change des chiffres
affichés : vérifier avant de toucher.

- **Ventes** (DEGIRO, Trade Republic) : `Transaction` à **quantité négative**,
  `amountEUR` = − produit net des frais de vente. Les positions sortent les
  titres au **prix moyen pondéré** (`replayLines`, ordre chronologique) ; la
  plus-value réalisée, nette de frais, entre dans le **gain total** (latent +
  réalisé), rapporté au total des achats. Encore **ignorés** : avis PDF
  « VENTE COMPTANT » de Boursorama, `OUT` Ledger (sauf transfert entre comptes
  de l'utilisateur, reconnu à son identifiant commun et neutralisé), opérations
  non confirmées. Un
  retrait de Livret A ou de cash n'est pas une vente (quantité 1).
- **Prix de revient** = `costOf(tx)` (`src/utils/cost.ts`), en euros historiques
  réels, **frais inclus pour toutes les sources**. Ne jamais sommer `amountEUR`
  directement : pour un achat DEGIRO il est stocké hors frais, car il fait
  partie de l'identifiant de la ligne.
- **Splits** : les lignes stockées restent celles du courtier ; `applySplits`
  les ramène aux actions d'aujourd'hui avant tout calcul, et retire les lignes
  par lesquelles DEGIRO ou Trade Republic enregistrent la division.
- **Agrégation par symbole puis ISIN** (`tx.symbol || tx.isin || tx.productName`),
  jamais par nom de produit : un fonds renommé reste la même ligne.
- **Déduplication par nombre d'occurrences**, pas par présence : les exécutions
  fractionnées d'un même ordre partagent un identifiant et sont comptées.
- **Devises** : `toEur(montant, devise, rates)`, où `rates` = unités par 1 EUR ;
  `null` si le taux est inconnu. Les prix en pence arrivent déjà en livres.
- **Intérêts** (`interestEUR`) augmentent le solde sans entrer dans le prix de
  revient.
- **Rendement par an** (`annualPercent`) : taux de rentabilité interne, pondéré
  par la date de chaque achat et vente ; `null` sous un an de détention.
- **TWR** (`src/utils/performance.ts`) : rendements quotidiens chaînés, apports
  neutralisés ; un achat compte en début de journée, une vente en fin. Un jour non valorisable **reporte** ses flux au jour suivant ; les
  indices sont reportés à leur dernière valeur connue.
- **Or** : valorisé au **poids d'or fin** (20 CHF = 5,80645 g) depuis `GC=F`
  (USD/once) converti en euros. La prime numismatique n'est pas suivie.
- **Livret A / cash** : pas de cours. La position tient une unité par mouvement,
  valorisée au solde ; le solde vient des opérations du relevé, ou d'une saisie
  manuelle à défaut. **Sans mouvement, pas de position** : un solde saisi alors
  qu'aucun mouvement n'existe devient un mouvement « Solde de départ »
  (`buildSavingsDeposit(…, 'opening')`), compté comme apport ; les intérêts se
  mesurent à partir de lui. Un solde saisi avance avec les versements
  enregistrés ensuite. Un relevé importé **remplace** les saisies de la période
  qu'il couvre (`replaceTypedSavings`).
- **Espèces chez un courtier** : compte `cash`, symbole `CASH-<compte>`. Un solde saisi
  devient le mouvement qui y mène (`brokerCashMovement`) : jamais un gain ni une perte.
- **Place de cotation** : une ligne DEGIRO suit une cotation dans sa devise d'achat quand
  `/api/listing` en trouve une sûre (`misplaced`), sauf symbole choisi à la main.
- **Emprunts** (`src/utils/loans.ts`) : modèle à part (`Loan`), jamais des
  `Transaction`. Taux fixe, taux mensuel = nominal / 12, intérêts arrondis au
  centime chaque mois, dernière échéance absorbe les arrondis. La durée inclut
  le différé ; partiel = intérêts seuls, total = intérêts capitalisés. Le prêt
  n'existe qu'à partir de sa date de déblocage. **Patrimoine net = brut −
  capital restant dû** ; les intérêts d'emprunt n'entrent pas dans le TWR.
  Pas de prêt immobilier tant que la valeur du bien n'est pas suivie.

- **Exposition** : actions et fonds seulement. Secteurs et dix premières lignes
  viennent de Yahoo ; les pays d'un fonds, de l'indice reconnu à son nom
  (`src/utils/marketIndexes.ts`, table datée `WEIGHTS_AS_OF`, à rafraîchir depuis
  les fiches MSCI et STOXX une ou deux fois par an). La devise est celle du pays de
  l'entreprise, pas de la cotation. Ce qu'aucune source ne dit reste « Non détaillé ».
- **Bilan du mois** : gagné = variation − versements nets ; le pourcentage d'un titre
  se rapporte à sa valeur en début de mois plus les achats du mois.

## Coding conventions

- Français pour l'interface et les messages utilisateur ; **anglais pour le
  code, les noms et les commentaires**.
- Commentaires rares, réservés au *pourquoi* non évident (pièges de format,
  choix financiers). Pas de commentaire descriptif redondant.
- Composants fonctionnels, `useMemo` pour les calculs dérivés.
- Tailwind uniquement ; **les couleurs se nomment par leur rôle** (`text-ink`,
  `text-muted`, `bg-surface`, `bg-sunken`, `border-line`, `text-gain`…), défini
  pour les deux thèmes dans `src/index.css`. Jamais de teinte Tailwind
  (`gray-500`) ni de variante `dark:` dans un composant.
- **Calme d'abord** : une carte = un sujet, un chiffre qui domine, trois à cinq
  lignes. Le détail s'ouvre dans un panneau (`Sheet`), il ne s'ajoute pas à la
  page. Listes en `Row`, cartes en `Section`, actions en `btn`.
- Un accent bleu, et quatre couleurs, une par classe d'actifs (`src/utils/assetClass.ts`),
  jamais attribuées par rang. Seules exceptions : les cercles par titre et d'exposition,
  dont les sept couleurs (`src/utils/shares.ts`) vont du plus gros au plus petit sur
  tout le portefeuille, quel que soit le compte affiché. Vert et rouge : gains et pertes seulement,
  toujours avec le signe (`formatSignedEUR`, `toneOf`).
- Téléphone et ordinateur comptent autant : vérifier chaque écran à 360 px et à
  1 360 px, cibles tactiles de 44 px, champs à 16 px au moins.
- Montants formatés via `src/utils/formatters.ts`, jamais à la main : c'est ce
  qui les soumet au mode discret. Un nombre qui mesure une détention (grammes,
  sommes versées) passe par `formatHolding`, pas `formatNumber`. Un cours de
  marché en euros passe par `formatMoney(x, 'EUR')`, qui n'est pas masqué.
- Montants saisis lus par `parseDecimalInput` (`src/utils/input.ts`), jamais
  `parseFloat` (« 1 200 » donnerait 1). Date du jour : `localToday()`, jamais
  `toISOString()` (la veille avant 2 h en France).
- Aucune ressource tierce dans l'interface (CDN, script ; la police est
  embarquée dans `src/assets/fonts/`) : seuls
  les codes de titres partent vers Yahoo, via le serveur local. **Seule
  exception** : la synchronisation Drive, une fois activée par l'utilisateur,
  parle directement à Google (connexion, dossier « Portfolio Manager »), sans
  script Google.
- `type` importés avec `import type`.

## Important constraints

À ne pas casser sans raison explicite :

- Les clés `localStorage` versionnées (`portfolio.*.v1/v2`) : les changer perd
  les données de l'utilisateur.
- La logique de déduplication et la construction des identifiants.
- La suppression de lignes se fait **par position**, jamais par identifiant
  (les fills jumeaux partagent un identifiant).
- Le report des flux et des indices dans le calcul TWR.
- Les identifiants des lignes déjà stockées : un changement de modèle passe par
  `src/utils/upgrade.ts`, appliqué à chaque lecture (navigateur, sauvegarde,
  Drive).
- `public/Transactions.csv` est ignoré par git mais, s'il existe localement,
  **part dans le build** : ne pas déployer un `dist/` construit avec lui.
- **Dépôt public** : ne jamais écrire dans le code, les commentaires ou la
  documentation un chiffre, un titre, une date ou un montant issu des données
  réelles de l'utilisateur. Utiliser des exemples fictifs ou des faits publics.
  Aucun `.csv`, `.pdf` ou `.xlsx` ne doit être commité.
- **Logos des courtiers** (`src/assets/logos/`, page Données) : fichiers de
  Wikimedia Commons, crédités dans `scripts/licenses/logos.md` (Ledger est
  sous CC BY-SA 4.0 : la mention doit rester).
- **Le port 4719 et l'hôte `127.0.0.1` de l'exécutable** : le navigateur range
  les données par origine, en changer ouvre un portefeuille vide.
- `scripts/embed-dist.mjs` **exclut les fichiers de données** de `dist/` : sans
  cela, un build local embarquerait `public/Transactions.csv` dans un
  exécutable publié. Publier depuis la CI (tag `v*`), jamais depuis le poste.
- **La version en ligne** : interface sur GitHub Pages sous
  `/portfolio-tracker/`, relais sur Vercel (variable de dépôt `RELAY_URL`).
  Tout fichier de `public/` s'adresse par `import.meta.env.BASE_URL`, jamais par
  un chemin absolu. Le relais n'autorise que l'origine de l'interface
  (`ALLOWED_ORIGINS` dans `api/index.js`).
- **La synchro Drive** : clés `portfolio.sync.v1` et `portfolio.syncBase.v1`
  (la base de la fusion à trois voies ; la perdre fait fusionner par union,
  sans perte). Un appareil vide synchronise **sans base** : sinon son vide
  effacerait la copie Drive. Toute nouvelle adresse de l'appli (port, GitHub Pages) doit être
  ajoutée aux origines et URI de redirection du client Google
  (`docs/GOOGLE_DRIVE.md`), sinon la connexion échoue.
- **Le format de sauvegarde** (`BackupData`, `BACKUP_VERSION` dans
  `src/utils/backup.ts`) : des fichiers existent chez les utilisateurs ; changer
  sa forme impose d'incrémenter la version et de relire les anciennes.
- **Les mentions de licences tierces** (`dist/THIRD_PARTY_LICENSES.txt`) sont
  exigées par les licences des dépendances pour toute redistribution. Changer
  la version de Bun dans la CI impose de mettre à jour
  `scripts/licenses/bun.md` : `scripts/package.mjs` refuse sinon de compiler.

## Git and releases

- Dépôt **public** `EdouardLexx/portfolio-tracker`, branche `main`. Seul
  l'auteur a l'accès en écriture.
- Commiter chaque changement cohérent, message **en français** qui explique le
  pourquoi ; pousser en fin de tâche, une fois vérifiée. Avant chaque push,
  `git diff --cached --name-only` : aucun fichier de données, aucun montant,
  titre ou ISIN réellement détenu.
- Identité git **locale au dépôt** : `EdouardLexx
  <207677044+EdouardLexx@users.noreply.github.com>`. Ne jamais y mettre une
  adresse personnelle.
- Une fuite déjà poussée ne s'efface pas par un force-push (le commit reste
  atteignable) : il faut réécrire l'historique **et** recréer le dépôt.
- **Release** : l'auteur pousse un tag `vX.Y.Z` ; `.github/workflows/release.yml`
  fabrique, teste et publie les exécutables. Jamais de release depuis le poste.
  Le numéro doit être celui de `package.json` (affiché dans l'application).
  Vérifier l'état par `gh run list --workflow=release.yml --limit 3`, sans
  attente bloquante (`gh run watch`).

## Testing

- Fonction pure de `src/utils/`, `src/parsers/` ou route du serveur : un test
  vitest à côté du code, sur un cas dont la réponse est connue, avec les lignes
  fictives de `src/test/factory.ts`. **Un bug corrigé a son test.**
- Interface : `npm run dev`, puis le navigateur. `localhost:5173` et
  `127.0.0.1:5173` sont **deux origines, donc deux portefeuilles** distincts.
  L'auteur garde ses vraies données sur l'une : demander laquelle sert aux
  essais, et n'importer, supprimer ni réinitialiser que là. Ailleurs, lecture
  seule.
- API : `curl http://127.0.0.1:3001/api/...` ; `server.js` ne se recharge pas
  seul après une modification de `server/api.js`, le relancer.

## Adding a bank from a request

Les demandes arrivent en tickets GitHub « [Nouvelle banque] … », ouverts
depuis la page Données (`src/components/BankRequest.tsx`, extrait anonymisé
par `src/utils/anonymize.ts`). `gh issue list --search "Nouvelle banque"`,
puis `gh issue view N`. L'extrait garde les colonnes, séparateur, formats de
dates et de nombres et les codes d'opération (liste complète dans le ticket) ;
les valeurs sont factices : ne jamais s'y fier pour un calcul. Écrire le
parseur (règle 3), le tester sur un fichier fictif bâti sur ce modèle, puis
répondre au ticket. Une règle métier ambiguë (ventes, frais, dividendes) se
demande à l'auteur, pas au demandeur.

## Working instructions for Claude Code

1. **Inspecter avant de modifier.** Lire le code concerné ; ne pas se fier à un
   historique de conversation.
2. **Respecter l'architecture** ci-dessus : nouveau format → nouveau parseur,
   nouveau calcul → `src/utils/`.
3. **Ne jamais inventer une règle métier.** Si le comportement attendu est
   ambigu (traitement des frais, des ventes, des dividendes), demander plutôt
   que supposer.
4. **Vérifier après modification** : `npx tsc -b --noEmit`, `npm run lint` et
   `npm test` au minimum. Pour un calcul financier, valider sur un cas dont la réponse est
   connue, et vérifier les `diagnostics` de `computePerformance`.
5. **Mettre à jour la documentation** quand une décision structurante change :
   `docs/DECISIONS.md` pour le pourquoi, `docs/PROJECT_STATUS.md` pour l'état,
   `docs/TODO.md` pour la suite.
6. Ne pas ajouter de dépendance sans nécessité ; ce projet tourne en local.
   Toute dépendance doit avoir une licence compatible avec l'AGPL-3.0
   (MIT, BSD, ISC, Apache-2.0, MPL-2.0… ; ni GPL-2.0-only, ni propriétaire).
