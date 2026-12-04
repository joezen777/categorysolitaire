---
inclusion: always
---
# Validation and completion

Imported from the "Steering: validation and completion" section of `AGENTS.md` on `claude.cli.opus-5-5.steering`.

- After each commit, run focused checks before relying on the change. Test first: deck conservation and uniqueness, 4/5/6/7/8 deal, source recycling, legal and illegal moves, group movement, reveal, category clearing, scoring once, victory.
- Check that drag and tap give the same result. Check restart, quit and mute. Check the mobile board in a browser. Run a production build and the integration checks. Do not count tests that only repeat the implementation.
- Fix failures in new commits. Keep the chronology. Never declare done with known console errors, dead controls, invented check results or placeholders. Report environment limits and remaining defects.
