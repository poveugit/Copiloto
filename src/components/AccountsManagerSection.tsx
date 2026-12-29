import React, { useState, useEffect, useMemo } from 'react';
import {
  Wallet,
  Landmark,
  TrendingUp,
  PiggyBank,
  CircleDollarSign,
  Plus,
  ArrowLeftRight,
  Edit3,
  Trash2,
  Star,
  SlidersHorizontal,
  X,
  Check,
  ChevronRight,
  ArrowRight,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import {
  FinancialAccount,
  FinancialAccountType,
  AccountTransferEntry,
  RideEntry,
  ExpenseEntry,
} from '../services/supabaseSync';

export const ACCOUNT_TYPE_META: Record<
  FinancialAccountType,
  {
    label: string;
    shortLabel: string;
    defaultIcon: string;
    defaultColor: NonNullable<FinancialAccount['color']>;
    isInvestment?: boolean;
  }
> = {
  carteira: {
    label: 'Carteira (Dinheiro)',
    shortLabel: 'Carteira',
    defaultIcon: '👛',
    defaultColor: 'emerald',
  },
  banco: {
    label: 'Conta Bancária',
    shortLabel: 'Banco',
    defaultIcon: '🏦',
    defaultColor: 'sky',
  },
  investimento: {
    label: 'Investimento',
    shortLabel: 'Investido',
    defaultIcon: '📈',
    defaultColor: 'violet',
    isInvestment: true,
  },
  poupanca: {
    label: 'Poupança / Reserva',
    shortLabel: 'Reserva',
    defaultIcon: '🐷',
    defaultColor: 'amber',
  },
  outro: {
    label: 'Outra Conta',
    shortLabel: 'Outro',
    defaultIcon: '💳',
    defaultColor: 'slate',
  },
};

export const ACCOUNT_COLOR_STYLES: Record<
  NonNullable<FinancialAccount['color']>,
  {
    text: string;
    border: string;
    softBg: string;
    dot: string;
    label: string;
  }
> = {
  emerald: {
    text: 'text-emerald-500 dark:text-emerald-400',
    border: 'border-emerald-500/40',
    softBg: 'bg-emerald-500/10',
    dot: 'bg-emerald-500',
    label: 'Verde',
  },
  sky: {
    text: 'text-sky-500 dark:text-sky-400',
    border: 'border-sky-500/40',
    softBg: 'bg-sky-500/10',
    dot: 'bg-sky-500',
    label: 'Azul',
  },
  violet: {
    text: 'text-violet-500 dark:text-violet-400',
    border: 'border-violet-500/40',
    softBg: 'bg-violet-500/10',
    dot: 'bg-violet-500',
    label: 'Roxo',
  },
  amber: {
    text: 'text-amber-500 dark:text-amber-400',
    border: 'border-amber-500/40',
    softBg: 'bg-amber-500/10',
    dot: 'bg-amber-500',
    label: 'Âmbar',
  },
  orange: {
    text: 'text-[#FF6A1A]',
    border: 'border-[#FF6A1A]/40',
    softBg: 'bg-[#FF6A1A]/10',
    dot: 'bg-[#FF6A1A]',
    label: 'Laranja',
  },
  rose: {
    text: 'text-rose-500 dark:text-rose-400',
    border: 'border-rose-500/40',
    softBg: 'bg-rose-500/10',
    dot: 'bg-rose-500',
    label: 'Rosa',
  },
  slate: {
    text: 'text-slate-500 dark:text-slate-300',
    border: 'border-slate-500/40',
    softBg: 'bg-slate-500/10',
    dot: 'bg-slate-400',
    label: 'Cinza',
  },
};

const ACCOUNT_ICONS = ['👛', '🏦', '📈', '🐷', '💳', '💵', '🪙', '🟣', '🟡', '🔵', '🔴', '🟠', '🏠', '🏍️'];

const QUICK_PRESETS: Array<{
  name: string;
  type: FinancialAccountType;
  icon: string;
  color: NonNullable<FinancialAccount['color']>;
}> = [
  { name: 'Carteira (Dinheiro)', type: 'carteira', icon: '👛', color: 'emerald' },
  { name: 'Banco Principal', type: 'banco', icon: '🏦', color: 'sky' },
  { name: 'Investimentos', type: 'investimento', icon: '📈', color: 'violet' },
  { name: 'Reserva / Poupança', type: 'poupanca', icon: '🐷', color: 'amber' },
];

export interface AccountComputedBalance {
  account: FinancialAccount;
  initialBalance: number;
  inflows: number;
  outflows: number;
  transfersIn: number;
  transfersOut: number;
  balance: number;
  txCount: number;
}

export interface ComputedAccountsSummary {
  items: AccountComputedBalance[];
  byId: Record<string, AccountComputedBalance>;
  defaultAccountId: string | null;
  totalPatrimonio: number;
  totalAvailable: number;
  totalInvested: number;
  excludedTotal: number;
  unallocatedBalance: number;
}

export function fmtBRL(val: number): string {
  return (Number(val) || 0).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function parseBRLInput(raw: string): number {
  const cleaned = raw.trim().replace(/\s/g, '');
  if (!cleaned) return 0;
  // Support both "1.234,56" and "1234.56"
  if (cleaned.includes(',') && cleaned.includes('.')) {
    return parseFloat(cleaned.replace(/\./g, '').replace(',', '.')) || 0;
  }
  if (cleaned.includes(',')) {
    return parseFloat(cleaned.replace(',', '.')) || 0;
  }
  return parseFloat(cleaned) || 0;
}

function renderAccountTypeIcon(type: FinancialAccountType, className = 'w-4 h-4') {
  switch (type) {
    case 'carteira':
      return <Wallet className={className} />;
    case 'banco':
      return <Landmark className={className} />;
    case 'investimento':
      return <TrendingUp className={className} />;
    case 'poupanca':
      return <PiggyBank className={className} />;
    default:
      return <CircleDollarSign className={className} />;
  }
}

export function getDefaultAccountId(accounts: FinancialAccount[]): string | null {
  if (!accounts || accounts.length === 0) return null;
  const explicit = accounts.find(a => a.isDefault);
  return (explicit || accounts[0]).id;
}

export function computeAccountBalances(
  accounts: FinancialAccount[] | undefined,
  entries: RideEntry[] | undefined,
  expenses: ExpenseEntry[] | undefined,
  transfers: AccountTransferEntry[] | undefined
): ComputedAccountsSummary {
  const list = Array.isArray(accounts) ? accounts : [];
  const defaultAccountId = getDefaultAccountId(list);
  const idSet = new Set(list.map(a => a.id));

  const map: Record<string, AccountComputedBalance> = {};
  for (const acc of list) {
    const initial = Number(acc.initialBalance) || 0;
    map[acc.id] = {
      account: acc,
      initialBalance: initial,
      inflows: 0,
      outflows: 0,
      transfersIn: 0,
      transfersOut: 0,
      balance: initial,
      txCount: 0,
    };
  }

  let unallocatedBalance = 0;

  for (const e of entries || []) {
    if (!e || e.isCancelled) continue;
    const amt = Number(e.revenue) || 0;
    const targetId = e.accountId && idSet.has(e.accountId) ? e.accountId : null;
    if (targetId && map[targetId]) {
      map[targetId].inflows += amt;
      map[targetId].txCount += 1;
    } else {
      unallocatedBalance += amt;
    }
  }

  for (const ex of expenses || []) {
    if (!ex || ex.isCancelled) continue;
    const amt = Number(ex.amount) || 0;
    const targetId = ex.accountId && idSet.has(ex.accountId) ? ex.accountId : null;
    if (targetId && map[targetId]) {
      map[targetId].outflows += amt;
      map[targetId].txCount += 1;
    } else {
      unallocatedBalance -= amt;
    }
  }

  for (const t of transfers || []) {
    if (!t) continue;
    const amt = Math.max(0, Number(t.amount) || 0);
    if (amt <= 0) continue;
    if (t.fromAccountId && map[t.fromAccountId]) {
      map[t.fromAccountId].transfersOut += amt;
      map[t.fromAccountId].txCount += 1;
    }
    if (t.toAccountId && map[t.toAccountId]) {
      map[t.toAccountId].transfersIn += amt;
      map[t.toAccountId].txCount += 1;
    }
  }

  let totalPatrimonio = 0;
  let totalAvailable = 0;
  let totalInvested = 0;
  let excludedTotal = 0;

  const items: AccountComputedBalance[] = list.map(acc => {
    const rec = map[acc.id];
    rec.balance =
      Math.round(
        (rec.initialBalance + rec.inflows - rec.outflows + rec.transfersIn - rec.transfersOut) * 100
      ) / 100;

    if (acc.includeInTotal === false) {
      excludedTotal += rec.balance;
    } else {
      totalPatrimonio += rec.balance;
      if (acc.type === 'investimento') {
        totalInvested += rec.balance;
      } else {
        totalAvailable += rec.balance;
      }
    }
    return rec;
  });

  return {
    items,
    byId: map,
    defaultAccountId,
    totalPatrimonio: Math.round(totalPatrimonio * 100) / 100,
    totalAvailable: Math.round(totalAvailable * 100) / 100,
    totalInvested: Math.round(totalInvested * 100) / 100,
    excludedTotal: Math.round(excludedTotal * 100) / 100,
    unallocatedBalance: Math.round(unallocatedBalance * 100) / 100,
  };
}

// =========================================================================
// COMPONENTE: MODAL DE CRIAR / EDITAR CONTA
// =========================================================================
interface AccountFormModalProps {
  isOpen: boolean;
  isDark: boolean;
  initialAccount: FinancialAccount | null;
  preset?: {
    name: string;
    type: FinancialAccountType;
    icon: string;
    color: NonNullable<FinancialAccount['color']>;
  } | null;
  hasAnyAccount: boolean;
  onClose: () => void;
  onSave: (account: FinancialAccount) => void;
}

const AccountFormModal: React.FC<AccountFormModalProps> = ({
  isOpen,
  isDark,
  initialAccount,
  preset,
  hasAnyAccount,
  onClose,
  onSave,
}) => {
  const [name, setName] = useState('');
  const [type, setType] = useState<FinancialAccountType>('carteira');
  const [initialBalanceInput, setInitialBalanceInput] = useState('0,00');
  const [icon, setIcon] = useState('👛');
  const [color, setColor] = useState<NonNullable<FinancialAccount['color']>>('emerald');
  const [includeInTotal, setIncludeInTotal] = useState(true);
  const [isDefault, setIsDefault] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    if (initialAccount) {
      setName(initialAccount.name);
      setType(initialAccount.type);
      setInitialBalanceInput(
        (Number(initialAccount.initialBalance) || 0).toFixed(2).replace('.', ',')
      );
      setIcon(initialAccount.icon || ACCOUNT_TYPE_META[initialAccount.type].defaultIcon);
      setColor(initialAccount.color || ACCOUNT_TYPE_META[initialAccount.type].defaultColor);
      setIncludeInTotal(initialAccount.includeInTotal !== false);
      setIsDefault(Boolean(initialAccount.isDefault));
    } else if (preset) {
      setName(preset.name);
      setType(preset.type);
      setInitialBalanceInput('0,00');
      setIcon(preset.icon);
      setColor(preset.color);
      setIncludeInTotal(true);
      setIsDefault(!hasAnyAccount);
    } else {
      setName('');
      setType('banco');
      setInitialBalanceInput('0,00');
      setIcon('🏦');
      setColor('sky');
      setIncludeInTotal(true);
      setIsDefault(!hasAnyAccount);
    }
    setError('');
  }, [isOpen, initialAccount, preset, hasAnyAccount]);

  if (!isOpen) return null;

  const handleTypeSelect = (nextType: FinancialAccountType) => {
    setType(nextType);
    if (!initialAccount) {
      const meta = ACCOUNT_TYPE_META[nextType];
      setIcon(meta.defaultIcon);
      setColor(meta.defaultColor);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Informe um nome para a conta (ex: Carteira, Nubank, Investimentos).');
      return;
    }
    const nowIso = new Date().toISOString();
    const parsedInitial = Math.round(parseBRLInput(initialBalanceInput) * 100) / 100;
    onSave({
      id: initialAccount?.id || `acc_${Date.now()}`,
      name: trimmed,
      type,
      initialBalance: parsedInitial,
      icon,
      color,
      includeInTotal,
      isDefault,
      createdAt: initialAccount?.createdAt || nowIso,
      updatedAt: nowIso,
    });
    onClose();
  };

  const modalBg = isDark
    ? 'bg-black border-neutral-800 text-slate-100'
    : 'bg-white border-slate-200 text-slate-900';
  const inputBg = isDark
    ? 'bg-neutral-950 border-neutral-800 text-white placeholder-slate-500'
    : 'bg-slate-50 border-slate-300 text-slate-900 placeholder-slate-400';
  const dividerBorder = isDark ? 'border-neutral-800' : 'border-slate-200';
  const mutedText = isDark ? 'text-slate-400' : 'text-slate-600';

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className={`w-full max-w-md rounded-t-3xl sm:rounded-3xl border shadow-2xl overflow-hidden flex flex-col max-h-[92vh] ${modalBg}`}
        onClick={e => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
      >
        <div className={`flex items-center justify-between p-4 sm:p-5 border-b ${dividerBorder}`}>
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl border border-[#FF6A1A]/40 text-[#FF6A1A] flex items-center justify-center text-lg">
              {icon}
            </div>
            <div>
              <h3 className="text-base font-black leading-tight">
                {initialAccount ? 'Editar Conta' : 'Nova Conta / Carteira'}
              </h3>
              <p className={`text-[11px] ${mutedText}`}>
                Separe seu saldo entre carteira, banco e investimentos
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className={`p-2 rounded-xl border cursor-pointer ${dividerBorder} ${mutedText} hover:text-current`}
            aria-label="Fechar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 sm:p-5 overflow-y-auto flex flex-col gap-4">
          {/* Tipo */}
          <div>
            <label className={`block text-[11px] font-bold uppercase tracking-wider mb-1.5 ${mutedText}`}>
              Tipo de Conta
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
              {(Object.keys(ACCOUNT_TYPE_META) as FinancialAccountType[]).map(tKey => {
                const meta = ACCOUNT_TYPE_META[tKey];
                const active = type === tKey;
                return (
                  <button
                    key={tKey}
                    type="button"
                    onClick={() => handleTypeSelect(tKey)}
                    className={`px-2.5 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                      active
                        ? 'bg-[#FF6A1A] text-black border-[#FF6A1A]'
                        : `${dividerBorder} bg-transparent ${mutedText} hover:border-[#FF6A1A]/50`
                    }`}
                  >
                    {renderAccountTypeIcon(tKey, 'w-3.5 h-3.5 shrink-0')}
                    <span className="truncate">{meta.shortLabel}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Nome */}
          <div>
            <label className={`block text-xs font-bold mb-1 ${mutedText}`}>
              Nome da Conta
            </label>
            <input
              type="text"
              value={name}
              onChange={e => {
                setName(e.target.value);
                setError('');
              }}
              placeholder="Ex: Carteira, Nubank, Inter, CDB / Caixinha..."
              className={`w-full px-3.5 py-2.5 rounded-xl text-sm font-bold border outline-none focus:border-[#FF6A1A] ${inputBg}`}
              autoFocus
            />
          </div>

          {/* Saldo inicial */}
          <div>
            <label className={`block text-xs font-bold mb-1 ${mutedText}`}>
              Saldo Inicial (R$)
            </label>
            <div className="relative">
              <span className={`absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-bold ${mutedText}`}>
                R$
              </span>
              <input
                type="text"
                inputMode="decimal"
                value={initialBalanceInput}
                onChange={e => setInitialBalanceInput(e.target.value)}
                placeholder="0,00"
                className={`w-full pl-10 pr-3.5 py-2.5 rounded-xl text-base font-black tabular-nums border outline-none focus:border-[#FF6A1A] ${inputBg}`}
              />
            </div>
            <p className={`text-[10px] mt-1 ${mutedText}`}>
              Valor que já estava nesta conta antes dos lançamentos do app (aceita negativo).
            </p>
          </div>

          {/* Ícone */}
          <div>
            <label className={`block text-xs font-bold mb-1.5 ${mutedText}`}>Ícone</label>
            <div className="flex flex-wrap gap-1.5">
              {ACCOUNT_ICONS.map(ic => (
                <button
                  key={ic}
                  type="button"
                  onClick={() => setIcon(ic)}
                  className={`w-8 h-8 rounded-lg border text-base flex items-center justify-center cursor-pointer transition-colors ${
                    icon === ic
                      ? 'border-[#FF6A1A] bg-[#FF6A1A]/15'
                      : `${dividerBorder} hover:border-[#FF6A1A]/40`
                  }`}
                >
                  {ic}
                </button>
              ))}
            </div>
          </div>

          {/* Cor */}
          <div>
            <label className={`block text-xs font-bold mb-1.5 ${mutedText}`}>Cor de Destaque</label>
            <div className="flex flex-wrap gap-2">
              {(Object.keys(ACCOUNT_COLOR_STYLES) as Array<NonNullable<FinancialAccount['color']>>).map(
                cKey => {
                  const cs = ACCOUNT_COLOR_STYLES[cKey];
                  const active = color === cKey;
                  return (
                    <button
                      key={cKey}
                      type="button"
                      onClick={() => setColor(cKey)}
                      className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-bold flex items-center gap-1.5 cursor-pointer ${
                        active
                          ? `${cs.border} ${cs.softBg} ${cs.text}`
                          : `${dividerBorder} ${mutedText}`
                      }`}
                    >
                      <span className={`w-2.5 h-2.5 rounded-full ${cs.dot}`} />
                      <span>{cs.label}</span>
                    </button>
                  );
                }
              )}
            </div>
          </div>

          {/* Toggles */}
          <div className={`flex flex-col gap-2.5 pt-2 border-t ${dividerBorder}`}>
            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <div>
                <div className="text-xs font-bold">Incluir no Patrimônio Total</div>
                <div className={`text-[10px] ${mutedText}`}>
                  Soma esta conta no total consolidado
                </div>
              </div>
              <input
                type="checkbox"
                checked={includeInTotal}
                onChange={e => setIncludeInTotal(e.target.checked)}
                className="w-4 h-4 accent-[#FF6A1A] cursor-pointer"
              />
            </label>
            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <div>
                <div className="text-xs font-bold">Conta padrão</div>
                <div className={`text-[10px] ${mutedText}`}>
                  Selecionada automaticamente em novos ganhos e despesas
                </div>
              </div>
              <input
                type="checkbox"
                checked={isDefault}
                onChange={e => setIsDefault(e.target.checked)}
                className="w-4 h-4 accent-[#FF6A1A] cursor-pointer"
              />
            </label>
          </div>

          {error && (
            <div className="p-2.5 rounded-xl border border-rose-500/40 text-rose-400 text-xs font-bold">
              {error}
            </div>
          )}

          <div className="flex gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className={`flex-1 py-2.5 rounded-xl text-xs font-bold border cursor-pointer ${dividerBorder} ${mutedText}`}
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="flex-2 py-2.5 rounded-xl text-xs sm:text-sm font-black bg-[#FF6A1A] text-black hover:bg-[#ff7b33] cursor-pointer flex items-center justify-center gap-1.5"
            >
              <Check className="w-4 h-4 stroke-[2.5]" />
              <span>{initialAccount ? 'Salvar Conta' : 'Criar Conta'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// =========================================================================
// COMPONENTE: MODAL DE AJUSTAR SALDO DE UMA CONTA ESPECÍFICA
// =========================================================================
interface AdjustSingleAccountModalProps {
  isOpen: boolean;
  isDark: boolean;
  accountBalance: AccountComputedBalance | null;
  onClose: () => void;
  onConfirm: (accountId: string, newRealBalance: number, currentCalculatedBalance: number) => void;
}

const AdjustSingleAccountModal: React.FC<AdjustSingleAccountModalProps> = ({
  isOpen,
  isDark,
  accountBalance,
  onClose,
  onConfirm,
}) => {
  const [targetInput, setTargetInput] = useState('');

  useEffect(() => {
    if (isOpen && accountBalance) {
      setTargetInput(accountBalance.balance.toFixed(2).replace('.', ','));
    }
  }, [isOpen, accountBalance]);

  if (!isOpen || !accountBalance) return null;

  const parsedTarget = Math.round(parseBRLInput(targetInput) * 100) / 100;
  const diff = Math.round((parsedTarget - accountBalance.balance) * 100) / 100;

  const modalBg = isDark
    ? 'bg-black border-neutral-800 text-slate-100'
    : 'bg-white border-slate-200 text-slate-900';
  const inputBg = isDark
    ? 'bg-neutral-950 border-neutral-800 text-white'
    : 'bg-slate-50 border-slate-300 text-slate-900';
  const dividerBorder = isDark ? 'border-neutral-800' : 'border-slate-200';
  const mutedText = isDark ? 'text-slate-400' : 'text-slate-600';

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className={`w-full max-w-sm rounded-3xl border shadow-2xl p-5 flex flex-col gap-4 ${modalBg}`}
        onClick={e => e.stopPropagation()}
      >
        <div className={`flex items-center justify-between pb-3 border-b ${dividerBorder}`}>
          <div className="flex items-center gap-2">
            <span className="text-xl">{accountBalance.account.icon || '💳'}</span>
            <div>
              <h3 className="text-sm font-black">Ajustar Saldo Real</h3>
              <p className={`text-[11px] ${mutedText}`}>{accountBalance.account.name}</p>
            </div>
          </div>
          <button type="button" onClick={onClose} className={`p-1.5 rounded-lg border ${dividerBorder} cursor-pointer`}>
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className={`p-3 rounded-xl border flex items-center justify-between ${dividerBorder}`}>
          <span className={`text-xs font-bold ${mutedText}`}>Saldo calculado agora:</span>
          <span className={`text-sm font-black tabular-nums ${accountBalance.balance >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
            {fmtBRL(accountBalance.balance)}
          </span>
        </div>

        <div>
          <label className="block text-xs font-bold text-[#FF6A1A] mb-1">
            Quanto realmente tem nesta conta? (R$)
          </label>
          <input
            type="text"
            inputMode="decimal"
            value={targetInput}
            onChange={e => setTargetInput(e.target.value)}
            className={`w-full px-3.5 py-2.5 rounded-xl text-xl font-black tabular-nums border outline-none focus:border-[#FF6A1A] ${inputBg}`}
            autoFocus
          />
          {Math.abs(diff) >= 0.01 && (
            <p className={`text-[11px] mt-1.5 font-semibold ${diff > 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
              Diferença: {diff > 0 ? '+' : ''}
              {fmtBRL(diff)} (ajustado no saldo inicial desta conta, sem alterar seu faturamento do mês).
            </p>
          )}
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={onClose}
            className={`flex-1 py-2.5 rounded-xl text-xs font-bold border ${dividerBorder} ${mutedText} cursor-pointer`}
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={Math.abs(diff) < 0.01}
            onClick={() => {
              onConfirm(accountBalance.account.id, parsedTarget, accountBalance.balance);
              onClose();
            }}
            className="flex-1 py-2.5 rounded-xl text-xs font-black bg-[#FF6A1A] text-black hover:bg-[#ff7b33] disabled:opacity-40 cursor-pointer"
          >
            Confirmar Ajuste
          </button>
        </div>
      </div>
    </div>
  );
};

// =========================================================================
// COMPONENTE: MODAL DE TRANSFERÊNCIA ENTRE CONTAS
// =========================================================================
export interface AccountTransferModalProps {
  isOpen: boolean;
  isDark: boolean;
  summary: ComputedAccountsSummary;
  initialFromId?: string;
  onClose: () => void;
  onConfirmTransfer: (transfer: AccountTransferEntry) => void;
}

export const AccountTransferModal: React.FC<AccountTransferModalProps> = ({
  isOpen,
  isDark,
  summary,
  initialFromId,
  onClose,
  onConfirmTransfer,
}) => {
  const [fromId, setFromId] = useState('');
  const [toId, setToId] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [date, setDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    const list = summary.items.map(i => i.account);
    const f = initialFromId && list.some(a => a.id === initialFromId) ? initialFromId : list[0]?.id || '';
    const t = list.find(a => a.id !== f)?.id || '';
    setFromId(f);
    setToId(t);
    setAmountInput('');
    setDate(new Date().toISOString().split('T')[0]);
    setDescription('');
    setError('');
  }, [isOpen, summary.items, initialFromId]);

  if (!isOpen || summary.items.length < 2) return null;

  const amount = Math.round(parseBRLInput(amountInput) * 100) / 100;
  const fromRec = summary.byId[fromId];
  const toRec = summary.byId[toId];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fromId || !toId || fromId === toId) {
      setError('Escolha contas diferentes para origem e destino.');
      return;
    }
    if (amount <= 0) {
      setError('Informe um valor maior que zero.');
      return;
    }
    onConfirmTransfer({
      id: `tr_${Date.now()}`,
      date: date || new Date().toISOString().split('T')[0],
      fromAccountId: fromId,
      toAccountId: toId,
      amount,
      description: description.trim() || undefined,
      createdAt: new Date().toISOString(),
    });
    onClose();
  };

  const modalBg = isDark
    ? 'bg-black border-neutral-800 text-slate-100'
    : 'bg-white border-slate-200 text-slate-900';
  const inputBg = isDark
    ? 'bg-neutral-950 border-neutral-800 text-white placeholder-slate-500'
    : 'bg-slate-50 border-slate-300 text-slate-900 placeholder-slate-400';
  const dividerBorder = isDark ? 'border-neutral-800' : 'border-slate-200';
  const mutedText = isDark ? 'text-slate-400' : 'text-slate-600';

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className={`w-full max-w-md rounded-t-3xl sm:rounded-3xl border shadow-2xl overflow-hidden flex flex-col max-h-[90vh] ${modalBg}`}
        onClick={e => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
      >
        <div className={`flex items-center justify-between p-4 sm:p-5 border-b ${dividerBorder}`}>
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl border border-sky-500/40 text-sky-400 flex items-center justify-center">
              <ArrowLeftRight className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-black leading-tight">Transferir Saldo</h3>
              <p className={`text-[11px] ${mutedText}`}>
                Mova dinheiro entre carteira, banco e investimentos
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className={`p-2 rounded-xl border cursor-pointer ${dividerBorder} ${mutedText}`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 sm:p-5 overflow-y-auto flex flex-col gap-3.5">
          <div>
            <label className={`block text-xs font-bold mb-1 ${mutedText}`}>Sair de (Origem)</label>
            <select
              value={fromId}
              onChange={e => {
                const nextFrom = e.target.value;
                setFromId(nextFrom);
                if (nextFrom === toId) {
                  const alt = summary.items.find(i => i.account.id !== nextFrom);
                  if (alt) setToId(alt.account.id);
                }
                setError('');
              }}
              className={`w-full px-3 py-2.5 rounded-xl text-sm font-bold border outline-none focus:border-[#FF6A1A] ${inputBg}`}
            >
              {summary.items.map(item => (
                <option key={item.account.id} value={item.account.id}>
                  {item.account.icon || '💳'} {item.account.name} ({fmtBRL(item.balance)})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className={`block text-xs font-bold mb-1 ${mutedText}`}>Ir para (Destino)</label>
            <select
              value={toId}
              onChange={e => {
                setToId(e.target.value);
                setError('');
              }}
              className={`w-full px-3 py-2.5 rounded-xl text-sm font-bold border outline-none focus:border-[#FF6A1A] ${inputBg}`}
            >
              {summary.items
                .filter(i => i.account.id !== fromId)
                .map(item => (
                  <option key={item.account.id} value={item.account.id}>
                    {item.account.icon || '💳'} {item.account.name} ({fmtBRL(item.balance)})
                  </option>
                ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={`block text-xs font-bold mb-1 ${mutedText}`}>Valor (R$)</label>
              <input
                type="text"
                inputMode="decimal"
                value={amountInput}
                onChange={e => {
                  setAmountInput(e.target.value);
                  setError('');
                }}
                placeholder="0,00"
                className={`w-full px-3 py-2.5 rounded-xl text-base font-black tabular-nums border outline-none focus:border-[#FF6A1A] ${inputBg}`}
                autoFocus
              />
            </div>
            <div>
              <label className={`block text-xs font-bold mb-1 ${mutedText}`}>Data</label>
              <input
                type="date"
                value={date}
                onChange={e => setDate(e.target.value)}
                className={`w-full px-3 py-2.5 rounded-xl text-sm font-bold border outline-none focus:border-[#FF6A1A] ${inputBg}`}
              />
            </div>
          </div>

          <div>
            <label className={`block text-xs font-bold mb-1 ${mutedText}`}>
              Observação (opcional)
            </label>
            <input
              type="text"
              value={description}
              onChange={e => setDescription(e.target.value)}
              placeholder="Ex: Depósito da carteira, aplicar na caixinha..."
              className={`w-full px-3 py-2.5 rounded-xl text-xs font-bold border outline-none focus:border-[#FF6A1A] ${inputBg}`}
            />
          </div>

          {amount > 0 && fromRec && toRec && fromId !== toId && (
            <div className={`p-3 rounded-xl border ${dividerBorder} text-[11px] flex flex-col gap-1`}>
              <div className={`font-bold uppercase tracking-wider text-[10px] ${mutedText}`}>
                Saldo após transferir
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="truncate font-semibold">
                  {fromRec.account.icon} {fromRec.account.name}
                </span>
                <span className="tabular-nums font-black text-rose-400">
                  {fmtBRL(fromRec.balance - amount)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="truncate font-semibold">
                  {toRec.account.icon} {toRec.account.name}
                </span>
                <span className="tabular-nums font-black text-emerald-400">
                  {fmtBRL(toRec.balance + amount)}
                </span>
              </div>
            </div>
          )}

          {error && (
            <div className="p-2.5 rounded-xl border border-rose-500/40 text-rose-400 text-xs font-bold">
              {error}
            </div>
          )}

          <div className="flex gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className={`flex-1 py-2.5 rounded-xl text-xs font-bold border cursor-pointer ${dividerBorder} ${mutedText}`}
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="flex-2 py-2.5 rounded-xl text-xs sm:text-sm font-black bg-[#FF6A1A] text-black hover:bg-[#ff7b33] cursor-pointer flex items-center justify-center gap-1.5"
            >
              <ArrowLeftRight className="w-4 h-4" />
              <span>Confirmar Transferência</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// =========================================================================
// COMPONENTE: SEÇÃO NA TELA DE CONFIGURAÇÕES
// =========================================================================
interface AccountsSettingsSectionProps {
  isDark: boolean;
  summary: ComputedAccountsSummary;
  transfers: AccountTransferEntry[];
  onSaveAccount: (account: FinancialAccount) => void;
  onDeleteAccount: (accountId: string) => void;
  onSetDefaultAccount: (accountId: string) => void;
  onAdjustAccountBalance: (accountId: string, newRealBalance: number, currentBalance: number) => void;
  onOpenTransfer: (fromAccountId?: string) => void;
  onDeleteTransfer: (transferId: string) => void;
}

export const AccountsSettingsSection: React.FC<AccountsSettingsSectionProps> = ({
  isDark,
  summary,
  transfers,
  onSaveAccount,
  onDeleteAccount,
  onSetDefaultAccount,
  onAdjustAccountBalance,
  onOpenTransfer,
  onDeleteTransfer,
}) => {
  const [formOpen, setFormOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<FinancialAccount | null>(null);
  const [presetToUse, setPresetToUse] = useState<(typeof QUICK_PRESETS)[number] | null>(null);
  const [adjustingItem, setAdjustingItem] = useState<AccountComputedBalance | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [showTransfers, setShowTransfers] = useState(false);

  const dividerBorder = isDark ? 'border-neutral-800' : 'border-slate-200';
  const mutedText = isDark ? 'text-slate-400' : 'text-slate-600';
  const primaryText = isDark ? 'text-slate-100' : 'text-slate-900';

  const recentTransfers = useMemo(
    () =>
      [...(transfers || [])]
        .sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.createdAt || '').localeCompare(a.createdAt || ''))
        .slice(0, 8),
    [transfers]
  );

  const openNewModal = (preset?: (typeof QUICK_PRESETS)[number]) => {
    setEditingAccount(null);
    setPresetToUse(preset || null);
    setFormOpen(true);
  };

  const openEditModal = (account: FinancialAccount) => {
    setPresetToUse(null);
    setEditingAccount(account);
    setFormOpen(true);
  };

  return (
    <div className="flex flex-col gap-3">
      {/* Cabeçalho */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div>
          <div className="text-xs font-black uppercase tracking-wider text-[#FF6A1A]">
            Contas & Carteiras
          </div>
          <div className={`text-xs mt-0.5 ${mutedText}`}>
            Divida seu saldo real entre carteira, bancos e investimentos
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          {summary.items.length >= 2 && (
            <button
              type="button"
              onClick={() => onOpenTransfer()}
              className="px-2.5 py-1.5 rounded-lg text-xs font-bold border border-sky-500/40 text-sky-500 dark:text-sky-400 hover:border-sky-500/70 bg-transparent cursor-pointer flex items-center gap-1 transition-colors"
            >
              <ArrowLeftRight className="w-3.5 h-3.5" />
              <span>Transferir</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => openNewModal()}
            className="px-2.5 py-1.5 rounded-lg text-xs font-black border border-[#FF6A1A] text-[#FF6A1A] hover:bg-[#FF6A1A]/10 bg-transparent cursor-pointer flex items-center gap-1 transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Nova Conta</span>
          </button>
        </div>
      </div>

      {/* Resumo consolidado */}
      {summary.items.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <div className={`grid grid-cols-3 gap-2 py-2.5 border-y ${dividerBorder}`}>
            <div className="min-w-0">
              <span className={`block text-[10px] font-bold uppercase ${mutedText}`}>
                Patrimônio Total
              </span>
              <span
                className={`text-sm sm:text-base font-black tabular-nums truncate block ${
                  summary.totalPatrimonio >= 0 ? primaryText : 'text-rose-400'
                }`}
              >
                {fmtBRL(summary.totalPatrimonio)}
              </span>
            </div>
            <div className="min-w-0">
              <span className={`block text-[10px] font-bold uppercase ${mutedText}`}>
                Disponível
              </span>
              <span className="text-sm sm:text-base font-black tabular-nums text-emerald-500 dark:text-emerald-400 truncate block">
                {fmtBRL(summary.totalAvailable)}
              </span>
            </div>
            <div className="min-w-0">
              <span className={`block text-[10px] font-bold uppercase ${mutedText}`}>
                Investido
              </span>
              <span className="text-sm sm:text-base font-black tabular-nums text-violet-500 dark:text-violet-400 truncate block">
                {fmtBRL(summary.totalInvested)}
              </span>
            </div>
          </div>
          {Math.abs(summary.unallocatedBalance) >= 0.01 && (
            <p className={`text-[11px] leading-snug ${mutedText}`}>
              Lançamentos anteriores sem conta vinculada:{' '}
              <span className="font-semibold tabular-nums">{fmtBRL(summary.unallocatedBalance)}</span>{' '}
              (não somados em contas novas).
            </p>
          )}
        </div>
      )}

      {/* Empty state com atalhos rápidos */}
      {summary.items.length === 0 ? (
        <div className={`py-4 px-3.5 rounded-2xl border border-dashed ${dividerBorder} flex flex-col gap-3`}>
          <p className={`text-xs leading-relaxed ${mutedText}`}>
            Crie suas contas para saber exatamente quanto está na <strong className={primaryText}>carteira</strong>, no <strong className={primaryText}>banco</strong> e <strong className={primaryText}>investido</strong>. Todos os ganhos e despesas poderão ser vinculados a cada conta.
          </p>
          <div className="flex flex-wrap gap-2">
            {QUICK_PRESETS.map(p => (
              <button
                key={p.name}
                type="button"
                onClick={() => openNewModal(p)}
                className={`px-3 py-1.5 rounded-xl border text-xs font-bold bg-transparent cursor-pointer flex items-center gap-1.5 transition-colors ${ACCOUNT_COLOR_STYLES[p.color].border} ${ACCOUNT_COLOR_STYLES[p.color].text} hover:opacity-80`}
              >
                <span>{p.icon}</span>
                <span>+ {p.name}</span>
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="flex flex-col">
          {summary.items.map(item => {
            const acc = item.account;
            const colorStyle = ACCOUNT_COLOR_STYLES[acc.color || ACCOUNT_TYPE_META[acc.type].defaultColor];
            const typeMeta = ACCOUNT_TYPE_META[acc.type];
            const isDeleting = confirmDeleteId === acc.id;

            return (
              <div
                key={acc.id}
                className={`py-3 border-b ${dividerBorder} flex flex-col gap-2`}
              >
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-xl border ${colorStyle.border} ${colorStyle.softBg} flex items-center justify-center text-lg shrink-0`}
                    >
                      {acc.icon || typeMeta.defaultIcon}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className={`text-sm font-bold truncate ${primaryText}`}>
                          {acc.name}
                        </span>
                        <span
                          className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md border ${colorStyle.border} ${colorStyle.text}`}
                        >
                          {typeMeta.shortLabel}
                        </span>
                        {acc.isDefault && (
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md border border-[#FF6A1A]/40 text-[#FF6A1A]">
                            Padrão
                          </span>
                        )}
                        {acc.includeInTotal === false && (
                          <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md border ${dividerBorder} ${mutedText}`}>
                            Fora do total
                          </span>
                        )}
                      </div>
                      <div className={`text-[11px] tabular-nums mt-0.5 ${mutedText}`}>
                        Inicial: {fmtBRL(item.initialBalance)}
                        {item.txCount > 0 && ` · ${item.txCount} mov.`}
                      </div>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <div
                      className={`text-sm sm:text-base font-black tabular-nums ${
                        item.balance >= 0
                          ? acc.type === 'investimento'
                            ? 'text-violet-500 dark:text-violet-400'
                            : 'text-emerald-500 dark:text-emerald-400'
                          : 'text-rose-500 dark:text-rose-400'
                      }`}
                    >
                      {fmtBRL(item.balance)}
                    </div>
                  </div>
                </div>

                {/* Ações rápidas */}
                <div className="flex items-center justify-end gap-1.5 flex-wrap">
                  {isDeleting ? (
                    <>
                      <span className="text-[11px] font-bold text-rose-400 mr-1">
                        Excluir esta conta?
                      </span>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className={`px-2 py-1 rounded-lg text-[11px] font-bold border ${dividerBorder} ${mutedText} cursor-pointer`}
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteAccount(acc.id);
                          setConfirmDeleteId(null);
                        }}
                        className="px-2 py-1 rounded-lg text-[11px] font-bold bg-rose-500 text-white cursor-pointer"
                      >
                        Confirmar
                      </button>
                    </>
                  ) : (
                    <>
                      {!acc.isDefault && (
                        <button
                          type="button"
                          onClick={() => onSetDefaultAccount(acc.id)}
                          className={`px-2 py-1 rounded-lg text-[11px] font-bold border ${dividerBorder} ${mutedText} hover:text-[#FF6A1A] hover:border-[#FF6A1A]/50 cursor-pointer flex items-center gap-1`}
                          title="Definir como conta padrão"
                        >
                          <Star className="w-3 h-3" />
                          <span>Padrão</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setAdjustingItem(item)}
                        className={`px-2 py-1 rounded-lg text-[11px] font-bold border ${dividerBorder} ${mutedText} hover:text-emerald-400 hover:border-emerald-500/50 cursor-pointer flex items-center gap-1`}
                        title="Alinhar saldo real desta conta"
                      >
                        <SlidersHorizontal className="w-3 h-3" />
                        <span>Ajustar</span>
                      </button>
                      {summary.items.length >= 2 && (
                        <button
                          type="button"
                          onClick={() => onOpenTransfer(acc.id)}
                          className={`px-2 py-1 rounded-lg text-[11px] font-bold border ${dividerBorder} ${mutedText} hover:text-sky-400 hover:border-sky-500/50 cursor-pointer flex items-center gap-1`}
                          title="Transferir desta conta"
                        >
                          <ArrowLeftRight className="w-3 h-3" />
                          <span>Transferir</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openEditModal(acc)}
                        className={`px-2 py-1 rounded-lg text-[11px] font-bold border ${dividerBorder} ${mutedText} hover:text-[#FF6A1A] hover:border-[#FF6A1A]/50 cursor-pointer flex items-center gap-1`}
                        title="Editar conta"
                      >
                        <Edit3 className="w-3 h-3" />
                        <span>Editar</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(acc.id)}
                        className={`p-1 rounded-lg border ${dividerBorder} ${mutedText} hover:text-rose-400 hover:border-rose-500/50 cursor-pointer`}
                        title="Excluir conta"
                        aria-label={`Excluir ${acc.name}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}

          {/* Atalhos rápidos adicionais quando já tem contas */}
          {(() => {
            const existingNames = new Set(summary.items.map(i => i.account.type));
            const missingPresets = QUICK_PRESETS.filter(p => !existingNames.has(p.type));
            if (missingPresets.length === 0) return null;
            return (
              <div className={`pt-2.5 flex flex-wrap items-center gap-1.5`}>
                <span className={`text-[10px] font-bold uppercase mr-1 ${mutedText}`}>Adicionar rápido:</span>
                {missingPresets.map(p => (
                  <button
                    key={p.name}
                    type="button"
                    onClick={() => openNewModal(p)}
                    className={`px-2 py-1 rounded-lg border text-[11px] font-bold bg-transparent cursor-pointer flex items-center gap-1 ${dividerBorder} ${mutedText} hover:border-[#FF6A1A]/50 hover:text-[#FF6A1A]`}
                  >
                    <span>{p.icon}</span>
                    <span>+ {ACCOUNT_TYPE_META[p.type].shortLabel}</span>
                  </button>
                ))}
              </div>
            );
          })()}
        </div>
      )}

      {/* Histórico recente de transferências */}
      {recentTransfers.length > 0 && (
        <div className={`pt-1`}>
          <button
            type="button"
            onClick={() => setShowTransfers(v => !v)}
            className={`text-[11px] font-bold ${mutedText} hover:text-[#FF6A1A] flex items-center gap-1 cursor-pointer bg-transparent`}
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
            <span>Transferências recentes ({recentTransfers.length})</span>
            {showTransfers ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
          {showTransfers && (
            <div className={`mt-2 flex flex-col divide-y ${isDark ? 'divide-neutral-800/70' : 'divide-slate-200'}`}>
              {recentTransfers.map(t => {
                const fromAcc = summary.byId[t.fromAccountId]?.account;
                const toAcc = summary.byId[t.toAccountId]?.account;
                const dateBr = t.date ? t.date.split('-').reverse().join('/') : '';
                return (
                  <div key={t.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1 font-bold truncate">
                        <span>{fromAcc?.name || 'Conta removida'}</span>
                        <ArrowRight className="w-3 h-3 text-sky-400 shrink-0" />
                        <span>{toAcc?.name || 'Conta removida'}</span>
                      </div>
                      <div className={`text-[10px] ${mutedText} truncate`}>
                        {dateBr}
                        {t.description ? ` · ${t.description}` : ''}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-black tabular-nums text-sky-400">
                        {fmtBRL(t.amount)}
                      </span>
                      <button
                        type="button"
                        onClick={() => onDeleteTransfer(t.id)}
                        className={`p-1 rounded-md ${mutedText} hover:text-rose-400 cursor-pointer`}
                        title="Desfazer transferência"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      <AccountFormModal
        isOpen={formOpen}
        isDark={isDark}
        initialAccount={editingAccount}
        preset={presetToUse}
        hasAnyAccount={summary.items.length > 0}
        onClose={() => setFormOpen(false)}
        onSave={onSaveAccount}
      />

      <AdjustSingleAccountModal
        isOpen={Boolean(adjustingItem)}
        isDark={isDark}
        accountBalance={adjustingItem}
        onClose={() => setAdjustingItem(null)}
        onConfirm={onAdjustAccountBalance}
      />
    </div>
  );
};

// =========================================================================
// COMPONENTE: FAIXA DE SALDO DIVIDIDO POR CONTAS (Painel & Finanças)
// =========================================================================
interface AccountBalanceStripProps {
  isDark: boolean;
  summary: ComputedAccountsSummary;
  onManageAccounts: () => void;
  onOpenTransfer: (fromAccountId?: string) => void;
  compact?: boolean;
}

export const AccountBalanceStrip: React.FC<AccountBalanceStripProps> = ({
  isDark,
  summary,
  onManageAccounts,
  onOpenTransfer,
  compact = false,
}) => {
  const dividerBorder = isDark ? 'border-white/[0.08]' : 'border-slate-200/80';
  const tileSurface = isDark ? 'bg-white/[0.025]' : 'bg-slate-50/70';
  const mutedText = isDark ? 'text-slate-400' : 'text-slate-500';
  const primaryText = isDark ? 'text-slate-100' : 'text-slate-900';

  if (summary.items.length === 0) {
    return (
      <button
        type="button"
        onClick={onManageAccounts}
        className={`w-full mt-2 px-3 py-2 rounded-xl border ${dividerBorder} ${tileSurface} hover:border-[#FF6A1A]/50 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <Wallet className="w-3.5 h-3.5 text-[#FF6A1A] shrink-0" />
          <span className={`text-[11px] font-medium truncate ${mutedText}`}>
            Dividir saldo entre <span className={`font-semibold ${primaryText}`}>Carteira</span>,{' '}
            <span className={`font-semibold ${primaryText}`}>Banco</span> e{' '}
            <span className={`font-semibold ${primaryText}`}>Investimentos</span>
          </span>
        </div>
        <span className="text-[11px] font-semibold text-[#FF6A1A] shrink-0 flex items-center gap-0.5 whitespace-nowrap">
          Configurar
          <ChevronRight className="w-3.5 h-3.5" />
        </span>
      </button>
    );
  }

  return (
    <div className={compact ? 'mt-1' : 'mt-3'}>
      <div className="flex items-center justify-between gap-2 mb-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className={`text-[11px] font-semibold ${mutedText} whitespace-nowrap`}>
            Contas e carteiras
          </span>
          <span className={`text-[11px] ${mutedText}`} aria-hidden="true">·</span>
          <span className={`text-[11px] font-bold tabular-nums ${primaryText} truncate`}>
            {fmtBRL(summary.totalPatrimonio)}
          </span>
          {summary.totalInvested > 0 && (
            <>
              <span className={`hidden sm:inline text-[11px] ${mutedText}`} aria-hidden="true">·</span>
              <span className={`hidden sm:inline text-[11px] tabular-nums ${mutedText}`}>
                Investido <strong className="text-violet-500 dark:text-violet-400 font-semibold">{fmtBRL(summary.totalInvested)}</strong>
              </span>
            </>
          )}
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {summary.items.length >= 2 && (
            <button
              type="button"
              onClick={() => onOpenTransfer()}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border ${dividerBorder} ${tileSurface} text-sky-600 dark:text-sky-400 hover:border-sky-500/50 cursor-pointer flex items-center gap-1 whitespace-nowrap transition-colors`}
            >
              <ArrowLeftRight className="w-3 h-3" />
              <span>Transferir</span>
            </button>
          )}
          <button
            type="button"
            onClick={onManageAccounts}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold ${mutedText} hover:text-[#FF6A1A] bg-transparent cursor-pointer whitespace-nowrap transition-colors`}
          >
            Gerenciar
          </button>
        </div>
      </div>

      <div className={`grid grid-cols-2 ${compact ? 'sm:grid-cols-3 lg:grid-cols-4' : 'sm:grid-cols-3 lg:grid-cols-4'} gap-2`}>
        {summary.items.map(item => {
          const acc = item.account;
          const colorStyle = ACCOUNT_COLOR_STYLES[acc.color || ACCOUNT_TYPE_META[acc.type].defaultColor];
          return (
            <div
              key={acc.id}
              className={`px-3 py-2 rounded-xl border ${dividerBorder} ${tileSurface} flex flex-col gap-0.5 min-w-0`}
            >
              <div className="flex items-center justify-between gap-1 min-w-0">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="text-xs shrink-0">{acc.icon || ACCOUNT_TYPE_META[acc.type].defaultIcon}</span>
                  <span className={`text-[11px] font-medium truncate ${mutedText}`}>
                    {acc.name}
                  </span>
                </div>
                {acc.type === 'investimento' && (
                  <span className={`text-[10px] font-semibold shrink-0 ${colorStyle.text}`}>Inv</span>
                )}
              </div>
              <div
                className={`text-sm font-bold tabular-nums tracking-tight truncate ${
                  item.balance >= 0 ? primaryText : 'text-rose-500 dark:text-rose-400'
                }`}
              >
                {fmtBRL(item.balance)}
              </div>
            </div>
          );
        })}
      </div>

      {summary.totalInvested > 0 && (
        <div className={`sm:hidden mt-1.5 flex items-center gap-2 text-[11px] font-medium ${mutedText}`}>
          <span>
            Disp. <strong className="text-emerald-500 dark:text-emerald-400 tabular-nums font-semibold">{fmtBRL(summary.totalAvailable)}</strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Inv. <strong className="text-violet-500 dark:text-violet-400 tabular-nums font-semibold">{fmtBRL(summary.totalInvested)}</strong>
          </span>
        </div>
      )}
      {Math.abs(summary.unallocatedBalance) >= 0.01 && (
        <p className={`mt-1.5 text-[10px] tabular-nums ${mutedText}`}>
          Sem conta vinculada: {fmtBRL(summary.unallocatedBalance)} (lançamentos anteriores)
        </p>
      )}
    </div>
  );
};

// =========================================================================
// COMPONENTE: SELETOR COMPACTO DE CONTA (PARA MODAIS DE GANHO / DESPESA)
// =========================================================================
interface AccountPickerFieldProps {
  isDark: boolean;
  accounts: FinancialAccount[];
  selectedAccountId: string;
  onChange: (accountId: string) => void;
  label: string;
  accent?: 'emerald' | 'rose' | 'orange' | 'amber';
}

export const AccountPickerField: React.FC<AccountPickerFieldProps> = ({
  isDark,
  accounts,
  selectedAccountId,
  onChange,
  label,
  accent = 'orange',
}) => {
  if (!accounts || accounts.length === 0) return null;

  const defaultId = getDefaultAccountId(accounts) || '';
  const activeId = selectedAccountId || defaultId;
  const mutedText = isDark ? 'text-slate-400' : 'text-slate-600';
  const dividerBorder = isDark ? 'border-neutral-800' : 'border-slate-300';

  const activeClasses: Record<string, string> = {
    emerald: 'bg-emerald-500/15 border-emerald-500/60 text-emerald-400',
    rose: 'bg-rose-500/15 border-rose-500/60 text-rose-400',
    amber: 'bg-amber-500/15 border-amber-500/60 text-amber-400',
    orange: 'bg-[#FF6A1A]/15 border-[#FF6A1A] text-[#FF6A1A]',
  };

  return (
    <div>
      <label className={`block text-xs font-bold mb-1.5 ${mutedText}`}>{label}</label>
      <div className="flex flex-wrap gap-1.5">
        {accounts.map(acc => {
          const isSelected = activeId === acc.id;
          return (
            <button
              key={acc.id}
              type="button"
              onClick={() => onChange(acc.id)}
              className={`px-2.5 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                isSelected
                  ? activeClasses[accent]
                  : `${dividerBorder} bg-transparent ${mutedText} hover:border-[#FF6A1A]/50`
              }`}
            >
              <span>{acc.icon || ACCOUNT_TYPE_META[acc.type].defaultIcon}</span>
              <span className="truncate max-w-[140px]">{acc.name}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
