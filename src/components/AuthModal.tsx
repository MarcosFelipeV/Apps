import React, { useEffect, useState } from 'react';
import { X, Delete, Shield, UserCheck, LogOut, Eye, EyeOff, ArrowRight } from 'lucide-react';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { signInWithPopup } from 'firebase/auth';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../lib/firebase';
import { buildAccountId, generateSaltHex, hashPin, timingSafeEqualHex } from '../lib/crypto';
import type { SessionUser, UserRole } from '../types';
import { BrandMark } from './BrandMark';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  sessionUser: SessionUser | null;
  onAuthenticated: (user: SessionUser) => void;
  onLogout: () => void;
  onOpenAdminPanel?: () => void;
  initialMode?: 'entrar' | 'cadastrar';
  preferAdmin?: boolean;
  appName?: string;
  logoUrl?: string;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  open,
  onClose,
  sessionUser,
  onAuthenticated,
  onLogout,
  onOpenAdminPanel,
  initialMode = 'entrar',
  preferAdmin = false,
  appName = 'Menuê',
  logoUrl,
}) => {
  const [mode, setMode] = useState<'entrar' | 'cadastrar'>(initialMode);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [pin, setPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [role, setRole] = useState<UserRole>(preferAdmin ? 'administrador' : 'cliente');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Sempre zera campos e sincroniza perfil ao abrir o modal (evita senha residual)
  useEffect(() => {
    if (open) {
      setMode(initialMode);
      setFirstName('');
      setLastName('');
      setPin('');
      setShowPin(false);
      setRole(preferAdmin ? 'administrador' : 'cliente');
      setError(null);
      setSubmitting(false);
    }
  }, [open, initialMode, preferAdmin]);

  // Suporte a teclado físico para os 4 dígitos quando nenhum input de texto está focado
  useEffect(() => {
    if (!open || sessionUser) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTextInput =
        target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');
      if (isTextInput) return;

      if (/^\d$/.test(e.key)) {
        setError(null);
        setPin((prev) => (prev.length < 4 ? `${prev}${e.key}` : prev));
      } else if (e.key === 'Backspace') {
        setError(null);
        setPin((prev) => prev.slice(0, -1));
      } else if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, sessionUser, onClose]);

  if (!open) return null;

  const appendDigit = (digit: string) => {
    setError(null);
    setPin((prev) => (prev.length < 4 ? `${prev}${digit}` : prev));
  };

  const removeDigit = () => {
    setError(null);
    setPin((prev) => prev.slice(0, -1));
  };

  const switchMode = (next: 'entrar' | 'cadastrar') => {
    setMode(next);
    setPin('');
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanFirst = firstName.trim();
    const cleanLast = lastName.trim();

    if (cleanFirst.length < 2) {
      setError('Informe seu primeiro nome.');
      return;
    }
    if (cleanLast.length < 2) {
      setError('Informe seu sobrenome.');
      return;
    }
    if (!/^\d{4}$/.test(pin)) {
      setError('Digite uma senha numérica de 4 dígitos.');
      return;
    }

    setSubmitting(true);
    const accountId = buildAccountId(cleanFirst, cleanLast);
    const docRef = doc(db, 'accounts', accountId);

    try {
      const snap = await getDoc(docRef);

      if (mode === 'entrar') {
        if (!snap.exists()) {
          setError('Conta não encontrada. Toque em "Criar conta" para se cadastrar agora.');
          setSubmitting(false);
          return;
        }
        const data = snap.data() as {
          firstName: string;
          lastName: string;
          fullName: string;
          role: UserRole;
          pinSalt: string;
          pinHash: string;
        };
        const computed = await hashPin(pin, data.pinSalt);
        if (!timingSafeEqualHex(computed, data.pinHash)) {
          setError('Senha de 4 dígitos incorreta.');
          setPin('');
          setSubmitting(false);
          return;
        }

        onAuthenticated({
          id: accountId,
          firstName: data.firstName,
          lastName: data.lastName,
          fullName: data.fullName,
          role: data.role,
          authSource: 'pin',
        });
        setPin('');
        onClose();
      } else {
        if (snap.exists()) {
          setError('Já existe um cadastro com este nome e sobrenome. Use "Entrar".');
          setSubmitting(false);
          return;
        }

        const salt = generateSaltHex(16);
        const pinHash = await hashPin(pin, salt);
        const fullName = `${cleanFirst} ${cleanLast}`;

        await setDoc(docRef, {
          firstName: cleanFirst.slice(0, 40),
          lastName: cleanLast.slice(0, 40),
          fullName: fullName.slice(0, 85),
          role,
          pinSalt: salt,
          pinHash,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        onAuthenticated({
          id: accountId,
          firstName: cleanFirst,
          lastName: cleanLast,
          fullName,
          role,
          authSource: 'pin',
        });
        setPin('');
        onClose();
      }
    } catch (err) {
      if (err instanceof Error && err.message.includes('Missing or insufficient permissions')) {
        handleFirestoreError(
          err,
          mode === 'entrar' ? OperationType.GET : OperationType.CREATE,
          `accounts/${accountId}`
        );
      }
      setError('Não foi possível acessar o banco de dados agora. Tente novamente.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleAdmin = async () => {
    setError(null);
    setSubmitting(true);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const display = result.user.displayName || result.user.email || 'Administrador';
      const parts = display.trim().split(/\s+/);
      const gFirst = parts[0] || 'Admin';
      const gLast = parts.slice(1).join(' ') || 'Administrador';
      onAuthenticated({
        id: result.user.uid,
        firstName: gFirst,
        lastName: gLast,
        fullName: display,
        role: 'administrador',
        authSource: 'google',
      });
      onClose();
    } catch {
      setError('Login com Google cancelado ou indisponível neste navegador.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="animate-modal-in w-full max-w-md max-h-[92vh] overflow-y-auto no-scrollbar rounded-2xl bg-[var(--brand-surface)] border border-[var(--brand-border)] text-[var(--brand-text)] p-6 sm:p-8 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 mb-6">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs tracking-[0.2em] text-[var(--brand-accent-light)] mb-1">
              <BrandMark
                logoUrl={logoUrl}
                alt={appName}
                className="h-4 w-auto max-w-[80px] object-contain"
                fallbackClassName="w-4 h-3.5 shrink-0"
              />
              <span>{appName}</span>
            </p>
            <h2 className="font-display text-3xl font-medium">
              {sessionUser
                ? 'Sua conta'
                : mode === 'entrar'
                ? 'Acesso rápido'
                : 'Criar acesso'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[var(--brand-muted)] hover:text-[var(--brand-text)] hover:bg-white/5 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {sessionUser ? (
          <div className="space-y-4">
            <div className="border border-[var(--brand-border)] bg-[var(--brand-bg)] rounded-xl p-5">
              <div className="flex items-center gap-2.5 mb-2">
                {sessionUser.role === 'administrador' ? (
                  <Shield className="w-5 h-5 text-[var(--brand-accent)]" />
                ) : (
                  <UserCheck className="w-5 h-5 text-[var(--brand-accent)]" />
                )}
                <p className="text-xs text-[var(--brand-accent-light)]">
                  {sessionUser.role === 'administrador' ? 'Administrador' : 'Cliente'}
                </p>
              </div>
              <p className="font-display text-2xl">{sessionUser.fullName}</p>
              <p className="text-xs text-[var(--brand-muted)] mt-1">
                {sessionUser.role === 'administrador'
                  ? 'Acesso liberado à personalização da marca, catálogo, pedidos e QR Codes.'
                  : preferAdmin
                  ? 'Esta conta é de cliente. Para gerenciar o aplicativo, entre com uma conta de Administrador.'
                  : 'Seus pedidos serão identificados automaticamente.'}
              </p>
            </div>

            {sessionUser.role === 'administrador' && onOpenAdminPanel && (
              <button
                type="button"
                onClick={() => {
                  onOpenAdminPanel();
                  onClose();
                }}
                className="btn-champagne w-full py-3 rounded-lg text-sm font-semibold inline-flex items-center justify-center gap-2 min-h-[44px]"
              >
                <span>Abrir Painel Executivo</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                onLogout();
                if (preferAdmin) {
                  setMode('entrar');
                  setRole('administrador');
                } else {
                  onClose();
                }
              }}
              className="btn-obsidian w-full py-3 rounded-lg text-sm font-medium inline-flex items-center justify-center gap-2 min-h-[44px]"
            >
              <LogOut className="w-4 h-4" />
              <span>{preferAdmin ? 'Trocar para conta Administrador' : 'Sair da conta'}</span>
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} autoComplete="off" className="space-y-5">
            <div className="grid grid-cols-2 gap-1 p-1 bg-[var(--brand-bg)] rounded-lg border border-[var(--brand-border)]">
              <button
                type="button"
                onClick={() => switchMode('entrar')}
                className={`py-2.5 text-xs font-semibold rounded-md transition-colors min-h-[40px] ${
                  mode === 'entrar'
                    ? 'bg-[var(--brand-accent)] text-[var(--brand-accent-contrast)]'
                    : 'text-[var(--brand-muted)] hover:text-[var(--brand-text)]'
                }`}
              >
                Entrar
              </button>
              <button
                type="button"
                onClick={() => switchMode('cadastrar')}
                className={`py-2.5 text-xs font-semibold rounded-md transition-colors min-h-[40px] ${
                  mode === 'cadastrar'
                    ? 'bg-[var(--brand-accent)] text-[var(--brand-accent-contrast)]'
                    : 'text-[var(--brand-muted)] hover:text-[var(--brand-text)]'
                }`}
              >
                Criar conta
              </button>
            </div>

            {preferAdmin && mode === 'entrar' && (
              <p className="text-xs text-[var(--brand-accent-light)] bg-[var(--brand-accent)]/10 border border-[var(--brand-accent)]/25 rounded-lg px-3.5 py-2.5">
                Entre com sua conta de <strong>Administrador</strong> ou toque em <strong>Criar conta</strong> acima para cadastrar uma nova.
              </p>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-[var(--brand-muted)] mb-1.5">
                  Primeiro nome
                </label>
                <input
                  type="text"
                  name="menue-first-name"
                  value={firstName}
                  onChange={(e) => {
                    setFirstName(e.target.value);
                    setError(null);
                  }}
                  maxLength={40}
                  autoComplete="off"
                  placeholder="Digite aqui"
                  className="brand-input w-full h-11 px-3.5 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-[var(--brand-muted)] mb-1.5">
                  Sobrenome
                </label>
                <input
                  type="text"
                  name="menue-last-name"
                  value={lastName}
                  onChange={(e) => {
                    setLastName(e.target.value);
                    setError(null);
                  }}
                  maxLength={40}
                  autoComplete="off"
                  placeholder="Digite aqui"
                  className="brand-input w-full h-11 px-3.5 rounded-lg text-sm"
                />
              </div>
            </div>

            {mode === 'cadastrar' && (
              <div>
                <label className="block text-xs text-[var(--brand-muted)] mb-1.5">
                  Tipo de perfil
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setRole('cliente')}
                    className={`py-2.5 px-3 rounded-lg text-xs font-medium border transition-colors min-h-[42px] ${
                      role === 'cliente'
                        ? 'border-[var(--brand-accent)] bg-[var(--brand-accent)]/15 text-[var(--brand-accent-light)]'
                        : 'border-[var(--brand-border)] bg-[var(--brand-bg)] text-[var(--brand-muted)] hover:text-[var(--brand-text)]'
                    }`}
                  >
                    Cliente
                  </button>
                  <button
                    type="button"
                    onClick={() => setRole('administrador')}
                    className={`py-2.5 px-3 rounded-lg text-xs font-medium border transition-colors min-h-[42px] ${
                      role === 'administrador'
                        ? 'border-[var(--brand-accent)] bg-[var(--brand-accent)]/15 text-[var(--brand-accent-light)]'
                        : 'border-[var(--brand-border)] bg-[var(--brand-bg)] text-[var(--brand-muted)] hover:text-[var(--brand-text)]'
                    }`}
                  >
                    Administrador
                  </button>
                </div>
                <p className="text-[11px] text-[var(--brand-subtle)] mt-1.5">
                  {role === 'administrador'
                    ? 'Permite personalizar marca, cores, catálogo, pedidos, QR Codes e baixar o Manual PDF.'
                    : 'Identifica seu nome automaticamente ao fazer pedidos.'}
                </p>
              </div>
            )}

            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-xs text-[var(--brand-muted)]">
                  Senha de 4 dígitos{' '}
                  <span className="text-[var(--brand-subtle)]">({pin.length}/4 digitados)</span>
                </label>
                <button
                  type="button"
                  onClick={() => setShowPin((v) => !v)}
                  className="inline-flex items-center gap-1 text-[11px] text-[var(--brand-accent-light)] hover:text-[var(--brand-text)] transition-colors"
                >
                  {showPin ? (
                    <>
                      <EyeOff className="w-3.5 h-3.5" />
                      Ocultar
                    </>
                  ) : (
                    <>
                      <Eye className="w-3.5 h-3.5" />
                      Mostrar
                    </>
                  )}
                </button>
              </div>

              <div
                aria-label={`Senha com ${pin.length} de 4 dígitos preenchidos`}
                className="grid grid-cols-4 gap-3 mb-3"
              >
                {[0, 1, 2, 3].map((idx) => {
                  const char = pin[idx];
                  const filled = char !== undefined;
                  return (
                    <div
                      key={idx}
                      className={`h-13 rounded-xl border flex items-center justify-center transition-all duration-150 tabular-nums ${
                        filled
                          ? 'bg-[var(--brand-accent)]/12 border-[var(--brand-accent)] text-[var(--brand-accent-light)]'
                          : 'bg-[var(--brand-bg)] border-dashed border-[var(--brand-border-strong)] text-[var(--brand-subtle)]'
                      }`}
                    >
                      {filled ? (
                        showPin ? (
                          <span className="text-xl font-semibold">{char}</span>
                        ) : (
                          <span className="w-3 h-3 rounded-full bg-[var(--brand-accent)]" />
                        )
                      ) : (
                        <span className="text-xs select-none">—</span>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="grid grid-cols-3 gap-2">
                {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
                  <button
                    key={digit}
                    type="button"
                    onClick={() => appendDigit(digit)}
                    className="h-12 rounded-lg bg-[var(--brand-bg)] border border-[var(--brand-border)] text-base font-medium tabular-nums hover:bg-[var(--brand-accent)]/15 hover:border-[var(--brand-accent)]/40 active:bg-[var(--brand-accent)] active:text-[var(--brand-accent-contrast)] active:scale-95 transition-all"
                  >
                    {digit}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    setPin('');
                    setError(null);
                  }}
                  className="h-12 rounded-lg bg-[var(--brand-bg)] border border-[var(--brand-border)] text-xs font-medium text-[var(--brand-muted)] hover:text-[var(--brand-text)] active:scale-95 transition-all"
                >
                  Limpar
                </button>
                <button
                  type="button"
                  onClick={() => appendDigit('0')}
                  className="h-12 rounded-lg bg-[var(--brand-bg)] border border-[var(--brand-border)] text-base font-medium tabular-nums hover:bg-[var(--brand-accent)]/15 hover:border-[var(--brand-accent)]/40 active:bg-[var(--brand-accent)] active:text-[var(--brand-accent-contrast)] active:scale-95 transition-all"
                >
                  0
                </button>
                <button
                  type="button"
                  onClick={removeDigit}
                  aria-label="Apagar dígito"
                  className="h-12 rounded-lg bg-[var(--brand-bg)] border border-[var(--brand-border)] flex items-center justify-center text-[var(--brand-muted)] hover:text-[var(--brand-text)] active:scale-95 transition-all"
                >
                  <Delete className="w-4 h-4" />
                </button>
              </div>
            </div>

            {error && (
              <p className="text-xs text-[#F2B8B5] bg-[#3B1717]/60 border border-[#F2B8B5]/25 rounded-lg px-3.5 py-2.5">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="btn-champagne w-full py-3.5 rounded-lg text-sm font-semibold min-h-[46px] disabled:opacity-60"
            >
              {submitting
                ? 'Processando...'
                : mode === 'entrar'
                ? 'Entrar agora'
                : role === 'administrador'
                ? 'Cadastrar como administrador'
                : 'Criar minha conta'}
            </button>

            <div className="pt-2 border-t border-[var(--brand-border)] text-center">
              <button
                type="button"
                onClick={handleGoogleAdmin}
                disabled={submitting}
                className="text-xs text-[var(--brand-muted)] hover:text-[var(--brand-accent-light)] transition-colors py-1"
              >
                Proprietário? Entrar também com Google
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
