import type { APIRoute } from 'astro';

const base = import.meta.env.BASE_URL;
export const GET: APIRoute = () => new Response(`User-agent: *\nAllow: ${base}\n`, {
  headers: { 'Content-Type': 'text/plain; charset=utf-8' },
});
