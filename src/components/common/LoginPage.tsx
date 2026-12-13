import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { supabase } from '../../lib/supabase';
import {
  Mail,
  Lock,
  LogIn,
  AlertCircle,
  RefreshCw,
  Eye,
  EyeOff,
  Star,
  ShieldCheck,
  QrCode,
  BarChart3,
  TrendingUp,
  CheckCircle2,
  X
} from 'lucide-react';
import { BrandLogo, usePlatformBranding } from './BrandLogo';
import { restoreDefaultDocumentMeta } from '../../lib/documentMeta';
import { PWAInstallButton } from './PWAInstallButton';

const GROWTH_BARS = [
  { month: 'Out', height: 34 },
  { month: 'Nov', height: 46 },
  { month: 'Dez', height: 58 },
  { month: 'Jan', height: 70 },
  { month: 'Fev', height: 84 },
  { month: 'Mar', height: 100, current: true }
];

const VALUE_PILLARS = [
  {
    icon: ShieldCheck,
    title: 'Blindagem de Reputação',
    description: 'Recupere clientes insatisfeitos antes de irem para o Google.'
  },
  {
    icon: QrCode,
    title: 'Placas NFC & QR Code',
    description: 'Avaliação em 1 toque diretamente no balcão.'
  },
  {
    icon: BarChart3,
    title: 'Painel em Tempo Real',
    description: 'Acompanhe feedbacks e desempenho da sua equipa.'
  }
];

export const LoginPage: React.FC = () => {
  const { signInWithEmail } = useAuth();
  const { platformName } = usePlatformBranding();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Password recovery modal state
  const [showResetModal, setShowResetModal] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetLoading, setResetLoading] = useState(false);
  const [resetStatus, setResetStatus] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  useEffect(() => {
    restoreDefaultDocumentMeta();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password.trim()) {
      setError('Por favor, preencha todos os campos.');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      await signInWithEmail(email, password);
    } catch (err: any) {
      console.error('Login error:', err);
      if (err?.code === 'auth/wrong-password' || err?.message?.includes('Invalid login credentials')) {
        setError('Credenciais incorretas. Por favor, verifique o e-mail e a senha.');
      } else if (err?.code === 'auth/invalid-email') {
        setError('O e-mail introduzido não é válido.');
      } else if (err?.code === 'auth/user-disabled') {
        setError('Esta conta foi desativada pelo administrador.');
      } else {
        setError('Erro ao autenticar. Verifique os dados introduzidos e tente novamente.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleOpenResetModal = () => {
    setResetEmail(email.trim());
    setResetStatus(null);
    setShowResetModal(true);
  };

  const handlePasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = resetEmail.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setResetStatus({
        type: 'error',
        message: 'Por favor, introduza um endereço de e-mail válido.'
      });
      return;
    }

    setResetLoading(true);
    setResetStatus(null);
    try {
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
        redirectTo: window.location.origin
      });
      if (resetError) {
        setResetStatus({
          type: 'error',
          message:
            'Não foi possível enviar o link automaticamente. Contacte o administrador para redefinir a sua senha.'
        });
      } else {
        setResetStatus({
          type: 'success',
          message:
            'Se existir uma conta associada a este e-mail, enviámos as instruções de recuperação. Verifique também a pasta de spam.'
        });
      }
    } catch {
      setResetStatus({
        type: 'error',
        message: 'Erro de ligação. Tente novamente ou contacte o suporte.'
      });
    } finally {
      setResetLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full relative overflow-x-hidden bg-[#090B10] text-white font-sans selection:bg-amber-500/30 selection:text-amber-100">
      {/* Fundo Dark Unificado com Brilhos Radiais Subtis Âmbar/Dourado */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 overflow-hidden"
      >
        <div
          className="absolute -top-32 -left-24 w-[460px] h-[460px] rounded-full opacity-90 blur-3xl"
          style={{
            background:
              'radial-gradient(circle, rgba(245, 158, 11, 0.14) 0%, rgba(249, 115, 22, 0.04) 48%, rgba(9, 11, 16, 0) 75%)'
          }}
        />
        <div
          className="absolute -bottom-40 -right-24 w-[540px] h-[540px] rounded-full opacity-90 blur-3xl"
          style={{
            background:
              'radial-gradient(circle, rgba(251, 191, 36, 0.12) 0%, rgba(245, 158, 11, 0.04) 50%, rgba(9, 11, 16, 0) 75%)'
          }}
        />
        <div
          className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[720px] h-[720px] rounded-full opacity-50 blur-3xl"
          style={{
            background:
              'radial-gradient(circle, rgba(255, 255, 255, 0.03) 0%, rgba(13, 17, 23, 0) 70%)'
          }}
        />
      </div>

      {/* Container Principal Split-Screen Unificado (Mobile: 1 col | Desktop: 45% Esq / 55% Dir) */}
      <div className="relative z-10 min-h-screen w-full max-w-7xl mx-auto px-5 sm:px-8 lg:px-10 py-8 sm:py-12 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
        {/* Coluna Esquerda (~45% em Desktop | 100% em Mobile) */}
        <div className="lg:col-span-5 w-full max-w-[430px] mx-auto flex flex-col justify-center gap-6">
          {/* Logo Oficial Editável + Título */}
          <div className="space-y-4 text-center lg:text-left">
            <div className="flex justify-center lg:justify-start">
              <BrandLogo
                size="lg"
                variant="transparent"
                className="!w-auto !h-16 sm:!h-[72px] max-w-[220px] object-contain rounded-none"
              />
            </div>
            <div className="space-y-1.5">
              <h1 className="text-2xl sm:text-[28px] font-bold tracking-tight text-white leading-tight">
                Aceda à sua{' '}
                <span className="bg-gradient-to-r from-amber-400 to-orange-400 bg-clip-text text-transparent">
                  plataforma
                </span>
              </h1>
              <p className="text-sm text-slate-400 leading-relaxed">
                Gerencie a reputação da sua empresa, recupere clientes insatisfeitos e impulsione avaliações 5 estrelas no Google.
              </p>
            </div>
          </div>

          {/* Cartão Glassmorphism de Login */}
          <div className="bg-white/[0.04] backdrop-blur-xl border border-white/10 rounded-2xl p-6 sm:p-7 shadow-2xl shadow-black/40 space-y-5">
            {error && (
              <div
                role="alert"
                className="p-3.5 bg-rose-500/10 border border-rose-500/25 text-rose-200 rounded-xl text-xs font-medium flex items-start gap-2.5"
              >
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" strokeWidth={1.75} />
                <span>{error}</span>
              </div>
            )}

            <form className="space-y-5" onSubmit={handleSubmit} autoComplete="off">
              <div className="space-y-4">
                <div>
                  <label
                    htmlFor="email-address"
                    className="block text-xs font-semibold text-slate-300 mb-1.5"
                  >
                    Endereço de E-mail
                  </label>
                  <div className="relative">
                    <Mail
                      className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      strokeWidth={1.75}
                    />
                    <input
                      id="email-address"
                      name="email"
                      type="email"
                      autoComplete="off"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="h-12 pl-10 pr-4 w-full text-sm text-white bg-white/[0.05] rounded-xl border border-white/10 outline-none focus:bg-white/[0.07] focus:border-amber-500/70 focus:ring-2 focus:ring-amber-500/20 transition-all placeholder:text-slate-500"
                      placeholder="nome@empresa.pt"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label
                      htmlFor="password"
                      className="block text-xs font-semibold text-slate-300"
                    >
                      Senha
                    </label>
                    <button
                      type="button"
                      onClick={handleOpenResetModal}
                      className="text-xs font-medium text-amber-400/90 hover:text-amber-300 transition cursor-pointer"
                    >
                      Esqueceu a senha?
                    </button>
                  </div>
                  <div className="relative">
                    <Lock
                      className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      strokeWidth={1.75}
                    />
                    <input
                      id="password"
                      name="password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="h-12 pl-10 pr-11 w-full text-sm text-white bg-white/[0.05] rounded-xl border border-white/10 outline-none focus:bg-white/[0.07] focus:border-amber-500/70 focus:ring-2 focus:ring-amber-500/20 transition-all placeholder:text-slate-500"
                      placeholder="Introduza a sua senha"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/60 cursor-pointer transition p-1.5 rounded-lg"
                      title={showPassword ? 'Ocultar senha' : 'Ver senha'}
                      aria-label={showPassword ? 'Ocultar senha' : 'Ver senha'}
                    >
                      {showPassword ? (
                        <EyeOff className="w-4 h-4" strokeWidth={1.75} />
                      ) : (
                        <Eye className="w-4 h-4" strokeWidth={1.75} />
                      )}
                    </button>
                  </div>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full h-12 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 active:from-amber-600 active:to-orange-600 text-white font-semibold text-sm shadow-lg shadow-amber-500/15 transition-all duration-150 flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
              >
                {loading ? (
                  <RefreshCw className="w-4 h-4 animate-spin" />
                ) : (
                  <LogIn className="w-4 h-4" strokeWidth={2} />
                )}
                <span>{loading ? 'A autenticar...' : 'Entrar na Conta'}</span>
              </button>
            </form>
          </div>

          {/* Botão Secundário Discreto: Instalar App do Painel */}
          <div>
            <PWAInstallButton variant="login" />
          </div>

          {/* Rodapé Escuro Limpo com Logo */}
          <footer className="pt-4 border-t border-white/[0.08] flex flex-col items-center lg:items-start gap-2 text-center lg:text-left">
            <div className="flex items-center gap-2">
              <BrandLogo
                size="xs"
                variant="transparent"
                className="!w-auto !h-5 max-w-[90px] object-contain rounded-none opacity-85"
              />
              <span className="text-xs text-slate-400">
                © {new Date().getFullYear()} {platformName || 'GlowfyHub'} · Todos os direitos reservados.
              </span>
            </div>
            <p className="text-[11px] text-slate-500">
              Operação internacional: Europa (€) · Brasil (R$)
            </p>
          </footer>
        </div>

        {/* Coluna Direita (~55% em Desktop | Oculta em Mobile | Painel Glassmorphism Contínuo) */}
        <div className="hidden lg:flex lg:col-span-7 flex-col justify-center">
          <div className="bg-white/[0.03] backdrop-blur-xl border border-white/10 rounded-3xl p-8 xl:p-10 shadow-2xl shadow-black/40 space-y-8 relative overflow-hidden">
            {/* Subtle top highlight hairline */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-amber-400/40 to-transparent"
            />

            {/* Proposta de Valor */}
            <div className="space-y-3">
              <p className="text-xs font-semibold tracking-wider uppercase text-amber-400/90">
                Gestão de Reputação &amp; Google Reviews
              </p>
              <h2 className="text-3xl xl:text-[34px] font-bold tracking-tight leading-[1.18] text-white [text-wrap:balance]">
                Transforme cada cliente satisfeito em avaliações 5 estrelas no Google.
              </h2>
            </div>

            {/* Bloco de Prova Visual: 4.9 ★ + Gráfico + Métricas */}
            <div className="bg-[#0D1117]/75 border border-white/10 rounded-2xl p-6 space-y-5">
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-2.5">
                  <div className="flex items-center gap-0.5" aria-label="Avaliação 4.9 de 5 estrelas">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <Star
                        key={n}
                        className="w-4 h-4 fill-[#FBBC05] text-[#FBBC05]"
                      />
                    ))}
                  </div>
                  <span className="text-lg font-bold text-white tabular-nums tracking-tight">
                    4.9
                  </span>
                </div>

                <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
                  <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" strokeWidth={1.75} />
                  <span>Filtro Inteligente Ativo</span>
                </div>
              </div>

              <p className="text-sm text-slate-300 leading-relaxed">
                &ldquo;Atendimento impecável do início ao fim. O processo de avaliação pelo QR Code no balcão levou menos de 10 segundos.&rdquo;
              </p>

              {/* Gráfico de Barras (+184% em 90 dias) */}
              <div className="pt-2 space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-400 font-medium">
                    Crescimento de avaliações 5 estrelas
                  </span>
                  <span className="inline-flex items-center gap-1 text-amber-300 font-semibold tabular-nums">
                    <TrendingUp className="w-3.5 h-3.5" strokeWidth={2} />
                    +184% em 90 dias
                  </span>
                </div>

                <div className="grid grid-cols-6 items-end gap-2.5 h-20 pt-2">
                  {GROWTH_BARS.map((bar) => (
                    <div
                      key={bar.month}
                      className="flex flex-col items-center gap-1.5 h-full justify-end"
                    >
                      <div
                        className={`w-full rounded-md transition-all ${
                          bar.current
                            ? 'bg-gradient-to-t from-amber-500 to-orange-400 shadow-sm shadow-amber-500/30'
                            : 'bg-white/12'
                        }`}
                        style={{ height: `${bar.height}%` }}
                      />
                      <span className="text-[11px] text-slate-400 tabular-nums">
                        {bar.month}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Métricas Resumo */}
              <div className="grid grid-cols-3 divide-x divide-white/10 pt-4 border-t border-white/10 text-left">
                <div className="pr-3">
                  <div className="text-base font-bold text-white tabular-nums">+428</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">Novas 5★ no Google</div>
                </div>
                <div className="px-3">
                  <div className="text-base font-bold text-emerald-300 tabular-nums">92%</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">Casos recuperados</div>
                </div>
                <div className="pl-3">
                  <div className="text-base font-bold text-amber-300 tabular-nums">12s</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">Tempo por avaliação</div>
                </div>
              </div>
            </div>

            {/* 3 Pilares com Acentos Âmbar/Dourado */}
            <div className="grid grid-cols-1 gap-4 pt-1">
              {VALUE_PILLARS.map((pillar) => {
                const Icon = pillar.icon;
                return (
                  <div key={pillar.title} className="flex items-start gap-3.5">
                    <div className="w-9 h-9 rounded-xl bg-amber-500/[0.08] border border-amber-400/20 flex items-center justify-center text-amber-300 shrink-0 mt-0.5">
                      <Icon className="w-4 h-4" strokeWidth={1.75} />
                    </div>
                    <div className="space-y-0.5">
                      <h3 className="text-sm font-semibold text-white tracking-wide">
                        {pillar.title}
                      </h3>
                      <p className="text-xs text-slate-400 leading-relaxed">
                        {pillar.description}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Modal Dark Glass: Recuperar Senha */}
      {showResetModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-4">
          <div className="w-full max-w-sm rounded-2xl bg-[#11151E] border border-white/10 p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <h3 className="text-sm font-bold text-white">Recuperar Senha</h3>
              <button
                type="button"
                onClick={() => setShowResetModal(false)}
                aria-label="Fechar"
                className="p-1.5 text-slate-400 hover:text-white hover:bg-white/10 rounded-lg transition cursor-pointer"
              >
                <X className="w-4 h-4" strokeWidth={1.75} />
              </button>
            </div>

            <p className="text-xs text-slate-400 leading-relaxed">
              Introduza o e-mail da sua conta para receber um link de redefinição de senha.
            </p>

            {resetStatus && (
              <div
                className={`p-3 rounded-xl text-xs font-medium flex items-start gap-2 border ${
                  resetStatus.type === 'success'
                    ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-200'
                    : 'bg-rose-500/10 border-rose-500/25 text-rose-200'
                }`}
              >
                {resetStatus.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" strokeWidth={1.75} />
                ) : (
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" strokeWidth={1.75} />
                )}
                <span>{resetStatus.message}</span>
              </div>
            )}

            <form onSubmit={handlePasswordReset} className="space-y-4">
              <div>
                <label
                  htmlFor="reset-email"
                  className="block text-xs font-semibold text-slate-300 mb-1.5"
                >
                  E-mail da Conta
                </label>
                <input
                  id="reset-email"
                  type="email"
                  required
                  value={resetEmail}
                  onChange={(e) => setResetEmail(e.target.value)}
                  placeholder="nome@empresa.pt"
                  className="h-11 px-3.5 w-full text-sm text-white bg-white/[0.05] rounded-xl border border-white/10 outline-none focus:border-amber-500/70 focus:ring-2 focus:ring-amber-500/20 placeholder:text-slate-500 transition-all"
                />
              </div>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowResetModal(false)}
                  className="flex-1 h-11 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] text-slate-300 text-xs font-semibold border border-white/10 transition cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={resetLoading}
                  className="flex-1 h-11 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-white text-xs font-semibold transition flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
                >
                  {resetLoading && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                  <span>Enviar Link</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
