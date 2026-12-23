interface ImportMetaEnv {
  /** Quotes relay of the online version; unset, the local server's /api. */
  readonly VITE_API_BASE?: string
}

/** Version of package.json, written in by the build. */
declare const __APP_VERSION__: string
