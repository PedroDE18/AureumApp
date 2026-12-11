import React, { useMemo, useState } from 'react';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
  CreditCard,
  Stethoscope,
  CheckCircle2,
  RefreshCw,
  ShieldCheck,
  Check,
  Plus,
  Pencil,
  Trash2,
  X,
} from 'lucide-react';
import { AppState } from '../../services/storage';
import { CalendarEvent, CalendarEventStatus, CalendarEventType } from '../../types';
import {
  calculateCreditCardLiabilities,
  formatCurrency,
  parseCurrencyToCents,
} from '../../domain/financial';
import { GoogleIntegrationsService, DetectedShiftEvent } from '../../services/googleIntegrations';

interface CalendarViewProps {
  state: AppState;
  onSyncCalendar: () => void;
  onConfirmShift: (shift: DetectedShiftEvent) => void;
  onReconcileShiftAsReceived: (event: CalendarEvent) => void;
  onAddCalendarEvent: (event: CalendarEvent) => void;
  onUpdateCalendarEvent: (event: CalendarEvent) => void;
  onDeleteCalendarEvent: (eventId: string) => void;
  isSyncing?: boolean;
}

type DisplayCalendarEvent = CalendarEvent & { isProjectedCardDate?: boolean };

const EVENT_TYPE_OPTIONS: { value: CalendarEventType; label: string }[] = [
  { value: 'BILL_DUE', label: 'Conta / Boleto a Pagar' },
  { value: 'EXPECTED_INCOME', label: 'Receita Prevista / Honorários' },
  { value: 'PROFESSIONAL_SHIFT', label: 'Plantão / Compromisso Profissional' },
  { value: 'CARD_CLOSING', label: 'Fechamento de Fatura' },
  { value: 'CARD_DUE', label: 'Vencimento de Fatura' },
  { value: 'INVESTMENT_REMINDER', label: 'Lembrete de Aporte / Investimento' },
  { value: 'CUSTOM_REMINDER', label: 'Lembrete Financeiro' },
];

export const CalendarView: React.FC<CalendarViewProps> = ({
  state,
  onSyncCalendar,
  onConfirmShift,
  onReconcileShiftAsReceived,
  onAddCalendarEvent,
  onUpdateCalendarEvent,
  onDeleteCalendarEvent,
  isSyncing = false,
}) => {
  const todayIso = new Date().toISOString().slice(0, 10);
  const [currentYearMonth, setCurrentYearMonth] = useState(todayIso.slice(0, 7));
  const [selectedDate, setSelectedDate] = useState(todayIso);

  // Shift Scanner State
  const [isScanningShifts, setIsScanningShifts] = useState(false);
  const [detectedShifts, setDetectedShifts] = useState<DetectedShiftEvent[]>([]);
  const [scanMessage, setScanMessage] = useState<string | null>(null);

  // Manual Event Editor Modal State
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [evtTitle, setEvtTitle] = useState('');
  const [evtDate, setEvtDate] = useState(todayIso);
  const [evtType, setEvtType] = useState<CalendarEventType>('BILL_DUE');
  const [evtAmountInput, setEvtAmountInput] = useState('');
  const [evtSource, setEvtSource] = useState('');
  const [evtStatus, setEvtStatus] = useState<CalendarEventStatus>('EXPECTED');
  const [evtNotes, setEvtNotes] = useState('');

  const [yearStr, monthStr] = currentYearMonth.split('-');
  const year = parseInt(yearStr, 10);
  const month = parseInt(monthStr, 10); // 1-indexed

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

  const handleScanGoogleCalendar = async () => {
    setIsScanningShifts(true);
    setScanMessage(null);
    try {
      const shifts = await GoogleIntegrationsService.scanGoogleCalendarForShifts(
        state.googleSettings
      );
      setDetectedShifts(shifts);
      setScanMessage(`${shifts.length} compromissos médicos detectados no Google Calendar.`);
    } catch (err: unknown) {
      setScanMessage(`Erro ao escanear: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setIsScanningShifts(false);
    }
  };

  const openCreateModal = (dateOverride?: string) => {
    setEditingEventId(null);
    setEvtTitle('');
    setEvtDate(dateOverride || selectedDate);
    setEvtType('BILL_DUE');
    setEvtAmountInput('');
    setEvtSource('');
    setEvtStatus('EXPECTED');
    setEvtNotes('');
    setIsEditorOpen(true);
  };

  const openEditModal = (evt: CalendarEvent) => {
    setEditingEventId(evt.id);
    setEvtTitle(evt.title);
    setEvtDate(evt.date);
    setEvtType(evt.type);
    setEvtAmountInput(
      evt.amountCents ? (evt.amountCents / 100).toFixed(2).replace('.', ',') : ''
    );
    setEvtSource(evt.sourceOrPayee || '');
    setEvtStatus(evt.status);
    setEvtNotes(evt.notes || '');
    setIsEditorOpen(true);
  };

  const handleSaveEvent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!evtTitle.trim() || !evtDate) return;

    const parsedAmount = parseCurrencyToCents(evtAmountInput);
    const existing = editingEventId
      ? state.calendarEvents.find((item) => item.id === editingEventId)
      : undefined;

    const payload: CalendarEvent = {
      ...(existing || {}),
      id: editingEventId || `evt_manual_${Date.now()}`,
      title: evtTitle.trim(),
      date: evtDate,
      type: evtType,
      amountCents: parsedAmount > 0 ? parsedAmount : undefined,
      currency: state.userProfile?.currency || 'BRL',
      sourceOrPayee: evtSource.trim() || undefined,
      status: evtStatus,
      isMedicalShift: evtType === 'PROFESSIONAL_SHIFT' ? true : existing?.isMedicalShift,
      notes: evtNotes.trim() || undefined,
    };

    if (editingEventId) {
      onUpdateCalendarEvent(payload);
    } else {
      onAddCalendarEvent(payload);
    }

    setSelectedDate(evtDate);
    setCurrentYearMonth(evtDate.slice(0, 7));
    setIsEditorOpen(false);
  };

  const cardLiabilities = useMemo(
    () =>
      calculateCreditCardLiabilities(state.accounts, state.creditCards, state.transactions),
    [state.accounts, state.creditCards, state.transactions]
  );

  // Combine persisted events + automatic monthly projections for registered credit cards' closing & due days
  const eventsByDate = useMemo(() => {
    const map: Record<string, DisplayCalendarEvent[]> = {};
    const addEvt = (evt: DisplayCalendarEvent) => {
      if (!map[evt.date]) map[evt.date] = [];
      map[evt.date].push(evt);
    };

    state.calendarEvents.forEach((evt) => addEvt(evt));

    for (const card of state.creditCards) {
      const closingDayClamped = Math.min(card.closingDay, daysInMonth);
      const dueDayClamped = Math.min(card.dueDay, daysInMonth);
      const closingDate = `${year}-${String(month).padStart(2, '0')}-${String(
        closingDayClamped
      ).padStart(2, '0')}`;
      const dueDate = `${year}-${String(month).padStart(2, '0')}-${String(
        dueDayClamped
      ).padStart(2, '0')}`;

      const hasManualClosing = (map[closingDate] || []).some(
        (e) => e.type === 'CARD_CLOSING' && e.aureumRecordRef === card.id
      );
      if (!hasManualClosing) {
        addEvt({
          id: `proj_close_${card.id}_${closingDate}`,
          title: `Fechamento · ${card.name}`,
          type: 'CARD_CLOSING',
          date: closingDate,
          sourceOrPayee: card.institution,
          status: 'EXPECTED',
          aureumRecordRef: card.id,
          aureumRecordType: 'CREDIT_CARD',
          isProjectedCardDate: true,
        });
      }

      const hasManualDue = (map[dueDate] || []).some(
        (e) => e.type === 'CARD_DUE' && e.aureumRecordRef === card.id
      );
      if (!hasManualDue) {
        const openBill = cardLiabilities.byCardId[card.id] ?? 0;
        addEvt({
          id: `proj_due_${card.id}_${dueDate}`,
          title: `Vencimento · ${card.name}`,
          type: 'CARD_DUE',
          date: dueDate,
          amountCents: openBill > 0 ? openBill : undefined,
          currency: card.currency,
          sourceOrPayee: card.institution,
          status: 'EXPECTED',
          aureumRecordRef: card.id,
          aureumRecordType: 'CREDIT_CARD',
          isProjectedCardDate: true,
        });
      }
    }

    return map;
  }, [state.calendarEvents, state.creditCards, year, month, daysInMonth, cardLiabilities.byCardId]);

  const selectedDayEvents = eventsByDate[selectedDate] || [];

  return (
    <div className="space-y-6 pb-24 md:pb-8 animate-swiss">
      {/* 1. Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-editorial text-2xl sm:text-3xl font-semibold tracking-tight text-[#111111] dark:text-[#F5F5F5]">
            Calendário
          </h1>
          {scanMessage && (
            <p className="text-xs text-[#6E6E73] dark:text-[#8E8E93] mt-1">{scanMessage}</p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => openCreateModal(selectedDate)}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#111111] hover:bg-[#2A2A2D] dark:bg-[#F5F5F5] dark:hover:bg-[#DCDCE0] text-white dark:text-[#09090B] text-xs font-semibold transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Novo Evento</span>
          </button>

          {state.googleSettings.isConnected && (
            <button
              type="button"
              onClick={handleScanGoogleCalendar}
              disabled={isScanningShifts}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white dark:bg-[#0F0F10] border border-[#E5E5E0] dark:border-[#222225] text-xs font-medium text-[#111111] dark:text-[#F5F5F5] hover:bg-[#F0F0EC] dark:hover:bg-[#18181B] transition-colors cursor-pointer disabled:opacity-50"
            >
              <Stethoscope className="w-3.5 h-3.5 text-[#6E6E73] dark:text-[#8E8E93]" />
              <span>{isScanningShifts ? 'Lendo Plantões...' : 'Ler Plantões do Google'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onSyncCalendar}
            disabled={isSyncing}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white dark:bg-[#0F0F10] border border-[#E5E5E0] dark:border-[#222225] text-xs font-medium text-[#111111] dark:text-[#F5F5F5] hover:bg-[#F0F0EC] dark:hover:bg-[#18181B] transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
            <span>{isSyncing ? 'Sincronizando...' : 'Sincronizar Google'}</span>
          </button>
        </div>
      </div>

      {/* Google Calendar Detected Shifts Banner */}
      {detectedShifts.length > 0 && (
        <div className="p-5 rounded-xl bg-white dark:bg-[#0F0F10] border border-[#E5E5E0] dark:border-[#222225] space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#111111] dark:text-[#F5F5F5] flex items-center gap-2">
              <Stethoscope className="w-4 h-4 text-[#6E6E73] dark:text-[#8E8E93]" />
              Plantões Identificados na Agenda Google (Requer Confirmação)
            </span>
            <button
              type="button"
              onClick={() => setDetectedShifts([])}
              className="text-xs text-[#6E6E73] hover:text-[#111111] dark:hover:text-white cursor-pointer"
            >
              Fechar
            </button>
          </div>
          <p className="text-xs text-[#6E6E73] dark:text-[#8E8E93] leading-relaxed">
            Nenhum evento de calendário se torna receita automaticamente sem sua confirmação explícita:
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {detectedShifts.map((shift) => (
              <div
                key={shift.googleEventId}
                className="p-3.5 bg-[#F7F7F5] dark:bg-[#141416] border border-[#E5E5E0] dark:border-[#222225] rounded-lg flex flex-col justify-between"
              >
                <div>
                  <div className="text-xs font-semibold text-[#111111] dark:text-[#F5F5F5] line-clamp-1">
                    {shift.summary}
                  </div>
                  <div className="text-[11px] text-[#6E6E73] dark:text-[#8E8E93] mt-0.5 font-mono">
                    {shift.date.split('-').reverse().join('/')} · {shift.hours}h
                  </div>
                  <div className="text-xs font-semibold text-[#166534] dark:text-[#4ADE80] mt-1 font-mono tabular-nums">
                    Estimado: {formatCurrency(shift.estimatedGrossCents)}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onConfirmShift(shift);
                    setDetectedShifts((prev) =>
                      prev.filter((s) => s.googleEventId !== shift.googleEventId)
                    );
                  }}
                  className="mt-3 w-full py-1.5 rounded-lg bg-[#111111] hover:bg-[#2A2A2D] dark:bg-[#F5F5F5] dark:hover:bg-[#DCDCE0] text-white dark:text-[#09090B] font-semibold text-xs transition-colors flex items-center justify-center gap-1 cursor-pointer"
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
        <div className="lg:col-span-2 bg-white dark:bg-[#0F0F10] border border-[#E5E5E0] dark:border-[#222225] rounded-xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-editorial text-lg font-semibold text-[#111111] dark:text-[#F5F5F5] capitalize">
              {monthNames[month - 1]} {year}
            </h2>
            <div className="flex items-center gap-1 bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#27272A] p-1 rounded-lg">
              <button
                type="button"
                aria-label="Mês anterior"
                onClick={handlePrevMonth}
                className="p-1 rounded-md text-[#6E6E73] dark:text-[#8E8E93] hover:text-[#111111] dark:hover:text-white hover:bg-white dark:hover:bg-[#27272A] transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setCurrentYearMonth(todayIso.slice(0, 7));
                  setSelectedDate(todayIso);
                }}
                className="px-2 py-1 rounded-md text-[11px] font-medium text-[#6E6E73] dark:text-[#8E8E93] hover:text-[#111111] dark:hover:text-white transition-colors cursor-pointer"
              >
                Hoje
              </button>
              <button
                type="button"
                aria-label="Próximo mês"
                onClick={handleNextMonth}
                className="p-1 rounded-md text-[#6E6E73] dark:text-[#8E8E93] hover:text-[#111111] dark:hover:text-white hover:bg-white dark:hover:bg-[#27272A] transition-colors cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Weekday headers */}
          <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-semibold uppercase text-[#6E6E73] dark:text-[#8E8E93] tracking-wider">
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
            {Array.from({ length: firstDayOfWeek }).map((_, i) => (
              <div key={`blank-${i}`} className="h-16 rounded-lg bg-transparent" />
            ))}

            {Array.from({ length: daysInMonth }).map((_, i) => {
              const dayNum = i + 1;
              const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
              const dayEvents = eventsByDate[dateStr] || [];
              const isSelected = selectedDate === dateStr;
              const isToday = dateStr === todayIso;

              const hasShift = dayEvents.some((e) => e.isMedicalShift);
              const hasCardDue = dayEvents.some((e) => e.type === 'CARD_DUE');
              const hasCardClosing = dayEvents.some((e) => e.type === 'CARD_CLOSING');
              const hasIncome = dayEvents.some((e) => e.type === 'EXPECTED_INCOME');
              const hasOther = dayEvents.some(
                (e) =>
                  !e.isMedicalShift &&
                  e.type !== 'CARD_DUE' &&
                  e.type !== 'CARD_CLOSING' &&
                  e.type !== 'EXPECTED_INCOME'
              );

              return (
                <button
                  key={dateStr}
                  type="button"
                  onClick={() => setSelectedDate(dateStr)}
                  className={`h-16 p-1.5 rounded-lg border flex flex-col justify-between text-left transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#111111] dark:bg-[#F5F5F5] border-[#111111] dark:border-[#F5F5F5]'
                      : isToday
                      ? 'bg-[#F0F0EC] dark:bg-[#1C1C20] border-[#111111]/40 dark:border-[#F5F5F5]/40'
                      : 'bg-[#F7F7F5] dark:bg-[#141416] border-[#E5E5E0] dark:border-[#222225] hover:border-[#A1A1AA] dark:hover:border-[#3F3F46]'
                  }`}
                >
                  <div className="flex items-center justify-between w-full">
                    <span
                      className={`text-xs font-mono font-semibold tabular-nums ${
                        isSelected
                          ? 'text-white dark:text-[#09090B]'
                          : isToday
                          ? 'text-[#111111] dark:text-[#F5F5F5]'
                          : 'text-[#6E6E73] dark:text-[#8E8E93]'
                      }`}
                    >
                      {dayNum}
                    </span>
                    {dayEvents.length > 0 && (
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          isSelected
                            ? 'bg-white dark:bg-[#09090B]'
                            : 'bg-[#111111] dark:bg-[#F5F5F5]'
                        }`}
                      />
                    )}
                  </div>

                  <div className="flex flex-col gap-0.5 overflow-hidden w-full">
                    {hasCardDue && (
                      <span
                        className={`text-[9px] truncate px-1 rounded font-medium ${
                          isSelected
                            ? 'bg-white/20 dark:bg-black/15 text-white dark:text-[#09090B]'
                            : 'bg-[#FEF2F2] dark:bg-[#2A1215] text-[#991B1B] dark:text-[#FCA5A5]'
                        }`}
                      >
                        Fatura
                      </span>
                    )}
                    {hasCardClosing && !hasCardDue && (
                      <span
                        className={`text-[9px] truncate px-1 rounded font-medium ${
                          isSelected
                            ? 'bg-white/20 dark:bg-black/15 text-white dark:text-[#09090B]'
                            : 'bg-[#FEF3C7] dark:bg-[#291E08] text-[#92400E] dark:text-[#FCD34D]'
                        }`}
                      >
                        Fecha
                      </span>
                    )}
                    {hasShift && (
                      <span
                        className={`text-[9px] truncate px-1 rounded font-medium ${
                          isSelected
                            ? 'bg-white/20 dark:bg-black/15 text-white dark:text-[#09090B]'
                            : 'bg-[#EBEBE6] dark:bg-[#27272A] text-[#111111] dark:text-[#F5F5F5]'
                        }`}
                      >
                        Plantão
                      </span>
                    )}
                    {hasIncome && (
                      <span
                        className={`text-[9px] truncate px-1 rounded font-medium ${
                          isSelected
                            ? 'bg-white/20 dark:bg-black/15 text-white dark:text-[#09090B]'
                            : 'bg-[#DCFCE7] dark:bg-[#14532D]/40 text-[#166534] dark:text-[#4ADE80]'
                        }`}
                      >
                        Receita
                      </span>
                    )}
                    {hasOther && !hasCardDue && !hasShift && !hasIncome && (
                      <span
                        className={`text-[9px] truncate px-1 rounded font-medium ${
                          isSelected
                            ? 'bg-white/20 dark:bg-black/15 text-white dark:text-[#09090B]'
                            : 'bg-[#EBEBE6] dark:bg-[#27272A] text-[#111111] dark:text-[#F5F5F5]'
                        }`}
                      >
                        Evento
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right 1 Col: Selected Date Agenda */}
        <div className="bg-white dark:bg-[#0F0F10] border border-[#E5E5E0] dark:border-[#222225] rounded-xl p-5 sm:p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-[#E5E5E0] dark:border-[#222225]">
              <div>
                <span className="text-[11px] font-medium text-[#6E6E73] dark:text-[#8E8E93] block">
                  Agenda do Dia
                </span>
                <h3 className="font-mono text-sm font-semibold text-[#111111] dark:text-[#F5F5F5] mt-0.5">
                  {selectedDate.split('-').reverse().join('/')}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => openCreateModal(selectedDate)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#27272A] text-[11px] font-semibold text-[#111111] dark:text-[#F5F5F5] hover:bg-[#EBEBE6] dark:hover:bg-[#27272A] transition-colors cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>Adicionar</span>
              </button>
            </div>

            <div className="mt-4 space-y-3">
              {selectedDayEvents.length === 0 ? (
                <div className="py-10 text-center text-[#6E6E73] dark:text-[#8E8E93] space-y-3">
                  <CalendarIcon className="w-7 h-7 mx-auto opacity-35" />
                  <p className="text-xs">Nenhum evento financeiro para esta data.</p>
                  <button
                    type="button"
                    onClick={() => openCreateModal(selectedDate)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#E5E5E0] dark:border-[#222225] text-xs font-medium text-[#111111] dark:text-[#F5F5F5] hover:bg-[#F7F7F5] dark:hover:bg-[#18181B] cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Criar evento neste dia</span>
                  </button>
                </div>
              ) : (
                selectedDayEvents.map((evt) => {
                  const isConfirmingDel = confirmDeleteId === evt.id;

                  return (
                    <div
                      key={evt.id}
                      className="p-3.5 rounded-lg bg-[#F7F7F5] dark:bg-[#141416] border border-[#E5E5E0] dark:border-[#222225] space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          {evt.isMedicalShift ? (
                            <Stethoscope className="w-4 h-4 text-[#6E6E73] dark:text-[#8E8E93] shrink-0" />
                          ) : evt.type === 'CARD_DUE' || evt.type === 'CARD_CLOSING' ? (
                            <CreditCard
                              className={`w-4 h-4 shrink-0 ${
                                evt.type === 'CARD_DUE'
                                  ? 'text-[#991B1B] dark:text-[#F87171]'
                                  : 'text-[#92400E] dark:text-[#FBBF24]'
                              }`}
                            />
                          ) : (
                            <Clock className="w-4 h-4 text-[#6E6E73] dark:text-[#8E8E93] shrink-0" />
                          )}
                          <span
                            className={`text-xs font-semibold line-clamp-2 ${
                              evt.status === 'COMPLETED'
                                ? 'line-through text-[#6E6E73] dark:text-[#8E8E93]'
                                : 'text-[#111111] dark:text-[#F5F5F5]'
                            }`}
                          >
                            {evt.title}
                          </span>
                        </div>

                        {evt.isProjectedCardDate ? (
                          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#EBEBE6] dark:bg-[#27272A] text-[#6E6E73] dark:text-[#A1A1AA] shrink-0">
                            Cartão
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateCalendarEvent({
                                ...evt,
                                status: evt.status === 'COMPLETED' ? 'EXPECTED' : 'COMPLETED',
                              })
                            }
                            title="Alternar status entre Previsto e Concluído"
                            className={`text-[10px] font-mono font-medium px-1.5 py-0.5 rounded shrink-0 cursor-pointer ${
                              evt.status === 'COMPLETED'
                                ? 'bg-[#DCFCE7] dark:bg-[#14532D]/40 text-[#166534] dark:text-[#4ADE80]'
                                : evt.status === 'OVERDUE'
                                ? 'bg-[#FEF2F2] dark:bg-[#2A1215] text-[#991B1B] dark:text-[#FCA5A5]'
                                : 'bg-[#EBEBE6] dark:bg-[#27272A] text-[#6E6E73] dark:text-[#A1A1AA]'
                            }`}
                          >
                            {evt.status === 'COMPLETED'
                              ? 'Concluído'
                              : evt.status === 'OVERDUE'
                              ? 'Atrasado'
                              : 'Previsto'}
                          </button>
                        )}
                      </div>

                      <div className="text-[11px] text-[#6E6E73] dark:text-[#8E8E93] flex items-center justify-between gap-2">
                        <span className="truncate">{evt.sourceOrPayee || 'Aureum'}</span>
                        {evt.amountCents && (
                          <span className="font-semibold font-mono text-[#111111] dark:text-[#F5F5F5] tabular-nums shrink-0">
                            {formatCurrency(evt.amountCents)}
                          </span>
                        )}
                      </div>

                      {evt.notes && (
                        <p className="text-[11px] text-[#6E6E73] dark:text-[#8E8E93] leading-relaxed">
                          {evt.notes}
                        </p>
                      )}

                      {evt.isMedicalShift && evt.status !== 'COMPLETED' && (
                        <button
                          type="button"
                          onClick={() => onReconcileShiftAsReceived(evt)}
                          className="w-full py-1.5 rounded-lg bg-[#DCFCE7]/70 hover:bg-[#DCFCE7] dark:bg-[#14532D]/35 dark:hover:bg-[#14532D]/55 border border-[#16A34A]/35 text-[#166534] dark:text-[#4ADE80] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Reconciliar Plantão como Recebido</span>
                        </button>
                      )}

                      {!evt.isProjectedCardDate && (
                        <div className="pt-2 border-t border-[#E5E5E0]/70 dark:border-[#222225] flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditModal(evt)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium text-[#6E6E73] dark:text-[#8E8E93] hover:text-[#111111] dark:hover:text-[#F5F5F5] hover:bg-white dark:hover:bg-[#18181B] cursor-pointer"
                          >
                            <Pencil className="w-3 h-3" />
                            <span>Editar</span>
                          </button>

                          {isConfirmingDel ? (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  onDeleteCalendarEvent(evt.id);
                                  setConfirmDeleteId(null);
                                }}
                                className="px-2 py-1 rounded bg-[#991B1B] text-white text-[11px] font-semibold cursor-pointer"
                              >
                                Excluir
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-1.5 py-1 text-[11px] text-[#6E6E73] cursor-pointer"
                              >
                                Cancelar
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(evt.id)}
                              aria-label={`Excluir ${evt.title}`}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium text-[#6E6E73] hover:text-[#991B1B] dark:hover:text-[#F87171] hover:bg-white dark:hover:bg-[#18181B] cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Remover</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <div className="pt-4 mt-4 border-t border-[#E5E5E0] dark:border-[#222225] text-xs text-[#6E6E73] dark:text-[#8E8E93] flex items-center justify-between">
            <span className="flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4" />
              <span>Datas de cartões projetadas automaticamente</span>
            </span>
            <span className="text-[11px] font-mono">
              {state.googleSettings.isConnected ? 'Google OK' : 'Local'}
            </span>
          </div>
        </div>
      </div>

      {/* ================================================================= */}
      {/* MANUAL EVENT CREATE / EDIT MODAL                                   */}
      {/* ================================================================= */}
      {isEditorOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-md bg-white dark:bg-[#0F0F10] border border-[#E5E5E0] dark:border-[#222225] rounded-xl p-6 shadow-2xl space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-[#E5E5E0] dark:border-[#222225]">
              <h2 className="font-editorial text-lg font-semibold text-[#111111] dark:text-[#F5F5F5]">
                {editingEventId ? 'Editar Evento' : 'Novo Evento no Calendário'}
              </h2>
              <button
                type="button"
                onClick={() => setIsEditorOpen(false)}
                aria-label="Fechar modal"
                className="p-1 text-[#6E6E73] hover:text-[#111111] dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEvent} className="space-y-4">
              <div>
                <label
                  htmlFor="cal-evt-title"
                  className="block text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] mb-1"
                >
                  Título
                </label>
                <input
                  id="cal-evt-title"
                  type="text"
                  required
                  value={evtTitle}
                  onChange={(e) => setEvtTitle(e.target.value)}
                  placeholder="Ex: Condomínio, Plantão UTI, DAS PJ"
                  className="w-full bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#2E2E33] rounded-lg px-3 py-2 text-sm text-[#111111] dark:text-[#F5F5F5]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="cal-evt-date"
                    className="block text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] mb-1"
                  >
                    Data
                  </label>
                  <input
                    id="cal-evt-date"
                    type="date"
                    required
                    value={evtDate}
                    onChange={(e) => setEvtDate(e.target.value)}
                    className="w-full bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#2E2E33] rounded-lg px-3 py-2 text-xs font-mono text-[#111111] dark:text-[#F5F5F5]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="cal-evt-amount"
                    className="block text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] mb-1"
                  >
                    Valor (R$, opcional)
                  </label>
                  <input
                    id="cal-evt-amount"
                    type="text"
                    value={evtAmountInput}
                    onChange={(e) => setEvtAmountInput(e.target.value)}
                    placeholder="0,00"
                    className="w-full bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#2E2E33] rounded-lg px-3 py-2 text-sm font-mono tabular-nums text-[#111111] dark:text-[#F5F5F5]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="cal-evt-type"
                    className="block text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] mb-1"
                  >
                    Tipo
                  </label>
                  <select
                    id="cal-evt-type"
                    value={evtType}
                    onChange={(e) => setEvtType(e.target.value as CalendarEventType)}
                    className="w-full bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#2E2E33] rounded-lg px-3 py-2 text-xs text-[#111111] dark:text-[#F5F5F5]"
                  >
                    {EVENT_TYPE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="cal-evt-status"
                    className="block text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] mb-1"
                  >
                    Status
                  </label>
                  <select
                    id="cal-evt-status"
                    value={evtStatus}
                    onChange={(e) => setEvtStatus(e.target.value as CalendarEventStatus)}
                    className="w-full bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#2E2E33] rounded-lg px-3 py-2 text-xs text-[#111111] dark:text-[#F5F5F5]"
                  >
                    <option value="EXPECTED">Previsto</option>
                    <option value="COMPLETED">Concluído</option>
                    <option value="OVERDUE">Atrasado</option>
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="cal-evt-source"
                  className="block text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] mb-1"
                >
                  Origem / Destinatário (opcional)
                </label>
                <input
                  id="cal-evt-source"
                  type="text"
                  value={evtSource}
                  onChange={(e) => setEvtSource(e.target.value)}
                  placeholder="Ex: Hospital, Banco, Imobiliária"
                  className="w-full bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#2E2E33] rounded-lg px-3 py-2 text-sm text-[#111111] dark:text-[#F5F5F5]"
                />
              </div>

              <div>
                <label
                  htmlFor="cal-evt-notes"
                  className="block text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] mb-1"
                >
                  Observações (opcional)
                </label>
                <textarea
                  id="cal-evt-notes"
                  rows={2}
                  value={evtNotes}
                  onChange={(e) => setEvtNotes(e.target.value)}
                  placeholder="Anotações adicionais..."
                  className="w-full bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#2E2E33] rounded-lg px-3 py-2 text-xs text-[#111111] dark:text-[#F5F5F5] resize-none"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsEditorOpen(false)}
                  className="flex-1 py-2.5 rounded-lg bg-[#F0F0EC] dark:bg-[#18181B] text-[#6E6E73] dark:text-[#8E8E93] text-xs font-medium cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-lg bg-[#111111] dark:bg-[#F5F5F5] text-white dark:text-[#09090B] text-xs font-semibold cursor-pointer"
                >
                  {editingEventId ? 'Salvar Alterações' : 'Criar Evento'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
