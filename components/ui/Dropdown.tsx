"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import f from "@/components/onboarding/form.module.css";
import styles from "./Dropdown.module.css";

// kept in step with .menu max-height in Dropdown.module.css
const MENU_MAX_HEIGHT = 170;

type Props = {
  /** id for the trigger button, so a <label htmlFor> points at it */
  id: string;
  value: string;
  options: readonly string[];
  onChange: (value: string) => void;
  placeholder: string;
  /** small grey heading at the top of the menu, as in the Figma dropdowns */
  sectionLabel?: string;
  /**
   * field: a full-width form control (default)
   * inline: bare grey text + chevron, for sitting inside another input
   * chip: a small filled pill, for rows in a list
   * custom: the caller styles the trigger (triggerClassName) and draws each option (renderOption)
   */
  variant?: "field" | "inline" | "chip" | "custom";
  triggerClassName?: string;
  /** draws an option (and the chosen value in a custom trigger), e.g. with its icon or status chip */
  renderOption?: (value: string) => ReactNode;
  /** which edge the menu lines up with */
  align?: "left" | "right";
  /** told when the menu opens or closes, e.g. to lift the surrounding row above its neighbours */
  onOpenChange?: (open: boolean) => void;
  "aria-label"?: string;
  "aria-describedby"?: string;
};

/** Arc's custom dropdown (Figma: "Dropdown · Date range"), used in place of a native <select>. */
export function Dropdown({
  id,
  value,
  options,
  onChange,
  placeholder,
  sectionLabel,
  variant = "field",
  align = "left",
  onOpenChange,
  triggerClassName,
  renderOption,
  ...aria
}: Props) {
  const listId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [placement, setPlacement] = useState<"below" | "above">("below");

  useEffect(() => onOpenChange?.(open), [open, onOpenChange]);

  // keep an unknown saved value selectable instead of silently dropping it
  const items = value && !options.includes(value) ? [value, ...options] : options;

  function openMenu() {
    // open upward when the menu would run off the bottom of the window and there's more room above
    const rect = rootRef.current?.getBoundingClientRect();
    if (rect) {
      const below = window.innerHeight - rect.bottom;
      setPlacement(below < MENU_MAX_HEIGHT && rect.top > below ? "above" : "below");
    }
    setActive(Math.max(0, items.indexOf(value)));
    setOpen(true);
  }

  function close(refocus = true) {
    setOpen(false);
    if (refocus) triggerRef.current?.focus();
  }

  function pick(i: number) {
    onChange(items[i]);
    close();
  }

  useEffect(() => {
    if (!open) return;
    listRef.current?.focus();
    const onPointer = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) close(false);
    };
    document.addEventListener("pointerdown", onPointer);
    return () => document.removeEventListener("pointerdown", onPointer);
  }, [open]);

  useEffect(() => {
    if (open) document.getElementById(`${listId}-${active}`)?.scrollIntoView({ block: "nearest" });
  }, [open, active, listId]);

  function onTriggerKey(e: KeyboardEvent) {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      openMenu();
    }
  }

  function onListKey(e: KeyboardEvent) {
    const last = items.length - 1;
    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        setActive((i) => Math.min(last, i + 1));
        break;
      case "ArrowUp":
        e.preventDefault();
        setActive((i) => Math.max(0, i - 1));
        break;
      case "Home":
        e.preventDefault();
        setActive(0);
        break;
      case "End":
        e.preventDefault();
        setActive(last);
        break;
      case "Enter":
      case " ":
        e.preventDefault();
        pick(active);
        break;
      case "Escape":
        e.preventDefault();
        close();
        break;
      case "Tab":
        close(false);
        break;
      default:
        // type a letter to jump to the next option starting with it
        if (e.key.length === 1) {
          const k = e.key.toLowerCase();
          const next = items.findIndex((o, i) => i > active && o.toLowerCase().startsWith(k));
          const found = next >= 0 ? next : items.findIndex((o) => o.toLowerCase().startsWith(k));
          if (found >= 0) setActive(found);
        }
    }
  }

  const triggerProps = {
    ref: triggerRef,
    id,
    type: "button" as const,
    "data-empty": !value,
    "aria-haspopup": "listbox" as const,
    "aria-expanded": open,
    "aria-controls": listId,
    onClick: () => (open ? close() : openMenu()),
    onKeyDown: onTriggerKey,
    ...aria,
  };

  return (
    <div ref={rootRef} className={styles.root} data-variant={variant}>
      {variant === "field" ? (
        <div className={f.control} data-open={open}>
          <button {...triggerProps} className={styles.trigger}>
            {value || placeholder}
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/onboarding/chevron.svg" alt="" className={f.chevron} data-open={open} />
        </div>
      ) : variant === "custom" ? (
        <button {...triggerProps} className={triggerClassName} data-open={open}>
          <span className={styles.customValue}>
            {value ? (renderOption?.(value) ?? value) : <span className={styles.placeholder}>{placeholder}</span>}
          </span>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/dashboard/lead/chev.svg" alt="" width={14} height={14} className={styles.customChev} />
        </button>
      ) : (
        <button {...triggerProps} className={variant === "chip" ? styles.chip : styles.inline} data-open={open}>
          {value || placeholder}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/onboarding/chevron.svg" alt="" width={8} height={4} className={styles.chev} />
        </button>
      )}

      {open && (
        <div className={styles.menu} data-placement={placement} data-align={align}>
          {sectionLabel && (
            <p className={styles.section} aria-hidden>
              {sectionLabel}
            </p>
          )}
          <ul
            ref={listRef}
            id={listId}
            role="listbox"
            tabIndex={-1}
            aria-labelledby={id}
            aria-activedescendant={`${listId}-${active}`}
            className={styles.list}
            onKeyDown={onListKey}
          >
            {items.map((option, i) => (
              <li
                key={option}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={option === value}
                data-active={i === active}
                className={styles.item}
                onPointerMove={() => setActive(i)}
                onClick={() => pick(i)}
              >
                <span className={styles.text}>{renderOption?.(option) ?? option}</span>
                {option === value && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src="/dropdown/check.svg" alt="" width={14} height={14} className={styles.check} />
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
