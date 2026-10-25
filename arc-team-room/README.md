# Arc team room

- `team-room.js`: the scene (framework-free ES module). API: `createTeamRoom(el, opts)` → `setFirmName`, `setTier`, `setSeated`, `destroy`.
- `TeamRoom.jsx`: React wrapper.
- `models/`: 14 compressed Rodin models (~3.5MB total). Serve at `/models/arc-room/`.
- `demo.html`: plain test page (serve this folder and open it).
- `CLAUDE-CODE-PROMPT.md`: paste into Claude Code to wire it into step 02.

Options: `modelsUrl`, `firmName`, `tier`, `seated`, `interactive` (default true), `background` (null = transparent), `fontFamily`, `accent`, `onReady`.
