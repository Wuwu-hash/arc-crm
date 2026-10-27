"use client";

/* The Pip tab (Figma "Pip · A · Default (new chat)" and "Pip · A · Thread + history"): chat history on the
   left, the conversation on the right. Pip is scripted (see pipChats.ts), so it costs nothing to run. */

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { useDraft } from "@/components/onboarding/OnboardingDraft";
import { useScrollLock } from "@/components/ui/useScrollLock";
import { useShell } from "../DashboardShell";
import { answer, newId, runFor, titleFor, usePipChats, type Chat, type Group, type PipMsg, type Seg } from "./pipChats";
import type { Act, Step, Turn } from "./scenarios";
import d from "./PipDock.module.css";
import s from "./PipPage.module.css";

/* eslint-disable @next/next/no-img-element */

const ico = (name: string) => `/pip/${name}.svg`;
// each Figma icon keeps its own drawn size, centred in its 14 or 16px slot
const ICONS: Record<string, [number, number]> = {
  "arrow-up": [9.4, 11.4],
  bookmark: [9.4, 13.4],
  calendar: [12, 12],
  "chev-down": [7.35, 4.2875],
  "chev-right": [4.2875, 7.35],
  copy: [12.4, 12.4],
  dots: [11.41, 2.4],
  "dots-row": [11.41, 2.4],
  edit: [11.4, 11.4],
  gmail: [18.76, 14],
  mic: [9.4, 13.4],
  "new-chat": [12.9, 12.9],
  pin: [8.22504, 11.725],
  plus: [11.4, 11.4],
  redo: [12.3905, 13.0759],
  search: [13.4, 13.4],
  send: [12, 12],
  share: [9.975, 10.85],
  sidebar: [12.4, 11.4],
  "sliders-sm": [11.9, 10.15],
  sliders: [11.725, 9.975],
  sources: [22, 10],
  "starter-draft": [16, 16],
  "starter-forecast": [16, 16],
  "starter-invoices": [16, 16],
  "starter-quiet": [16, 16],
  "thumb-up": [12.8155, 12.9003],
  "thumb-down": [12.8155, 12.9003],
  "thumb-up-filled": [12.8155, 12.9003],
  "thumb-down-filled": [12.8155, 12.9003],
};
function Icon({ name, box = 16, className }: { name: string; box?: number; className?: string }) {
  const [w, h] = ICONS[name] ?? [box, box];
  return (
    <span className={`${s.ico} ${className ?? ""}`} style={{ width: box, height: box }} aria-hidden>
      <img src={ico(name)} alt="" width={w} height={h} />
    </span>
  );
}

const GROUPS: Group[] = ["Today", "Yesterday", "Previous 7 days"];
const STARTERS = [
  { icon: "starter-quiet", label: "Who's going quiet?", q: "Which leads have gone quiet?" },
  { icon: "starter-draft", label: "Draft follow-ups", q: "Draft a follow-up for my hottest deal" },
  { icon: "starter-forecast", label: "Forecast Q4", q: "Forecast my pipeline for Q4" },
  { icon: "starter-invoices", label: "Overdue invoices", q: "Who hasn't paid yet?" },
];
const CONTEXTS = ["All CRM data", "Leads", "Deals", "Invoices", "Emails & calls"];
const ACCESS = ["CRM", "Gmail", "Calendar", "Slack", "Google Drive"];
const ACCESS_KEY = "arc.pip.access";
const SCHEDULES = ["In 2 hours", "Tomorrow, 9:00 AM", "Monday, 9:00 AM"];

const greetingFor = (h: number) => (h < 12 ? "Morning" : h < 18 ? "Afternoon" : "Evening");
const flat = (paras: Seg[][]) => paras.map((p) => p.map((x) => x.text).join("")).join("\n\n");
const copyText = (text: string) => navigator.clipboard?.writeText(text).catch(() => {});

type Modal =
  | { kind: "search" }
  | { kind: "saved" }
  | { kind: "access" }
  | { kind: "sources"; msg: PipMsg }
  | { kind: "schedule"; chatId: string; msgId: string }
  | { kind: "rename"; chatId: string }
  | null;
type Menu = { kind: "chat"; chatId: string; anchor: DOMRect } | { kind: "add" | "context"; anchor: DOMRect } | null;

export function PipPage() {
  const { draft } = useDraft();
  const first = draft.name?.trim().split(/\s+/)[0] ?? "";
  const { say } = useShell();
  const { chats, ready, update, add, remove } = usePipChats(first || undefined);

  const [activeId, setActiveId] = useState<string | null>(null);
  const active = chats.find((c) => c.id === activeId) ?? null;
  // the answer that's still "thinking" or streaming in
  const [live, setLive] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState(true);
  const [modal, setModal] = useState<Modal>(null);
  const [menu, setMenu] = useState<Menu>(null);
  const [context, setContext] = useState(CONTEXTS[0]);
  const [access, setAccess] = useState<string[]>(["CRM", "Gmail", "Calendar"]);
  const [leaving, setLeaving] = useState(false);
  const [hour, setHour] = useState<number | null>(null);

  // phones and narrow windows start with the history tucked away; ?chat= opens a shared link
  useEffect(() => {
    setHour(new Date().getHours());
    if (window.matchMedia("(max-width: 960px)").matches) setHistoryOpen(false);
    const id = new URLSearchParams(window.location.search).get("chat");
    if (id) setActiveId(id);
    try {
      const saved = JSON.parse(sessionStorage.getItem(ACCESS_KEY) ?? "null");
      if (Array.isArray(saved)) setAccess(saved);
    } catch {
      /* default access */
    }
  }, []);
  const small = () => window.matchMedia("(max-width: 960px)").matches;
  // on phones the history is a modal, so the page holds still behind it
  useScrollLock(historyOpen, "(max-width: 760px)");
  // phones: the page fills the screen under the top bar, so the box never sits under Safari's bar
  useLayoutEffect(() => {
    const set = () => {
      const bar = document.querySelector("header")?.getBoundingClientRect().bottom ?? 68;
      document.documentElement.style.setProperty("--pip-top", `${Math.round(bar + 16)}px`);
    };
    set();
    window.addEventListener("resize", set);
    return () => window.removeEventListener("resize", set);
  }, []);

  const open = useCallback((id: string | null) => {
    setActiveId(id);
    setLive(null);
    const url = new URL(window.location.href);
    if (id) url.searchParams.set("chat", id);
    else url.searchParams.delete("chat");
    window.history.replaceState(null, "", url);
    if (small()) setHistoryOpen(false);
  }, []);

  const send = useCallback(
    (text: string) => {
      const q = text.trim();
      if (!q) return;
      const reply = answer(q, first || undefined);
      if (active) {
        update(active.id, (c) => ({ ...c, messages: [...c.messages, { role: "you", id: newId(), text: q }, reply] }));
        setLive(reply.id);
        return;
      }
      // from the greeting: it fades out, then the thread takes over with the box at the bottom
      const chat: Chat = { id: newId(), title: titleFor(q), group: "Today", at: Date.now(), messages: [{ role: "you", id: newId(), text: q }, reply] };
      setLeaving(true);
      window.setTimeout(() => {
        add(chat);
        open(chat.id);
        setLive(reply.id);
        setLeaving(false);
      }, 260);
    },
    [active, add, first, open, update],
  );

  // the shell's "Ask Pip" (search, Getting started) lands here while this tab is open
  useEffect(() => {
    const onAsk = (e: Event) => {
      const q = (e as CustomEvent<string>).detail;
      if (q) send(q);
    };
    window.addEventListener("arc:pip-ask", onAsk);
    return () => window.removeEventListener("arc:pip-ask", onAsk);
  }, [send]);

  // ⌘O new chat, ⌘K search chats (ahead of the shell's global search)
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey)) return;
      const k = e.key.toLowerCase();
      if (k === "o") {
        e.preventDefault();
        open(null);
      } else if (k === "k") {
        e.preventDefault();
        e.stopImmediatePropagation();
        setModal((m) => (m?.kind === "search" ? null : { kind: "search" }));
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [open]);

  const patchMsg = (chatId: string, msgId: string, patch: Partial<PipMsg>) =>
    update(chatId, (c) => ({ ...c, messages: c.messages.map((m) => (m.id === msgId && m.role === "pip" ? { ...m, ...patch } : m)) }));

  const regenerate = (chat: Chat, msg: PipMsg) => {
    const i = chat.messages.findIndex((m) => m.id === msg.id);
    const q = [...chat.messages.slice(0, i)].reverse().find((m) => m.role === "you")?.text ?? chat.title;
    const next = answer(q, first || undefined);
    update(chat.id, (c) => ({ ...c, messages: c.messages.map((m) => (m.id === msg.id ? next : m)) }));
    setLive(next.id);
  };

  const pinned = chats.filter((c) => c.pinned);
  const grouped = GROUPS.map((g) => ({ g, list: chats.filter((c) => !c.pinned && c.group === g) })).filter((x) => x.list.length);
  const saved = chats.flatMap((c) => c.messages.filter((m): m is PipMsg => m.role === "pip" && !!m.saved).map((m) => ({ chat: c, msg: m })));
  const menuChat = menu?.kind === "chat" ? chats.find((c) => c.id === menu.chatId) : undefined;

  const openMenu = (m: NonNullable<Menu>) => setMenu((cur) => (cur && cur.kind === m.kind && (cur.kind !== "chat" || (m.kind === "chat" && cur.chatId === m.chatId)) ? null : m));

  return (
    <div className={s.page} data-history={historyOpen || undefined}>
      {/* ---------- chat history */}
      <div className={s.historyScrim} onClick={() => setHistoryOpen(false)} aria-hidden />
      <aside className={s.history} aria-label="Pip chats">
        <div className={s.histHead}>
          <span className={s.brand}>
            <span className={s.pip28} aria-hidden>
              <img src={ico("pip-head")} alt="" width={32.7109} height={28.525} />
            </span>
            Pip
          </span>
          <button type="button" className={s.iconBtn} onClick={() => setHistoryOpen(false)} aria-label="Hide chats">
            <Icon name="sidebar" />
          </button>
        </div>
        <button type="button" className={s.navRow} data-on={!activeId || undefined} onClick={() => open(null)}>
          <span className={s.navLeft}>
            <Icon name="new-chat" />
            New chat
          </span>
          <kbd>⌘ O</kbd>
        </button>
        <button type="button" className={s.navRow} onClick={() => setModal({ kind: "search" })}>
          <span className={s.navLeft}>
            <Icon name="search" />
            Search chats
          </span>
          <kbd>⌘ K</kbd>
        </button>
        <button type="button" className={s.navRow} onClick={() => setModal({ kind: "saved" })}>
          <span className={s.navLeft}>
            <Icon name="bookmark" />
            Saved answers
          </span>
        </button>

        <div className={s.histList}>
          {pinned.length > 0 && (
            <>
              <p className={s.groupLabel}>Pinned</p>
              {pinned.map((c) => (
                <ChatRow key={c.id} chat={c} active={c.id === activeId} pin onOpen={() => open(c.id)} onMenu={(r) => openMenu({ kind: "chat", chatId: c.id, anchor: r })} />
              ))}
            </>
          )}
          {grouped.map(({ g, list }) => (
            <div key={g}>
              <p className={s.groupLabel}>{g}</p>
              {list.map((c) => (
                <ChatRow key={c.id} chat={c} active={c.id === activeId} onOpen={() => open(c.id)} onMenu={(r) => openMenu({ kind: "chat", chatId: c.id, anchor: r })} />
              ))}
            </div>
          ))}
        </div>

        <button type="button" className={s.access} onClick={() => setModal({ kind: "access" })}>
          <span className={s.accessText}>
            <span>Pip can see</span>
            <b>{access.length ? access.join(", ") : "Nothing yet"}</b>
          </span>
          <Icon name="sliders-sm" box={14} />
        </button>
      </aside>

      {/* ---------- conversation */}
      <section className={s.main} data-mode={active ? "thread" : "new"}>
        {active ? (
          <header className={s.chatHead}>
            <div className={s.headLeft}>
              <button type="button" className={`${s.iconBtn} ${s.histToggle}`} onClick={() => setHistoryOpen(true)} aria-label="Show chats">
                <Icon name="sidebar" />
              </button>
              <button type="button" className={s.title} onClick={(e) => openMenu({ kind: "chat", chatId: active.id, anchor: e.currentTarget.getBoundingClientRect() })}>
                <span>{active.title}</span>
                <Icon name="chev-down" box={14} />
              </button>
            </div>
            <div className={s.headRight}>
              <button
                type="button"
                className={s.share}
                onClick={() => {
                  copyText(window.location.href);
                  say("Link to this chat copied");
                }}
              >
                <Icon name="share" box={14} />
                <span>Share</span>
              </button>
              <button type="button" className={s.iconBtn} aria-label="More" onClick={(e) => openMenu({ kind: "chat", chatId: active.id, anchor: e.currentTarget.getBoundingClientRect() })}>
                <Icon name="dots" />
              </button>
            </div>
          </header>
        ) : (
          <header className={`${s.chatHead} ${s.newHead}`}>
            <button type="button" className={`${s.iconBtn} ${s.histToggle}`} onClick={() => setHistoryOpen(true)} aria-label="Show chats">
              <Icon name="sidebar" />
            </button>
          </header>
        )}

        {!ready ? null : active ? (
          <Thread
            key={active.id}
            chat={active}
            live={live}
            onLiveDone={() => setLive(null)}
            onCopy={(t) => {
              copyText(t);
              say("Copied");
            }}
            onEditMine={(t) => window.dispatchEvent(new CustomEvent("arc:pip-fill", { detail: t }))}
            onVote={(m, vote) => {
              const on = m.vote === vote ? undefined : vote;
              patchMsg(active.id, m.id, { vote: on, saved: on === "up" });
              if (on === "up") say("Saved to Saved answers");
              if (on === "down") say("Thanks, Pip will learn from that");
            }}
            onRedo={(m) => regenerate(active, m)}
            onSources={(m) => setModal({ kind: "sources", msg: m })}
            onDraft={(m, patch) => patchMsg(active.id, m.id, patch)}
            onSend={(m) => {
              patchMsg(active.id, m.id, { sent: `Sent to ${m.draft?.to || "them"}` });
              say(`Email sent to ${m.draft?.to || "your contact"}`);
            }}
            onSchedule={(m) => setModal({ kind: "schedule", chatId: active.id, msgId: m.id })}
          />
        ) : (
          <div className={s.hero} data-leaving={leaving || undefined}>
            <div className={s.welcome}>
              <img src={ico("glow")} alt="" className={s.glow} width={540} height={380} />
              <span className={s.pip120} aria-hidden>
                <img src={ico("pip-welcome-lg")} alt="" width={140.189} height={122.25} />
              </span>
              <h1 className={s.greeting}>{hour == null ? " " : `${greetingFor(hour)}${first ? `, ${first}` : ""}`}</h1>
              <p className={s.sub}>What do you want to dig into today?</p>
            </div>
            <Composer placeholder="Ask about a deal, a lead, or your numbers" context={context} onSend={send} onMenu={openMenu} autoFocus />
            <div className={s.starters}>
              {STARTERS.map((st) => (
                <button key={st.label} type="button" className={s.starter} onClick={() => send(st.q)}>
                  <Icon name={st.icon} />
                  {st.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {active && (
          <div className={s.dock}>
            <Composer placeholder="Ask Pip anything about your pipeline" context={context} onSend={send} onMenu={openMenu} busy={!!live} />
          </div>
        )}
        <p className={s.disclaimer}>Pip can make mistakes. Check numbers before you send anything.</p>
      </section>

      {/* ---------- menus: a popover by the button, a top modal on phones */}
      {menu && (
        <Popover anchor={menu.anchor} onClose={() => setMenu(null)} wide={menu.kind === "context"}>
          {menu.kind === "chat" && menuChat && (
            <>
              <MenuItem
                onClick={() => {
                  update(menuChat.id, (c) => ({ ...c, pinned: !c.pinned }));
                  setMenu(null);
                  say(menuChat.pinned ? "Unpinned" : "Pinned to the top");
                }}
              >
                {menuChat.pinned ? "Unpin" : "Pin"}
              </MenuItem>
              <MenuItem
                onClick={() => {
                  setMenu(null);
                  setModal({ kind: "rename", chatId: menuChat.id });
                }}
              >
                Rename
              </MenuItem>
              <MenuItem
                onClick={() => {
                  copyText(`${window.location.origin}/pip?chat=${menuChat.id}`);
                  setMenu(null);
                  say("Link to this chat copied");
                }}
              >
                Copy link
              </MenuItem>
              <MenuItem
                danger
                onClick={() => {
                  remove(menuChat.id);
                  if (menuChat.id === activeId) open(null);
                  setMenu(null);
                  say("Chat deleted");
                }}
              >
                Delete
              </MenuItem>
            </>
          )}
          {menu.kind === "add" &&
            ["Attach a file", "Add a deal or lead", "Add an email thread"].map((label) => (
              <MenuItem
                key={label}
                onClick={() => {
                  setMenu(null);
                  say(`${label} is coming soon`);
                }}
              >
                {label}
              </MenuItem>
            ))}
          {menu.kind === "context" && (
            <>
              <p className={s.menuLabel}>Pip looks at</p>
              {CONTEXTS.map((c) => (
                <MenuItem
                  key={c}
                  checked={c === context}
                  onClick={() => {
                    setContext(c);
                    setMenu(null);
                  }}
                >
                  {c}
                </MenuItem>
              ))}
            </>
          )}
        </Popover>
      )}

      {/* ---------- modals */}
      {modal?.kind === "search" && (
        <SearchChats
          chats={chats}
          onClose={() => setModal(null)}
          onOpen={(id) => {
            setModal(null);
            open(id);
          }}
        />
      )}
      {modal?.kind === "saved" && (
        <Dialog title="Saved answers" onClose={() => setModal(null)}>
          {saved.length ? (
            <ul className={s.list}>
              {saved.map(({ chat, msg }) => (
                <li key={msg.id}>
                  <button
                    type="button"
                    className={s.listRow}
                    onClick={() => {
                      setModal(null);
                      open(chat.id);
                    }}
                  >
                    <b>{chat.title}</b>
                    <span>{flat(msg.paras)}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className={s.empty}>Answers you give a thumbs up show up here, so you can find them again.</p>
          )}
        </Dialog>
      )}
      {modal?.kind === "sources" && (
        <Dialog title={`${modal.msg.sources.length} sources`} onClose={() => setModal(null)}>
          <ul className={s.list}>
            {modal.msg.sources.map((src) => (
              <li key={src.title} className={s.source}>
                <span className={s.sourceIcon} data-kind={src.kind}>
                  {src.kind === "mail" ? <Icon name="gmail" box={20} /> : src.kind === "calendar" ? <Icon name="calendar" /> : <img src="/onboarding/arc-logo-fill.png" alt="" width={18} height={18} />}
                </span>
                <span className={s.sourceText}>
                  <b>{src.title}</b>
                  <span>{src.meta}</span>
                </span>
              </li>
            ))}
          </ul>
          {modal.msg.stepList.length > 0 && (
            <>
              <p className={s.menuLabel}>What Pip did</p>
              <ol className={s.stepsList}>
                {modal.msg.stepList.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ol>
            </>
          )}
        </Dialog>
      )}
      {modal?.kind === "access" && (
        <Dialog title="What Pip can see" onClose={() => setModal(null)}>
          <p className={s.empty}>Pip only reads what you switch on here. It never sends anything without you.</p>
          <ul className={s.list}>
            {ACCESS.map((a) => {
              const on = access.includes(a);
              return (
                <li key={a}>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={on}
                    className={s.toggleRow}
                    onClick={() => {
                      const next = on ? access.filter((x) => x !== a) : ACCESS.filter((x) => x === a || access.includes(x));
                      setAccess(next);
                      try {
                        sessionStorage.setItem(ACCESS_KEY, JSON.stringify(next));
                      } catch {
                        /* storage blocked */
                      }
                    }}
                  >
                    {a}
                    <span className={s.switch} data-on={on || undefined} aria-hidden />
                  </button>
                </li>
              );
            })}
          </ul>
        </Dialog>
      )}
      {modal?.kind === "schedule" && (
        <Dialog title="Schedule send" onClose={() => setModal(null)}>
          <ul className={s.list}>
            {SCHEDULES.map((when) => (
              <li key={when}>
                <button
                  type="button"
                  className={s.listRow}
                  onClick={() => {
                    patchMsg(modal.chatId, modal.msgId, { sent: `Scheduled for ${when.toLowerCase()}` });
                    setModal(null);
                    say(`Scheduled for ${when.toLowerCase()}`);
                  }}
                >
                  <b>{when}</b>
                </button>
              </li>
            ))}
          </ul>
        </Dialog>
      )}
      {modal?.kind === "rename" && (
        <Rename
          chat={chats.find((c) => c.id === modal.chatId)}
          onClose={() => setModal(null)}
          onSave={(title) => {
            update(modal.chatId, (c) => ({ ...c, title }));
            setModal(null);
          }}
        />
      )}
    </div>
  );
}

// ---------- history row

function ChatRow({ chat, active, pin, onOpen, onMenu }: { chat: Chat; active: boolean; pin?: boolean; onOpen: () => void; onMenu: (r: DOMRect) => void }) {
  return (
    <div className={s.chatRow} data-active={active || undefined}>
      <button type="button" className={s.chatOpen} onClick={onOpen} aria-current={active ? "page" : undefined}>
        {pin && <Icon name="pin" box={14} />}
        <span>{chat.title}</span>
      </button>
      <button type="button" className={`${s.iconBtn} ${s.rowMore}`} aria-label={`More for ${chat.title}`} onClick={(e) => onMenu(e.currentTarget.getBoundingClientRect())}>
        <Icon name="dots-row" />
      </button>
    </div>
  );
}

// ---------- the conversation

type ThreadProps = {
  chat: Chat;
  live: string | null;
  onLiveDone: () => void;
  onCopy: (t: string) => void;
  onEditMine: (t: string) => void;
  onVote: (m: PipMsg, v: "up" | "down") => void;
  onRedo: (m: PipMsg) => void;
  onSources: (m: PipMsg) => void;
  onDraft: (m: PipMsg, patch: Partial<PipMsg>) => void;
  onSend: (m: PipMsg) => void;
  onSchedule: (m: PipMsg) => void;
};

function Thread({ chat, live, onLiveDone, ...act }: ThreadProps) {
  const ref = useRef<HTMLDivElement>(null);
  // open at the latest message; follow a streaming answer while you're at the bottom
  useLayoutEffect(() => {
    const el = ref.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [chat.id]);
  const stick = useCallback(() => {
    const el = ref.current;
    if (el && el.scrollHeight - el.scrollTop - el.clientHeight < 240) el.scrollTo({ top: el.scrollHeight });
  }, []);
  useEffect(() => {
    const el = ref.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [chat.messages.length]);

  return (
    <div ref={ref} className={s.scroller}>
      <div className={s.thread}>
        {chat.messages.map((m) =>
          m.role === "you" ? (
            <div key={m.id} className={s.you}>
              <p className={s.bubble}>{m.text}</p>
              <div className={s.youActions}>
                <button type="button" className={s.iconBtn} aria-label="Copy" onClick={() => act.onCopy(m.text)}>
                  <Icon name="copy" />
                </button>
                <button type="button" className={s.iconBtn} aria-label="Edit and resend" onClick={() => act.onEditMine(m.text)}>
                  <Icon name="edit" />
                </button>
              </div>
            </div>
          ) : (
            <PipAnswer key={m.id} msg={m} live={m.id === live} onLiveDone={onLiveDone} onTick={stick} {...act} />
          ),
        )}
      </div>
      <span className={s.fadeTop} aria-hidden />
      <span className={s.fadeBottom} aria-hidden />
    </div>
  );
}

function PipAnswer({
  msg,
  live,
  onLiveDone,
  onTick,
  onCopy,
  onVote,
  onRedo,
  onSources,
  onDraft,
  onSend,
  onSchedule,
}: { msg: PipMsg; live: boolean; onLiveDone: () => void; onTick: () => void } & Omit<ThreadProps, "chat" | "live" | "onLiveDone" | "onEditMine">) {
  const total = useMemo(() => msg.paras.reduce((n, p) => n + p.reduce((k, x) => k + x.text.length, 0), 0), [msg.paras]);
  // the side panel's loading states: think, plan, steps ticking off; then the words stream in, then the extras
  const [phase, setPhase] = useState<"working" | "writing" | "done">(live ? "working" : "done");
  const [turn, setTurn] = useState<Turn | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [shown, setShown] = useState(live ? 0 : total);
  const [stepsOpen, setStepsOpen] = useState(false);
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    if (!live) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const run = runFor(msg.id);
    const timers: number[] = [];
    let raf = 0;
    const started = performance.now();
    const clock = window.setInterval(() => setElapsed(performance.now() - started), 250);

    const stream = () => {
      setPhase("writing");
      const start = performance.now();
      const dur = reduce ? 0 : Math.min(1800, total * 14);
      const step = (now: number) => {
        const n = dur ? Math.min(total, Math.round(((now - start) / dur) * total)) : total;
        setShown(n);
        onTick();
        if (n < total) raf = requestAnimationFrame(step);
        else {
          clearInterval(clock);
          setPhase("done");
          onLiveDone();
          requestAnimationFrame(onTick);
        }
      };
      raf = requestAnimationFrame(step);
    };

    if (!run) {
      timers.push(window.setTimeout(stream, reduce ? 200 : 1100));
    } else {
      let t = run.turn;
      setTurn(t);
      const acts: Act[] = run.script;
      let i = 0;
      const next = () => {
        const a = acts[i++];
        if (!a) return stream();
        timers.push(
          window.setTimeout(() => {
            if (a.apply) {
              t = a.apply(t);
              setTurn(t);
              onTick();
            }
            if (a.stream) stream();
            else next();
          }, reduce ? Math.min(a.wait, 120) : a.wait),
        );
      };
      next();
    }
    return () => {
      timers.forEach(clearTimeout);
      clearInterval(clock);
      cancelAnimationFrame(raf);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live]);

  // cut the paragraphs at `shown` characters
  let left = shown;
  const paras = msg.paras.map((p) =>
    p.map((x) => {
      const t = x.text.slice(0, Math.max(0, left));
      left -= x.text.length;
      return { ...x, text: t };
    }),
  );
  const done = phase === "done";

  return (
    <div className={s.pipMsg}>
      <span className={s.pip40} aria-hidden>
        <img src={ico(msg.avatar === "success" ? "pip-success" : "pip-welcome")} alt="" width={46.73} height={40.75} />
      </span>
      <div className={s.response}>
        {phase === "working" ? (
          <Progress turn={turn} elapsed={elapsed} />
        ) : (
          <button type="button" className={s.steps} aria-expanded={stepsOpen} onClick={() => setStepsOpen((o) => !o)}>
            {msg.steps}
            <Icon name="chev-right" box={14} className={s.stepsChev} />
          </button>
        )}
        {stepsOpen && (
          <ol className={s.stepsList}>
            {msg.stepList.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ol>
        )}
        {phase !== "working" &&
          paras.map(
            (p, i) =>
              p.some((x) => x.text) && (
                <p key={i} className={s.text}>
                  {p.map((x, j) => (x.bold ? <b key={j}>{x.text}</b> : <span key={j}>{x.text}</span>))}
                </p>
              ),
          )}
        {done && msg.table && (
          <div className={s.tableWrap}>
            <table className={s.table}>
              <thead>
                <tr>
                  {msg.table.cols.map((c) => (
                    <th key={c}>{c}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {msg.table.rows.map((r) => (
                  <tr key={r.cells[0] + r.cells[2]}>
                    <td>{r.cells[0]}</td>
                    <td>{r.cells[1]}</td>
                    <td>{r.cells[2]}</td>
                    <td>
                      <span className={s.why}>
                        <i data-tone={r.tone} />
                        {r.cells[3]}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {done && msg.outro && <p className={s.text}>{msg.outro}</p>}
        {done && msg.draft && (
          <div className={s.draft}>
            <div className={s.draftHead}>
              <span className={s.draftTitle}>
                <Icon name="gmail" box={19} />
                <b>Email draft</b>
                <span>·&nbsp; to {msg.draft.to}</span>
              </span>
              <span className={s.draftTools}>
                <button type="button" className={s.iconBtn} aria-label="Copy email" onClick={() => onCopy(`Subject: ${msg.draft!.subject}\n\n${msg.draft!.body}`)}>
                  <Icon name="copy" />
                </button>
                <button type="button" className={s.iconBtn} aria-label={editing ? "Done editing" : "Edit email"} aria-pressed={editing} onClick={() => setEditing((e) => !e)}>
                  <Icon name="edit" />
                </button>
              </span>
            </div>
            <div className={s.draftBody}>
              <p className={s.subject}>Subject: {msg.draft.subject}</p>
              {editing ? (
                <textarea
                  className={s.draftEdit}
                  defaultValue={msg.draft.body}
                  rows={msg.draft.body.split("\n").length + 1}
                  autoFocus
                  onBlur={(e) => onDraft(msg, { draft: { ...msg.draft!, body: e.target.value } })}
                  aria-label="Email body"
                />
              ) : (
                <p className={s.body}>{msg.draft.body}</p>
              )}
            </div>
            <div className={s.draftActions}>
              {msg.sent ? (
                <p className={s.sent}>✓ {msg.sent}</p>
              ) : (
                <>
                  <button type="button" className={s.sendBtn} onClick={() => onSend(msg)}>
                    <img src={ico("send")} alt="" width={12} height={12} />
                    Send
                  </button>
                  <button type="button" className={s.schedBtn} onClick={() => onSchedule(msg)}>
                    <img src={ico("calendar")} alt="" width={12} height={12} />
                    Schedule
                  </button>
                </>
              )}
            </div>
          </div>
        )}
        {done && (
          <div className={s.actions}>
            <button type="button" className={s.iconBtn} aria-label="Copy answer" onClick={() => onCopy(flat(msg.paras) + (msg.outro ? `\n\n${msg.outro}` : ""))}>
              <Icon name="copy" />
            </button>
            <button type="button" className={s.iconBtn} aria-label="Good answer" aria-pressed={msg.vote === "up"} data-on={msg.vote === "up" || undefined} onClick={() => onVote(msg, "up")}>
              <Icon name={msg.vote === "up" ? "thumb-up-filled" : "thumb-up"} />
            </button>
            <button type="button" className={s.iconBtn} aria-label="Bad answer" aria-pressed={msg.vote === "down"} data-on={msg.vote === "down" || undefined} onClick={() => onVote(msg, "down")}>
              <Icon name={msg.vote === "down" ? "thumb-down-filled" : "thumb-down"} className={s.flip} />
            </button>
            <button type="button" className={s.iconBtn} aria-label="Try again" onClick={() => onRedo(msg)}>
              <Icon name="redo" />
            </button>
            {msg.sources.length > 1 && (
              <button type="button" className={s.sources} onClick={() => onSources(msg)}>
                <img src={ico("sources")} alt="" width={22} height={10} />
                {msg.sources.length} sources
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// ---------- loading states, drawn exactly as the side panel draws them

const secs = (ms = 0) => `${Math.max(1, Math.round(ms / 1000))}s`;
const PHASE: Record<Turn["phase"], string> = {
  thinking: "Thinking…",
  planning: "Planning",
  working: "Working",
  reading: "Reading sources",
  input: "Needs your input",
  writing: "Writing answer",
  done: "Done",
  partial: "Finished with an issue",
  stopped: "Stopped",
};
const pipIcon = (name: string) => `/dashboard/pip/${name}.svg`;

function stepIcon(st: Step) {
  if (st.status === "running") return <img src={pipIcon("spin")} alt="" className={d.spin} />;
  if (st.status === "done") return <img src={pipIcon("done")} alt="" />;
  if (st.status === "paused") return <img src={pipIcon("paused")} alt="" />;
  return <img src={pipIcon("queued")} alt="" />;
}

function Progress({ turn, elapsed }: { turn: Turn | null; elapsed: number }) {
  const t = turn;
  const phase = t?.phase ?? "thinking";
  const n = t?.steps.length ?? 0;
  const done = t?.steps.filter((x) => x.status === "done").length ?? 0;
  const current = t?.steps.findIndex((x) => x.status === "running") ?? -1;
  const showCard = !!t && phase !== "thinking";
  return (
    <div className={s.progress} aria-live="polite">
      <div className={d.status}>
        <span className={d.statusText}>
          <span className={d.pipName}>Pip</span>
          <span className={d.phase} data-phase={phase} data-live>
            {PHASE[phase]}
          </span>
        </span>
        <span className={d.timer}>{secs(elapsed)}</span>
      </div>
      {phase === "planning" && t?.reasoning && (
        <div className={d.note}>
          <span className={d.noteRail} />
          <p>{t.reasoning}</p>
        </div>
      )}
      {showCard && (
        <div className={d.run}>
          <div className={d.runHead}>
            <img src={pipIcon("spin")} alt="" className={d.spin} />
            <span className={d.runTitle}>{phase === "planning" ? "Plan" : t.runTitle}</span>
            <span className={d.spacer} />
            <span className={d.runCount}>{phase === "planning" ? `0 of ${n}` : `Step ${Math.max(1, current + 1 || done)} of ${n}`}</span>
            {phase !== "planning" && <span className={d.runTime}>{secs(elapsed)}</span>}
          </div>
          <div className={d.runSteps}>
            {t.steps.map((st, i) => (
              <div key={i} className={d.step} data-status={st.status}>
                <span className={d.rail}>
                  {stepIcon(st)}
                  {i < n - 1 && <span className={d.line} data-done={st.status === "done" || undefined} />}
                </span>
                <div className={d.stepBody}>
                  <div className={d.stepTop}>
                    <span className={d.stepLabel}>{st.status === "running" && st.runningLabel ? st.runningLabel : st.label}</span>
                    {st.time && <span className={d.stepTime}>{st.time}</span>}
                  </div>
                  {st.sub && <p className={d.stepSub}>{st.sub}</p>}
                  {st.chips && (
                    <div className={d.chips}>
                      {st.chips.map((c) => (
                        <span key={c.label} className={d.chip}>
                          <img src={pipIcon("crm")} alt="" />
                          {c.label}
                        </span>
                      ))}
                    </div>
                  )}
                  {st.sources?.map((src) => (
                    <div key={src.title} className={d.source} data-skipped={src.verdict === "Skipped" || undefined}>
                      <img src={pipIcon(src.kind === "call" ? "call" : src.verdict === "Skipped" ? "mail-dim" : "mail")} alt="" />
                      <span className={d.sourceText}>
                        <span className={d.sourceTitle}>{src.title}</span>
                        <span className={d.sourceMeta}>{src.meta}</span>
                      </span>
                      {src.verdict === "Relevant" ? <span className={d.tag}>Relevant</span> : <span className={d.skipped}>Skipped</span>}
                    </div>
                  ))}
                  {st.loadingSource && (
                    <div className={d.sourceLoading} aria-hidden>
                      <span />
                      <span>
                        <i />
                        <i />
                      </span>
                    </div>
                  )}
                  {st.note && (
                    <div className={d.note}>
                      <span className={d.noteRail} />
                      <p>{st.note}</p>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ---------- the box you type in

function Composer({
  placeholder,
  context,
  onSend,
  onMenu,
  busy,
  autoFocus,
}: {
  placeholder: string;
  context: string;
  onSend: (t: string) => void;
  onMenu: (m: NonNullable<Menu>) => void;
  busy?: boolean;
  autoFocus?: boolean;
}) {
  const { say } = useShell();
  const [text, setText] = useState("");
  const ref = useRef<HTMLTextAreaElement>(null);
  const grow = () => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  };
  useEffect(grow, [text]);
  // "edit" on one of your messages puts it back in the box
  useEffect(() => {
    const onFill = (e: Event) => {
      setText((e as CustomEvent<string>).detail);
      ref.current?.focus();
    };
    window.addEventListener("arc:pip-fill", onFill);
    return () => window.removeEventListener("arc:pip-fill", onFill);
  }, []);
  useEffect(() => {
    if (autoFocus && window.matchMedia("(hover: hover)").matches) ref.current?.focus();
  }, [autoFocus]);

  // voice: the browser's built-in speech recognition fills the box as you talk
  const [listening, setListening] = useState(false);
  const rec = useRef<{ stop: () => void } | null>(null);
  const base = useRef("");
  useEffect(() => () => rec.current?.stop(), []);
  const toggleVoice = () => {
    if (listening) return rec.current?.stop();
    const w = window as unknown as { SpeechRecognition?: new () => SpeechRec; webkitSpeechRecognition?: new () => SpeechRec };
    const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!Ctor) return say("Voice input isn't available in this browser");
    const r = new Ctor();
    r.lang = navigator.language || "en-US";
    r.interimResults = true;
    r.continuous = false;
    base.current = text ? `${text.trimEnd()} ` : "";
    r.onresult = (e) => {
      let said = "";
      for (let i = 0; i < e.results.length; i++) said += e.results[i][0].transcript;
      setText(base.current + said);
    };
    r.onerror = (e) => {
      if (e.error === "not-allowed" || e.error === "service-not-allowed") say("Allow microphone access to talk to Pip");
      else if (e.error !== "aborted" && e.error !== "no-speech") say("Couldn't hear that, try again");
    };
    r.onend = () => {
      setListening(false);
      rec.current = null;
      ref.current?.focus();
    };
    rec.current = r;
    setListening(true);
    r.start();
  };

  const ready = !!text.trim() && !busy;
  const submit = () => {
    if (!ready) return;
    rec.current?.stop();
    onSend(text);
    setText("");
  };
  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      submit();
    }
  };

  return (
    <div className={s.composer}>
      <textarea ref={ref} className={s.input} rows={1} value={text} placeholder={listening ? "Listening…" : placeholder} aria-label="Message Pip" onChange={(e) => setText(e.target.value)} onKeyDown={onKey} />
      <div className={s.compRow}>
        <div className={s.compLeft}>
          <button type="button" className={s.add} aria-label="Add to the chat" onClick={(e) => onMenu({ kind: "add", anchor: e.currentTarget.getBoundingClientRect() })}>
            <Icon name="plus" />
          </button>
          <button type="button" className={s.context} onClick={(e) => onMenu({ kind: "context", anchor: e.currentTarget.getBoundingClientRect() })}>
            <Icon name="sliders" box={14} />
            <span>{context}</span>
            <Icon name="chev-down" box={14} />
          </button>
        </div>
        <div className={s.compRight}>
          <button type="button" className={`${s.iconBtn} ${s.mic}`} aria-label={listening ? "Stop listening" : "Talk to Pip"} aria-pressed={listening} data-on={listening || undefined} onClick={toggleVoice}>
            <Icon name="mic" />
          </button>
          <button type="button" className={s.send} data-ready={ready || undefined} disabled={!ready} aria-label="Send" onClick={submit}>
            <Icon name="arrow-up" />
          </button>
        </div>
      </div>
    </div>
  );
}

type SpeechRec = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start: () => void;
  stop: () => void;
  onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
  onerror: (e: { error: string }) => void;
  onend: () => void;
};

// ---------- popovers and dialogs

function Popover({ anchor, onClose, wide, children }: { anchor: DOMRect; onClose: () => void; wide?: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  useScrollLock(true, "(max-width: 760px)");
  // below the button, or above it when there's no room (the composer sits at the bottom)
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    // 16px clear of the screen edges on phones, 8 elsewhere
    const edge = window.innerWidth <= 760 ? 16 : 8;
    const left = Math.max(edge, Math.min(anchor.left, window.innerWidth - w - edge));
    const below = anchor.bottom + 6;
    const top = below + h > window.innerHeight - edge ? Math.max(edge, anchor.top - h - 6) : below;
    setPos({ left, top });
  }, [anchor]);
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <>
      <div className={s.popScrim} onPointerDown={onClose} aria-hidden />
      <div ref={ref} role="menu" className={s.popover} data-wide={wide || undefined} style={pos ? { left: pos.left, top: pos.top } : { visibility: "hidden" }}>
        {children}
      </div>
    </>
  );
}

function MenuItem({ children, onClick, checked, danger }: { children: ReactNode; onClick: () => void; checked?: boolean; danger?: boolean }) {
  return (
    <button type="button" role={checked == null ? "menuitem" : "menuitemradio"} aria-checked={checked} className={s.menuItem} data-danger={danger || undefined} onClick={onClick}>
      {children}
      {checked && <img src="/dashboard/menu/check.svg" alt="" width={12} height={12} />}
    </button>
  );
}

function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useScrollLock(true);
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className={s.overlay} onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={s.dialog} role="dialog" aria-modal="true" aria-label={title}>
        <div className={s.dialogHead}>
          <h2>{title}</h2>
          <button type="button" className={s.close} onClick={onClose} aria-label="Close">
            <img src="/dashboard/close-sm.svg" alt="" width={9.4} height={9.4} />
          </button>
        </div>
        <div className={s.dialogBody}>{children}</div>
      </div>
    </div>
  );
}

function SearchChats({ chats, onClose, onOpen }: { chats: Chat[]; onClose: () => void; onOpen: (id: string) => void }) {
  const [q, setQ] = useState("");
  const [i, setI] = useState(0);
  const needle = q.trim().toLowerCase();
  const hits = chats
    .map((c) => {
      if (!needle) return { c, line: "" };
      if (c.title.toLowerCase().includes(needle)) return { c, line: "" };
      const m = c.messages.find((x) => (x.role === "you" ? x.text : flat(x.paras)).toLowerCase().includes(needle));
      return m ? { c, line: m.role === "you" ? m.text : flat(m.paras) } : null;
    })
    .filter(Boolean) as { c: Chat; line: string }[];
  return (
    <Dialog title="Search chats" onClose={onClose}>
      <label className={s.searchBox}>
        <Icon name="search" />
        <input
          autoFocus
          value={q}
          placeholder="Search your chats with Pip"
          onChange={(e) => {
            setQ(e.target.value);
            setI(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") setI((n) => Math.min(n + 1, hits.length - 1));
            if (e.key === "ArrowUp") setI((n) => Math.max(n - 1, 0));
            if (e.key === "Enter" && hits[i]) onOpen(hits[i].c.id);
          }}
        />
      </label>
      {hits.length ? (
        <ul className={s.list}>
          {hits.slice(0, 20).map(({ c, line }, n) => (
            <li key={c.id}>
              <button type="button" className={s.listRow} data-active={n === i || undefined} onMouseEnter={() => setI(n)} onClick={() => onOpen(c.id)}>
                <b>{c.title}</b>
                <span>{line || c.group}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className={s.empty}>No chats mention “{q.trim()}”.</p>
      )}
    </Dialog>
  );
}

function Rename({ chat, onClose, onSave }: { chat?: Chat; onClose: () => void; onSave: (t: string) => void }) {
  const [v, setV] = useState(chat?.title ?? "");
  return (
    <Dialog title="Rename chat" onClose={onClose}>
      <form
        className={s.renameForm}
        onSubmit={(e) => {
          e.preventDefault();
          if (v.trim()) onSave(v.trim());
        }}
      >
        <input className={s.renameInput} autoFocus value={v} maxLength={80} onChange={(e) => setV(e.target.value)} aria-label="Chat name" />
        <div className={s.renameActions}>
          <button type="button" className={s.schedBtn} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className={s.sendBtn} disabled={!v.trim()}>
            Save
          </button>
        </div>
      </form>
    </Dialog>
  );
}
