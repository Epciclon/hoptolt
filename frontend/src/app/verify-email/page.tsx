'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { MailCheck, RefreshCw, ArrowLeft, ShieldCheck } from 'lucide-react';
import { AuthLayout } from '@/modules/auth/components/AuthLayout';
import { useAuthContext } from '@/modules/auth/contexts/AuthContext';
import { authService } from '@/modules/auth/services/auth.service';
import { translateAuthError } from '@/modules/auth/utils/auth-errors';
import {
  clearPendingVerification,
  hasSuspiciousAuthParams,
  readPendingVerification,
  savePendingVerification,
  stripCurrentUrlParams,
} from '@/modules/auth/utils/pending-verification';
import { createClient } from '@/utils/supabase/client';
import { useToast } from '@/shared/contexts/ToastContext';
import { APP_VERSION, APP_COPYRIGHT } from '@/lib/constants';

const RESEND_COOLDOWN_SECONDS = 60;

function extractCooldownSeconds(message: string): number | null {
  const match = /esperar (\d+) segundo/i.exec(message);
  if (!match) return null;
  const parsed = Number.parseInt(match[1], 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function getResendButtonLabel(isResending: boolean, cooldownSeconds: number): string {
  if (isResending) return 'Reenviando correo...';
  if (cooldownSeconds > 0) return `Reenviar en ${cooldownSeconds}s`;
  return 'Reenviar correo de verificación';
}

export default function VerifyEmailPage() {
  const router = useRouter();
  const { user, loading } = useAuthContext();
  const { showToast } = useToast();
  const [pendingEmail, setPendingEmail] = useState<string | null>(null);
  const [isCheckingAccess, setIsCheckingAccess] = useState(true);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);
  const [isResending, setIsResending] = useState(false);
  const [isLeaving, setIsLeaving] = useState(false);

  useEffect(() => {
    if (!loading && user) {
      clearPendingVerification();
      router.replace('/active-session');
    }
  }, [loading, user, router]);

  useEffect(() => {
    if (loading || user || typeof window === 'undefined') return;

    if (hasSuspiciousAuthParams(window.location.search, window.location.hash)) {
      stripCurrentUrlParams();
      clearPendingVerification();
      void createClient().auth.signOut().catch(() => undefined);
      router.replace('/login');
      return;
    }

    const pending = readPendingVerification();
    if (!pending) {
      router.replace('/login');
      return;
    }

    const elapsedSeconds = Math.floor((Date.now() - pending.createdAt) / 1000);
    const remaining = Math.max(0, RESEND_COOLDOWN_SECONDS - elapsedSeconds);
    setCooldownSeconds(remaining);
    setPendingEmail(pending.email);
    setIsCheckingAccess(false);
  }, [loading, user, router]);

  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const intervalId = setInterval(() => {
      setCooldownSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(intervalId);
  }, [cooldownSeconds]);

  const handleResend = async () => {
    if (!pendingEmail || isResending || isLeaving || cooldownSeconds > 0) return;
    setIsResending(true);
    try {
      const message = await authService.resendVerificationEmail(pendingEmail);
      showToast(message, 'success');
      savePendingVerification(pendingEmail);
      setCooldownSeconds(RESEND_COOLDOWN_SECONDS);
    } catch (err) {
      const msg = translateAuthError(err);
      showToast(msg, 'error');
      const retrySeconds = extractCooldownSeconds(msg);
      if (retrySeconds !== null) {
        setCooldownSeconds(retrySeconds);
      }
    } finally {
      setIsResending(false);
    }
  };

  const handleGoToLogin = () => {
    if (isLeaving) return;
    setIsLeaving(true);
    clearPendingVerification();
    router.replace('/login?registered=true');
  };

  if (loading || user || isCheckingAccess || !pendingEmail) {
    return (
      <AuthLayout>
        <div className="flex items-center justify-center p-6 h-full min-h-[50vh]">
          <div className="w-12 h-12 border-4 border-teal-500 border-t-transparent rounded-full animate-spin" />
        </div>
      </AuthLayout>
    );
  }

  const isResendDisabled = isResending || isLeaving || cooldownSeconds > 0;

  return (
    <AuthLayout>
      <div className="text-center mb-4 animate-fade-in-right" style={{ animationDelay: '0.2s' }}>
        <div className="w-12 h-12 sm:w-14 sm:h-14 bg-emerald-100 dark:bg-emerald-900/40 text-emerald-600 dark:text-emerald-400 rounded-2xl flex items-center justify-center mx-auto mb-3 shadow-sm">
          <MailCheck size={28} />
        </div>
        <h2 className="text-xl sm:text-2xl lg:text-3xl font-bold text-main mb-1.5">Verifica tu correo</h2>
        <p className="text-xs sm:text-sm text-muted">Enviamos un enlace de activación a:</p>
        <p className="mt-1.5 inline-block max-w-full px-3 py-1 rounded-lg bg-theme-surface dark:bg-slate-800 border border-default text-xs sm:text-sm font-semibold text-main break-words [overflow-wrap:anywhere]">
          {pendingEmail}
        </p>
      </div>

      <div className="space-y-3 animate-fade-in-right" style={{ animationDelay: '0.35s' }}>
        <div className="bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 rounded-2xl p-3.5 sm:p-4 space-y-2 text-left">
          <p className="text-xs sm:text-sm font-semibold text-main">Antes de iniciar sesión:</p>
          <ul className="text-xs sm:text-sm text-muted space-y-1.5 leading-relaxed">
            <li className="flex items-start gap-2">
              <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
              <span>Abre tu bandeja de entrada y busca el mensaje de confirmación de Hoptolt.</span>
            </li>
            <li className="flex items-start gap-2">
              <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
              <span>Si no lo ves en unos minutos, revisa la carpeta de spam o correo no deseado.</span>
            </li>
            <li className="flex items-start gap-2">
              <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
              <span>Pulsa el enlace recibido para activar tu cuenta y luego vuelve a ingresar.</span>
            </li>
          </ul>
          <div className="flex items-start gap-2 pt-2 border-t border-emerald-200/70 dark:border-emerald-800/50 text-xs text-theme-faint">
            <ShieldCheck size={15} className="shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
            <span>Por seguridad, debes esperar 60 segundos entre cada reenvío.</span>
          </div>
        </div>

        <div className="space-y-2.5 pt-0.5">
          <button
            type="button"
            id="btn-resend-verification"
            disabled={isResendDisabled}
            onClick={handleResend}
            className="w-full py-2.5 sm:py-3 bg-gradient-to-r from-teal-500 to-teal-600 text-white text-sm sm:text-base font-semibold rounded-xl hover:shadow-lg hover:-translate-y-0.5 transition-all disabled:opacity-60 disabled:cursor-not-allowed disabled:transform-none flex items-center justify-center gap-2"
          >
            <RefreshCw size={17} className={isResending ? 'animate-spin' : ''} />
            <span>{getResendButtonLabel(isResending, cooldownSeconds)}</span>
          </button>

          <button
            type="button"
            id="btn-go-login"
            disabled={isLeaving}
            onClick={handleGoToLogin}
            className="w-full py-2.5 sm:py-3 border-2 border-slate-300 dark:border-slate-700 text-main text-sm sm:text-base font-semibold rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2"
          >
            <ArrowLeft size={17} />
            <span>{isLeaving ? 'Redirigiendo...' : 'Ir a Iniciar Sesión'}</span>
          </button>
        </div>
      </div>

      <div className="mt-4 text-center animate-fade-in-right" style={{ animationDelay: '0.5s' }}>
        <div className="flex items-center justify-center gap-3 text-theme-faint text-xs">
          <span>v{APP_VERSION}</span>
          <span>•</span>
          <span>{APP_COPYRIGHT}</span>
        </div>
      </div>
    </AuthLayout>
  );
}
