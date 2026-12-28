import { pingSupabaseHeartbeat } from './_pingSupabase.mjs';

export async function GET(request) {
  try {
    const url = new URL(request.url);
    const rawSource = url.searchParams.get('source') || 'health_api';
    const origem = rawSource === 'github_actions' ? 'github_actions' : 'health_api';
    const result = await pingSupabaseHeartbeat(origem);

    return Response.json(
      {
        ok: result.ok,
        service: 'controle-carnes-senhor-do-bonfim',
        database: result.ok ? 'ACTIVE_HEALTHY' : 'UNREACHABLE',
        heartbeat: result.payload ?? null,
        checkedAt: new Date().toISOString(),
      },
      {
        status: result.ok ? 200 : 503,
        headers: { 'Cache-Control': 'no-store, max-age=0' },
      },
    );
  } catch (err) {
    console.error('[api/health] Erro inesperado:', err);
    return Response.json(
      {
        ok: false,
        service: 'controle-carnes-senhor-do-bonfim',
        database: 'ERROR',
        checkedAt: new Date().toISOString(),
      },
      {
        status: 503,
        headers: { 'Cache-Control': 'no-store, max-age=0' },
      },
    );
  }
}
