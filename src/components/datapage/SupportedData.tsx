import { BankRequest } from '../BankRequest'
import degiroLogo from '../../assets/logos/degiro.svg'
import boursoramaLogo from '../../assets/logos/boursorama.svg'
import tradeRepublicLogo from '../../assets/logos/traderepublic.svg'
import ledgerLogo from '../../assets/logos/ledger.svg'

/**
 * What the import accepts today, stated as the parsers implement it: format
 * detection, account assignment and what gets skipped.
 */
const FILE_SOURCES = [
  {
    logo: degiroLogo,
    source: 'Compte-titres DEGIRO',
    format: 'CSV',
    file: 'Export « Transactions », avec l’interface DEGIRO en français ou en anglais.',
    note: 'Ventes prises en compte, au prix de revient moyen pondéré.',
  },
  {
    logo: tradeRepublicLogo,
    source: 'Compte-titres Trade Republic',
    format: 'CSV',
    file: 'Export des transactions (« Transaction export »), idéalement tout l’historique.',
    note: 'Ventes prises en compte, au prix de revient moyen pondéré. Dividendes et compte espèces ignorés.',
  },
  {
    logo: boursoramaLogo,
    source: 'PEA Boursorama',
    format: 'PDF',
    file: 'Avis d’opéré « Opération de bourse », un par exécution ; plusieurs à la fois.',
    note: 'Les ventes sont ignorées pour l’instant.',
  },
  {
    logo: boursoramaLogo,
    source: 'Compte-titres Boursorama',
    format: 'PDF',
    file: 'Les mêmes avis d’opéré : le compte est reconnu dans le document.',
    note: 'Titres cotés en euros. Les ventes sont ignorées pour l’instant.',
  },
  {
    logo: ledgerLogo,
    source: 'Crypto Ledger Live',
    format: 'CSV',
    file: 'Export de l’historique des opérations.',
    note: 'Réceptions confirmées, sauf les transferts entre tes propres comptes ; les envois sont ignorés.',
  },
  {
    logo: boursoramaLogo,
    source: 'Livret A Boursorama',
    format: 'CSV',
    file: 'Relevé des opérations du livret, intérêts compris.',
    note: 'Seules les opérations du Livret A sont prises ; elles remplacent celles saisies à la main sur la même période.',
  },
]

const MANUAL_SOURCES = [
  {
    source: 'Or physique',
    what: 'Vreneli, Napoléon ou Krugerrand : date, nombre de pièces, prix payé (facultatif).',
  },
  {
    source: 'Livret A',
    what: 'Solde de départ, versements et retraits, puis le solde affiché par la banque, si tu n’importes pas le relevé.',
  },
  {
    source: 'Cash (billets)',
    what: 'Entrées et sorties d’argent liquide.',
  },
  {
    source: 'Emprunts',
    what: 'Prêt étudiant, conso, auto : montant, taux, durée, différé, assurance, frais.',
  },
]

const NOT_SUPPORTED_YET =
  'ventes du PEA Boursorama (avis PDF), retraits de titres, dividendes, autres courtiers, assurance-vie, immobilier et prêts immobiliers, remboursements anticipés, comptes courants.'

export function SupportedData() {
  return (
    <details className="group mt-5">
      <summary className="link list-none">Quels fichiers sont acceptés ?</summary>
      <ul className="divide-y divide-line mt-3">
        {FILE_SOURCES.map((s) => (
          <li key={s.source} className="py-3 flex flex-col sm:flex-row gap-2 sm:gap-4">
            {/* Dark wordmarks: a white tile keeps them readable in dark mode. */}
            <span className="w-24 h-9 shrink-0 flex items-center justify-center rounded-md bg-white border border-line px-2">
              <img src={s.logo} alt="" className="max-h-5 max-w-full" />
            </span>
            <div>
              <p className="font-medium">
                {s.source} <span className="tag ml-1 font-normal">{s.format}</span>
              </p>
              <p>{s.file}</p>
              <p className="text-muted">{s.note}</p>
            </div>
          </li>
        ))}
      </ul>

      <h3 className="font-semibold mt-5">À saisir à la main</h3>
      <ul className="divide-y divide-line">
        {MANUAL_SOURCES.map((s) => (
          <li key={s.source} className="py-3">
            <p className="font-medium">{s.source}</p>
            <p className="text-muted">{s.what}</p>
          </li>
        ))}
      </ul>

      <p className="text-muted mt-3 mb-4">
        <span className="font-medium text-ink">Pas encore pris en charge :</span>{' '}
        {NOT_SUPPORTED_YET}
      </p>
      <BankRequest />
    </details>
  )
}
