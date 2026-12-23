import { BankRequest } from '../BankRequest'
import degiroLogo from '../../assets/logos/degiro.svg'
import boursoramaLogo from '../../assets/logos/boursorama.svg'
import tradeRepublicLogo from '../../assets/logos/traderepublic.svg'
import ledgerLogo from '../../assets/logos/ledger.svg'
import { AccountBadge, Card } from './Card'

/**
 * What the import accepts today, stated as the parsers implement it: format
 * detection, account assignment and what gets skipped.
 */
const FILE_SOURCES = [
  {
    account: 'degiro',
    logo: degiroLogo,
    source: 'Compte-titres DEGIRO',
    format: 'CSV',
    file: 'Export « Transactions », avec l’interface DEGIRO en français ou en anglais.',
    note: 'Ventes prises en compte, au prix de revient moyen pondéré.',
  },
  {
    account: 'traderepublic',
    logo: tradeRepublicLogo,
    source: 'Compte-titres Trade Republic',
    format: 'CSV',
    file: 'Export des transactions (« Transaction export »), idéalement tout l’historique.',
    note: 'Ventes prises en compte, au prix de revient moyen pondéré. Dividendes et compte espèces ignorés.',
  },
  {
    account: 'pea',
    logo: boursoramaLogo,
    source: 'PEA Boursorama',
    format: 'PDF',
    file: 'Avis d’opéré « Opération de bourse », un par exécution ; plusieurs à la fois.',
    note: 'Les ventes sont ignorées pour l’instant.',
  },
  {
    account: 'boursorama',
    logo: boursoramaLogo,
    source: 'Compte-titres Boursorama',
    format: 'PDF',
    file: 'Les mêmes avis d’opéré : le compte est reconnu dans le document.',
    note: 'Titres cotés en euros. Les ventes sont ignorées pour l’instant.',
  },
  {
    account: 'ledger',
    logo: ledgerLogo,
    source: 'Crypto Ledger Live',
    format: 'CSV',
    file: 'Export de l’historique des opérations.',
    note: 'Réceptions confirmées, sauf les transferts entre tes propres comptes ; les envois sont ignorés.',
  },
  {
    account: 'savings',
    logo: boursoramaLogo,
    source: 'Livret A Boursorama',
    format: 'CSV',
    file: 'Relevé des opérations du livret, intérêts compris.',
    note: 'Seules les opérations du Livret A sont prises ; elles remplacent celles saisies à la main sur la même période.',
  },
]

const MANUAL_SOURCES = [
  {
    account: 'gold',
    source: 'Or physique',
    where: 'onglet Or',
    what: 'Vreneli, Napoléon ou Krugerrand : date, nombre de pièces, prix payé (facultatif).',
  },
  {
    account: 'savings',
    source: 'Livret A',
    where: 'onglet Épargne',
    what: 'Solde de départ, versements et retraits, puis le solde affiché par la banque, si tu n’importes pas le relevé.',
  },
  {
    account: 'cash',
    source: 'Cash (billets)',
    where: 'onglet Épargne',
    what: 'Entrées et sorties d’argent liquide.',
  },
  {
    account: 'loan',
    badgeLabel: 'Emprunt',
    badgeColor: '#8b5cf6',
    source: 'Emprunts',
    where: 'onglet Emprunts',
    what: 'Prêt étudiant, conso, auto : montant, taux, durée, différé, assurance, frais.',
  },
]

const NOT_SUPPORTED_YET =
  'ventes du PEA Boursorama (avis PDF), retraits de titres, dividendes, autres courtiers, assurance-vie, immobilier et prêts immobiliers, remboursements anticipés, comptes courants.'

export function SupportedData() {
  const rowClass =
    'py-3 flex flex-col sm:flex-row sm:items-start gap-2 sm:gap-4'
  const headingClass =
    'text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400'
  return (
    <Card title="Données compatibles pour l'instant">
      <h4 className={headingClass}>Fichiers à importer ci-dessus</h4>
      <ul className="divide-y divide-gray-100 dark:divide-gray-800 mb-5">
        {FILE_SOURCES.map((s) => (
          <li key={s.source} className={rowClass}>
            <div className="flex items-center gap-3 sm:w-72 shrink-0">
              {/* Dark wordmarks: a light tile keeps them readable in dark mode. */}
              <span className="w-24 h-9 shrink-0 flex items-center justify-center rounded-lg bg-white dark:bg-gray-100 border border-gray-200 dark:border-gray-700 px-2">
                <img src={s.logo} alt="" className="max-h-5 max-w-full" />
              </span>
              <div className="flex flex-col items-start gap-1">
                <span className="text-sm font-medium text-gray-900 dark:text-gray-100">
                  {s.source}
                </span>
                <AccountBadge kind={s.account} />
              </div>
            </div>
            <span className="self-start text-xs font-mono px-1.5 py-0.5 rounded bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300">
              {s.format}
            </span>
            <div className="text-sm">
              <p className="text-gray-700 dark:text-gray-300">{s.file}</p>
              <p className="text-gray-500 dark:text-gray-400">{s.note}</p>
            </div>
          </li>
        ))}
      </ul>

      <h4 className={headingClass}>Saisie manuelle</h4>
      <ul className="divide-y divide-gray-100 dark:divide-gray-800 mb-5">
        {MANUAL_SOURCES.map((s) => (
          <li key={s.source} className={rowClass}>
            <div className="flex items-center gap-2 sm:w-52 shrink-0">
              <AccountBadge kind={s.account} label={s.badgeLabel} color={s.badgeColor} />
              <span className="text-sm font-medium text-gray-900 dark:text-gray-100">
                {s.source}
              </span>
            </div>
            <p className="text-sm text-gray-700 dark:text-gray-300">
              <span className="text-gray-500 dark:text-gray-400">{s.where} — </span>
              {s.what}
            </p>
          </li>
        ))}
      </ul>

      <p className="text-sm text-gray-500 dark:text-gray-400">
        <span className="font-medium text-gray-700 dark:text-gray-300">
          Pas encore pris en charge :
        </span>{' '}
        {NOT_SUPPORTED_YET}
      </p>
      <div className="mt-4">
        <BankRequest />
      </div>
    </Card>
  )
}
