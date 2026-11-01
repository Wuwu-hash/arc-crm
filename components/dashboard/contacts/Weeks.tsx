"use client";

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { level, monthDay, splitWeek, weekStart } from "./contactsData";
import c from "./Contacts.module.css";

const ALPHA = ["0", "0.35", "0.65", "1"];
const MARGIN = 8; // the tip keeps this far from the screen's edges

/** one week's tip: "Oct 13 – 19 · 3 emails, 1 call" */
function tip(i: number, n: number) {
  const from = weekStart(i);
  const to = new Date(from.getTime() + 6 * 86400000);
  const span = i === 11 ? "This week" : `${monthDay(from)} – ${from.getMonth() === to.getMonth() ? to.getDate() : monthDay(to)}`;
  if (n === 0) return `${span} · No contact`;
  const { emails, calls, meetings } = splitWeek(n);
  const parts = [
    emails && `${emails} email${emails === 1 ? "" : "s"}`,
    calls && `${calls} call${calls === 1 ? "" : "s"}`,
    meetings && `${meetings} meeting${meetings === 1 ? "" : "s"}`,
  ].filter(Boolean);
  return `${span} · ${parts.join(", ")}`;
}

type Hover = { i: number; rect: DOMRect };

/** The last 12 weeks, oldest first; brighter = more emails, calls and meetings. Colour comes from --heat.
 *  One tip per row, floated over the page so no card or scroller clips it, and kept on screen.
 *  Mouse: it fades in on entering the row and jumps square to square. Touch: a tap pins it; tap again
 *  or anywhere else to close (and a tap on a square doesn't also open the person). */
export function Weeks({ weeks, large = false }: { weeks: number[]; large?: boolean }) {
  const total = weeks.reduce((a, b) => a + b, 0);
  const rowRef = useRef<HTMLDivElement>(null);
  const tipRef = useRef<HTMLSpanElement>(null);
  const lastPointer = useRef("mouse");
  const [hover, setHover] = useState<Hover | null>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const at = (i: number, el: HTMLElement) => setHover({ i, rect: el.getBoundingClientRect() });

  // centred over the square, clamped to the screen; drops below the square if there's no room above
  useLayoutEffect(() => {
    const t = tipRef.current;
    if (!hover || !t) return;
    const { width: w, height: h } = t.getBoundingClientRect();
    const r = hover.rect;
    const left = Math.max(MARGIN, Math.min(window.innerWidth - MARGIN - w, r.left + r.width / 2 - w / 2));
    const above = r.top - 6 - h;
    setPos({ left, top: above >= MARGIN ? above : r.bottom + 6 });
  }, [hover]);

  // a scroll or a tap elsewhere closes it (the tip is fixed, so it would drift off its square)
  useEffect(() => {
    if (!hover) return;
    const close = () => setHover(null);
    const onDown = (e: PointerEvent) => {
      if (!rowRef.current?.contains(e.target as Node)) close();
    };
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    document.addEventListener("pointerdown", onDown);
    return () => {
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [hover]);

  return (
    <div
      ref={rowRef}
      className={large ? c.weeksLg : c.weeks}
      role="img"
      aria-label={`${total} touches over the last 12 weeks`}
      onPointerLeave={(e) => {
        if (e.pointerType !== "touch") setHover(null);
      }}
    >
      {weeks.map((n, i) => {
        const l = level(n);
        return (
          <span
            key={i}
            className={c.week}
            data-level={l}
            data-on={hover?.i === i || undefined}
            style={{ "--a": ALPHA[l] } as CSSProperties}
            onPointerEnter={(e) => {
              if (e.pointerType !== "touch") at(i, e.currentTarget);
            }}
            onPointerDown={(e) => {
              lastPointer.current = e.pointerType;
              if (e.pointerType !== "touch") return;
              if (hover?.i === i) setHover(null);
              else at(i, e.currentTarget);
            }}
            onClick={(e) => {
              // on a card, a tapped square shows its week rather than opening the person
              if (lastPointer.current === "touch") e.stopPropagation();
            }}
          />
        );
      })}
      {mounted &&
        createPortal(
          <span
            ref={tipRef}
            className={c.weekTip}
            data-show={hover && pos ? "" : undefined}
            style={pos ? { left: pos.left, top: pos.top } : undefined}
            aria-hidden
          >
            {hover ? tip(hover.i, weeks[hover.i]) : ""}
          </span>,
          document.body,
        )}
    </div>
  );
}
