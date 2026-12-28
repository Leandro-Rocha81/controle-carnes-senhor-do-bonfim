const ALLOWED_ORIGINS = new Set([
  'vercel_schedule',
  'github_actions',
  'health_api',
  'painel_admin',
  'cron',
]);

/**
 * Executa um ping leve na RPC `registrar_heartbeat_sistema` do Supabase.
 * Nunca expõe dados financeiros ou pessoais.
 * Prefixo `_` impede que a Vercel publique este helper como rota HTTP.
 */
export async function pingSupabaseHeartbeat(rawOrigem = 'cron') {
  const origem = ALLOWED_ORIGINS.has(rawOrigem) ? rawOrigem : 'cron';
  const supabaseUrl = (process.env.VITE_SUPABASE_URL ?? '').trim().replace(/\/+$/, '');
  const anonKey = (process.env.VITE_SUPABASE_ANON_KEY ?? '').trim();

  if (!supabaseUrl || !anonKey) {
    return {
      ok: false,
      status: 500,
      error: 'Variáveis VITE_SUPABASE_URL ou VITE_SUPABASE_ANON_KEY ausentes no ambiente.',
      payload: null,
    };
  }

  try {
    const response = await fetch(
      `${supabaseUrl}/rest/v1/rpc/registrar_heartbeat_sistema`,
      {
        method: 'POST',
        headers: {
          apikey: anonKey,
          Authorization: `Bearer ${anonKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ p_origem: origem }),
        signal: AbortSignal.timeout(15000),
      },
    );

    const text = await response.text();
    let payload = null;
    try {
      payload = text ? JSON.parse(text) : null;
    } catch {
      payload = null;
    }

    if (!response.ok) {
      console.error('[pingSupabaseHeartbeat] Resposta HTTP não-OK:', response.status, text);
      return {
        ok: false,
        status: response.status,
        error: `HTTP ${response.status}`,
        payload,
      };
    }

    return {
      ok: true,
      status: response.status,
      error: null,
      payload,
    };
  } catch (err) {
    console.error('[pingSupabaseHeartbeat] Erro de rede/timeout:', err);
    return {
      ok: false,
      status: 503,
      error: err instanceof Error ? err.message : 'Erro desconhecido ao contatar Supabase',
      payload: null,
    };
  }
}
