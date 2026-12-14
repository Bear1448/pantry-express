/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL: string
  readonly VITE_SUPABASE_ANON_KEY: string
  readonly VITE_LOGIN_EMAIL: string
  readonly VITE_PIN_SUFFIX: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
