import React, { useEffect, useState } from 'react';
import {
  Copy,
  Check,
  Download,
  Plus,
  Trash2,
  Pencil,
  X,
  MessageSquarePlus,
  ExternalLink,
} from 'lucide-react';
import {
  FeedbackPriority,
  FeedbackStatus,
  FrictionFeedbackItem,
} from '../../types';
import { TabType } from '../Navigation';

export const SCREEN_LABELS: Record<TabType | 'general', string> = {
  overview: 'Visão Geral',
  contas: 'Contas & Cartões',
  fluxo: 'Fluxo',
  activity: 'Extrato',
  calendar: 'Calendário',
  investments: 'Investimentos',
  planning: 'Metas & Orçamentos',
  pendencias: 'Pendências',
  settings: 'Cofre & Ajustes',
  general: 'Geral',
};

const SCREEN_OPTIONS = Object.values(SCREEN_LABELS);

const PRIORITY_RANK: Record<FeedbackPriority, number> = {
  ALTA: 0,
  MEDIA: 1,
  BAIXA: 2,
};

const PRIORITY_META: Record<
  FeedbackPriority,
  { label: string; badgeClass: string }
> = {
  ALTA: {
    label: 'Alta',
    badgeClass:
      'bg-[#FEF2F2] dark:bg-[#2A1215] text-[#991B1B] dark:text-[#FCA5A5] border border-[#DC2626]/25',
  },
  MEDIA: {
    label: 'Média',
    badgeClass:
      'bg-[#FEF3C7] dark:bg-[#291E08] text-[#92400E] dark:text-[#FCD34D] border border-[#F59E0B]/25',
  },
  BAIXA: {
    label: 'Baixa',
    badgeClass:
      'bg-[#EBEBE6] dark:bg-[#27272A] text-[#6E6E73] dark:text-[#A1A1AA] border border-[#D4D4CE] dark:border-[#3F3F46]',
  },
};

const STATUS_META: Record<FeedbackStatus, { label: string; className: string }> = {
  ABERTO: {
    label: 'Aberto',
    className:
      'bg-[#EBEBE6] dark:bg-[#27272A] text-[#111111] dark:text-[#F5F5F5]',
  },
  EM_ANDAMENTO: {
    label: 'Em andamento',
    className:
      'bg-[#FEF3C7] dark:bg-[#291E08] text-[#92400E] dark:text-[#FCD34D]',
  },
  RESOLVIDO: {
    label: 'Resolvido',
    className:
      'bg-[#DCFCE7] dark:bg-[#14532D]/40 text-[#166534] dark:text-[#4ADE80]',
  },
};

export function buildFeedbackMarkdownPrompt(items: FrictionFeedbackItem[]): string {
  const openItems = [...items]
    .filter((i) => i.status !== 'RESOLVIDO')
    .sort((a, b) => {
      const rankDiff = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
      if (rankDiff !== 0) return rankDiff;
      return b.createdAt.localeCompare(a.createdAt);
    });

  const dateLabel = new Date().toISOString().slice(0, 10);
  if (openItems.length === 0) {
    return `# Aureum — Backlog de Atritos e Melhorias (${dateLabel})\n\nNenhum item pendente registrado no momento.`;
  }

  const lines: string[] = [
    `# Aureum — Backlog de Atritos e Melhorias (${dateLabel})`,
    '',
    'Por favor, analise os atritos e recomendações abaixo registrados durante o uso real do Aureum e proponha/implemente soluções preservando a arquitetura financeira em centavos e o design minimalista (Light + Dark mode):',
    '',
  ];

  openItems.forEach((item, idx) => {
    const createdDay = item.createdAt.slice(0, 10).split('-').reverse().join('/');
    lines.push(
      `## ${idx + 1}. [${item.priority}] (${item.screen}) ${item.title}`
    );
    lines.push(`- **Status:** ${STATUS_META[item.status].label} · **Registrado em:** ${createdDay}`);
    if (item.details.trim()) {
      lines.push(`- **Detalhes:** ${item.details.trim()}`);
    }
    lines.push('');
  });

  return lines.join('\n').trim() + '\n';
}

interface FeedbackBacklogViewProps {
  items: FrictionFeedbackItem[];
  onAddItem: (item: FrictionFeedbackItem) => void;
  onUpdateItem: (item: FrictionFeedbackItem) => void;
  onDeleteItem: (itemId: string) => void;
  showNotification: (msg: string) => void;
}

export const FeedbackBacklogView: React.FC<FeedbackBacklogViewProps> = ({
  items,
  onAddItem,
  onUpdateItem,
  onDeleteItem,
  showNotification,
}) => {
  const [filter, setFilter] = useState<'OPEN' | 'RESOLVED' | 'ALL'>('OPEN');
  const [title, setTitle] = useState('');
  const [details, setDetails] = useState('');
  const [screen, setScreen] = useState<string>('Geral');
  const [priority, setPriority] = useState<FeedbackPriority>('MEDIA');
  const [copied, setCopied] = useState(false);

  // Inline edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDetails, setEditDetails] = useState('');
  const [editScreen, setEditScreen] = useState('Geral');
  const [editPriority, setEditPriority] = useState<FeedbackPriority>('MEDIA');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const openCount = items.filter((i) => i.status !== 'RESOLVIDO').length;
  const resolvedCount = items.filter((i) => i.status === 'RESOLVIDO').length;

  const visibleItems = [...items]
    .filter((i) => {
      if (filter === 'OPEN') return i.status !== 'RESOLVIDO';
      if (filter === 'RESOLVED') return i.status === 'RESOLVIDO';
      return true;
    })
    .sort((a, b) => {
      if (a.status === 'RESOLVIDO' && b.status !== 'RESOLVIDO') return 1;
      if (a.status !== 'RESOLVIDO' && b.status === 'RESOLVIDO') return -1;
      const rankDiff = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
      if (rankDiff !== 0) return rankDiff;
      return b.createdAt.localeCompare(a.createdAt);
    });

  const handleSubmitNew = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const now = new Date().toISOString();
    onAddItem({
      id: `fb_${Date.now()}`,
      title: title.trim(),
      details: details.trim(),
      screen,
      priority,
      status: 'ABERTO',
      createdAt: now,
      updatedAt: now,
    });
    setTitle('');
    setDetails('');
    setPriority('MEDIA');
  };

  const handleCopyPrompt = async () => {
    const md = buildFeedbackMarkdownPrompt(items);
    try {
      await navigator.clipboard.writeText(md);
      setCopied(true);
      showNotification('Prompt de atritos copiado para colar no AGY ou AI Studio.');
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      showNotification('Não foi possível copiar automaticamente. Use Exportar .md.');
    }
  };

  const handleExportMd = () => {
    const md = buildFeedbackMarkdownPrompt(items);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `aureum_atritos_${new Date().toISOString().slice(0, 10)}.md`;
    link.click();
    URL.revokeObjectURL(url);
    showNotification('Arquivo Markdown de atritos exportado.');
  };

  const startEditing = (item: FrictionFeedbackItem) => {
    setEditingId(item.id);
    setEditTitle(item.title);
    setEditDetails(item.details);
    setEditScreen(item.screen);
    setEditPriority(item.priority);
  };

  const saveEdit = (item: FrictionFeedbackItem) => {
    if (!editTitle.trim()) return;
    onUpdateItem({
      ...item,
      title: editTitle.trim(),
      details: editDetails.trim(),
      screen: editScreen,
      priority: editPriority,
      updatedAt: new Date().toISOString(),
    });
    setEditingId(null);
  };

  return (
    <div className="space-y-6">
      {/* Intro & Export Actions */}
      <section className="bg-white dark:bg-[#0F0F10] border border-[#E5E5E0] dark:border-[#222225] rounded-xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#E5E5E0] dark:border-[#222225]">
          <div>
            <h2 className="font-editorial text-base font-semibold text-[#111111] dark:text-[#F5F5F5]">
              Diário de Atritos & Recomendações de Mudança
            </h2>
            <p className="text-xs text-[#6E6E73] dark:text-[#8E8E93] mt-0.5">
              Registre incômodos de uso ao longo do tempo (salvos no seu cofre criptografado) e
              copie um prompt pronto para o AGY ou assistente resolver.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopyPrompt}
              disabled={openCount === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#111111] hover:bg-[#2A2A2D] dark:bg-[#F5F5F5] dark:hover:bg-[#DCDCE0] text-white dark:text-[#09090B] text-xs font-semibold transition-colors cursor-pointer disabled:opacity-40"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Prompt Copiado' : 'Copiar Prompt p/ AGY'}</span>
            </button>

            <button
              type="button"
              onClick={handleExportMd}
              disabled={items.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#E5E5E0] dark:border-[#222225] text-xs font-medium text-[#111111] dark:text-[#F5F5F5] hover:bg-[#F7F7F5] dark:hover:bg-[#18181B] transition-colors cursor-pointer disabled:opacity-40"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Exportar .md</span>
            </button>
          </div>
        </div>

        {/* Add Form */}
        <form onSubmit={handleSubmitNew} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label
                htmlFor="fb-title"
                className="block text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] mb-1"
              >
                Resumo do atrito ou melhoria
              </label>
              <input
                id="fb-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ex: Quero filtrar extrato por cartão específico"
                className="w-full px-3 py-2 rounded-lg bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#27272A] text-sm text-[#111111] dark:text-[#F5F5F5] focus:outline-none focus:border-[#111111] dark:focus:border-[#F5F5F5]"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label
                  htmlFor="fb-screen"
                  className="block text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] mb-1"
                >
                  Tela
                </label>
                <select
                  id="fb-screen"
                  value={screen}
                  onChange={(e) => setScreen(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-lg bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#27272A] text-xs text-[#111111] dark:text-[#F5F5F5]"
                >
                  {SCREEN_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="fb-priority"
                  className="block text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] mb-1"
                >
                  Prioridade
                </label>
                <select
                  id="fb-priority"
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as FeedbackPriority)}
                  className="w-full px-2.5 py-2 rounded-lg bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#27272A] text-xs text-[#111111] dark:text-[#F5F5F5]"
                >
                  <option value="ALTA">Alta</option>
                  <option value="MEDIA">Média</option>
                  <option value="BAIXA">Baixa</option>
                </select>
              </div>
            </div>
          </div>

          <div>
            <label
              htmlFor="fb-details"
              className="block text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] mb-1"
            >
              Contexto / comportamento esperado (opcional)
            </label>
            <textarea
              id="fb-details"
              rows={2}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="Descreva o que incomodou ou o comportamento ideal..."
              className="w-full px-3 py-2 rounded-lg bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#27272A] text-xs text-[#111111] dark:text-[#F5F5F5] resize-none focus:outline-none focus:border-[#111111] dark:focus:border-[#F5F5F5]"
            />
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#111111] hover:bg-[#2A2A2D] dark:bg-[#F5F5F5] dark:hover:bg-[#DCDCE0] text-white dark:text-[#09090B] text-xs font-semibold transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Registrar Recomendação</span>
            </button>
          </div>
        </form>
      </section>

      {/* Filter & List */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#EBEBE6] dark:bg-[#18181B]">
            <button
              type="button"
              onClick={() => setFilter('OPEN')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                filter === 'OPEN'
                  ? 'bg-white dark:bg-[#27272A] text-[#111111] dark:text-[#F5F5F5] shadow-xs'
                  : 'text-[#6E6E73] dark:text-[#8E8E93]'
              }`}
            >
              Abertos ({openCount})
            </button>
            <button
              type="button"
              onClick={() => setFilter('RESOLVED')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                filter === 'RESOLVED'
                  ? 'bg-white dark:bg-[#27272A] text-[#111111] dark:text-[#F5F5F5] shadow-xs'
                  : 'text-[#6E6E73] dark:text-[#8E8E93]'
              }`}
            >
              Resolvidos ({resolvedCount})
            </button>
            <button
              type="button"
              onClick={() => setFilter('ALL')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                filter === 'ALL'
                  ? 'bg-white dark:bg-[#27272A] text-[#111111] dark:text-[#F5F5F5] shadow-xs'
                  : 'text-[#6E6E73] dark:text-[#8E8E93]'
              }`}
            >
              Todos ({items.length})
            </button>
          </div>
        </div>

        {visibleItems.length === 0 ? (
          <div className="p-10 rounded-xl bg-white dark:bg-[#0F0F10] border border-[#E5E5E0] dark:border-[#222225] text-center text-xs text-[#6E6E73] dark:text-[#8E8E93]">
            Nenhum registro neste filtro.
          </div>
        ) : (
          <div className="space-y-3">
            {visibleItems.map((item) => {
              const isEditing = editingId === item.id;
              const isConfirmingDel = confirmDeleteId === item.id;
              const pMeta = PRIORITY_META[item.priority];

              if (isEditing) {
                return (
                  <div
                    key={item.id}
                    className="p-4 rounded-xl bg-white dark:bg-[#0F0F10] border border-[#111111]/40 dark:border-[#F5F5F5]/40 space-y-3"
                  >
                    <input
                      type="text"
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#27272A] text-sm text-[#111111] dark:text-[#F5F5F5]"
                    />
                    <textarea
                      rows={2}
                      value={editDetails}
                      onChange={(e) => setEditDetails(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#27272A] text-xs text-[#111111] dark:text-[#F5F5F5] resize-none"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <select
                          value={editScreen}
                          onChange={(e) => setEditScreen(e.target.value)}
                          className="px-2.5 py-1.5 rounded-lg bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#27272A] text-xs text-[#111111] dark:text-[#F5F5F5]"
                        >
                          {SCREEN_OPTIONS.map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>
                        <select
                          value={editPriority}
                          onChange={(e) => setEditPriority(e.target.value as FeedbackPriority)}
                          className="px-2.5 py-1.5 rounded-lg bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#27272A] text-xs text-[#111111] dark:text-[#F5F5F5]"
                        >
                          <option value="ALTA">Alta</option>
                          <option value="MEDIA">Média</option>
                          <option value="BAIXA">Baixa</option>
                        </select>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="px-3 py-1.5 rounded-lg text-xs text-[#6E6E73] cursor-pointer"
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          onClick={() => saveEdit(item)}
                          className="px-3 py-1.5 rounded-lg bg-[#111111] dark:bg-[#F5F5F5] text-white dark:text-[#09090B] text-xs font-semibold cursor-pointer"
                        >
                          Salvar
                        </button>
                      </div>
                    </div>
                  </div>
                );
              }

              return (
                <div
                  key={item.id}
                  className="p-4 rounded-xl bg-white dark:bg-[#0F0F10] border border-[#E5E5E0] dark:border-[#222225] space-y-2.5"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded uppercase ${pMeta.badgeClass}`}
                        >
                          {pMeta.label}
                        </span>
                        <span className="text-[11px] font-mono text-[#6E6E73] dark:text-[#8E8E93]">
                          {item.screen} · {item.createdAt.slice(0, 10).split('-').reverse().join('/')}
                        </span>
                      </div>
                      <h3
                        className={`text-sm font-semibold ${
                          item.status === 'RESOLVIDO'
                            ? 'line-through text-[#6E6E73] dark:text-[#8E8E93]'
                            : 'text-[#111111] dark:text-[#F5F5F5]'
                        }`}
                      >
                        {item.title}
                      </h3>
                      {item.details && (
                        <p className="text-xs text-[#6E6E73] dark:text-[#8E8E93] leading-relaxed whitespace-pre-line">
                          {item.details}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <select
                        aria-label={`Status de ${item.title}`}
                        value={item.status}
                        onChange={(e) =>
                          onUpdateItem({
                            ...item,
                            status: e.target.value as FeedbackStatus,
                            updatedAt: new Date().toISOString(),
                          })
                        }
                        className={`px-2 py-1 rounded text-[11px] font-medium cursor-pointer border-0 ${STATUS_META[item.status].className}`}
                      >
                        <option value="ABERTO">Aberto</option>
                        <option value="EM_ANDAMENTO">Em andamento</option>
                        <option value="RESOLVIDO">Resolvido</option>
                      </select>

                      <button
                        type="button"
                        onClick={() => startEditing(item)}
                        aria-label={`Editar ${item.title}`}
                        className="p-1.5 rounded text-[#6E6E73] hover:text-[#111111] dark:hover:text-[#F5F5F5] hover:bg-[#F7F7F5] dark:hover:bg-[#18181B] cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>

                      {isConfirmingDel ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteItem(item.id);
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
                            Não
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(item.id)}
                          aria-label={`Excluir ${item.title}`}
                          className="p-1.5 rounded text-[#98989D] hover:text-[#991B1B] dark:hover:text-[#F87171] hover:bg-[#F7F7F5] dark:hover:bg-[#18181B] cursor-pointer"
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
      </section>
    </div>
  );
};

interface QuickFeedbackModalProps {
  isOpen: boolean;
  currentTab: TabType;
  openCount: number;
  onClose: () => void;
  onAddItem: (item: FrictionFeedbackItem) => void;
  onOpenFullBacklog: () => void;
}

export const QuickFeedbackModal: React.FC<QuickFeedbackModalProps> = ({
  isOpen,
  currentTab,
  openCount,
  onClose,
  onAddItem,
  onOpenFullBacklog,
}) => {
  const [title, setTitle] = useState('');
  const [details, setDetails] = useState('');
  const [screen, setScreen] = useState<string>(SCREEN_LABELS[currentTab] || 'Geral');
  const [priority, setPriority] = useState<FeedbackPriority>('MEDIA');

  useEffect(() => {
    if (isOpen) {
      setScreen(SCREEN_LABELS[currentTab] || 'Geral');
    }
  }, [isOpen, currentTab]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const now = new Date().toISOString();
    onAddItem({
      id: `fb_${Date.now()}`,
      title: title.trim(),
      details: details.trim(),
      screen,
      priority,
      status: 'ABERTO',
      createdAt: now,
      updatedAt: now,
    });
    setTitle('');
    setDetails('');
    setPriority('MEDIA');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
      <div className="w-full max-w-md bg-white dark:bg-[#0F0F10] border border-[#E5E5E0] dark:border-[#222225] rounded-xl p-6 shadow-2xl space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-[#E5E5E0] dark:border-[#222225]">
          <div className="flex items-center gap-2">
            <MessageSquarePlus className="w-4 h-4 text-[#6E6E73] dark:text-[#8E8E93]" />
            <h2 className="font-editorial text-base font-semibold text-[#111111] dark:text-[#F5F5F5]">
              Registrar Atrito ou Melhoria
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar modal"
            className="p-1 text-[#6E6E73] hover:text-[#111111] dark:hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label
              htmlFor="qfb-title"
              className="block text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] mb-1"
            >
              O que incomodou ou pode melhorar?
            </label>
            <input
              id="qfb-title"
              type="text"
              required
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex: Campo de categoria deveria sugerir última usada"
              className="w-full px-3 py-2 rounded-lg bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#2E2E33] text-sm text-[#111111] dark:text-[#F5F5F5] focus:outline-none focus:border-[#111111] dark:focus:border-[#F5F5F5]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="qfb-screen"
                className="block text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] mb-1"
              >
                Tela
              </label>
              <select
                id="qfb-screen"
                value={screen}
                onChange={(e) => setScreen(e.target.value)}
                className="w-full px-2.5 py-2 rounded-lg bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#2E2E33] text-xs text-[#111111] dark:text-[#F5F5F5]"
              >
                {SCREEN_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                htmlFor="qfb-priority"
                className="block text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] mb-1"
              >
                Prioridade
              </label>
              <select
                id="qfb-priority"
                value={priority}
                onChange={(e) => setPriority(e.target.value as FeedbackPriority)}
                className="w-full px-2.5 py-2 rounded-lg bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#2E2E33] text-xs text-[#111111] dark:text-[#F5F5F5]"
              >
                <option value="ALTA">Alta</option>
                <option value="MEDIA">Média</option>
                <option value="BAIXA">Baixa</option>
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="qfb-details"
              className="block text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] mb-1"
            >
              Detalhes (opcional)
            </label>
            <textarea
              id="qfb-details"
              rows={3}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="Detalhes adicionais para quando o AGY ou a IA revisarem..."
              className="w-full px-3 py-2 rounded-lg bg-[#F7F7F5] dark:bg-[#18181B] border border-[#E5E5E0] dark:border-[#2E2E33] text-xs text-[#111111] dark:text-[#F5F5F5] resize-none"
            />
          </div>

          <div className="flex items-center justify-between pt-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenFullBacklog();
              }}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#6E6E73] dark:text-[#8E8E93] hover:text-[#111111] dark:hover:text-[#F5F5F5] cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Ver backlog ({openCount})</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-2 rounded-lg bg-[#F0F0EC] dark:bg-[#18181B] text-[#6E6E73] dark:text-[#8E8E93] text-xs font-medium cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-[#111111] dark:bg-[#F5F5F5] text-white dark:text-[#09090B] text-xs font-semibold cursor-pointer"
              >
                Salvar Atrito
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
