/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_WALLETCONNECT_PROJECT_ID?: string;
  /** QoreChain REST endpoint; defaults to the public testnet one. */
  readonly VITE_QORE_REST?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
