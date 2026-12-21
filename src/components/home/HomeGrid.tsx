import { useRef, type CSSProperties, type ReactNode } from "react";
import {
  DndContext, KeyboardSensor, MouseSensor, TouchSensor, closestCenter, useSensor, useSensors, type DragEndEvent,
} from "@dnd-kit/core";
import { SortableContext, rectSortingStrategy, sortableKeyboardCoordinates, useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, X } from "lucide-react";
import { HOME_COLS, isStatWidget, widgetDef, type WidgetId, type WidgetLayout } from "@/lib/homeLayout";
import { cn } from "@/lib/utils";

type GridProps = {
  widgets: WidgetLayout[];
  customizing: boolean;
  render: (item: WidgetLayout) => ReactNode;
  onMove: (activeId: string, overId: string) => void;
  onResize: (id: WidgetId, w: number, h: number | null) => void;
  onRemove: (id: WidgetId) => void;
};

/**
 * The home page's widget grid: 12 columns from lg up, 2 below (number cards side by side,
 * everything else full width). In customize mode each widget gets a drag handle, a remove
 * button and a corner to resize.
 */
export function HomeGrid({ widgets, customizing, render, onMove, onResize, onRemove }: GridProps) {
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  function onDragEnd(e: DragEndEvent) {
    if (e.over && e.active.id !== e.over.id) onMove(String(e.active.id), String(e.over.id));
  }

  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
      <SortableContext items={widgets.map((w) => w.id)} strategy={rectSortingStrategy} disabled={!customizing}>
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-12">
          {widgets.map((item) => (
            <GridItem key={item.id} item={item} customizing={customizing} onResize={onResize} onRemove={onRemove}>
              {render(item)}
            </GridItem>
          ))}
        </div>
      </SortableContext>
    </DndContext>
  );
}

function GridItem({ item, customizing, onResize, onRemove, children }: {
  item: WidgetLayout; customizing: boolean; children: ReactNode;
  onResize: GridProps["onResize"]; onRemove: GridProps["onRemove"];
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } =
    useSortable({ id: item.id, disabled: !customizing });
  const nodeRef = useRef<HTMLDivElement | null>(null);
  const drag = useRef<{ x: number; y: number; w: number; h: number; step: number } | null>(null);
  const label = widgetDef(item.id)?.label ?? "Widget";

  function startResize(e: React.PointerEvent<HTMLDivElement>) {
    const el = nodeRef.current;
    const grid = el?.parentElement;
    if (!el || !grid) return;
    e.preventDefault();
    e.stopPropagation();
    const gap = parseFloat(getComputedStyle(grid).columnGap) || 16;
    const colPx = (grid.clientWidth - gap * (HOME_COLS - 1)) / HOME_COLS;
    drag.current = { x: e.clientX, y: e.clientY, w: item.w, h: el.offsetHeight, step: colPx + gap };
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function moveResize(e: React.PointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (!d) return;
    onResize(item.id, d.w + Math.round((e.clientX - d.x) / d.step), d.h + (e.clientY - d.y));
  }

  const style: CSSProperties & Record<"--w", number> = {
    "--w": item.w,
    transform: CSS.Translate.toString(transform),
    transition,
    ...(item.h !== null ? { height: item.h } : {}),
  };

  return (
    <div
      ref={(el) => { nodeRef.current = el; setNodeRef(el); }}
      style={style}
      className={cn(
        "relative min-w-0 lg:[grid-column:span_var(--w)/span_var(--w)]",
        isStatWidget(item.id) ? "col-span-1" : "col-span-2",
        customizing && "rounded-card outline-2 outline-dashed outline-offset-2 outline-ring/60",
        isDragging && "z-20 opacity-80",
      )}
    >
      {children}
      {customizing && (
        <>
          <div className="absolute right-1.5 top-1.5 z-10 flex gap-1">
            <button
              type="button" ref={setActivatorNodeRef} {...attributes} {...listeners}
              aria-label={`Move ${label}`} title="Drag to move"
              className="grid h-10 w-10 touch-none cursor-grab place-items-center rounded-lg border bg-card text-muted-foreground shadow-sm hover:text-foreground active:cursor-grabbing"
            >
              <GripVertical className="h-4 w-4" />
            </button>
            <button
              type="button" onClick={() => onRemove(item.id)} aria-label={`Remove ${label}`} title="Remove"
              className="grid h-10 w-10 place-items-center rounded-lg border bg-card text-muted-foreground shadow-sm hover:text-destructive"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          {/* Width follows the 12-column grid, so resizing is offered from lg up only. */}
          <div
            role="separator" aria-label={`Resize ${label}`}
            title="Drag to resize · double-click for automatic height"
            onPointerDown={startResize} onPointerMove={moveResize}
            onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}
            onDoubleClick={() => onResize(item.id, item.w, widgetDef(item.id)?.h ?? null)}
            className="absolute bottom-0 right-0 z-10 hidden h-6 w-6 touch-none cursor-se-resize rounded-br-card border-b-4 border-r-4 border-ring lg:block"
          />
        </>
      )}
    </div>
  );
}
