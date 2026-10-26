"use client";

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { choiceFromText, planRun, streamLength, type Act, type Para, type Run, type Step, type Turn } from "./scenarios";
import { useScrollLock } from "@/components/ui/useScrollLock";
import styles from "./PipDock.module.css";

/* eslint-disable @next/next/no-img-element */

// Figma "Section 20 · Pip": the panel docks to the right of the page (the page squeezes beside it).

const pipIcon = (name: string) => `/dashboard/pip/${name}.svg`;
const SUGGESTIONS = [
  ["Show my leads", "Draft a follow up"],
  ["Check my pipeline", "Draft a follow up email"],
  ["Which deals should I follow up on?"],
];
const STREAM_CHARS = 3; // per frame while writing

type Props = {
  open: boolean;
  onClose: () => void;
  /** a question to ask as soon as the panel opens (e.g. "Ask Pip: …" from search); bump `askKey` to re-ask */
  ask?: { text: string; key: number } | null;
  onToast: (text: string) => void;
};

export function PipDock({ open, onClose, ask, onToast }: Props) {
  // on small screens Pip is a pop-up over the page, so the page holds still behind it
  useScrollLock(open, "(max-width: 760px)");
  const id = useId();
  const [turns, setTurns] = useState<Turn[]>([]);
  const [elapsed, setElapsed] = useState<Record<number, number>>({});
  const [expanded, setExpanded] = useState<Record<number, boolean>>({});
  const [draft, setDraft] = useState("");
  const [queued, setQueued] = useState<string | null>(null);
  const [banner, setBanner] = useState(true);
  const [copied, setCopied] = useState(false);

  const streamRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const stick = useRef(true);
  const nextId = useRef(1);

  // ---------- the run engine
  const run = useRef<{ id: number; script: Act[]; i: number; branches?: Run["branches"]; lastStart: number } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const clock = useRef<{ id: number; since: number | null; base: number } | null>(null);

  // the latest turns, for the stream loop (which runs outside React's render)
  const turnsRef = useRef<Turn[]>([]);
  useEffect(() => {
    turnsRef.current = turns;
  }, [turns]);

  const patch = useCallback((tid: number, fn: (t: Turn) => Turn) => setTurns((ts) => ts.map((t) => (t.id === tid ? fn(t) : t))), []);

  const clockRun = (on: boolean) => {
    const c = clock.current;
    if (!c) return;
    if (on && c.since == null) c.since = performance.now();
    if (!on && c.since != null) {
      c.base += performance.now() - c.since;
      c.since = null;
      setElapsed((e) => ({ ...e, [c.id]: c.base }));
    }
  };

  // the visible clock ticks while a run is going
  useEffect(() => {
    const t = setInterval(() => {
      const c = clock.current;
      if (c?.since != null) setElapsed((e) => ({ ...e, [c.id]: c.base + performance.now() - c.since! }));
    }, 250);
    return () => clearInterval(t);
  }, []);

  const step = useCallback(() => {
    const r = run.current;
    if (!r) return;
    if (r.i >= r.script.length) {
      run.current = { ...r, i: r.i };
      clockRun(false);
      return;
    }
    const act = r.script[r.i];
    timer.current = setTimeout(() => {
      if (run.current !== r) return;
      if (act.stepStart !== undefined) r.lastStart = r.i;
      if (act.apply) patch(r.id, act.apply);
      r.i += 1;
      if (act.stream) {
        // the answer types itself out, then the script carries on. The count lives here, not in a
        // state updater (those run later, so they can't tell this loop when to stop).
        let shown = 0;
        const tick = () => {
          if (run.current !== r) return;
          const turn = turnsRef.current.find((t) => t.id === r.id);
          const total = turn ? streamLength(turn.answer) : 0;
          shown = Math.min(total, shown + STREAM_CHARS);
          patch(r.id, (t) => ({ ...t, shown }));
          if (shown >= total) step();
          else timer.current = setTimeout(tick, 16);
        };
        timer.current = setTimeout(tick, 16);
        return;
      }
      if (act.pause) {
        clockRun(false);
        return;
      }
      step();
    }, act.wait);
  }, [patch]);

  const halt = () => clearTimeout(timer.current);

  function start(text: string) {
    halt();
    const tid = nextId.current++;
    const planned = planRun(tid, text);
    setTurns((ts) => [...ts, planned.turn]);
    setElapsed((e) => ({ ...e, [tid]: 0 }));
    clock.current = { id: tid, since: performance.now(), base: 0 };
    run.current = { id: tid, script: planned.script, i: 0, branches: planned.branches, lastStart: 0 };
    stick.current = true;
    step();
  }

  function branch(key: string) {
    const r = run.current;
    const acts = r?.branches?.[key];
    if (!r || !acts) return;
    halt();
    run.current = { ...r, script: acts, i: 0, lastStart: 0 };
    if (clock.current) clockRun(true);
    step();
  }

  const active = turns.find((t) => t.id === run.current?.id);
  const busy = !!active && !["done", "partial", "stopped"].includes(active.phase);
  const waiting = active?.phase === "input";

  function stop() {
    const r = run.current;
    if (!r || !active) return;
    halt();
    clockRun(false);
    patch(r.id, (t) => ({
      ...t,
      phase: "stopped",
      ask: undefined,
      stoppedAt: t.steps.filter((s) => s.status === "done").length,
      steps: t.steps.map((s) => {
        if (s.status !== "running" && s.status !== "paused") return s;
        const n = (s.sub ?? "").match(/(\d+) of (\d+)/);
        return {
          ...s,
          status: "stopped",
          sources: undefined,
          loadingSource: false,
          note: undefined,
          warn: undefined,
          runningLabel: undefined,
          sub: n ? `Stopped after ${Number(n[1]) - 1} of ${n[2]}` : "Stopped here",
        };
      }),
    }));
  }

  function resume() {
    const r = run.current;
    if (!r) return;
    // pick the stopped step up again from its start, keeping everything already found
    patch(r.id, (t) => ({
      ...t,
      phase: "working",
      stoppedAt: undefined,
      steps: t.steps.map((s) => (s.status === "stopped" ? { ...s, status: "queued", sub: undefined } : s)),
    }));
    run.current = { ...r, i: r.lastStart };
    clockRun(true);
    step();
  }

  function startOver(t: Turn) {
    halt();
    const planned = planRun(t.id, t.question);
    setTurns((ts) => ts.map((x) => (x.id === t.id ? planned.turn : x)));
    clock.current = { id: t.id, since: performance.now(), base: 0 };
    setElapsed((e) => ({ ...e, [t.id]: 0 }));
    run.current = { id: t.id, script: planned.script, i: 0, branches: planned.branches, lastStart: 0 };
    step();
  }

  function send(text = draft) {
    const q = text.replace(/\s+/g, " ").trim().slice(0, 500);
    if (!q) return;
    setDraft("");
    if (waiting && active) {
      branch(choiceFromText(q, active));
      return;
    }
    if (busy) {
      setQueued(q);
      return;
    }
    start(q);
  }

  // a queued follow-up goes out as soon as the run settles
  useEffect(() => {
    if (!busy && queued && active && ["done", "partial"].includes(active.phase)) {
      const q = queued;
      setQueued(null);
      start(q);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [busy, queued, active?.phase]);

  // asked from elsewhere (search's "Ask Pip", a toolbar button)
  const lastAsk = useRef<number | null>(null);
  useEffect(() => {
    if (!open || !ask || ask.key === lastAsk.current) return;
    lastAsk.current = ask.key;
    if (ask.text.trim()) send(ask.text);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, ask]);

  useEffect(() => {
    if (open) setTimeout(() => inputRef.current?.focus(), 280);
  }, [open]);

  useEffect(() => () => halt(), []);

  // keep the newest content in view unless they've scrolled up to read
  useLayoutEffect(() => {
    const el = streamRef.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [turns]);

  function onKey(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      send();
    } else if (e.key === "Escape") {
      e.preventDefault();
      onClose();
    }
  }

  // ---------- pieces
  const secs = (ms = 0) => `${Math.max(1, Math.round(ms / 1000))}s`;

  function statusRow(t: Turn) {
    const label: Record<Turn["phase"], string> = {
      thinking: "Thinking…",
      planning: "Planning",
      working: "Working",
      reading: "Reading sources",
      input: "Needs your input",
      writing: "Writing answer",
      done: "Done",
      partial: `Finished with ${t.steps.filter((s) => s.status === "failed").length || 1} issue`,
      stopped: "Stopped",
    };
    const pose =
      t.phase === "done" ? "pip-success" : t.phase === "thinking" || t.phase === "planning" ? "pip-think" : t.phase === "input" || t.phase === "partial" || t.phase === "stopped" ? null : "pip-work";
    const live = ["thinking", "planning", "working", "reading", "writing"].includes(t.phase);
    return (
      <div className={styles.status}>
        <span className={styles.avatar}>
          <img src={pose ? pipIcon(pose) : "/dashboard/leads/pip-curious.svg"} alt="" className={pose ? styles.pose : styles.poseCurious} />
        </span>
        <span className={styles.statusText}>
          <span className={styles.pipName}>Pip</span>
          <span className={styles.phase} data-phase={t.phase} data-live={live || undefined}>
            {label[t.phase]}
          </span>
        </span>
        <span className={styles.timer}>
          {secs(elapsed[t.id])}
          {t.phase === "input" && " · paused"}
        </span>
      </div>
    );
  }

  function stepIcon(s: Step) {
    if (s.status === "running") return <img src={pipIcon("spin")} alt="" className={styles.spin} />;
    if (s.status === "done") return <img src={pipIcon("done")} alt="" />;
    if (s.status === "paused") return <img src={pipIcon("paused")} alt="" />;
    if (s.status === "failed") return <FailedIcon />;
    if (s.status === "stopped") return <StoppedIcon />;
    return <img src={pipIcon("queued")} alt="" />;
  }

  function runCard(t: Turn) {
    const n = t.steps.length;
    const doneCount = t.steps.filter((s) => s.status === "done").length;
    const current = t.steps.findIndex((s) => ["running", "paused", "failed"].includes(s.status));
    const headIcon =
      t.phase === "planning" || t.phase === "working" || t.phase === "reading" || t.phase === "thinking" ? (
        <img src={pipIcon("spin")} alt="" className={styles.spin} />
      ) : t.phase === "input" ? (
        <img src={pipIcon("paused")} alt="" />
      ) : t.phase === "partial" ? (
        <FailedIcon />
      ) : t.phase === "stopped" ? (
        <StoppedIcon />
      ) : (
        <img src={pipIcon("done")} alt="" />
      );
    const right =
      t.phase === "planning"
        ? `0 of ${n}`
        : t.phase === "input"
          ? "Paused"
          : t.phase === "stopped"
            ? `${t.stoppedAt ?? doneCount} of ${n}`
            : t.phase === "partial" || t.phase === "done" || t.phase === "writing"
              ? `${Math.max(doneCount, current + 1)} of ${n}`
              : `Step ${Math.max(1, current + 1 || doneCount)} of ${n}`;
    return (
      <div className={styles.run}>
        <div className={styles.runHead}>
          {headIcon}
          <span className={styles.runTitle}>{t.phase === "planning" ? "Plan" : t.phase === "stopped" ? "Stopped by you" : t.runTitle}</span>
          <span className={styles.spacer} />
          <span className={styles.runCount}>{right}</span>
          {t.phase !== "planning" && <span className={styles.runTime}>{secs(elapsed[t.id])}</span>}
        </div>
        <div className={styles.runSteps}>
          {t.steps.map((s, i) => (
            <div key={i} className={styles.step} data-status={s.status}>
              <span className={styles.rail}>
                {stepIcon(s)}
                {i < n - 1 && <span className={styles.line} data-done={s.status === "done" || undefined} />}
              </span>
              <div className={styles.stepBody}>
                <div className={styles.stepTop}>
                  <span className={styles.stepLabel}>{s.status === "running" && s.runningLabel ? s.runningLabel : s.label}</span>
                  {s.time && <span className={styles.stepTime}>{s.time}</span>}
                </div>
                {s.sub && <p className={styles.stepSub}>{s.sub}</p>}
                {s.warn && <p className={styles.stepWarn}>{s.warn}</p>}
                {s.error && <p className={styles.stepError}>{s.error}</p>}
                {s.fix && t.phase === "partial" && (
                  <div className={styles.fix}>
                    <button type="button" className={styles.primary} onClick={() => branch("reconnect")}>
                      {s.fix.primary}
                    </button>
                    <button type="button" className={styles.secondary} onClick={() => patch(t.id, (x) => ({ ...x, steps: x.steps.map((y) => (y === s ? { ...y, fix: undefined } : y)) }))}>
                      {s.fix.secondary}
                    </button>
                  </div>
                )}
                {s.chips && (
                  <div className={styles.chips}>
                    {s.chips.map((c) => (
                      <span key={c.label} className={styles.chip}>
                        {c.icon === "crm" ? <img src={pipIcon("crm")} alt="" /> : <FileIcon />}
                        {c.label}
                      </span>
                    ))}
                  </div>
                )}
                {s.sources?.map((src) => (
                  <div key={src.title} className={styles.source} data-skipped={src.verdict === "Skipped" || undefined}>
                    <img src={pipIcon(src.kind === "call" ? "call" : src.verdict === "Skipped" ? "mail-dim" : "mail")} alt="" />
                    <span className={styles.sourceText}>
                      <span className={styles.sourceTitle}>{src.title}</span>
                      <span className={styles.sourceMeta}>{src.meta}</span>
                    </span>
                    {src.verdict === "Relevant" ? <span className={styles.tag}>Relevant</span> : <span className={styles.skipped}>Skipped</span>}
                  </div>
                ))}
                {s.loadingSource && (
                  <div className={styles.sourceLoading} aria-hidden>
                    <span />
                    <span>
                      <i />
                      <i />
                    </span>
                  </div>
                )}
                {s.note && <Note>{s.note}</Note>}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  function answer(t: Turn) {
    let left = t.shown;
    const paras = t.answer
      .map((p) =>
        p
          .map((span) => {
            const take = Math.max(0, Math.min(span.text.length, left));
            left -= take;
            return { ...span, text: span.text.slice(0, take) };
          })
          .filter((s) => s.text),
      )
      .filter((p) => p.length);
    if (!paras.length) return null;
    const writing = t.phase === "writing";
    return (
      <div className={styles.answer}>
        {paras.map((p: Para, i) => (
          <p key={i}>
            {p.map((s, k) => (s.accent ? <span key={k} className={styles.accent}>{s.text}</span> : <span key={k}>{s.text}</span>))}
            {writing && i === paras.length - 1 && <span className={styles.caret} aria-hidden />}
          </p>
        ))}
      </div>
    );
  }

  function turnView(t: Turn) {
    const settled = t.phase === "done" || t.phase === "writing";
    const showCard = !settled || expanded[t.id];
    return (
      <div key={t.id} className={styles.turn}>
        <div className={styles.userRow}>
          <p className={styles.bubble}>{t.question}</p>
        </div>
        {statusRow(t)}
        {t.phase === "planning" && t.reasoning && <Note>{t.reasoning}</Note>}
        {settled && (
          <div className={styles.summary}>
            {[{ icon: "bolt", text: `Worked for ${secs(elapsed[t.id])}` }, ...(t.summary ?? [])].map((row, i) => (
              <button
                key={row.text}
                type="button"
                className={styles.summaryRow}
                aria-expanded={!!expanded[t.id]}
                onClick={() => setExpanded((x) => ({ ...x, [t.id]: !x[t.id] }))}
              >
                <img src={pipIcon(row.icon === "mail" ? "mail-summary" : row.icon)} alt="" />
                {row.text}
                <img src={pipIcon("chev")} alt="" className={styles.chev} data-open={(i === 0 && expanded[t.id]) || undefined} />
              </button>
            ))}
          </div>
        )}
        {t.phase !== "thinking" && showCard && runCard(t)}
        {t.ask && (
          <div className={styles.ask}>
            <p className={styles.askTitle}>{t.ask.title}</p>
            <p className={styles.askBody}>{t.ask.body}</p>
            <div className={styles.askActions}>
              <button type="button" className={styles.secondary} onClick={() => branch("just")}>
                {t.ask.options[0]}
              </button>
              <button type="button" className={styles.primary} onClick={() => branch("both")}>
                {t.ask.options[1]}
              </button>
            </div>
            <p className={styles.askFoot}>{t.ask.footnote}</p>
          </div>
        )}
        {answer(t)}
        {t.draft && t.phase === "done" && (
          <div className={styles.draft}>
            <p className={styles.draftSubject}>{t.draft.subject}</p>
            <p className={styles.draftBody}>{t.draft.body}</p>
            <button
              type="button"
              className={styles.secondary}
              onClick={() =>
                navigator.clipboard?.writeText(`${t.draft!.subject}\n\n${t.draft!.body}`).then(() => {
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1600);
                })
              }
            >
              {copied ? "Copied" : "Copy email"}
            </button>
          </div>
        )}
        {t.phase === "stopped" && (
          <div className={styles.stopped}>
            <p>Want me to pick up where I left off? I&apos;ll keep what I already found.</p>
            <div className={styles.askActions}>
              <button type="button" className={styles.primary} onClick={resume}>
                Resume
              </button>
              <button type="button" className={styles.secondary} onClick={() => startOver(t)}>
                Start over
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  const finished = turns.some((t) => t.phase === "done" || t.phase === "partial");
  const placeholder = waiting ? "Or type your answer…" : busy ? "Pip is working. Type to queue a follow-up…" : "Ask Pip about your leads, deals, or pipeline…";

  return (
    <aside
      className={styles.dock}
      data-open={open || undefined}
      aria-hidden={!open}
      inert={!open}
      // small windows show Pip as a pop-up over a dimmed page: tapping the dimmed part closes it
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className={styles.panel} role="complementary" aria-labelledby={`${id}-title`}>
        <header className={styles.head}>
          <h2 id={`${id}-title`} className={styles.title}>
            Pip AI
          </h2>
          <button type="button" className={styles.close} onClick={onClose} aria-label="Close Pip">
            <img src="/dashboard/close-sm.svg" alt="" width={9.4} height={9.4} />
          </button>
        </header>

        <div className={styles.well}>
          <div
            ref={streamRef}
            className={styles.stream}
            aria-live="polite"
            onScroll={(e) => {
              const el = e.currentTarget;
              stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
            }}
          >
            {turns.length ? (
              <div className={styles.turns}>{turns.map(turnView)}</div>
            ) : (
              <div className={styles.welcome}>
                <img src={pipIcon("pip-welcome")} alt="" className={styles.welcomePip} />
                <p className={styles.welcomeTitle}>Hey! What are we working on?</p>
                <div className={styles.suggestions}>
                  {SUGGESTIONS.map((row, i) => (
                    <div key={i} className={styles.suggestionRow}>
                      {row.map((s) => (
                        <button key={s} type="button" className={styles.suggestion} onClick={() => send(s)}>
                          {s}
                        </button>
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
          {turns.length > 0 && <span className={styles.fade} aria-hidden />}

          <div className={styles.composer}>
            {finished && banner && (
              <div className={styles.banner}>
                <span className={styles.bannerLabel}>
                  <img src={pipIcon("diamond")} alt="" />
                  Upgrade to pro
                </span>
                <span className={styles.bannerActions}>
                  <button type="button" className={styles.upgrade} onClick={() => onToast("Plans are coming soon")}>
                    Upgrade now
                  </button>
                  <button type="button" className={styles.bannerClose} onClick={() => setBanner(false)} aria-label="Hide">
                    <img src={pipIcon("banner-close")} alt="" />
                  </button>
                </span>
              </div>
            )}
            <div className={styles.inputBox}>
              {queued && (
                <p className={styles.queued}>
                  <span>Queued: {queued}</span>
                  <button type="button" onClick={() => setQueued(null)} aria-label="Remove queued message">
                    ×
                  </button>
                </p>
              )}
              <label htmlFor={`${id}-input`} className={styles.srOnly}>
                Message Pip
              </label>
              <textarea
                ref={inputRef}
                id={`${id}-input`}
                className={styles.input}
                placeholder={placeholder}
                value={draft}
                maxLength={500}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={onKey}
              />
              <div className={styles.inputBar}>
                <button type="button" className={styles.attach} aria-label="Attach a file" onClick={() => onToast("Attachments are coming soon")}>
                  <img src={pipIcon("add")} alt="" />
                </button>
                {busy && !draft.trim() ? (
                  <button type="button" className={styles.stop} onClick={stop} aria-label="Stop Pip">
                    <img src={pipIcon("stop")} alt="" />
                  </button>
                ) : (
                  <button
                    type="button"
                    className={styles.send}
                    data-active={!!draft.trim() || undefined}
                    disabled={!draft.trim()}
                    onClick={() => send()}
                    aria-label={busy ? "Queue follow-up" : "Send"}
                  >
                    <img src={pipIcon("send")} alt="" />
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </aside>
  );
}

function Note({ children }: { children: ReactNode }) {
  return (
    <div className={styles.note}>
      <span className={styles.noteRail} />
      <p>{children}</p>
    </div>
  );
}

function FailedIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden>
      <circle cx="7" cy="7" r="6.2" fill="#f26464" />
      <path d="M4.9 4.9l4.2 4.2M9.1 4.9 4.9 9.1" stroke="#1a1a1a" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

function StoppedIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden>
      <circle cx="7" cy="7" r="5.6" stroke="#8a8a8a" strokeWidth="1.4" />
      <rect x="5" y="5" width="4" height="4" rx="1" fill="#8a8a8a" />
    </svg>
  );
}

function FileIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden>
      <path d="M3 1.5h4l2.5 2.5v6a.5.5 0 0 1-.5.5H3a.5.5 0 0 1-.5-.5V2a.5.5 0 0 1 .5-.5Z" stroke="#adadad" strokeWidth="1.1" />
      <path d="M7 1.5V4h2.5" stroke="#adadad" strokeWidth="1.1" />
    </svg>
  );
}
