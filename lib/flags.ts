/**
 * Development-only detail (search-engine diagnostics, storage badge, item
 * count, sample-row cleanup and the demo query chips). Off unless the build
 * has NEXT_PUBLIC_SHOW_DIAGNOSTICS=1, so students only see the board.
 */
export const showDiagnostics = process.env.NEXT_PUBLIC_SHOW_DIAGNOSTICS === "1";
