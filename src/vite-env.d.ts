/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_NEON_DATABASE_URL: string
  readonly VITE_SCAN_URL: string
  readonly VITE_PHOTOS_URL: string
  readonly VITE_APP_URL?: string
  /** Dev-only: "true" skips the install gate on a laptop browser. */
  readonly VITE_SKIP_INSTALL_GATE?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
