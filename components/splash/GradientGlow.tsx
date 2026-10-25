import styles from "./GradientGlow.module.css";

// The three blurred blobs from the Figma "Gradient glow" group. Each blob is its own
// <svg> sharing one viewBox, so it can drift on its own loop while the browser keeps
// the blur rasterised and only moves the layer.
const VIEW_BOX = "0 0 1518.4 897.76";

const blobs = [
  {
    name: "blue",
    filter: { x: 0, y: 156.96, width: 1172.8, height: 710.08 },
    ellipse: { cx: 586.4, cy: 512, rx: 446.4, ry: 215.04, fill: "#5983F6", opacity: 0.38 },
  },
  {
    name: "violet",
    filter: { x: 518.4, y: 208.16, width: 1000, height: 648.64 },
    ellipse: { cx: 1018.4, cy: 532.48, rx: 360, ry: 184.32, fill: "#7C5CF6", opacity: 0.28 },
  },
  {
    name: "mint",
    filter: { x: 374.4, y: 331.04, width: 913.6, height: 566.72 },
    ellipse: { cx: 831.2, cy: 614.4, rx: 316.8, ry: 143.36, fill: "#4FD8A2", opacity: 0.18 },
  },
] as const;

export function GradientGlow() {
  return (
    <div className={styles.glow} aria-hidden>
      <div className={styles.canvas}>
        {blobs.map(({ name, filter, ellipse }) => (
          <svg
            key={name}
            className={`${styles.blob} ${styles[name]}`}
            viewBox={VIEW_BOX}
            preserveAspectRatio="none"
            fill="none"
          >
            <defs>
              <filter
                id={`glow-${name}`}
                {...filter}
                filterUnits="userSpaceOnUse"
                colorInterpolationFilters="sRGB"
              >
                <feGaussianBlur stdDeviation="70" />
              </filter>
            </defs>
            <ellipse
              cx={ellipse.cx}
              cy={ellipse.cy}
              rx={ellipse.rx}
              ry={ellipse.ry}
              fill={ellipse.fill}
              fillOpacity={ellipse.opacity}
              filter={`url(#glow-${name})`}
            />
          </svg>
        ))}
      </div>
    </div>
  );
}
