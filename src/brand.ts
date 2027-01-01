// The game's display name, in one place. Everything a player reads (title logo,
// menus, page title, manifest, file names, server banner) comes from here:
// index.html and public/manifest.webmanifest say {{GAME}}, which
// scripts/vite-platform.ts fills in. Change these two lines to rename the game.
//
// Kept under the first name on purpose, because saves and links depend on them:
// the IndexedDB name and localStorage keys ("voxelcraft…"), the world file
// format id, the Cloudflare worker, the package and the repository.

export const GAME = 'Harocraft';
/** This copy is the old world: it lives in a folder inside the new game, plays alone, and leads back there. */
export const NEW_GAME = '../index.html';
/** the same, safe in a file name */
export const GAME_FILE = 'harocraft';
