import React, { useState } from 'react';
import { Eye, Lock, ShieldCheck } from 'lucide-react';
import { AppUserProfile } from '../types/domain';
import {
  isSupabaseConfigured,
  supabase,
  supabaseAnonKey,
  supabaseUrl,
} from '../services/supabaseClient';

interface AuthScreenProps {
  paroquiaNome: string;
  subtituloLocal: string;
  sloganCampanha: string;
  campanhaNome: string;
  superadminEmail: string;
  permitirLoginGoogle: boolean;
  localUsers: AppUserProfile[];
  externalError?: string;
  onSuccess: () => void;
  onLocalLogin: (profile: { email: string; nome: string; provider: 'google' | 'email' }) => void;
  onOpenPublicView: () => void;
}

function GoogleIcon() {
  return (
    <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-8.97Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
      />
    </svg>
  );
}

export function AuthScreen({
  paroquiaNome,
  subtituloLocal,
  sloganCampanha,
  campanhaNome,
  superadminEmail,
  permitirLoginGoogle,
  localUsers,
  externalError,
  onSuccess,
  onLocalLogin,
  onOpenPublicView,
}: AuthScreenProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [localGoogleEmail, setLocalGoogleEmail] = useState(superadminEmail || '');
  const [localGoogleNome, setLocalGoogleNome] = useState('');
  const [showLocalGooglePrompt, setShowLocalGooglePrompt] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState('');

  const activeError = error || externalError || '';

  const handleGoogleLogin = async () => {
    setError('');
    if (!isSupabaseConfigured || !supabase) {
      setShowLocalGooglePrompt((v) => !v);
      return;
    }

    setGoogleLoading(true);
    try {
      try {
        const res = await fetch(`${supabaseUrl}/auth/v1/settings`, {
          headers: { apikey: supabaseAnonKey },
        });
        if (res.ok) {
          const settings = (await res.json()) as {
            external?: Record<string, boolean>;
          };
          if (settings.external && settings.external.google === false) {
            setError(
              `Login com Google ainda está desativado no projeto Supabase. Acesse Authentication → Sign In / Providers → Google no painel do Supabase, ative o provedor com Client ID e Client Secret do Google Cloud (URI de redirecionamento: ${supabaseUrl}/auth/v1/callback).`,
            );
            return;
          }
        }
      } catch {
        // Se a checagem prévia falhar por rede/CSP, prossegue com o fluxo padrão
      }

      const { error: oauthErr } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: window.location.origin,
          queryParams: {
            access_type: 'offline',
            prompt: 'select_account',
          },
        },
      });
      if (oauthErr) {
        setError(
          `Não foi possível iniciar o login com Google: ${oauthErr.message}. Confira Authentication → Providers → Google no Supabase.`,
        );
      }
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleLocalGoogleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = localGoogleEmail.trim().toLowerCase();
    if (!normalized || !normalized.includes('@')) {
      setError('Informe um e-mail Google válido.');
      return;
    }
    const existing = localUsers.find((u) => u.email.toLowerCase() === normalized);
    onLocalLogin({
      email: normalized,
      nome: localGoogleNome.trim() || existing?.nome || normalized.split('@')[0],
      provider: 'google',
    });
  };

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!isSupabaseConfigured || !supabase) {
      const normalized = email.trim().toLowerCase();
      const matched = localUsers.find((u) => u.email.toLowerCase() === normalized);
      if (!matched) {
        setError(
          'Usuário não encontrado no Modo Local. Entre com "Modo Local rápido" ou cadastre este e-mail no Painel Superadmin.',
        );
        return;
      }
      if (!matched.ativo) {
        setError('Usuário bloqueado pelo Superadministrador.');
        return;
      }
      if (matched.localPassword && matched.localPassword !== password) {
        setError('Senha incorreta para este usuário local.');
        return;
      }
      onLocalLogin({
        email: matched.email,
        nome: matched.nome,
        provider: 'email',
      });
      return;
    }

    setLoading(true);
    try {
      const { error: authErr } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (authErr) {
        setError(
          'E-mail ou senha inválidos. Verifique seu acesso ou entre com sua conta Google.',
        );
        return;
      }
      onSuccess();
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#faf6f0] p-4">
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-[#eadfd3] bg-white shadow-sm">
        <div className="h-2 w-full bg-[#f2cb16]" />

        <div className="bg-[#9e321c] px-6 py-6 text-white">
          <div className="flex items-start gap-3.5">
            <img
              src="/logo-santuario.png"
              alt="Brasão Santuário Senhor do Bonfim"
              className="h-16 w-14 shrink-0 rounded-xl bg-white p-1 object-contain ring-2 ring-[#f2cb16] shadow-sm"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[#f2cb16]">
                <span className="text-xs font-bold tracking-wide uppercase">
                  {paroquiaNome}
                </span>
              </div>
              {subtituloLocal && (
                <p className="mt-0.5 text-[11px] font-medium tracking-wider text-amber-100 uppercase">
                  {subtituloLocal}
                </p>
              )}
              <h1 className="font-display mt-1 text-xl font-bold leading-snug text-white">
                Tesouraria — Gestão de Carnês
              </h1>
              <p className="mt-1 text-xs font-semibold text-[#f2cb16]">{campanhaNome}</p>
            </div>
          </div>
          {sloganCampanha && (
            <p className="mt-3 border-t border-white/15 pt-2 text-[11px] italic text-amber-50/90">
              “{sloganCampanha}”
            </p>
          )}
        </div>

        <div className="space-y-4 p-6">
          {!isSupabaseConfigured && (
            <div className="rounded-lg border border-amber-300 bg-[#fdf6dc] px-3 py-2.5 text-xs text-[#742010]">
              <strong>Modo Local (Navegador):</strong> Conecte o Supabase no <code>.env.local</code>{' '}
              para login Google real na nuvem, ou teste os perfis localmente abaixo.
            </div>
          )}

          {activeError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
              {activeError}
            </div>
          )}

          {permitirLoginGoogle && (
            <div className="space-y-3">
              <button
                type="button"
                onClick={handleGoogleLogin}
                disabled={googleLoading}
                className="flex w-full items-center justify-center gap-2.5 rounded-lg border border-[#d6c5b3] bg-white px-4 py-2.5 text-sm font-semibold text-[#2b1410] transition hover:border-[#9e321c] hover:bg-[#faf6f0] disabled:opacity-50"
              >
                <GoogleIcon />
                {googleLoading
                  ? 'Conectando ao Google...'
                  : 'Entrar ou criar conta com Google'}
              </button>
              <p className="text-center text-[11px] text-[#6b4c43]">
                Novas contas criadas com Google dependem de autorização do Administrador para acessar
                os dados.
              </p>

              {!isSupabaseConfigured && showLocalGooglePrompt && (
                <form
                  onSubmit={handleLocalGoogleSubmit}
                  className="space-y-2.5 rounded-xl border border-[#eadfd3] bg-[#faf6f0] p-3"
                >
                  <p className="text-[11px] font-semibold text-[#742010]">
                    Simular conta Google no Modo Local
                  </p>
                  <input
                    type="email"
                    required
                    value={localGoogleEmail}
                    onChange={(e) => setLocalGoogleEmail(e.target.value)}
                    placeholder="seu-email@gmail.com"
                    className="w-full rounded-lg border border-[#d6c5b3] bg-white px-3 py-1.5 text-xs focus:border-[#9e321c] focus:outline-none"
                  />
                  <input
                    type="text"
                    value={localGoogleNome}
                    onChange={(e) => setLocalGoogleNome(e.target.value)}
                    placeholder="Seu nome (opcional)"
                    className="w-full rounded-lg border border-[#d6c5b3] bg-white px-3 py-1.5 text-xs focus:border-[#9e321c] focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="w-full rounded-lg bg-[#9e321c] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#742010]"
                  >
                    Continuar como esta conta Google
                  </button>
                </form>
              )}

              <div className="relative flex items-center py-1">
                <div className="flex-grow border-t border-[#eadfd3]" />
                <span className="mx-3 shrink-0 text-[11px] text-[#6b4c43]">
                  ou entrar com e-mail cadastrado
                </span>
                <div className="flex-grow border-t border-[#eadfd3]" />
              </div>
            </div>
          )}

          <form onSubmit={handleEmailLogin} className="space-y-3.5">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#2b1410]">
                E-mail do operador(a)
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="tesouraria@santuariobonfim.org"
                className="w-full rounded-lg border border-[#d6c5b3] px-3 py-2 text-sm focus:border-[#9e321c] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#2b1410]">Senha</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-lg border border-[#d6c5b3] px-3 py-2 text-sm focus:border-[#9e321c] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#9e321c] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#742010] disabled:opacity-50"
            >
              <Lock className="h-4 w-4" />
              {loading ? 'Entrando...' : 'Entrar com E-mail e Senha'}
            </button>
          </form>

          {!isSupabaseConfigured && (
            <button
              type="button"
              onClick={() =>
                onLocalLogin({
                  email: superadminEmail || 'superadmin@santuariobonfim.local',
                  nome: 'Superadministrador (Local)',
                  provider: 'email',
                })
              }
              className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#d6942a] bg-[#fdf6dc] px-3 py-2 text-xs font-semibold text-[#742010] hover:bg-amber-100"
            >
              <ShieldCheck className="h-4 w-4 text-[#9e321c]" />
              Entrar direto no Modo Local (com Superadmin)
            </button>
          )}

          <div className="border-t border-[#eadfd3] pt-3 text-center">
            <button
              type="button"
              onClick={onOpenPublicView}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#9e321c] hover:underline"
            >
              <Eye className="h-3.5 w-3.5" />
              Acessar painel público de transparência
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
