/**
 * Deployment entry: static files first, Next.js for everything else.
 *
 * On Cloudflare's normal hosting the asset layer answers /_next/static before
 * the Worker runs. This Worker receives every request, so it asks the ASSETS
 * binding itself and falls through to the OpenNext handler when the file is
 * not there (pages, API routes, dynamic images).
 */
import nextWorker from "./.open-next/worker.js";

export { DOQueueHandler, DOShardedTagCache, BucketCachePurge } from "./.open-next/worker.js";

const STATIC_FILE = /\.(?:css|js|mjs|map|json|txt|xml|svg|png|jpe?g|gif|webp|avif|ico|woff2?|ttf|otf|wasm)$/i;

function isStaticFile(pathname) {
  return pathname.startsWith("/_next/static/") || STATIC_FILE.test(pathname);
}

export default {
  async fetch(request, env, ctx) {
    const { pathname } = new URL(request.url);
    if (isStaticFile(pathname) && env.ASSETS) {
      const asset = await env.ASSETS.fetch(request);
      if (asset.status !== 404) return asset;
    }
    return nextWorker.fetch(request, env, ctx);
  },
};
