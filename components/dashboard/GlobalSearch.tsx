"use client";

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Highlight } from "@/components/ui/Highlight";
import { ACTIONS, RECORDS, type Action, type CrmRecord, type RecordType } from "./crmData";
import { STATUS_STYLE } from "./sampleData";
import { MAX_QUERY, cleanQuery, matchFields, type Match } from "./search";
import styles from "./GlobalSearch.module.css";

/* eslint-disable @next/next/no-img-element */

// One search box for the whole CRM (⌘K). Records exist only in the sample workspace for now;
// actions and pages are always there.

type Scope = "all" | RecordType;
const SCOPES: { id: Scope; label: string }[] = [
  { id: "all", label: "All" },
  { id: "lead", label: "Leads" },
  { id: "deal", label: "Deals" },
  { id: "company", label: "Companies" },
  { id: "contact", label: "Contacts" },
  { id: "invoice", label: "Invoices" },
];
const GROUPS: { type: RecordType | "action"; label: string; noun: [string, string] }[] = [
  { type: "lead", label: "Leads", noun: ["lead", "leads"] },
  { type: "deal", label: "Deals", noun: ["deal", "deals"] },
  { type: "company", label: "Companies", noun: ["company", "companies"] },
  { type: "contact", label: "Contacts", noun: ["contact", "contacts"] },
  { type: "invoice", label: "Invoices", noun: ["invoice", "invoices"] },
  { type: "action", label: "Actions", noun: ["action", "actions"] },
];
const TYPE_ICON: Record<RecordType, string> = {
  lead: "group-3",
  deal: "handshake",
  company: "building-3",
  contact: "contacts-3",
  invoice: "document-2",
};
const PER_GROUP = 3;
const DEBOUNCE_MS = 150;
const RECENT_KEY = "arc.search.recent";
const VIEWED_KEY = "arc.search.viewed";

const icon = (name: string) => `/dashboard/${name}.svg`;
export const recordHref = (r: { type: string; id: string }) => `/dashboard?peek=${r.type}:${r.id}`;

const load = <T,>(key: string, fallback: T): T => {
  try {
    const v = localStorage.getItem(key);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch {
    return fallback;
  }
};
const save = (key: string, value: unknown) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* private mode: recents just don't persist */
  }
};

/** remembers a record as recently viewed (also used by the peek panel when opened from elsewhere) */
export function rememberViewed(r: { type: RecordType; id: string }) {
  const list = load<{ type: RecordType; id: string }[]>(VIEWED_KEY, []).filter((v) => !(v.type === r.type && v.id === r.id));
  save(VIEWED_KEY, [{ type: r.type, id: r.id }, ...list].slice(0, 5));
}

type Hit = { kind: "record"; record: CrmRecord; m: Match & { field: number } } | { kind: "action"; action: Action; m: Match & { field: number } };

type Row =
  | { kind: "header"; key: string; label: string }
  | { kind: "hit"; key: string; hit: Hit }
  | { kind: "seeAll"; key: string; scope: RecordType; count: number; noun: string }
  | { kind: "askPip"; key: string }
  | { kind: "createLead"; key: string }
  | { kind: "recent"; key: string; text: string }
  | { kind: "viewed"; key: string; record: CrmRecord };

const selectable = (r: Row) => r.kind !== "header";

type Props = {
  open: boolean;
  initialQuery?: string;
  sample: boolean;
  /** sample data is still loading: show skeleton rows, never a flash of "no results" */
  loading: boolean;
  onClose: () => void;
  onOpenRecord: (r: CrmRecord) => void;
  onAction: (id: Action["id"]) => void;
  onAskPip: (q: string) => void;
  onCreateLead: (name: string) => void;
};

export function GlobalSearch(props: Props) {
  if (!props.open) return null;
  return <Panel {...props} />;
}

function Panel({ initialQuery = "", sample, loading, onClose, onOpenRecord, onAction, onAskPip, onCreateLead }: Props) {
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [raw, setRaw] = useState(initialQuery.slice(0, MAX_QUERY));
  const [query, setQuery] = useState(cleanQuery(initialQuery));
  const [scope, setScope] = useState<Scope>("all");
  const [active, setActive] = useState(0);
  const [recent, setRecent] = useState<string[]>(() => load(RECENT_KEY, []));
  const [viewed, setViewed] = useState<CrmRecord[]>(() =>
    load<{ type: RecordType; id: string }[]>(VIEWED_KEY, [])
      .map((v) => RECORDS.find((r) => r.type === v.type && r.id === v.id))
      .filter((r): r is CrmRecord => !!r),
  );

  // results follow typing after a short pause
  useEffect(() => {
    const t = setTimeout(() => setQuery(cleanQuery(raw)), DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [raw]);
  const settling = cleanQuery(raw) !== query;

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
    const back = document.activeElement as HTMLElement | null;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
      back?.focus?.();
    };
  }, []);

  // ---------- results
  const groups = useMemo(() => {
    if (!query) return [];
    return GROUPS.filter((g) => scope === "all" || g.type === scope).map((g) => {
      const hits: Hit[] =
        g.type === "action"
          ? ACTIONS.flatMap((a) => {
              const m = matchFields(query, [a.name, ...a.also]);
              return m ? [{ kind: "action" as const, action: a, m }] : [];
            })
          : sample
            ? RECORDS.filter((r) => r.type === g.type).flatMap((r) => {
                const m = matchFields(query, [r.name, ...r.also]);
                return m ? [{ kind: "record" as const, record: r, m }] : [];
              })
            : [];
      hits.sort((a, b) => b.m.score - a.m.score);
      return { ...g, hits };
    });
  }, [query, scope, sample]);
  const total = groups.reduce((n, g) => n + g.hits.length, 0);

  const rows: Row[] = useMemo(() => {
    if (!query) {
      return [
        ...(recent.length ? [{ kind: "header" as const, key: "h-recent", label: "Recent searches" }] : []),
        ...recent.map((text) => ({ kind: "recent" as const, key: `r-${text}`, text })),
        ...(viewed.length ? [{ kind: "header" as const, key: "h-viewed", label: "Recently viewed" }] : []),
        ...viewed.map((record) => ({ kind: "viewed" as const, key: `v-${record.type}-${record.id}`, record })),
      ];
    }
    if (!total) return [{ kind: "askPip", key: "ask" }, { kind: "createLead", key: "create" }];
    const out: Row[] = [];
    for (const g of groups) {
      if (!g.hits.length) continue;
      out.push({ kind: "header", key: `h-${g.type}`, label: g.label });
      const shown = scope === "all" ? g.hits.slice(0, PER_GROUP) : g.hits;
      shown.forEach((hit) =>
        out.push({ kind: "hit", key: hit.kind === "record" ? `${hit.record.type}-${hit.record.id}` : hit.action.id, hit }),
      );
      if (scope === "all" && g.type !== "action" && g.hits.length > PER_GROUP)
        out.push({ kind: "seeAll", key: `all-${g.type}`, scope: g.type, count: g.hits.length, noun: g.noun[1] });
    }
    out.push({ kind: "askPip", key: "ask" });
    return out;
  }, [query, total, groups, scope, recent, viewed]);

  const picks = rows.filter(selectable);
  const activeRow = picks[Math.min(active, picks.length - 1)];
  useEffect(() => setActive(0), [query, scope]);
  useEffect(() => {
    if (activeRow) document.getElementById(`${id}-${activeRow.key}`)?.scrollIntoView({ block: "nearest" });
  }, [activeRow, id]);

  // ---------- actions
  function remember(text: string) {
    const q = cleanQuery(text);
    if (!q) return;
    const next = [q, ...recent.filter((r) => r.toLowerCase() !== q.toLowerCase())].slice(0, 5);
    setRecent(next);
    save(RECENT_KEY, next);
  }

  function forget(text: string) {
    const next = recent.filter((r) => r !== text);
    setRecent(next);
    save(RECENT_KEY, next);
    inputRef.current?.focus();
  }

  function openRecord(r: CrmRecord, newTab: boolean) {
    remember(query);
    rememberViewed(r);
    setViewed((v) => [r, ...v.filter((x) => !(x.type === r.type && x.id === r.id))].slice(0, 5));
    if (newTab) {
      window.open(recordHref(r), "_blank", "noopener");
      return;
    }
    onClose();
    onOpenRecord(r);
  }

  function activate(row: Row | undefined, newTab = false) {
    if (!row) return;
    switch (row.kind) {
      case "hit":
        if (row.hit.kind === "record") return openRecord(row.hit.record, newTab);
        remember(query);
        onClose();
        return onAction(row.hit.action.id);
      case "seeAll":
        setScope(row.scope);
        return inputRef.current?.focus();
      case "askPip":
        remember(query);
        onClose();
        return onAskPip(query);
      case "createLead":
        onClose();
        return onCreateLead(query);
      case "recent":
        setRaw(row.text);
        setQuery(row.text);
        return inputRef.current?.focus();
      case "viewed":
        return openRecord(row.record, newTab);
    }
  }

  function onKey(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!picks.length) return;
      const i = picks.indexOf(activeRow!);
      setActive(e.key === "ArrowDown" ? (i + 1) % picks.length : (i - 1 + picks.length) % picks.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (loading && query) return;
      activate(activeRow, e.metaKey || e.ctrlKey);
    } else if (e.key === "Tab") {
      // Tab walks the scope chips
      e.preventDefault();
      const i = SCOPES.findIndex((s) => s.id === scope);
      setScope(SCOPES[(i + (e.shiftKey ? -1 : 1) + SCOPES.length) % SCOPES.length].id);
    } else if (e.key === "Escape") {
      e.preventDefault();
      onClose();
    }
  }

  const announce = !query
    ? ""
    : loading
      ? "Loading results"
      : settling
        ? ""
        : total
          ? `${total} result${total === 1 ? "" : "s"}`
          : `No matches for ${query}`;

  // ---------- rendering
  const pill = (status?: string) => {
    const st = status ? STATUS_STYLE[status as keyof typeof STATUS_STYLE] : null;
    return st ? (
      <span className={styles.pill} style={{ background: st.bg, borderColor: st.border, color: st.fg }}>
        {status}
      </span>
    ) : null;
  };

  function context(r: CrmRecord, m?: Match & { field: number }): ReactNode {
    // matched on an email, phone or other field: show that, highlighted, so it's clear why it's here
    if (m && m.field > 0) {
      const text = r.also[m.field - 1];
      return (
        <span className={styles.ctxText}>
          <Highlight text={text} ranges={m.ranges} className={styles.mark} />
        </span>
      );
    }
    switch (r.type) {
      case "lead":
        return (
          <>
            <span className={styles.ctxText}>{r.company}</span>
            {pill(r.status)}
          </>
        );
      case "deal":
        return (
          <>
            <span className={styles.ctxText}>{r.value}</span>
            {pill(r.stage)}
          </>
        );
      case "invoice":
        return (
          <>
            <span className={styles.ctxText}>
              {r.amount} · {r.invoiceState === "Paid" ? "paid" : `due ${r.due}`}
            </span>
            {r.invoiceState === "Overdue" && <span className={styles.overdue}>Overdue</span>}
          </>
        );
      default:
        return <span className={styles.ctxText}>{r.detail}</span>;
    }
  }

  function recordRow(r: CrmRecord, m?: Match & { field: number }) {
    return (
      <>
        <span className={styles.tile}>
          <img src={icon(TYPE_ICON[r.type])} alt="" width={14} height={14} />
        </span>
        <span className={styles.main}>
          <span className={styles.name} title={r.name}>
            <Highlight text={r.name} ranges={m && m.field === 0 ? m.ranges : null} className={styles.mark} />
          </span>
          <span className={styles.ctx}>{context(r, m)}</span>
        </span>
        {sample && <span className={styles.sampleTag}>Sample</span>}
      </>
    );
  }

  function renderRow(row: Row) {
    if (row.kind === "header")
      return (
        <p key={row.key} className={styles.groupLabel} role="presentation">
          {row.label}
        </p>
      );
    const isActive = row === activeRow;
    const common = {
      id: `${id}-${row.key}`,
      role: "option" as const,
      "aria-selected": isActive,
      "data-active": isActive || undefined,
      className: styles.row,
      onPointerMove: () => !isActive && setActive(picks.indexOf(row)),
      onClick: (e: React.MouseEvent) => activate(row, e.metaKey || e.ctrlKey),
    };
    switch (row.kind) {
      case "hit":
        return (
          <div key={row.key} {...common}>
            {row.hit.kind === "record" ? (
              recordRow(row.hit.record, row.hit.m)
            ) : (
              <>
                <span className={styles.tile}>
                  <img src={icon(row.hit.action.icon)} alt="" width={14} height={14} />
                </span>
                <span className={styles.main}>
                  <span className={styles.name}>
                    <Highlight text={row.hit.action.name} ranges={row.hit.m.field === 0 ? row.hit.m.ranges : null} className={styles.mark} />
                  </span>
                </span>
                <span className={styles.hint}>{row.hit.action.hint}</span>
              </>
            )}
            <span className={styles.enter} aria-hidden>
              ↵
            </span>
          </div>
        );
      case "seeAll":
        return (
          <div key={row.key} {...common} className={`${styles.row} ${styles.seeAll}`}>
            See all {row.count} {row.noun} →
          </div>
        );
      case "askPip":
        return (
          <div key={row.key} {...common} className={`${styles.row} ${styles.askPip}`}>
            <img src={icon("pip-head-nav")} alt="" className={styles.pip} />
            <span className={styles.main}>
              <span className={styles.name}>
                Ask Pip: <q className={styles.quote}>{query}</q>
              </span>
            </span>
            <span className={styles.enter} aria-hidden>
              ↵
            </span>
          </div>
        );
      case "createLead":
        return null;
      case "recent":
        return (
          <div key={row.key} {...common}>
            <span className={styles.tile} data-plain>
              <img src={icon("history")} alt="" width={13} height={13} />
            </span>
            <span className={styles.main}>
              <span className={styles.name}>{row.text}</span>
            </span>
            <button
              type="button"
              className={styles.remove}
              aria-label={`Remove “${row.text}” from recent searches`}
              tabIndex={-1}
              onClick={(e) => {
                e.stopPropagation();
                forget(row.text);
              }}
            >
              ×
            </button>
          </div>
        );
      case "viewed":
        return (
          <div key={row.key} {...common}>
            {recordRow(row.record)}
          </div>
        );
    }
  }

  const skeleton = (
    <div className={styles.skeleton} aria-hidden>
      {[72, 56, 64, 48].map((w, i) => (
        <div key={i} className={styles.skelRow}>
          <span className={styles.skelTile} />
          <span className={styles.skelLines}>
            <span style={{ width: `${w}%` }} />
            <span style={{ width: `${w - 24}%` }} />
          </span>
        </div>
      ))}
    </div>
  );

  let body: ReactNode;
  if (!query) {
    body = rows.length ? (
      rows.map(renderRow)
    ) : (
      <div className={styles.hintBlock}>
        <p className={styles.hintTitle}>Search leads, deals, companies, contacts and invoices</p>
        <p className={styles.hintCopy}>
          {sample ? "Try “Northstar”, an email, or a phone number." : "Your workspace is empty for now. Try “Create lead”, or load sample data to see search in action."}
        </p>
      </div>
    );
  } else if (loading) {
    body = skeleton;
  } else if (!total) {
    body = (
      <div className={styles.none}>
        <p className={styles.noneTitle}>
          No matches for <q className={styles.quote}>{query}</q>
        </p>
        <div className={styles.noneActions}>
          {rows
            .filter((r) => r.kind === "askPip" || r.kind === "createLead")
            .map((r) => (
              <button
                key={r.key}
                id={`${id}-${r.key}`}
                type="button"
                role="option"
                aria-selected={r === activeRow}
                data-active={r === activeRow || undefined}
                className={r.kind === "askPip" ? styles.ghostButton : styles.primaryButton}
                onPointerMove={() => setActive(picks.indexOf(r))}
                onClick={() => activate(r)}
              >
                {r.kind === "askPip" ? (
                  <>
                    <img src={icon("pip-head-nav")} alt="" className={styles.pip} />
                    Ask Pip
                  </>
                ) : (
                  <span className={styles.ellipsis}>Create lead “{query}”</span>
                )}
              </button>
            ))}
        </div>
      </div>
    );
  } else {
    body = rows.map(renderRow);
  }

  return (
    <div className={styles.overlay} onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={styles.panel} role="dialog" aria-modal="true" aria-label="Search Arc">
        <div className={styles.inputRow}>
          <img src={icon("search-2")} alt="" width={16} height={16} />
          <label htmlFor={`${id}-input`} className={styles.srOnly}>
            Search leads, companies, deals, contacts and invoices
          </label>
          <input
            ref={inputRef}
            id={`${id}-input`}
            className={styles.input}
            placeholder="Search leads, companies, deals…"
            value={raw}
            maxLength={MAX_QUERY}
            autoComplete="off"
            spellCheck={false}
            role="combobox"
            aria-expanded="true"
            aria-controls={`${id}-list`}
            aria-activedescendant={activeRow ? `${id}-${activeRow.key}` : undefined}
            onChange={(e) => setRaw(e.target.value.slice(0, MAX_QUERY))}
            onPaste={(e) => {
              // long pastes: tidy the spaces and keep the first 100 characters
              e.preventDefault();
              const el = e.currentTarget;
              const text = e.clipboardData.getData("text").replace(/\s+/g, " ").trim();
              const next = (raw.slice(0, el.selectionStart ?? raw.length) + text + raw.slice(el.selectionEnd ?? raw.length)).slice(0, MAX_QUERY);
              setRaw(next);
            }}
            onKeyDown={onKey}
          />
          {raw && (
            <button
              type="button"
              className={styles.clear}
              aria-label="Clear search"
              onClick={() => {
                setRaw("");
                setQuery("");
                inputRef.current?.focus();
              }}
            >
              ×
            </button>
          )}
          <span className={styles.esc} aria-hidden>
            esc
          </span>
          {/* same close button as the Getting started pop-out and the review card */}
          <button type="button" className={styles.close} onClick={onClose} aria-label="Close search">
            <img src="/dashboard/close-sm.svg" alt="" width={9.4} height={9.4} />
          </button>
        </div>

        <div className={styles.chips} role="radiogroup" aria-label="Search in">
          {SCOPES.map((s) => (
            <button
              key={s.id}
              type="button"
              role="radio"
              aria-checked={scope === s.id}
              tabIndex={-1}
              className={styles.chip}
              onClick={() => {
                setScope(s.id);
                inputRef.current?.focus();
              }}
            >
              {s.label}
            </button>
          ))}
        </div>

        <div ref={listRef} id={`${id}-list`} className={styles.list} role="listbox" aria-label="Search results" aria-busy={loading || settling}>
          {body}
        </div>

        <p className={styles.srOnly} aria-live="polite">
          {announce}
        </p>

        <footer className={styles.footer} aria-hidden>
          <span>
            <kbd>↑</kbd>
            <kbd>↓</kbd> move
          </span>
          <span>
            <kbd>↵</kbd> open
          </span>
          <span>
            <kbd>⌘</kbd>
            <kbd>↵</kbd> new tab
          </span>
          <span>
            <kbd>tab</kbd> scope
          </span>
        </footer>
      </div>
    </div>
  );
}
