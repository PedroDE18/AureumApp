import React, { useState } from 'react';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
  CreditCard,
  Stethoscope,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Plus,
  ShieldCheck,
  Check,
} from 'lucide-react';
import { AppState } from '../../services/storage';
import { CalendarEvent, ProfessionalReceivable, Transaction } from '../../types';
import { formatCurrency } from '../../domain/financial';
import { GoogleIntegrationsService, DetectedShiftEvent } from '../../services/googleIntegrations';

interface CalendarViewProps {
  state: AppState;
  onSyncCalendar: () => void;
  onConfirmShift: (shift: DetectedShiftEvent) => void;
  onReconcileShiftAsReceived: (event: CalendarEvent) => void;
  isSyncing?: boolean;
}

export const CalendarView: React.FC<CalendarViewProps> = ({
  state,
  onSyncCalendar,
  onConfirmShift,
  onReconcileShiftAsReceived,
  isSyncing = false,
}) => {
  const [currentYearMonth, setCurrentYearMonth] = useState('2026-11');
  const [selectedDate, setSelectedDate] = useState('2026-11-07');
  const [filterType, setFilterType] = useState<string>('ALL');

  // Shift Scanner State (Section 12.2)
  const [isScanningShifts, setIsScanningShifts] = useState(false);
  const [detectedShifts, setDetectedShifts] = useState<DetectedShiftEvent[]>([]);
  const [scanMessage, setScanMessage] = useState<string | null>(null);

  const [yearStr, monthStr] = currentYearMonth.split('-');
  const year = parseInt(yearStr, 10);
  const month = parseInt(monthStr, 10); // 1-indexed

  // Calendar calculations
  const firstDayOfWeek = new Date(year, month - 1, 1).getDay(); // 0 = Sun
  const daysInMonth = new Date(year, month, 0).getDate();

  const handlePrevMonth = () => {
    let newM = month - 1;
    let newY = year;
    if (newM < 1) {
      newM = 12;
      newY--;
    }
    setCurrentYearMonth(`${newY}-${String(newM).padStart(2, '0')}`);
  };

  const handleNextMonth = () => {
    let newM = month + 1;
    let newY = year;
    if (newM > 12) {
      newM = 1;
      newY++;
    }
    setCurrentYearMonth(`${newY}-${String(newM).padStart(2, '0')}`);
  };

  const monthNames = [
    'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
    'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
  ];

  const handleScanGoogleCalendar = async () => {
    setIsScanningShifts(true);
    setScanMessage(null);
    try {
      const shifts = await GoogleIntegrationsService.scanGoogleCalendarForShifts(state.googleSettings);
      setDetectedShifts(shifts);
      setScanMessage(`${shifts.length} compromissos médicos detectados no Google Calendar.`);
    } catch (err: any) {
      setScanMessage(`Erro ao escanear: ${err.message || err}`);
    } finally {
      setIsScanningShifts(false);
    }
  };

  // Group events by date
  const eventsByDate: Record<string, CalendarEvent[]> = {};
  state.calendarEvents.forEach((evt) => {
    if (!eventsByDate[evt.date]) eventsByDate[evt.date] = [];
    eventsByDate[evt.date].push(evt);
  });

  const selectedDayEvents = (eventsByDate[selectedDate] || []).filter((e) => {
    if (filterType === 'ALL') return true;
    if (filterType === 'SHIFT') return e.isMedicalShift;
    if (filterType === 'CARD') return e.type === 'CARD_CLOSING' || e.type === 'CARD_DUE';
    if (filterType === 'INCOME') return e.type === 'EXPECTED_INCOME';
    return true;
  });

  return (
    <div className="space-y-6 pb-20 md:pb-8">
      {/* 1. Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-white tracking-tight">Calendário Financeiro</h1>
          <p className="text-xs text-neutral-400 mt-1">
            Plantões médicos, faturas de cartão, vencimentos e sincronização Google Calendar
          </p>
        </div>

        <div className="flex items-center gap-2">
          {state.googleSettings.isConnected && (
            <button
              onClick={handleScanGoogleCalendar}
              disabled={isScanningShifts}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#14171d] border border-indigo-500/30 text-xs font-semibold text-indigo-300 hover:text-white transition-colors cursor-pointer"
            >
              <Stethoscope className="w-3.5 h-3.5 text-indigo-400" />
              <span>{isScanningShifts ? 'Lendo Plantões...' : 'Ler Plantões do Google'}</span>
            </button>
          )}

          <button
            onClick={onSyncCalendar}
            disabled={isSyncing}
            className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-xs font-semibold text-white shadow-lg shadow-indigo-600/25 transition-all cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
            <span>{isSyncing ? 'Sincronizando...' : 'Sincronizar Google Calendar'}</span>
          </button>
        </div>
      </div>

      {/* Google Calendar Detected Shifts Banner (Section 12.2) */}
      {detectedShifts.length > 0 && (
        <div className="p-4 rounded-2xl bg-gradient-to-r from-indigo-950/70 to-purple-950/50 border border-indigo-500/40 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-white flex items-center gap-2">
              <Stethoscope className="w-4 h-4 text-indigo-400" />
              Plantões Identificados na Agenda Google (Requer Confirmação)
            </span>
            <button
              onClick={() => setDetectedShifts([])}
              className="text-xs text-neutral-400 hover:text-white cursor-pointer"
            >
              Fechar
            </button>
          </div>
          <p className="text-xs text-neutral-300 leading-relaxed">
            De acordo com a diretriz do Aureum, nenhum evento de calendário se torna receita automaticamente sem sua autorização explícita:
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {detectedShifts.map((shift) => (
              <div
                key={shift.googleEventId}
                className="p-3 bg-[#0f1217] border border-[#252a35] rounded-xl flex flex-col justify-between"
              >
                <div>
                  <div className="text-xs font-semibold text-white line-clamp-1">{shift.summary}</div>
                  <div className="text-[11px] text-neutral-400 mt-0.5">
                    {shift.date.split('-').reverse().join('/')} • {shift.hours}h
                  </div>
                  <div className="text-xs font-bold text-emerald-400 mt-1 tabular-nums">
                    Estimado: {formatCurrency(shift.estimatedGrossCents)}
                  </div>
                </div>
                <button
                  onClick={() => {
                    onConfirmShift(shift);
                    setDetectedShifts((prev) => prev.filter((s) => s.googleEventId !== shift.googleEventId));
                  }}
                  className="mt-2.5 w-full py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-medium text-xs transition-colors flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Confirmar Recebível</span>
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 2. Main Calendar & Agenda Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Cols: Monthly Calendar View */}
        <div className="lg:col-span-2 bg-[#0e1014] border border-[#1e2229] rounded-3xl p-6 shadow-xl space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-white capitalize">
              {monthNames[month - 1]} {year}
            </h2>
            <div className="flex items-center gap-1 bg-[#14171d] border border-[#232832] p-1 rounded-xl">
              <button
                onClick={handlePrevMonth}
                className="p-1 rounded-lg text-neutral-400 hover:text-white hover:bg-[#1f242e] transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                onClick={handleNextMonth}
                className="p-1 rounded-lg text-neutral-400 hover:text-white hover:bg-[#1f242e] transition-colors cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Weekday headers */}
          <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-bold uppercase text-neutral-400 tracking-wider">
            <span>Dom</span>
            <span>Seg</span>
            <span>Ter</span>
            <span>Qua</span>
            <span>Qui</span>
            <span>Sex</span>
            <span>Sáb</span>
          </div>

          {/* Day Cells Grid */}
          <div className="grid grid-cols-7 gap-1.5">
            {/* Blank cells for offset */}
            {Array.from({ length: firstDayOfWeek }).map((_, i) => (
              <div key={`blank-${i}`} className="h-16 rounded-xl bg-transparent" />
            ))}

            {/* Days of month */}
            {Array.from({ length: daysInMonth }).map((_, i) => {
              const dayNum = i + 1;
              const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
              const dayEvents = eventsByDate[dateStr] || [];
              const isSelected = selectedDate === dateStr;
              const isToday = dateStr === new Date().toISOString().slice(0, 10);

              const hasShift = dayEvents.some((e) => e.isMedicalShift);
              const hasCardDue = dayEvents.some((e) => e.type === 'CARD_DUE');
              const hasIncome = dayEvents.some((e) => e.type === 'EXPECTED_INCOME');

              return (
                <div
                  key={dateStr}
                  onClick={() => setSelectedDate(dateStr)}
                  className={`h-16 p-1.5 rounded-xl border flex flex-col justify-between transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-indigo-950/70 border-indigo-500 shadow-md shadow-indigo-600/20'
                      : isToday
                      ? 'bg-[#151922] border-[#2f3747]'
                      : 'bg-[#121419] border-[#1e2229] hover:border-[#2b313b]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`text-xs font-semibold tabular-nums ${
                        isSelected ? 'text-white' : isToday ? 'text-indigo-400' : 'text-neutral-400'
                      }`}
                    >
                      {dayNum}
                    </span>
                    {dayEvents.length > 0 && (
                      <span className="w-1.5 h-1.5 rounded-full bg-indigo-400" />
                    )}
                  </div>

                  {/* Badges preview */}
                  <div className="flex flex-col gap-0.5 overflow-hidden">
                    {hasShift && (
                      <span className="text-[8px] truncate px-1 py-0.2 rounded bg-indigo-950 text-indigo-300 border border-indigo-800/40">
                        Plantão
                      </span>
                    )}
                    {hasCardDue && (
                      <span className="text-[8px] truncate px-1 py-0.2 rounded bg-rose-950 text-rose-300 border border-rose-800/40">
                        Fatura
                      </span>
                    )}
                    {hasIncome && (
                      <span className="text-[8px] truncate px-1 py-0.2 rounded bg-emerald-950 text-emerald-300 border border-emerald-800/40">
                        Honorários
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right 1 Col: Selected Date Agenda */}
        <div className="bg-[#0e1014] border border-[#1e2229] rounded-3xl p-6 shadow-xl flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-[#1c2027]">
              <div>
                <span className="text-[10px] uppercase font-bold text-indigo-400 block tracking-wider">
                  Agenda do Dia
                </span>
                <h3 className="text-sm font-bold text-white">
                  {selectedDate.split('-').reverse().join('/')}
                </h3>
              </div>
              <span className="text-xs text-neutral-400 tabular-nums">
                {selectedDayEvents.length} compromissos
              </span>
            </div>

            <div className="mt-4 space-y-3">
              {selectedDayEvents.length === 0 ? (
                <div className="py-12 text-center text-neutral-400">
                  <CalendarIcon className="w-8 h-8 mx-auto mb-2 opacity-30 text-neutral-400" />
                  <p className="text-xs">Nenhum evento financeiro para esta data.</p>
                </div>
              ) : (
                selectedDayEvents.map((evt) => (
                  <div
                    key={evt.id}
                    className="p-3.5 rounded-2xl bg-[#13161c] border border-[#222630] space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        {evt.isMedicalShift ? (
                          <Stethoscope className="w-4 h-4 text-indigo-400 shrink-0" />
                        ) : evt.type === 'CARD_DUE' ? (
                          <CreditCard className="w-4 h-4 text-rose-400 shrink-0" />
                        ) : (
                          <Clock className="w-4 h-4 text-amber-400 shrink-0" />
                        )}
                        <span className="text-xs font-semibold text-white line-clamp-1">
                          {evt.title}
                        </span>
                      </div>
                      <span
                        className={`text-[9px] uppercase font-bold px-1.5 py-0.5 rounded shrink-0 ${
                          evt.status === 'COMPLETED'
                            ? 'bg-emerald-950 text-emerald-300 border border-emerald-800/40'
                            : 'bg-indigo-950 text-indigo-300 border border-indigo-800/40'
                        }`}
                      >
                        {evt.status}
                      </span>
                    </div>

                    <div className="text-[11px] text-neutral-400 flex items-center justify-between">
                      <span>{evt.sourceOrPayee || 'Aureum'}</span>
                      {evt.amountCents && (
                        <span className="font-bold text-white tabular-nums">
                          {formatCurrency(evt.amountCents)}
                        </span>
                      )}
                    </div>

                    {/* Reconciliation action for shift */}
                    {evt.isMedicalShift && evt.status !== 'COMPLETED' && (
                      <button
                        onClick={() => onReconcileShiftAsReceived(evt)}
                        className="w-full py-1.5 rounded-lg bg-emerald-950/80 hover:bg-emerald-900 border border-emerald-800/50 text-emerald-300 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Reconciliar Plantão como Recebido</span>
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="pt-4 border-t border-[#1c2027] text-xs text-neutral-400 flex items-center justify-between">
            <span className="flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-indigo-400" />
              <span>Sincronização Idempotente</span>
            </span>
            <span className="text-[10px] font-mono text-neutral-400">
              {state.googleSettings.isConnected ? 'Google OK' : 'Local'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
