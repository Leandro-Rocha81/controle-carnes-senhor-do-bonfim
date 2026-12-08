-- Endurecimento adicional: garante que função interna de trigger não fique executável via RPC por anon/authenticated
revoke all on function public.handle_auth_user_sync() from public, anon, authenticated;

