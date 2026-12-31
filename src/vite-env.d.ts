/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** multiplayer server the Multiplayer card offers by default (set by the Pages build) */
  readonly VITE_MP_SERVER?: string;
  readonly VITE_TRY?: string;
  /** 'old' or 'new' in builds made to compare the two */
  readonly VITE_LOOK?: string;
}
