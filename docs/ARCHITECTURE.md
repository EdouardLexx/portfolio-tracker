# Architecture

Décrit le code tel qu'il est aujourd'hui. Les chemins sont ceux du dépôt.

## Vue d'ensemble

Application web locale en deux processus, lancés ensemble par `npm run dev` :

| Processus | Port | Rôle |
|---|---|---|
| Vite + React | 5173 | interface, calculs, persistance |
| Express (`server.js`) | 3001 | proxy Yahoo Finance + taux Livret A, avec cache |

C'est le mode développement. Vite proxifie `/api` vers `:3001` (`vite.config.ts`).
L'exécutable et `npm start` réunissent les deux dans un seul processus sur
`127.0.0.1:4719` (voir *Exécutable* plus bas). **Toute la logique métier
est côté navigateur** ; le serveur ne fait que relayer des données de marché.

Il n'y a **pas de base de données**. Les données vivent dans le `localStorage`
du navigateur, donc elles sont propres à une machine et à un navigateur.

## Backend — `server/api.js`

Les routes vivent dans `server/api.js`, qui exporte l'application Express sans
l'écouter. Deux points d'entrée la démarrent : `server.js` (développement, port
3001) et `server/standalone.js` (exécutable, port 4719). Express 5, cache
mémoire par clé avec TTL (`cached(key, ttl, fn)`), borné à 5 000 entrées. Tout se
construit dans `createApi(client)`, pour que les tests remplacent Yahoo. Le
cache garde la **promesse** : des requêtes identiques simultanées partagent un
seul appel Yahoo, et un échec est aussitôt retiré du cache. Une coupure réseau
passagère (`fetch failed`, `ECONNRESET`…) ou un refus pour trop de demandes est
retenté deux fois (`withRetry`) ; un autre refus de Yahoo ne l'est pas.

Le serveur gomme quatre bizarreries de Yahoo, pour que personne en aval n'ait à
les connaître : les prix en **pence** ou en centimes deviennent des livres, rands
ou shekels (`server/units.js`) ; chaque jour est daté **au calendrier de sa place**
(minuit à Londres est encore la veille en UTC tout l'été) ; les **divisions
d'actions** sont portées par la première séance concernée (`split`) ; les cours sont
demandés **en une fois** (`getQuotes`), un appel par titre faisant refuser toute la
liste.

Le serveur n'écoute que sur `127.0.0.1` et n'autorise aucune origine croisée :
le navigateur passe par le proxy `/api` de Vite. Chaque paramètre est validé
(`SYMBOL`, `ISIN`, `CURRENCY`, `DATE`) : un symbole ou une date invalide donne
400 ; dans une liste (`isins`, `symbols`, `currencies`), l'élément mal formé est
écarté sans bloquer les autres. Les listes sont plafonnées à 100 éléments par
requête (400 au-delà). Une panne en amont (Yahoo, Caisse des Dépôts) répond 502.

| Endpoint | Rôle | TTL | Utilisé ? |
|---|---|---|---|
| `GET /api/resolve` | ISIN (+ nom) → symbole Yahoo | 24 h | oui |
| `GET /api/crypto` | sigle d'une crypto → symbole Yahoo, nom vérifié (`server/crypto.js`) | 60 s | oui |
| `GET /api/quotes` | cours instantanés ; 502 si Yahoo ne répond pas, symbole inconnu simplement absent | 60 s | oui |
| `GET /api/history` | historique quotidien (`chart`) | 15 min | oui |
| `GET /api/fx` | taux, unités par 1 EUR | 60 s | oui |
| `GET /api/livret-a` | taux du Livret A (Caisse des Dépôts) | 24 h | oui |
| `GET /api/instrument` | fiche d'un titre : cours, variation, ouverture, haut/bas, capitalisation, PER, dividende, 52 semaines, après-clôture | 60 s (cache des cours) | oui |
| `GET /api/listing` | le même titre coté dans une autre devise, ou `null` au moindre doute | 24 h | oui |
| `GET /api/profile` | pays et secteur d'une société ; secteurs et dix premières lignes d'un fonds ; 12 symboles au plus | 24 h | oui |
| `GET /api/chart` | courbe d'un titre sur une période (`1d` à `max`) | 1 min à 6 h selon la période | oui |

**Résolution d'un ISIN** (`/api/resolve`) en trois niveaux :
1. table d'exceptions `ISIN_OVERRIDES` (classes d'actions non indexées, ex.
   `US02079K3059 → GOOGL`) ;
2. recherche Yahoo par ISIN ;
3. repli sur le nom de produit nettoyé (`cleanProductName`), envoyé seulement
   quand l'ISIN n'a rien donné ; le résultat porte `byName` et l'interface le
   signale « à vérifier ».
Les candidats sont classés par `score()` : actions/ETF favorisés, fonds pénalisés,
`.PA` privilégié pour les ISIN français.

**Bonne place de cotation** (`/api/listing`) : l'ISIN peut mener à une cotation
étrangère qui ferme plus tôt (Londres en dollars pour un certificat acheté en euros en
Allemagne). `misplaced` (`marketData.ts`) repère ces lignes DEGIRO à la devise d'achat ;
le serveur cherche les autres cotations du titre et ne retient que celle dont le prix en
euros est à moins de 5 % et coté depuis moins de quatre jours. Un symbole choisi à la main n'est jamais remplacé.

**Taux du Livret A** : jeu `flux-et-taux-la-ldds-lep` de la Caisse des Dépôts,
champ `tla_tldds_percent`, enregistrement le plus récent.

## Modèle de données — `src/types/index.ts`

`Transaction` est la pièce centrale. Une ligne = une exécution.

| Champ | Sens |
|---|---|
| `id` | identité de la ligne (`makeTransactionId`) — **volontairement partagée par des fills jumeaux** |
| `account` | `pea` \| `degiro` \| `traderepublic` \| `boursorama` \| `ledger` \| `gold` \| `savings` \| `cash` |
| `date` / `time` | `YYYY-MM-DD` / `HH:MM:SS` |
| `isin` | vide pour crypto, or, épargne |
| `symbol?` | symbole de marché quand la source le connaît (crypto, or, épargne) |
| `quantity` | quantité (fractionnaire pour la crypto) |
| `price` | prix unitaire, en `currency` |
| `currency` | devise de l'instrument |
| `grossLocal` | brut en devise de l'instrument |
| `amountEUR` | montant en euros historiques ; le coût se lit par `costOf(tx)`, frais compris |
| `brokerFeesEUR` / `fxFeesEUR` / `feesEUR` | frais |
| `interestEUR?` | intérêts bancaires — **hors prix de revient** |
| `orderRef`, `source` | référence d'ordre, fichier d'origine |

Autres types : `Position`, `PortfolioSummary`, `ImportRecord`, `SymbolInfo`,
`HistoricalPrice`, `ParseResult`.

`Loan` décrit un emprunt à taux fixe : montant, taux nominal annuel, durée en
mois (différé compris), date de déblocage, mode (`amortizing` = échéances
constantes, `bullet` = in fine), différé (`none`, `partial`, `total`) et sa
durée, assurance mensuelle, frais, et la mensualité annoncée par la banque pour
contrôler la saisie. Un passif n'a ni cours ni position : il suit un
échéancier, d'où un modèle distinct de `Transaction`.

Constantes : `ACCOUNTS` (libellés), `SAVINGS_KINDS`, `COIN_SPECS`
(poids d'or fin), `TROY_OUNCE_GRAMS`, `LOAN_KINDS`.

## Parseurs — `src/parsers/`

| Fichier | Source | Détection |
|---|---|---|
| `degiroCsv.ts` | CSV « Transactions » DEGIRO, français ou anglais | en-tête avec date, produit et **quantité** (le relevé de compte n'en a pas) |
| `boursoramaPdf.ts`, `boursoramaNotice.ts` | avis d'opéré PDF : extraction du texte, puis lecture (pure) | texte « OPERATION DE BOURSE » |
| `boursoramaAccountCsv.ts` | relevé de compte CSV | en-têtes `Date Opération` + `Libellé Compte` |
| `ledgerCsv.ts` | export Ledger Live | en-têtes `Operation Date` + `Currency Ticker` |
| `tradeRepublicCsv.ts` | « Transaction export » Trade Republic | en-têtes `account_type`, `asset_class`, `transaction_id`, `original_currency` |
| `goldManual.ts` | saisie manuelle or | — |
| `savingsManual.ts` | saisie manuelle Livret A / cash, solde de départ | — |
| `shared.ts` | utilitaires communs | — |

`shared.ts` porte trois fonctions critiques :
- `parseFrenchNumber` — « 1 234,56 » → nombre ;
- `makeTransactionId` — identité d'une ligne ;
- `mergeTransactions` — fusion **par nombre d'occurrences**.

### Demande d'une nouvelle banque

`src/utils/anonymize.ts` (`anonymizeCsv`, pur) fabrique un extrait partageable
d'un export : l'en-tête est la première ligne de la largeur la plus fréquente
(ce qui précède, titulaire ou période, est anonymisé) ; une colonne n'est
gardée telle quelle que si toutes ses valeurs sont des codes en majuscules
**sans chiffre** (`BUY`, `EUR`), ou des libellés courts et répétés sous un
en-tête de type ou de catégorie. Le reste est remplacé : dates au même format,
chiffres et lettres brouillés en gardant la forme (zéros, signes et
séparateurs conservés), ISIN remplacés par un titre public du même pays,
textes libres par « Texte N ». Une ligne de chaque combinaison de codes passe
en premier, pour qu'une vente ou un dividende rare apparaisse.
`src/components/BankRequest.tsx` montre l'extrait, modifiable, et ouvre un
ticket GitHub prérempli (lien raccourci sous 7 500 caractères en retirant des
lignes).

### Ventes

Une vente est une `Transaction` à **quantité négative**. `amountEUR` vaut
**moins** le produit net des frais de vente (ce qui sort du portefeuille),
`grossLocal` moins le brut ; les frais restent positifs dans `brokerFeesEUR` /
`fxFeesEUR`. Ainsi :
- `buildPositions` (`replayLines`, ordre chronologique) sort les titres vendus
  au **prix moyen pondéré** de la ligne ; `realizedEUR` = produit net − coût
  moyen des titres vendus. Une ligne soldée disparaît des positions ; une
  vente au-delà des achats connus (export partiel) ne sort que ce qui est
  connu.
- `buildSummary` : gain = valeur − coût restant + réalisé ; pourcentage et
  CAGR rapportés au **total des achats** (coût restant + coût des titres
  vendus).
- TWR (`performance.ts`) et courbe (`wealthSeries.ts`) : la vente est un flux
  négatif ; une période où tout est vendu se clôt sur ce flux et repart au
  prochain achat. Les quantités ne descendent jamais sous zéro.
- `summarisePerAccount` : `costEUR` = apport net (achats − ventes), la valeur
  d'une ligne commune à deux comptes se répartit selon les titres détenus.
- Livret A et cash gardent leur quantité 1 par mouvement : un retrait n'est
  pas une vente.

### Frais : inclus partout, stockés différemment

Le coût d'une ligne se lit **toujours** par `costOf(tx)` (`src/utils/cost.ts`),
frais compris. Ce que contient `amountEUR` dépend de la source :

| Source | `amountEUR` | Contient les frais |
|---|---|---|
| DEGIRO | colonne 11 « Montant EUR » (brut converti) | **non** à l'achat : `costOf` les ajoute |
| PEA (PDF) | montant net débité | **oui** |
| Trade Republic | montant + frais + taxe | **oui** |
| Ledger | `costEUR + feesEUR` | **oui** (rangés dans `fxFeesEUR`) |
| Or | `prix unitaire × quantité` | sans objet (frais = 0) |
| Livret A / cash | montant du mouvement | sans objet (frais = 0) |

Le montant DEGIRO reste stocké brut parce qu'il fait partie de l'identifiant de la
ligne : le changer casserait la déduplication (voir `docs/DECISIONS.md`).

### Particularités par source

- **Trade Republic** : l'export mêle titres et compte espèces. Achats et
  ventes passent tels quels (voir Ventes). Les actions gratuites et leurs
  annulations, inscrites dans le désordre (parfois après la vente qui a soldé
  la ligne), se résument en un seul achat gratuit de leur net, daté de la
  première attribution ; au-delà de 45 jours d'écart, ce sont deux opérations. Le frais de souscription d'une introduction en bourse
  (`IPO_SUBSCRIPTION`) va à l'achat qui suit. Le résultat porte `supersedes`
  (les `transaction_id` du fichier) : à l'import, les lignes Trade Republic de
  même référence que le fichier ne rend plus telles quelles sont remplacées
  (les anciennes versions du parseur stockaient des achats réduits). Prix et coût en euros (Trade Republic exécute en euros) ; pour une
  action cotée en dollars, le PRU en devise des positions est alors le coût en
  euros au taux du jour (`calculations.ts`).

- **DEGIRO** : une quantité négative est une vente ; son produit net est
  « Montant EUR » moins frais AutoFX et courtage.
- **Boursorama PDF** : le bloc des totaux imprime tous les libellés puis toutes
  les valeurs ; `readTotals` lit donc la séquence de valeurs et déduit
  `frais = net − brut`. L'heure d'exécution est optionnelle dans la regex, car
  pdf.js et pdftotext n'ordonnent pas le texte pareil.
- **Boursorama compte** : seules les lignes du Livret A sont prises (colonne
  « Libellé compte ») ; un relevé d'un autre compte est refusé. Les lignes `*INTER.BRUTS` deviennent des transactions
  à `quantity: 0`, `amountEUR: 0` et `interestEUR` renseigné. La colonne
  « Solde » du fichier est **incohérente** quand plusieurs opérations partagent
  une date ; les opérations font foi et l'écart est signalé à l'import.
- **Ledger** : la contre-valeur est en USD **à la date de l'opération** ; elle
  est convertie au taux de ce jour-là (`buildRateLookup` appelle `/api/history`
  sur `EURUSD=X`). Le prix unitaire est déduit de la contre-valeur.
- **Or** : `coinValueEUR(coinId, ouncePriceUSD, eurUsdRate)` applique le poids
  d'or fin. `goldQuotes` fabrique une cotation synthétique par type de pièce,
  `goldHistory` fait de même sur l'historique.

## Calculs — `src/utils/`

### Ordre des calculs

`allTransactions` (telles que stockées) → `applySplits` (actions d'aujourd'hui) →
`buildPositions`, `computePerformance`, `buildWealthSeries`. Rien ne calcule sur
les lignes stockées.

### `calculations.ts`

- `toEur(montant, devise, rates)` — `rates` = unités par 1 EUR ; `null` si le taux
  est inconnu.
- `positionKey(tx)` — `tx.symbol || tx.isin || tx.productName` : la seule
  définition de la ligne à laquelle appartient une transaction.
- `buildPositions(txs, symbols, quotes, rates)` — rejoue chaque ligne dans l'ordre
  (`chronological`, `src/utils/order.ts` : à heure égale, du bas du fichier vers le
  haut, une vente attendant l'achat inscrit à côté d'elle), puis valorise.
  `priced` vaut `false` sans cours ou sans taux de change : ni valeur, ni gain.
  `annualPercent` est le taux de rentabilité interne de la ligne, au-delà d'un an.
- `buildSummary(positions, txs)` — totaux sans les titres non cotés
  (`unpricedCostEUR`), frais, gain rapporté au total des achats. Existe encore quand
  tout est vendu.
- `summarisePerAccount(txs, positions)` — par compte : valeur, apport net
  (`costEUR`), total des achats (`boughtEUR`, base des pourcentages).

### `valuation.ts` et `performance.ts` — TWR

`createValuer` donne le prix d'un titre en euros à une date : dernier cours connu,
taux de change du jour, `null` si la devise est inconnue. Le TWR et la courbe de
patrimoine s'en servent tous les deux.

`computePerformance(input)` renvoie `{ series, diagnostics }`. Pour chaque jour :
1. les mouvements du jour, nets par titre, entrent dans `holdings` ; achats et
   ventes s'ajoutent à `paidIn` et `takenOut` ;
2. le portefeuille est valorisé ;
3. si un titre n'a aucun prix, le jour est **ignoré mais les flux sont
   conservés** pour le jour suivant ;
4. `rendement = (valeur + ventes) / (valeurVeille + achats)`, chaîné
   multiplicativement : un achat travaille dès le début de sa journée.

Les indices (`^GSPC`, `^NDX`) sont convertis en euros puis lus par
`carryForward` : un marché américain fermé ne supprime pas une journée européenne.

`diagnostics` expose `skippedDays`, `unappliedCashFlow`, `outliers` (variation
quotidienne > 12 points) et `pointCount`. Un portefeuille sain affiche des zéros.

**Garde connue** : un rendement quotidien `<= 0` est ignoré plutôt que chaîné.

### `exposure.ts`, `marketIndexes.ts`
Ouvre chaque fonds et ajoute son contenu aux actions détenues en direct. Les
profils viennent de `/api/profile` (`useProfiles`). Yahoo ne donne pas les pays d'un
fonds : `indexOf` reconnaît l'indice à son nom et rend sa répartition publiée. Un
fonds sans lignes publiées (à réplication synthétique) emprunte celles d'un fonds sur le même indice
(`proxy`). Une société est reconnue à son nom (`companyId`), seule chose commune à ses
cotations.

### `recap.ts`
`monthTotals` : versé et gagné par mois, lus dans la courbe du patrimoine.
`monthLines` : gain de chaque titre sur un mois, ventes comprises.

### `projection.ts`

- `annualisedReturn(flows, currentValue)` — TRI résolu par **bissection**
  (200 itérations, bornes −0,99 à 10) sur la valeur future des flux datés.
  Renvoie `null` si la racine n'est pas encadrée.
- `wealthStats(transactions, currentValue)` — apports, gain et, au-delà d'un an
  seulement, le rythme annuel (`pace`). Un solde de départ n'est pas compté comme
  de l'épargne de l'année.
- `project(...)` — capitalisation sur 10 ans avec apport annuel constant, plus
  une bande à ±2 points de rendement.

### `loans.ts` — emprunts

`buildLoanSchedule(loan)` produit l'échéancier mois par mois : taux mensuel =
taux nominal / 12, intérêts arrondis au centime, mensualité constante calculée
à la fin du différé sur le capital qui reste, dernière échéance qui solde les
arrondis. En différé partiel on ne paie que les intérêts ; en différé total
ils s'ajoutent au capital. Les échéances tombent chaque mois à partir de la
date de déblocage (même jour, ramené à la fin du mois si besoin).

`loanStatus(loan, schedule, today)` en tire le capital restant dû, le déjà
remboursé, les intérêts payés, les échéances restantes et le coût total
(intérêts, capitalisés compris, assurance et frais). `debtOn` et `totalDebtOn`
donnent la dette à une date : zéro avant le déblocage et après la dernière
échéance. `paymentMismatch` signale une mensualité calculée qui s'écarte de plus
de 5 centimes de celle de la banque.

Validé sur des cas publics (100 000 € à 3 % sur 20 ans = 554,60 € ; 10 000 € à
5 % sur un an = 856,07 €) et contre une implémentation indépendante, échéance
par échéance, pour chaque option.

### `wealthSeries.ts`

`buildWealthSeries` calcule la valeur quotidienne du patrimoine (positions au
cours de clôture converties en euros, plus l'épargne et le cash) ;
`src/utils/strata.ts` en tire une série par classe d'actifs (`buildStrata`), les
périodes (`spanStart`) et la part versée ou gagnée (`summariseSpan`).

### `store.ts`

Lecture/écriture `localStorage`, chaque accès protégé par `try/catch`.

| Clé | Contenu |
|---|---|
| `portfolio.transactions.v2` | toutes les transactions |
| `portfolio.imports.v2` | historique des imports |
| `portfolio.symbols.v1` | cache ISIN → symbole |
| `portfolio.savings.v1` | solde Livret A saisi à la main |
| `portfolio.loans.v1` | emprunts |
| `portfolio.market.v1` | derniers cours, taux et divisions connus (cache, hors sauvegarde) |

Les lignes des versions passées sont mises au modèle actuel à chaque lecture
(`src/utils/upgrade.ts`) : navigateur, fichier de sauvegarde, copie Drive.

`clearLegacyData()` supprime les clés `v1` obsolètes au démarrage.

### `formatters.ts`

`formatEUR`, `formatMoney`, `formatNumber`, `formatQuantity` (décimales
adaptatives pour la crypto), `formatHolding`, `formatCompactEUR`,
`formatCompactNumber` (capitalisation, volume), `readableTextOn` (noir ou blanc
selon la luminosité d'un fond).

Le module porte aussi le drapeau du **mode discret** (`setDiscreet`,
`isDiscreet`). Quand il est levé, `formatEUR`, `formatCompactEUR`,
`formatQuantity` et `formatHolding` renvoient `•••` ; `formatNumber`,
`formatCompactNumber` et `formatMoney` (prix unitaires, cours de marché) sont
inchangés. Un prix public affiché en euros (cours de l'or) passe donc par
`formatMoney(x, 'EUR')`, pas par `formatEUR`.

### `input.ts` et `dates.ts`

`parseDecimalInput` lit un montant saisi dans un formulaire (« 1 234,56 »,
« 1.234,56 », « 1234.56 ») et renvoie `NaN` s'il est illisible : un
`parseFloat` direct lisait « 1 200 » comme 1. Tous les formulaires s'en servent.
`localToday` et `toLocalISODate` donnent la date du jour **locale** ;
`toISOString` donnerait la veille entre minuit et 2 h en France.

## Exécutable

`npm run package` enchaîne trois étapes :
1. `npm run build` produit l'interface dans `dist/`, puis
   `scripts/third-party-licenses.mjs` y écrit `THIRD_PARTY_LICENSES.txt` : les
   licences de chaque dépendance de production (lues via `package-lock.json`,
   texte compris, y compris les licences d3 que `victory-vendor` range dans ses
   sous-dossiers) et celle de Bun (`scripts/licenses/bun.md`), dont le moteur
   JavaScriptCore est sous LGPL ;
2. `scripts/embed-dist.mjs` la convertit en module JavaScript
   (`build/embedded-assets.js`, fichiers encodés en base64), en **excluant**
   tout fichier de données qu'un build local aurait copié depuis `public/` ;
3. `scripts/package.mjs` compile `server/standalone.js` avec Bun pour
   Windows x64, macOS arm64 et x64, Linux x64, dans `release/`.

L'interface embarquée en mémoire évite toute API d'asset propre à Bun : le même
`standalone.js` tourne sous Node (`npm start`) et une fois compilé.

Au lancement, `standalone.js` écoute sur `127.0.0.1:4719` et ouvre le navigateur
(`start`, `open` ou `xdg-open`). Si le port est pris, il interroge
`/api/health` : si c'est déjà l'application, il rouvre simplement l'onglet ;
sinon il affiche l'erreur et attend Entrée, pour qu'une fenêtre ouverte par
double-clic ne disparaisse pas avant qu'on l'ait lue. `--no-browser` désactive
l'ouverture (tests en CI).

Le pied de page de l'application pointe vers le code source (`SOURCE_URL` dans
`App.tsx`, qu'une version modifiée doit faire pointer vers son propre code,
AGPL §13) et vers `/THIRD_PARTY_LICENSES.txt`. Ce second lien ne fonctionne
qu'avec `npm start` et l'exécutable : en `npm run dev`, le fichier n'est pas
servi.

`.github/workflows/release.yml` : sur un tag `v*`, la CI fabrique les quatre
exécutables sur Linux, lance ceux de Windows, macOS arm64 et Linux sur leur
système (réponse de `/api/health` et de la page), puis publie la release avec
`.github/release-notes.md`. Le binaire macOS Intel n'est pas testé en CI.

## Version en ligne

- **Interface** : `.github/workflows/pages.yml` construit avec
  `--base=/portfolio-tracker/` et `VITE_API_BASE=<RELAY_URL>/api`, refuse tout
  fichier de données dans `dist/`, puis publie sur GitHub Pages. Le job est
  ignoré tant que la variable de dépôt `RELAY_URL` n'existe pas.
- **Relais des cours** : `vercel.json` (aucun build, page d'accueil statique
  `vercel/index.html`, toutes les routes `/api/*` vers la fonction) et
  `api/index.js`, qui monte `server/api.js` derrière un filtre d'origine
  (`ALLOWED_ORIGINS`) posant `Access-Control-Allow-Origin`.
- `src/api/stockApi.ts` lit `VITE_API_BASE` (`/api` par défaut) ; son message
  d'erreur réseau parle du relais en ligne, du serveur local sinon.
- Fichiers de `public/` adressés par `import.meta.env.BASE_URL` : `oauth.html`,
  `confidentialite.html`, `THIRD_PARTY_LICENSES.txt`, `Transactions.csv`.

## Gestion de l'état — `src/hooks/usePortfolio.ts`

Assemble trois hooks : `usePortfolioStore` (données et stockage ; chaque `commit…`
repart de ce qui est stocké, et l'événement `storage` suit les autres onglets),
`useMarketData` (cours : cache au démarrage, chargement complet quand quelque chose
de nouveau est à coter, cours du jour toutes les 5 minutes à l'écran) et
`useDriveSync`. Il prend un `scope` (`'all'` ou un compte) et expose notamment :

- `allTransactions` — tout ; `transactions` — filtré par scope **et privé
  d'épargne** (le Livret A n'est pas un investissement) ;
- `positions` (scopé) et `allPositions` (tout, pour Patrimoine, Or, Données) ;
- `summary`, `history`, `spHistory`, `ndxHistory`, `fxHistory`, `rates`,
  `symbols`, `imports`, `accountsPresent`, `unresolvedIsins` ;
- actions : `importFiles`, `addGoldEntry`, `addSavingsDeposit`,
  `addCashMovement`, `setBrokerCash`, `setSavingsBalance`, `removeTransaction`,
  `removeTransactionsAt`, `setLineSymbol`, `exportBackup`, `restoreBackup`,
  `resetData` ; `prices` (heure, erreur, titres sans cours, `refresh`).

**Amorçage** : l'état initial est lu une seule fois depuis le `localStorage`
(`readStoredPortfolio`, initialiseurs paresseux de `useState`) ; l'effet de
montage ne fait qu'écrire (migration du solde Livret A orphelin, clés
obsolètes) et lancer les requêtes. Au tout premier lancement (ou après
réinitialisation), si un fichier `public/Transactions.csv` existe localement,
il est lu et importé (`readBundledCsv`) ; il est ignoré par git, et son absence
laisse simplement l'application vide. Ensuite le `localStorage` fait foi.

**Données de marché** (`src/utils/marketData.ts`) : `loadMarketData` ne repart que
si la liste à coter change (`watchlist`). Un compteur (`loadId`) écarte le résultat d'un chargement
dépassé par un plus récent, pour qu'une réponse lente n'écrase pas des données
à jour.

**Cotations synthétiques** : or, Livret A et cash n'ont pas de cours de marché.
Leurs `StockQuote` sont fabriquées dans le hook (`goldQuotes`, `savingsQuote`,
`cashQuotes`) et injectées dans le tableau passé à `buildPositions`, si bien que
le reste du code les traite comme n'importe quelle ligne. Le solde du Livret A
vient de `savingsBalance` (`savingsManual.ts`), partagé avec la page Épargne :
intérêts d'un relevé importé, sinon solde saisi plus ce qui a bougé depuis, sinon
somme versée.

`useTheme.ts` gère le thème (classe `dark` sur `<html>`, posée avant l'affichage
par `useLayoutEffect`, mémorisée). Les couleurs sont des rôles CSS définis dans
`src/index.css` : les graphes SVG les suivent sans être prévenus.

`useRoute.ts` range la page affichée dans l'adresse (`#/placements`) : le bouton
retour du téléphone revient à la page précédente, un rechargement reste sur place.
`useGoal.ts` garde l'objectif (clé `portfolio.goal.v1`, propre à l'appareil :
ni sauvegardé, ni synchronisé).

`useDiscreet.ts` pilote le mode discret (clé `portfolio.discreet.v1`). Il pose le
drapeau des formateurs **de façon synchrone**, à l'initialisation et au clic,
puis déclenche le re-rendu d'`App` : posé dans un effet, le drapeau arriverait
après le rendu et la page s'afficherait une fois avec l'état précédent.

## Pages et composants

| Page | Fichier | Contenu |
|---|---|---|
| Patrimoine | `src/pages/Wealth.tsx` | total et courbe, répartition, séance du jour, bilan du mois, objectif, projection et simulateur ; avec un emprunt, patrimoine net |
| Placements | `src/pages/Investments.tsx` | titres en liste ou en carte, performance face aux indices, comptes, frais |
| Or | `src/pages/Gold.tsx` | cours de l'or, saisie d'achats, lignes enregistrées |
| Épargne | `src/pages/Savings.tsx` | Livret A et cash : soldes, saisie, mouvements |
| Emprunts | `src/pages/Loans.tsx` | une carte par prêt ; courbe, coût et échéancier dans `LoanSheet`, saisie dans `LoanForm` |
| Données | `src/pages/Data.tsx` | import, puis une ligne par réglage, chacun dans son panneau (`components/datapage/`) |

Un appui sur un titre, dans la liste, la carte ou la recherche, ouvre
`PositionSheet`, une fiche à la Google Finance : cours et variation, courbe sur 1 j, 5 j, 1 m,
6 m, YTD, 1 a, 5 a et Max, statistiques du jour. `src/utils/instrumentChart.ts`
retrouve la ou les dernières séances à partir des horaires publiés par Yahoo
(Yahoo renvoie quelques jours de plus pour survivre aux week-ends et aux jours
fériés), écarte le pré-marché et dessine l'après-clôture en gris pour « 1 j »,
et traite une crypto en fenêtres glissantes de 24 h. L'or n'a pas de courbe : son
cours est calculé par l'application.

Composants : `components/ui/` (briques communes : `Section`, `Fact`, `Sheet`,
`Segmented`, `Row`, `Hero`, `Ring`, `SmoothChart`, `Icon`, `LineList`,
formulaires), `components/shell/` (navigation,
recherche, accueil d'un appareil vide), `components/entry/` (tout ce qui
s'ajoute : `AddSheet`, `ImportZone`, `FileDrop`, `MovementForm`, `GoldForm`),
`components/home/` et `components/placements/` (blocs de ces deux pages),
`PositionSheet` (fiche d'un titre).

`src/App.tsx` porte l'en-tête, la navigation, les panneaux et les messages.

## Flux d'une transaction, de l'import à l'affichage

1. **Dépôt** d'un fichier sur la page Données (`DataPage`), ou saisie manuelle.
2. **Aiguillage** dans `parseFile` (`src/utils/importFiles.ts`) : PDF → Boursorama
   (pdf.js est chargé à ce moment-là, par `import()`, pas au démarrage) ;
   sinon détection au contenu Ledger → relevé Boursorama → DEGIRO.
3. **Parsing** : le parseur renvoie `ParseResult { transactions, warnings }`,
   chaque ligne normalisée en `Transaction` avec un `id` calculé.
4. **Fusion** : `mergeTransactions` compare les occurrences par `id` et ne garde
   que le surplus. Un `ImportRecord` est écrit.
5. **Persistance** : `saveTransactions` écrit dans `localStorage`.
6. **Résolution des symboles** : `ensureSymbols` demande `/api/resolve` pour les
   ISIN inconnus, puis met en cache.
7. **Données de marché** : `loadMarketData` récupère cours, taux et historiques
   (plus `GC=F` pour l'or), et fabrique les cotations synthétiques.
8. **Positions** : `buildPositions` regroupe et valorise ; `buildSummary` totalise.
9. **Affichage** : les pages consomment `positions` / `allPositions` ; les
   graphes recalculent leurs séries (`computePerformance`, `buildStrata`).

## Intégrations externes

- **Yahoo Finance** via `yahoo-finance2` — API non officielle, sans garantie.
  Symboles utilisés : actions/ETF résolus par ISIN, `BTC-EUR`/`ETH-EUR`… pour la
  crypto, `GC=F` pour l'or, `EUR<DEVISE>=X` pour le change, `^GSPC` et `^NDX`
  pour les indices.
- **Caisse des Dépôts** (données ouvertes) — taux du Livret A, indicatif.

- **Google (facultatif)** — connexion OAuth et API Drive, appelées directement
  par le navigateur, seulement si la synchronisation est activée.

Rien d'autre : la police est embarquée dans l'application, aucun script ni service tiers. Hors
synchronisation, le navigateur ne parle qu'au serveur local, qui ne transmet que
des codes de titres, de devises et d'indices.

## Synchronisation Google Drive

Trois pièces, du plus pur au plus concret :

- `src/utils/sync.ts` — `mergeThreeWay(base, local, remote)` : transactions
  comptées par identifiant (jumeaux compris) ; pour chaque identifiant, la
  base plus le plus grand ajout moins la plus grande suppression des deux
  côtés, si bien qu'un relevé importé sur deux appareils n'est pas doublé et
  qu'une suppression se propage. Emprunts et imports par `id` : le côté qui a
  modifié gagne, une modification l'emporte sur une suppression. Sans base,
  union (`mergeBackup`). `runSync(store, local, base)` lit la copie, fusionne,
  écrit si elle a bougé et recommence (3 fois au plus) sur `ConflictError`.
- `src/api/googleDrive.ts` — `authorize` (fenêtre Google, `response_type=token`,
  champ d'application `drive.file`, réponse relayée par `public/oauth.html`
  sur le canal `portefeuille-oauth`, vérification du `state`), `driveStore`
  (fichier `portefeuille.json` dans un dossier visible « Portfolio Manager »,
  créé au premier envoi ; retrouvé même déplacé, car `drive.file` ne montre
  que ce que l'appli a créé ; version relue avant chaque écriture ; « supprimer
  la copie » la met à la corbeille et laisse le dossier), `revoke`. `GOOGLE_CLIENT_ID` vide : la synchro n'est pas
  proposée.
- `src/hooks/useDriveSync.ts` — appelé par `usePortfolio` avec les données et
  `applyData`. Jeton dans le `sessionStorage` de l'onglet
  (`portefeuille.driveToken`, une heure) : un rechargement garde la connexion
  et met à jour depuis Drive à l'ouverture. Statut `unavailable`, `off`,
  `signed-out`, `syncing`, `synced` ou `error`, plus `pending` (changements
  locaux absents de Drive, symboles exclus : ce n'est qu'un cache). Rien ne
  part sans clic : `prompt` vaut `restore` (appareil vide), `push` (changements
  à envoyer) ou `pull` (page ouverte sans connexion), affiché par
  `src/components/SyncPrompt.tsx` ; « Plus tard » attend le changement
  suivant. Un appareil vide synchronise sans base : il prend la copie telle
  quelle, son vide n'est jamais lu comme des suppressions. Une modification
  faite pendant un aller-retour est fusionnée par-dessus.
  Réglages dans `portfolio.sync.v1`, base dans `portfolio.syncBase.v1`.

Interface : carte « Synchronisation Google Drive » de la page Données, et
bouton au logo Drive (`src/components/DriveIcon.tsx`, dessiné dans l'appli) en
haut de l'écran : il connecte, reconnecte ou synchronise en un clic ; un point
signale des modifications à envoyer. Configuration du client Google :
`docs/GOOGLE_DRIVE.md`.

## Authentification, import/export

- **Authentification** : aucune.
- **Import** : décrit ci-dessus.
- **Sauvegarde** (`src/utils/backup.ts`, carte « Sauvegarde » de la page
  Données) : un fichier JSON `{ app: 'portfolio-tracker', version, exportedAt,
  data }`, où `data` = transactions, historique des imports, symboles résolus,
  solde Livret A saisi et emprunts. Les préférences (thème, mode discret)
  restent propres à chaque appareil.
  - `createBackup` l'écrit ; `parseBackup` valide **chaque** ligne avant toute
    restauration et refuse un fichier d'une version plus récente ;
  - `mergeBackup` ajoute ce qui manque sans rien modifier : transactions par
    `mergeTransactions` (jumeaux comptés), emprunts et imports par `id`,
    symboles et solde saisi seulement s'ils manquent. Une suppression faite sur
    un appareil n'est donc pas transmise par une fusion ;
  - `usePortfolio.restoreBackup(backup, 'merge' | 'replace')` écrit tout dans
    le stockage avant de mettre l'état à jour.
  Changer la forme de `BackupData` impose d'incrémenter `BACKUP_VERSION` et de
  savoir relire les versions précédentes.
