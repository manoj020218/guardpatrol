/// <reference types="vite/client" />
interface ImportMetaEnv {
  /** Full API base for the APK, e.g. https://guardpatrol.iotsoft.in/api. Empty in browser development (/api proxy). */
  readonly VITE_API_BASE?: string
}
interface ImportMeta { readonly env: ImportMetaEnv }

/** From package.json at build time (vite define). */
declare const __APP_VERSION__: string
/** true when the build has Firebase (google-services.json): push notifications on. */
declare const __PUSH__: boolean
