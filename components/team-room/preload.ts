// Warm the 3D team room before step 02 asks for it: fetch its code (three.js) and its models while the
// splash and step 01 are on screen, so the room appears straight away instead of after a cold download.
// The model fetches land in the browser cache, where the room's GLTFLoader picks them up.

const MODELS = [
  "single-table", "round-table", "long-table", "boardroom-table", "platform", "name-stand", "plant", "chair",
  "person-blue", "person-coral", "person-cobalt", "person-yellow", "person-purple", "person-navy",
];

let started = false;

export function preloadTeamRoom(modelsUrl = "/models/arc-room/") {
  if (started || typeof window === "undefined") return;
  started = true;
  const go = () => {
    void import("./TeamRoom");
    for (const name of MODELS) fetch(`${modelsUrl}${name}.glb`).catch(() => {});
  };
  // after the page's own work, so it never competes with what's on screen
  if ("requestIdleCallback" in window) window.requestIdleCallback(go, { timeout: 1500 });
  else setTimeout(go, 600);
}
