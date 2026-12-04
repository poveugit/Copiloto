import React, { useEffect, useMemo, useState } from 'react';
import {
  Package,
  PackageCheck,
  PackageX,
  Plus,
  Edit3,
  Trash2,
  Copy,
  Gift,
  ChevronLeft,
  ChevronRight,
  Search,
  X,
  Check,
  Calendar,
  TrendingUp,
  FileText,
  Share2,
  Download,
  Printer,
  RotateCcw,
  MessageCircle,
  CheckCircle2,
  Calculator,
} from 'lucide-react';
import {
  DEFAULT_PACKAGE_COMPANY_PRESETS,
  PackageBonusType,
  PackageRouteEntry,
} from '../services/supabaseSync';
import { QuickCalculatorModal } from './QuickCalculatorModal';

export interface PackageRouteModalProps {
  isOpen: boolean;
  isDark: boolean;
  routes: PackageRouteEntry[];
  companyPresets?: string[];
  onUpdateCompanyPresets?: (nextPresets: string[]) => void | Promise<void>;
  currentOdometer?: number;
  initialItem?: PackageRouteEntry | null;
  duplicateFrom?: PackageRouteEntry | null;
  onClose: () => void;
  onSaveRoute: (
    route: PackageRouteEntry,
    options: { syncToDashboard: boolean; routeKm?: number }
  ) => void | Promise<void>;
  onSaved?: (savedDate: string) => void;
}

interface PacotesScreenProps {
  isDark: boolean;
  routes: PackageRouteEntry[];
  companyPresets?: string[];
  onUpdateCompanyPresets?: (nextPresets: string[]) => void | Promise<void>;
  currentOdometer?: number;
  courierName?: string;
  bikeModel?: string;
  onSaveRoute: (
    route: PackageRouteEntry,
    options: { syncToDashboard: boolean; routeKm?: number }
  ) => void | Promise<void>;
  onDeleteRoute: (routeId: string) => void | Promise<void>;
}

const BONUS_REASON_PRESETS = ['Meta de entrega', 'Chuva', 'Área distante', 'Domingo / Feriado', 'Extra de rota'];

const PT_MONTHS = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

function getLocalTodayYmd(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getLocalCurrentMonthYm(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function shiftMonthYm(ym: string, delta: number): string {
  const [yStr, mStr] = ym.split('-');
  const d = new Date(Number(yStr), Number(mStr) - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function formatMonthLabel(ym: string): string {
  const [yStr, mStr] = ym.split('-');
  const idx = Number(mStr) - 1;
  return `${PT_MONTHS[idx] || mStr} ${yStr}`;
}

function getMondayOfWeekYmd(ymd: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(ymd);
  const d = match
    ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12, 0, 0)
    : new Date();
  const day = d.getDay();
  const diffToMonday = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diffToMonday);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function addDaysYmd(ymd: string, deltaDays: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(ymd);
  const d = match
    ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12, 0, 0)
    : new Date();
  d.setDate(d.getDate() + deltaDays);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function getLastDayOfMonth(ym: string): number {
  const [yStr, mStr] = ym.split('-');
  return new Date(Number(yStr), Number(mStr), 0).getDate();
}

function getCurrentFortnight(): { ym: string; half: 1 | 2 } {
  const d = new Date();
  const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  return { ym, half: d.getDate() <= 15 ? 1 : 2 };
}

function shiftFortnight(
  current: { ym: string; half: 1 | 2 },
  delta: -1 | 1
): { ym: string; half: 1 | 2 } {
  if (delta === 1) {
    return current.half === 1
      ? { ym: current.ym, half: 2 }
      : { ym: shiftMonthYm(current.ym, 1), half: 1 };
  }
  return current.half === 2
    ? { ym: current.ym, half: 1 }
    : { ym: shiftMonthYm(current.ym, -1), half: 2 };
}

function getFortnightBounds(ym: string, half: 1 | 2): { start: string; end: string } {
  if (half === 1) {
    return { start: `${ym}-01`, end: `${ym}-15` };
  }
  const lastDay = String(getLastDayOfMonth(ym)).padStart(2, '0');
  return { start: `${ym}-16`, end: `${ym}-${lastDay}` };
}

function formatShortBr(ymd: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(ymd);
  if (!match) return ymd;
  return `${match[3]}/${match[2]}`;
}

function formatFullBr(ymd: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(ymd);
  if (!match) return ymd;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

function formatDatePt(ymd: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(ymd);
  if (!m) return ymd;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, 0);
  const weekDays = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
  return `${m[3]}/${m[2]}/${m[1]} · ${weekDays[d.getDay()] || ''}`;
}

function fmtMoney(v: number): string {
  return 'R$ ' + (Number(v) || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function parseNonNegInt(raw: string): number {
  const digits = raw.replace(/[^\d]/g, '');
  if (!digits) return 0;
  return Math.max(0, parseInt(digits, 10) || 0);
}

function parseDecimalInput(raw: string): number {
  const normalized = raw.replace(',', '.').replace(/[^0-9.]/g, '');
  const parts = normalized.split('.');
  const clean = parts.length > 1 ? `${parts[0]}.${parts.slice(1).join('')}` : normalized;
  const n = parseFloat(clean);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

function escapeHtml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export const PackageRouteModal: React.FC<PackageRouteModalProps> = ({
  isOpen,
  isDark,
  routes,
  companyPresets,
  onUpdateCompanyPresets,
  currentOdometer,
  initialItem,
  duplicateFrom,
  onClose,
  onSaveRoute,
  onSaved,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [linkedEntryId, setLinkedEntryId] = useState<number | undefined>(undefined);
  const [formDate, setFormDate] = useState<string>(() => getLocalTodayYmd());
  const [formRouteName, setFormRouteName] = useState<string>('Flex');
  const [loadedStr, setLoadedStr] = useState<string>('');
  const [deliveredStr, setDeliveredStr] = useState<string>('');
  const [failedStr, setFailedStr] = useState<string>('');
  const [rateStr, setRateStr] = useState<string>('');
  const [hasBonus, setHasBonus] = useState<boolean>(false);
  const [bonusType, setBonusType] = useState<PackageBonusType>('fixed');
  const [bonusValueStr, setBonusValueStr] = useState<string>('');
  const [bonusReason, setBonusReason] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [syncToDashboard, setSyncToDashboard] = useState<boolean>(false);
  const [routeKmStr, setRouteKmStr] = useState<string>('');
  const [showKmCalcModal, setShowKmCalcModal] = useState<boolean>(false);
  const [formError, setFormError] = useState<string>('');

  // Editable company presets state
  const resolvedInitialPresets = useMemo(() => {
    const base =
      Array.isArray(companyPresets) && companyPresets.length > 0
        ? companyPresets
        : DEFAULT_PACKAGE_COMPANY_PRESETS;
    return base.map(p => p.trim()).filter(Boolean);
  }, [companyPresets]);

  const [localPresets, setLocalPresets] = useState<string[]>(resolvedInitialPresets);
  const [isEditingCompanies, setIsEditingCompanies] = useState<boolean>(false);
  const [newCompanyInput, setNewCompanyInput] = useState<string>('');
  const [editingCompanyIdx, setEditingCompanyIdx] = useState<number | null>(null);
  const [editingCompanyDraft, setEditingCompanyDraft] = useState<string>('');
  const [companyEditError, setCompanyEditError] = useState<string>('');

  useEffect(() => {
    setLocalPresets(resolvedInitialPresets);
  }, [resolvedInitialPresets]);

  const recentRates = useMemo(() => {
    const seen = new Set<number>();
    const list: number[] = [];
    for (const r of routes) {
      const rate = Number(r.ratePerPackage) || 0;
      if (rate > 0 && !seen.has(rate)) {
        seen.add(rate);
        list.push(rate);
        if (list.length >= 4) break;
      }
    }
    return list;
  }, [routes]);

  useEffect(() => {
    if (!isOpen) return;
    setIsEditingCompanies(false);
    setNewCompanyInput('');
    setEditingCompanyIdx(null);
    setEditingCompanyDraft('');
    setCompanyEditError('');
    setShowKmCalcModal(false);

    if (initialItem) {
      setEditingId(initialItem.id);
      setLinkedEntryId(initialItem.linkedEntryId);
      setFormDate(initialItem.date || getLocalTodayYmd());
      setFormRouteName(initialItem.routeName || 'Flex');
      setLoadedStr(String(initialItem.loadedPackages ?? 0));
      setDeliveredStr(String(initialItem.deliveredPackages ?? 0));
      setFailedStr(String(initialItem.failedPackages ?? 0));
      setRateStr(initialItem.ratePerPackage ? String(initialItem.ratePerPackage) : '');
      setHasBonus(Boolean(initialItem.hasBonus));
      setBonusType(initialItem.bonusType || 'fixed');
      setBonusValueStr(initialItem.bonusValue ? String(initialItem.bonusValue) : '');
      setBonusReason(initialItem.bonusReason || '');
      setNotes(initialItem.notes || '');
      setSyncToDashboard(Boolean(initialItem.linkedEntryId));
      setRouteKmStr(initialItem.routeKm && initialItem.routeKm > 0 ? String(initialItem.routeKm) : '');
      setFormError('');
      return;
    }

    if (duplicateFrom) {
      setEditingId(null);
      setLinkedEntryId(undefined);
      setFormDate(getLocalTodayYmd());
      setFormRouteName(duplicateFrom.routeName || 'Flex');
      setLoadedStr(String(duplicateFrom.loadedPackages ?? 0));
      setDeliveredStr(String(duplicateFrom.deliveredPackages ?? 0));
      setFailedStr(String(duplicateFrom.failedPackages ?? 0));
      setRateStr(duplicateFrom.ratePerPackage ? String(duplicateFrom.ratePerPackage) : '');
      setHasBonus(Boolean(duplicateFrom.hasBonus));
      setBonusType(duplicateFrom.bonusType || 'fixed');
      setBonusValueStr(duplicateFrom.bonusValue ? String(duplicateFrom.bonusValue) : '');
      setBonusReason(duplicateFrom.bonusReason || '');
      setNotes(duplicateFrom.notes || '');
      setRouteKmStr('');
      setFormError('');
      try {
        setSyncToDashboard(localStorage.getItem('mochilinha_pkg_sync_dash') === 'true');
      } catch {
        setSyncToDashboard(false);
      }
      return;
    }

    const latestRoute = [...routes].sort((a, b) => b.date.localeCompare(a.date))[0];
    setEditingId(null);
    setLinkedEntryId(undefined);
    setFormDate(getLocalTodayYmd());
    setFormRouteName(latestRoute?.routeName || resolvedInitialPresets[0] || 'Flex');
    setLoadedStr('');
    setDeliveredStr('');
    setFailedStr('');
    setRateStr(latestRoute?.ratePerPackage ? String(latestRoute.ratePerPackage) : '');
    setHasBonus(false);
    setBonusType('fixed');
    setBonusValueStr('');
    setBonusReason('');
    setNotes('');
    setRouteKmStr('');
    setFormError('');
    try {
      setSyncToDashboard(localStorage.getItem('mochilinha_pkg_sync_dash') === 'true');
    } catch {
      setSyncToDashboard(false);
    }
  }, [isOpen, initialItem, duplicateFrom, routes, resolvedInitialPresets]);

  if (!isOpen) return null;

  const modalSurface = isDark
    ? 'bg-black border border-neutral-800 text-slate-100 shadow-2xl'
    : 'bg-white border border-slate-200 text-slate-900 shadow-xl';
  const mutedText = isDark ? 'text-slate-400' : 'text-slate-600';
  const dividerBorder = isDark ? 'border-neutral-800/70' : 'border-slate-200';
  const inputSurface = isDark
    ? 'bg-black border border-neutral-800 text-white focus:border-[#FF6A1A]'
    : 'bg-white border border-slate-300 text-slate-900 focus:border-[#FF6A1A]';

  const commitPresets = (next: string[]) => {
    const cleaned = Array.from(new Set(next.map(item => item.trim()).filter(Boolean)));
    if (cleaned.length === 0) return;
    setLocalPresets(cleaned);
    void onUpdateCompanyPresets?.(cleaned);
  };

  const handleAddCompanyPreset = () => {
    const trimmed = newCompanyInput.trim();
    if (!trimmed) {
      setCompanyEditError('Digite o nome da empresa para adicionar.');
      return;
    }
    const duplicate = localPresets.some(p => p.toLowerCase() === trimmed.toLowerCase());
    if (duplicate) {
      setCompanyEditError('Essa empresa já está na lista.');
      return;
    }
    const next = [...localPresets, trimmed];
    commitPresets(next);
    setFormRouteName(trimmed);
    setNewCompanyInput('');
    setCompanyEditError('');
  };

  const handleStartRenameCompany = (idx: number) => {
    setEditingCompanyIdx(idx);
    setEditingCompanyDraft(localPresets[idx] || '');
    setCompanyEditError('');
  };

  const handleSaveRenameCompany = (idx: number) => {
    const oldName = localPresets[idx];
    const trimmed = editingCompanyDraft.trim();
    if (!trimmed) {
      setCompanyEditError('O nome da empresa não pode ficar vazio.');
      return;
    }
    const duplicate = localPresets.some(
      (p, i) => i !== idx && p.toLowerCase() === trimmed.toLowerCase()
    );
    if (duplicate) {
      setCompanyEditError('Já existe outra empresa com esse nome.');
      return;
    }
    const next = localPresets.map((p, i) => (i === idx ? trimmed : p));
    commitPresets(next);
    if (oldName && formRouteName.trim().toLowerCase() === oldName.toLowerCase()) {
      setFormRouteName(trimmed);
    }
    setEditingCompanyIdx(null);
    setEditingCompanyDraft('');
    setCompanyEditError('');
  };

  const handleDeleteCompanyPreset = (idx: number) => {
    if (localPresets.length <= 1) {
      setCompanyEditError('Mantenha pelo menos 1 empresa na lista.');
      return;
    }
    const removed = localPresets[idx];
    const next = localPresets.filter((_, i) => i !== idx);
    commitPresets(next);
    if (removed && formRouteName.trim().toLowerCase() === removed.toLowerCase()) {
      setFormRouteName(next[0] || 'Flex');
    }
    if (editingCompanyIdx === idx) {
      setEditingCompanyIdx(null);
      setEditingCompanyDraft('');
    }
    setCompanyEditError('');
  };

  const handleRestoreDefaultCompanies = () => {
    commitPresets(DEFAULT_PACKAGE_COMPANY_PRESETS);
    setEditingCompanyIdx(null);
    setEditingCompanyDraft('');
    setCompanyEditError('');
  };

  const formLoaded = parseNonNegInt(loadedStr);
  const formDelivered = parseNonNegInt(deliveredStr);
  const formFailed = parseNonNegInt(failedStr);
  const formRate = parseDecimalInput(rateStr);
  const formBonusValue = parseDecimalInput(bonusValueStr);
  const formBaseAmount = Math.round(formDelivered * formRate * 100) / 100;
  const formBonusAmount = hasBonus
    ? bonusType === 'per_package'
      ? Math.round(formDelivered * formBonusValue * 100) / 100
      : Math.round(formBonusValue * 100) / 100
    : 0;
  const formTotalAmount = Math.round((formBaseAmount + formBonusAmount) * 100) / 100;
  const formDenominator = formLoaded > 0 ? formLoaded : formDelivered + formFailed;
  const formSuccessPct = formDenominator > 0 ? Math.min(100, (formDelivered / formDenominator) * 100) : 0;

  const handleLoadedChange = (raw: string) => {
    const clean = raw.replace(/[^\d]/g, '');
    setLoadedStr(clean);
    const nextLoaded = clean ? parseInt(clean, 10) : 0;
    if (clean !== '' && deliveredStr !== '') {
      const currDeliv = parseInt(deliveredStr, 10) || 0;
      if (nextLoaded >= currDeliv) {
        setFailedStr(String(nextLoaded - currDeliv));
      }
    }
  };

  const handleDeliveredChange = (raw: string) => {
    const clean = raw.replace(/[^\d]/g, '');
    setDeliveredStr(clean);
    const nextDeliv = clean ? parseInt(clean, 10) : 0;
    if (loadedStr !== '') {
      const currLoaded = parseInt(loadedStr, 10) || 0;
      if (currLoaded >= nextDeliv) {
        setFailedStr(String(currLoaded - nextDeliv));
      } else {
        setFailedStr('0');
      }
    }
  };

  const handleFailedChange = (raw: string) => {
    const clean = raw.replace(/[^\d]/g, '');
    setFailedStr(clean);
    const nextFailed = clean ? parseInt(clean, 10) : 0;
    if (loadedStr !== '') {
      const currLoaded = parseInt(loadedStr, 10) || 0;
      if (currLoaded >= nextFailed) {
        setDeliveredStr(String(currLoaded - nextFailed));
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formDate) {
      setFormError('Selecione a data da rota.');
      return;
    }
    if (formLoaded === 0 && formDelivered === 0 && formFailed === 0) {
      setFormError('Informe a quantidade de pacotes carregados ou entregues.');
      return;
    }
    if (formLoaded > 0 && formDelivered > formLoaded) {
      setFormError('Pacotes entregues não podem ultrapassar o total de pacotes carregados.');
      return;
    }

    const existing = editingId ? routes.find(r => r.id === editingId) : undefined;
    const nowIso = new Date().toISOString();
    const resolvedLoaded = formLoaded > 0 ? formLoaded : formDelivered + formFailed;
    const parsedKm = Math.max(0, Math.round(parseDecimalInput(routeKmStr) * 100) / 100);

    const payload: PackageRouteEntry = {
      id: editingId || `pkg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      date: formDate,
      routeName: formRouteName.trim() || 'Rota Flex',
      loadedPackages: resolvedLoaded,
      deliveredPackages: formDelivered,
      failedPackages: formFailed,
      ratePerPackage: Math.round(formRate * 100) / 100,
      hasBonus: hasBonus && formBonusAmount > 0,
      bonusType,
      bonusValue: hasBonus ? Math.round(formBonusValue * 100) / 100 : 0,
      bonusAmount: formBonusAmount,
      bonusReason: hasBonus ? bonusReason.trim() || undefined : undefined,
      baseAmount: formBaseAmount,
      totalAmount: formTotalAmount,
      routeKm: parsedKm > 0 ? parsedKm : undefined,
      notes: notes.trim() || undefined,
      linkedEntryId: syncToDashboard ? linkedEntryId : undefined,
      createdAt: existing?.createdAt || nowIso,
      updatedAt: nowIso,
    };

    try {
      localStorage.setItem('mochilinha_pkg_sync_dash', String(syncToDashboard));
    } catch {
      // ignore storage errors
    }

    await onSaveRoute(payload, {
      syncToDashboard,
      routeKm: parsedKm,
    });

    onSaved?.(formDate);
    onClose();
  };

  const resolvedBaseOdometer =
    currentOdometer !== undefined && Number.isFinite(currentOdometer)
      ? editingId && initialItem?.linkedEntryId && Number(initialItem?.routeKm) > 0
        ? Math.max(0, currentOdometer - Number(initialItem.routeKm))
        : currentOdometer
      : undefined;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={e => e.stopPropagation()}
        className={`w-full max-w-xl rounded-t-3xl sm:rounded-3xl p-4 sm:p-6 max-h-[92vh] overflow-y-auto ${modalSurface}`}
        style={{ paddingBottom: 'calc(5rem + env(safe-area-inset-bottom, 0px))' }}
      >
        <div className={`flex items-center justify-between gap-3 pb-3 border-b ${dividerBorder}`}>
          <div className="flex items-center gap-2">
            <Package className="w-5 h-5 text-[#FF6A1A]" />
            <h2 className="text-base sm:text-lg font-black">
              {editingId ? 'Editar Entrega Flex' : 'Entregas Flex'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className={`min-h-[40px] min-w-[40px] rounded-xl border flex items-center justify-center cursor-pointer ${dividerBorder}`}
            aria-label="Fechar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4 mt-4">
          {formError && (
            <div className="p-3 rounded-xl border border-rose-500/40 bg-rose-500/10 text-rose-400 text-xs font-semibold">
              {formError}
            </div>
          )}

          {/* Data + Rota */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={`block text-xs font-bold mb-1.5 ${mutedText}`}>Data da Rota</label>
              <input
                type="date"
                value={formDate}
                onChange={e => setFormDate(e.target.value)}
                required
                className={`w-full min-h-[44px] px-3 py-2.5 rounded-xl text-sm outline-none ${inputSurface}`}
              />
            </div>

            <div>
              <label className={`block text-xs font-bold mb-1.5 ${mutedText}`}>Rota / Empresa</label>
              <input
                type="text"
                value={formRouteName}
                onChange={e => setFormRouteName(e.target.value)}
                placeholder="Ex: Shopee, Mercado Livre, Flex..."
                className={`w-full min-h-[44px] px-3 py-2.5 rounded-xl text-sm outline-none ${inputSurface}`}
              />
            </div>
          </div>

          {/* Quick route preset buttons + Editar empresas */}
          <div className="flex flex-col gap-2 -mt-1">
            <div className="flex items-center justify-between gap-2">
              <span className={`text-[11px] font-bold uppercase tracking-wider ${mutedText}`}>
                Empresas rápidas
              </span>
              <button
                type="button"
                onClick={() => {
                  setIsEditingCompanies(prev => !prev);
                  setCompanyEditError('');
                  setEditingCompanyIdx(null);
                }}
                className={`min-h-[34px] px-2.5 py-1 rounded-lg border text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
                  isEditingCompanies
                    ? 'border-[#FF6A1A] text-[#FF6A1A] bg-[#FF6A1A]/10'
                    : `${dividerBorder} ${mutedText} hover:border-[#FF6A1A]/60`
                }`}
              >
                {isEditingCompanies ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#FF6A1A]" />
                    <span>Concluir</span>
                  </>
                ) : (
                  <>
                    <Edit3 className="w-3.5 h-3.5 text-[#FF6A1A]" />
                    <span>Editar empresas</span>
                  </>
                )}
              </button>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              {localPresets.map(preset => {
                const selected = formRouteName.trim().toLowerCase() === preset.toLowerCase();
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setFormRouteName(preset)}
                    className={`min-h-[36px] px-3 py-1.5 rounded-lg border text-xs font-bold cursor-pointer transition-colors whitespace-nowrap ${
                      selected
                        ? 'border-[#FF6A1A] text-[#FF6A1A] bg-[#FF6A1A]/10'
                        : `${dividerBorder} ${mutedText} hover:border-[#FF6A1A]/50`
                    }`}
                  >
                    {preset}
                  </button>
                );
              })}
            </div>

            {isEditingCompanies && (
              <div className={`rounded-2xl p-3.5 border ${dividerBorder} flex flex-col gap-3 mt-0.5`}>
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-xs font-black">Gerenciar empresas da lista</span>
                  <button
                    type="button"
                    onClick={handleRestoreDefaultCompanies}
                    className={`min-h-[32px] px-2.5 py-1 rounded-lg border text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap ${dividerBorder} ${mutedText} hover:border-[#FF6A1A]/50`}
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Restaurar padrão</span>
                  </button>
                </div>

                {companyEditError && (
                  <div className="text-[11px] font-semibold text-rose-400">{companyEditError}</div>
                )}

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={newCompanyInput}
                    onChange={e => setNewCompanyInput(e.target.value)}
                    onKeyDown={e => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddCompanyPreset();
                      }
                    }}
                    placeholder="Nova empresa (ex: Jadlog, Total Express)..."
                    className={`flex-1 min-h-[40px] px-3 py-1.5 rounded-xl text-xs outline-none ${inputSurface}`}
                  />
                  <button
                    type="button"
                    onClick={handleAddCompanyPreset}
                    className="min-h-[40px] px-3 py-1.5 rounded-xl bg-[#FF6A1A] hover:bg-[#e85b10] text-white text-xs font-black flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Adicionar</span>
                  </button>
                </div>

                <div className="flex flex-col gap-1.5 max-h-48 overflow-y-auto pr-0.5">
                  {localPresets.map((preset, idx) => {
                    const isRowEditing = editingCompanyIdx === idx;
                    return (
                      <div
                        key={`${preset}-${idx}`}
                        className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl border ${dividerBorder}`}
                      >
                        {isRowEditing ? (
                          <input
                            type="text"
                            value={editingCompanyDraft}
                            onChange={e => setEditingCompanyDraft(e.target.value)}
                            onKeyDown={e => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleSaveRenameCompany(idx);
                              } else if (e.key === 'Escape') {
                                setEditingCompanyIdx(null);
                                setEditingCompanyDraft('');
                              }
                            }}
                            autoFocus
                            className={`flex-1 min-h-[36px] px-2.5 py-1 rounded-lg text-xs outline-none ${inputSurface}`}
                          />
                        ) : (
                          <span className="text-xs font-bold truncate flex-1">{preset}</span>
                        )}

                        <div className="flex items-center gap-1 shrink-0">
                          {isRowEditing ? (
                            <>
                              <button
                                type="button"
                                onClick={() => handleSaveRenameCompany(idx)}
                                aria-label="Salvar nome da empresa"
                                className="min-h-[34px] min-w-[34px] rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white flex items-center justify-center cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingCompanyIdx(null);
                                  setEditingCompanyDraft('');
                                  setCompanyEditError('');
                                }}
                                aria-label="Cancelar edição"
                                className={`min-h-[34px] min-w-[34px] rounded-lg border flex items-center justify-center cursor-pointer ${dividerBorder}`}
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => handleStartRenameCompany(idx)}
                                aria-label={`Renomear ${preset}`}
                                className={`min-h-[34px] min-w-[34px] rounded-lg border flex items-center justify-center cursor-pointer ${dividerBorder} hover:border-[#FF6A1A]`}
                              >
                                <Edit3 className="w-3.5 h-3.5 text-[#FF6A1A]" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteCompanyPreset(idx)}
                                aria-label={`Remover ${preset}`}
                                className={`min-h-[34px] min-w-[34px] rounded-lg border flex items-center justify-center cursor-pointer ${dividerBorder} text-rose-400 hover:border-rose-500/60`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Pacotes Carregados / Entregues / Sem Sucesso */}
          <div className={`rounded-2xl p-3.5 sm:p-4 border ${dividerBorder} flex flex-col gap-3`}>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-black uppercase tracking-wider">Contagem de Pacotes</span>
              <span className="text-xs font-bold tabular-nums text-emerald-400">
                Aproveitamento: {formSuccessPct.toFixed(1)}%
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className={`block text-[11px] font-bold mb-1 ${mutedText}`}>Carregados</label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={loadedStr}
                  onChange={e => handleLoadedChange(e.target.value)}
                  placeholder="100"
                  className={`w-full min-h-[44px] px-3 py-2 rounded-xl text-base font-black tabular-nums outline-none ${inputSurface}`}
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold mb-1 text-emerald-400">Entregues</label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={deliveredStr}
                  onChange={e => handleDeliveredChange(e.target.value)}
                  placeholder="90"
                  className={`w-full min-h-[44px] px-3 py-2 rounded-xl text-base font-black tabular-nums outline-none ${inputSurface}`}
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold mb-1 text-rose-400">Sem Sucesso</label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={failedStr}
                  onChange={e => handleFailedChange(e.target.value)}
                  placeholder="10"
                  className={`w-full min-h-[44px] px-3 py-2 rounded-xl text-base font-black tabular-nums outline-none ${inputSurface}`}
                />
              </div>
            </div>
          </div>

          {/* Valor por pacote */}
          <div className={`rounded-2xl p-3.5 sm:p-4 border ${dividerBorder} flex flex-col gap-2.5`}>
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-black uppercase tracking-wider">Valor Ganho por Pacote (R$)</label>
              <span className="text-xs font-bold tabular-nums text-[#FF6A1A]">
                Base: {fmtMoney(formBaseAmount)}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <span className={`absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold ${mutedText}`}>
                  R$
                </span>
                <input
                  type="text"
                  inputMode="decimal"
                  value={rateStr}
                  onChange={e => setRateStr(e.target.value)}
                  placeholder="2,50"
                  className={`w-full min-h-[44px] pl-9 pr-3 py-2 rounded-xl text-base font-black tabular-nums outline-none ${inputSurface}`}
                />
              </div>
            </div>

            {recentRates.length > 0 && (
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className={`text-[11px] font-semibold ${mutedText}`}>Valores recentes:</span>
                {recentRates.map(rate => (
                  <button
                    key={rate}
                    type="button"
                    onClick={() => setRateStr(String(rate))}
                    className={`px-2.5 py-1 rounded-lg border text-xs font-bold tabular-nums cursor-pointer ${
                      Math.abs(formRate - rate) < 0.001
                        ? 'border-[#FF6A1A] text-[#FF6A1A] bg-[#FF6A1A]/10'
                        : `${dividerBorder} ${mutedText} hover:border-[#FF6A1A]/50`
                    }`}
                  >
                    {fmtMoney(rate)}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Modo Bônus na Rota */}
          <div className={`rounded-2xl p-3.5 sm:p-4 border ${hasBonus ? 'border-amber-500/50' : dividerBorder} flex flex-col gap-3`}>
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Gift className={`w-4 h-4 shrink-0 ${hasBonus ? 'text-amber-400' : mutedText}`} />
                <div>
                  <div className="text-xs font-black uppercase tracking-wider">Modo Bônus na Rota</div>
                  <div className={`text-[11px] ${mutedText}`}>
                    Adicione bônus fixo ou extra por pacote entregue hoje
                  </div>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={hasBonus}
                onClick={() => setHasBonus(prev => !prev)}
                className={`w-12 h-7 rounded-full transition-colors p-1 cursor-pointer shrink-0 ${
                  hasBonus ? 'bg-amber-500' : isDark ? 'bg-neutral-800' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                    hasBonus ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            {hasBonus && (
              <div className={`flex flex-col gap-3 pt-2 border-t ${dividerBorder}`}>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setBonusType('fixed')}
                    className={`min-h-[42px] px-3 py-2 rounded-xl border text-xs font-bold cursor-pointer whitespace-nowrap transition-colors ${
                      bonusType === 'fixed'
                        ? 'border-amber-500 text-amber-400 bg-amber-500/10'
                        : `${dividerBorder} ${mutedText}`
                    }`}
                  >
                    Valor Fixo na Rota (R$)
                  </button>
                  <button
                    type="button"
                    onClick={() => setBonusType('per_package')}
                    className={`min-h-[42px] px-3 py-2 rounded-xl border text-xs font-bold cursor-pointer whitespace-nowrap transition-colors ${
                      bonusType === 'per_package'
                        ? 'border-amber-500 text-amber-400 bg-amber-500/10'
                        : `${dividerBorder} ${mutedText}`
                    }`}
                  >
                    Extra por Pacote (+R$/pct)
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className={`block text-xs font-bold mb-1 ${mutedText}`}>
                      {bonusType === 'fixed' ? 'Valor do Bônus (R$)' : 'Bônus por Pacote (R$)'}
                    </label>
                    <div className="relative">
                      <span className={`absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold ${mutedText}`}>
                        R$
                      </span>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={bonusValueStr}
                        onChange={e => setBonusValueStr(e.target.value)}
                        placeholder={bonusType === 'fixed' ? '40,00' : '0,50'}
                        className={`w-full min-h-[44px] pl-9 pr-3 py-2 rounded-xl text-sm font-black tabular-nums outline-none ${inputSurface}`}
                      />
                    </div>
                  </div>

                  <div>
                    <label className={`block text-xs font-bold mb-1 ${mutedText}`}>Motivo do Bônus (opcional)</label>
                    <input
                      type="text"
                      value={bonusReason}
                      onChange={e => setBonusReason(e.target.value)}
                      placeholder="Ex: Chuva, Meta batida..."
                      className={`w-full min-h-[44px] px-3 py-2 rounded-xl text-sm outline-none ${inputSurface}`}
                    />
                  </div>
                </div>

                <div className="flex items-center gap-1.5 flex-wrap">
                  {BONUS_REASON_PRESETS.map(reason => (
                    <button
                      key={reason}
                      type="button"
                      onClick={() => setBonusReason(reason)}
                      className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer whitespace-nowrap ${
                        bonusReason.trim().toLowerCase() === reason.toLowerCase()
                          ? 'border-amber-500 text-amber-400 bg-amber-500/10'
                          : `${dividerBorder} ${mutedText}`
                      }`}
                    >
                      {reason}
                    </button>
                  ))}
                </div>

                <div className="text-xs font-bold text-amber-400 tabular-nums">
                  Total do Bônus: {fmtMoney(formBonusAmount)}
                  {bonusType === 'per_package' && formDelivered > 0
                    ? ` (${formDelivered} entregues × ${fmtMoney(formBonusValue)})`
                    : ''}
                </div>
              </div>
            )}
          </div>

          {/* KM Rodados no Dia + Calculadora pelo Odômetro */}
          <div className={`rounded-2xl p-3.5 sm:p-4 border ${dividerBorder} flex flex-col gap-2`}>
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-black uppercase tracking-wider">
                KM Rodados no Dia
              </label>
              <button
                type="button"
                onClick={() => setShowKmCalcModal(true)}
                className="text-[11px] font-bold text-[#FF6A1A] hover:underline flex items-center gap-1 cursor-pointer shrink-0"
                title="Abrir calculadora com odômetro da moto"
              >
                <Calculator className="w-3.5 h-3.5" />
                <span>Calcular pelo Odômetro</span>
              </button>
            </div>
            <div className="flex items-stretch gap-2 min-w-0">
              <input
                type="number"
                step="0.1"
                min="0"
                value={routeKmStr}
                onChange={e => setRouteKmStr(e.target.value)}
                placeholder="Ex: 65"
                className={`flex-1 min-w-0 w-full min-h-[44px] px-3 py-2 rounded-xl text-sm font-bold tabular-nums outline-none ${inputSurface}`}
              />
              <button
                type="button"
                onClick={() => setShowKmCalcModal(true)}
                className={`px-3 rounded-xl border ${dividerBorder} hover:border-[#FF6A1A] hover:bg-[#FF6A1A]/10 text-[#FF6A1A] cursor-pointer transition-colors shrink-0 flex items-center justify-center gap-1.5`}
                title="Calcular KM Rodados pelo Odômetro"
                aria-label="Calcular KM Rodados pelo Odômetro"
              >
                <Calculator className="w-4 h-4" />
                <span className="text-xs font-black hidden sm:inline">Calc / Odômetro</span>
              </button>
            </div>
            {resolvedBaseOdometer !== undefined && (
              <div className={`text-[11px] font-semibold tabular-nums ${mutedText}`}>
                Odômetro atual da moto: <strong>{Math.round(resolvedBaseOdometer).toLocaleString('pt-BR')} km</strong> · Toque na calculadora para digitar o odômetro do painel
              </div>
            )}
          </div>

          {/* Resumo Total */}
          <div className="rounded-2xl p-4 border border-[#FF6A1A]/40 flex items-center justify-between gap-3">
            <div>
              <div className={`text-xs font-bold ${mutedText}`}>Total Calculado da Rota</div>
              <div className={`text-xs mt-0.5 tabular-nums ${mutedText}`}>
                Base {fmtMoney(formBaseAmount)}
                {formBonusAmount > 0 ? ` + Bônus ${fmtMoney(formBonusAmount)}` : ''}
              </div>
            </div>
            <div className="text-2xl font-black text-[#FF6A1A] tabular-nums">
              {fmtMoney(formTotalAmount)}
            </div>
          </div>

          {/* Sincronizar com Saldo / Histórico do Painel */}
          <div className={`rounded-2xl p-3.5 border ${dividerBorder} flex flex-col gap-2.5`}>
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-bold">Lançar ganho também no Painel & Histórico</div>
                <div className={`text-[11px] ${mutedText}`}>
                  Ative se quiser que este valor entre no faturamento geral automaticamente
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={syncToDashboard}
                onClick={() => setSyncToDashboard(prev => !prev)}
                className={`w-12 h-7 rounded-full transition-colors p-1 cursor-pointer shrink-0 ${
                  syncToDashboard ? 'bg-[#FF6A1A]' : isDark ? 'bg-neutral-800' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                    syncToDashboard ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          </div>

          {/* Observações */}
          <div>
            <label className={`block text-xs font-bold mb-1.5 ${mutedText}`}>Observações (opcional)</label>
            <input
              type="text"
              value={notes}
              onChange={e => setNotes(e.target.value)}
              placeholder="Ex: Bairro, quantidade de paradas, motivo dos pacotes sem sucesso..."
              className={`w-full min-h-[44px] px-3 py-2 rounded-xl text-sm outline-none ${inputSurface}`}
            />
          </div>

          <div className="flex items-center gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className={`flex-1 min-h-[46px] px-4 py-2.5 rounded-xl border text-xs sm:text-sm font-bold cursor-pointer ${dividerBorder}`}
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="flex-[2] min-h-[46px] px-4 py-2.5 rounded-xl bg-[#FF6A1A] hover:bg-[#e85b10] text-white text-xs sm:text-sm font-black flex items-center justify-center gap-2 cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>{editingId ? 'Salvar Alterações' : 'Salvar Entrega Flex'}</span>
            </button>
          </div>
        </form>
      </div>

      <QuickCalculatorModal
        isOpen={showKmCalcModal}
        title="KM Rodados no Dia"
        initialValue={routeKmStr}
        unit="km"
        currentOdometer={resolvedBaseOdometer}
        onClose={() => setShowKmCalcModal(false)}
        onApply={val => setRouteKmStr(val)}
        isDark={isDark}
      />
    </div>
  );
};

interface FlexReportModalProps {
  isOpen: boolean;
  isDark: boolean;
  routes: PackageRouteEntry[];
  initialMonth: string;
  courierName?: string;
  bikeModel?: string;
  onClose: () => void;
}

const FlexReportModal: React.FC<FlexReportModalProps> = ({
  isOpen,
  isDark,
  routes,
  initialMonth,
  courierName,
  bikeModel,
  onClose,
}) => {
  const [reportPeriod, setReportPeriod] = useState<'weekly' | 'biweekly' | 'monthly' | 'custom'>('weekly');
  const [reportMonth, setReportMonth] = useState<string>(() => initialMonth || getLocalCurrentMonthYm());
  const [weekStartYmd, setWeekStartYmd] = useState<string>(() => getMondayOfWeekYmd(getLocalTodayYmd()));
  const [fortnight, setFortnight] = useState<{ ym: string; half: 1 | 2 }>(() => getCurrentFortnight());
  const [customStartYmd, setCustomStartYmd] = useState<string>(() => `${getLocalCurrentMonthYm()}-01`);
  const [customEndYmd, setCustomEndYmd] = useState<string>(() => getLocalTodayYmd());
  const [companyFilter, setCompanyFilter] = useState<string>('all');
  const [paymentInfo, setPaymentInfo] = useState<string>(() => {
    try {
      return localStorage.getItem('mochilinha_flex_payment_info') || '';
    } catch {
      return '';
    }
  });
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [isPrinting, setIsPrinting] = useState<boolean>(false);

  useEffect(() => {
    if (!isOpen) return;
    setFeedbackMsg(null);
    const activeYm = initialMonth || getLocalCurrentMonthYm();
    setReportMonth(activeYm);
    const todayYmd = getLocalTodayYmd();
    setWeekStartYmd(getMondayOfWeekYmd(todayYmd));
    if (activeYm === getLocalCurrentMonthYm()) {
      setFortnight(getCurrentFortnight());
      setCustomStartYmd(`${activeYm}-01`);
      setCustomEndYmd(todayYmd);
    } else {
      setFortnight({ ym: activeYm, half: 1 });
      setCustomStartYmd(`${activeYm}-01`);
      setCustomEndYmd(`${activeYm}-${String(getLastDayOfMonth(activeYm)).padStart(2, '0')}`);
    }
  }, [isOpen, initialMonth]);

  const weekEndYmd = useMemo(() => addDaysYmd(weekStartYmd, 6), [weekStartYmd]);
  const fortnightBounds = useMemo(
    () => getFortnightBounds(fortnight.ym, fortnight.half),
    [fortnight]
  );
  const normalizedCustomRange = useMemo(() => {
    const start = customStartYmd || getLocalTodayYmd();
    const end = customEndYmd || start;
    return start <= end ? { start, end } : { start: end, end: start };
  }, [customStartYmd, customEndYmd]);

  const currentWeekStart = useMemo(() => getMondayOfWeekYmd(getLocalTodayYmd()), []);
  const currentFortnight = useMemo(() => getCurrentFortnight(), []);
  const currentMonthYm = useMemo(() => getLocalCurrentMonthYm(), []);

  const availableCompanies = useMemo(() => {
    const names = new Set<string>();
    for (const r of routes) {
      if (r.routeName?.trim()) names.add(r.routeName.trim());
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [routes]);

  const reportRoutes = useMemo(() => {
    return [...routes]
      .filter(r => {
        const d = String(r.date || '').slice(0, 10);
        if (!d) return false;
        if (reportPeriod === 'weekly') {
          if (d < weekStartYmd || d > weekEndYmd) return false;
        } else if (reportPeriod === 'biweekly') {
          if (d < fortnightBounds.start || d > fortnightBounds.end) return false;
        } else if (reportPeriod === 'monthly') {
          if (!d.startsWith(reportMonth)) return false;
        } else {
          if (d < normalizedCustomRange.start || d > normalizedCustomRange.end) return false;
        }
        if (companyFilter !== 'all' && (r.routeName || '').trim() !== companyFilter) {
          return false;
        }
        return true;
      })
      .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt));
  }, [
    routes,
    reportPeriod,
    weekStartYmd,
    weekEndYmd,
    fortnightBounds,
    reportMonth,
    normalizedCustomRange,
    companyFilter,
  ]);

  const reportStats = useMemo(() => {
    let loaded = 0;
    let delivered = 0;
    let failed = 0;
    let baseTotal = 0;
    let bonusTotal = 0;
    let grandTotal = 0;

    for (const r of reportRoutes) {
      loaded += Number(r.loadedPackages) || 0;
      delivered += Number(r.deliveredPackages) || 0;
      failed += Number(r.failedPackages) || 0;
      baseTotal += Number(r.baseAmount) || 0;
      bonusTotal += Number(r.bonusAmount) || 0;
      grandTotal += Number(r.totalAmount) || 0;
    }

    const denom = loaded > 0 ? loaded : delivered + failed;
    const successRate = denom > 0 ? (delivered / denom) * 100 : 0;

    return {
      routeCount: reportRoutes.length,
      loaded,
      delivered,
      failed,
      baseTotal,
      bonusTotal,
      grandTotal,
      denom,
      successRate,
    };
  }, [reportRoutes]);

  const periodTitle = useMemo(() => {
    if (reportPeriod === 'weekly') {
      return `Semanal (${formatShortBr(weekStartYmd)} a ${formatFullBr(weekEndYmd)})`;
    }
    if (reportPeriod === 'biweekly') {
      return `${fortnight.half}ª Quinzena (${formatShortBr(fortnightBounds.start)} a ${formatFullBr(fortnightBounds.end)})`;
    }
    if (reportPeriod === 'monthly') {
      return `Mensal (${formatMonthLabel(reportMonth)})`;
    }
    return `Personalizado (${formatFullBr(normalizedCustomRange.start)} a ${formatFullBr(normalizedCustomRange.end)})`;
  }, [
    reportPeriod,
    weekStartYmd,
    weekEndYmd,
    fortnight.half,
    fortnightBounds,
    reportMonth,
    normalizedCustomRange,
  ]);

  const shareText = useMemo(() => {
    const companyScope = companyFilter === 'all' ? 'Todas as empresas' : companyFilter;
    const emittedAt = `${new Date().toLocaleDateString('pt-BR')} às ${new Date().toLocaleTimeString('pt-BR', {
      hour: '2-digit',
      minute: '2-digit',
    })}`;

    const lines: string[] = [
      '📦 *RELATÓRIO DE ENTREGAS FLEX — PRESTAÇÃO DE CONTAS*',
      `📅 *Período:* ${periodTitle}`,
      `🏢 *Empresa / Rota:* ${companyScope}`,
      `🛵 *Entregador:* ${courierName || 'Entregador Flex'}${bikeModel ? ` (${bikeModel})` : ''}`,
      '',
      '*RESUMO PARA PAGAMENTO:*',
      `✅ *Total de entregas feitas:* ${reportStats.delivered.toLocaleString('pt-BR')} pacotes`,
      `💰 *Total de ganhos acumulados:* ${fmtMoney(reportStats.grandTotal)}${
        reportStats.bonusTotal > 0
          ? ` (Base ${fmtMoney(reportStats.baseTotal)} + Bônus ${fmtMoney(reportStats.bonusTotal)})`
          : ''
      }`,
      `❌ *Total de pacotes não entregues:* ${reportStats.failed.toLocaleString('pt-BR')} pacotes`,
      `📊 *Taxa de sucesso:* ${reportStats.successRate.toFixed(1)}% (${reportStats.delivered.toLocaleString('pt-BR')} de ${(
        reportStats.denom || reportStats.delivered
      ).toLocaleString('pt-BR')} carregados)`,
      '',
      `*DETALHAMENTO DAS ROTAS (${reportStats.routeCount} ${reportStats.routeCount === 1 ? 'registro' : 'registros'}):*`,
    ];

    if (reportRoutes.length === 0) {
      lines.push('• Nenhuma entrega registrada neste período.');
    } else {
      for (const r of reportRoutes) {
        const l = Number(r.loadedPackages) || 0;
        const d = Number(r.deliveredPackages) || 0;
        const f = Number(r.failedPackages) || 0;
        const den = l > 0 ? l : d + f;
        const pct = den > 0 ? (d / den) * 100 : 0;
        const bonusTxt = r.hasBonus && r.bonusAmount > 0 ? ` + Bônus ${fmtMoney(r.bonusAmount)}` : '';
        lines.push(
          `• ${formatDatePt(r.date)} · ${r.routeName}: ${d} entregues, ${f} não entr. (${pct.toFixed(
            1
          )}%) — ${fmtMoney(r.totalAmount)}${bonusTxt}`
        );
      }
    }

    if (paymentInfo.trim()) {
      lines.push('');
      lines.push(`💳 *Dados para pagamento (PIX):* ${paymentInfo.trim()}`);
    }

    lines.push('');
    lines.push(`_Emitido em ${emittedAt} pelo app Mochilinha_`);
    return lines.join('\n');
  }, [periodTitle, companyFilter, courierName, bikeModel, reportStats, reportRoutes, paymentInfo]);

  if (!isOpen) return null;

  const modalSurface = isDark
    ? 'bg-black border border-neutral-800 text-slate-100 shadow-2xl'
    : 'bg-white border border-slate-200 text-slate-900 shadow-2xl';
  const mutedText = isDark ? 'text-slate-400' : 'text-slate-600';
  const dividerBorder = isDark ? 'border-neutral-800' : 'border-slate-200';
  const inputSurface = isDark
    ? 'bg-black border border-neutral-800 text-white focus:border-[#FF6A1A]'
    : 'bg-white border border-slate-300 text-slate-900 focus:border-[#FF6A1A]';

  const showToast = (msg: string) => {
    setFeedbackMsg(msg);
    setTimeout(() => {
      setFeedbackMsg(prev => (prev === msg ? null : prev));
    }, 4500);
  };

  const handlePaymentInfoChange = (val: string) => {
    setPaymentInfo(val);
    try {
      localStorage.setItem('mochilinha_flex_payment_info', val);
    } catch {
      // ignore storage errors
    }
  };

  const handleCopyText = async () => {
    try {
      await navigator.clipboard.writeText(shareText);
      showToast('Relatório copiado! Cole no WhatsApp ou e-mail para receber seu pagamento.');
    } catch {
      showToast('Não foi possível copiar automaticamente neste dispositivo.');
    }
  };

  const handleNativeShare = async () => {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `Relatório Flex - ${periodTitle}`,
          text: shareText,
        });
        showToast('Relatório compartilhado com sucesso!');
        return;
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') return;
      }
    }
    await handleCopyText();
  };

  const handleDownloadHtmlReport = () => {
    const companyScope = companyFilter === 'all' ? 'Todas as empresas' : companyFilter;
    const rowsHtml = reportRoutes
      .map(r => {
        const l = Number(r.loadedPackages) || 0;
        const d = Number(r.deliveredPackages) || 0;
        const f = Number(r.failedPackages) || 0;
        const den = l > 0 ? l : d + f;
        const pct = den > 0 ? (d / den) * 100 : 0;
        return `<tr>
          <td>${escapeHtml(formatDatePt(r.date))}</td>
          <td><strong>${escapeHtml(r.routeName)}</strong></td>
          <td class="num">${l.toLocaleString('pt-BR')}</td>
          <td class="num ok">${d.toLocaleString('pt-BR')}</td>
          <td class="num fail">${f.toLocaleString('pt-BR')}</td>
          <td class="num"><strong>${pct.toFixed(1)}%</strong></td>
          <td class="num">${r.bonusAmount > 0 ? escapeHtml(fmtMoney(r.bonusAmount)) : '—'}</td>
          <td class="num total"><strong>${escapeHtml(fmtMoney(r.totalAmount))}</strong></td>
        </tr>`;
      })
      .join('');

    const htmlDoc = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Relatório Flex - ${escapeHtml(periodTitle)}</title>
  <style>
    @page { size: A4 portrait; margin: 14mm 12mm; }
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; color: #0f172a; background: #fff; margin: 0; padding: 24px; font-size: 13px; line-height: 1.45; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #FF6A1A; padding-bottom: 12px; margin-bottom: 16px; gap: 16px; }
    .brand { font-size: 20px; font-weight: 900; color: #FF6A1A; }
    .title { font-size: 16px; font-weight: 800; margin: 4px 0 2px; }
    .sub { font-size: 12px; color: #475569; }
    .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin: 16px 0; }
    .card { border: 1px solid #cbd5e1; border-radius: 10px; padding: 12px; background: #f8fafc; }
    .card-label { font-size: 10px; font-weight: 700; text-transform: uppercase; color: #64748b; }
    .card-val { font-size: 18px; font-weight: 900; margin-top: 4px; font-variant-numeric: tabular-nums; }
    .ok { color: #059669; }
    .fail { color: #e11d48; }
    .total { color: #ea580c; }
    table { width: 100%; border-collapse: collapse; margin-top: 12px; font-size: 12px; }
    th { text-align: left; padding: 8px 6px; border-bottom: 2px solid #cbd5e1; font-size: 10px; text-transform: uppercase; color: #475569; }
    td { padding: 8px 6px; border-bottom: 1px solid #e2e8f0; }
    .num { text-align: right; font-variant-numeric: tabular-nums; }
    .pix-box { margin-top: 16px; padding: 10px 14px; border: 1px solid #fdba74; background: #fff7ed; border-radius: 8px; font-size: 12px; }
    .footer { margin-top: 20px; padding-top: 12px; border-top: 1px solid #cbd5e1; font-size: 11px; color: #64748b; display: flex; justify-content: space-between; }
    @media print { .print-bar { display: none !important; } body { padding: 0; } }
    .print-bar { margin-bottom: 16px; padding: 10px 14px; background: #fff7ed; border: 1px solid #fdba74; border-radius: 8px; display: flex; justify-content: space-between; align-items: center; }
    .btn { background: #FF6A1A; color: #fff; border: none; padding: 8px 14px; border-radius: 6px; font-weight: 800; cursor: pointer; }
  </style>
</head>
<body>
  <div class="print-bar">
    <span>Comprovante de Entregas Flex pronto para envio ou salvamento em PDF.</span>
    <button class="btn" onclick="window.print()">Imprimir / Salvar PDF</button>
  </div>
  <div class="header">
    <div>
      <div class="brand">Mochilinha · Flex</div>
      <div class="title">RELATÓRIO DE ENTREGAS PARA PAGAMENTO</div>
      <div class="sub">Período: <strong>${escapeHtml(periodTitle)}</strong> · Empresa: <strong>${escapeHtml(companyScope)}</strong></div>
    </div>
    <div style="text-align:right; font-size:12px; color:#475569;">
      <div><strong>Entregador:</strong> ${escapeHtml(courierName || 'Entregador Flex')}</div>
      ${bikeModel ? `<div><strong>Veículo:</strong> ${escapeHtml(bikeModel)}</div>` : ''}
      <div><strong>Emissão:</strong> ${new Date().toLocaleDateString('pt-BR')}</div>
    </div>
  </div>
  <div class="grid">
    <div class="card"><div class="card-label">Entregas Feitas</div><div class="card-val ok">${reportStats.delivered.toLocaleString('pt-BR')}</div><div class="sub">${reportStats.loaded.toLocaleString('pt-BR')} carregados</div></div>
    <div class="card"><div class="card-label">Ganhos Acumulados</div><div class="card-val total">${escapeHtml(fmtMoney(reportStats.grandTotal))}</div><div class="sub">Base ${escapeHtml(fmtMoney(reportStats.baseTotal))}${reportStats.bonusTotal > 0 ? ` + Bônus ${escapeHtml(fmtMoney(reportStats.bonusTotal))}` : ''}</div></div>
    <div class="card"><div class="card-label">Não Entregues</div><div class="card-val fail">${reportStats.failed.toLocaleString('pt-BR')}</div><div class="sub">Devoluções / insucesso</div></div>
    <div class="card"><div class="card-label">Taxa de Sucesso</div><div class="card-val">${reportStats.successRate.toFixed(1)}%</div><div class="sub">${reportStats.routeCount} rotas no período</div></div>
  </div>
  ${
    reportRoutes.length === 0
      ? '<p style="color:#64748b;">Nenhuma entrega registrada neste período.</p>'
      : `<table>
    <thead>
      <tr>
        <th>Data</th>
        <th>Empresa / Rota</th>
        <th class="num">Carreg.</th>
        <th class="num">Entregues</th>
        <th class="num">Não Entr.</th>
        <th class="num">Taxa</th>
        <th class="num">Bônus</th>
        <th class="num">Total (R$)</th>
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
    <tfoot>
      <tr style="border-top:2px solid #cbd5e1; font-weight:800;">
        <td colspan="2">Total do Período</td>
        <td class="num">${reportStats.loaded.toLocaleString('pt-BR')}</td>
        <td class="num ok">${reportStats.delivered.toLocaleString('pt-BR')}</td>
        <td class="num fail">${reportStats.failed.toLocaleString('pt-BR')}</td>
        <td class="num">${reportStats.successRate.toFixed(1)}%</td>
        <td class="num">${escapeHtml(fmtMoney(reportStats.bonusTotal))}</td>
        <td class="num total">${escapeHtml(fmtMoney(reportStats.grandTotal))}</td>
      </tr>
    </tfoot>
  </table>`
  }
  ${paymentInfo.trim() ? `<div class="pix-box"><strong>Dados para Pagamento / PIX:</strong> ${escapeHtml(paymentInfo.trim())}</div>` : ''}
  <div class="footer">
    <span>Relatório gerado pelo app Mochilinha</span>
    <span>Emitido em ${new Date().toLocaleDateString('pt-BR')} às ${new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</span>
  </div>
</body>
</html>`;

    const blob = new Blob([htmlDoc], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const fileTag =
      reportPeriod === 'weekly'
        ? `semana_${weekStartYmd}`
        : reportPeriod === 'biweekly'
        ? `quinzena_${fortnight.ym}_q${fortnight.half}`
        : reportPeriod === 'monthly'
        ? `mes_${reportMonth}`
        : `periodo_${normalizedCustomRange.start}_a_${normalizedCustomRange.end}`;
    link.download = `Relatorio_Flex_${fileTag}.html`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast('Arquivo do relatório baixado! Você pode enviá-lo ou salvar como PDF.');
  };

  const handlePrintPdf = () => {
    setIsPrinting(true);
    setTimeout(() => {
      try {
        window.focus();
        window.print();
        showToast('Selecione "Salvar como PDF" na janela de impressão para gerar o arquivo.');
      } catch {
        showToast('Use o botão "Baixar Comprovante" para salvar o arquivo no dispositivo.');
      } finally {
        setTimeout(() => setIsPrinting(false), 600);
      }
    }, 120);
  };

  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(shareText)}`;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 flex-modal-overlay"
      onClick={onClose}
    >
      <div
        onClick={e => e.stopPropagation()}
        className={`w-full max-w-2xl rounded-t-3xl sm:rounded-3xl p-4 sm:p-6 max-h-[92vh] overflow-y-auto flex flex-col gap-4 ${modalSurface} flex-modal-card`}
      >
        {/* Header (no-print) */}
        <div className={`flex items-center justify-between gap-3 pb-3 border-b no-print ${dividerBorder}`}>
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-2xl border border-[#FF6A1A]/40 flex items-center justify-center text-[#FF6A1A] shrink-0">
              <FileText className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-black truncate">Relatório de Entregas Flex</h2>
              <p className={`text-xs truncate ${mutedText}`}>
                Fechamento semanal, quinzenal, mensal ou personalizado para receber pagamentos
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar relatório"
            className={`min-h-[40px] min-w-[40px] rounded-xl border flex items-center justify-center cursor-pointer shrink-0 ${dividerBorder}`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Feedback banner */}
        {feedbackMsg && (
          <div
            className={`p-3 rounded-xl border text-xs font-bold flex items-center gap-2 no-print ${
              isDark ? 'border-emerald-500/40 text-emerald-300' : 'border-emerald-300 text-emerald-800'
            }`}
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{feedbackMsg}</span>
          </div>
        )}

        {/* Controls: Weekly / Biweekly / Monthly / Custom + Date Picker + Company + PIX (no-print) */}
        <div className={`rounded-2xl p-3.5 border flex flex-col gap-3 no-print ${dividerBorder}`}>
          {/* Segmented Period Toggle */}
          <div className={`grid grid-cols-2 sm:grid-cols-4 gap-1 p-1 rounded-xl border ${dividerBorder}`}>
            {[
              { id: 'weekly' as const, label: 'Semanal' },
              { id: 'biweekly' as const, label: 'Quinzenal' },
              { id: 'monthly' as const, label: 'Mensal' },
              { id: 'custom' as const, label: 'Personalizado' },
            ].map(tab => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setReportPeriod(tab.id)}
                className={`min-h-[38px] px-2.5 py-1.5 rounded-lg text-xs font-black cursor-pointer whitespace-nowrap transition-colors ${
                  reportPeriod === tab.id
                    ? 'bg-[#FF6A1A] text-white'
                    : `${mutedText} hover:text-[#FF6A1A]`
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Period Stepper or Custom Date Range */}
          {reportPeriod === 'custom' ? (
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className={`block text-[11px] font-bold mb-1 ${mutedText}`}>Data Inicial</label>
                <input
                  type="date"
                  value={customStartYmd}
                  onChange={e => setCustomStartYmd(e.target.value)}
                  className={`w-full min-h-[42px] px-3 py-1.5 rounded-xl text-xs font-bold outline-none ${inputSurface}`}
                />
              </div>
              <div>
                <label className={`block text-[11px] font-bold mb-1 ${mutedText}`}>Data Final</label>
                <input
                  type="date"
                  value={customEndYmd}
                  onChange={e => setCustomEndYmd(e.target.value)}
                  className={`w-full min-h-[42px] px-3 py-1.5 rounded-xl text-xs font-bold outline-none ${inputSurface}`}
                />
              </div>
            </div>
          ) : (
            <div className={`flex items-center justify-between rounded-xl p-1 border ${dividerBorder}`}>
              <button
                type="button"
                onClick={() => {
                  if (reportPeriod === 'weekly') {
                    setWeekStartYmd(prev => addDaysYmd(prev, -7));
                  } else if (reportPeriod === 'biweekly') {
                    setFortnight(prev => shiftFortnight(prev, -1));
                  } else {
                    setReportMonth(prev => shiftMonthYm(prev, -1));
                  }
                }}
                aria-label={
                  reportPeriod === 'weekly'
                    ? 'Semana anterior'
                    : reportPeriod === 'biweekly'
                    ? 'Quinzena anterior'
                    : 'Mês anterior'
                }
                className={`min-h-[38px] min-w-[38px] rounded-lg flex items-center justify-center cursor-pointer ${
                  isDark ? 'hover:bg-white/10' : 'hover:bg-slate-100'
                }`}
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <span className="px-3 text-xs font-black tabular-nums whitespace-nowrap text-center">
                {reportPeriod === 'weekly'
                  ? `${formatShortBr(weekStartYmd)} a ${formatFullBr(weekEndYmd)}`
                  : reportPeriod === 'biweekly'
                  ? `${fortnight.half}ª Quinzena · ${formatShortBr(fortnightBounds.start)} a ${formatFullBr(fortnightBounds.end)}`
                  : formatMonthLabel(reportMonth)}
              </span>

              <button
                type="button"
                onClick={() => {
                  if (reportPeriod === 'weekly') {
                    setWeekStartYmd(prev => addDaysYmd(prev, 7));
                  } else if (reportPeriod === 'biweekly') {
                    setFortnight(prev => shiftFortnight(prev, 1));
                  } else {
                    setReportMonth(prev => shiftMonthYm(prev, 1));
                  }
                }}
                aria-label={
                  reportPeriod === 'weekly'
                    ? 'Próxima semana'
                    : reportPeriod === 'biweekly'
                    ? 'Próxima quinzena'
                    : 'Próximo mês'
                }
                className={`min-h-[38px] min-w-[38px] rounded-lg flex items-center justify-center cursor-pointer ${
                  isDark ? 'hover:bg-white/10' : 'hover:bg-slate-100'
                }`}
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className={`block text-[11px] font-bold mb-1 ${mutedText}`}>Filtrar por Empresa</label>
              <select
                value={companyFilter}
                onChange={e => setCompanyFilter(e.target.value)}
                className={`w-full min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-bold outline-none cursor-pointer ${inputSurface}`}
              >
                <option value="all">Todas as empresas</option>
                {availableCompanies.map(name => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className={`block text-[11px] font-bold mb-1 ${mutedText}`}>
                Chave PIX / Dados para Pagamento (opcional)
              </label>
              <input
                type="text"
                value={paymentInfo}
                onChange={e => handlePaymentInfoChange(e.target.value)}
                placeholder="Ex: PIX 11999999999 · Banco..."
                className={`w-full min-h-[40px] px-3 py-1.5 rounded-xl text-xs outline-none ${inputSurface}`}
              />
            </div>
          </div>

          {((reportPeriod === 'weekly' && weekStartYmd !== currentWeekStart) ||
            (reportPeriod === 'biweekly' &&
              (fortnight.ym !== currentFortnight.ym || fortnight.half !== currentFortnight.half)) ||
            (reportPeriod === 'monthly' && reportMonth !== currentMonthYm)) && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => {
                  if (reportPeriod === 'weekly') setWeekStartYmd(currentWeekStart);
                  else if (reportPeriod === 'biweekly') setFortnight(currentFortnight);
                  else setReportMonth(currentMonthYm);
                }}
                className="text-xs font-bold text-[#FF6A1A] hover:underline cursor-pointer"
              >
                Voltar para{' '}
                {reportPeriod === 'weekly'
                  ? 'semana atual'
                  : reportPeriod === 'biweekly'
                  ? 'quinzena atual'
                  : 'mês atual'}
              </button>
            </div>
          )}
        </div>

        {/* Printable / Shareable Report Sheet */}
        <div
          id="printable-flex-report"
          className={`rounded-2xl p-4 sm:p-5 border flex flex-col gap-4 ${
            isDark ? 'bg-black border-neutral-800' : 'bg-slate-50 border-slate-200'
          }`}
        >
          {/* Sheet Header */}
          <div className={`flex flex-col sm:flex-row sm:items-start justify-between gap-2 pb-3 border-b ${dividerBorder}`}>
            <div>
              <div className="text-xs font-black uppercase tracking-wider text-[#FF6A1A] print-brand-orange">
                Mochilinha · Prestação de Contas Flex
              </div>
              <h3 className="text-base sm:text-lg font-black mt-0.5">
                {periodTitle}
              </h3>
              <div className={`text-xs print-text-muted ${mutedText}`}>
                Empresa: <strong>{companyFilter === 'all' ? 'Todas as empresas' : companyFilter}</strong>
              </div>
            </div>

            <div className={`text-xs sm:text-right print-text-muted ${mutedText}`}>
              <div className={isDark ? 'text-slate-200 font-bold' : 'text-slate-800 font-bold'}>
                {courierName || 'Entregador Flex'}
              </div>
              {bikeModel && <div>{bikeModel}</div>}
              <div>Emissão: {new Date().toLocaleDateString('pt-BR')}</div>
            </div>
          </div>

          {/* 4 Required KPI Highlights */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className={`rounded-xl p-3 border print-badge-profit ${dividerBorder}`}>
              <div className={`text-[10px] font-bold uppercase tracking-wider print-text-muted ${mutedText}`}>
                Entregas Feitas
              </div>
              <div className="text-xl font-black text-emerald-400 tabular-nums mt-0.5">
                {reportStats.delivered.toLocaleString('pt-BR')}
              </div>
              <div className={`text-[11px] tabular-nums print-text-muted ${mutedText}`}>
                {reportStats.loaded.toLocaleString('pt-BR')} carregados
              </div>
            </div>

            <div className={`rounded-xl p-3 border print-badge-highlight ${dividerBorder}`}>
              <div className={`text-[10px] font-bold uppercase tracking-wider print-text-muted ${mutedText}`}>
                Ganhos Acumulados
              </div>
              <div className="text-xl font-black text-[#FF6A1A] tabular-nums mt-0.5">
                {fmtMoney(reportStats.grandTotal)}
              </div>
              <div className={`text-[11px] tabular-nums truncate print-text-muted ${mutedText}`}>
                {reportStats.bonusTotal > 0
                  ? `Bônus ${fmtMoney(reportStats.bonusTotal)}`
                  : `${reportStats.routeCount} ${reportStats.routeCount === 1 ? 'rota' : 'rotas'}`}
              </div>
            </div>

            <div className={`rounded-xl p-3 border print-badge-expense ${dividerBorder}`}>
              <div className={`text-[10px] font-bold uppercase tracking-wider print-text-muted ${mutedText}`}>
                Não Entregues
              </div>
              <div
                className={`text-xl font-black tabular-nums mt-0.5 ${
                  reportStats.failed > 0 ? 'text-rose-400' : ''
                }`}
              >
                {reportStats.failed.toLocaleString('pt-BR')}
              </div>
              <div className={`text-[11px] print-text-muted ${mutedText}`}>Sem sucesso</div>
            </div>

            <div className={`rounded-xl p-3 border print-badge-revenue ${dividerBorder}`}>
              <div className={`text-[10px] font-bold uppercase tracking-wider print-text-muted ${mutedText}`}>
                Taxa de Sucesso
              </div>
              <div className="text-xl font-black text-sky-400 tabular-nums mt-0.5">
                {reportStats.successRate.toFixed(1)}%
              </div>
              <div className={`text-[11px] print-text-muted ${mutedText}`}>Aproveitamento</div>
            </div>
          </div>

          {/* Route-by-Route Table */}
          {reportRoutes.length === 0 ? (
            <div className={`py-6 text-center text-xs border rounded-xl ${dividerBorder} ${mutedText}`}>
              Nenhuma entrega registrada neste período. Ajuste o período acima para selecionar outras datas.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className={`border-b ${dividerBorder} ${mutedText}`}>
                    <th className="text-left py-2 pr-2 font-bold">Data</th>
                    <th className="text-left py-2 px-2 font-bold">Empresa</th>
                    <th className="text-right py-2 px-2 font-bold">Entreg.</th>
                    <th className="text-right py-2 px-2 font-bold">Não Entr.</th>
                    <th className="text-right py-2 px-2 font-bold">Taxa</th>
                    <th className="text-right py-2 pl-2 font-bold">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {reportRoutes.map(r => {
                    const l = Number(r.loadedPackages) || 0;
                    const d = Number(r.deliveredPackages) || 0;
                    const f = Number(r.failedPackages) || 0;
                    const den = l > 0 ? l : d + f;
                    const pct = den > 0 ? (d / den) * 100 : 0;
                    return (
                      <tr key={r.id} className={`border-b ${dividerBorder}`}>
                        <td className="py-2 pr-2 whitespace-nowrap tabular-nums">
                          {formatShortBr(r.date)}
                        </td>
                        <td className="py-2 px-2 font-bold">
                          <span>{r.routeName}</span>
                          {r.hasBonus && r.bonusAmount > 0 && (
                            <span className="block text-[10px] font-semibold text-amber-400 tabular-nums">
                              +{fmtMoney(r.bonusAmount)} bônus
                            </span>
                          )}
                        </td>
                        <td className="py-2 px-2 text-right font-bold text-emerald-400 tabular-nums">
                          {d}
                        </td>
                        <td className={`py-2 px-2 text-right tabular-nums ${f > 0 ? 'text-rose-400 font-bold' : mutedText}`}>
                          {f}
                        </td>
                        <td className="py-2 px-2 text-right font-semibold tabular-nums">
                          {pct.toFixed(0)}%
                        </td>
                        <td className="py-2 pl-2 text-right font-black text-[#FF6A1A] tabular-nums whitespace-nowrap">
                          {fmtMoney(r.totalAmount)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="font-black">
                    <td colSpan={2} className="pt-2.5 pr-2">
                      Total ({reportStats.routeCount} {reportStats.routeCount === 1 ? 'rota' : 'rotas'})
                    </td>
                    <td className="pt-2.5 px-2 text-right text-emerald-400 tabular-nums">
                      {reportStats.delivered}
                    </td>
                    <td className={`pt-2.5 px-2 text-right tabular-nums ${reportStats.failed > 0 ? 'text-rose-400' : ''}`}>
                      {reportStats.failed}
                    </td>
                    <td className="pt-2.5 px-2 text-right tabular-nums">
                      {reportStats.successRate.toFixed(1)}%
                    </td>
                    <td className="pt-2.5 pl-2 text-right text-[#FF6A1A] tabular-nums whitespace-nowrap">
                      {fmtMoney(reportStats.grandTotal)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}

          {paymentInfo.trim() && (
            <div className="rounded-xl p-3 border border-[#FF6A1A]/35 text-xs">
              <span className="font-black text-[#FF6A1A]">Dados para Pagamento / PIX: </span>
              <span className="font-semibold">{paymentInfo.trim()}</span>
            </div>
          )}
        </div>

        {/* Share & Export Actions (no-print) */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 no-print">
          <button
            type="button"
            onClick={handleNativeShare}
            className="min-h-[44px] px-3 py-2.5 rounded-xl bg-[#FF6A1A] hover:bg-[#e85b10] text-white text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Share2 className="w-4 h-4 shrink-0" />
            <span>Compartilhar</span>
          </button>

          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[44px] px-3 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black flex items-center justify-center gap-1.5 whitespace-nowrap"
          >
            <MessageCircle className="w-4 h-4 shrink-0" />
            <span>WhatsApp</span>
          </a>

          <button
            type="button"
            onClick={handleCopyText}
            className={`min-h-[44px] px-3 py-2.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${dividerBorder} hover:border-[#FF6A1A]`}
          >
            <Copy className="w-4 h-4 text-[#FF6A1A] shrink-0" />
            <span>Copiar Texto</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadHtmlReport}
            className={`min-h-[44px] px-3 py-2.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${dividerBorder} hover:border-sky-500`}
          >
            <Download className="w-4 h-4 text-sky-400 shrink-0" />
            <span>Baixar Arquivo</span>
          </button>
        </div>

        <button
          type="button"
          onClick={handlePrintPdf}
          disabled={isPrinting}
          className={`w-full min-h-[42px] px-4 py-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 cursor-pointer no-print ${dividerBorder} hover:border-sky-500 disabled:opacity-50`}
        >
          <Printer className="w-4 h-4 text-sky-400" />
          <span>Imprimir / Salvar em PDF</span>
        </button>
      </div>
    </div>
  );
};

export const PacotesScreen: React.FC<PacotesScreenProps> = ({
  isDark,
  routes,
  companyPresets,
  onUpdateCompanyPresets,
  currentOdometer,
  courierName,
  bikeModel,
  onSaveRoute,
  onDeleteRoute,
}) => {
  const [periodMode, setPeriodMode] = useState<'month' | 'all'>('month');
  const [selectedMonth, setSelectedMonth] = useState<string>(() => getLocalCurrentMonthYm());
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [routeFilter, setRouteFilter] = useState<string>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [isFormOpen, setIsFormOpen] = useState<boolean>(false);
  const [isReportOpen, setIsReportOpen] = useState<boolean>(false);
  const [editingItem, setEditingItem] = useState<PackageRouteEntry | null>(null);
  const [duplicateFromItem, setDuplicateFromItem] = useState<PackageRouteEntry | null>(null);

  const surfaceCard = isDark
    ? 'bg-transparent border border-neutral-800/80 text-slate-100'
    : 'bg-transparent border border-slate-200/90 text-slate-900';
  const surfaceSubtle = isDark
    ? 'bg-transparent border border-neutral-800/60'
    : 'bg-transparent border border-slate-200/80';
  const mutedText = isDark ? 'text-slate-400' : 'text-slate-600';
  const dividerBorder = isDark ? 'border-neutral-800/70' : 'border-slate-200';
  const inputSurface = isDark
    ? 'bg-black border border-neutral-800 text-white focus:border-[#FF6A1A]'
    : 'bg-white border border-slate-300 text-slate-900 focus:border-[#FF6A1A]';

  // Distinct route names for filtering
  const availableRouteNames = useMemo(() => {
    const names = new Set<string>();
    for (const r of routes) {
      if (r.routeName?.trim()) names.add(r.routeName.trim());
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [routes]);

  const filteredRoutes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...routes]
      .filter(r => {
        if (periodMode === 'month' && !String(r.date || '').startsWith(selectedMonth)) {
          return false;
        }
        if (routeFilter !== 'all' && (r.routeName || '').trim() !== routeFilter) {
          return false;
        }
        if (q) {
          const hay = `${r.routeName || ''} ${r.bonusReason || ''} ${r.notes || ''} ${r.date || ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  }, [routes, periodMode, selectedMonth, routeFilter, searchQuery]);

  const summary = useMemo(() => {
    let loaded = 0;
    let delivered = 0;
    let failed = 0;
    let baseTotal = 0;
    let bonusTotal = 0;
    let grandTotal = 0;
    let bonusRoutesCount = 0;

    for (const r of filteredRoutes) {
      loaded += Number(r.loadedPackages) || 0;
      delivered += Number(r.deliveredPackages) || 0;
      failed += Number(r.failedPackages) || 0;
      baseTotal += Number(r.baseAmount) || 0;
      bonusTotal += Number(r.bonusAmount) || 0;
      grandTotal += Number(r.totalAmount) || 0;
      if (r.hasBonus && (Number(r.bonusAmount) || 0) > 0) bonusRoutesCount += 1;
    }

    const denominator = loaded > 0 ? loaded : delivered + failed;
    const deliveryRatePct = denominator > 0 ? (delivered / denominator) * 100 : 0;
    const avgRatePerDelivered = delivered > 0 ? baseTotal / delivered : 0;
    const avgTotalPerDelivered = delivered > 0 ? grandTotal / delivered : 0;

    return {
      routeCount: filteredRoutes.length,
      loaded,
      delivered,
      failed,
      baseTotal,
      bonusTotal,
      grandTotal,
      bonusRoutesCount,
      deliveryRatePct,
      avgRatePerDelivered,
      avgTotalPerDelivered,
    };
  }, [filteredRoutes]);

  const openCreateModal = () => {
    setEditingItem(null);
    setDuplicateFromItem(null);
    setIsFormOpen(true);
  };

  const openEditModal = (item: PackageRouteEntry) => {
    setEditingItem(item);
    setDuplicateFromItem(null);
    setIsFormOpen(true);
  };

  const openDuplicateModal = (item: PackageRouteEntry) => {
    setEditingItem(null);
    setDuplicateFromItem(item);
    setIsFormOpen(true);
  };

  return (
    <div className="flex flex-col gap-4 sm:gap-6">
      {/* Header & Period Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-black tracking-tight flex items-center gap-2">
            <Package className="w-6 h-6 text-[#FF6A1A] shrink-0" />
            <span>Entregas Flex</span>
          </h1>
          <p className={`text-xs sm:text-sm mt-0.5 ${mutedText}`}>
            Registre entregas carregadas, concluídas, sem sucesso, valor por entrega, KM do dia e bônus de rota.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* Month / All filter */}
          <div className={`flex items-center rounded-xl p-1 ${surfaceSubtle}`}>
            {periodMode === 'month' ? (
              <>
                <button
                  type="button"
                  onClick={() => setSelectedMonth(prev => shiftMonthYm(prev, -1))}
                  aria-label="Mês anterior"
                  className={`min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg cursor-pointer transition-colors ${
                    isDark ? 'hover:bg-white/10 text-slate-300' : 'hover:bg-slate-100 text-slate-700'
                  }`}
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setPeriodMode('all')}
                  title="Clique para ver todos os meses"
                  className="px-2.5 min-h-[38px] text-xs font-bold whitespace-nowrap cursor-pointer hover:text-[#FF6A1A] transition-colors"
                >
                  {formatMonthLabel(selectedMonth)}
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedMonth(prev => shiftMonthYm(prev, 1))}
                  aria-label="Próximo mês"
                  className={`min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg cursor-pointer transition-colors ${
                    isDark ? 'hover:bg-white/10 text-slate-300' : 'hover:bg-slate-100 text-slate-700'
                  }`}
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setPeriodMode('month')}
                className="px-3 min-h-[38px] text-xs font-bold whitespace-nowrap cursor-pointer text-[#FF6A1A]"
              >
                Todos os meses · Ver por mês
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setIsReportOpen(true)}
            className={`min-h-[44px] px-4 py-2.5 rounded-xl border border-[#FF6A1A]/50 text-[#FF6A1A] hover:bg-[#FF6A1A]/10 text-xs sm:text-sm font-black flex items-center gap-2 whitespace-nowrap cursor-pointer transition-colors`}
          >
            <FileText className="w-4 h-4 shrink-0" />
            <span>Gerar Relatório</span>
          </button>

          <button
            type="button"
            onClick={openCreateModal}
            className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#FF6A1A] hover:bg-[#e85b10] text-white text-xs sm:text-sm font-black flex items-center gap-2 whitespace-nowrap cursor-pointer transition-colors shadow-sm"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>Registrar Rota</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className={`rounded-2xl p-4 flex flex-col justify-between gap-2 ${surfaceCard}`}>
          <div className="flex items-center justify-between gap-2">
            <span className={`text-xs font-bold uppercase tracking-wider ${mutedText}`}>Carregados</span>
            <Package className="w-4 h-4 text-sky-400 shrink-0" />
          </div>
          <div>
            <div className="text-2xl sm:text-3xl font-black tabular-nums">
              {summary.loaded.toLocaleString('pt-BR')}
            </div>
            <div className={`text-xs mt-0.5 tabular-nums ${mutedText}`}>
              {summary.routeCount} {summary.routeCount === 1 ? 'rota registrada' : 'rotas registradas'}
            </div>
          </div>
        </div>

        <div className={`rounded-2xl p-4 flex flex-col justify-between gap-2 ${surfaceCard}`}>
          <div className="flex items-center justify-between gap-2">
            <span className={`text-xs font-bold uppercase tracking-wider ${mutedText}`}>Entregues</span>
            <PackageCheck className="w-4 h-4 text-emerald-400 shrink-0" />
          </div>
          <div>
            <div className="text-2xl sm:text-3xl font-black text-emerald-400 tabular-nums">
              {summary.delivered.toLocaleString('pt-BR')}
            </div>
            <div className={`text-xs mt-0.5 tabular-nums ${mutedText}`}>
              Taxa de sucesso: <strong className={isDark ? 'text-slate-200' : 'text-slate-800'}>{summary.deliveryRatePct.toFixed(1)}%</strong>
            </div>
          </div>
        </div>

        <div className={`rounded-2xl p-4 flex flex-col justify-between gap-2 ${surfaceCard}`}>
          <div className="flex items-center justify-between gap-2">
            <span className={`text-xs font-bold uppercase tracking-wider ${mutedText}`}>Sem Sucesso</span>
            <PackageX className="w-4 h-4 text-rose-400 shrink-0" />
          </div>
          <div>
            <div className={`text-2xl sm:text-3xl font-black tabular-nums ${summary.failed > 0 ? 'text-rose-400' : ''}`}>
              {summary.failed.toLocaleString('pt-BR')}
            </div>
            <div className={`text-xs mt-0.5 tabular-nums ${mutedText}`}>
              {(100 - summary.deliveryRatePct).toFixed(1)}% de insucesso{summary.loaded === 0 ? '' : ' no carregamento'}
            </div>
          </div>
        </div>

        <div className={`rounded-2xl p-4 flex flex-col justify-between gap-2 ${surfaceCard}`}>
          <div className="flex items-center justify-between gap-2">
            <span className={`text-xs font-bold uppercase tracking-wider ${mutedText}`}>Total Ganho</span>
            <TrendingUp className="w-4 h-4 text-[#FF6A1A] shrink-0" />
          </div>
          <div>
            <div className="text-2xl sm:text-3xl font-black text-[#FF6A1A] tabular-nums">
              {fmtMoney(summary.grandTotal)}
            </div>
            <div className={`text-xs mt-0.5 tabular-nums truncate ${mutedText}`}>
              Base {fmtMoney(summary.baseTotal)}
              {summary.bonusTotal > 0 ? ` · Bônus ${fmtMoney(summary.bonusTotal)}` : ''}
            </div>
          </div>
        </div>
      </div>

      {/* Bonus & Rate Insights Row (only shown if routes exist) */}
      {routes.length > 0 && (
        <div className={`rounded-2xl p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${surfaceCard}`}>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
            <span className={mutedText}>
              Média por pacote entregue:{' '}
              <strong className={`tabular-nums ${isDark ? 'text-white' : 'text-slate-900'}`}>
                {fmtMoney(summary.avgRatePerDelivered)}
              </strong>
            </span>
            <span className={mutedText}>
              Efetivo c/ bônus:{' '}
              <strong className="tabular-nums text-emerald-400">
                {fmtMoney(summary.avgTotalPerDelivered)}/pct
              </strong>
            </span>
            {summary.bonusTotal > 0 && (
              <span className={mutedText}>
                Rotas com bônus:{' '}
                <strong className="tabular-nums text-amber-400">
                  {summary.bonusRoutesCount} ({fmtMoney(summary.bonusTotal)})
                </strong>
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <div className="relative flex-1 sm:flex-initial min-w-[180px]">
              <Search className={`w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 ${mutedText}`} />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Buscar rota ou bônus..."
                className={`w-full pl-8 pr-3 py-2 rounded-xl text-xs outline-none ${inputSurface}`}
              />
            </div>

            {availableRouteNames.length > 1 && (
              <select
                value={routeFilter}
                onChange={e => setRouteFilter(e.target.value)}
                className={`px-3 py-2 rounded-xl text-xs font-semibold outline-none cursor-pointer ${inputSurface}`}
              >
                <option value="all">Todas as rotas</option>
                {availableRouteNames.map(name => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>
      )}

      {/* Routes List or Clean Empty State */}
      {filteredRoutes.length === 0 ? (
        <div className={`rounded-2xl sm:rounded-3xl p-8 text-center flex flex-col items-center gap-3 ${surfaceCard}`}>
          <div className="w-12 h-12 rounded-2xl border border-[#FF6A1A]/30 flex items-center justify-center text-[#FF6A1A]">
            <Package className="w-6 h-6" />
          </div>
          <div className="max-w-md">
            <h2 className="text-base font-black">
              {routes.length === 0
                ? 'Nenhuma entrega Flex registrada ainda'
                : 'Nenhuma entrega encontrada neste filtro'}
            </h2>
            <p className={`text-xs sm:text-sm mt-1 ${mutedText}`}>
              Lance quantos pacotes carregou no dia (ex: 100), quantos entregou (ex: 90), quantos ficaram sem sucesso (ex: 10), defina o valor pago por pacote naquele dia e adicione bônus se houver.
            </p>
          </div>
          <div className="flex items-center gap-2 mt-1 flex-wrap justify-center">
            <button
              type="button"
              onClick={openCreateModal}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#FF6A1A] hover:bg-[#e85b10] text-white text-xs sm:text-sm font-black flex items-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Registrar Primeiro Dia</span>
            </button>
            {periodMode === 'month' && routes.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setPeriodMode('all');
                  setRouteFilter('all');
                  setSearchQuery('');
                }}
                className={`min-h-[44px] px-4 py-2.5 rounded-xl text-xs font-bold border cursor-pointer whitespace-nowrap ${dividerBorder}`}
              >
                Ver todos os meses ({routes.length})
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {filteredRoutes.map(item => {
            const loaded = Number(item.loadedPackages) || 0;
            const delivered = Number(item.deliveredPackages) || 0;
            const failed = Number(item.failedPackages) || 0;
            const denom = loaded > 0 ? loaded : delivered + failed;
            const pct = denom > 0 ? (delivered / denom) * 100 : 0;
            const isConfirmingDelete = confirmDeleteId === item.id;

            return (
              <div
                key={item.id}
                className={`rounded-2xl p-4 sm:p-5 flex flex-col gap-3.5 transition-colors ${surfaceCard}`}
              >
                {/* Top row: Date + Route Name + Total */}
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm sm:text-base font-black truncate">{item.routeName}</span>
                      <span className={`text-xs ${mutedText}`}>·</span>
                      <span className={`text-xs font-semibold flex items-center gap-1 tabular-nums ${mutedText}`}>
                        <Calendar className="w-3.5 h-3.5 shrink-0" />
                        {formatDatePt(item.date)}
                      </span>
                      {item.routeKm && item.routeKm > 0 ? (
                        <>
                          <span className={`text-xs ${mutedText}`}>·</span>
                          <span className="text-xs font-bold tabular-nums text-[#FF6A1A]">
                            {item.routeKm.toLocaleString('pt-BR')} km
                          </span>
                        </>
                      ) : null}
                      {item.linkedEntryId && (
                        <>
                          <span className={`text-xs ${mutedText}`}>·</span>
                          <span className="text-xs font-semibold text-sky-400">Sincronizado no Painel</span>
                        </>
                      )}
                    </div>

                    {item.hasBonus && item.bonusAmount > 0 && (
                      <div className="flex items-center gap-1.5 text-xs text-amber-400 font-semibold mt-1">
                        <Gift className="w-3.5 h-3.5 shrink-0" />
                        <span className="tabular-nums">
                          Bônus {fmtMoney(item.bonusAmount)}
                          {item.bonusType === 'per_package'
                            ? ` (+${fmtMoney(item.bonusValue)}/pct)`
                            : ' (fixo na rota)'}
                          {item.bonusReason ? ` · ${item.bonusReason}` : ''}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="sm:text-right shrink-0">
                    <div className="text-lg sm:text-xl font-black text-[#FF6A1A] tabular-nums">
                      {fmtMoney(item.totalAmount)}
                    </div>
                    <div className={`text-[11px] tabular-nums ${mutedText}`}>
                      Base {fmtMoney(item.baseAmount)} ({delivered} × {fmtMoney(item.ratePerPackage)})
                    </div>
                  </div>
                </div>

                {/* Package Counts Row */}
                <div className={`grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-3 border-t ${dividerBorder}`}>
                  <div>
                    <div className={`text-[11px] font-semibold ${mutedText}`}>Carregados</div>
                    <div className="text-sm sm:text-base font-black tabular-nums mt-0.5">
                      {loaded.toLocaleString('pt-BR')} pct
                    </div>
                  </div>

                  <div>
                    <div className={`text-[11px] font-semibold ${mutedText}`}>Entregues</div>
                    <div className="text-sm sm:text-base font-black text-emerald-400 tabular-nums mt-0.5">
                      {delivered.toLocaleString('pt-BR')} pct{' '}
                      <span className={`text-xs font-semibold ${mutedText}`}>({pct.toFixed(0)}%)</span>
                    </div>
                  </div>

                  <div>
                    <div className={`text-[11px] font-semibold ${mutedText}`}>Sem Sucesso</div>
                    <div
                      className={`text-sm sm:text-base font-black tabular-nums mt-0.5 ${
                        failed > 0 ? 'text-rose-400' : mutedText
                      }`}
                    >
                      {failed.toLocaleString('pt-BR')} pct
                    </div>
                  </div>

                  <div>
                    <div className={`text-[11px] font-semibold ${mutedText}`}>Valor por Pacote</div>
                    <div className="text-sm sm:text-base font-black tabular-nums mt-0.5">
                      {fmtMoney(item.ratePerPackage)}
                    </div>
                  </div>
                </div>

                {/* Progress bar + Actions */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex-1 min-w-0">
                    <div className={`h-1.5 w-full rounded-full overflow-hidden ${isDark ? 'bg-neutral-800' : 'bg-slate-200'}`}>
                      <div
                        className="h-full bg-emerald-500 transition-all duration-300"
                        style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
                      />
                    </div>
                    {item.notes && (
                      <p className={`text-xs mt-1.5 truncate ${mutedText}`}>{item.notes}</p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0 justify-end">
                    <button
                      type="button"
                      onClick={() => openDuplicateModal(item)}
                      title="Repetir esta rota para hoje"
                      className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${dividerBorder} ${
                        isDark ? 'hover:border-slate-600 text-slate-300' : 'hover:border-slate-400 text-slate-700'
                      }`}
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>Repetir</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => openEditModal(item)}
                      className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${dividerBorder} ${
                        isDark ? 'hover:border-[#FF6A1A] text-slate-200' : 'hover:border-[#FF6A1A] text-slate-800'
                      }`}
                    >
                      <Edit3 className="w-3.5 h-3.5 text-[#FF6A1A]" />
                      <span>Editar</span>
                    </button>

                    {isConfirmingDelete ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={async () => {
                            await onDeleteRoute(item.id);
                            setConfirmDeleteId(null);
                          }}
                          className="min-h-[38px] px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black cursor-pointer whitespace-nowrap"
                        >
                          Confirmar
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className={`min-h-[38px] px-2.5 py-1.5 rounded-xl border text-xs font-bold cursor-pointer ${dividerBorder}`}
                        >
                          Cancelar
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(item.id)}
                        aria-label="Excluir rota"
                        className={`min-h-[38px] min-w-[38px] px-2.5 py-1.5 rounded-xl border flex items-center justify-center cursor-pointer transition-colors ${dividerBorder} text-rose-400 hover:border-rose-500/60`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <PackageRouteModal
        isOpen={isFormOpen}
        isDark={isDark}
        routes={routes}
        companyPresets={companyPresets}
        onUpdateCompanyPresets={onUpdateCompanyPresets}
        currentOdometer={currentOdometer}
        initialItem={editingItem}
        duplicateFrom={duplicateFromItem}
        onClose={() => setIsFormOpen(false)}
        onSaveRoute={onSaveRoute}
        onSaved={savedDate => {
          if (periodMode === 'month' && savedDate.slice(0, 7) !== selectedMonth) {
            setSelectedMonth(savedDate.slice(0, 7));
          }
        }}
      />

      <FlexReportModal
        isOpen={isReportOpen}
        isDark={isDark}
        routes={routes}
        initialMonth={selectedMonth}
        courierName={courierName}
        bikeModel={bikeModel}
        onClose={() => setIsReportOpen(false)}
      />
    </div>
  );
};
