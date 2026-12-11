import React, { useState } from 'react';
import { Lock, ShieldCheck, LogOut, Eye, EyeOff, AlertTriangle, KeyRound, Sun, Moon } from 'lucide-react';
import {
  EncryptedVaultDocument,
  VAULT_MIN_PASSPHRASE_LENGTH,
} from '../../domain/vaultCrypto';
import { formatVaultTimestamp } from '../../services/vaultService';
import { ThemeMode } from '../../types';
import { AureumLogo } from '../AureumLogo';

export type InitialDatasetChoice = 'EMPTY' | 'LOCAL_MIGRATION' | 'DEMO';

interface VaultAuthGateProps {
  mode: 'LOADING' | 'SIGNED_OUT' | 'UNAUTHORIZED' | 'SETUP_VAULT' | 'LOCKED_VAULT';
  theme: ThemeMode;
  onToggleTheme: () => void;
  userEmail?: string | null;
  unauthorizedEmail?: string | null;
  vaultMeta?: EncryptedVaultDocument | null;
  hasLegacyLocalData: boolean;
  isBusy: boolean;
  errorMessage: string | null;
  onSignInWithGoogle: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onCreateVault: (passphrase: string, initialChoice: InitialDatasetChoice) => Promise<void>;
  onUnlockVault: (passphrase: string) => Promise<void>;
}

export const VaultAuthGate: React.FC<VaultAuthGateProps> = ({
  mode,
  theme,
  onToggleTheme,
  userEmail,
  unauthorizedEmail,
  vaultMeta,
  hasLegacyLocalData,
  isBusy,
  errorMessage,
  onSignInWithGoogle,
  onSignOut,
  onCreateVault,
  onUnlockVault,
}) => {
  const [passphrase, setPassphrase] = useState('');
  const [confirmPassphrase, setConfirmPassphrase] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [initialChoice, setInitialChoice] = useState<InitialDatasetChoice>('EMPTY');
  const [localValidationError, setLocalValidationError] = useState<string | null>(null);

  const handleSetupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalValidationError(null);

    if (passphrase.length < VAULT_MIN_PASSPHRASE_LENGTH) {
      setLocalValidationError(
        `Use uma chave com pelo menos ${VAULT_MIN_PASSPHRASE_LENGTH} caracteres.`
      );
      return;
    }
    if (passphrase !== confirmPassphrase) {
      setLocalValidationError('As chaves digitadas não conferem.');
      return;
    }

    await onCreateVault(passphrase, initialChoice);
    setPassphrase('');
    setConfirmPassphrase('');
  };

  const handleUnlockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalValidationError(null);
    if (!passphrase) {
      setLocalValidationError('Informe a chave do cofre para descriptografar seus dados.');
      return;
    }
    await onUnlockVault(passphrase);
    setPassphrase('');
  };

  const displayError = localValidationError || errorMessage;

  return (
    <div className="relative min-h-screen bg-[#F7F7F5] dark:bg-[#050505] text-[#111111] dark:text-[#F5F5F5] flex flex-col items-center justify-center p-5 transition-colors">
      <button
        type="button"
        onClick={onToggleTheme}
        aria-label={theme === 'dark' ? 'Ativar Modo Claro' : 'Ativar Modo Escuro'}
        className="absolute top-4 right-4 p-2 rounded-lg text-[#6E6E73] dark:text-[#8E8E93] hover:text-[#111111] dark:hover:text-[#F5F5F5] hover:bg-[#EBEBE6] dark:hover:bg-[#18181B] transition-colors cursor-pointer"
      >
        {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
      </button>

      <div className="w-full max-w-md space-y-6 animate-swiss">
        {/* Editorial Brand Header */}
        <div className="flex flex-col items-center text-center space-y-2.5">
          <AureumLogo size="lg" />
          <div className="space-y-1">
            <h1 className="font-editorial text-3xl font-semibold tracking-tight text-[#111111] dark:text-[#F5F5F5]">
              Aureum
            </h1>
            <p className="text-xs text-[#6E6E73] dark:text-[#8E8E93] font-mono">
              Cofre Financeiro Pessoal · Uso Exclusivo
            </p>
          </div>
        </div>

        {/* Main Card */}
        <div className="bg-white dark:bg-[#0F0F10] border border-[#E5E5E0] dark:border-[#222225] rounded-xl p-6 sm:p-7 space-y-5">
          {mode === 'LOADING' && (
            <div className="py-8 text-center space-y-2">
              <div className="w-5 h-5 border-2 border-[#111111] dark:border-[#F5F5F5] border-t-transparent rounded-full animate-spin mx-auto" />
              <p className="text-xs text-[#6E6E73] dark:text-[#8E8E93] font-mono">
                Verificando sessão segura...
              </p>
            </div>
          )}

          {mode === 'SIGNED_OUT' && (
            <div className="space-y-5">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <Lock className="w-4 h-4 text-[#6E6E73] dark:text-[#8E8E93]" />
                  <span>Acesso Privado via Google</span>
                </div>
                <p className="text-xs text-[#6E6E73] dark:text-[#8E8E93] leading-relaxed">
                  Apenas sua conta Google autorizada pode ler ou gravar registros no Firestore. Seus
                  dados financeiros são criptografados no navegador antes de ir para a nuvem.
                </p>
              </div>

              {displayError && (
                <div className="flex items-start gap-2 p-3 rounded-lg bg-[#FEF2F2] dark:bg-[#2A1215] border border-[#DC2626]/30 text-xs text-[#991B1B] dark:text-[#FCA5A5]">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{displayError}</span>
                </div>
              )}

              <button
                type="button"
                disabled={isBusy}
                onClick={onSignInWithGoogle}
                className="w-full py-3 px-4 rounded-lg bg-[#111111] hover:bg-[#2A2A2D] dark:bg-[#F5F5F5] dark:hover:bg-[#DCDCE0] text-white dark:text-[#09090B] text-sm font-semibold transition-colors flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-50"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>{isBusy ? 'Autenticando...' : 'Entrar com Google'}</span>
              </button>

              <div className="pt-3 border-t border-[#E5E5E0] dark:border-[#222225] flex items-center justify-between text-[11px] font-mono text-[#98989D] dark:text-[#636366]">
                <span>AES-256-GCM · PBKDF2</span>
                <span>Zero-Trust Rules</span>
              </div>
            </div>
          )}

          {mode === 'UNAUTHORIZED' && (
            <div className="space-y-5">
              <div className="flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-[#991B1B] dark:text-[#F87171] shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <h2 className="text-sm font-semibold text-[#111111] dark:text-[#F5F5F5]">
                    Acesso Restrito
                  </h2>
                  <p className="text-xs text-[#6E6E73] dark:text-[#8E8E93] leading-relaxed">
                    A conta{' '}
                    <span className="font-mono text-[#111111] dark:text-[#F5F5F5]">
                      {unauthorizedEmail || 'selecionada'}
                    </span>{' '}
                    não tem permissão neste WebApp pessoal. A sessão foi encerrada automaticamente.
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={isBusy}
                onClick={onSignInWithGoogle}
                className="w-full py-2.5 px-4 rounded-lg bg-[#111111] hover:bg-[#2A2A2D] dark:bg-[#F5F5F5] dark:hover:bg-[#DCDCE0] text-white dark:text-[#09090B] text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
              >
                Tentar outra conta Google
              </button>
            </div>
          )}

          {mode === 'SETUP_VAULT' && (
            <form onSubmit={handleSetupSubmit} className="space-y-5">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <KeyRound className="w-4 h-4 text-[#6E6E73] dark:text-[#8E8E93]" />
                  <span>Criar Chave do Cofre</span>
                </div>
                <p className="text-xs text-[#6E6E73] dark:text-[#8E8E93] leading-relaxed">
                  Conectado como{' '}
                  <span className="font-mono text-[#111111] dark:text-[#F5F5F5]">{userEmail}</span>.
                  Defina uma chave pessoal para criptografar seus dados em AES-256-GCM antes de
                  salvá-los no Firebase.
                </p>
              </div>

              <div className="space-y-3">
                <div className="space-y-1">
                  <label
                    htmlFor="vault-setup-pass"
                    className="text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] block"
                  >
                    Chave do Cofre (mín. {VAULT_MIN_PASSPHRASE_LENGTH} caracteres)
                  </label>
                  <div className="relative">
                    <input
                      id="vault-setup-pass"
                      type={showPass ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={passphrase}
                      onChange={(e) => setPassphrase(e.target.value)}
                      placeholder="Ex: frase curta ou PIN pessoal"
                      className="w-full px-3 py-2.5 pr-10 rounded-lg bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#27272A] text-sm text-[#111111] dark:text-[#F5F5F5] focus:outline-none focus:border-[#111111] dark:focus:border-[#F5F5F5]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPass((v) => !v)}
                      aria-label={showPass ? 'Ocultar chave' : 'Mostrar chave'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#6E6E73] hover:text-[#111111] dark:hover:text-white cursor-pointer"
                    >
                      {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="vault-setup-confirm"
                    className="text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] block"
                  >
                    Confirmar Chave
                  </label>
                  <input
                    id="vault-setup-confirm"
                    type={showPass ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={confirmPassphrase}
                    onChange={(e) => setConfirmPassphrase(e.target.value)}
                    placeholder="Repita a chave do cofre"
                    className="w-full px-3 py-2.5 rounded-lg bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#27272A] text-sm text-[#111111] dark:text-[#F5F5F5] focus:outline-none focus:border-[#111111] dark:focus:border-[#F5F5F5]"
                  />
                </div>
              </div>

              {/* Initial dataset option */}
              <div className="space-y-2 pt-1">
                <span className="text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] block">
                  Base inicial do cofre
                </span>
                <div className="space-y-1.5 text-xs">
                  <label className="flex items-start gap-2.5 p-2.5 rounded-lg border border-[#E5E5E0] dark:border-[#222225] cursor-pointer hover:bg-[#F7F7F5] dark:hover:bg-[#161618]">
                    <input
                      type="radio"
                      name="initialChoice"
                      checked={initialChoice === 'EMPTY'}
                      onChange={() => setInitialChoice('EMPTY')}
                      className="mt-0.5 accent-[#111111] dark:accent-[#F5F5F5]"
                    />
                    <div>
                      <span className="font-medium text-[#111111] dark:text-[#F5F5F5] block">
                        Iniciar zerado (recomendado)
                      </span>
                      <span className="text-[11px] text-[#6E6E73] dark:text-[#8E8E93]">
                        Pronto para seus lançamentos reais, com os 6 ativos da carteira configurados.
                      </span>
                    </div>
                  </label>

                  {hasLegacyLocalData && (
                    <label className="flex items-start gap-2.5 p-2.5 rounded-lg border border-[#E5E5E0] dark:border-[#222225] cursor-pointer hover:bg-[#F7F7F5] dark:hover:bg-[#161618]">
                      <input
                        type="radio"
                        name="initialChoice"
                        checked={initialChoice === 'LOCAL_MIGRATION'}
                        onChange={() => setInitialChoice('LOCAL_MIGRATION')}
                        className="mt-0.5 accent-[#111111] dark:accent-[#F5F5F5]"
                      />
                      <div>
                        <span className="font-medium text-[#111111] dark:text-[#F5F5F5] block">
                          Migrar dados atuais deste navegador
                        </span>
                        <span className="text-[11px] text-[#6E6E73] dark:text-[#8E8E93]">
                          Criptografa na nuvem e apaga o rascunho local sem criptografia.
                        </span>
                      </div>
                    </label>
                  )}

                  <label className="flex items-start gap-2.5 p-2.5 rounded-lg border border-[#E5E5E0] dark:border-[#222225] cursor-pointer hover:bg-[#F7F7F5] dark:hover:bg-[#161618]">
                    <input
                      type="radio"
                      name="initialChoice"
                      checked={initialChoice === 'DEMO'}
                      onChange={() => setInitialChoice('DEMO')}
                      className="mt-0.5 accent-[#111111] dark:accent-[#F5F5F5]"
                    />
                    <div>
                      <span className="font-medium text-[#111111] dark:text-[#F5F5F5] block">
                        Carregar dados de demonstração
                      </span>
                      <span className="text-[11px] text-[#6E6E73] dark:text-[#8E8E93]">
                        Permite testar todos os gráficos antes de limpar para dados reais.
                      </span>
                    </div>
                  </label>
                </div>
              </div>

              {displayError && (
                <div className="flex items-start gap-2 p-3 rounded-lg bg-[#FEF2F2] dark:bg-[#2A1215] border border-[#DC2626]/30 text-xs text-[#991B1B] dark:text-[#FCA5A5]">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{displayError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={isBusy}
                className="w-full py-3 px-4 rounded-lg bg-[#111111] hover:bg-[#2A2A2D] dark:bg-[#F5F5F5] dark:hover:bg-[#DCDCE0] text-white dark:text-[#09090B] text-sm font-semibold transition-colors cursor-pointer disabled:opacity-50"
              >
                {isBusy ? 'Criptografando...' : 'Criar Cofre Criptografado'}
              </button>

              <p className="text-[11px] text-[#6E6E73] dark:text-[#8E8E93] leading-relaxed">
                Esta chave nunca é enviada ao servidor. Guarde-a no seu gerenciador de senhas (ex:
                iCloud Keychain / 1Password) para desbloquear em outros dispositivos.
              </p>

              <div className="pt-2 border-t border-[#E5E5E0] dark:border-[#222225] flex justify-end">
                <button
                  type="button"
                  onClick={onSignOut}
                  className="inline-flex items-center gap-1.5 text-xs text-[#6E6E73] hover:text-[#111111] dark:hover:text-white cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sair</span>
                </button>
              </div>
            </form>
          )}

          {mode === 'LOCKED_VAULT' && (
            <form onSubmit={handleUnlockSubmit} className="space-y-5">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <Lock className="w-4 h-4 text-[#6E6E73] dark:text-[#8E8E93]" />
                  <span>Desbloquear Cofre</span>
                </div>
                <p className="text-xs text-[#6E6E73] dark:text-[#8E8E93]">
                  Conta verificada:{' '}
                  <span className="font-mono text-[#111111] dark:text-[#F5F5F5]">{userEmail}</span>
                </p>
                {vaultMeta && (
                  <p className="text-[11px] font-mono text-[#98989D] dark:text-[#636366]">
                    Revisão #{vaultMeta.revision} · Atualizado em{' '}
                    {formatVaultTimestamp(vaultMeta.updatedAt)}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="vault-unlock-pass"
                  className="text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] block"
                >
                  Chave do Cofre
                </label>
                <div className="relative">
                  <input
                    id="vault-unlock-pass"
                    type={showPass ? 'text' : 'password'}
                    autoComplete="current-password"
                    autoFocus
                    value={passphrase}
                    onChange={(e) => setPassphrase(e.target.value)}
                    placeholder="Digite sua chave para descriptografar"
                    className="w-full px-3 py-2.5 pr-10 rounded-lg bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#27272A] text-sm text-[#111111] dark:text-[#F5F5F5] focus:outline-none focus:border-[#111111] dark:focus:border-[#F5F5F5]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((v) => !v)}
                    aria-label={showPass ? 'Ocultar chave' : 'Mostrar chave'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#6E6E73] hover:text-[#111111] dark:hover:text-white cursor-pointer"
                  >
                    {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {displayError && (
                <div className="flex items-start gap-2 p-3 rounded-lg bg-[#FEF2F2] dark:bg-[#2A1215] border border-[#DC2626]/30 text-xs text-[#991B1B] dark:text-[#FCA5A5]">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{displayError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={isBusy}
                className="w-full py-3 px-4 rounded-lg bg-[#111111] hover:bg-[#2A2A2D] dark:bg-[#F5F5F5] dark:hover:bg-[#DCDCE0] text-white dark:text-[#09090B] text-sm font-semibold transition-colors cursor-pointer disabled:opacity-50"
              >
                {isBusy ? 'Descriptografando...' : 'Desbloquear'}
              </button>

              <div className="pt-2 border-t border-[#E5E5E0] dark:border-[#222225] flex items-center justify-between text-xs">
                <span className="font-mono text-[11px] text-[#98989D] dark:text-[#636366]">
                  AES-256-GCM local
                </span>
                <button
                  type="button"
                  onClick={onSignOut}
                  className="inline-flex items-center gap-1.5 text-[#6E6E73] hover:text-[#111111] dark:hover:text-white cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Encerrar sessão</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
