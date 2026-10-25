import styles from "./ArcLogo.module.css";

type Props = {
  /** "lg" is the splash-screen lockup: 32px mark, 19px wordmark. */
  size?: "sm" | "lg";
  /** Plays the entrance: the mark pops in, then the wordmark slides out from behind it. */
  enter?: boolean;
};

export function ArcLogo({ size = "sm", enter = false }: Props) {
  const className = [styles.logo, size === "lg" && styles.lg, enter && styles.enter].filter(Boolean).join(" ");
  return (
    <div className={className}>
      <span className={styles.mark} aria-hidden>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/onboarding/arc-logo-fill.png" alt="" className={styles.art} />
      </span>
      <span className={styles.word}>Arc</span>
    </div>
  );
}
