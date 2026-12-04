---
inclusion: fileMatch
fileMatchPattern: "app/src/ui/**,app/src/components/**,app/index.html"
---
# Final product and interaction

Imported from the "Steering: final product and interaction" section of `AGENTS.md` on `claude.cli.opus-5-5.steering`.

- Mobile-first board. Consistent card size, spacing, type and hierarchy. Score/menu, source/draft, five foundations and five tableau columns are clearly distinct. Use the required absolute positioning and calculated offsets. Keep overlapped item labels readable.
- Check 360px and 390px phones, 768px tablet and 1440px desktop. All five columns stay usable. No page overflow or clipped drop targets. Labels stay readable and long stacks stay reachable. Do not hide required controls.
- Visible selection, legal-target, invalid-move, completion and win feedback. Not color or sound alone. Touch dragging must cooperate with scrolling, and a tap must not run a drag. Respect reduced motion.
- Semantic buttons, labeled controls, visible keyboard focus, enough contrast, and a keyboard route to select and move cards. Manage modal focus. Expose score/status updates. Touch targets near 44px where layout allows.
- Start or resume Web Audio after a user gesture. Mute covers error and success sounds. Handle missing audio support. Restart and Play Again work without a reload. Quit leads to a clear non-playing state.
