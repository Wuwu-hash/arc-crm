"use client";

import { useEffect, useState } from "react";
import styles from "./SaveForLater.module.css";

/** Saves progress and confirms with a small toast. Wire `onSave` to the API later. */
export function SaveForLater() {
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!saved) return;
    const t = setTimeout(() => setSaved(false), 3200);
    return () => clearTimeout(t);
  }, [saved]);

  return (
    <>
      <button type="button" className={styles.link} onClick={() => setSaved(true)}>
        Save &amp; finish later
      </button>
      <div className={styles.toast} data-show={saved} role="status" aria-live="polite">
        {saved ? "Saved. We'll pick up right here next time." : ""}
      </div>
    </>
  );
}
