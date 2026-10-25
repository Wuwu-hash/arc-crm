# Paste this into Claude Code (from your Arc project folder)

I've added a 3D "team room" for onboarding step 02 (Your firm) in the folder `arc-team-room/`. Please wire it in:

1. Install three.js at exactly this version: `npm i three@0.160.0`.
2. Copy `arc-team-room/models/` (14 .glb files) into the public/static folder so they're served at `/models/arc-room/` (for Next.js or Vite: `public/models/arc-room/`).
3. Copy `team-room.js` (and `TeamRoom.jsx` if this is React) into the components folder.
4. On the step 02 "Your firm" screen, put the room in the right-hand preview panel so it fills the panel (transparent background, sits on the panel's #121212).
   - React: `<TeamRoom firmName={firmName} tier={tierIndex} seated={1} className="h-full w-full" />`
   - Not React: `const room = createTeamRoom(panelEl, { modelsUrl: '/models/arc-room/' })`, then call `room.setFirmName(value)` on every input event of the Firm name field and `room.setTier(i)` when a team size chip is picked. Call `room.destroy()` when leaving the screen.
5. Map the team size chips to tiers: Just me = 0, 2–5 = 1, 6–15 = 2, 16+ = 3. Default to the chip that's selected (2–5 = 1).
6. Wire the Firm name input to `firmName` on every keystroke (no debounce). An empty name shows "Your firm" in grey on the stand. That's intended.
7. Keep `seated={1}` on step 02: only the user sits; the other chairs are empty. On step 04 (Invite team), reuse the same component and set `seated` to 1 + number of accepted invites.
8. Next.js: the component touches `window`, so load it client-only: `const TeamRoom = dynamic(() => import('./TeamRoom'), { ssr: false })`.
9. Under the room, show the small grey label "Room for {chip label}" (12px, #7f7f7f), as in the Figma frame.

Behaviour that's already built in, so don't re-implement it:
- Picking a bigger size: floor and table reshape first (~0.6s), then empty chairs pull up one by one. Smaller sizes play it backwards. Rapid clicking is safe (springs, interruptible).
- Drag to turn the room (sideways spins, up/down tilts slightly, no zoom). It settles back to the default view ~3s after letting go. Arrow keys work when focused. Vertical swipes on touch still scroll the page.
- Respects prefers-reduced-motion (instant changes).
- Fits any panel shape, including tall ones.

Test with `arc-team-room/demo.html` if needed (serve the folder, e.g. `npx serve arc-team-room`).
