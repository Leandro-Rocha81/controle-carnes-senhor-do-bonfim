import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Download,
  Eye,
  KeyRound,
  Lock,
  Mail,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import { AppUserProfile } from '../types/domain';
import {
  isSupabaseConfigured,
  supabase,
  supabaseAnonKey,
  supabaseUrl,
} from '../services/supabaseClient';
import {
  buildFullSystemBackupEnvelope,
  isSupabasePausedOrUnreachableError,
  loadCloudEmergencyMirror,
  triggerDownloadJsonFile,
} from '../utils/fullBackupIO';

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
  onLocalLogin: (profile: {
    email: string;
    nome: string;
    provider: 'google' | 'email';
    password?: string;
    isNewSignup?: boolean;
  }) => void;
  onLocalResetPassword?: (email: string, newPassword: string) => void;
  onOpenPublicView?: () => void;
}

type AuthViewMode = 'login' | 'signup' | 'forgot';

const EMAIL_COOLDOWN_SECONDS = 60;

function translateAuthEmailError(message?: string, code?: string): string {
  const combined = `${code ?? ''} ${message ?? ''}`.toLowerCase();

  if (
    combined.includes('already registered') ||
    combined.includes('user_already_exists')
  ) {
    return 'Este e-mail já está cadastrado. Tente entrar ou use "Esqueci minha senha".';
  }
  if (
    combined.includes('over_email_send_rate_limit') ||
    combined.includes('rate limit') ||
    combined.includes('too many requests') ||
    combined.includes('429')
  ) {
    return 'Limite temporário de envio de e-mails atingido. O servidor gratuito do Supabase restringe a quantidade de e-mails por hora; aguarde alguns minutos antes de solicitar um novo código.';
  }
  if (combined.includes('security purposes')) {
    return 'Por segurança, aguarde alguns segundos antes de solicitar um novo código por e-mail.';
  }
  if (
    combined.includes('email_address_not_authorized') ||
    combined.includes('not authorized')
  ) {
    return 'Este e-mail ainda não está autorizado no remetente padrão do Supabase. Peça ao Administrador para configurar um SMTP próprio ou autorizar o destinatário.';
  }
  if (
    combined.includes('otp_expired') ||
    combined.includes('token has expired') ||
    combined.includes('invalid token')
  ) {
    return 'Código inválido ou expirado. Confira os 6 dígitos enviados ao seu e-mail ou solicite um novo código.';
  }
  if (combined.includes('same_password') || combined.includes('different from the old')) {
    return 'A nova senha deve ser diferente da senha atual.';
  }
  if (combined.includes('weak_password') || combined.includes('at least 6')) {
    return 'A senha precisa ter no mínimo 6 caracteres.';
  }
  return message
    ? `Não foi possível enviar ou validar o código (${message}). Tente novamente em instantes.`
    : 'Não foi possível concluir a solicitação por e-mail. Tente novamente em instantes.';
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
  onLocalResetPassword,
  onOpenPublicView,
}: AuthScreenProps) {
  const [mode, setMode] = useState<AuthViewMode>('login');

  // Login
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [localGoogleEmail, setLocalGoogleEmail] = useState(superadminEmail || '');
  const [localGoogleNome, setLocalGoogleNome] = useState('');
  const [showLocalGooglePrompt, setShowLocalGooglePrompt] = useState(false);

  // Cadastro por e-mail
  const [signupNome, setSignupNome] = useState('');
  const [signupEmail, setSignupEmail] = useState('');
  const [signupPassword, setSignupPassword] = useState('');
  const [signupConfirm, setSignupConfirm] = useState('');
  const [signupAwaitConfirm, setSignupAwaitConfirm] = useState(false);
  const [signupOtp, setSignupOtp] = useState('');

  // Esqueci minha senha (envio de link por e-mail no Supabase; simulação local offline)
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotStep, setForgotStep] = useState<'request' | 'sent' | 'verify' | 'done'>(
    'request',
  );
  const [forgotOtp, setForgotOtp] = useState('');
  const [forgotNewPass, setForgotNewPass] = useState('');
  const [forgotConfirmPass, setForgotConfirmPass] = useState('');
  const [localSimCode, setLocalSimCode] = useState('');
  const [unregisteredRecoveryEmail, setUnregisteredRecoveryEmail] = useState('');

  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState('');
  const [infoMsg, setInfoMsg] = useState('');
  const [signupCooldown, setSignupCooldown] = useState(0);
  const [recoveryCooldown, setRecoveryCooldown] = useState(0);

  useEffect(() => {
    if (signupCooldown <= 0 && recoveryCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setSignupCooldown((prev) => (prev > 0 ? prev - 1 : 0));
      setRecoveryCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [signupCooldown, recoveryCooldown]);

  const activeError = error || externalError || '';

  const resetMessages = () => {
    setError('');
    setInfoMsg('');
    setUnregisteredRecoveryEmail('');
  };

  const switchMode = (nextMode: AuthViewMode) => {
    resetMessages();
    setMode(nextMode);
    setSignupAwaitConfirm(false);
    setSignupOtp('');
    setForgotStep('request');
    setForgotOtp('');
    setLocalSimCode('');
  };

  const handleGoogleLogin = async () => {
    resetMessages();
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
        // Prossegue com o fluxo padrão caso a consulta prévia falhe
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
        if (isSupabasePausedOrUnreachableError(oauthErr.message)) {
          setError(
            'Não foi possível conectar ao servidor do banco de dados. Caso o projeto gratuito do Supabase tenha acabado de ser reativado, aguarde cerca de 1 minuto e tente novamente.',
          );
        } else {
          setError(
            `Não foi possível iniciar o login com Google: ${oauthErr.message}. Confira Authentication → Providers → Google no Supabase.`,
          );
        }
      }
    } catch (err) {
      const raw = err instanceof Error ? err.message : '';
      if (isSupabasePausedOrUnreachableError(raw)) {
        setError(
          'Não foi possível conectar ao servidor do banco de dados. Caso o projeto gratuito do Supabase tenha acabado de ser reativado, aguarde cerca de 1 minuto e tente novamente.',
        );
      } else {
        setError('Erro inesperado ao iniciar o login com Google. Tente novamente.');
      }
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleLocalGoogleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();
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
    resetMessages();

    if (!isSupabaseConfigured || !supabase) {
      const normalized = email.trim().toLowerCase();
      const matched = localUsers.find((u) => u.email.toLowerCase() === normalized);
      if (!matched) {
        setError(
          'Usuário não encontrado no Modo Local. Crie uma conta abaixo ou entre pelo modo Administrador.',
        );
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
        if (isSupabasePausedOrUnreachableError(authErr.message)) {
          setError(
            'Não foi possível conectar ao servidor do banco de dados. Caso o projeto gratuito do Supabase tenha acabado de ser reativado, aguarde cerca de 1 minuto e tente novamente.',
          );
        } else {
          setError(
            'E-mail ou senha inválidos, ou e-mail ainda não confirmado. Confira seus dados ou use "Esqueci minha senha".',
          );
        }
        return;
      }
      onSuccess();
    } catch (err) {
      const raw = err instanceof Error ? err.message : '';
      if (isSupabasePausedOrUnreachableError(raw)) {
        setError(
          'Não foi possível conectar ao servidor do banco de dados. Caso o projeto gratuito do Supabase tenha acabado de ser reativado, aguarde cerca de 1 minuto e tente novamente.',
        );
      } else {
        setError('Erro inesperado ao validar acesso. Tente novamente em instantes.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleEmailSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();
    const normalized = signupEmail.trim().toLowerCase();
    const nome = signupNome.trim();

    if (!nome) {
      setError('Informe seu nome completo.');
      return;
    }
    if (!normalized || !normalized.includes('@')) {
      setError('Informe um e-mail válido.');
      return;
    }
    if (signupPassword.length < 6) {
      setError('A senha deve ter no mínimo 6 caracteres.');
      return;
    }
    if (signupPassword !== signupConfirm) {
      setError('A confirmação de senha não confere.');
      return;
    }

    if (!isSupabaseConfigured || !supabase) {
      if (localUsers.some((u) => u.email.toLowerCase() === normalized)) {
        setError('Já existe uma conta cadastrada com este e-mail.');
        return;
      }
      const generated = String(Math.floor(100000 + Math.random() * 900000));
      setLocalSimCode(generated);
      setSignupAwaitConfirm(true);
      setInfoMsg(
        `Modo Local: código de verificação gerado (${generated}) para confirmar o cadastro.`,
      );
      return;
    }

    setLoading(true);
    try {
      const { data, error: signUpErr } = await supabase.auth.signUp({
        email: normalized,
        password: signupPassword,
        options: {
          data: { full_name: nome },
          emailRedirectTo: window.location.origin,
        },
      });
      if (signUpErr) {
        const lower = signUpErr.message.toLowerCase();
        if (lower.includes('rate limit') || lower.includes('security purposes')) {
          setSignupCooldown(EMAIL_COOLDOWN_SECONDS);
        }
        setError(translateAuthEmailError(signUpErr.message, signUpErr.code));
        return;
      }

      if (data.session) {
        onSuccess();
        return;
      }

      if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        setError('Este e-mail já possui cadastro ativo. Tente entrar ou use "Esqueci minha senha".');
        return;
      }

      setSignupCooldown(EMAIL_COOLDOWN_SECONDS);
      setSignupAwaitConfirm(true);
      setInfoMsg(
        `Enviamos um código de verificação para ${normalized}. Digite o código recebido abaixo para confirmar seu cadastro.`,
      );
    } finally {
      setLoading(false);
    }
  };

  const handleVerifySignupOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();
    const normalized = signupEmail.trim().toLowerCase();
    const token = signupOtp.trim();

    if (!token) {
      setError('Digite o código recebido no seu e-mail.');
      return;
    }

    if (!isSupabaseConfigured || !supabase) {
      if (token !== localSimCode) {
        setError('Código de verificação incorreto.');
        return;
      }
      onLocalLogin({
        email: normalized,
        nome: signupNome.trim(),
        provider: 'email',
        password: signupPassword,
        isNewSignup: true,
      });
      return;
    }

    setLoading(true);
    try {
      const { error: otpErr } = await supabase.auth.verifyOtp({
        email: normalized,
        token,
        type: 'signup',
      });
      if (otpErr) {
        setError(translateAuthEmailError(otpErr.message, otpErr.code));
        return;
      }
      onSuccess();
    } finally {
      setLoading(false);
    }
  };

  const handleResendSignupCode = async () => {
    if (signupCooldown > 0) return;
    resetMessages();
    const normalized = signupEmail.trim().toLowerCase();
    if (!normalized) return;

    if (!isSupabaseConfigured || !supabase) {
      const generated = String(Math.floor(100000 + Math.random() * 900000));
      setLocalSimCode(generated);
      setSignupCooldown(EMAIL_COOLDOWN_SECONDS);
      setInfoMsg(`Modo Local: novo código gerado (${generated}).`);
      return;
    }

    setLoading(true);
    try {
      const { error: resendErr } = await supabase.auth.resend({
        type: 'signup',
        email: normalized,
        options: {
          emailRedirectTo: window.location.origin,
        },
      });
      if (resendErr) {
        const lower = resendErr.message.toLowerCase();
        if (lower.includes('rate limit') || lower.includes('security purposes')) {
          setSignupCooldown(EMAIL_COOLDOWN_SECONDS);
        }
        setError(translateAuthEmailError(resendErr.message, resendErr.code));
        return;
      }
      setSignupCooldown(EMAIL_COOLDOWN_SECONDS);
      setInfoMsg(
        `Novo código de verificação enviado para ${normalized}. Confira também a pasta Spam / Lixo Eletrônico.`,
      );
    } finally {
      setLoading(false);
    }
  };

  const handleResendRecoveryLink = async () => {
    if (recoveryCooldown > 0) return;
    resetMessages();
    const normalized = forgotEmail.trim().toLowerCase();
    if (!normalized) return;

    if (!isSupabaseConfigured || !supabase) {
      const exists = localUsers.some((u) => u.email.toLowerCase() === normalized);
      if (!exists) {
        setUnregisteredRecoveryEmail(normalized);
        setError(
          `O e-mail ${normalized} ainda não foi cadastrado no sistema. Crie uma conta antes de recuperar a senha.`,
        );
        return;
      }
      const generated = String(Math.floor(100000 + Math.random() * 900000));
      setLocalSimCode(generated);
      setRecoveryCooldown(EMAIL_COOLDOWN_SECONDS);
      setInfoMsg(`Modo Local: novo código gerado (${generated}).`);
      return;
    }

    setLoading(true);
    try {
      const { data: registered, error: checkErr } = await supabase.rpc(
        'is_email_registered',
        { p_email: normalized },
      );
      if (checkErr) {
        setError(
          'Não foi possível verificar o cadastro do e-mail no banco de dados agora. Tente novamente em instantes.',
        );
        return;
      }
      if (registered !== true) {
        setUnregisteredRecoveryEmail(normalized);
        setError(
          `O e-mail ${normalized} não foi cadastrado ainda. Crie uma conta primeiro antes de solicitar a recuperação de senha.`,
        );
        setForgotStep('request');
        return;
      }

      const { error: recErr } = await supabase.auth.resetPasswordForEmail(normalized, {
        redirectTo: window.location.origin,
      });
      if (recErr) {
        const lower = recErr.message.toLowerCase();
        if (lower.includes('rate limit') || lower.includes('security purposes')) {
          setRecoveryCooldown(EMAIL_COOLDOWN_SECONDS);
        }
        setError(translateAuthEmailError(recErr.message, recErr.code));
        return;
      }
      setRecoveryCooldown(EMAIL_COOLDOWN_SECONDS);
      setInfoMsg(
        `Novo link de recuperação enviado para ${normalized}. Confira sua caixa de entrada e a pasta Spam / Lixo Eletrônico.`,
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSendRecoveryLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (recoveryCooldown > 0) return;
    resetMessages();
    const normalized = forgotEmail.trim().toLowerCase();
    if (!normalized || !normalized.includes('@')) {
      setError('Informe um e-mail válido.');
      return;
    }

    if (!isSupabaseConfigured || !supabase) {
      const exists = localUsers.some((u) => u.email.toLowerCase() === normalized);
      if (!exists) {
        setUnregisteredRecoveryEmail(normalized);
        setError(
          `O e-mail ${normalized} não foi cadastrado ainda. Crie uma conta primeiro antes de recuperar a senha.`,
        );
        return;
      }
      const generated = String(Math.floor(100000 + Math.random() * 900000));
      setLocalSimCode(generated);
      setRecoveryCooldown(EMAIL_COOLDOWN_SECONDS);
      setForgotStep('verify');
      setInfoMsg(
        `Modo Local: código de verificação gerado (${generated}) para testar a redefinição.`,
      );
      return;
    }

    setLoading(true);
    try {
      const { data: registered, error: checkErr } = await supabase.rpc(
        'is_email_registered',
        { p_email: normalized },
      );
      if (checkErr) {
        setError(
          'Não foi possível verificar se o e-mail está cadastrado no banco de dados. Tente novamente em instantes.',
        );
        return;
      }
      if (registered !== true) {
        setUnregisteredRecoveryEmail(normalized);
        setError(
          `Este e-mail (${normalized}) não foi cadastrado ainda. Por favor, crie uma conta antes de tentar recuperar a senha.`,
        );
        return;
      }

      const { error: recErr } = await supabase.auth.resetPasswordForEmail(normalized, {
        redirectTo: window.location.origin,
      });
      if (recErr) {
        const lower = recErr.message.toLowerCase();
        if (lower.includes('rate limit') || lower.includes('security purposes')) {
          setRecoveryCooldown(EMAIL_COOLDOWN_SECONDS);
        }
        setError(translateAuthEmailError(recErr.message, recErr.code));
        return;
      }
      setRecoveryCooldown(EMAIL_COOLDOWN_SECONDS);
      setForgotStep('sent');
      setInfoMsg(
        `Enviamos um link de recuperação de senha para ${normalized}. Clique no link enviado no seu e-mail para cadastrar uma nova senha aqui no site.`,
      );
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyRecoveryCode = async (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();
    const normalized = forgotEmail.trim().toLowerCase();

    if (forgotNewPass.length < 6) {
      setError('A nova senha deve ter no mínimo 6 caracteres.');
      return;
    }
    if (forgotNewPass !== forgotConfirmPass) {
      setError('A confirmação da nova senha não confere.');
      return;
    }

    if (!isSupabaseConfigured || !supabase) {
      if (forgotOtp.trim() !== localSimCode) {
        setError('Código de verificação incorreto.');
        return;
      }
      onLocalResetPassword?.(normalized, forgotNewPass);
      setForgotStep('done');
      setInfoMsg('Senha alterada com sucesso! Agora já pode entrar com sua nova senha.');
      return;
    }

    setLoading(true);
    try {
      const { error: verifyErr } = await supabase.auth.verifyOtp({
        email: normalized,
        token: forgotOtp.trim(),
        type: 'recovery',
      });
      if (verifyErr) {
        setError(translateAuthEmailError(verifyErr.message, verifyErr.code));
        return;
      }

      const { error: updErr } = await supabase.auth.updateUser({
        password: forgotNewPass,
      });
      if (updErr) {
        setError(translateAuthEmailError(updErr.message, updErr.code));
        return;
      }

      await supabase.auth.signOut();
      setForgotStep('done');
      setInfoMsg('Nova senha cadastrada com sucesso! Já pode entrar com e-mail e senha.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="relative flex min-h-dvh items-center justify-center overflow-x-hidden bg-[#7e2212] p-4 pt-[calc(1rem+env(safe-area-inset-top,0px))] pb-[calc(1rem+env(safe-area-inset-bottom,0px))]"
      style={{
        backgroundImage:
          "radial-gradient(circle at 50% 45%, rgba(158, 50, 28, 0.35), rgba(74, 18, 8, 0.78)), url('/mosaico-carne.png')",
        backgroundRepeat: 'no-repeat, repeat',
        backgroundSize: 'cover, 240px auto',
        backgroundPosition: 'center, center',
      }}
    >
      <div className="relative z-10 w-full max-w-md overflow-hidden rounded-2xl border border-[#f2cb16]/45 bg-white shadow-2xl">
        <div className="h-2 w-full bg-[#f2cb16]" />

        <div className="bg-[#9e321c] px-6 py-6 text-white">
          <div className="flex items-start gap-3.5">
            <img
              src="/logo-santuario.png"
              alt="Brasão Santuário Senhor do Bonfim"
              width={56}
              height={64}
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
              <strong>Modo Local (Navegador):</strong> Ambiente sem conexão Supabase neste
              momento. Todas as telas e aprovações podem ser testadas localmente.
            </div>
          )}

          {activeError && (
            <div className="space-y-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-800">
              <div>{activeError}</div>
              {unregisteredRecoveryEmail && (
                <button
                  type="button"
                  onClick={() => {
                    const pendingEmail = unregisteredRecoveryEmail;
                    switchMode('signup');
                    setSignupEmail(pendingEmail);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#9e321c] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#742010]"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  Criar conta com este e-mail
                </button>
              )}
              {isSupabasePausedOrUnreachableError(activeError) &&
                loadCloudEmergencyMirror() && (
                  <button
                    type="button"
                    onClick={() => {
                      const mirror = loadCloudEmergencyMirror();
                      if (!mirror) return;
                      void buildFullSystemBackupEnvelope(mirror.snapshot).then((env) => {
                        triggerDownloadJsonFile(
                          `Espelho_Emergencia_Santuario_Bonfim_${mirror.savedAt.slice(0, 10)}.json`,
                          JSON.stringify(env, null, 2),
                        );
                      });
                    }}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-[#d6c5b3] bg-white px-3 py-1.5 text-[11px] font-semibold text-[#742010] hover:bg-[#fdf6dc]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Baixar último espelho local de segurança (.json)
                  </button>
                )}
            </div>
          )}

          {infoMsg && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
              {infoMsg}
            </div>
          )}

          {/* MODO LOGIN */}
          {mode === 'login' && (
            <>
              {permitirLoginGoogle && (
                <div className="space-y-2.5">
                  <button
                    type="button"
                    onClick={handleGoogleLogin}
                    disabled={googleLoading}
                    className="flex w-full items-center justify-center gap-2.5 rounded-lg border border-[#d6c5b3] bg-white px-4 py-2.5 text-sm font-semibold text-[#2b1410] transition hover:border-[#9e321c] hover:bg-[#faf6f0] disabled:opacity-50"
                  >
                    <GoogleIcon />
                    {googleLoading
                      ? 'Conectando ao Google…'
                      : 'Entrar ou criar conta com Google'}
                  </button>
                  <p className="text-center text-[11px] text-[#6b4c43]">
                    Novas contas dependem de autorização do Administrador para acessar os dados.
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
                      ou entre com e-mail e senha
                    </span>
                    <div className="flex-grow border-t border-[#eadfd3]" />
                  </div>
                </div>
              )}

              <form onSubmit={handleEmailLogin} className="space-y-3.5">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#2b1410]">
                    E-mail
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
                  <div className="mb-1 flex items-center justify-between">
                    <label className="block text-xs font-medium text-[#2b1410]">Senha</label>
                    <button
                      type="button"
                      onClick={() => switchMode('forgot')}
                      className="text-xs font-medium text-[#9e321c] hover:underline"
                    >
                      Esqueci minha senha
                    </button>
                  </div>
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
                  {loading ? 'Entrando…' : 'Entrar com E-mail e Senha'}
                </button>
              </form>

              <button
                type="button"
                onClick={() => switchMode('signup')}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#d6c5b3] bg-[#faf6f0] px-3 py-2 text-xs font-semibold text-[#742010] hover:bg-[#fdf6dc]"
              >
                <UserPlus className="h-4 w-4 text-[#9e321c]" />
                Criar conta com E-mail e Senha (requer aprovação)
              </button>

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
                  Entrar direto no Modo Local (com Administrador)
                </button>
              )}
            </>
          )}

          {/* MODO CADASTRO POR E-MAIL (SEM GOOGLE) */}
          {mode === 'signup' && (
            <div className="space-y-3.5">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-[#742010]">
                  Criar Conta sem Google
                </h2>
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#9e321c] hover:underline"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Voltar ao login
                </button>
              </div>

              {!signupAwaitConfirm ? (
                <form onSubmit={handleEmailSignUp} className="space-y-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#2b1410]">
                      Nome completo
                    </label>
                    <input
                      type="text"
                      required
                      value={signupNome}
                      onChange={(e) => setSignupNome(e.target.value)}
                      placeholder="Ex: Maria da Secretaria"
                      className="w-full rounded-lg border border-[#d6c5b3] px-3 py-2 text-sm focus:border-[#9e321c] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#2b1410]">
                      E-mail
                    </label>
                    <input
                      type="email"
                      required
                      value={signupEmail}
                      onChange={(e) => setSignupEmail(e.target.value)}
                      placeholder="seu-email@dominio.com"
                      className="w-full rounded-lg border border-[#d6c5b3] px-3 py-2 text-sm focus:border-[#9e321c] focus:outline-none"
                    />
                  </div>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#2b1410]">
                        Senha (mín. 6)
                      </label>
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={signupPassword}
                        onChange={(e) => setSignupPassword(e.target.value)}
                        className="w-full rounded-lg border border-[#d6c5b3] px-3 py-2 text-sm focus:border-[#9e321c] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#2b1410]">
                        Confirmar senha
                      </label>
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={signupConfirm}
                        onChange={(e) => setSignupConfirm(e.target.value)}
                        className="w-full rounded-lg border border-[#d6c5b3] px-3 py-2 text-sm focus:border-[#9e321c] focus:outline-none"
                      />
                    </div>
                  </div>
                  <p className="rounded-lg border border-[#eadfd3] bg-[#faf6f0] px-3 py-2 text-[11px] leading-relaxed text-[#6b4c43]">
                    Enviaremos uma confirmação para o seu e-mail (por{' '}
                    <strong>código de 6 dígitos</strong> ou{' '}
                    <strong>link de verificação</strong>, conforme configuração do servidor). Após
                    confirmar o e-mail, seu acesso ficará aguardando autorização do{' '}
                    <strong>Administrador</strong>.
                  </p>
                  <button
                    type="submit"
                    disabled={loading || signupCooldown > 0}
                    className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#9e321c] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#742010] disabled:opacity-50"
                  >
                    <UserPlus className="h-4 w-4" />
                    {loading
                      ? 'Enviando código…'
                      : signupCooldown > 0
                        ? `Aguarde ${signupCooldown}s para solicitar código`
                        : 'Solicitar Cadastro e Enviar Código'}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleVerifySignupOtp} className="space-y-3">
                  <div className="rounded-lg border border-[#eadfd3] bg-[#faf6f0] px-3 py-2.5 text-xs text-[#6b4c43]">
                    Confira o e-mail enviado para{' '}
                    <strong className="text-[#2b1410]">{signupEmail.trim().toLowerCase()}</strong>.
                    Se chegou um <strong>código de 6 dígitos</strong>, digite abaixo; se chegou um{' '}
                    <strong>link de confirmação</strong>, basta clicar no link no e-mail.
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#2b1410]">
                      Código de verificação (6 dígitos)
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      required
                      value={signupOtp}
                      onChange={(e) => setSignupOtp(e.target.value)}
                      placeholder="000000"
                      className="w-full rounded-lg border border-[#d6c5b3] px-3 py-2 text-center font-mono text-base tracking-widest focus:border-[#9e321c] focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={loading}
                    className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#9e321c] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#742010] disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    {loading ? 'Validando…' : 'Validar código e confirmar cadastro'}
                  </button>
                  <div className="flex flex-col gap-1.5 pt-1">
                    <button
                      type="button"
                      disabled={loading || signupCooldown > 0}
                      onClick={() => void handleResendSignupCode()}
                      className="w-full text-center text-xs font-medium text-[#9e321c] hover:underline disabled:opacity-50"
                    >
                      {signupCooldown > 0
                        ? `Aguarde ${signupCooldown}s para reenviar código`
                        : 'Não recebeu? Reenviar código por e-mail'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setSignupAwaitConfirm(false)}
                      className="w-full text-center text-xs text-[#6b4c43] hover:underline"
                    >
                      Alterar dados do cadastro
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

          {/* MODO ESQUECI MINHA SENHA (LINK DE RECUPERAÇÃO POR E-MAIL) */}
          {mode === 'forgot' && (
            <div className="space-y-3.5">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-[#742010]">
                  Recuperar Senha por E-mail
                </h2>
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#9e321c] hover:underline"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Voltar ao login
                </button>
              </div>

              {forgotStep === 'request' && (
                <form onSubmit={handleSendRecoveryLink} className="space-y-3">
                  <div className="rounded-lg border border-[#eadfd3] bg-[#faf6f0] px-3 py-2.5 text-xs leading-relaxed text-[#6b4c43]">
                    Informe o e-mail já cadastrado da sua conta. Enviaremos um{' '}
                    <strong>link de recuperação</strong> para o seu e-mail (não um código de
                    autenticação). Ao clicar no link recebido, a tela para cadastrar sua nova senha
                    abrirá automaticamente aqui no site.
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#2b1410]">
                      E-mail cadastrado
                    </label>
                    <input
                      type="email"
                      required
                      value={forgotEmail}
                      onChange={(e) => setForgotEmail(e.target.value)}
                      placeholder="seu-email@dominio.com"
                      className="w-full rounded-lg border border-[#d6c5b3] px-3 py-2 text-sm focus:border-[#9e321c] focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={loading || recoveryCooldown > 0}
                    className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#9e321c] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#742010] disabled:opacity-50"
                  >
                    <Mail className="h-4 w-4" />
                    {loading
                      ? 'Verificando e enviando link…'
                      : recoveryCooldown > 0
                        ? `Aguarde ${recoveryCooldown}s para solicitar`
                        : 'Enviar link de recuperação por e-mail'}
                  </button>
                </form>
              )}

              {forgotStep === 'sent' && (
                <div className="space-y-3">
                  <div className="rounded-lg border border-[#eadfd3] bg-[#faf6f0] p-3.5 text-xs leading-relaxed text-[#2b1410] space-y-2">
                    <div className="font-semibold text-[#742010]">
                      Verifique sua caixa de entrada e clique no link enviado
                    </div>
                    <p className="text-[#6b4c43]">
                      O sistema enviou um <strong>link de redefinição de senha</strong> (não é
                      enviado código numérico) para{' '}
                      <strong className="text-[#2b1410]">
                        {forgotEmail.trim().toLowerCase()}
                      </strong>
                      . Confira também a pasta <strong>Spam / Lixo Eletrônico</strong> e clique no
                      link para definir sua nova senha.
                    </p>
                  </div>

                  <div className="flex flex-col gap-2 pt-1">
                    <button
                      type="button"
                      disabled={loading || recoveryCooldown > 0}
                      onClick={() => void handleResendRecoveryLink()}
                      className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#d6c5b3] bg-white px-4 py-2 text-xs font-semibold text-[#9e321c] hover:bg-[#fdf6dc] disabled:opacity-50"
                    >
                      <Mail className="h-3.5 w-3.5" />
                      {recoveryCooldown > 0
                        ? `Aguarde ${recoveryCooldown}s para reenviar link`
                        : 'Não recebeu? Reenviar link por e-mail'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        resetMessages();
                        setForgotStep('request');
                      }}
                      className="w-full text-center text-xs text-[#6b4c43] hover:underline"
                    >
                      Alterar e-mail informado
                    </button>
                  </div>
                </div>
              )}

              {forgotStep === 'verify' && (
                <form onSubmit={handleVerifyRecoveryCode} className="space-y-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#2b1410]">
                      Código de autenticação (Modo Local)
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      required
                      value={forgotOtp}
                      onChange={(e) => setForgotOtp(e.target.value)}
                      placeholder="000000"
                      className="w-full rounded-lg border border-[#d6c5b3] px-3 py-2 text-center font-mono text-base tracking-widest focus:border-[#9e321c] focus:outline-none"
                    />
                  </div>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#2b1410]">
                        Nova senha (mín. 6)
                      </label>
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={forgotNewPass}
                        onChange={(e) => setForgotNewPass(e.target.value)}
                        className="w-full rounded-lg border border-[#d6c5b3] px-3 py-2 text-sm focus:border-[#9e321c] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#2b1410]">
                        Confirmar senha
                      </label>
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={forgotConfirmPass}
                        onChange={(e) => setForgotConfirmPass(e.target.value)}
                        className="w-full rounded-lg border border-[#d6c5b3] px-3 py-2 text-sm focus:border-[#9e321c] focus:outline-none"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={loading}
                    className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#9e321c] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#742010] disabled:opacity-50"
                  >
                    <KeyRound className="h-4 w-4" />
                    {loading ? 'Validando…' : 'Validar código e salvar nova senha'}
                  </button>
                  <div className="flex flex-col gap-1.5 pt-1">
                    <button
                      type="button"
                      disabled={loading || recoveryCooldown > 0}
                      onClick={() => void handleResendRecoveryLink()}
                      className="w-full text-center text-xs font-medium text-[#9e321c] hover:underline disabled:opacity-50"
                    >
                      {recoveryCooldown > 0
                        ? `Aguarde ${recoveryCooldown}s para reenviar`
                        : 'Não recebeu? Reenviar código local'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setForgotStep('request')}
                      className="w-full text-center text-xs text-[#6b4c43] hover:underline"
                    >
                      Alterar e-mail informado
                    </button>
                  </div>
                </form>
              )}

              {forgotStep === 'done' && (
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#9e321c] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#742010]"
                >
                  Ir para o Login com Nova Senha
                </button>
              )}
            </div>
          )}

          {onOpenPublicView && (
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
          )}
        </div>
      </div>
    </div>
  );
}
