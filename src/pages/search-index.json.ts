// The search index, generated at build time and fetched when the search opens.
import type { APIRoute } from 'astro';
import { loadSearchIndex } from '../lib/load-catalog';

export const GET: APIRoute = async () =>
  new Response(JSON.stringify(await loadSearchIndex()), {
    headers: { 'content-type': 'application/json; charset=utf-8' },
  });
