import { useMemo, useState } from 'react';
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import { CSS } from '@dnd-kit/utilities';
import { GripVertical } from 'lucide-react';
import { formatCurrency } from '../../types/crm.ts';
import {
  DEAL_STAGE_OPTIONS,
  type Deal,
  type DealStage,
} from '../../types/operations.ts';

interface DealCardProps {
  deal: Deal;
  canDrag: boolean;
  onEdit: (deal: Deal) => void;
  isOverlay?: boolean;
}

function DealCardContent({ deal, canDrag }: { deal: Deal; canDrag: boolean }) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          {deal.title}
        </p>
        {canDrag && (
          <GripVertical className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
        )}
      </div>
      <p className="truncate text-xs text-slate-500 dark:text-slate-400">
        {deal.customerName ?? deal.leadName ?? 'Unlinked'}
      </p>
      <div className="flex items-center justify-between pt-1 text-xs">
        <span className="font-bold text-indigo-600 dark:text-indigo-400">
          {formatCurrency(deal.value)}
        </span>
        <span className="text-slate-400 dark:text-slate-500">
          {deal.expectedCloseDate ?? 'No date'}
        </span>
      </div>
    </div>
  );
}

function DraggableDealCard({ deal, canDrag, onEdit }: DealCardProps) {
  const { attributes, listeners, setNodeRef, transform, isDragging } =
    useDraggable({
      id: `deal-${deal.id}`,
      data: { deal },
      disabled: !canDrag,
    });

  const style = transform
    ? { transform: CSS.Translate.toString(transform) }
    : undefined;

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      onDoubleClick={() => onEdit(deal)}
      className={`rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm transition dark:border-slate-700 dark:bg-slate-900 ${
        canDrag ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'
      } ${isDragging ? 'opacity-40' : 'hover:border-indigo-300 dark:hover:border-indigo-700'}`}
    >
      <DealCardContent deal={deal} canDrag={canDrag} />
    </div>
  );
}

function StageColumn({
  stage,
  label,
  deals,
  canDrag,
  onEdit,
}: {
  stage: DealStage;
  label: string;
  deals: Deal[];
  canDrag: boolean;
  onEdit: (deal: Deal) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: stage,
  });

  const totalValue = deals.reduce((sum, d) => sum + d.value, 0);

  return (
    <div
      ref={setNodeRef}
      className={`flex min-h-[340px] w-72 shrink-0 flex-col rounded-2xl border p-3 transition ${
        isOver
          ? 'border-indigo-500 bg-indigo-50/70 ring-2 ring-indigo-500/20 dark:border-indigo-500 dark:bg-indigo-950/40'
          : 'border-slate-200 bg-slate-100/70 dark:border-slate-800 dark:bg-slate-900/50'
      }`}
    >
      <div className="mb-3 flex items-center justify-between px-1">
        <div>
          <p className="text-xs font-bold tracking-wide text-slate-800 uppercase dark:text-slate-200">
            {label}
          </p>
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            {formatCurrency(totalValue)}
          </p>
        </div>
        <span className="rounded-full bg-white px-2 py-0.5 text-xs font-semibold text-slate-700 shadow-xs dark:bg-slate-800 dark:text-slate-300">
          {deals.length}
        </span>
      </div>

      <div className="flex flex-1 flex-col gap-2.5">
        {deals.map((deal) => (
          <DraggableDealCard
            key={deal.id}
            deal={deal}
            canDrag={canDrag}
            onEdit={onEdit}
          />
        ))}
        {deals.length === 0 && (
          <div className="flex flex-1 items-center justify-center rounded-xl border border-dashed border-slate-300 p-4 text-center text-xs text-slate-400 dark:border-slate-700">
            Drop deal here
          </div>
        )}
      </div>
    </div>
  );
}

interface DealsKanbanBoardProps {
  deals: Deal[];
  canDrag: boolean;
  onMoveStage: (dealId: number, nextStage: DealStage) => void;
  onEdit: (deal: Deal) => void;
}

export function DealsKanbanBoard({
  deals,
  canDrag,
  onMoveStage,
  onEdit,
}: DealsKanbanBoardProps) {
  const [activeDeal, setActiveDeal] = useState<Deal | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    }),
  );

  const grouped = useMemo(() => {
    const map = new Map<DealStage, Deal[]>();
    for (const s of DEAL_STAGE_OPTIONS) map.set(s.value, []);
    for (const d of deals) {
      const list = map.get(d.stage) ?? [];
      list.push(d);
      map.set(d.stage, list);
    }
    return map;
  }, [deals]);

  const handleDragStart = (event: DragStartEvent) => {
    const deal = event.active.data.current?.deal as Deal | undefined;
    if (deal) setActiveDeal(deal);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    setActiveDeal(null);
    const { active, over } = event;
    if (!over) return;

    const deal = active.data.current?.deal as Deal | undefined;
    const nextStage = over.id as DealStage;
    if (!deal || deal.stage === nextStage) return;

    onMoveStage(deal.id, nextStage);
  };

  return (
    <DndContext
      sensors={sensors}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
    >
      <div className="flex gap-4 overflow-x-auto pb-3">
        {DEAL_STAGE_OPTIONS.map((stage) => (
          <StageColumn
            key={stage.value}
            stage={stage.value}
            label={stage.label}
            deals={grouped.get(stage.value) ?? []}
            canDrag={canDrag}
            onEdit={onEdit}
          />
        ))}
      </div>

      <DragOverlay>
        {activeDeal && (
          <div className="w-64 rounded-xl border border-indigo-400 bg-white p-3.5 shadow-xl dark:border-indigo-500 dark:bg-slate-900">
            <DealCardContent deal={activeDeal} canDrag={false} />
          </div>
        )}
      </DragOverlay>
    </DndContext>
  );
}
