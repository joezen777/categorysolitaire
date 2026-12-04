---
inclusion: manual
---
# Feature: image generation MCP (shared, one server for all games)

- One MCP server creates images for every game. Games never embed generation code or keys.
- Add the server with `request_server`; do not edit MCP config files by hand.
- Output goes to `app/public/generated/<game>/` as committed static files with a source prompt noted in `app/README.md`. The deployed app makes no runtime generation calls.
- Keys live in env or secrets, never in the repo.
