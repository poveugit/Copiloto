import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Capacitor } from '@capacitor/core';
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
  ChevronDown,
  Search,
  X,
  Check,
  Calendar,
  TrendingUp,
  FileText,
  Share2,
  Printer,
  RotateCcw,
  CheckCircle2,
  Calculator,
  ArrowRightLeft,
  ArrowRight,
  Clock,
} from 'lucide-react';
import {
  DEFAULT_PACKAGE_COMPANY_PRESETS,
  PackageBonusType,
  PackageCompanyBreakdown,
  PackageCompanyStats,
  PackageCompanyStatsMap,
  PackageRouteEntry,
  ProjectedRevenueItem,
} from '../services/supabaseSync';
import { QuickCalculatorModal } from './QuickCalculatorModal';
import { buildFlexReportPdf } from '../utils/flexReportPdf';

export interface PackageRouteBatchItem {
  route: PackageRouteEntry;
  options?: { syncToDashboard: boolean; routeKm?: number };
}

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
  onSaveRoutesBatch?: (items: PackageRouteBatchItem[]) => void | Promise<void>;
  onSaved?: (savedDate: string) => void;
}

interface PacotesScreenProps {
  isDark: boolean;
  routes: PackageRouteEntry[];
  projectedRevenues?: ProjectedRevenueItem[];
  companyPresets?: string[];
  onUpdateCompanyPresets?: (nextPresets: string[]) => void | Promise<void>;
  currentOdometer?: number;
  courierName?: string;
  bikeModel?: string;
  onSaveRoute: (
    route: PackageRouteEntry,
    options: { syncToDashboard: boolean; routeKm?: number }
  ) => void | Promise<void>;
  onSaveRoutesBatch?: (items: PackageRouteBatchItem[]) => void | Promise<void>;
  onDeleteRoute: (routeId: string) => void | Promise<void>;
}

const BONUS_REASON_PRESETS = ['Meta de entrega', 'Chuva', 'Área distante', 'Domingo / Feriado', 'Extra de rota'];

type FlexCarrierKey = 'jtExpress' | 'anjun' | 'imile';

const FLEX_CARRIERS: ReadonlyArray<{
  key: FlexCarrierKey;
  label: string;
  shortLabel: string;
  accentText: string;
  accentBorder: string;
  accentBg: string;
}> = [
  {
    key: 'jtExpress',
    label: 'J&T Express',
    shortLabel: 'J&T Express',
    accentText: 'text-rose-400',
    accentBorder: 'border-rose-500/40',
    accentBg: 'bg-rose-500/10',
  },
  {
    key: 'anjun',
    label: 'Anjun',
    shortLabel: 'Anjun',
    accentText: 'text-sky-400',
    accentBorder: 'border-sky-500/40',
    accentBg: 'bg-sky-500/10',
  },
  {
    key: 'imile',
    label: 'IMilLe',
    shortLabel: 'IMilLe',
    accentText: 'text-emerald-400',
    accentBorder: 'border-emerald-500/40',
    accentBg: 'bg-emerald-500/10',
  },
];

function normalizeCompanyBreakdown(raw?: PackageCompanyBreakdown): {
  jtExpress: number;
  anjun: number;
  imile: number;
} {
  return {
    jtExpress: Math.max(0, Math.floor(Number(raw?.jtExpress) || 0)),
    anjun: Math.max(0, Math.floor(Number(raw?.anjun) || 0)),
    imile: Math.max(0, Math.floor(Number(raw?.imile) || 0)),
  };
}

type CompanyFieldKey = 'loaded' | 'delivered' | 'failed' | 'transferredOut';

interface CompanyDraftEntry {
  loaded: string;
  delivered: string;
  failed: string;
  transferredOut: string;
  transferredIn: number;
  discountAmount: string;
  discountNote: string;
}

type CompanyFormDrafts = Record<FlexCarrierKey, CompanyDraftEntry>;

function makeEmptyCompanyDrafts(): CompanyFormDrafts {
  return {
    jtExpress: {
      loaded: '',
      delivered: '',
      failed: '',
      transferredOut: '',
      transferredIn: 0,
      discountAmount: '',
      discountNote: '',
    },
    anjun: {
      loaded: '',
      delivered: '',
      failed: '',
      transferredOut: '',
      transferredIn: 0,
      discountAmount: '',
      discountNote: '',
    },
    imile: {
      loaded: '',
      delivered: '',
      failed: '',
      transferredOut: '',
      transferredIn: 0,
      discountAmount: '',
      discountNote: '',
    },
  };
}

function normalizeCompanyStatsMap(item?: PackageRouteEntry | null): Record<
  FlexCarrierKey,
  {
    loaded: number;
    delivered: number;
    failed: number;
    transferredOut: number;
    transferredIn: number;
    discountAmount: number;
    discountNote: string;
  }
> {
  const empty = {
    loaded: 0,
    delivered: 0,
    failed: 0,
    transferredOut: 0,
    transferredIn: 0,
    discountAmount: 0,
    discountNote: '',
  };
  if (!item) {
    return { jtExpress: { ...empty }, anjun: { ...empty }, imile: { ...empty } };
  }
  const legacyLoaded = normalizeCompanyBreakdown(item.loadedByCompany);
  const out: Record<
    FlexCarrierKey,
    {
      loaded: number;
      delivered: number;
      failed: number;
      transferredOut: number;
      transferredIn: number;
      discountAmount: number;
      discountNote: string;
    }
  > = {
    jtExpress: { ...empty },
    anjun: { ...empty },
    imile: { ...empty },
  };
  for (const c of FLEX_CARRIERS) {
    const raw = item.companyStats?.[c.key];
    const loadedVal = Math.max(0, Math.floor(Number(raw?.loaded) || legacyLoaded[c.key] || 0));
    out[c.key] = {
      loaded: loadedVal,
      delivered: Math.max(0, Math.floor(Number(raw?.delivered) || 0)),
      failed: Math.max(0, Math.floor(Number(raw?.failed) || 0)),
      transferredOut: Math.max(0, Math.floor(Number(raw?.transferredOut) || 0)),
      transferredIn: Math.max(0, Math.floor(Number(raw?.transferredIn) || 0)),
      discountAmount: Math.max(0, Math.round((Number(raw?.discountAmount) || 0) * 100) / 100),
      discountNote: typeof raw?.discountNote === 'string' ? raw.discountNote.trim() : '',
    };
  }
  return out;
}

function initCompanyDraftsFromRoute(item: PackageRouteEntry, isDuplicate = false): CompanyFormDrafts {
  const drafts = makeEmptyCompanyDrafts();
  const hasExplicitStats = Boolean(
    item.companyStats &&
      FLEX_CARRIERS.some(c => {
        const st = item.companyStats?.[c.key];
        return (
          st &&
          ((Number(st.loaded) || 0) > 0 ||
            (Number(st.delivered) || 0) > 0 ||
            (Number(st.failed) || 0) > 0 ||
            (Number(st.transferredOut) || 0) > 0 ||
            (Number(st.transferredIn) || 0) > 0 ||
            (Number(st.discountAmount) || 0) > 0 ||
            Boolean(st.discountNote && st.discountNote.trim()))
        );
      })
  );

  if (hasExplicitStats) {
    const norm = normalizeCompanyStatsMap(item);
    for (const c of FLEX_CARRIERS) {
      const st = norm[c.key];
      const hasAny =
        st.loaded > 0 ||
        st.delivered > 0 ||
        st.failed > 0 ||
        (!isDuplicate &&
          (st.transferredOut > 0 ||
            st.transferredIn > 0 ||
            st.discountAmount > 0 ||
            Boolean(st.discountNote)));
      if (hasAny) {
        drafts[c.key] = {
          loaded: st.loaded > 0 ? String(st.loaded) : '',
          delivered: st.delivered > 0 || st.loaded > 0 ? String(st.delivered) : '',
          failed: st.failed > 0 ? String(st.failed) : '',
          transferredOut: !isDuplicate && st.transferredOut > 0 ? String(st.transferredOut) : '',
          transferredIn: !isDuplicate ? st.transferredIn : 0,
          discountAmount:
            !isDuplicate && st.discountAmount > 0 ? String(st.discountAmount).replace('.', ',') : '',
          discountNote: !isDuplicate ? st.discountNote : '',
        };
      }
    }
    return drafts;
  }

  const legacy = normalizeCompanyBreakdown(item.loadedByCompany);
  const activeLegacyKeys = FLEX_CARRIERS.filter(c => legacy[c.key] > 0).map(c => c.key);
  for (const key of activeLegacyKeys) {
    drafts[key].loaded = String(legacy[key]);
  }
  if (activeLegacyKeys.length === 1) {
    const onlyKey = activeLegacyKeys[0];
    drafts[onlyKey].delivered = String(Math.max(0, Number(item.deliveredPackages) || 0));
    drafts[onlyKey].failed =
      (Number(item.failedPackages) || 0) > 0 ? String(Math.floor(Number(item.failedPackages))) : '';
    drafts[onlyKey].transferredOut =
      !isDuplicate && (Number(item.transferredOutPackages) || 0) > 0
        ? String(Math.floor(Number(item.transferredOutPackages)))
        : '';
    drafts[onlyKey].transferredIn = !isDuplicate
      ? Math.max(0, Math.floor(Number(item.transferredInPackages) || 0))
      : 0;
  }
  return drafts;
}

function hasAnyCompanyStats(item: PackageRouteEntry): boolean {
  const norm = normalizeCompanyStatsMap(item);
  return FLEX_CARRIERS.some(c => {
    const st = norm[c.key];
    return (
      st.loaded > 0 ||
      st.delivered > 0 ||
      st.failed > 0 ||
      st.transferredOut > 0 ||
      st.transferredIn > 0 ||
      st.discountAmount > 0 ||
      Boolean(st.discountNote)
    );
  });
}

const FlexCarrierLogo: React.FC<{
  company: FlexCarrierKey;
  size?: 'sm' | 'md';
}> = ({ company, size = 'md' }) => {
  const dims = size === 'sm' ? 'w-7 h-7' : 'w-9 h-9';

  if (company === 'jtExpress') {
    return (
      <svg
        viewBox="0 0 40 40"
        className={`${dims} shrink-0 rounded-lg`}
        aria-hidden="true"
      >
        <rect width="40" height="40" rx="9" fill="#E11D48" />
        <path d="M27 7L34 7L29 14L23 14Z" fill="#FDA4AF" opacity="0.9" />
        <text
          x="20"
          y="26"
          textAnchor="middle"
          fill="#FFFFFF"
          fontSize="14"
          fontWeight="900"
          fontFamily="system-ui, -apple-system, sans-serif"
          letterSpacing="-0.5"
        >
          J&amp;T
        </text>
      </svg>
    );
  }

  if (company === 'anjun') {
    return (
      <svg
        viewBox="0 0 40 40"
        className={`${dims} shrink-0 rounded-lg`}
        aria-hidden="true"
      >
        <rect width="40" height="40" rx="9" fill="#0284C7" />
        <path
          d="M9 28L18.5 11H23L31 28H25.8L24.1 24H16.2L14.4 28H9ZM17.8 20.2H22.6L20.3 14.8L17.8 20.2Z"
          fill="#FFFFFF"
        />
        <path d="M25 10L33 10L29 15H24.5Z" fill="#7DD3FC" />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 40 40"
      className={`${dims} shrink-0 rounded-lg`}
      aria-hidden="true"
    >
      <rect width="40" height="40" rx="9" fill="#059669" />
      <circle cx="11.5" cy="12" r="2.6" fill="#FACC15" />
      <rect x="9.3" y="16.5" width="4.4" height="12.5" rx="1.8" fill="#FFFFFF" />
      <path
        d="M17.5 29V13.5H22.2L25.2 21.8L28.2 13.5H32.8V29H29V19.2L26.2 26.8H24.1L21.3 19.2V29H17.5Z"
        fill="#FFFFFF"
      />
    </svg>
  );
};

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

/** Computes Easter Sunday (YYYY-MM-DD) using the Anonymous Gregorian algorithm. */
function getEasterDateYmd(year: number): string {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** Returns Brazilian national holiday name for a YYYY-MM-DD date, or null if not a holiday. */
function getBrazilianNationalHoliday(ymd: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
  if (!m) return null;
  const year = Number(m[1]);
  const md = `${m[2]}-${m[3]}`;

  const fixedHolidays: Record<string, string> = {
    '01-01': 'Confraternização Universal',
    '04-21': 'Tiradentes',
    '05-01': 'Dia do Trabalho',
    '09-07': 'Independência do Brasil',
    '10-12': 'Nossa Senhora Aparecida',
    '11-02': 'Finados',
    '11-15': 'Proclamação da República',
    '11-20': 'Consciência Negra',
    '12-25': 'Natal',
  };
  if (fixedHolidays[md]) return fixedHolidays[md];

  const easter = getEasterDateYmd(year);
  if (ymd === addDaysYmd(easter, -48)) return 'Carnaval';
  if (ymd === addDaysYmd(easter, -47)) return 'Carnaval';
  if (ymd === addDaysYmd(easter, -2)) return 'Sexta-feira Santa';
  if (ymd === addDaysYmd(easter, 60)) return 'Corpus Christi';

  return null;
}

/**
 * If a target date falls on a Sunday or Brazilian national holiday,
 * shifts forward day by day to the next valid date.
 */
function adjustPaydayForHolidayOrSunday(ymd: string): {
  date: string;
  originalDate: string;
  wasAdjusted: boolean;
  reason?: string;
} {
  let curr = ymd;
  const reasons = new Set<string>();
  let safety = 0;

  while (safety < 14) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(curr);
    if (!m) break;
    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, 0);
    const isSunday = d.getDay() === 0;
    const holidayName = getBrazilianNationalHoliday(curr);

    if (isSunday || holidayName) {
      if (holidayName) reasons.add(holidayName);
      if (isSunday) reasons.add('domingo');
      curr = addDaysYmd(curr, 1);
      safety += 1;
    } else {
      break;
    }
  }

  return {
    date: curr,
    originalDate: ymd,
    wasAdjusted: curr !== ymd,
    reason: reasons.size > 0 ? Array.from(reasons).join(' / ') : undefined,
  };
}

function getPaydayShortcutInfo(
  routeYmd: string,
  targetDay: 10 | 25
): { date: string; originalDate: string; wasAdjusted: boolean; reason?: string } {
  const base = /^\d{4}-\d{2}-\d{2}$/.test(routeYmd) ? routeYmd : getLocalTodayYmd();
  const ym = base.slice(0, 7);
  const day = Number(base.slice(8, 10)) || 1;
  const targetStr = String(targetDay).padStart(2, '0');
  const rawDate = day < targetDay ? `${ym}-${targetStr}` : `${shiftMonthYm(ym, 1)}-${targetStr}`;
  return adjustPaydayForHolidayOrSunday(rawDate);
}

function getSuggestedBiweeklyDate(
  routeYmd: string,
  scheme: 'day10' | 'day25' | 'next10or25'
): string {
  const base = /^\d{4}-\d{2}-\d{2}$/.test(routeYmd) ? routeYmd : getLocalTodayYmd();
  if (scheme === 'day10') {
    return getPaydayShortcutInfo(base, 10).date;
  }
  if (scheme === 'day25') {
    return getPaydayShortcutInfo(base, 25).date;
  }
  const day = Number(base.slice(8, 10)) || 1;
  if (day < 10) return getPaydayShortcutInfo(base, 10).date;
  if (day < 25) return getPaydayShortcutInfo(base, 25).date;
  return getPaydayShortcutInfo(base, 10).date;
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

const PT_MONTHS_SHORT = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'];
const PT_WEEKDAYS_SHORT = ['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB'];
const PT_WEEKDAYS_FULL = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];

function getFlexDateMeta(ymd: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(ymd || ''));
  if (!m) {
    return {
      dayNum: '--',
      monthLabel: '',
      weekDayShort: '',
      weekDayFull: '',
      fullBr: ymd || '',
    };
  }
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const da = Number(m[3]);
  const d = new Date(y, mo - 1, da, 12, 0, 0);
  const dow = d.getDay();
  return {
    dayNum: m[3],
    monthLabel: `${PT_MONTHS_SHORT[mo - 1] || m[2]}/${m[1].slice(2)}`,
    weekDayShort: PT_WEEKDAYS_SHORT[dow] || '',
    weekDayFull: PT_WEEKDAYS_FULL[dow] || '',
    fullBr: `${m[3]}/${m[2]}/${m[1]}`,
  };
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

function diffDaysLocalYmd(fromYmd: string, toYmd: string): number {
  const mA = /^(\d{4})-(\d{2})-(\d{2})/.exec(fromYmd);
  const mB = /^(\d{4})-(\d{2})-(\d{2})/.exec(toYmd);
  if (!mA || !mB) return 0;
  const tA = new Date(Number(mA[1]), Number(mA[2]) - 1, Number(mA[3]), 12, 0, 0).getTime();
  const tB = new Date(Number(mB[1]), Number(mB[2]) - 1, Number(mB[3]), 12, 0, 0).getTime();
  return Math.round((tB - tA) / 86400000);
}

interface PendingTransferState {
  targetPayload: PackageRouteEntry;
  targetOptions: { syncToDashboard: boolean; routeKm?: number };
  extraPackages: number;
  candidates: PackageRouteEntry[];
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
  onSaveRoutesBatch,
  onSaved,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [linkedEntryId, setLinkedEntryId] = useState<number | undefined>(undefined);
  const [linkedProjectedId, setLinkedProjectedId] = useState<string | undefined>(undefined);
  const [formDate, setFormDate] = useState<string>(() => getLocalTodayYmd());
  const [formRouteName, setFormRouteName] = useState<string>('Flex');
  const [loadedStr, setLoadedStr] = useState<string>('');
  const [companyDrafts, setCompanyDrafts] = useState<CompanyFormDrafts>(() =>
    makeEmptyCompanyDrafts()
  );
  const [deliveredStr, setDeliveredStr] = useState<string>('');
  const [failedStr, setFailedStr] = useState<string>('');
  const [transferredOutStr, setTransferredOutStr] = useState<string>('');
  const [transferredInCount, setTransferredInCount] = useState<number>(0);
  const [rateStr, setRateStr] = useState<string>('');
  const [hasBonus, setHasBonus] = useState<boolean>(false);
  const [bonusType, setBonusType] = useState<PackageBonusType>('fixed');
  const [bonusValueStr, setBonusValueStr] = useState<string>('');
  const [bonusReason, setBonusReason] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [paymentDate, setPaymentDate] = useState<string>(() =>
    getSuggestedBiweeklyDate(getLocalTodayYmd(), 'next10or25')
  );
  const [paymentDateManual, setPaymentDateManual] = useState<boolean>(false);
  const [expandedCarriers, setExpandedCarriers] = useState<Record<FlexCarrierKey, boolean>>({
    jtExpress: false,
    anjun: false,
    imile: false,
  });
  const [routeKmStr, setRouteKmStr] = useState<string>('');
  const [showKmCalcModal, setShowKmCalcModal] = useState<boolean>(false);
  const [formError, setFormError] = useState<string>('');
  const [pendingTransfer, setPendingTransfer] = useState<PendingTransferState | null>(null);
  const [transferAllocations, setTransferAllocations] = useState<Record<string, number>>({});
  const [isSavingTransfer, setIsSavingTransfer] = useState<boolean>(false);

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

  const wasOpenRef = useRef<boolean>(false);
  const initSessionKeyRef = useRef<string>('');
  const isSubmittingRef = useRef<boolean>(false);

  useEffect(() => {
    if (!isOpen) {
      wasOpenRef.current = false;
      initSessionKeyRef.current = '';
      isSubmittingRef.current = false;
      return;
    }

    const sessionKey = initialItem
      ? `edit:${initialItem.id}:${initialItem.updatedAt || ''}`
      : duplicateFrom
      ? `dup:${duplicateFrom.id}`
      : 'new';
    if (wasOpenRef.current && initSessionKeyRef.current === sessionKey) {
      return;
    }
    wasOpenRef.current = true;
    initSessionKeyRef.current = sessionKey;
    isSubmittingRef.current = false;

    setIsEditingCompanies(false);
    setNewCompanyInput('');
    setEditingCompanyIdx(null);
    setEditingCompanyDraft('');
    setCompanyEditError('');
    setShowKmCalcModal(false);
    setPendingTransfer(null);
    setTransferAllocations({});
    setIsSavingTransfer(false);

    if (initialItem) {
      const baseDate = initialItem.date || getLocalTodayYmd();
      setEditingId(initialItem.id);
      setLinkedEntryId(initialItem.linkedEntryId);
      setLinkedProjectedId(initialItem.linkedProjectedId);
      setFormDate(baseDate);
      setFormRouteName(initialItem.routeName || 'Flex');
      setLoadedStr(String(initialItem.loadedPackages ?? 0));
      setCompanyDrafts(initCompanyDraftsFromRoute(initialItem, false));
      setDeliveredStr(String(initialItem.deliveredPackages ?? 0));
      setFailedStr(String(initialItem.failedPackages ?? 0));
      setTransferredOutStr(
        Number(initialItem.transferredOutPackages) > 0
          ? String(Math.floor(Number(initialItem.transferredOutPackages)))
          : ''
      );
      setTransferredInCount(Math.max(0, Math.floor(Number(initialItem.transferredInPackages) || 0)));
      setRateStr(initialItem.ratePerPackage ? String(initialItem.ratePerPackage) : '');
      setHasBonus(Boolean(initialItem.hasBonus));
      setBonusType(initialItem.bonusType || 'fixed');
      setBonusValueStr(initialItem.bonusValue ? String(initialItem.bonusValue) : '');
      setBonusReason(initialItem.bonusReason || '');
      setNotes(initialItem.notes || '');
      setPaymentDate(
        initialItem.paymentDate || getSuggestedBiweeklyDate(baseDate, 'next10or25')
      );
      setPaymentDateManual(Boolean(initialItem.paymentDate));
      setExpandedCarriers({ jtExpress: false, anjun: false, imile: false });
      setRouteKmStr(initialItem.routeKm && initialItem.routeKm > 0 ? String(initialItem.routeKm) : '');
      setFormError('');
      return;
    }

    if (duplicateFrom) {
      const todayYmd = getLocalTodayYmd();
      setEditingId(null);
      setLinkedEntryId(undefined);
      setLinkedProjectedId(undefined);
      setFormDate(todayYmd);
      setFormRouteName(duplicateFrom.routeName || 'Flex');
      setLoadedStr(String(duplicateFrom.loadedPackages ?? 0));
      setCompanyDrafts(initCompanyDraftsFromRoute(duplicateFrom, true));
      setDeliveredStr(String(duplicateFrom.deliveredPackages ?? 0));
      setFailedStr(String(duplicateFrom.failedPackages ?? 0));
      setTransferredOutStr('');
      setTransferredInCount(0);
      setRateStr(duplicateFrom.ratePerPackage ? String(duplicateFrom.ratePerPackage) : '');
      setHasBonus(Boolean(duplicateFrom.hasBonus));
      setBonusType(duplicateFrom.bonusType || 'fixed');
      setBonusValueStr(duplicateFrom.bonusValue ? String(duplicateFrom.bonusValue) : '');
      setBonusReason(duplicateFrom.bonusReason || '');
      setNotes(duplicateFrom.notes || '');
      setPaymentDate(getSuggestedBiweeklyDate(todayYmd, 'next10or25'));
      setPaymentDateManual(false);
      setExpandedCarriers({ jtExpress: false, anjun: false, imile: false });
      setRouteKmStr('');
      setFormError('');
      return;
    }

    const latestRoute = [...routes].sort((a, b) => b.date.localeCompare(a.date))[0];
    const todayYmd = getLocalTodayYmd();
    setEditingId(null);
    setLinkedEntryId(undefined);
    setLinkedProjectedId(undefined);
    setFormDate(todayYmd);
    setFormRouteName(latestRoute?.routeName || resolvedInitialPresets[0] || 'Flex');
    setLoadedStr('');
    setCompanyDrafts(makeEmptyCompanyDrafts());
    setDeliveredStr('');
    setFailedStr('');
    setTransferredOutStr('');
    setTransferredInCount(0);
    setRateStr(latestRoute?.ratePerPackage ? String(latestRoute.ratePerPackage) : '');
    setHasBonus(false);
    setBonusType('fixed');
    setBonusValueStr('');
    setBonusReason('');
    setNotes('');
    setPaymentDate(getSuggestedBiweeklyDate(todayYmd, 'next10or25'));
    setPaymentDateManual(false);
    setExpandedCarriers({ jtExpress: false, anjun: false, imile: false });
    setRouteKmStr('');
    setFormError('');
  }, [isOpen, initialItem, duplicateFrom]);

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

  const formCompanyNums = {
    jtExpress: {
      loaded: parseNonNegInt(companyDrafts.jtExpress.loaded),
      delivered: parseNonNegInt(companyDrafts.jtExpress.delivered),
      failed: parseNonNegInt(companyDrafts.jtExpress.failed),
      transferredOut: parseNonNegInt(companyDrafts.jtExpress.transferredOut),
      transferredIn: companyDrafts.jtExpress.transferredIn,
      discountAmount: Math.round(parseDecimalInput(companyDrafts.jtExpress.discountAmount) * 100) / 100,
      discountNote: companyDrafts.jtExpress.discountNote.trim(),
    },
    anjun: {
      loaded: parseNonNegInt(companyDrafts.anjun.loaded),
      delivered: parseNonNegInt(companyDrafts.anjun.delivered),
      failed: parseNonNegInt(companyDrafts.anjun.failed),
      transferredOut: parseNonNegInt(companyDrafts.anjun.transferredOut),
      transferredIn: companyDrafts.anjun.transferredIn,
      discountAmount: Math.round(parseDecimalInput(companyDrafts.anjun.discountAmount) * 100) / 100,
      discountNote: companyDrafts.anjun.discountNote.trim(),
    },
    imile: {
      loaded: parseNonNegInt(companyDrafts.imile.loaded),
      delivered: parseNonNegInt(companyDrafts.imile.delivered),
      failed: parseNonNegInt(companyDrafts.imile.failed),
      transferredOut: parseNonNegInt(companyDrafts.imile.transferredOut),
      transferredIn: companyDrafts.imile.transferredIn,
      discountAmount: Math.round(parseDecimalInput(companyDrafts.imile.discountAmount) * 100) / 100,
      discountNote: companyDrafts.imile.discountNote.trim(),
    },
  };
  const formCompanyBreakdownSum =
    formCompanyNums.jtExpress.loaded + formCompanyNums.anjun.loaded + formCompanyNums.imile.loaded;
  const formCompanyDeliveredSum =
    formCompanyNums.jtExpress.delivered +
    formCompanyNums.anjun.delivered +
    formCompanyNums.imile.delivered;
  const formCompanyFailedSum =
    formCompanyNums.jtExpress.failed + formCompanyNums.anjun.failed + formCompanyNums.imile.failed;
  const formCompanyTransferredOutSum =
    formCompanyNums.jtExpress.transferredOut +
    formCompanyNums.anjun.transferredOut +
    formCompanyNums.imile.transferredOut;
  const formDiscountAmount =
    Math.round(
      (formCompanyNums.jtExpress.discountAmount +
        formCompanyNums.anjun.discountAmount +
        formCompanyNums.imile.discountAmount) *
        100
    ) / 100;
  const anyCompanyHasDeliveredInput = FLEX_CARRIERS.some(
    c => companyDrafts[c.key].delivered !== ''
  );
  const anyCompanyHasFailedInput = FLEX_CARRIERS.some(c => companyDrafts[c.key].failed !== '');

  const formLoaded = parseNonNegInt(loadedStr);
  const formDelivered = parseNonNegInt(deliveredStr);
  const formFailed = parseNonNegInt(failedStr);
  const formTransferredOut = parseNonNegInt(transferredOutStr);
  const formRate = parseDecimalInput(rateStr);
  const formBonusValue = parseDecimalInput(bonusValueStr);
  const formBaseAmount = Math.round(formDelivered * formRate * 100) / 100;
  const formBonusAmount = hasBonus
    ? bonusType === 'per_package'
      ? Math.round(formDelivered * formBonusValue * 100) / 100
      : Math.round(formBonusValue * 100) / 100
    : 0;
  const formTotalAmount = Math.max(
    0,
    Math.round((formBaseAmount + formBonusAmount - formDiscountAmount) * 100) / 100
  );
  const formExtraDelivered =
    formLoaded > 0 && formDelivered > formLoaded + transferredInCount
      ? formDelivered - formLoaded - transferredInCount
      : 0;
  const formDenominator =
    formLoaded > 0 ? formLoaded + transferredInCount : formDelivered + formFailed + formTransferredOut;
  const formSuccessPct = formDenominator > 0 ? (formDelivered / formDenominator) * 100 : 0;

  const handleCompanyFieldChange = (
    company: FlexCarrierKey,
    field: CompanyFieldKey,
    raw: string
  ) => {
    const clean = raw.replace(/[^\d]/g, '');
    const curr = companyDrafts[company];
    const updated: CompanyDraftEntry = { ...curr, [field]: clean };

    if (field === 'loaded') {
      const nextLoaded = parseNonNegInt(clean);
      if (clean !== '' && updated.delivered !== '') {
        const currDeliv = parseNonNegInt(updated.delivered);
        const currTransf = parseNonNegInt(updated.transferredOut);
        updated.failed = String(Math.max(0, nextLoaded - currDeliv - currTransf));
      }
    } else if (field === 'delivered') {
      const nextDeliv = parseNonNegInt(clean);
      if (updated.loaded !== '') {
        const currLoaded = parseNonNegInt(updated.loaded);
        const currTransf = parseNonNegInt(updated.transferredOut);
        updated.failed = String(Math.max(0, currLoaded - nextDeliv - currTransf));
      }
    } else if (field === 'failed') {
      const nextFailed = parseNonNegInt(clean);
      if (updated.loaded !== '') {
        const currLoaded = parseNonNegInt(updated.loaded);
        const currTransf = parseNonNegInt(updated.transferredOut);
        if (currLoaded >= nextFailed + currTransf) {
          updated.delivered = String(currLoaded - nextFailed - currTransf);
        }
      }
    } else if (field === 'transferredOut') {
      const nextTransf = parseNonNegInt(clean);
      if (updated.loaded !== '' && updated.delivered !== '') {
        const currLoaded = parseNonNegInt(updated.loaded);
        const currDeliv = parseNonNegInt(updated.delivered);
        if (currLoaded >= currDeliv + nextTransf) {
          updated.failed = String(currLoaded - currDeliv - nextTransf);
        } else {
          updated.failed = '0';
          if (updated.transferredIn === 0 && currLoaded >= nextTransf) {
            updated.delivered = String(currLoaded - nextTransf);
          }
        }
      }
    }

    const nextDrafts: CompanyFormDrafts = {
      ...companyDrafts,
      [company]: updated,
    };
    setCompanyDrafts(nextDrafts);

    const hasLoaded = FLEX_CARRIERS.some(c => nextDrafts[c.key].loaded !== '');
    const hasDeliv = FLEX_CARRIERS.some(c => nextDrafts[c.key].delivered !== '');
    const hasFailed = FLEX_CARRIERS.some(c => nextDrafts[c.key].failed !== '');
    const hasTransfOut = FLEX_CARRIERS.some(c => nextDrafts[c.key].transferredOut !== '');

    const totalLoaded = FLEX_CARRIERS.reduce(
      (s, c) => s + parseNonNegInt(nextDrafts[c.key].loaded),
      0
    );
    const totalDeliv = FLEX_CARRIERS.reduce(
      (s, c) => s + parseNonNegInt(nextDrafts[c.key].delivered),
      0
    );
    const totalFailed = FLEX_CARRIERS.reduce(
      (s, c) => s + parseNonNegInt(nextDrafts[c.key].failed),
      0
    );
    const totalTransfOut = FLEX_CARRIERS.reduce(
      (s, c) => s + parseNonNegInt(nextDrafts[c.key].transferredOut),
      0
    );

    if (hasLoaded) setLoadedStr(String(totalLoaded));
    else if (field === 'loaded') setLoadedStr('');

    if (hasDeliv) setDeliveredStr(String(totalDeliv));
    else if (field === 'delivered') setDeliveredStr('');

    if (hasFailed) setFailedStr(String(totalFailed));
    else if (field === 'failed' || field === 'loaded' || field === 'delivered') {
      if (!hasDeliv) {
        // leave manual failedStr untouched when no company delivered is entered
      } else {
        setFailedStr(String(totalFailed));
      }
    }

    if (hasTransfOut) setTransferredOutStr(String(totalTransfOut));
    else if (field === 'transferredOut') setTransferredOutStr('');
  };

  const handleCompanyDiscountChange = (company: FlexCarrierKey, raw: string) => {
    const clean = raw.replace(/[^0-9.,]/g, '');
    setCompanyDrafts(prev => ({
      ...prev,
      [company]: { ...prev[company], discountAmount: clean },
    }));
  };

  const handleCompanyDiscountNoteChange = (company: FlexCarrierKey, val: string) => {
    setCompanyDrafts(prev => ({
      ...prev,
      [company]: { ...prev[company], discountNote: val },
    }));
  };

  const handleLoadedChange = (raw: string) => {
    const clean = raw.replace(/[^\d]/g, '');
    setLoadedStr(clean);
    const nextLoaded = clean ? parseInt(clean, 10) : 0;
    if (clean !== '' && deliveredStr !== '') {
      const currDeliv = parseInt(deliveredStr, 10) || 0;
      const currTransf = parseNonNegInt(transferredOutStr);
      setFailedStr(String(Math.max(0, nextLoaded - currDeliv - currTransf)));
    }
  };

  const handleDeliveredChange = (raw: string) => {
    const clean = raw.replace(/[^\d]/g, '');
    setDeliveredStr(clean);
    const nextDeliv = clean ? parseInt(clean, 10) : 0;
    if (loadedStr !== '') {
      const currLoaded = parseInt(loadedStr, 10) || 0;
      const currTransf = parseNonNegInt(transferredOutStr);
      setFailedStr(String(Math.max(0, currLoaded - nextDeliv - currTransf)));
    }
  };

  const handleFailedChange = (raw: string) => {
    const clean = raw.replace(/[^\d]/g, '');
    setFailedStr(clean);
    const nextFailed = clean ? parseInt(clean, 10) : 0;
    if (loadedStr !== '') {
      const currLoaded = parseInt(loadedStr, 10) || 0;
      const currTransf = parseNonNegInt(transferredOutStr);
      if (currLoaded >= nextFailed + currTransf) {
        setDeliveredStr(String(currLoaded - nextFailed - currTransf));
      }
    }
  };

  const handleTransferredOutChange = (raw: string) => {
    const clean = raw.replace(/[^\d]/g, '');
    setTransferredOutStr(clean);
    const nextTransf = clean ? parseInt(clean, 10) : 0;
    if (loadedStr !== '' && deliveredStr !== '') {
      const currLoaded = parseInt(loadedStr, 10) || 0;
      const currDeliv = parseInt(deliveredStr, 10) || 0;
      if (currLoaded >= currDeliv + nextTransf) {
        setFailedStr(String(currLoaded - currDeliv - nextTransf));
      } else {
        setFailedStr('0');
        if (transferredInCount === 0 && currLoaded >= nextTransf) {
          setDeliveredStr(String(currLoaded - nextTransf));
        }
      }
    }
  };

  const commitSaveSingleRoute = async (
    payload: PackageRouteEntry,
    options: { syncToDashboard: boolean; routeKm?: number }
  ) => {
    if (isSubmittingRef.current) return;
    isSubmittingRef.current = true;
    try {
      await onSaveRoute(payload, options);
      onSaved?.(payload.date);
      onClose();
    } finally {
      isSubmittingRef.current = false;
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
    if (!paymentDate) {
      setFormError('Selecione a data prevista de recebimento.');
      return;
    }

    const existing = editingId ? routes.find(r => r.id === editingId) : undefined;
    const nowIso = new Date().toISOString();
    const resolvedLoaded =
      formLoaded > 0
        ? formLoaded
        : formCompanyBreakdownSum > 0
        ? formCompanyBreakdownSum
        : formDelivered + formFailed + formTransferredOut;
    const parsedKm = Math.max(0, Math.round(parseDecimalInput(routeKmStr) * 100) / 100);
    const resolvedBreakdown: PackageCompanyBreakdown | undefined =
      formCompanyBreakdownSum > 0
        ? {
            ...(formCompanyNums.jtExpress.loaded > 0
              ? { jtExpress: formCompanyNums.jtExpress.loaded }
              : {}),
            ...(formCompanyNums.anjun.loaded > 0 ? { anjun: formCompanyNums.anjun.loaded } : {}),
            ...(formCompanyNums.imile.loaded > 0 ? { imile: formCompanyNums.imile.loaded } : {}),
          }
        : undefined;

    const nextCompanyStats: PackageCompanyStatsMap = {};
    let hasAnyStatEntry = false;
    for (const c of FLEX_CARRIERS) {
      const st = formCompanyNums[c.key];
      const hasCompanyEntry =
        st.loaded > 0 ||
        st.delivered > 0 ||
        st.failed > 0 ||
        st.transferredOut > 0 ||
        st.transferredIn > 0 ||
        st.discountAmount > 0 ||
        Boolean(st.discountNote);
      if (hasCompanyEntry) {
        hasAnyStatEntry = true;
        const entry: PackageCompanyStats = {
          loaded: st.loaded,
          delivered: st.delivered,
          failed: st.failed,
          ...(st.transferredOut > 0 ? { transferredOut: st.transferredOut } : {}),
          ...(st.transferredIn > 0 ? { transferredIn: st.transferredIn } : {}),
          ...(st.discountAmount > 0 ? { discountAmount: st.discountAmount } : {}),
          ...(st.discountNote ? { discountNote: st.discountNote } : {}),
        };
        nextCompanyStats[c.key] = entry;
      }
    }

    const payload: PackageRouteEntry = {
      id: editingId || `pkg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      date: formDate,
      routeName: formRouteName.trim() || 'Rota Flex',
      loadedPackages: resolvedLoaded,
      loadedByCompany: resolvedBreakdown,
      companyStats: hasAnyStatEntry ? nextCompanyStats : undefined,
      deliveredPackages: formDelivered,
      failedPackages: formFailed,
      transferredOutPackages: formTransferredOut > 0 ? formTransferredOut : undefined,
      transferredInPackages: transferredInCount > 0 ? transferredInCount : undefined,
      discountAmount: formDiscountAmount > 0 ? formDiscountAmount : undefined,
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
      linkedEntryId: linkedEntryId,
      isFuturePayment: true,
      paymentDate,
      linkedProjectedId,
      createdAt: existing?.createdAt || nowIso,
      updatedAt: nowIso,
    };

    const saveOptions = {
      syncToDashboard: false,
      routeKm: parsedKm,
    };

    // Quando entregues > carregados (+ já recebidos por transferência), abre o modal para transferir pacotes "Sem Sucesso" de outro dia
    if (resolvedLoaded > 0 && formDelivered > resolvedLoaded + transferredInCount) {
      const extraPackages = formDelivered - resolvedLoaded - transferredInCount;
      const targetCompany = payload.routeName.trim().toLowerCase();
      const candidates = routes
        .filter(r => r.id !== payload.id && (Number(r.failedPackages) || 0) > 0)
        .sort((a, b) => {
          const aPrior = a.date < payload.date ? 0 : a.date === payload.date ? 1 : 2;
          const bPrior = b.date < payload.date ? 0 : b.date === payload.date ? 1 : 2;
          if (aPrior !== bPrior) return aPrior - bPrior;

          const aDist = Math.abs(diffDaysLocalYmd(a.date, payload.date));
          const bDist = Math.abs(diffDaysLocalYmd(b.date, payload.date));
          if (aDist !== bDist) return aDist - bDist;

          const aSameCo = (a.routeName || '').trim().toLowerCase() === targetCompany ? 0 : 1;
          const bSameCo = (b.routeName || '').trim().toLowerCase() === targetCompany ? 0 : 1;
          return aSameCo - bSameCo;
        });

      const initialAlloc: Record<string, number> = {};
      let remaining = extraPackages;
      for (const c of candidates) {
        if (remaining <= 0) {
          initialAlloc[c.id] = 0;
          continue;
        }
        const avail = Math.max(0, Number(c.failedPackages) || 0);
        const take = Math.min(avail, remaining);
        initialAlloc[c.id] = take;
        remaining -= take;
      }

      setTransferAllocations(initialAlloc);
      setPendingTransfer({
        targetPayload: payload,
        targetOptions: saveOptions,
        extraPackages,
        candidates,
      });
      return;
    }

    await commitSaveSingleRoute(payload, saveOptions);
  };

  const totalAllocatedTransfer = pendingTransfer
    ? pendingTransfer.candidates.reduce(
        (sum, c) => sum + (Number(transferAllocations[c.id]) || 0),
        0
      )
    : 0;

  const setCandidateAllocation = (candidate: PackageRouteEntry, requestedQty: number) => {
    if (!pendingTransfer) return;
    const maxAvail = Math.max(0, Number(candidate.failedPackages) || 0);
    const otherSum = pendingTransfer.candidates.reduce(
      (sum, c) => (c.id === candidate.id ? sum : sum + (Number(transferAllocations[c.id]) || 0)),
      0
    );
    const maxByExtra = Math.max(0, pendingTransfer.extraPackages - otherSum);
    const clamped = Math.max(0, Math.min(maxAvail, maxByExtra, Math.floor(requestedQty) || 0));
    setTransferAllocations(prev => ({
      ...prev,
      [candidate.id]: clamped,
    }));
  };

  const handleConfirmTransferAndSave = async () => {
    if (!pendingTransfer || isSavingTransfer) return;
    const { targetPayload, targetOptions, candidates } = pendingTransfer;
    if (totalAllocatedTransfer <= 0) {
      await commitSaveSingleRoute(targetPayload, targetOptions);
      return;
    }

    setIsSavingTransfer(true);
    try {
      const nowIso = new Date().toISOString();
      const targetDateShort = formatShortBr(targetPayload.date);
      const sourceUpdates: PackageRouteEntry[] = [];
      const transferredSourceLabels: string[] = [];

      for (const src of candidates) {
        const qty = Number(transferAllocations[src.id]) || 0;
        if (qty <= 0) continue;

        const oldFailed = Math.max(0, Number(src.failedPackages) || 0);
        const oldLoaded = Math.max(0, Number(src.loadedPackages) || 0);
        const oldTransferredOut = Math.max(0, Number(src.transferredOutPackages) || 0);
        const nextFailed = Math.max(0, oldFailed - qty);
        const nextTransferredOut = oldTransferredOut + qty;

        let nextSrcCompanyStats: PackageCompanyStatsMap | undefined = src.companyStats;
        const transferredCompanyNames: string[] = [];
        if (src.companyStats) {
          const updatedStats: PackageCompanyStatsMap = { ...src.companyStats };
          let remainingToDeduct = qty;
          for (const c of FLEX_CARRIERS) {
            const st = updatedStats[c.key];
            if (!st || remainingToDeduct <= 0) continue;
            const availCoFailed = Math.max(0, Number(st.failed) || 0);
            if (availCoFailed <= 0) continue;
            const take = Math.min(availCoFailed, remainingToDeduct);
            updatedStats[c.key] = {
              ...st,
              loaded: Math.max(0, Number(st.loaded) || 0),
              failed: availCoFailed - take,
              transferredOut: (Number(st.transferredOut) || 0) + take,
            };
            remainingToDeduct -= take;
            transferredCompanyNames.push(`${c.label}: ${take}`);
          }
          nextSrcCompanyStats = updatedStats;
        }

        const coDetailSuffix =
          transferredCompanyNames.length > 0 ? ` (${transferredCompanyNames.join(', ')})` : '';
        const transferOutNote = `${qty} ${qty === 1 ? 'pct sem sucesso transferido' : 'pcts sem sucesso transferidos'} p/ ${targetDateShort}${coDetailSuffix}`;
        const nextSrcNotes = src.notes
          ? src.notes.includes(transferOutNote)
            ? src.notes
            : `${src.notes} · ${transferOutNote}`
          : transferOutNote;

        sourceUpdates.push({
          ...src,
          loadedPackages: oldLoaded,
          failedPackages: nextFailed,
          transferredOutPackages: nextTransferredOut,
          companyStats: nextSrcCompanyStats,
          notes: nextSrcNotes,
          updatedAt: nowIso,
        });
        transferredSourceLabels.push(`${qty} de ${formatShortBr(src.date)}`);
      }

      const transferInNote = `Recebeu +${totalAllocatedTransfer} ${totalAllocatedTransfer === 1 ? 'pct' : 'pcts'} sem sucesso (${transferredSourceLabels.join(', ')})`;
      const nextTargetNotes = targetPayload.notes
        ? targetPayload.notes.includes(transferInNote)
          ? targetPayload.notes
          : `${targetPayload.notes} · ${transferInNote}`
        : transferInNote;

      let nextTargetCompanyStats = targetPayload.companyStats;
      if (targetPayload.companyStats) {
        const updatedTargetStats: PackageCompanyStatsMap = { ...targetPayload.companyStats };
        const overDeliveredCarrier = FLEX_CARRIERS.find(c => {
          const st = updatedTargetStats[c.key];
          return st && st.delivered > st.loaded + (st.transferredIn || 0);
        });
        if (overDeliveredCarrier) {
          const st = updatedTargetStats[overDeliveredCarrier.key]!;
          updatedTargetStats[overDeliveredCarrier.key] = {
            ...st,
            transferredIn: (Number(st.transferredIn) || 0) + totalAllocatedTransfer,
          };
          nextTargetCompanyStats = updatedTargetStats;
        }
      }

      const updatedTarget: PackageRouteEntry = {
        ...targetPayload,
        loadedPackages: targetPayload.loadedPackages,
        transferredInPackages:
          (Number(targetPayload.transferredInPackages) || 0) + totalAllocatedTransfer,
        companyStats: nextTargetCompanyStats,
        notes: nextTargetNotes,
        updatedAt: nowIso,
      };

      const batchItems: PackageRouteBatchItem[] = [
        ...sourceUpdates.map(src => ({ route: src })),
        { route: updatedTarget, options: targetOptions },
      ];

      if (onSaveRoutesBatch) {
        await onSaveRoutesBatch(batchItems);
      } else {
        for (const item of batchItems) {
          await onSaveRoute(
            item.route,
            item.options || {
              syncToDashboard: Boolean(item.route.linkedEntryId),
              routeKm: item.route.routeKm,
            }
          );
        }
      }

      setPendingTransfer(null);
      onSaved?.(updatedTarget.date);
      onClose();
    } finally {
      setIsSavingTransfer(false);
    }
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
                onChange={e => {
                  const nextDate = e.target.value;
                  setFormDate(nextDate);
                  if (!paymentDateManual && nextDate) {
                    setPaymentDate(getSuggestedBiweeklyDate(nextDate, 'next10or25'));
                  }
                }}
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

          {/* Pacotes Carregados / Entregues / Sem Sucesso / Transferidos */}
          <div className={`rounded-2xl p-3.5 sm:p-4 border ${formExtraDelivered > 0 ? 'border-sky-500/50' : dividerBorder} flex flex-col gap-3`}>
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-xs font-black uppercase tracking-wider">Contagem de Pacotes</span>
              <span
                className={`text-xs font-bold tabular-nums ${
                  formExtraDelivered > 0 ? 'text-sky-400' : 'text-emerald-400'
                }`}
              >
                {formExtraDelivered > 0
                  ? `Aproveitamento: ${formSuccessPct.toFixed(0)}% (+${formExtraDelivered} a mais)`
                  : `Aproveitamento: ${formSuccessPct.toFixed(1)}%`}
              </span>
            </div>

            {/* Contagem separada por Empresa (J&T Express, Anjun, iMile) — recolhida por padrão */}
            <div className={`rounded-xl p-3 border ${isDark ? 'border-white/[0.08] bg-white/[0.015]' : 'border-slate-200/80 bg-slate-50/40'} flex flex-col gap-2`}>
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div>
                  <span className={`text-[11px] font-semibold tracking-tight ${mutedText}`}>
                    Pacotes por empresa
                  </span>
                  <div className={`text-[10px] ${mutedText}`}>
                    Toque em uma empresa para expandir e preencher
                  </div>
                </div>
                {(formCompanyBreakdownSum > 0 || anyCompanyHasDeliveredInput || anyCompanyHasFailedInput) && (
                  <span className="text-[11px] font-semibold tabular-nums text-[#FF6A1A]">
                    {formCompanyBreakdownSum} carreg. · {formCompanyDeliveredSum} entr. · {formCompanyFailedSum} s/ suc.
                    {formCompanyTransferredOutSum > 0 ? ` · ${formCompanyTransferredOutSum} transf.` : ''}
                  </span>
                )}
              </div>

              <div className="flex flex-col gap-1.5">
                {FLEX_CARRIERS.map(carrier => {
                  const draft = companyDrafts[carrier.key];
                  const nums = formCompanyNums[carrier.key];
                  const isExpanded = Boolean(expandedCarriers[carrier.key]);
                  const hasActive =
                    nums.loaded > 0 ||
                    nums.delivered > 0 ||
                    nums.failed > 0 ||
                    nums.transferredOut > 0 ||
                    nums.transferredIn > 0 ||
                    nums.discountAmount > 0 ||
                    Boolean(nums.discountNote);
                  const coDenom =
                    nums.loaded > 0
                      ? nums.loaded + nums.transferredIn
                      : nums.delivered + nums.failed + nums.transferredOut;
                  const coPct = coDenom > 0 ? (nums.delivered / coDenom) * 100 : 0;

                  return (
                    <div
                      key={carrier.key}
                      className={`rounded-xl border overflow-hidden transition-colors ${
                        hasActive
                          ? carrier.accentBorder
                          : isDark
                          ? 'border-white/[0.08] bg-white/[0.02]'
                          : 'border-slate-200/80 bg-white'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedCarriers(prev => ({
                            ...prev,
                            [carrier.key]: !prev[carrier.key],
                          }))
                        }
                        aria-expanded={isExpanded}
                        className={`w-full px-3 py-2.5 flex items-center justify-between gap-2 text-left cursor-pointer transition-colors ${
                          isDark ? 'hover:bg-white/[0.03]' : 'hover:bg-slate-50/80'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                          <FlexCarrierLogo company={carrier.key} size="md" />
                          <div className="min-w-0 flex-1">
                            <div className={`text-xs sm:text-[13px] font-semibold truncate ${hasActive ? carrier.accentText : ''}`}>
                              {carrier.label}
                            </div>
                            <div className={`text-[10px] truncate tabular-nums mt-0.5 ${mutedText}`}>
                              {hasActive ? (
                                <>
                                  {nums.loaded} carreg. · {nums.delivered} entr.
                                  {nums.failed > 0 ? ` · ${nums.failed} s/ suc.` : ''}
                                  {nums.transferredOut > 0 ? ` · ${nums.transferredOut} transf.` : ''}
                                  {nums.transferredIn > 0 ? ` · +${nums.transferredIn} rec.` : ''}
                                </>
                              ) : (
                                'Toque para preencher'
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0 tabular-nums">
                          {nums.discountAmount > 0 && (
                            <span className="text-[11px] font-semibold text-rose-500 dark:text-rose-400">
                              -{fmtMoney(nums.discountAmount)}
                            </span>
                          )}
                          {coDenom > 0 && (
                            <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                              {coPct.toFixed(0)}%
                            </span>
                          )}
                          <span
                            className={`w-6 h-6 rounded-lg border flex items-center justify-center transition-transform ${
                              isDark ? 'border-white/[0.1] bg-white/[0.03]' : 'border-slate-200 bg-slate-50'
                            } ${isExpanded ? 'rotate-180' : ''}`}
                          >
                            <ChevronDown className={`w-3.5 h-3.5 ${mutedText}`} />
                          </span>
                        </div>
                      </button>

                      {isExpanded && (
                        <div className={`px-3 pb-3 pt-2.5 border-t ${isDark ? 'border-white/[0.06]' : 'border-slate-200/70'} flex flex-col gap-2.5`}>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                            <div>
                              <label className={`block text-[10px] font-semibold mb-1 ${mutedText}`}>
                                Carregados
                              </label>
                              <input
                                type="text"
                                inputMode="numeric"
                                value={draft.loaded}
                                onChange={e =>
                                  handleCompanyFieldChange(carrier.key, 'loaded', e.target.value)
                                }
                                placeholder="0"
                                className={`w-full min-h-[38px] px-2.5 py-1 rounded-lg text-sm font-bold tabular-nums outline-none ${inputSurface}`}
                              />
                            </div>

                            <div>
                              <label className="block text-[10px] font-semibold mb-1 text-emerald-600 dark:text-emerald-400">
                                Entregues
                              </label>
                              <input
                                type="text"
                                inputMode="numeric"
                                value={draft.delivered}
                                onChange={e =>
                                  handleCompanyFieldChange(carrier.key, 'delivered', e.target.value)
                                }
                                placeholder="0"
                                className={`w-full min-h-[38px] px-2.5 py-1 rounded-lg text-sm font-bold tabular-nums outline-none ${inputSurface}`}
                              />
                            </div>

                            <div>
                              <label className="block text-[10px] font-semibold mb-1 text-rose-600 dark:text-rose-400">
                                Sem Sucesso
                              </label>
                              <input
                                type="text"
                                inputMode="numeric"
                                value={draft.failed}
                                onChange={e =>
                                  handleCompanyFieldChange(carrier.key, 'failed', e.target.value)
                                }
                                placeholder="0"
                                className={`w-full min-h-[38px] px-2.5 py-1 rounded-lg text-sm font-bold tabular-nums outline-none ${inputSurface}`}
                              />
                            </div>

                            <div>
                              <label className="block text-[10px] font-semibold mb-1 text-sky-600 dark:text-sky-400">
                                Transferidos
                              </label>
                              <input
                                type="text"
                                inputMode="numeric"
                                value={draft.transferredOut}
                                onChange={e =>
                                  handleCompanyFieldChange(carrier.key, 'transferredOut', e.target.value)
                                }
                                placeholder="0"
                                className={`w-full min-h-[38px] px-2.5 py-1 rounded-lg text-sm font-bold tabular-nums outline-none ${inputSurface}`}
                              />
                            </div>
                          </div>

                          {/* Desconto e observação do desconto por empresa */}
                          <div className={`grid grid-cols-1 sm:grid-cols-[145px_1fr] gap-2 pt-2 border-t ${isDark ? 'border-white/[0.06]' : 'border-slate-200/70'}`}>
                            <div>
                              <label className="block text-[10px] font-semibold mb-1 text-rose-600 dark:text-rose-400">
                                Desconto (R$)
                              </label>
                              <div className="relative">
                                <span className={`absolute left-2.5 top-1/2 -translate-y-1/2 text-[11px] font-semibold ${mutedText}`}>
                                  R$
                                </span>
                                <input
                                  type="text"
                                  inputMode="decimal"
                                  value={draft.discountAmount}
                                  onChange={e => handleCompanyDiscountChange(carrier.key, e.target.value)}
                                  placeholder="0,00"
                                  className={`w-full min-h-[38px] pl-8 pr-2.5 py-1 rounded-lg text-sm font-bold tabular-nums outline-none ${inputSurface}`}
                                />
                              </div>
                            </div>

                            <div>
                              <label className={`block text-[10px] font-semibold mb-1 ${mutedText}`}>
                                Obs. do Desconto ({carrier.shortLabel})
                              </label>
                              <input
                                type="text"
                                value={draft.discountNote}
                                onChange={e => handleCompanyDiscountNoteChange(carrier.key, e.target.value)}
                                placeholder="Ex: Perda de pacote, avaria..."
                                className={`w-full min-h-[38px] px-2.5 py-1 rounded-lg text-xs outline-none ${inputSurface}`}
                              />
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-0.5">
              <span className={`text-[11px] font-black uppercase tracking-wider ${mutedText}`}>
                Total Geral do Dia
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div>
                <label className={`block text-[11px] font-bold mb-1 ${mutedText}`}>Carregados</label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={loadedStr}
                  onChange={e => handleLoadedChange(e.target.value)}
                  placeholder="101"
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
                  placeholder="98"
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
                  placeholder="0"
                  className={`w-full min-h-[44px] px-3 py-2 rounded-xl text-base font-black tabular-nums outline-none ${inputSurface}`}
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold mb-1 text-sky-400">Transferidos</label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={transferredOutStr}
                  onChange={e => handleTransferredOutChange(e.target.value)}
                  placeholder="0"
                  className={`w-full min-h-[44px] px-3 py-2 rounded-xl text-base font-black tabular-nums outline-none ${inputSurface}`}
                />
              </div>
            </div>

            {(formTransferredOut > 0 || transferredInCount > 0) && (
              <div className={`rounded-xl px-3 py-2 border text-[11px] tabular-nums flex items-center gap-2 flex-wrap ${dividerBorder} ${mutedText}`}>
                <ArrowRightLeft className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                {formTransferredOut > 0 && (
                  <span>
                    Carregados mantido em <strong className={isDark ? 'text-white' : 'text-slate-900'}>{formLoaded}</strong> ·{' '}
                    <strong className="text-emerald-400">{formDelivered} entr.</strong> ·{' '}
                    <strong className="text-rose-400">{formFailed} sem sucesso</strong> ·{' '}
                    <strong className="text-sky-400">{formTransferredOut} transf.</strong>
                  </span>
                )}
                {transferredInCount > 0 && (
                  <span className="text-sky-400 font-semibold">
                    +{transferredInCount} {transferredInCount === 1 ? 'pacote recebido' : 'pacotes recebidos'} por transferência
                  </span>
                )}
              </div>
            )}

            {formExtraDelivered > 0 && (
              <div className="rounded-xl p-2.5 border border-sky-500/35 text-xs text-sky-400 flex items-start gap-2">
                <ArrowRightLeft className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  Você lançou <strong className="tabular-nums">{formExtraDelivered}</strong>{' '}
                  {formExtraDelivered === 1 ? 'pacote entregue a mais' : 'pacotes entregues a mais'} que os{' '}
                  <strong className="tabular-nums">{formLoaded}</strong> carregados. Ao salvar, você poderá transferir pacotes sem sucesso de outro dia.
                </span>
              </div>
            )}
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
                {formDiscountAmount > 0 ? (
                  <span className="text-rose-400 font-semibold">
                    {' '}
                    - Desc. {fmtMoney(formDiscountAmount)}
                  </span>
                ) : null}
              </div>
            </div>
            <div className="text-2xl font-black text-[#FF6A1A] tabular-nums">
              {fmtMoney(formTotalAmount)}
            </div>
          </div>

          {/* Modo de Recebimento: Somente Pagamento Futuro */}
          <div
            className={`rounded-xl p-3.5 border flex flex-col gap-3 ${
              isDark ? 'border-sky-500/25 bg-sky-500/[0.04]' : 'border-sky-200/80 bg-sky-50/50'
            }`}
          >
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 shrink-0 text-sky-500 dark:text-sky-400" />
                <div>
                  <div className="text-xs font-semibold tracking-tight">
                    Modo de recebimento · Pagamento futuro
                  </div>
                  <div className={`text-[11px] ${mutedText}`}>
                    Dias 10 e 25 (domingo ou feriado nacional passa para o dia seguinte)
                  </div>
                </div>
              </div>
            </div>

            <div className={`flex flex-col gap-2.5 pt-2.5 border-t ${isDark ? 'border-white/[0.08]' : 'border-sky-200/70'}`}>
              <div>
                <label className="block text-[11px] font-semibold mb-1.5 text-sky-600 dark:text-sky-400">
                  Data prevista de recebimento
                </label>
                <input
                  type="date"
                  value={paymentDate}
                  onChange={e => {
                    setPaymentDate(e.target.value);
                    setPaymentDateManual(true);
                  }}
                  required
                  className={`w-full min-h-[42px] px-3 py-2 rounded-xl text-sm font-semibold outline-none ${inputSurface}`}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <span className={`text-[11px] font-medium ${mutedText}`}>Atalhos automáticos:</span>
                <div className="grid grid-cols-2 gap-2">
                  {([10, 25] as const).map(targetDay => {
                    const info = getPaydayShortcutInfo(formDate, targetDay);
                    const isSelected = paymentDate === info.date;
                    return (
                      <button
                        key={targetDay}
                        type="button"
                        onClick={() => {
                          setPaymentDate(info.date);
                          setPaymentDateManual(true);
                        }}
                        className={`px-3 py-2 rounded-xl border text-left cursor-pointer transition-colors tabular-nums ${
                          isSelected
                            ? isDark
                              ? 'border-sky-500/60 bg-sky-500/15 text-sky-300'
                              : 'border-sky-500 bg-sky-100/80 text-sky-900'
                            : isDark
                            ? 'border-white/[0.1] bg-white/[0.025] text-slate-300 hover:border-sky-500/40'
                            : 'border-slate-200 bg-white text-slate-700 hover:border-sky-400'
                        }`}
                      >
                        <div className="text-xs font-semibold flex items-center justify-between gap-1">
                          <span>Dia {targetDay}</span>
                          <span>{formatShortBr(info.date)}</span>
                        </div>
                        <div className={`text-[10px] mt-0.5 truncate ${isSelected ? 'opacity-85' : mutedText}`}>
                          {info.wasAdjusted
                            ? `Ajustado (${info.reason})`
                            : formatDatePt(info.date).split(' · ')[1] || 'Data útil'}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className={`rounded-lg px-2.5 py-2 border text-[11px] leading-relaxed ${
                isDark
                  ? 'border-sky-500/20 bg-sky-500/[0.05] text-sky-300'
                  : 'border-sky-200 bg-white/80 text-sky-800'
              }`}>
                Esta rota entra em <strong>Lançamentos Futuros</strong> para{' '}
                <strong className="tabular-nums">{paymentDate ? formatFullBr(paymentDate) : 'a data informada'}</strong> (não soma no histórico atual até o recebimento).
              </div>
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

      {pendingTransfer && (
        <div
          className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => !isSavingTransfer && setPendingTransfer(null)}
        >
          <div
            onClick={e => e.stopPropagation()}
            className={`w-full max-w-lg rounded-t-3xl sm:rounded-3xl p-4 sm:p-6 max-h-[90vh] overflow-y-auto flex flex-col gap-4 ${modalSurface}`}
          >
            <div className={`flex items-center justify-between gap-3 pb-3 border-b ${dividerBorder}`}>
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl border border-sky-500/40 flex items-center justify-center text-sky-400 shrink-0">
                  <ArrowRightLeft className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm sm:text-base font-black truncate">
                    Transferir Pacotes Sem Sucesso
                  </h3>
                  <p className={`text-[11px] sm:text-xs ${mutedText}`}>
                    Transfira pacotes pendentes de outro dia para completar o saldo de entregas
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={isSavingTransfer}
                onClick={() => setPendingTransfer(null)}
                aria-label="Voltar para edição"
                className={`min-h-[38px] min-w-[38px] rounded-xl border flex items-center justify-center cursor-pointer shrink-0 ${dividerBorder}`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Resumo do dia de destino (onde teve pacotes entregues a mais) */}
            <div className="rounded-2xl p-3.5 border border-[#FF6A1A]/40 flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-xs font-black text-[#FF6A1A]">
                  Dia destino: {formatDatePt(pendingTransfer.targetPayload.date)}
                </span>
                <span className="text-xs font-bold tabular-nums text-sky-400">
                  +{pendingTransfer.extraPackages}{' '}
                  {pendingTransfer.extraPackages === 1 ? 'pacote a mais' : 'pacotes a mais'}
                </span>
              </div>
              <div className={`text-xs tabular-nums ${mutedText}`}>
                {pendingTransfer.targetPayload.routeName} · Carregados:{' '}
                <strong className={isDark ? 'text-slate-100' : 'text-slate-900'}>
                  {pendingTransfer.targetPayload.loadedPackages}
                </strong>{' '}
                · Entregues:{' '}
                <strong className="text-emerald-400">
                  {pendingTransfer.targetPayload.deliveredPackages}
                </strong>
              </div>
            </div>

            {pendingTransfer.candidates.length === 0 ? (
              <div className={`rounded-2xl p-4 border text-xs leading-relaxed ${dividerBorder} ${mutedText}`}>
                Nenhuma outra rota possui pacotes <strong>Sem Sucesso</strong> pendentes para transferir. Você pode salvar este dia normalmente com{' '}
                <strong className="tabular-nums">
                  {pendingTransfer.targetPayload.deliveredPackages}
                </strong>{' '}
                entregues.
              </div>
            ) : (
              <>
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className={`text-[11px] font-bold uppercase tracking-wider ${mutedText}`}>
                      Rotas com pacotes Sem Sucesso
                    </span>
                    <span className="text-xs font-bold tabular-nums text-sky-400">
                      Selecionado: {totalAllocatedTransfer} / {pendingTransfer.extraPackages}
                    </span>
                  </div>

                  <div className="flex flex-col gap-2 max-h-60 overflow-y-auto pr-0.5">
                    {pendingTransfer.candidates.map(cand => {
                      const availFailed = Math.max(0, Number(cand.failedPackages) || 0);
                      const qty = Number(transferAllocations[cand.id]) || 0;
                      const isPrevious = cand.date < pendingTransfer.targetPayload.date;
                      const sameCompany =
                        (cand.routeName || '').trim().toLowerCase() ===
                        pendingTransfer.targetPayload.routeName.trim().toLowerCase();
                      const otherSum = totalAllocatedTransfer - qty;
                      const maxSelectable = Math.min(
                        availFailed,
                        Math.max(0, pendingTransfer.extraPackages - otherSum)
                      );

                      return (
                        <div
                          key={cand.id}
                          className={`rounded-2xl p-3 border flex flex-col gap-2.5 transition-colors ${
                            qty > 0 ? 'border-sky-500/60' : dividerBorder
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-xs sm:text-sm font-black truncate">
                                {cand.routeName} · {formatDatePt(cand.date)}
                              </div>
                              <div className={`text-[11px] tabular-nums mt-0.5 ${mutedText}`}>
                                Carregados: {cand.loadedPackages} · Entregues: {cand.deliveredPackages} ·{' '}
                                <span className="text-rose-400 font-bold">
                                  Sem Sucesso: {availFailed}
                                </span>
                                {isPrevious ? ' · Dia anterior' : ''}
                                {sameCompany ? ' · Mesma empresa' : ''}
                              </div>
                              {cand.companyStats && (
                                (() => {
                                  const failedByCo = FLEX_CARRIERS.filter(
                                    c => (Number(cand.companyStats?.[c.key]?.failed) || 0) > 0
                                  ).map(
                                    c =>
                                      `${c.shortLabel}: ${Math.floor(
                                        Number(cand.companyStats?.[c.key]?.failed) || 0
                                      )}`
                                  );
                                  if (failedByCo.length === 0) return null;
                                  return (
                                    <div className="text-[10px] font-bold text-rose-400/90 tabular-nums mt-0.5">
                                      Sem sucesso por empresa: {failedByCo.join(' · ')}
                                    </div>
                                  );
                                })()
                              )}
                            </div>

                            {maxSelectable > 0 && qty < maxSelectable && (
                              <button
                                type="button"
                                onClick={() => setCandidateAllocation(cand, maxSelectable)}
                                className="min-h-[30px] px-2.5 py-1 rounded-lg border border-sky-500/50 text-sky-400 text-[11px] font-bold cursor-pointer whitespace-nowrap shrink-0"
                              >
                                Usar {maxSelectable}
                              </button>
                            )}
                          </div>

                          <div className="flex items-center justify-between gap-2">
                            <span className={`text-xs font-semibold ${mutedText}`}>
                              Transferir para {formatShortBr(pendingTransfer.targetPayload.date)}:
                            </span>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setCandidateAllocation(cand, qty - 1)}
                                disabled={qty <= 0}
                                className={`min-h-[36px] min-w-[36px] rounded-xl border text-sm font-black flex items-center justify-center cursor-pointer disabled:opacity-40 ${dividerBorder}`}
                              >
                                -
                              </button>
                              <input
                                type="text"
                                inputMode="numeric"
                                value={String(qty)}
                                onChange={e =>
                                  setCandidateAllocation(cand, parseNonNegInt(e.target.value))
                                }
                                className={`w-14 min-h-[36px] px-2 py-1 rounded-xl text-center text-sm font-black tabular-nums outline-none ${inputSurface}`}
                              />
                              <button
                                type="button"
                                onClick={() => setCandidateAllocation(cand, qty + 1)}
                                disabled={qty >= maxSelectable}
                                className={`min-h-[36px] min-w-[36px] rounded-xl border text-sm font-black flex items-center justify-center cursor-pointer disabled:opacity-40 ${dividerBorder}`}
                              >
                                +
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Live Preview */}
                {totalAllocatedTransfer > 0 && (
                  <div className={`rounded-2xl p-3 border text-xs flex flex-col gap-1.5 ${dividerBorder}`}>
                    <div className="font-black text-emerald-400">
                      Prévia após transferência ({totalAllocatedTransfer}{' '}
                      {totalAllocatedTransfer === 1 ? 'pacote' : 'pacotes'}):
                    </div>
                    {pendingTransfer.candidates.map(cand => {
                      const q = Number(transferAllocations[cand.id]) || 0;
                      if (q <= 0) return null;
                      const nextSrcFailed = Math.max(0, cand.failedPackages - q);
                      const prevTransferredOut = Math.max(0, Number(cand.transferredOutPackages) || 0);
                      const nextTransferredOut = prevTransferredOut + q;
                      return (
                        <div key={cand.id} className={`flex items-center gap-1.5 flex-wrap tabular-nums ${mutedText}`}>
                          <strong className={isDark ? 'text-slate-200' : 'text-slate-800'}>
                            {formatShortBr(cand.date)}:
                          </strong>
                          <span>Sem Sucesso {cand.failedPackages}</span>
                          <ArrowRight className="w-3 h-3 text-[#FF6A1A]" />
                          <strong className="text-emerald-400">{nextSrcFailed}</strong>
                          <span>· Transferidos {prevTransferredOut}</span>
                          <ArrowRight className="w-3 h-3 text-[#FF6A1A]" />
                          <strong className="text-sky-400">{nextTransferredOut}</strong>
                          <span>· Carregados {cand.loadedPackages} (mantido)</span>
                        </div>
                      );
                    })}
                    <div className={`flex items-center gap-1.5 flex-wrap tabular-nums ${mutedText}`}>
                      <strong className="text-[#FF6A1A]">
                        {formatShortBr(pendingTransfer.targetPayload.date)}:
                      </strong>
                      <span>Carregados {pendingTransfer.targetPayload.loadedPackages}</span>
                      <span>· Entregues {pendingTransfer.targetPayload.deliveredPackages}</span>
                      <span className="text-sky-400 font-bold">
                        · +{totalAllocatedTransfer} {totalAllocatedTransfer === 1 ? 'recebido' : 'recebidos'}
                      </span>
                    </div>
                  </div>
                )}
              </>
            )}

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1">
              <button
                type="button"
                disabled={isSavingTransfer}
                onClick={() =>
                  commitSaveSingleRoute(
                    pendingTransfer.targetPayload,
                    pendingTransfer.targetOptions
                  )
                }
                className={`flex-1 min-h-[44px] px-4 py-2.5 rounded-xl border text-xs font-bold cursor-pointer whitespace-nowrap ${dividerBorder}`}
              >
                {pendingTransfer.candidates.length === 0
                  ? 'Salvar Entrega Flex'
                  : 'Salvar sem transferir'}
              </button>

              {pendingTransfer.candidates.length > 0 && (
                <button
                  type="button"
                  disabled={isSavingTransfer || totalAllocatedTransfer <= 0}
                  onClick={handleConfirmTransferAndSave}
                  className="flex-[1.5] min-h-[44px] px-4 py-2.5 rounded-xl bg-[#FF6A1A] hover:bg-[#e85b10] disabled:opacity-45 text-white text-xs sm:text-sm font-black flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                >
                  <Check className="w-4 h-4 shrink-0" />
                  <span>
                    Transferir ({totalAllocatedTransfer}) e Salvar
                  </span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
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
    let transferredOut = 0;
    let transferredIn = 0;
    let baseTotal = 0;
    let bonusTotal = 0;
    let discountTotal = 0;
    let grandTotal = 0;

    for (const r of reportRoutes) {
      loaded += Number(r.loadedPackages) || 0;
      delivered += Number(r.deliveredPackages) || 0;
      failed += Number(r.failedPackages) || 0;
      transferredOut += Number(r.transferredOutPackages) || 0;
      transferredIn += Number(r.transferredInPackages) || 0;
      baseTotal += Number(r.baseAmount) || 0;
      bonusTotal += Number(r.bonusAmount) || 0;
      discountTotal += Number(r.discountAmount) || 0;
      grandTotal += Number(r.totalAmount) || 0;
    }

    const denom = loaded > 0 ? loaded + transferredIn : delivered + failed + transferredOut;
    const successRate = denom > 0 ? (delivered / denom) * 100 : 0;

    return {
      routeCount: reportRoutes.length,
      loaded,
      delivered,
      failed,
      transferredOut,
      transferredIn,
      baseTotal,
      bonusTotal,
      discountTotal,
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
        reportStats.bonusTotal > 0 || reportStats.discountTotal > 0
          ? ` (Base ${fmtMoney(reportStats.baseTotal)}${
              reportStats.bonusTotal > 0 ? ` + Bônus ${fmtMoney(reportStats.bonusTotal)}` : ''
            }${
              reportStats.discountTotal > 0 ? ` - Desc. ${fmtMoney(reportStats.discountTotal)}` : ''
            })`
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
        const trOut = Math.max(0, Number(r.transferredOutPackages) || 0);
        const trIn = Math.max(0, Number(r.transferredInPackages) || 0);
        const disc = Math.max(0, Number(r.discountAmount) || 0);
        const den = l > 0 ? l + trIn : d + f + trOut;
        const pct = den > 0 ? (d / den) * 100 : 0;
        const transfTxt = trOut > 0 ? `, ${trOut} transf.` : '';
        const bonusTxt = r.hasBonus && r.bonusAmount > 0 ? ` + Bônus ${fmtMoney(r.bonusAmount)}` : '';
        const discTxt = disc > 0 ? ` - Desc. ${fmtMoney(disc)}` : '';
        lines.push(
          `• ${formatDatePt(r.date)} · ${r.routeName}: ${d} entregues, ${f} não entr.${transfTxt} (${pct.toFixed(
            1
          )}%) — ${fmtMoney(r.totalAmount)}${bonusTxt}${discTxt}`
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

  const copyReportTextFallback = async (): Promise<boolean> => {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareText);
        return true;
      }
    } catch {
      // Fallback para ambientes onde navigator.clipboard é bloqueado
    }
    try {
      const textarea = document.createElement('textarea');
      textarea.value = shareText;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      textarea.style.pointerEvents = 'none';
      document.body.appendChild(textarea);
      textarea.select();
      const copied = document.execCommand('copy');
      document.body.removeChild(textarea);
      return copied;
    } catch {
      return false;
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
    const copied = await copyReportTextFallback();
    if (copied) {
      showToast('Relatório copiado! Cole no WhatsApp, e-mail ou onde preferir enviar.');
    } else {
      showToast('Não foi possível compartilhar automaticamente neste dispositivo.');
    }
  };

  const reportFileTag =
    reportPeriod === 'weekly'
      ? `semana_${weekStartYmd}`
      : reportPeriod === 'biweekly'
      ? `quinzena_${fortnight.ym}_q${fortnight.half}`
      : reportPeriod === 'monthly'
      ? `mes_${reportMonth}`
      : `periodo_${normalizedCustomRange.start}_a_${normalizedCustomRange.end}`;

  const buildPrintableHtmlDocument = (): string => {
    const companyScope = companyFilter === 'all' ? 'Todas as empresas' : companyFilter;
    const rowsHtml = reportRoutes
      .map(r => {
        const l = Number(r.loadedPackages) || 0;
        const d = Number(r.deliveredPackages) || 0;
        const f = Number(r.failedPackages) || 0;
        const disc = Math.max(0, Number(r.discountAmount) || 0);
        const den = l > 0 ? l : d + f;
        const pct = den > 0 ? (d / den) * 100 : 0;
        return `<tr>
          <td>${escapeHtml(formatDatePt(r.date))}</td>
          <td><strong>${escapeHtml(r.routeName)}</strong>${disc > 0 ? `<div style="font-size:10px;color:#e11d48;font-weight:700;">-${escapeHtml(fmtMoney(disc))} desc.</div>` : ''}</td>
          <td class="num">${l.toLocaleString('pt-BR')}</td>
          <td class="num ok">${d.toLocaleString('pt-BR')}</td>
          <td class="num fail">${f.toLocaleString('pt-BR')}</td>
          <td class="num"><strong>${pct.toFixed(1)}%</strong></td>
          <td class="num">${r.bonusAmount > 0 ? escapeHtml(fmtMoney(r.bonusAmount)) : '—'}</td>
          <td class="num total"><strong>${escapeHtml(fmtMoney(r.totalAmount))}</strong></td>
        </tr>`;
      })
      .join('');

    return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <title>Relatório Flex - ${escapeHtml(periodTitle)}</title>
  <style>
    @page { size: A4 portrait; margin: 14mm 12mm; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; color: #0f172a; background: #fff; margin: 0; padding: 0; font-size: 12.5px; line-height: 1.45; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #FF6A1A; padding-bottom: 12px; margin-bottom: 16px; gap: 16px; }
    .brand { font-size: 16px; font-weight: 900; color: #FF6A1A; }
    .title { font-size: 15px; font-weight: 800; margin: 4px 0 2px; }
    .sub { font-size: 11.5px; color: #475569; }
    .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin: 16px 0; }
    .card { border: 1px solid #cbd5e1; border-radius: 10px; padding: 10px 12px; background: #f8fafc; }
    .card-label { font-size: 9.5px; font-weight: 700; text-transform: uppercase; color: #64748b; }
    .card-val { font-size: 17px; font-weight: 900; margin-top: 4px; font-variant-numeric: tabular-nums; }
    .ok { color: #059669; }
    .fail { color: #e11d48; }
    .total { color: #ea580c; }
    table { width: 100%; border-collapse: collapse; margin-top: 12px; font-size: 11.5px; }
    th { text-align: left; padding: 8px 6px; border-bottom: 2px solid #cbd5e1; font-size: 10px; text-transform: uppercase; color: #475569; }
    td { padding: 7px 6px; border-bottom: 1px solid #e2e8f0; }
    .num { text-align: right; font-variant-numeric: tabular-nums; }
    .pix-box { margin-top: 16px; padding: 10px 14px; border: 1px solid #fdba74; background: #fff7ed; border-radius: 8px; font-size: 12px; }
    .footer { margin-top: 20px; padding-top: 10px; border-top: 1px solid #cbd5e1; font-size: 10.5px; color: #64748b; display: flex; justify-content: space-between; }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <div class="brand">Mochilinha · Prestação de Contas Flex</div>
      <div class="title">RELATÓRIO DE ENTREGAS PARA PAGAMENTO</div>
      <div class="sub">Período: <strong>${escapeHtml(periodTitle)}</strong> · Empresa: <strong>${escapeHtml(companyScope)}</strong></div>
    </div>
    <div style="text-align:right; font-size:11.5px; color:#475569;">
      <div><strong>Entregador:</strong> ${escapeHtml(courierName || 'Entregador Flex')}</div>
      ${bikeModel ? `<div><strong>Veículo:</strong> ${escapeHtml(bikeModel)}</div>` : ''}
      <div><strong>Emissão:</strong> ${new Date().toLocaleDateString('pt-BR')}</div>
    </div>
  </div>
  <div class="grid">
    <div class="card"><div class="card-label">Entregas Feitas</div><div class="card-val ok">${reportStats.delivered.toLocaleString('pt-BR')}</div><div class="sub">${reportStats.loaded.toLocaleString('pt-BR')} carregados</div></div>
    <div class="card"><div class="card-label">Ganhos Acumulados</div><div class="card-val total">${escapeHtml(fmtMoney(reportStats.grandTotal))}</div><div class="sub">Base ${escapeHtml(fmtMoney(reportStats.baseTotal))}${reportStats.bonusTotal > 0 ? ` + Bônus ${escapeHtml(fmtMoney(reportStats.bonusTotal))}` : ''}${reportStats.discountTotal > 0 ? ` - Desc. ${escapeHtml(fmtMoney(reportStats.discountTotal))}` : ''}</div></div>
    <div class="card"><div class="card-label">Não Entregues</div><div class="card-val fail">${reportStats.failed.toLocaleString('pt-BR')}</div><div class="sub">Sem sucesso</div></div>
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
  };

  const printViaHiddenIframe = (htmlContent: string): boolean => {
    try {
      const iframe = document.createElement('iframe');
      iframe.setAttribute('aria-hidden', 'true');
      iframe.style.position = 'fixed';
      iframe.style.right = '0';
      iframe.style.bottom = '0';
      iframe.style.width = '0';
      iframe.style.height = '0';
      iframe.style.border = '0';
      iframe.style.opacity = '0';
      iframe.style.pointerEvents = 'none';

      const cleanup = () => {
        setTimeout(() => {
          if (iframe.parentNode) {
            iframe.parentNode.removeChild(iframe);
          }
        }, 1200);
      };

      iframe.onload = () => {
        try {
          const win = iframe.contentWindow;
          if (win) {
            win.focus();
            win.print();
          }
        } catch {
          // ignore iframe print block
        } finally {
          cleanup();
        }
      };

      document.body.appendChild(iframe);
      iframe.srcdoc = htmlContent;
      return true;
    } catch {
      return false;
    }
  };

  const handlePrintPdf = async () => {
    if (isPrinting) return;
    setIsPrinting(true);

    try {
      const companyScope = companyFilter === 'all' ? 'Todas as empresas' : companyFilter;
      const { doc, blob, fileName } = buildFlexReportPdf({
        periodTitle,
        companyScope,
        courierName,
        bikeModel,
        paymentInfo,
        fileTag: reportFileTag,
        routes: reportRoutes,
        stats: reportStats,
      });

      const isNativeAndroid = Capacitor.isNativePlatform();
      if (isNativeAndroid) {
        const pdfFile = new File([blob], fileName, { type: 'application/pdf' });
        if (
          typeof navigator !== 'undefined' &&
          typeof navigator.canShare === 'function' &&
          navigator.canShare({ files: [pdfFile] })
        ) {
          try {
            await navigator.share({
              files: [pdfFile],
              title: `Relatório Flex - ${periodTitle}`,
            });
            showToast('PDF pronto! Escolha "Imprimir" ou "Salvar" no menu do aparelho.');
            return;
          } catch (err) {
            if ((err as { name?: string })?.name === 'AbortError') return;
          }
        }
      }

      // Gera e baixa o arquivo PDF real diretamente no dispositivo/navegador (funciona inclusive em iframe e mobile)
      doc.save(fileName);

      // Em navegador desktop fora de iframe, também abre o diálogo de impressão isolado para quem quiser imprimir em papel
      const isInIframe = typeof window !== 'undefined' && window.self !== window.top;
      const isMobileUa =
        typeof navigator !== 'undefined' &&
        /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '');

      if (!isNativeAndroid && !isInIframe && !isMobileUa) {
        printViaHiddenIframe(buildPrintableHtmlDocument());
        showToast(`PDF "${fileName}" salvo e janela de impressão aberta!`);
      } else {
        showToast(`PDF "${fileName}" gerado e salvo com sucesso!`);
      }
    } catch {
      showToast('Não foi possível gerar o PDF neste momento. Tente novamente.');
    } finally {
      setTimeout(() => setIsPrinting(false), 500);
    }
  };

  const modalContent = (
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
                {reportStats.discountTotal > 0
                  ? `Desc. -${fmtMoney(reportStats.discountTotal)}`
                  : reportStats.bonusTotal > 0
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
                    const trOut = Math.max(0, Number(r.transferredOutPackages) || 0);
                    const trIn = Math.max(0, Number(r.transferredInPackages) || 0);
                    const disc = Math.max(0, Number(r.discountAmount) || 0);
                    const den = l > 0 ? l + trIn : d + f + trOut;
                    const pct = den > 0 ? (d / den) * 100 : 0;
                    return (
                      <tr key={r.id} className={`border-b ${dividerBorder}`}>
                        <td className="py-2 pr-2 whitespace-nowrap tabular-nums">
                          {formatShortBr(r.date)}
                        </td>
                        <td className="py-2 px-2 font-bold">
                          <span>{r.routeName}</span>
                          {trOut > 0 && (
                            <span className="block text-[10px] font-semibold text-sky-400 tabular-nums">
                              {trOut} transferidos
                            </span>
                          )}
                          {r.hasBonus && r.bonusAmount > 0 && (
                            <span className="block text-[10px] font-semibold text-amber-400 tabular-nums">
                              +{fmtMoney(r.bonusAmount)} bônus
                            </span>
                          )}
                          {disc > 0 && (
                            <span className="block text-[10px] font-semibold text-rose-400 tabular-nums">
                              -{fmtMoney(disc)} desconto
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

        {/* Share & Print/PDF Actions (no-print) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 no-print">
          <button
            type="button"
            onClick={handleNativeShare}
            className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#FF6A1A] hover:bg-[#e85b10] text-white text-xs sm:text-sm font-black flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <Share2 className="w-4 h-4 shrink-0" />
            <span>Compartilhar</span>
          </button>

          <button
            type="button"
            onClick={handlePrintPdf}
            disabled={isPrinting}
            className={`min-h-[44px] px-4 py-2.5 rounded-xl border text-xs sm:text-sm font-bold flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap ${dividerBorder} hover:border-sky-500 disabled:opacity-50`}
          >
            <Printer className="w-4 h-4 text-sky-400 shrink-0" />
            <span>{isPrinting ? 'Gerando PDF...' : 'Imprimir / Salvar em PDF'}</span>
          </button>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
};

export const PacotesScreen: React.FC<PacotesScreenProps> = ({
  isDark,
  routes,
  projectedRevenues,
  companyPresets,
  onUpdateCompanyPresets,
  currentOdometer,
  courierName,
  bikeModel,
  onSaveRoute,
  onSaveRoutesBatch,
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

  const subtleBorder = isDark ? 'border-white/[0.08]' : 'border-slate-200/80';
  const tileBg = isDark ? 'bg-white/[0.025]' : 'bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]';
  const trackBg = isDark ? 'bg-white/[0.07]' : 'bg-slate-200/70';
  const mutedText = isDark ? 'text-slate-400' : 'text-slate-600';
  const dividerBorder = isDark ? 'border-white/[0.08]' : 'border-slate-200/80';
  const inputSurface = isDark
    ? 'bg-white/[0.03] border border-white/[0.1] text-white focus:border-[#FF6A1A]'
    : 'bg-white border border-slate-200/90 text-slate-900 focus:border-[#FF6A1A]';

  const todayYmd = getLocalTodayYmd();
  const yesterdayYmd = addDaysYmd(todayYmd, -1);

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

  const projectedMap = useMemo(() => {
    const map = new Map<string, ProjectedRevenueItem>();
    for (const p of projectedRevenues || []) {
      map.set(String(p.id), p);
    }
    return map;
  }, [projectedRevenues]);

  const summary = useMemo(() => {
    let loaded = 0;
    let delivered = 0;
    let failed = 0;
    let transferredOut = 0;
    let transferredIn = 0;
    let baseTotal = 0;
    let bonusTotal = 0;
    let discountTotal = 0;
    let grandTotal = 0;
    let bonusRoutesCount = 0;
    let futurePendingTotal = 0;
    let futurePendingCount = 0;

    for (const r of filteredRoutes) {
      loaded += Number(r.loadedPackages) || 0;
      delivered += Number(r.deliveredPackages) || 0;
      failed += Number(r.failedPackages) || 0;
      transferredOut += Number(r.transferredOutPackages) || 0;
      transferredIn += Number(r.transferredInPackages) || 0;
      baseTotal += Number(r.baseAmount) || 0;
      bonusTotal += Number(r.bonusAmount) || 0;
      discountTotal += Math.max(0, Number(r.discountAmount) || 0);
      grandTotal += Number(r.totalAmount) || 0;
      if (r.hasBonus && (Number(r.bonusAmount) || 0) > 0) bonusRoutesCount += 1;

      if (r.isFuturePayment) {
        const linkedProj = r.linkedProjectedId ? projectedMap.get(r.linkedProjectedId) : undefined;
        const isAlreadyRealized = linkedProj?.status === 'realized' || Boolean(r.linkedEntryId);
        const isCancelled = linkedProj?.status === 'cancelled';
        if (!isAlreadyRealized && !isCancelled) {
          futurePendingTotal += Number(r.totalAmount) || 0;
          futurePendingCount += 1;
        }
      }
    }

    const denominator = loaded > 0 ? loaded + transferredIn : delivered + failed + transferredOut;
    const deliveryRatePct = denominator > 0 ? (delivered / denominator) * 100 : 0;
    const avgRatePerDelivered = delivered > 0 ? baseTotal / delivered : 0;
    const avgTotalPerDelivered = delivered > 0 ? grandTotal / delivered : 0;

    return {
      routeCount: filteredRoutes.length,
      loaded,
      delivered,
      failed,
      transferredOut,
      transferredIn,
      baseTotal,
      bonusTotal,
      discountTotal,
      grandTotal,
      bonusRoutesCount,
      futurePendingTotal,
      futurePendingCount,
      deliveryRatePct,
      avgRatePerDelivered,
      avgTotalPerDelivered,
    };
  }, [filteredRoutes, projectedMap]);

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
    <div className="flex flex-col gap-3 sm:gap-4">
      {/* Cabeçalho enxuto */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="min-w-0">
          <h1 className="text-lg sm:text-xl font-semibold tracking-tight leading-snug">
            Entregas Flex
          </h1>
          <p className={`text-[11px] sm:text-xs mt-0.5 leading-snug ${mutedText}`}>
            {summary.routeCount === 0
              ? 'Controle de pacotes carregados, entregues, bônus e recebimentos futuros.'
              : `${summary.routeCount} ${summary.routeCount === 1 ? 'rota' : 'rotas'} · ${periodMode === 'month' ? formatMonthLabel(selectedMonth) : 'Todos os meses'}`}
          </p>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {/* Seletor compacto de mês */}
          <div className={`h-8 inline-flex items-center rounded-lg border px-0.5 ${subtleBorder} ${tileBg}`}>
            {periodMode === 'month' ? (
              <>
                <button
                  type="button"
                  onClick={() => setSelectedMonth(prev => shiftMonthYm(prev, -1))}
                  aria-label="Mês anterior"
                  className={`h-7 w-7 flex items-center justify-center rounded-md cursor-pointer transition-colors ${mutedText} hover:text-current`}
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setPeriodMode('all')}
                  title="Clique para ver todos os meses"
                  className="px-2 h-7 text-[11px] font-semibold whitespace-nowrap cursor-pointer hover:text-[#FF6A1A] transition-colors"
                >
                  {formatMonthLabel(selectedMonth)}
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedMonth(prev => shiftMonthYm(prev, 1))}
                  aria-label="Próximo mês"
                  className={`h-7 w-7 flex items-center justify-center rounded-md cursor-pointer transition-colors ${mutedText} hover:text-current`}
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setPeriodMode('month')}
                className="px-2.5 h-7 text-[11px] font-semibold whitespace-nowrap cursor-pointer text-[#FF6A1A]"
              >
                Todos os meses
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setIsReportOpen(true)}
            className={`h-8 px-2.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${subtleBorder} ${tileBg} ${mutedText} hover:text-current hover:border-[#FF6A1A]/40`}
          >
            <FileText className="w-3.5 h-3.5 shrink-0" />
            <span>Relatório</span>
          </button>

          <button
            type="button"
            onClick={openCreateModal}
            className="h-8 px-3 rounded-lg bg-[#FF6A1A] hover:bg-[#e85b10] text-black text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer transition-colors"
          >
            <Plus className="w-3.5 h-3.5 stroke-[2.5] shrink-0" />
            <span>Registrar</span>
          </button>
        </div>
      </div>

      {/* KPI Grid compacto 2x2 no celular / 4 colunas no desktop */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-2.5">
        <div className={`rounded-xl border p-2.5 sm:p-3 min-w-0 ${subtleBorder} ${tileBg}`}>
          <div className={`text-[11px] font-medium truncate ${mutedText}`}>
            Carregados
          </div>
          <div className="mt-1 text-base sm:text-lg font-semibold tracking-tight tabular-nums truncate">
            {summary.loaded.toLocaleString('pt-BR')}
          </div>
          <div className={`mt-0.5 text-[10px] sm:text-[11px] truncate tabular-nums ${mutedText}`}>
            {summary.routeCount} {summary.routeCount === 1 ? 'rota' : 'rotas'}
          </div>
        </div>

        <div className={`rounded-xl border p-2.5 sm:p-3 min-w-0 ${subtleBorder} ${tileBg}`}>
          <div className={`text-[11px] font-medium truncate ${mutedText}`}>
            Entregues
          </div>
          <div className="mt-1 text-base sm:text-lg font-semibold tracking-tight tabular-nums truncate text-emerald-600 dark:text-emerald-400">
            {summary.delivered.toLocaleString('pt-BR')}
          </div>
          <div className={`mt-0.5 text-[10px] sm:text-[11px] truncate tabular-nums ${mutedText}`}>
            {summary.deliveryRatePct.toFixed(1)}% de sucesso
          </div>
        </div>

        <div className={`rounded-xl border p-2.5 sm:p-3 min-w-0 ${subtleBorder} ${tileBg}`}>
          <div className={`text-[11px] font-medium truncate ${mutedText}`}>
            Sem sucesso
          </div>
          <div className={`mt-1 text-base sm:text-lg font-semibold tracking-tight tabular-nums truncate ${summary.failed > 0 ? 'text-rose-600 dark:text-rose-400' : ''}`}>
            {summary.failed.toLocaleString('pt-BR')}
          </div>
          <div className={`mt-0.5 text-[10px] sm:text-[11px] truncate tabular-nums ${mutedText}`}>
            {(100 - summary.deliveryRatePct).toFixed(1)}%
            {summary.transferredOut > 0 ? ` · ${summary.transferredOut} transf.` : ' insucesso'}
          </div>
        </div>

        <div
          className={`rounded-xl border p-2.5 sm:p-3 min-w-0 ${
            isDark
              ? 'bg-[#FF6A1A]/[0.06] border-[#FF6A1A]/20'
              : 'bg-orange-50/70 border-orange-200/70'
          }`}
        >
          <div className={`text-[11px] font-medium truncate ${mutedText}`}>
            Total ganho
          </div>
          <div className="mt-1 text-base sm:text-lg font-semibold tracking-tight tabular-nums truncate text-[#FF6A1A]">
            {fmtMoney(summary.grandTotal)}
          </div>
          <div className={`mt-0.5 text-[10px] sm:text-[11px] truncate tabular-nums ${mutedText}`}>
            {summary.futurePendingTotal > 0
              ? `Previsto ${fmtMoney(summary.futurePendingTotal)}`
              : `Base ${fmtMoney(summary.baseTotal)}`}
            {summary.discountTotal > 0 ? ` · -${fmtMoney(summary.discountTotal)}` : ''}
          </div>
        </div>
      </div>

      {/* Médias + Busca enxuta */}
      {routes.length > 0 && (
        <div className={`rounded-xl border p-2.5 sm:p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${subtleBorder} ${tileBg}`}>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
            <span className={mutedText}>
              Média/pct{' '}
              <strong className={`font-semibold tabular-nums ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>
                {fmtMoney(summary.avgRatePerDelivered)}
              </strong>
            </span>
            <span className={mutedText}>
              Efetivo{' '}
              <strong className="font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                {fmtMoney(summary.avgTotalPerDelivered)}/pct
              </strong>
            </span>
            {summary.bonusTotal > 0 && (
              <span className={mutedText}>
                Bônus{' '}
                <strong className="font-semibold tabular-nums text-amber-600 dark:text-amber-400">
                  {fmtMoney(summary.bonusTotal)}
                </strong>
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            <div className="relative flex-1 sm:flex-initial min-w-[160px]">
              <Search className={`w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 ${mutedText}`} />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Buscar rota..."
                className={`w-full h-8 pl-8 pr-2.5 rounded-lg text-[11px] outline-none ${inputSurface}`}
              />
            </div>

            {availableRouteNames.length > 1 && (
              <select
                value={routeFilter}
                onChange={e => setRouteFilter(e.target.value)}
                className={`h-8 px-2.5 rounded-lg text-[11px] font-medium outline-none cursor-pointer ${inputSurface}`}
              >
                <option value="all">Todas</option>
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

      {/* Lista de Rotas */}
      {filteredRoutes.length === 0 ? (
        <div className={`rounded-xl border p-8 text-center flex flex-col items-center gap-2.5 ${subtleBorder} ${tileBg}`}>
          <Package className={`w-8 h-8 opacity-60 ${mutedText}`} />
          <div className="max-w-sm">
            <h2 className="text-sm font-semibold">
              {routes.length === 0
                ? 'Nenhuma entrega Flex registrada ainda'
                : 'Nenhuma entrega encontrada neste período'}
            </h2>
            <p className={`text-xs mt-1 ${mutedText}`}>
              Registre pacotes carregados, entregues, sem sucesso, valor por pacote e bônus de rota.
            </p>
          </div>
          <div className="flex items-center gap-2 mt-1 flex-wrap justify-center">
            <button
              type="button"
              onClick={openCreateModal}
              className="h-9 px-4 rounded-xl bg-[#FF6A1A] hover:bg-[#e85b10] text-black text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
              <span>Registrar primeiro dia</span>
            </button>
            {periodMode === 'month' && routes.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setPeriodMode('all');
                  setRouteFilter('all');
                  setSearchQuery('');
                }}
                className={`h-9 px-3.5 rounded-xl text-xs font-medium border cursor-pointer whitespace-nowrap ${subtleBorder} ${tileBg}`}
              >
                Ver todos os meses ({routes.length})
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-2.5">
          {filteredRoutes.map(item => {
            const loaded = Number(item.loadedPackages) || 0;
            const delivered = Number(item.deliveredPackages) || 0;
            const failed = Number(item.failedPackages) || 0;
            const transferredOut = Math.max(0, Number(item.transferredOutPackages) || 0);
            const transferredIn = Math.max(0, Number(item.transferredInPackages) || 0);
            const routeDiscount = Math.max(0, Number(item.discountAmount) || 0);
            const companyStatsNorm = normalizeCompanyStatsMap(item);
            const showCompanyBreakdown = hasAnyCompanyStats(item);
            const hasTransferCounts = transferredOut > 0 || transferredIn > 0;
            const denom = loaded > 0 ? loaded + transferredIn : delivered + failed + transferredOut;
            const pct = denom > 0 ? (delivered / denom) * 100 : 0;
            const transferredPct = denom > 0 && transferredOut > 0 ? (transferredOut / denom) * 100 : 0;
            const isConfirmingDelete = confirmDeleteId === item.id;
            const dateMeta = getFlexDateMeta(item.date);
            const isTodayRoute = item.date === todayYmd;
            const isYesterdayRoute = item.date === yesterdayYmd;

            const dateBoxClass = isTodayRoute
              ? isDark
                ? 'border-[#FF6A1A]/35 bg-[#FF6A1A]/10 text-[#FF6A1A]'
                : 'border-orange-300 bg-orange-50 text-[#FF6A1A]'
              : isYesterdayRoute
              ? isDark
                ? 'border-amber-500/30 bg-amber-500/10 text-amber-400'
                : 'border-amber-200 bg-amber-50 text-amber-700'
              : isDark
              ? 'border-white/[0.08] bg-white/[0.03] text-slate-200'
              : 'border-slate-200/80 bg-slate-50 text-slate-800';

            const dateBoxTopLabel = isTodayRoute
              ? 'HOJE'
              : isYesterdayRoute
              ? 'ONTEM'
              : dateMeta.weekDayShort;

            return (
              <div
                key={item.id}
                className={`rounded-xl border p-3 sm:p-3.5 flex flex-col gap-2.5 transition-colors ${tileBg} ${
                  isTodayRoute
                    ? isDark
                      ? 'border-[#FF6A1A]/30'
                      : 'border-orange-300/80'
                    : subtleBorder
                }`}
              >
                {/* Linha superior: Data + Dados da rota + Valor */}
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex items-start gap-2.5 min-w-0 flex-1">
                    <div
                      className={`w-12 rounded-lg border px-1 py-1.5 flex flex-col items-center justify-center shrink-0 tabular-nums ${dateBoxClass}`}
                    >
                      <span className="text-[9px] font-semibold tracking-wider leading-none">
                        {dateBoxTopLabel}
                      </span>
                      <span className="text-base font-semibold leading-tight mt-0.5">
                        {dateMeta.dayNum}
                      </span>
                      <span className={`text-[9px] font-medium leading-none ${isTodayRoute ? 'text-[#FF6A1A]' : mutedText}`}>
                        {dateMeta.monthLabel}
                      </span>
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-sm font-semibold truncate">
                          {item.routeName}
                        </span>
                        {item.routeKm && item.routeKm > 0 ? (
                          <span className="text-[11px] font-medium tabular-nums text-[#FF6A1A]">
                            · {item.routeKm.toLocaleString('pt-BR')} km
                          </span>
                        ) : null}
                      </div>

                      <div className={`text-[11px] mt-0.5 tabular-nums ${mutedText}`}>
                        {isTodayRoute
                          ? `Hoje · ${dateMeta.fullBr}`
                          : isYesterdayRoute
                          ? `Ontem · ${dateMeta.fullBr}`
                          : `${dateMeta.weekDayFull}, ${dateMeta.fullBr}`}
                      </div>

                      {/* Status de Recebimento Futuro / Painel */}
                      {item.isFuturePayment && item.paymentDate ? (
                        (() => {
                          const linkedProj = item.linkedProjectedId
                            ? projectedMap.get(item.linkedProjectedId)
                            : undefined;
                          const isRealized =
                            linkedProj?.status === 'realized' || Boolean(item.linkedEntryId);
                          const isCancelled = linkedProj?.status === 'cancelled';
                          const daysUntilPay = diffDaysLocalYmd(todayYmd, item.paymentDate);
                          const countdownLabel =
                            daysUntilPay === 0
                              ? 'receber hoje'
                              : daysUntilPay === 1
                              ? 'amanhã'
                              : daysUntilPay > 1
                              ? `em ${daysUntilPay}d`
                              : 'vencido';

                          return (
                            <div className="mt-1 flex items-center gap-1 text-[11px] tabular-nums">
                              {isRealized ? (
                                <span className="font-medium text-emerald-600 dark:text-emerald-400">
                                  Recebido em {formatFullBr(item.paymentDate)}
                                </span>
                              ) : isCancelled ? (
                                <span className={`font-medium line-through ${mutedText}`}>
                                  Previsão anulada
                                </span>
                              ) : (
                                <span
                                  className={`font-medium inline-flex items-center gap-1 ${
                                    daysUntilPay < 0
                                      ? 'text-rose-600 dark:text-rose-400'
                                      : daysUntilPay === 0
                                      ? 'text-amber-600 dark:text-amber-400'
                                      : 'text-sky-600 dark:text-sky-400'
                                  }`}
                                >
                                  <Clock className="w-3 h-3 shrink-0" />
                                  <span>
                                    Receb. {formatFullBr(item.paymentDate)} · {countdownLabel}
                                  </span>
                                </span>
                              )}
                            </div>
                          );
                        })()
                      ) : (
                        item.linkedEntryId && (
                          <div className="mt-1 text-[11px] font-medium text-sky-600 dark:text-sky-400">
                            Sincronizado no painel
                          </div>
                        )
                      )}

                      {item.hasBonus && item.bonusAmount > 0 && (
                        <div className="flex items-center gap-1 text-[11px] text-amber-600 dark:text-amber-400 font-medium mt-0.5 tabular-nums">
                          <Gift className="w-3 h-3 shrink-0" />
                          <span className="truncate">
                            Bônus {fmtMoney(item.bonusAmount)}
                            {item.bonusReason ? ` · ${item.bonusReason}` : ''}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <div className="text-sm sm:text-base font-semibold text-[#FF6A1A] tabular-nums whitespace-nowrap">
                      {fmtMoney(item.totalAmount)}
                    </div>
                    <div className={`text-[11px] tabular-nums ${mutedText}`}>
                      {delivered} × {fmtMoney(item.ratePerPackage)}
                    </div>
                    {routeDiscount > 0 && (
                      <div className="text-[10px] font-medium text-rose-600 dark:text-rose-400 tabular-nums whitespace-nowrap">
                        - {fmtMoney(routeDiscount)} desc.
                      </div>
                    )}
                  </div>
                </div>

                {/* Resumo por empresa (compacto) */}
                {showCompanyBreakdown && (
                  <div className={`pt-2 border-t ${subtleBorder} grid grid-cols-1 sm:grid-cols-3 gap-1.5`}>
                    {FLEX_CARRIERS.map(carrier => {
                      const st = companyStatsNorm[carrier.key];
                      const hasActivity =
                        st.loaded > 0 ||
                        st.delivered > 0 ||
                        st.failed > 0 ||
                        st.transferredOut > 0 ||
                        st.transferredIn > 0 ||
                        st.discountAmount > 0 ||
                        Boolean(st.discountNote);
                      if (!hasActivity) return null;
                      return (
                        <div
                          key={carrier.key}
                          className={`rounded-lg px-2 py-1.5 border flex items-center gap-2 min-w-0 ${subtleBorder} ${
                            isDark ? 'bg-white/[0.02]' : 'bg-slate-50/70'
                          }`}
                        >
                          <FlexCarrierLogo company={carrier.key} size="sm" />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-1">
                              <span className={`text-[10px] font-semibold truncate ${carrier.accentText}`}>
                                {carrier.shortLabel}
                              </span>
                              <span className="text-[10px] font-semibold tabular-nums shrink-0">
                                {st.loaded} pct
                              </span>
                            </div>
                            <div className={`text-[10px] tabular-nums truncate ${mutedText}`}>
                              <span className="text-emerald-600 dark:text-emerald-400">{st.delivered} entr</span>
                              {st.failed > 0 && (
                                <span className="text-rose-600 dark:text-rose-400"> · {st.failed} fal</span>
                              )}
                              {st.transferredOut > 0 && (
                                <span className="text-sky-600 dark:text-sky-400"> · {st.transferredOut} trf</span>
                              )}
                              {st.discountAmount > 0 && (
                                <span className="text-rose-600 dark:text-rose-400"> · -{fmtMoney(st.discountAmount)}</span>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Contagens da rota */}
                <div
                  className={`grid grid-cols-2 ${
                    hasTransferCounts ? 'sm:grid-cols-5' : 'sm:grid-cols-4'
                  } gap-2 pt-2 border-t ${subtleBorder}`}
                >
                  <div>
                    <div className={`text-[10px] font-medium ${mutedText}`}>Carregados</div>
                    <div className="text-xs sm:text-[13px] font-semibold tabular-nums">
                      {loaded.toLocaleString('pt-BR')}
                      {transferredIn > 0 && (
                        <span className="text-[10px] font-medium text-sky-600 dark:text-sky-400 ml-1">
                          +{transferredIn}
                        </span>
                      )}
                    </div>
                  </div>

                  <div>
                    <div className={`text-[10px] font-medium ${mutedText}`}>Entregues</div>
                    <div className="text-xs sm:text-[13px] font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                      {delivered.toLocaleString('pt-BR')}{' '}
                      <span className={`text-[10px] font-normal ${mutedText}`}>({pct.toFixed(0)}%)</span>
                    </div>
                  </div>

                  <div>
                    <div className={`text-[10px] font-medium ${mutedText}`}>Sem sucesso</div>
                    <div className={`text-xs sm:text-[13px] font-semibold tabular-nums ${failed > 0 ? 'text-rose-600 dark:text-rose-400' : mutedText}`}>
                      {failed.toLocaleString('pt-BR')}
                    </div>
                  </div>

                  {hasTransferCounts && (
                    <div>
                      <div className={`text-[10px] font-medium ${mutedText}`}>Transferidos</div>
                      <div className="text-xs sm:text-[13px] font-semibold text-sky-600 dark:text-sky-400 tabular-nums">
                        {transferredOut > 0 ? transferredOut.toLocaleString('pt-BR') : `+${transferredIn}`}
                      </div>
                    </div>
                  )}

                  <div className={hasTransferCounts ? 'col-span-2 sm:col-span-1' : ''}>
                    <div className={`text-[10px] font-medium ${mutedText}`}>Valor/pct</div>
                    <div className="text-xs sm:text-[13px] font-semibold tabular-nums">
                      {fmtMoney(item.ratePerPackage)}
                    </div>
                  </div>
                </div>

                {/* Barra de progresso fina + Ações */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-0.5">
                  <div className="flex-1 min-w-0">
                    <div className={`h-1.5 w-full rounded-full overflow-hidden flex ${trackBg}`}>
                      <div
                        className="h-full bg-emerald-500 transition-all duration-300"
                        style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
                      />
                      {transferredPct > 0 && (
                        <div
                          className="h-full bg-sky-400 transition-all duration-300"
                          style={{
                            width: `${Math.min(Math.max(0, 100 - Math.min(100, pct)), transferredPct)}%`,
                          }}
                        />
                      )}
                    </div>
                    {item.notes && (
                      <p className={`text-[11px] mt-1 truncate ${mutedText}`}>{item.notes}</p>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0 justify-end">
                    <button
                      type="button"
                      onClick={() => openDuplicateModal(item)}
                      title="Repetir esta rota para hoje"
                      className={`h-7 px-2.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer whitespace-nowrap transition-colors ${subtleBorder} ${tileBg} ${mutedText} hover:text-current`}
                    >
                      <Copy className="w-3 h-3" />
                      <span>Repetir</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => openEditModal(item)}
                      className={`h-7 px-2.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer whitespace-nowrap transition-colors ${subtleBorder} ${tileBg} hover:border-[#FF6A1A]/50`}
                    >
                      <Edit3 className="w-3 h-3 text-[#FF6A1A]" />
                      <span>Editar</span>
                    </button>

                    {isConfirmingDelete ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={async () => {
                            await onDeleteRoute(item.id);
                            setConfirmDeleteId(null);
                          }}
                          className="h-7 px-2.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                        >
                          Confirmar
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className={`h-7 px-2 rounded-lg border text-[11px] font-medium cursor-pointer ${subtleBorder} ${tileBg}`}
                        >
                          Não
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(item.id)}
                        aria-label="Excluir rota"
                        className={`h-7 w-7 rounded-lg border flex items-center justify-center cursor-pointer transition-colors ${subtleBorder} ${tileBg} text-rose-500 hover:border-rose-500/40`}
                      >
                        <Trash2 className="w-3 h-3" />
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
        onClose={() => {
          setIsFormOpen(false);
          setEditingItem(null);
          setDuplicateFromItem(null);
        }}
        onSaveRoute={onSaveRoute}
        onSaveRoutesBatch={onSaveRoutesBatch}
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
