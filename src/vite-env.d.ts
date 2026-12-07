/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Apps Script web-app URL that appends submissions to the Joy Cards sheet. */
  readonly VITE_SHEET_ENDPOINT?: string
  /** Optional shared secret, must match SECRET in scripts/sheet-endpoint.gs. */
  readonly VITE_SHEET_SECRET?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
