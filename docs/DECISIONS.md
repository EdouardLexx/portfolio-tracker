# Decisions

Décisions structurantes, celles dont l'ignorance ferait casser quelque chose.
Chacune est vérifiable dans le code cité. Les points non tranchés dans le code
sont marqués **à confirmer**.

## Modèle de transaction unique pour toutes les sources

### Decision
Toute source se normalise en `Transaction` (`src/types/index.ts`). Les pages,
calculs et graphes ne connaissent que ce type ; les spécificités d'un courtier
s'arrêtent à son parseur dans `src/parsers/`.

### Reason
Six comptes, quatre formats de fichiers et deux saisies manuelles. Sans forme
commune, chaque écran aurait dû connaître chaque format.

### Alternatives
Un modèle par source avec conversion à l'affichage : rejeté, la logique de
conversion se serait dupliquée dans chaque graphe.

### Consequence
Ajouter une source revient à écrire un parseur et à le brancher dans
`importFiles`. L'interface s'adapte seule. En contrepartie, le modèle doit
accueillir des cas hétérogènes, d'où les champs optionnels `symbol` et
`interestEUR`.

## Déduplication par nombre d'occurrences, pas par présence

### Decision
`mergeTransactions` (`src/parsers/shared.ts`) groupe par `id` et conserve
`max(occurrences existantes, occurrences du fichier)`.

### Reason
Un courtier éclate un ordre en plusieurs lignes d'exécution **strictement
identiques** — par exemple quatre lignes d'un même ordre, avec mêmes date,
heure, quantité, cours et montant. Dédupliquer sur le contenu les
aurait fusionnées en une seule et fait disparaître trois achats réels.

### Alternatives
Clé sur la seule référence d'ordre : insuffisante, les fills la partagent.
Hachage de la ligne entière : écrase les jumeaux légitimes.

### Consequence
Ré-importer un export complet n'ajoute rien ; un export partiel n'ajoute que le
surplus. Corollaire important : **plusieurs transactions partagent un `id`**,
donc toute suppression doit viser une position, pas un identifiant.

## Suppression de lignes par position, jamais par identifiant

### Decision
`removeTransactionsAt(indices)` (`src/hooks/usePortfolio.ts`) supprime par index
dans `allTransactions`. `removeTransaction(id)` ne retire que la **première**
occurrence.

### Reason
Conséquence directe de la décision précédente : un `filter(t => t.id !== id)`
aurait effacé les quatre lignes jumelles d'un coup.

### Consequence
La page Données transporte l'index de chaque ligne avec la ligne elle-même. Une
suppression accidentelle se rattrape en réimportant le fichier d'origine,
puisque la fusion rétablit le compte d'occurrences manquant.

## Agrégation par symbole puis ISIN, jamais par nom

### Decision
Clé de position : `tx.symbol || tx.isin || tx.productName`
(`buildPositions`, `src/utils/calculations.ts`).

### Reason
Un ETF peut changer de nom sans changer d'ISIN : c'est arrivé à toute la gamme
Lyxor après son rachat par Amundi, dont les fonds sont passés d'un préfixe
« LYX » à « AMUN ». Des relevés d'années différentes portent alors deux noms pour
le même titre ; regrouper par nom aurait créé deux positions pour une seule
ligne réelle.

### Consequence
Le repli sur `productName` ne sert qu'aux lignes sans ISIN ni symbole.
`positionKey` en est l'unique définition.

## TWR pour la performance, distinct de la plus-value

### Decision
Le graphe Performance affiche un rendement pondéré par le temps
(`src/utils/performance.ts`), pas le rapport valeur/coût affiché sur les tuiles.

### Reason
Un indice ne reçoit pas de virements. Sans neutraliser les apports, la courbe
monterait à chaque versement et la comparaison au S&P 500 n'aurait aucun sens.

### Alternatives
Rapport valeur/versements : simple mais incomparable à un indice. TRI : déjà
utilisé pour la projection, mais impropre à une courbe quotidienne.

### Consequence
Deux chiffres différents coexistent volontairement dans l'interface (par exemple
un TWR nettement supérieur à la plus-value latente). L'écart est réel : le TWR
pèse chaque période à égalité, la plus-value pèse en euros, donc un gain réalisé
quand peu d'argent était investi compte beaucoup dans l'un et peu dans l'autre.
Ne pas « corriger » l'un vers l'autre.

## Report des flux et des indices dans le calcul TWR

### Decision
Un jour non valorisable conserve ses flux dans `pendingCashFlow`, appliqués au
premier jour valorisable suivant. Les indices sont lus par `carryForward`.

### Reason
Bug corrigé et mesuré : sur un titre à prix strictement constant avec un achat un
jour férié américain, le calcul précédent annonçait **+100 %** au lieu de 0 %.
Le versement était compté comme une performance, et les journées européennes
ouvertes alors que Wall Street était fermé disparaissaient de la série.

### Consequence
Le PEA gagne environ deux points de TWR par rapport au calcul précédent, et le
nombre de points de la série augmente sensiblement. `computePerformance` renvoie
des `diagnostics` pour détecter un retour du problème.

## Conversion au taux de change du jour, pas au taux courant

### Decision
Les séries historiques convertissent chaque journée au taux de `EUR<DEVISE>=X`
de cette journée (`performance.ts`, `WealthChart.tsx`, `ledgerCsv.ts`).

### Reason
Les apports sont des montants en euros réels et datés. Les valoriser au taux du
jour ferait apparaître une performance de change qui n'a jamais existé.

### Consequence
Une requête d'historique supplémentaire par devise étrangère.

## Calculs financiers hors composants React

### Decision
`calculations.ts`, `performance.ts` et `projection.ts` sont des fonctions pures ;
les composants ne font qu'appeler et afficher.

### Reason
Le calcul TWR était initialement enfermé dans un `useMemo`, donc invérifiable
autrement qu'à l'œil. L'extraction a permis de le confronter à des cas dont la
réponse est connue, et c'est ainsi que le bug de report a été prouvé.

### Consequence
Ces modules sont testés (`npm test`), et les tests tournent avant toute
publication.

## Intérêts séparés du prix de revient

### Decision
Les intérêts bancaires sont portés par `interestEUR`, distinct de `amountEUR`.
Les lignes d'intérêts ont `quantity: 0` et `amountEUR: 0`
(`boursoramaAccountCsv.ts`).

### Reason
Un intérêt augmente le solde sans être un versement. Le compter dans le coût
ferait disparaître le gain.

### Consequence
Solde Livret A = versements nets + intérêts. Les lignes d'intérêts sont inertes
pour les positions et pour les apports de la projection.

## Les opérations font foi, pas la colonne « Solde » du relevé

### Decision
Le solde du Livret A est recalculé depuis les opérations ; l'écart avec la
colonne « Solde » du fichier est signalé à l'import
(`boursoramaAccountCsv.ts`).

### Reason
Sur un export réel, une part significative des lignes ne suit pas le cumul, en
particulier quand plusieurs opérations partagent une date, et l'écart final est
bien trop grand pour s'expliquer par un arrondi.

### Alternatives
Faire confiance à la colonne : rejeté, elle est démontrablement incohérente.
Trancher en silence : rejeté, l'utilisateur doit pouvoir vérifier.

### Consequence
Un avertissement apparaît à chaque import de ce relevé tant que l'écart persiste.

## Or valorisé au poids d'or fin

### Decision
Une pièce vaut son contenu en or pur, calculé depuis `GC=F` (USD l'once)
converti en euros (`goldManual.ts`, `COIN_SPECS`). Une pièce de 20 francs de
l'Union latine pèse 6,45161 g à 900/1000, soit 5,80645 g d'or fin.

### Reason
Aucune cotation n'existe pour une pièce ; le métal en a une.

### Consequence
La prime numismatique n'est pas suivie : une pièce achetée chez un numismate a
coûté davantage que son poids d'or. Le formulaire permet donc de saisir le
montant réellement payé, faute de quoi le coût est sous-estimé et la performance
surévaluée.

## Persistance en localStorage, sans base ni compte

### Decision
Tout vit dans le `localStorage` du navigateur, sous des clés versionnées
(`src/utils/store.ts`). Aucune authentification.

### Reason
Application locale et mono-utilisateur. Une base de données aurait imposé un
serveur d'état, des sauvegardes et une authentification pour un seul usager.

### Consequence
Les données ne suivent ni d'un navigateur à l'autre, ni d'un appareil à l'autre,
et disparaissent si l'on efface les données du site. La sauvegarde par fichier et
la synchronisation Google Drive compensent (voir plus bas).

## Graphiques maison plutôt que Recharts

### Decision
Un seul composant, `src/components/ui/SmoothChart.tsx`, dessine toutes les courbes
en SVG. Recharts est retiré.

### Reason
Recharts 2.15 (comme la 3) ne rendait pas ses formes sous React 19 avec les
animations actives : l'interface restait figée. Il pesait aussi la moitié du
script. Un tracé maison glisse d'une période à l'autre, se lit au doigt comme au
clavier, et ne montre que ce qu'on lui demande.

### Alternatives
D3 ou une autre librairie : davantage de code embarqué pour une courbe et une
bande.

### Consequence
Le lissage (`src/utils/smoothPath.ts`) ne dépasse jamais les valeurs. L'option
`soft` arrondit en plus les marches des versements : la courbe est alors une
lecture douce, le chiffre affiché reste exact.

## Taux du Livret A indicatif, non utilisé dans les calculs

### Decision
Le taux est récupéré auprès de la Caisse des Dépôts et affiché, mais aucun
intérêt n'en est déduit.

### Reason
Le taux change en cours d'année et se capitalise par quinzaines. Le solde issu du
relevé est plus juste que n'importe quelle projection.

### Consequence
Si aucun relevé n'est importé, les intérêts ne sont connus que par la saisie
manuelle du solde.

## Frais inclus dans le prix de revient, pour toutes les sources

### Decision
Le coût d'un achat comprend toujours ses frais. Tous les calculs passent par
`costOf(tx)` (`src/utils/cost.ts`), qui ajoute ses frais à un achat DEGIRO, seule
source dont le montant est stocké brut. Appliqué en décembre 2026, quand
l'auteur a demandé de corriger tous les points de l'audit.

### Reason
Les comptes n'étaient pas comparables : DEGIRO paraissait un peu meilleur que
les autres. Depuis la gestion des ventes, DEGIRO déduisait en plus les frais à
la vente sans les compter à l'achat.

### Alternatives
Corriger `amountEUR` dans le parseur : écarté. Ce montant fait partie de
l'identifiant de la ligne ; le changer ferait passer pour nouvelles toutes les
lignes déjà importées, donc les compterait deux fois au prochain import.

### Consequence
Le prix de revient et le gain DEGIRO passés changent d'environ 0,5 %. Revenir en
arrière tient en une ligne de `costOf`. Ne jamais sommer `amountEUR` directement.

## Serveur limité à la boucle locale, sans CORS

### Decision
Le serveur (`server.js`, `server/standalone.js`) écoute sur `127.0.0.1` uniquement et ne pose aucun en-tête CORS ;
les listes passées en paramètre sont plafonnées et le cache est borné.

### Reason
L'API est un proxy Yahoo sans authentification. Sur un réseau partagé, écouter
sur toutes les interfaces laissait n'importe quelle machine s'en servir, et un
`cors()` ouvert laissait n'importe quel site visité l'appeler depuis le
navigateur. Le front n'en a pas besoin : Vite proxifie `/api`, les requêtes sont
donc de même origine.

### Alternatives
Garder l'écoute globale pour un accès à distance : rejeté, un accès distant doit
passer par le front (Vite), qui relaie lui-même vers `127.0.0.1`.

### Consequence
Appeler l'API depuis une autre machine ou une autre origine ne fonctionne plus,
volontairement. Le proxy Vite cible `127.0.0.1` et non `localhost`, qui peut se
résoudre en IPv6. Le relais en ligne (`api/index.js`, sur Vercel) est l'unique
exception : il autorise la seule origine de l'interface en ligne (voir plus bas).

## Mode discret : masquer la taille, pas la performance

### Decision
Le mode discret masque les montants en euros et les quantités détenues ; il
laisse visibles les pourcentages et les prix unitaires. Il est implémenté comme
un drapeau dans `formatters.ts`, basculé par `useDiscreet`.

### Reason
Ce qui est sensible, c'est **combien** on possède. Un pourcentage ou un cours
de marché ne le révèle pas ; une quantité, si, puisque quantité × cours donne le
montant. Tous les montants passant déjà par `formatters.ts`, un drapeau à cet
endroit couvre chaque page et chaque graphe sans toucher aux composants.

### Alternatives
Un contexte React : plus idiomatique, mais aurait imposé de modifier la
soixantaine d'appels à `formatEUR`. Un flou CSS : il aurait fallu marquer chaque
montant à la main, et le texte serait resté lisible dans le DOM.

### Consequence
Tout nouveau montant doit passer par un formateur qui respecte le drapeau, sinon
il échappe au mode discret. Les messages d'import (écart de solde du Livret A)
sont construits dans les parseurs et restent en clair.

## Un exécutable autonome par plateforme, compilé avec Bun

### Decision
L'application se distribue en un fichier par système (Windows, macOS arm64 et
x64, Linux), fabriqué par `bun build --compile` et publié sur GitHub Releases
par la CI. Il embarque le moteur JavaScript, l'API et l'interface, et ouvre le
navigateur au lancement.

### Reason
Le public visé ne doit rien installer : ni Node, ni dépendances, ni commande.
Bun compile pour les quatre cibles depuis une seule machine Linux, et fait
tourner Express et `yahoo-finance2` sans modification (vérifié : cours,
recherche par ISIN, historiques).

### Alternatives
Node SEA : outil officiel, mais sans compilation croisée (un runner par
système) et exige un unique fichier CommonJS, alors que `yahoo-finance2` est un
module ESM. Electron : vrai installateur et fenêtre dédiée, mais plus de 100 Mo
et une maintenance plus lourde. Version hébergée : aucune installation, mais
Yahoo bloque vite les serveurs cloud, et l'utilisateur deviendrait l'exploitant
d'un service en ligne.

### Consequence
Les exécutables ne sont **pas signés** : Windows (SmartScreen) et macOS
(Gatekeeper) affichent un avertissement au premier lancement, et certains
antivirus peuvent les signaler à tort. Chaque fichier pèse 65 à 90 Mo. Le port
4719 devient permanent, puisque les données sont rangées par origine.

## Licence AGPL-3.0

### Decision
Le code est publié sous GNU AGPL v3.0 ou ultérieure, au nom d'EdouardLexx.

### Reason
Le dépôt est public et l'outil est présenté pour être installé : sans licence,
personne n'avait légalement le droit de l'utiliser ni de le modifier. L'AGPL
autorise tout cela, mais oblige toute version modifiée à rester libre, avec son
code publié et la mention de l'auteur, y compris hébergée comme service en
ligne. Pour un outil qui manipule des données financières, un code ouvert et
vérifiable est aussi un argument de confiance.

### Alternatives
MIT : diffusion maximale, mais permet une reprise fermée et commerciale.
PolyForm Noncommercial : interdit l'usage commercial, mais n'est pas une licence
open source reconnue. Aucune licence : incompatible avec une invitation à
installer l'outil.

### Consequence
Chaque dépendance doit rester compatible avec l'AGPL. La licence s'applique à
partir de ce commit ; la v1.0.0, publiée avant, n'en portait aucune. Le
titulaire étant seul auteur, il peut encore publier de futures versions sous
d'autres conditions, mais ne peut pas retirer l'AGPL des versions déjà diffusées.

Les exécutables redistribuent le code des dépendances et le moteur Bun : leurs
mentions de licence (MIT, Apache-2.0, LGPL pour JavaScriptCore) sont générées à
chaque build, embarquées dans l'application et jointes aux releases. La v1.0.0
ne les contenait pas.

## Emprunts : un modèle à part, un patrimoine net

### Decision
Un emprunt est un `Loan`, pas une `Transaction`. Son échéancier se calcule à
partir de ses conditions ; le capital restant dû, le déjà remboursé et les
échéances à venir ne se saisissent pas. Patrimoine affiche, dès qu'un emprunt
existe, un patrimoine net égal au brut moins le capital restant dû.

### Reason
Un passif n'a ni cours ni position : le forcer dans `Transaction` fausserait
positions, répartition et performance. Calculer plutôt que saisir évite les
incohérences et tient les chiffres à jour chaque mois. Le taux mensuel est le
taux nominal divisé par 12, convention des prêts à taux fixe en France ; la
date de départ est celle du déblocage des fonds, jour où la dette naît, ce qui
reste défini même avec un différé total.

### Alternatives
Saisir le capital restant dû à la main : simple, mais à mettre à jour chaque
mois et sans échéancier. Gérer les prêts immobiliers tout de suite : rejeté,
sans la valeur du bien le patrimoine net serait trompeur.

### Consequence
Les intérêts d'emprunt n'entrent pas dans le TWR, qui reste celui des
placements. Taux variable et remboursements anticipés ne sont pas gérés. Si la
banque arrondit autrement, la mensualité peut différer de quelques centimes :
l'écart n'est signalé qu'au-delà de 5 centimes.

## Un solde de Livret A saisi sans mouvement devient un solde de départ

### Decision
Quand aucun mouvement de Livret A n'existe, le solde saisi est enregistré comme
un mouvement « Solde de départ », compté comme apport. Un solde déjà saisi dans
cette situation est converti au démarrage, daté du jour de sa saisie.

### Reason
La position Livret A se construit à partir des mouvements. Un solde seul
n'apparaissait donc que sur sa propre page : ni Patrimoine ni Données ne le
voyaient, et la page le comptait entièrement comme des intérêts (solde − 0
versé). En faire un mouvement le rend visible partout, et laisse les intérêts
se mesurer à partir de ce point, puisque la part d'intérêts qu'il contient est
inconnue.

### Alternatives
Compter le solde sans l'enregistrer : les intérêts redeviendraient faux dès le
premier versement ajouté. Exiger un versement avant tout solde : plus strict,
mais contre-intuitif pour qui connaît son solde et pas l'historique.

### Consequence
Les intérêts gagnés avant le solde de départ ne sont pas mesurés. Le formulaire
« Mettre à jour le solde » n'apparaît qu'une fois un mouvement enregistré ; avant,
c'est « Solde de départ ».

## Fiche d'un titre : données éphémères hors de usePortfolio

### Decision
La fiche d'un titre charge ses cours via un hook dédié, `useInstrument`, et non
via `usePortfolio`. Deux routes serveur la servent : `/api/instrument` (cours et
chiffres du jour, sur le cache des cours existant) et `/api/chart` (courbe par
période, liste fermée de périodes, symbole au format strict).

### Reason
Ces données ne concernent pas le portefeuille : elles n'existent que le temps
d'une consultation et sont jetées à la fermeture. Les faire transiter par
l'orchestrateur l'alourdirait d'un état sans rapport avec sa mission. L'état est
indexé par requête, pour qu'une réponse lente d'une période abandonnée
n'écrase jamais la période affichée.

### Alternatives
Tout passer par `usePortfolio` : fidèle à la lettre de la règle, mais au prix
d'un état transitoire dans l'état global. Une page dédiée par titre : plus
lourde, et la fiche en surimpression garde la liste des positions à portée.

### Consequence
Le « 1 j » d'une action montre la dernière séance, même un week-end ; une
crypto, les 24 dernières heures. Les cours affichés dans la fiche sont des
données de marché publiques : le mode discret ne les masque pas.

## Aucune ressource tierce dans l'interface

### Decision
L'interface n'appelle aucun service extérieur : police embarquée plutôt que
Google Fonts, aucun CDN, aucun script tiers. Seul le serveur local contacte
Yahoo Finance et la Caisse des Dépôts.

### Reason
Le README promet que seuls les codes des titres quittent l'ordinateur. Une
police chargée depuis Google transmettait l'adresse IP et l'heure de chaque
ouverture, et bloquait l'affichage de la bonne police hors connexion.

### Alternatives
La police du système, utilisée jusqu'à la version 1 : rien à embarquer, mais une
apparence différente sur chaque appareil.

### Consequence
Inter (licence OFL, 71 Ko ; San Francisco sur les appareils Apple) est servie depuis `src/assets/fonts/`, sa
licence dans `scripts/licenses/font.md`.
Toute nouvelle ressource doit être servie par l'application elle-même. Seule
exception, décidée avec l'auteur : la synchronisation Google Drive, et
seulement une fois activée (voir plus bas).

## Nouvelles tentatives sur coupure réseau ou refus passager

### Decision
Le serveur retente deux fois, après 0,5 puis 1,5 seconde, un appel qui échoue sur
une erreur de connexion (`fetch failed`, `ECONNRESET`, `ETIMEDOUT`…) ou que Yahoo
refuse pour trop de demandes à la fois. Un autre refus n'est pas retenté. Le cache garde la promesse,
si bien que des requêtes simultanées partagent l'appel et sa nouvelle tentative.

### Reason
Au chargement, la page demande d'un bloc une dizaine d'historiques ; une coupure
d'une seconde les faisait tous échouer, et les graphes restaient vides jusqu'au
rechargement.

### Alternatives
Réessayer côté navigateur : chaque requête aurait retenté séparément,
multipliant les appels vers Yahoo au pire moment.

### Consequence
Une panne durable coûte deux secondes de plus avant l'erreur, qui répond 502.

## Sauvegarde par fichier, fusion qui n'efface rien

### Decision
Le portefeuille s'exporte et s'importe sous forme d'un fichier JSON versionné
(`src/utils/backup.ts`). À l'import, deux choix explicites : **fusionner**
(ajoute ce qui manque, ne modifie ni n'efface rien) ou **tout remplacer**
(l'appareil devient identique au fichier). Le fichier est validé ligne par ligne
avant tout changement.

### Reason
Chaque navigateur, et chaque adresse (`npm run dev`, exécutable), garde ses
propres données : sans export, changer d'adresse ou d'appareil repartait de
zéro, et un navigateur vidé perdait tout. C'est aussi la première brique de la
synchronisation (étape 1 du plan : fichier ; 2 : Google Drive ; 3 : interface en
ligne).

### Alternatives
Fusion « intelligente » propageant les suppressions : impossible sans historique
des suppressions, prévu seulement avec la synchronisation Drive. Copie brute du
`localStorage` : dépendante des noms de clés, sans validation ni version.

### Consequence
Une ligne supprimée sur un appareil revient si l'on fusionne une sauvegarde plus
ancienne : pour recopier un appareil à l'identique, remplacer. Les fichiers
`portefeuille-sauvegarde*.json` contiennent des données réelles : ignorés par
git et exclus de l'exécutable (`scripts/embed-dist.mjs`).

## Synchronisation par Google Drive, directement depuis le navigateur

### Decision
Le portefeuille se synchronise entre appareils par un fichier JSON (le format de
sauvegarde) rangé dans un dossier visible « Portfolio Manager » du Google Drive
de l'utilisateur (`drive.file` : l'appli n'accède qu'aux fichiers qu'elle a
créés). Dossier visible plutôt que le dossier caché des applications
(`drive.appdata`), choix de l'auteur : l'utilisateur voit où sont ses données et
peut les télécharger ; en contrepartie, il peut déplacer ou supprimer le
fichier (l'appli le retrouve s'il est déplacé, le recrée s'il est supprimé).
Le navigateur parle directement à Google, par
le flux OAuth « application côté navigateur » : une fenêtre de connexion
Google, dont la réponse revient sur `public/oauth.html` et passe à l'appli par
un `BroadcastChannel`. Aucun script Google n'est chargé. Le jeton, valable une
heure, reste dans l'onglet. Chaque synchro fusionne à trois voies
(`src/utils/sync.ts`) avec l'état de la dernière synchro (`syncBase`). Pas de
chiffrement du fichier : choix de l'auteur.

### Reason
Voir le même portefeuille sur PC et téléphone sans serveur ni base de données à
soi : les données restent chez l'utilisateur, dans son propre Drive. La fusion à
trois voies transmet les suppressions, ce que la fusion simple de la sauvegarde
ne peut pas faire, et combine les changements faits des deux côtés.

### Alternatives
- Bibliothèque Google Identity Services : un script tiers chargé à chaque
  ouverture, pour le même résultat.
- Flux avec jeton de rafraîchissement : exige un secret, donc un serveur.
- Serveur et base de données à soi : hébergement, comptes, sécurité des
  données financières à assumer.
- Chiffrement par mot de passe : proposé, écarté par l'auteur (le fichier est
  protégé par le compte Google et invisible hors de l'appli).

### Consequence
- L'utilisateur reclique toutes les heures environ pour se reconnecter (une
  fenêtre s'ouvre et se referme seule). Aucune connexion n'est tentée sans clic,
  car les navigateurs bloquent les fenêtres non demandées. Le jeton est gardé
  dans le `sessionStorage` de l'onglet : un rechargement ne déconnecte pas.
- Rien n'est envoyé sans clic, choix de l'auteur : après une modification, une
  fenêtre propose « Synchroniser avec Google Drive ? » (d'abord un envoi
  automatique 3 s après chaque modification, remplacé : il échouait sans bruit
  une fois le jeton expiré, et l'utilisateur ne savait pas si ses changements
  étaient partis). À l'ouverture sans connexion, la fenêtre propose de mettre
  à jour depuis Drive.
- Un appareil vide prend la copie Drive telle quelle (synchro sans base) :
  lu contre une ancienne base, son vide supprimerait tout sur Drive. Vider
  Drive passe par « Désactiver et mettre la copie Drive à la corbeille ».
- Drive n'a pas d'écriture conditionnelle : la version est relue juste avant
  d'écrire, une course entre deux appareils reste possible dans cette fraction
  de seconde ; un conflit détecté relance la synchro.
- Réinitialiser un appareil efface sa base : la synchro suivante le re-remplit
  depuis Drive au lieu de supprimer la copie.
- Chaque adresse de l'appli doit être déclarée dans le client Google
  (`docs/GOOGLE_DRIVE.md`).

## Version en ligne : interface sur GitHub Pages, relais des cours sur Vercel

### Decision
L'interface est publiée sur GitHub Pages
(`https://edouardlexx.github.io/portfolio-tracker/`) par
`.github/workflows/pages.yml` à chaque push sur `main`. Les cours passent par un
relais sur Vercel, qui exécute tel quel `server/api.js` derrière `api/index.js`.
Le relais n'accepte que l'origine de l'interface (`ALLOWED_ORIGINS`, par défaut
`https://edouardlexx.github.io`) : une autre origine reçoit 403 avant tout appel
à Yahoo. L'adresse du relais est la variable de dépôt `RELAY_URL`, lue au build
(`VITE_API_BASE`).

### Reason
Ouvrir l'appli sur un téléphone sans rien installer. GitHub Pages ne sert que
des fichiers et Yahoo refuse les appels directs d'un navigateur : il faut un
relais. Vercel, choisi par l'auteur, fait tourner le serveur existant sans
réécriture, avec un compte GitHub.

### Alternatives
- Cloudflare Workers : plus rapide, mais relais à réécrire sans
  `yahoo-finance2`.
- Tout sur Vercel : une seule adresse, mais hors github.io.
- Render : mise en veille, réveil de près d'une minute.

### Consequence
- La version en ligne ne contient aucune donnée : chaque visiteur a son
  portefeuille dans son navigateur (origine `edouardlexx.github.io`, partagée
  avec les autres sites Pages du même compte ; les clés `portfolio.*` évitent
  les collisions), et sa copie Drive s'il synchronise.
- Le relais est public : un programme hors navigateur peut l'appeler en
  imitant l'origine. Il ne renvoie que des cours publics ; le risque est un
  quota Yahoo épuisé, pas une fuite. Une limite par adresse (600 requêtes en
  5 minutes, comptées par instance) et le cache de Vercel sur les réponses
  communes à tous le réduisent.
- Chemins relatifs à `import.meta.env.BASE_URL` (fichiers de `public/`), jamais
  absolus.
- L'adresse Pages doit figurer dans le client Google (origine et `oauth.html`),
  et la page `public/confidentialite.html` sert de règles de confidentialité à
  l'écran de consentement Google.

## Trade Republic : les ventes déduites dans le parseur (remplacée)

> Remplacée par « Ventes gérées dans le modèle » ci-dessous : Trade Republic
> passe ses ventes telles quelles, comme DEGIRO.

### Decision
L'export Trade Republic est lu par `src/parsers/tradeRepublicCsv.ts`. Les
ventes y sont déduites au prix moyen pondéré (la règle fiscale française du
compte-titres) : le parseur ne rend que les achats encore détenus, réduits en
quantité et en coût. Frais d'ordre et taxe sur les transactions financières
sont inclus dans le prix de revient, comme pour le PEA. Dividendes, intérêts et
compte espèces (virements, carte) sont ignorés et signalés. Choix de l'auteur,
sur son premier export.

### Reason
L'export contient tout l'historique, ventes comprises ; ignorer les ventes,
comme pour les autres sources, afficherait des titres vendus depuis longtemps.
Déduire dans le parseur garde le reste de l'appli inchangé : il ne connaît
toujours que des achats.

### Alternatives
- Ignorer les ventes comme ailleurs : positions fausses dès la première vente.
- Gérer les ventes dans tout le modèle (plus-values réalisées, historique
  complet, tous les courtiers) : le bon cap, mais un chantier à part.

### Consequence
- Un titre entièrement vendu disparaît aussi de l'historique : la courbe de
  valeur et le TWR ne voient pas cet argent passé par le compte.
- Les lignes gardées dépendent des ventes : leur identifiant change quand on
  vend. L'import retire donc les lignes Trade Republic que le fichier réécrit
  (`supersedes`) ; un export partiel ne retire que ce qu'il couvre.
- Trade Republic exécute en euros : une action américaine a un coût en euros
  et un cours en dollars ; son PRU en devise s'affiche au taux du jour.

## Logos des courtiers repris de Wikimedia Commons

### Decision
La liste des données compatibles montre le logo de chaque courtier, embarqué
dans l'appli (`src/assets/logos/`), jamais chargé à l'exécution. Fichiers de
Wikimedia Commons, nettoyés (métadonnées retirées, vérifiés sans script) ;
trois sont dans le domaine public, celui de Ledger sous CC BY-SA 4.0, crédité
dans `scripts/licenses/logos.md` et donc dans `THIRD_PARTY_LICENSES.txt`.

### Reason
Demande de l'auteur : repérer d'un coup d'œil sa banque. Les sites des courtiers
bloquent ou ne publient pas de logo exploitable ; Commons donne des SVG propres
et une licence claire.

## Demandes de nouvelles banques : extrait anonymisé, ticket GitHub

### Decision
La page Données propose « Demander son ajout » : l'export choisi est réduit à
un extrait anonymisé dans le navigateur, relu et corrigeable, puis un ticket
GitHub prérempli s'ouvre ; la personne le publie depuis son propre compte.
Choix de l'auteur, entre ticket GitHub, formulaire privé (relais Vercel vers un
dépôt privé) et e-mail.

### Reason
Un export brut contient nom, IBAN, dépenses par carte : il ne doit jamais
quitter l'appareil. L'extrait garde ce qu'il faut pour écrire un parseur
(colonnes, formats, codes d'opération). Le ticket ne demande rien à héberger,
et Claude Code lit les tickets directement.

### Alternatives
- Envoi du fichier complet : contraire à la promesse de confidentialité.
- Formulaire privé via le relais : sans compte GitHub, mais dépôt privé, jeton
  secret dans Vercel et protection anti-spam à prévoir.
- E-mail : adresse publique à exposer, longueur des liens `mailto` limitée.

### Consequence
- La demande est publique et exige un compte GitHub.
- L'anonymisation est une heuristique : la relecture par l'expéditeur fait
  partie du processus, d'où l'extrait modifiable et l'avertissement.
- CSV seulement ; un PDF se décrit dans le commentaire.

## Ventes gérées dans le modèle, au prix moyen pondéré

### Decision
Une vente est une `Transaction` à quantité négative dont `amountEUR` vaut moins
le produit net des frais. `buildPositions` rejoue chaque ligne dans l'ordre et
sort les titres vendus au prix moyen pondéré ; la plus-value réalisée, nette
des frais de vente, s'ajoute au gain total (« Gain total = latent + réalisé »),
rapporté au total des achats. DEGIRO et Trade Republic passent leurs ventes
ainsi. Choix de l'auteur : prix moyen pondéré plutôt que FIFO, frais déduits,
pas de carte ni de liste dédiée aux ventes pour l'instant.

### Reason
Déduire les ventes dans le parseur (première version Trade Republic) ne marche
pas pour DEGIRO, dont les exports couvrent une période : l'achat et la vente
d'un titre peuvent tomber dans deux fichiers. Dans le modèle, la vente se
rapproche de tous les achats importés. Le reste suit sans réécriture : TWR,
courbe de patrimoine et rendement annualisé traitaient déjà des flux négatifs
(retraits de cash).

### Alternatives
- FIFO : écarté par l'auteur ; le prix moyen pondéré est la règle fiscale du
  CTO et du PEA en France.
- Plus-value brute, frais de vente à part : écarté.
- Garder la déduction à l'import pour Trade Republic : écarté, une seule règle
  pour tous.

### Consequence
- Format de sauvegarde inchangé (champs identiques, quantité négative déjà
  valide) ; une ancienne version de l'appli lirait une vente comme un achat
  négatif, juste en quantité, faux en coût.
- Un export Trade Republic importé avec l'ancienne version est remplacé par le
  nouvel import (`supersedes`).
- Les avis PDF de vente du PEA restent ignorés jusqu'à un exemple réel.

## Une panne n'est jamais une valeur

### Decision
Un prix, un taux ou une devise inconnus valent « inconnu », jamais 0 ni 1.
- Le serveur répond 502 si Yahoo ne répond pas, au lieu d'une liste vide.
- Un titre sans cours sort des totaux **avec son coût**, et un bandeau le nomme
  sur chaque page (`PriceNotice`).
- Les derniers cours connus sont gardés dans le navigateur
  (`portfolio.market.v1`) et affichés avec leur heure ; un cours de moins de
  30 jours remplace un cours manquant, en le disant.

### Reason
Un titre sans cours valait 0 € mais gardait son coût : un portefeuille en gain
s'affichait en lourde perte, sans aucun message sur la page Patrimoine, et ce à
chaque ouverture le temps de charger. En ligne, demander un cours par titre
faisait refuser toute la liste par Yahoo dès une dizaine de lignes : le serveur
la demande maintenant en une fois.

### Alternatives
Garder le titre à son prix d'achat : rassurant, mais faux sans le dire. Masquer
tous les totaux dès qu'un cours manque : un seul titre exotique rendrait
l'application inutilisable.

### Consequence
Le total peut être inférieur à la réalité, et l'interface l'annonce. Le symbole
d'un titre se corrige sur la page Données (« Cours de tes titres ») ; ce choix
l'emporte sur toute recherche et se synchronise.

## Achats en début de journée, ventes en fin de journée (TWR)

### Decision
Rendement d'un jour = (valeur du soir + ventes) / (valeur de la veille + achats).

### Reason
Rapporter un versement à la seule valeur de la veille faisait peser ses frais, ou
son mouvement du jour, sur un portefeuille parfois cent fois plus petit : 50 € de
frais sur 10 000 € versés dans un portefeuille de 100 € donnaient −50 %.

### Alternatives
Dietz modifié : demande l'heure de chaque mouvement pour un gain négligeable.

### Consequence
Les TWR affichés changent pour un portefeuille qui a reçu de gros versements à
ses débuts. Un portefeuille à prix constant ne perd plus que ses frais.

## Indices comparés en euros

### Decision
S&P 500 et Nasdaq 100 sont convertis en euros au taux de chaque jour avant d'être
comparés au portefeuille. Sans historique du dollar, ils ne sont pas tracés.

### Reason
Le portefeuille est mesuré en euros. Laissés en dollars, les indices ajoutaient ou
retiraient à la comparaison tout le mouvement du dollar.

### Alternatives
Indices dividendes réinvestis : plus sévères et plus justes face à des ETF
capitalisants, mais à décider avec l'auteur.

### Consequence
Les courbes d'indices ne sont plus celles des sites américains.

## Splits appliqués au calcul, pas aux lignes stockées

### Decision
`applySplits` (`src/utils/splits.ts`) ramène les quantités achetées avant une
division aux actions d'aujourd'hui, à partir des divisions publiées par Yahoo. Les
lignes par lesquelles le courtier enregistre l'opération (vente et rachat du même
montant chez DEGIRO, actions gratuites chez Trade Republic) sont reconnues autour
de la date, donnent le compte exact, puis sont retirées du calcul.

### Reason
Les cours passés de Yahoo sont déjà ajustés : dix actions achetées avant un
« 10 pour 1 » valaient dix fois moins du jour au lendemain. Boursorama n'inscrit
rien dans ses avis, DEGIRO et Trade Republic l'inscrivent chacun à leur façon.

### Alternatives
Modifier les lignes stockées : écarté, un nouvel import du même fichier les
verrait comme inconnues.

### Consequence
La page Données montre les quantités d'origine, les positions celles
d'aujourd'hui. Reconnu sur des cas fictifs : à vérifier au premier split réel
importé.

## Repartir du stockage à chaque modification

### Decision
Toute écriture relit ce qui est stocké, y applique le changement et enregistre
(`usePortfolioStore`). Les autres onglets suivent par l'événement `storage`.

### Reason
Chaque onglet réécrivait tout le portefeuille à partir de sa propre copie : le
dernier à enregistrer effaçait les saisies des autres. Une saisie faite pendant un
import disparaissait de même.

### Alternatives
Une base IndexedDB : transactions réelles, mais une migration des données de tous
les utilisateurs pour un besoin que `localStorage`, synchrone, couvre déjà.

### Consequence
Ne jamais enregistrer un état React directement : passer par un `commit…`.

## Un relevé de Livret A remplace les saisies qu'il couvre

### Decision
À l'import, les mouvements et le solde de départ saisis à la main sur la période
du relevé sont retirés. Si le solde de départ dépasse ce que le relevé explique,
la différence est gardée comme solde de départ, la veille de la première opération.

### Reason
Les deux décrivent le même argent : gardés ensemble, 5 000 € en devenaient
10 000. Les retirer sans compter la différence perdrait l'épargne antérieure à un
relevé partiel.

### Consequence
Importer plus tard un relevé plus ancien réduit cette différence d'autant.

## Une interface calme, des couleurs par rôle

### Decision
Des cartes arrondies, un chiffre dominant par page, le détail dans des panneaux qui
glissent. Un accent bleu ; une couleur par classe d'actifs (actions, or, crypto,
épargne) ; vert et rouge réservés aux gains et aux pertes, avec leur signe. Les
composants nomment un rôle (`text-muted`, `bg-sunken`, `text-gain`) défini dans
`src/index.css` pour les deux thèmes.

### Reason
Une première refonte montrait tout à la fois, avec un graphique en aplats vifs :
l'auteur l'a jugée trop chargée et pénible à regarder. Il veut la fluidité
d'Apple ou de Revolut.

### Alternatives
Une bibliothèque de composants : une dépendance de plus, pour un rendu commun à
beaucoup d'autres applications.

### Consequence
Le cercle de répartition par titre a ses propres couleurs, sept au plus, puis un
gris pour le reste (`src/utils/shares.ts`) : c'est la seule vue où des titres doivent
se distinguer entre eux. Avant d'ajouter un chiffre à une page, se demander s'il n'a pas sa place dans un
panneau. Aucune teinte Tailwind ni variante `dark:` de couleur dans un composant.
Une nouvelle classe d'actifs demande une couleur vérifiée pour les daltoniens à côté
des quatre autres.

## Pays d'un fonds : lus dans l'indice, pas chez Yahoo

### Decision
Yahoo donne les secteurs et les dix premières lignes d'un fonds, jamais ses pays. Ils
viennent d'une petite table datée des principaux indices (fiches MSCI et STOXX),
l'indice étant reconnu au nom du fonds. Un fonds non reconnu est « Non détaillé ».

### Reason
Déduire les pays des dix premières lignes surestimerait les États-Unis. Un fonds PEA
à réplication synthétique ne publie aucune ligne : son nom est la seule source sûre.

### Alternatives
Une source de données payante, ou lire les pages des émetteurs : un coût, ou une
lecture qui casserait à chaque refonte de leur site.

### Consequence
La table vieillit : la date est affichée, et elle se met à jour une ou deux fois par
an. Une variante (sectorielle, petites valeurs, hors États-Unis…) n'est jamais prise
pour l'indice entier.

## Espèces chez un courtier : un solde recopié

### Decision
Le solde en espèces d'un courtier se saisit à la main. Il est gardé en mouvements de
compte `cash`, sous un symbole par courtier (`CASH-degiro`), compté dans l'Épargne et
affiché à côté des titres du compte.

### Reason
L'export des transactions ne le contient pas. Noter l'écart comme un mouvement garde le
gain juste : l'argent d'un achat quitte les espèces quand il entre dans les titres.

### Alternatives
Un nouveau type de compte : un format de sauvegarde à faire évoluer. Déduire le solde des
opérations : les virements et dividendes manquent au fichier.

### Consequence
Le solde vieillit : l'application le dit dès qu'une opération est plus récente.

## Pas de correspondances de titres écrites dans le code

### Decision
`ISIN_OVERRIDES` ne garde que les cas où le nom ne permet pas de choisir entre
deux catégories d'une même action. Tout autre titre mal trouvé se corrige sur la
page Données, et reste dans le navigateur.

### Reason
Le dépôt est public : une table de titres laisserait deviner qui détient quoi.
