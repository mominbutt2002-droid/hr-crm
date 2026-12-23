"use client";

import {
  ImageOff,
  Monitor,
  MousePointer2,
  Shuffle,
  SquareDashed,
  Trash,
  Upload,
  X,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Field, inputClass } from "@/components/ui/field";
import { type Status, ZONE_TYPES, type ZoneType } from "@/db/schema";
import { useRouter } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import {
  deleteDesk,
  deleteZone,
  generatePlan,
  moveDesk,
  type OfficeResult,
  removePlanImage,
  saveDesk,
  saveZone,
} from "./actions";
import {
  clamp01,
  isValidZone,
  moveRect,
  nextDeskCode,
  type Point,
  pcFor,
  type Rect,
  rectFromPoints,
  resizeRect,
  toFraction,
} from "./geometry";
import { PlanCanvas, pct, ZoneBox, type ZoneShape } from "./plan-canvas";
import type { OfficePlanData, PlanDesk } from "./queries";

type Mode = "select" | "desk" | "zone";

type Selection =
  | { kind: "desk"; id: string }
  | { kind: "zone"; id: string }
  | { kind: "newDesk"; x: number; y: number }
  | { kind: "newZone"; rect: Rect }
  | null;

type Drag =
  | { kind: "desk"; id: string; start: Point; orig: Point; moved: boolean }
  | { kind: "zone"; id: string; start: Point; orig: Rect; moved: boolean }
  | { kind: "resize"; id: string; start: Point; orig: Rect; moved: boolean }
  | { kind: "draw"; start: Point; cur: Point };

const MOVE_THRESHOLD = 0.004;

const statusColor: Record<Status, string> = {
  IN: "var(--st-in)",
  OUT: "var(--st-out)",
  OFF: "var(--st-off)",
};

export function PlanEditor({ data }: { data: OfficePlanData }) {
  const t = useTranslations("office");
  const tz = useTranslations("zoneType");
  const te = useTranslations("errors");
  const router = useRouter();
  const canvasRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [pending, start] = useTransition();

  const [mode, setMode] = useState<Mode>("select");
  const [desks, setDesks] = useState(data.desks);
  const [zones, setZones] = useState<ZoneShape[]>(data.zones);
  const [selection, setSelection] = useState<Selection>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(
    null,
  );

  // Новые данные с сервера (после сохранения) — если сейчас ничего не тащим
  // biome-ignore lint/correctness/useExhaustiveDependencies: синхронизируем только при новых данных, а не при каждом шаге перетаскивания
  useEffect(() => {
    if (!drag) {
      setDesks(data.desks);
      setZones(data.zones);
    }
  }, [data.desks, data.zones]);

  // Escape отменяет рисование и снимает выделение
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setDrag(null);
        setSelection(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  function run(
    action: () => Promise<OfficeResult>,
    okText?: string,
    after?: (r: OfficeResult) => void,
  ) {
    setMessage(null);
    start(async () => {
      const res = await action();
      if (res.ok) {
        if (okText) setMessage({ ok: true, text: okText });
        after?.(res);
      } else {
        setMessage({ ok: false, text: te(res.error as "generic") });
      }
      router.refresh();
    });
  }

  const point = (e: React.PointerEvent) => {
    const box = canvasRef.current?.getBoundingClientRect();
    return box ? toFraction(e.clientX, e.clientY, box) : { x: 0, y: 0 };
  };

  function capture(e: React.PointerEvent) {
    canvasRef.current?.setPointerCapture(e.pointerId);
  }

  // ─── Указатель на пустом месте плана ───
  function onCanvasDown(e: React.PointerEvent) {
    if (e.button !== 0) return;
    const p = point(e);
    if (mode === "desk") setSelection({ kind: "newDesk", x: p.x, y: p.y });
    else if (mode === "zone") {
      capture(e);
      setDrag({ kind: "draw", start: p, cur: p });
    } else setSelection(null);
  }

  function onDeskDown(e: React.PointerEvent, d: PlanDesk) {
    if (e.button !== 0) return;
    e.stopPropagation();
    capture(e);
    setDrag({
      kind: "desk",
      id: d.id,
      start: point(e),
      orig: { x: d.x, y: d.y },
      moved: false,
    });
  }

  function onZoneDown(e: React.PointerEvent, z: ZoneShape) {
    if (mode !== "select" || e.button !== 0) return; // в других режимах клик идёт на план
    e.stopPropagation();
    capture(e);
    setDrag({ kind: "zone", id: z.id, start: point(e), orig: z, moved: false });
  }

  function onResizeDown(e: React.PointerEvent, z: ZoneShape) {
    if (e.button !== 0) return;
    e.stopPropagation();
    capture(e);
    setDrag({
      kind: "resize",
      id: z.id,
      start: point(e),
      orig: z,
      moved: false,
    });
  }

  function onMove(e: React.PointerEvent) {
    if (!drag) return;
    const p = point(e);
    if (drag.kind === "draw") {
      setDrag({ ...drag, cur: p });
      return;
    }
    const dx = p.x - drag.start.x;
    const dy = p.y - drag.start.y;
    const moved = drag.moved || Math.hypot(dx, dy) > MOVE_THRESHOLD;
    if (!moved) return;
    if (drag.kind === "desk") {
      const x = clamp01(drag.orig.x + dx);
      const y = clamp01(drag.orig.y + dy);
      setDesks((ds) => ds.map((d) => (d.id === drag.id ? { ...d, x, y } : d)));
    } else {
      const r =
        drag.kind === "zone"
          ? moveRect(drag.orig, dx, dy)
          : resizeRect(drag.orig, dx, dy);
      setZones((zs) => zs.map((z) => (z.id === drag.id ? { ...z, ...r } : z)));
    }
    if (!drag.moved) setDrag({ ...drag, moved: true });
  }

  function onUp() {
    if (!drag) return;
    const d = drag;
    setDrag(null);
    if (d.kind === "draw") {
      const rect = rectFromPoints(d.start, d.cur);
      if (isValidZone(rect)) setSelection({ kind: "newZone", rect });
      return;
    }
    if (d.kind === "desk") {
      if (!d.moved) return setSelection({ kind: "desk", id: d.id });
      const desk = desks.find((x) => x.id === d.id);
      if (desk) run(() => moveDesk(d.id, { x: desk.x, y: desk.y }));
      return;
    }
    if (!d.moved) return setSelection({ kind: "zone", id: d.id });
    const z = zones.find((x) => x.id === d.id);
    if (z)
      run(() =>
        saveZone(z.id, {
          type: z.type,
          label: z.label ?? "",
          x: z.x,
          y: z.y,
          w: z.w,
          h: z.h,
        }),
      );
  }

  // Стрелки двигают выбранное место (для клавиатуры)
  function onDeskKey(e: React.KeyboardEvent, d: PlanDesk) {
    const step = e.shiftKey ? 0.02 : 0.005;
    const delta: Record<string, Point> = {
      ArrowLeft: { x: -step, y: 0 },
      ArrowRight: { x: step, y: 0 },
      ArrowUp: { x: 0, y: -step },
      ArrowDown: { x: 0, y: step },
    };
    const m = delta[e.key];
    if (!m) return;
    e.preventDefault();
    const x = clamp01(d.x + m.x);
    const y = clamp01(d.y + m.y);
    setDesks((ds) => ds.map((v) => (v.id === d.id ? { ...v, x, y } : v)));
    run(() => moveDesk(d.id, { x, y }));
  }

  async function onUpload(file: File) {
    setMessage(null);
    let width = 0;
    let height = 0;
    try {
      const bmp = await createImageBitmap(file);
      width = bmp.width;
      height = bmp.height;
      bmp.close();
    } catch {
      setMessage({ ok: false, text: te("imageType") });
      return;
    }
    const fd = new FormData();
    fd.set("file", file);
    fd.set("width", String(width));
    fd.set("height", String(height));
    start(async () => {
      const res = await fetch("/api/office-plan/image", {
        method: "POST",
        body: fd,
      });
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      if (res.ok) setMessage({ ok: true, text: t("uploaded") });
      else
        setMessage({
          ok: false,
          text: te((body.error ?? "generic") as "generic"),
        });
      router.refresh();
    });
  }

  const draftRect =
    drag?.kind === "draw" ? rectFromPoints(drag.start, drag.cur) : null;
  const selDesk =
    selection?.kind === "desk"
      ? desks.find((d) => d.id === selection.id)
      : undefined;
  const selZone =
    selection?.kind === "zone"
      ? zones.find((z) => z.id === selection.id)
      : undefined;
  const occupied = desks.filter((d) => d.employeeId).length;

  const modes: { key: Mode; icon: typeof Monitor; label: string }[] = [
    { key: "select", icon: MousePointer2, label: t("mode.select") },
    { key: "desk", icon: Monitor, label: t("mode.desk") },
    { key: "zone", icon: SquareDashed, label: t("mode.zone") },
  ];

  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_20rem]">
      <div className="space-y-3">
        {/* Панель инструментов */}
        <div className="flex flex-wrap items-center gap-2">
          <fieldset className="glass inline-flex rounded-2xl p-1">
            <legend className="sr-only">{t("mode.title")}</legend>
            {modes.map((m) => (
              <label
                key={m.key}
                className={cn(
                  "relative inline-flex cursor-pointer items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium transition-colors has-focus-visible:ring-4 has-focus-visible:ring-ring",
                  mode === m.key
                    ? "text-primary-fg"
                    : "text-muted hover:text-fg",
                )}
              >
                <input
                  type="radio"
                  name="plan-mode"
                  className="sr-only"
                  checked={mode === m.key}
                  onChange={() => {
                    setMode(m.key);
                    setSelection(null);
                  }}
                />
                {mode === m.key && (
                  <motion.span
                    layoutId="plan-mode"
                    className="absolute inset-0 -z-10 rounded-xl bg-primary"
                    transition={{ type: "spring", stiffness: 420, damping: 34 }}
                  />
                )}
                <m.icon className="size-4" />
                {m.label}
              </label>
            ))}
          </fieldset>
          <div className="ml-auto flex flex-wrap gap-2">
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="sr-only"
              aria-label={t("upload")}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) onUpload(f);
                e.target.value = "";
              }}
            />
            <Button
              variant="outline"
              className="h-10"
              disabled={pending}
              onClick={() => fileRef.current?.click()}
            >
              <Upload className="size-4" /> {t("upload")}
            </Button>
            {data.image && (
              <Button
                variant="outline"
                className="h-10"
                disabled={pending}
                onClick={() =>
                  confirm(t("removeImageConfirm")) &&
                  run(removePlanImage, t("imageRemoved"))
                }
              >
                <ImageOff className="size-4" /> {t("removeImage")}
              </Button>
            )}
            <Button
              variant="outline"
              className="h-10"
              disabled={pending}
              onClick={() =>
                confirm(t("generateConfirm")) &&
                run(generatePlan, t("generated"), () => setSelection(null))
              }
            >
              <Shuffle className="size-4" /> {t("generate")}
            </Button>
          </div>
        </div>
        <p className="text-sm text-muted">{t(`hint.${mode}`)}</p>

        {/* Сам план */}
        <PlanCanvas
          ref={canvasRef}
          aspect={data.aspect}
          image={data.image}
          onPointerDown={onCanvasDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={() => setDrag(null)}
          className={cn(
            mode === "desk" && "cursor-copy",
            mode === "zone" && "cursor-crosshair",
          )}
        >
          {zones.map((z) => (
            <ZoneBox
              key={z.id}
              zone={z}
              selected={selZone?.id === z.id}
              onPointerDown={(e) => onZoneDown(e, z)}
            >
              {mode === "select" && selZone?.id === z.id && (
                <span
                  role="presentation"
                  onPointerDown={(e) => onResizeDown(e, z)}
                  className="absolute -bottom-1.5 -right-1.5 size-4 cursor-nwse-resize rounded-md border-2 border-white bg-primary shadow"
                />
              )}
            </ZoneBox>
          ))}
          {draftRect && (
            <ZoneBox
              zone={{ type: "OPENSPACE", label: "", ...draftRect }}
              draft
            />
          )}
          {selection?.kind === "newZone" && (
            <ZoneBox
              zone={{ type: "OPENSPACE", label: "", ...selection.rect }}
              draft
              selected
            />
          )}

          {desks.map((d) => (
            <DeskMarker
              key={d.id}
              desk={d}
              selected={selDesk?.id === d.id}
              dragging={drag?.kind === "desk" && drag.id === d.id}
              onPointerDown={(e) => onDeskDown(e, d)}
              onKeyDown={(e) => onDeskKey(e, d)}
              onFocusSelect={() => setSelection({ kind: "desk", id: d.id })}
              label={t("deskLabel", { code: d.code })}
            />
          ))}
          {selection?.kind === "newDesk" && (
            <span
              className="pointer-events-none absolute flex size-9 -translate-x-1/2 -translate-y-1/2 animate-pulse items-center justify-center rounded-full border-2 border-dashed border-primary bg-primary/20"
              style={{ left: pct(selection.x), top: pct(selection.y) }}
            />
          )}
        </PlanCanvas>

        {/* Легенда */}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-muted">
          <span>
            {t("stats", {
              total: desks.length,
              occupied,
              free: desks.length - occupied,
            })}
          </span>
          {(["IN", "OUT", "OFF"] as const).map((s) => (
            <span key={s} className="inline-flex items-center gap-1.5">
              <span
                className="size-2.5 rounded-full"
                style={{ background: statusColor[s] }}
              />
              {t(`legend.${s}`)}
            </span>
          ))}
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-full border-2 border-dashed border-muted" />
            {t("legend.free")}
          </span>
        </div>
      </div>

      {/* Панель свойств */}
      <aside className="xl:sticky xl:top-24 xl:self-start">
        <AnimatePresence mode="wait">
          {message && (
            <motion.p
              key={message.text}
              role={message.ok ? "status" : "alert"}
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className={cn(
                "mb-3 rounded-xl px-4 py-2.5 text-sm",
                message.ok
                  ? "bg-st-in/15 text-st-in"
                  : "bg-danger/10 text-danger",
              )}
            >
              {message.text}
            </motion.p>
          )}
        </AnimatePresence>
        <AnimatePresence mode="wait">
          {selection?.kind === "newDesk" || selDesk ? (
            <motion.div key={selDesk?.id ?? "new-desk"} {...panelAnim}>
              <DeskPanel
                desk={selDesk}
                point={selection?.kind === "newDesk" ? selection : undefined}
                desks={desks}
                employees={data.employees}
                pending={pending}
                onClose={() => setSelection(null)}
                onSave={(id, values) =>
                  run(
                    () => saveDesk(id, values),
                    t("saved"),
                    (r) =>
                      r.ok && r.id
                        ? setSelection({ kind: "desk", id: r.id })
                        : undefined,
                  )
                }
                onDelete={(id) =>
                  confirm(t("deleteDeskConfirm")) &&
                  run(
                    () => deleteDesk(id),
                    t("deleted"),
                    () => setSelection(null),
                  )
                }
              />
            </motion.div>
          ) : selection?.kind === "newZone" || selZone ? (
            <motion.div key={selZone?.id ?? "new-zone"} {...panelAnim}>
              <ZonePanel
                zone={selZone}
                pending={pending}
                onClose={() => setSelection(null)}
                onSave={(type, label) => {
                  const r =
                    selZone ??
                    (selection?.kind === "newZone" ? selection.rect : null);
                  if (!r) return;
                  run(
                    () =>
                      saveZone(selZone?.id ?? null, {
                        type,
                        label,
                        x: r.x,
                        y: r.y,
                        w: r.w,
                        h: r.h,
                      }),
                    t("saved"),
                    (res) =>
                      res.ok && res.id
                        ? setSelection({ kind: "zone", id: res.id })
                        : undefined,
                  );
                }}
                onDelete={(id) =>
                  confirm(t("deleteZoneConfirm")) &&
                  run(
                    () => deleteZone(id),
                    t("deleted"),
                    () => setSelection(null),
                  )
                }
                typeLabel={(z) => tz(z)}
              />
            </motion.div>
          ) : (
            <motion.div
              key="empty"
              {...panelAnim}
              className="glass rounded-3xl p-6 text-sm text-muted"
            >
              {t("panelEmpty")}
            </motion.div>
          )}
        </AnimatePresence>
      </aside>
    </div>
  );
}

const panelAnim = {
  initial: { opacity: 0, x: 12 },
  animate: { opacity: 1, x: 0 },
  exit: { opacity: 0, x: -12 },
  transition: { duration: 0.2 },
};

function DeskMarker({
  desk,
  selected,
  dragging,
  label,
  onPointerDown,
  onKeyDown,
  onFocusSelect,
}: {
  desk: PlanDesk;
  selected: boolean;
  dragging: boolean;
  label: string;
  onPointerDown: (e: React.PointerEvent) => void;
  onKeyDown: (e: React.KeyboardEvent) => void;
  onFocusSelect: () => void;
}) {
  const color = desk.employeeStatus
    ? statusColor[desk.employeeStatus]
    : undefined;
  const firstName = desk.employeeName?.split(" ")[0];
  return (
    <div
      className="absolute z-10 flex -translate-x-1/2 -translate-y-[18px] flex-col items-center"
      style={{ left: pct(desk.x), top: pct(desk.y) }}
    >
      <motion.button
        type="button"
        aria-label={`${label}${desk.employeeName ? `, ${desk.employeeName}` : ""}`}
        aria-pressed={selected}
        onPointerDown={onPointerDown}
        onKeyDown={onKeyDown}
        onClick={onFocusSelect}
        animate={{ scale: dragging ? 1.18 : selected ? 1.1 : 1 }}
        whileHover={{ scale: 1.12 }}
        className={cn(
          "flex size-9 cursor-grab items-center justify-center rounded-full border-2 text-[11px] font-bold shadow-lg outline-none focus-visible:ring-4 focus-visible:ring-ring active:cursor-grabbing",
          color
            ? "border-white text-white"
            : "border-dashed border-muted bg-card-strong text-fg",
          selected && "ring-4 ring-ring",
        )}
        style={color ? { background: color } : undefined}
      >
        {desk.code}
      </motion.button>
      <span className="pointer-events-none mt-0.5 max-w-24 truncate rounded-md bg-card-strong/90 px-1.5 text-[10px] font-medium leading-4 shadow-sm">
        {desk.pcNumber ?? desk.code}
        {firstName ? ` · ${firstName}` : ""}
      </span>
    </div>
  );
}

function DeskPanel({
  desk,
  point,
  desks,
  employees,
  pending,
  onSave,
  onDelete,
  onClose,
}: {
  desk?: PlanDesk;
  point?: { x: number; y: number };
  desks: PlanDesk[];
  employees: OfficePlanData["employees"];
  pending: boolean;
  onSave: (
    id: string | null,
    v: {
      code: string;
      pcNumber: string;
      employeeId: string;
      x: number;
      y: number;
    },
  ) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
}) {
  const t = useTranslations("office");
  const defaultCode = desk?.code ?? nextDeskCode(desks.map((d) => d.code));
  const [code, setCode] = useState(defaultCode);
  const [pc, setPc] = useState(desk?.pcNumber ?? pcFor(defaultCode));
  const [pcTouched, setPcTouched] = useState(!!desk);
  const [employeeId, setEmployeeId] = useState(desk?.employeeId ?? "");

  return (
    <form
      className="glass space-y-4 rounded-3xl p-6"
      onSubmit={(e) => {
        e.preventDefault();
        const pos = desk ?? point;
        if (!pos) return;
        onSave(desk?.id ?? null, {
          code,
          pcNumber: pc,
          employeeId,
          x: pos.x,
          y: pos.y,
        });
      }}
    >
      <PanelHeader
        title={desk ? t("deskTitle", { code: desk.code }) : t("newDesk")}
        onClose={onClose}
      />
      <div className="grid grid-cols-2 gap-3">
        <Field label={t("deskCode")} htmlFor="desk-code">
          <input
            id="desk-code"
            value={code}
            required
            maxLength={10}
            onChange={(e) => {
              setCode(e.target.value);
              if (!pcTouched) setPc(pcFor(e.target.value.trim()));
            }}
            className={inputClass}
          />
        </Field>
        <Field label={t("pcNumber")} htmlFor="desk-pc">
          <input
            id="desk-pc"
            value={pc}
            maxLength={20}
            onChange={(e) => {
              setPc(e.target.value);
              setPcTouched(true);
            }}
            className={inputClass}
          />
        </Field>
      </div>
      <Field
        label={t("employee")}
        htmlFor="desk-employee"
        hint={t("employeeHint")}
      >
        <select
          id="desk-employee"
          value={employeeId}
          onChange={(e) => setEmployeeId(e.target.value)}
          className={inputClass}
        >
          <option value="">{t("noEmployee")}</option>
          {employees.map((e) => {
            const other =
              e.deskId && e.deskId !== desk?.id
                ? desks.find((d) => d.id === e.deskId)
                : undefined;
            return (
              <option key={e.id} value={e.id}>
                {e.name} — {e.position}
                {other ? ` (${t("nowAt", { code: other.code })})` : ""}
              </option>
            );
          })}
        </select>
      </Field>
      <div className="flex gap-2">
        <Button
          type="submit"
          disabled={pending || !code.trim()}
          className="flex-1"
        >
          {t("save")}
        </Button>
        {desk && (
          <Button
            type="button"
            variant="outline"
            disabled={pending}
            onClick={() => onDelete(desk.id)}
            aria-label={t("delete")}
          >
            <Trash className="size-4 text-danger" />
          </Button>
        )}
      </div>
    </form>
  );
}

function ZonePanel({
  zone,
  pending,
  onSave,
  onDelete,
  onClose,
  typeLabel,
}: {
  zone?: ZoneShape;
  pending: boolean;
  onSave: (type: ZoneType, label: string) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
  typeLabel: (z: ZoneType) => string;
}) {
  const t = useTranslations("office");
  const [type, setType] = useState<ZoneType>(zone?.type ?? "KITCHEN");
  const [label, setLabel] = useState(zone?.label ?? "");
  return (
    <form
      className="glass space-y-4 rounded-3xl p-6"
      onSubmit={(e) => {
        e.preventDefault();
        onSave(type, label);
      }}
    >
      <PanelHeader
        title={zone ? zone.label || typeLabel(zone.type) : t("newZone")}
        onClose={onClose}
      />
      <Field label={t("zoneType")} htmlFor="zone-type">
        <select
          id="zone-type"
          value={type}
          onChange={(e) => setType(e.target.value as ZoneType)}
          className={inputClass}
        >
          {ZONE_TYPES.map((z) => (
            <option key={z} value={z}>
              {typeLabel(z)}
            </option>
          ))}
        </select>
      </Field>
      <Field
        label={t("zoneLabel")}
        htmlFor="zone-label"
        hint={t("zoneLabelHint")}
      >
        <input
          id="zone-label"
          value={label}
          maxLength={40}
          onChange={(e) => setLabel(e.target.value)}
          className={inputClass}
        />
      </Field>
      {zone && <p className="text-xs text-muted">{t("zoneResizeHint")}</p>}
      <div className="flex gap-2">
        <Button type="submit" disabled={pending} className="flex-1">
          {t("save")}
        </Button>
        {zone && (
          <Button
            type="button"
            variant="outline"
            disabled={pending}
            onClick={() => onDelete(zone.id)}
            aria-label={t("delete")}
          >
            <Trash className="size-4 text-danger" />
          </Button>
        )}
      </div>
    </form>
  );
}

function PanelHeader({
  title,
  onClose,
}: {
  title: string;
  onClose: () => void;
}) {
  const t = useTranslations("office");
  return (
    <div className="flex items-center justify-between gap-2">
      <h2 className="text-lg font-semibold">{title}</h2>
      <button
        type="button"
        onClick={onClose}
        aria-label={t("close")}
        className="rounded-lg p-1.5 text-muted transition-colors hover:bg-fg/5 hover:text-fg"
      >
        <X className="size-4" />
      </button>
    </div>
  );
}
