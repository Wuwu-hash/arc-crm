"use client";

import { useState, type CSSProperties } from "react";
import { level, monthDay, splitWeek, weekStart } from "./contactsData";
import c from "./Contacts.module.css";

const ALPHA = ["0", "0.35", "0.65", "1"];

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

/** The last 12 weeks, oldest first; brighter = more emails, calls and meetings. Colour comes from --heat.
 *  One tip per row: it fades in when the pointer enters the row, then jumps square to square with no lag. */
export function Weeks({ weeks, large = false }: { weeks: number[]; large?: boolean }) {
  const total = weeks.reduce((a, b) => a + b, 0);
  const [hover, setHover] = useState<{ i: number; x: number } | null>(null);
  // the first and last three weeks pin the tip to their own edge so it stays inside the card
  const align = hover ? (hover.i < 3 ? "start" : hover.i > 8 ? "end" : "center") : "center";

  return (
    <div
      className={large ? c.weeksLg : c.weeks}
      role="img"
      aria-label={`${total} touches over the last 12 weeks`}
      onPointerLeave={() => setHover(null)}
    >
      {weeks.map((n, i) => {
        const l = level(n);
        return (
          <span
            key={i}
            className={c.week}
            data-level={l}
            style={{ "--a": ALPHA[l] } as CSSProperties}
            onPointerEnter={(e) => {
              const { offsetLeft: x, offsetWidth: w } = e.currentTarget;
              setHover({ i, x: i < 3 ? x : i > 8 ? x + w : x + w / 2 });
            }}
          />
        );
      })}
      <span className={c.weekTip} data-show={hover ? "" : undefined} data-align={align} style={{ left: hover?.x ?? 0 }} aria-hidden>
        {hover ? tip(hover.i, weeks[hover.i]) : ""}
      </span>
    </div>
  );
}
