import type { APIRoute } from 'astro';
import { buildRobots } from '../lib/seo';

export const GET: APIRoute = () =>
  new Response(buildRobots(import.meta.env.SITE), {
    headers: { 'content-type': 'text/plain; charset=utf-8' },
  });
