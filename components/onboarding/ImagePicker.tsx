"use client";

import { useId, useRef, useState, type ChangeEvent } from "react";
import f from "@/components/onboarding/form.module.css";
import styles from "./ImagePicker.module.css";

const MIN_SIDE = 200;
const MAX_BYTES = 5 * 1024 * 1024;
const TYPES = ["image/png", "image/jpeg"];

type Props = {
  /** "Profile photo", "Firm logo"… */
  label: string;
  uploadLabel: string;
  /** shown under the buttons when there's no error */
  hint: string;
  /** circle for people, rounded square for firms */
  shape: "circle" | "square";
  /** initials come from this name while there's no image */
  name: string;
  value: string | null;
  onChange: (url: string | null) => void;
};

function initials(name: string) {
  const parts = name.split(/\s+/).filter(Boolean);
  if (!parts.length) return "";
  const first = parts[0][0];
  const last = parts.length > 1 ? parts[parts.length - 1][0] : "";
  return (first + last).toUpperCase();
}

function readSize(url: string) {
  return new Promise<{ w: number; h: number }>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight });
    img.onerror = reject;
    img.src = url;
  });
}

/** Optional image upload with an initials fallback: profile photos and firm logos. */
export function ImagePicker({ label: groupLabel, uploadLabel, hint, shape, name, value, onChange }: Props) {
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const objectUrl = useRef<string | null>(null);

  async function onFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ""; // so picking the same file again still fires
    if (!file) return;

    if (!TYPES.includes(file.type)) return setError("That file type won't work. Use a PNG or JPG.");
    if (file.size > MAX_BYTES) return setError("That photo is over 5MB. Try a smaller one.");

    const url = URL.createObjectURL(file);
    try {
      const { w, h } = await readSize(url);
      if (w < MIN_SIDE || h < MIN_SIDE) {
        URL.revokeObjectURL(url);
        return setError(`That photo is ${w}×${h}px. It needs to be at least 200×200px.`);
      }
    } catch {
      URL.revokeObjectURL(url);
      return setError("We couldn't read that photo. Try another one.");
    }

    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    objectUrl.current = url;
    setError(null);
    onChange(url);
  }

  function remove() {
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    objectUrl.current = null;
    setError(null);
    onChange(null);
    inputRef.current?.focus();
  }

  const label = initials(name);

  return (
    <div className={styles.group} role="group" aria-labelledby={`${id}-label`}>
      <span id={`${id}-label`} className={f.label}>
        {groupLabel}
        <span className={f.optional}> (optional)</span>
      </span>

      <div className={styles.row}>
        <div className={styles.avatar} data-shape={shape} data-empty={!value} data-initials={!value && !!label}>
          {value ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={value} alt={`Your ${groupLabel.toLowerCase()}`} />
          ) : label ? (
            <span aria-hidden>{label}</span>
          ) : (
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden>
              <circle cx="12" cy="8.5" r="3.5" stroke="currentColor" strokeWidth="1.5" />
              <path d="M5 19.5c1.4-3 4-4.5 7-4.5s5.6 1.5 7 4.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          )}
        </div>

        <div className={styles.meta}>
          <div className={styles.actions}>
            <button
              type="button"
              className={f.secondary}
              onClick={() => inputRef.current?.click()}
              aria-describedby={`${id}-hint`}
            >
              {uploadLabel}
            </button>
            {value && (
              <button type="button" className={f.ghost} onClick={remove}>
                Remove
              </button>
            )}
          </div>
          {error ? (
            <p id={`${id}-hint`} className={f.error} role="alert">
              {error}
            </p>
          ) : (
            <p id={`${id}-hint`} className={f.hint}>
              {hint}
            </p>
          )}
        </div>
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg"
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={onFile}
      />
    </div>
  );
}
