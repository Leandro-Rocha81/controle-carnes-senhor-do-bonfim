import { handleSchedule } from '@vercel/schedules';
import { pingSupabaseHeartbeat } from './_pingSupabase.mjs';

export const POST = handleSchedule(async (metadata) => {
  const result = await pingSupabaseHeartbeat('vercel_schedule');
  if (!result.ok) {
    console.error('[supabase-keepalive] Falha no heartbeat agendado:', result);
    throw new Error(`Falha no heartbeat Supabase (HTTP ${result.status})`);
  }
  console.log(
    `[supabase-keepalive] Heartbeat OK (${metadata.executionId}) em ${metadata.scheduledAt.toISOString()}`,
  );
});
