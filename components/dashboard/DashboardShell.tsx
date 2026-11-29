"use client";

import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArcLogo } from "@/components/onboarding/ArcLogo";
import {
  GettingStartedPill,
  GettingStartedPopout,
  type Step,
} from "./GettingStarted";
import { OverviewContent, type OverviewMode } from "./OverviewContent";
import { useDraft } from "@/components/onboarding/OnboardingDraft";
import { Toast } from "@/components/ui/Toast";
import { CreateLeadModal } from "./CreateLeadModal";
import { GlobalSearch, rememberViewed } from "./GlobalSearch";
import { RecordPeek } from "./SidePanel";
import { PipDock } from "./pip/PipDock";
import { findRecord, type CrmRecord } from "./crmData";
import { LeadsContent } from "./LeadsContent";
import { parseMoney, type Lead } from "./leadsData";
import type { NewLead } from "./CreateLeadModal";
import styles from "./DashboardShell.module.css";

/* eslint-disable @next/next/no-img-element */

const icon = (name: string) => `/dashboard/${name}.svg`;
const RAIL_KEY = "arc-sidebar-rail";

// pages that exist so far; the rest of the nav is still "#"
const NAV_HREF: Record<string, string> = { Overview: "/dashboard", Leads: "/leads", Contacts: "/contacts", Pip: "/pip", Invoices: "/invoices" };

// nav icons come in pairs: the active row gets the filled glyph in white, the rest the outline in grey
const navIcon = (name: string, active: boolean) => `/dashboard/nav/${name}-${active ? "filled" : "regular"}.svg`;
const SAMPLE_KEY = "arc.sample";
const PIP_FIRST_SCREEN = [
  "glow", "pip-welcome", "pip-welcome-lg", "sidebar", "pip-head", "new-chat", "search", "bookmark", "pin", "dots-row",
  "plus", "sliders", "sliders-sm", "chev-down", "mic", "arrow-up",
  "starter-quiet", "starter-draft", "starter-forecast", "starter-invoices",
];
const PROMO_KEY = "arc.pip-promo-hidden";

const NAV = [
  {
    label: "Workspace",
    items: [
      { name: "Overview", icon: "layout-4" },
      { name: "Leads", icon: "group-3" },
      { name: "Companies", icon: "building-3" },
      { name: "Deals", icon: "handshake" },
      { name: "Contacts", icon: "contacts-3" },
      { name: "Pip", icon: "pip-head-nav", pip: true },
    ],
  },
  {
    label: "Operations",
    items: [
      { name: "Invoices", icon: "document-2" },
      { name: "Activities", icon: "timeline" },
      { name: "Tasks", icon: "list-check-3" },
    ],
  },
  {
    label: "Insights",
    items: [
      { name: "Reports", icon: "chart-pie-2" },
      { name: "Analytics", icon: "chart-vertical" },
    ],
  },
];

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "";
  return (
    parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : "")
  ).toUpperCase();
}

/** what pages rendered inside the shell can ask of it */
type Shell = { say: (text: string) => void; openPip: (question?: string) => void };
const ShellContext = createContext<Shell>({ say: () => {}, openPip: () => {} });
export const useShell = () => useContext(ShellContext);

type Props = {
  /** which page fills the main column ("custom" renders `children`) */
  page?: "overview" | "leads" | "custom";
  children?: ReactNode;
  active?: string;
  /** open the Getting started checklist on arrival (off for the blurred copy behind the review card) */
  gettingStarted?: boolean;
};

/** The new, empty workspace (Figma "Dashboard"). The review step shows it blurred behind its card. */
export function DashboardShell({
  page = "overview",
  children,
  active = page === "leads" ? "Leads" : "Overview",
  gettingStarted = false,
}: Props) {
  // the live app (not the blurred copy behind the review card): shortcuts and the checklist work
  const interactive = gettingStarted || page !== "overview";
  // only the dashboard carries the setup chrome (Getting started, Meet Pip, trial, invite); every other tab is the lean version
  const isDashboard = page === "overview";
  const { draft } = useDraft();
  const router = useRouter();
  const name = draft.name?.trim() || "You";
  const role = draft.role || "Owner";

  const pillRef = useRef<HTMLButtonElement>(null);
  const [checklistOpen, setChecklistOpen] = useState(gettingStarted);
  const steps: Step[] = [
    { id: "workspace", label: "Set up your workspace", done: true },
    // step 04 of onboarding covers this, whether they sent invites or skipped
    { id: "invite", label: "Invite your team", done: true },
    { id: "lead", label: "Add your first lead", done: false },
    { id: "contacts", label: "Import your contacts", done: false },
    { id: "email", label: "Connect your email", done: false },
    { id: "pip", label: "Ask Pip anything", done: false, pip: true },
  ];
  const doneCount = steps.filter((s) => s.done).length;

  // sample data: a short skeleton, then the example workspace; the checklist steps aside so the charts show
  const [mode, setMode] = useState<OverviewMode>("empty");
  const loadTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(loadTimer.current), []);
  // the sample workspace stays on for the session, across tabs and reloads
  useEffect(() => {
    try {
      if (sessionStorage.getItem(SAMPLE_KEY) === "1") setMode("sample");
    } catch {
      /* storage blocked */
    }
  }, []);
  const saveSample = (on: boolean) => {
    try {
      if (on) sessionStorage.setItem(SAMPLE_KEY, "1");
      else sessionStorage.removeItem(SAMPLE_KEY);
    } catch {
      /* storage blocked */
    }
  };
  function explore() {
    setChecklistOpen(false);
    setMode("loading");
    clearTimeout(loadTimer.current);
    loadTimer.current = setTimeout(() => {
      setMode("sample");
      saveSample(true);
    }, 1800);
  }
  // warm the Pip page's first screen (mascot, glow, composer and starter icons) once this page is idle,
  // so opening Pip from the sidebar shows it whole instead of the pictures arriving one by one
  useEffect(() => {
    if (page === "custom" && active === "Pip") return;
    const warm = () =>
      PIP_FIRST_SCREEN.forEach((name) => {
        const img = new Image();
        img.src = `/pip/${name}.svg`;
      });
    const w = window as Window & { requestIdleCallback?: (cb: () => void) => number; cancelIdleCallback?: (id: number) => void };
    if (w.requestIdleCallback) {
      const id = w.requestIdleCallback(warm);
      return () => w.cancelIdleCallback?.(id);
    }
    const t = setTimeout(warm, 1500);
    return () => clearTimeout(t);
  }, [page, active]);

  // the Pip card's ✕ hides it for the session
  const [promoHidden, setPromoHidden] = useState(false);
  useEffect(() => {
    try {
      setPromoHidden(sessionStorage.getItem(PROMO_KEY) === "1");
    } catch {
      /* storage blocked */
    }
  }, []);
  function hidePromo() {
    setPromoHidden(true);
    try {
      sessionStorage.setItem(PROMO_KEY, "1");
    } catch {
      /* storage blocked */
    }
  }
  function clearSample() {
    setMode("empty");
    saveSample(false);
  }

  // phones: the sidebar is a drawer (Figma "Mobile web 3"); it closes on Escape and when a link is followed
  const [navOpen, setNavOpen] = useState(false);
  useEffect(() => {
    if (!navOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setNavOpen(false);
    window.addEventListener("keydown", onKey);
    document.documentElement.toggleAttribute("data-nav-open", true);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.documentElement.removeAttribute("data-nav-open");
    };
  }, [navOpen]);

  // desktop: the sidebar folds to the same 60px icon rail tablets get, and back.
  // Everything stays mounted so the fold can animate instead of swapping layouts.
  // Every route mounts its own shell, so the choice is saved and restored before the
  // first paint, with transitions off for that frame: a new tab opens already closed
  // (its item highlighted in the rail) instead of popping open or animating shut.
  const [collapsed, setCollapsed] = useState(false);
  const [instant, setInstant] = useState(false);
  useLayoutEffect(() => {
    let saved = false;
    try {
      saved = localStorage.getItem(RAIL_KEY) === "1";
    } catch {
      /* storage blocked */
    }
    if (!saved) return;
    setInstant(true);
    setCollapsed(true);
    // two frames: the closed layout paints once with no transition, then motion is back on
    requestAnimationFrame(() => requestAnimationFrame(() => setInstant(false)));
  }, []);
  useEffect(() => {
    document.documentElement.toggleAttribute("data-rail", collapsed);
    return () => document.documentElement.removeAttribute("data-rail");
  }, [collapsed]);
  const setRail = (next: boolean) => {
    setCollapsed(next);
    try {
      localStorage.setItem(RAIL_KEY, next ? "1" : "0");
    } catch {
      /* storage blocked */
    }
  };
  const toggleSidebar = () => {
    // on phones this button closes the drawer instead
    if (window.matchMedia("(max-width: 760px)").matches) setNavOpen(false);
    else setRail(!collapsed);
  };

  const [leadOpen, setLeadOpen] = useState(false);
  // leads added on the Leads page this visit (no backend yet)
  const [addedLeads, setAddedLeads] = useState<Lead[]>([]);
  const [leadName, setLeadName] = useState("");
  const [toast, setToast] = useState<{ key: number; text: string } | null>(null);
  const say = (text: string) => setToast({ key: Date.now(), text });
  const createLead = (name = "") => {
    setLeadName(name);
    setLeadOpen(true);
  };

  // global search (⌘K / Ctrl+K), the record peek it opens, and Pip
  const [search, setSearch] = useState<{ open: boolean; seed: string }>({ open: false, seed: "" });
  const openSearch = (seed = "") => setSearch({ open: true, seed });
  const [peek, setPeek] = useState<CrmRecord | null>(null);
  // Pip docks beside the page; `pipAsk` carries a question to send as it opens
  const [pipOpen, setPipOpen] = useState(false);
  const [pipAsk, setPipAsk] = useState<{ text: string; key: number } | null>(null);
  const openPip = (question = "") => {
    // on the Pip tab itself the question goes straight into the page's chat
    if (active === "Pip") {
      if (question.trim()) window.dispatchEvent(new CustomEvent("arc:pip-ask", { detail: question }));
      return;
    }
    setPipOpen(true);
    if (question.trim()) setPipAsk({ text: question, key: Date.now() });
  };
  // lets page-level bits (the corner Replay button) make room for the dock
  useEffect(() => {
    document.documentElement.toggleAttribute("data-pip-open", pipOpen);
    return () => document.documentElement.removeAttribute("data-pip-open");
  }, [pipOpen]);
  const openRecord = (r: CrmRecord) => {
    rememberViewed(r);
    setPeek(r);
  };

  useEffect(() => {
    if (!interactive) return; // the blurred copy behind the review card stays inert
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearch((st) => (st.open ? { ...st, open: false } : { open: true, seed: "" }));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [interactive]);

  // ⌘↵ from search opens /dashboard?peek=type:id in a new tab
  useEffect(() => {
    const p = new URLSearchParams(window.location.search).get("peek");
    if (!p) return;
    const [type, id] = p.split(":");
    const r = findRecord(type, id);
    if (r) setPeek(r);
  }, []);

  function runAction(id: string) {
    if (id === "create-lead") return createLead();
    if (id === "explore-sample") return explore();
    if (id === "go-overview") return page === "overview" || router.push("/dashboard");
    if (id === "go-leads") return page === "leads" || router.push("/leads");
    if (id === "go-invoices") return router.push("/invoices");
    if (id.startsWith("go-")) {
      const page = id.slice(3);
      return say(`${page[0].toUpperCase()}${page.slice(1)} is coming soon`);
    }
    const names: Record<string, string> = {
      "import-contacts": "Importing contacts",
      "connect-email": "Connecting email",
      "invite-people": "Inviting people",
    };
    say(`${names[id] ?? "That"} is coming soon`);
  }

  return (
    <>
      <div className={styles.shell}>
        <button
          type="button"
          className={styles.scrim}
          data-open={navOpen || undefined}
          aria-label="Close menu"
          tabIndex={-1}
          onClick={() => setNavOpen(false)}
        />
        <aside
          className={styles.sidebar}
          data-open={navOpen || undefined}
          data-collapsed={collapsed || undefined}
          data-instant={instant || undefined}
        >
          <div className={styles.sideTop}>
            <div className={styles.brand}>
              <div
                className={styles.brandRow}
                onClick={collapsed ? () => setRail(false) : undefined}
              >
                <ArcLogo />
                <button
                  type="button"
                  className={`${styles.iconButtonSm} ${styles.sideToggle}`}
                  aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
                  aria-expanded={!collapsed}
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleSidebar();
                  }}
                >
                  <img
                    src={icon("layout-leftbar-close")}
                    alt=""
                    width={12}
                    height={12}
                  />
                </button>
              </div>
              <hr className={styles.rule} />
            </div>

            <nav className={styles.nav} aria-label="Main">
              {NAV.map((group, g) => (
                <div key={group.label} className={styles.navBlock}>
                  {g > 0 && <hr className={styles.rule} />}
                  <div className={styles.navGroup}>
                    <div className={styles.navLabelWrap}>
                      <p className={styles.navLabel}>{group.label}</p>
                    </div>
                    <ul className={styles.navList}>
                      {group.items.map((item) => {
                        const isActive = item.name === active;
                        const label = item.name;
                        return (
                          <li
                            key={item.name}
                            className={styles.navRow}
                            data-active={isActive}
                          >
                            {isActive && (
                              <span className={styles.navBar} aria-hidden />
                            )}
                            <Link
                              href={NAV_HREF[item.name] ?? "#"}
                              className={styles.navItem}
                              aria-current={isActive ? "page" : undefined}
                              title={label}
                              onClick={() => setNavOpen(false)}
                            >
                              {isActive && (
                                <img
                                  src={icon("nav-active-notch")}
                                  alt=""
                                  className={styles.navGlow}
                                />
                              )}
                              <img
                                src={item.pip ? icon(item.icon) : navIcon(item.icon, isActive)}
                                alt=""
                                className={
                                  item.pip ? styles.navPip : styles.navIcon
                                }
                              />
                              <span className={styles.navText}>
                                {label}
                              </span>
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                </div>
              ))}
            </nav>
          </div>

          <hr className={`${styles.rule} ${styles.sideSplit}`} />

          <div className={styles.sideBottom}>
            {/* not part of the sample workspace (Figma 07): it comes back when the sample is cleared */}
            {isDashboard && mode !== "sample" && (
              <>
                <div className={styles.pillWrap}>
                  <GettingStartedPill
                    ref={pillRef}
                    done={doneCount}
                    total={steps.length}
                    open={checklistOpen}
                    onClick={() => {
                      setChecklistOpen((o) => !o);
                      setNavOpen(false);
                    }}
                  />
                </div>
                <hr className={styles.rule} />
              </>
            )}
            {/* the Pip promo steps aside as soon as sample data is chosen, and returns when it's cleared */}
            {isDashboard && mode === "empty" && !promoHidden && (
            <>
            <div className={styles.promo}>
              <div className={styles.promoArt}>
                <img
                  src="/dashboard/pip-promo-photo.png"
                  alt=""
                  className={styles.promoPhoto}
                />
                <img
                  src={icon("pip-welcome-glow")}
                  alt=""
                  className={styles.promoPip}
                />
                <button
                  type="button"
                  className={`${styles.iconButtonSm} ${styles.promoClose}`}
                  aria-label="Hide Pip card"
                  onClick={hidePromo}
                >
                  <img src={icon("fault")} alt="" width={12} height={12} />
                </button>
              </div>
              <div className={styles.promoBody}>
                <div className={styles.promoText}>
                  <p className={styles.promoTitle}>Meet Pip AI</p>
                  <p className={styles.promoCopy}>
                    Get quick answers, spot opportunities, and take action.
                  </p>
                </div>
                <button type="button" className={styles.promoButton} onClick={() => openPip()}>
                  Chat with Pip
                </button>
              </div>
            </div>
            <hr className={styles.rule} />
            </>
            )}
            <div className={styles.meWrap}>
              <button
                type="button"
                className={styles.me}
                aria-label={`${name}, ${role}`}
              >
                <span className={styles.meLeft}>
                  {draft.photo ? (
                    <img src={draft.photo} alt="" className={styles.meAvatar} />
                  ) : (
                    <span className={styles.meAvatar} data-initials>
                      {initials(name)}
                    </span>
                  )}
                  <span className={styles.meText}>
                    <span className={styles.meName}>{name}</span>
                    <span className={styles.meRole}>{role}</span>
                  </span>
                </span>
                <img src={icon("down-regular")} alt="" width={14} height={14} />
              </button>
            </div>
          </div>
        </aside>

        <div className={styles.main}>
          <header className={styles.topBar}>
            {/* phones only: the menu opens the drawer, and the page's name stands in for the sidebar */}
            <div className={styles.mobileLead}>
              <button
                type="button"
                className={styles.iconButton}
                aria-label="Open menu"
                aria-expanded={navOpen}
                onClick={() => setNavOpen(true)}
              >
                <img src={icon("menu-line")} alt="" width={14} height={14} />
              </button>
              <span className={styles.mobileTitle}>{active}</span>
            </div>
            <button
              type="button"
              className={styles.search}
              onClick={() => openSearch()}
              aria-label="Search leads, companies, deals, contacts and invoices"
              aria-keyshortcuts="Meta+K Control+K"
            >
              <img src={icon("search-2")} alt="" width={14} height={14} />
              <span className={styles.searchText}>Search leads, companies, deals…</span>
              <kbd className={styles.searchKbd}>⌘K</kbd>
            </button>
            <div className={styles.topActions}>
              {isDashboard && mode !== "sample" && (
              <button type="button" className={styles.trial}>
                <img
                  src="/onboarding/dot-pending.svg"
                  alt=""
                  width={6}
                  height={6}
                />
                <span className={styles.trialText}>Trial · 14 days left</span>
                <span className={styles.trialCta}>Upgrade</span>
              </button>
              )}
              {(isDashboard
                ? [
                    ["user-add-2", "Invite people"],
                    ["sun", "Theme"],
                    ["question", "Help"],
                    ["settings-5", "Settings"],
                  ]
                : [
                    ["settings-5", "Settings"],
                    ["question", "Help"],
                    ["sun", "Theme"],
                  ]
              ).map(([name, label], i) => (
                <div key={name} className={styles.topAction} data-keep={name === "settings-5" || undefined}>
                  {(i > 0 || (isDashboard && mode !== "sample")) && <span className={styles.vRule} aria-hidden />}
                  <button
                    type="button"
                    className={styles.iconButton}
                    aria-label={label}
                  >
                    <img src={icon(name)} alt="" width={14} height={14} />
                  </button>
                </div>
              ))}
            </div>
          </header>

          {/* the page and Pip side by side: opening Pip squeezes the page rather than covering it */}
          <div className={styles.body}>
            <div className={styles.page}>
            {page === "custom" ? (
            <ShellContext.Provider value={{ say, openPip }}>{children}</ShellContext.Provider>
          ) : page === "leads" ? (
              <LeadsContent
                added={addedLeads}
                onAddLead={() => createLead()}
                onAskPip={() => setPipOpen((o) => !o)}
                onToast={say}
              />
            ) : (
              <OverviewContent
                mode={mode}
                onExplore={explore}
                onClear={clearSample}
                onCreateLead={() => createLead()}
                onSearchAll={(q) => openSearch(q)}
              />
            )}
            </div>
            <PipDock open={pipOpen} ask={pipAsk} onClose={() => setPipOpen(false)} onToast={say} />
          </div>
        </div>

        {isDashboard && interactive && mode !== "sample" && (
          <GettingStartedPopout
            open={checklistOpen}
            onClose={() => setChecklistOpen(false)}
            steps={steps}
            anchor={pillRef}
            onAction={(id) => (id === "lead" ? createLead() : id === "pip" ? openPip() : undefined)}
          />
        )}
      </div>

      {/* outside the shell, so its input and button resets don't reach the modal */}
      <CreateLeadModal
        open={leadOpen}
        initialName={leadName}
        onClose={() => setLeadOpen(false)}
        onCreate={(lead) => {
          say(`${lead.name} added to your pipeline`);
          if (page === "leads") setAddedLeads((list) => [newLeadToLead(lead), ...list]);
        }}
      />
      <GlobalSearch
        open={search.open}
        initialQuery={search.seed}
        sample={mode === "sample"}
        loading={mode === "loading"}
        onClose={() => setSearch((st) => ({ ...st, open: false }))}
        onOpenRecord={openRecord}
        onAction={runAction}
        onAskPip={(q) => {
          setPeek(null);
          openPip(q);
        }}
        onCreateLead={(q) => createLead(q)}
      />
      <RecordPeek record={peek} onClose={() => setPeek(null)} />
      <Toast showKey={toast?.key ?? null}>{toast?.text}</Toast>
    </>
  );
}

const PROGRESS_FOR: Record<string, number> = { New: 0, Contacted: 20, Qualified: 40, Negotiation: 70, Won: 100, Lost: 0 };

function newLeadToLead(n: NewLead): Lead {
  const now = new Date();
  return {
    id: `new-${now.getTime()}`,
    name: n.name,
    company: n.company || "—",
    status: n.status,
    progress: PROGRESS_FOR[n.status] ?? 0,
    source: n.source || "—",
    value: parseMoney(n.value),
    next: n.next || "—",
    createdAt: new Date(now.getFullYear(), now.getMonth(), now.getDate()),
    nextDue: new Date(now.getFullYear(), now.getMonth(), now.getDate() + 7),
  };
}
