"use client";

import { useEffect, useState } from "react";
import styles from "./MeasureTool.module.css";

type Box = { top: number; left: number; right: number; bottom: number; width: number; height: number };
type Line = { x1: number; y1: number; x2: number; y2: number; value: number };

const round = (n: number) => Math.round(n * 10) / 10;

function boxOf(el: Element): Box {
  const r = el.getBoundingClientRect();
  return { top: r.top, left: r.left, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
}

function contains(outer: Box, inner: Box) {
  return inner.left >= outer.left && inner.right <= outer.right && inner.top >= outer.top && inner.bottom <= outer.bottom;
}

/** Figma-style redlines between the selected box and the hovered one. */
function distances(a: Box, b: Box): Line[] {
  const lines: Line[] = [];

  // one inside the other: measure from the inner edges out to the outer edges
  const [inner, outer] = contains(a, b) ? [b, a] : contains(b, a) ? [a, b] : [null, null];
  if (inner && outer) {
    const cx = inner.left + inner.width / 2;
    const cy = inner.top + inner.height / 2;
    lines.push({ x1: cx, y1: outer.top, x2: cx, y2: inner.top, value: inner.top - outer.top });
    lines.push({ x1: cx, y1: inner.bottom, x2: cx, y2: outer.bottom, value: outer.bottom - inner.bottom });
    lines.push({ x1: outer.left, y1: cy, x2: inner.left, y2: cy, value: inner.left - outer.left });
    lines.push({ x1: inner.right, y1: cy, x2: outer.right, y2: cy, value: outer.right - inner.right });
    return lines.filter((l) => l.value > 0.5);
  }

  // side by side: horizontal gap, drawn through the middle of the vertical overlap if there is one
  const overlapTop = Math.max(a.top, b.top);
  const overlapBottom = Math.min(a.bottom, b.bottom);
  const y = overlapBottom > overlapTop ? (overlapTop + overlapBottom) / 2 : a.top + a.height / 2;
  if (b.left >= a.right) lines.push({ x1: a.right, y1: y, x2: b.left, y2: y, value: b.left - a.right });
  else if (a.left >= b.right) lines.push({ x1: b.right, y1: y, x2: a.left, y2: y, value: a.left - b.right });

  // stacked: vertical gap, drawn through the middle of the horizontal overlap if there is one
  const overlapLeft = Math.max(a.left, b.left);
  const overlapRight = Math.min(a.right, b.right);
  const x = overlapRight > overlapLeft ? (overlapLeft + overlapRight) / 2 : a.left + a.width / 2;
  if (b.top >= a.bottom) lines.push({ x1: x, y1: a.bottom, x2: x, y2: b.top, value: b.top - a.bottom });
  else if (a.top >= b.bottom) lines.push({ x1: x, y1: b.bottom, x2: x, y2: a.top, value: a.top - b.bottom });

  return lines;
}

/**
 * Dev-only spacing checker, like Figma's measure:
 * hold ⌥ Option and hover to see an element's size, ⌥-click to select it,
 * then hover anything else to see the distance between them. Esc clears.
 */
export function MeasureTool() {
  const [on, setOn] = useState(false);
  const [hovered, setHovered] = useState<Element | null>(null);
  const [selected, setSelected] = useState<Element | null>(null);
  const [, setTick] = useState(0);

  useEffect(() => {
    const keyDown = (e: KeyboardEvent) => {
      if (e.key === "Alt") setOn(true);
      if (e.key === "Escape") setSelected(null);
    };
    const keyUp = (e: KeyboardEvent) => {
      if (e.key === "Alt") setOn(false);
    };
    const reset = () => setOn(false);
    const move = (e: PointerEvent) => {
      setOn(e.altKey);
      const el = document.elementFromPoint(e.clientX, e.clientY);
      setHovered(el && el !== document.documentElement && el !== document.body ? el : null);
    };
    const click = (e: MouseEvent) => {
      if (!e.altKey) return;
      e.preventDefault();
      e.stopPropagation();
      const el = document.elementFromPoint(e.clientX, e.clientY);
      setSelected((prev) => (el === prev ? null : el));
    };
    // keep the boxes glued to their elements while the page scrolls or animates
    const refresh = () => setTick((t) => t + 1);

    window.addEventListener("keydown", keyDown);
    window.addEventListener("keyup", keyUp);
    window.addEventListener("blur", reset);
    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("click", click, true);
    window.addEventListener("scroll", refresh, true);
    window.addEventListener("resize", refresh);
    return () => {
      window.removeEventListener("keydown", keyDown);
      window.removeEventListener("keyup", keyUp);
      window.removeEventListener("blur", reset);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("click", click, true);
      window.removeEventListener("scroll", refresh, true);
      window.removeEventListener("resize", refresh);
    };
  }, []);

  if (!on && !selected) return null;

  const sel = selected?.isConnected ? boxOf(selected) : null;
  const hov = on && hovered?.isConnected && hovered !== selected ? boxOf(hovered) : null;
  const lines = sel && hov ? distances(sel, hov) : [];

  return (
    <div className={styles.layer} aria-hidden>
      {/* the selected size label would sit on top of the redlines, so only show it on its own */}
      {sel && <Outline box={sel} kind="selected" showSize={!hov} />}
      {hov && <Outline box={hov} kind="hovered" />}
      {lines.map((l, i) => (
        <div key={i}>
          <div
            className={styles.line}
            style={{
              left: Math.min(l.x1, l.x2),
              top: Math.min(l.y1, l.y2),
              width: Math.max(1, Math.abs(l.x2 - l.x1)),
              height: Math.max(1, Math.abs(l.y2 - l.y1)),
            }}
          />
          <span className={styles.value} style={{ left: (l.x1 + l.x2) / 2, top: (l.y1 + l.y2) / 2 }}>
            {round(l.value)}
          </span>
        </div>
      ))}
    </div>
  );
}

function Outline({ box, kind, showSize = true }: { box: Box; kind: "selected" | "hovered"; showSize?: boolean }) {
  return (
    <div
      className={styles.box}
      data-kind={kind}
      style={{ left: box.left, top: box.top, width: box.width, height: box.height }}
    >
      {showSize && (
        <span className={styles.size}>
          {round(box.width)} × {round(box.height)}
        </span>
      )}
    </div>
  );
}
