# TODO

Rien ici n'est engagé. Les sections séparent les corrections des idées.
Détails des problèmes : `docs/PROJECT_STATUS.md`, section *Known issues*.

## 🔴 Critical

### Vérifier `dist/` avant tout déploiement
*Risque — confidentialité.*
`public/Transactions.csv` n'est plus versionné, mais s'il existe localement, un
`vite build` le copie dans `dist/` avec l'historique réel des ordres.
Fichiers : `public/Transactions.csv`, `src/hooks/usePortfolio.ts`
(`readBundledCsv`). L'exécutable est déjà protégé (`scripts/embed-dist.mjs`).
Dépendance : uniquement si un déploiement est envisagé.

## 🟠 High

### Synchronisation entre appareils — étapes 2 et 3
*Fonctionnalité planifiée, plan validé par l'auteur.* L'étape 1 (fichier de
sauvegarde, `src/utils/backup.ts`) est faite. L'étape 2 est **codée et testée
avec un faux Google** : il reste à créer le client Google Cloud
(`docs/GOOGLE_DRIVE.md`), à inscrire son identifiant dans `GOOGLE_CLIENT_ID`,
puis à essayer avec un vrai compte sur deux appareils.

**Étape 2 — Google Drive.** Faite dans le code (voir `docs/ARCHITECTURE.md`,
section Synchronisation). Décisions : appels à Google seulement une fois la
synchro activée, sans script Google ; pas de chiffrement.

**Étape 3 — interface en ligne.** En service :
`https://edouardlexx.github.io/portfolio-tracker/`, relais
`https://portfolio-tracker-delta-khaki.vercel.app` (variable `RELAY_URL`).
Reste : **publier l'appli Google** (aujourd'hui « En test », seuls les
utilisateurs tests peuvent synchroniser) — Branding : page d'accueil, règles
de confidentialité (`confidentialite.html`), domaine `edouardlexx.github.io`
vérifié dans Google Search Console (fichier HTML à déposer dans `public/`).
Voir `docs/GOOGLE_DRIVE.md`.

### Ventes : ce qui reste
Les ventes DEGIRO et Trade Republic sont gérées (prix moyen pondéré, plus-value
réalisée nette de frais, comptée dans le gain). Restent :
- les avis de **vente** du PEA Boursorama (PDF) : encore ignorés, faute d'un
  exemple réel pour en lire les totaux sans deviner ;
- les `OUT` Ledger : des envois, pas forcément des ventes ; toujours ignorés,
  sauf les transferts entre comptes de l'utilisateur. À décider avec l'auteur.

## 🟡 Medium

### Choisir la cotation de la place d'exécution
*Bug — affichage.*
Un ETF irlandais acheté en euros à Amsterdam (place `XAMS`) peut être résolu
vers sa cotation londonienne en dollars (suffixe `.L`). La valeur reste juste
(même fonds, converti), mais le PRU s'affiche en dollars avec le montant en
euros. Le CSV DEGIRO donne la place d'exécution : s'en servir pour préférer la
bonne cotation (`XAMS` → `.AS`, `XPAR` → `.PA`…).
Fichiers : `server/api.js` (`/api/resolve`, fonction `score`),
`src/parsers/degiroCsv.ts`.

### Rafraîchir les pays des indices
*Entretien.* `src/utils/marketIndexes.ts` porte des poids datés (`WEIGHTS_AS_OF`). À
relire une ou deux fois par an sur les fiches MSCI et STOXX.

### Vérifier sur de vrais fichiers
*Vérification.* Trois lectures n'ont été testées que sur des fichiers inventés :
l'export DEGIRO en anglais, les quantités à quatre chiffres des avis Boursorama
(« 1 250 »), et l'enregistrement d'un split par DEGIRO ou Trade Republic.

## 🟢 Low

### Suivre la prime numismatique de l'or
Les pièces sont valorisées au poids d'or fin ; elles s'échangent au-dessus.
Aujourd'hui contourné en saisissant le montant réellement payé.

### Revoir la garde sur les rendements quotidiens négatifs
`computePerformance` ignore un rendement quotidien `<= 0` au lieu de le chaîner.
Protège des valeurs nulles, mais écarterait aussi une journée réellement
catastrophique.
Fichier : `src/utils/performance.ts`.

### Remboursements anticipés
*Fonctionnalité — emprunts.*
Remboursement partiel en cours de prêt, avec réduction de la durée ou de la
mensualité : recalculer l'échéancier à partir de la date du remboursement.
Fichiers : `src/types/index.ts` (`Loan`), `src/utils/loans.ts`,
`src/pages/Loans.tsx`.

### Prêts immobiliers
*Fonctionnalité — emprunts.*
Écartés tant que la valeur du bien n'est pas suivie : sans elle, le patrimoine
net serait fortement sous-évalué. À faire avec la classe Immobilier (déjà
annoncée sur Patrimoine).

### Monter les actions GitHub hors de Node 20
*Maintenance — CI.*
`actions/checkout`, `setup-node`, `upload-artifact`, `download-artifact` en
`@v4` tournent sur Node 20, déprécié par GitHub. Passer aux versions suivantes
quand la CI l'exige, puis relancer une release de test.
Fichier : `.github/workflows/release.yml`.

### Signer les exécutables
*Amélioration — confiance.*
Sans signature, Windows et macOS avertissent au premier lancement. Signature
Windows (certificat payant) et notarisation Apple (programme développeur à
99 $/an) à ajouter dans `.github/workflows/release.yml`.

## Future ideas

Discutées, non engagées. Ne pas traiter comme des tâches.

- **Hébergement distant.** Options examinées : Tailscale vers le poste (gratuit,
  données non exposées, PC allumé requis), Vercel ou Netlify en gratuit
  (backend à découper en fonctions serverless), Render (réveil lent).
  Explicitement reporté : priorité à un fonctionnement local propre.
- **Classes d'actifs supplémentaires** — immobilier, assurance-vie, comptes
  courants. Déjà annoncées en pointillés sur la page Patrimoine
  (`src/pages/Wealth.tsx`, tableau `CLASSES`), aucune n'est implémentée.
- **Suivi des dividendes.** Présents dans l'export Trade Republic (ignorés à
  l'import) et dans le relevé de compte DEGIRO, absents des avis Boursorama.
- **Découpage du bundle.** pdf.js est déjà chargé à la demande ; le script
  principal (≈ 420 ko depuis le retrait de Recharts) reste sous
  l'avertissement de 500 ko de Vite.
