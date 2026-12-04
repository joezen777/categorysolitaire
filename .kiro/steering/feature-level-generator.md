---
inclusion: manual
---
# Feature: level generator (per game)

Each game owns its generator in `app/src/levels/`. Shared contract only:
- `generate(seed, difficulty) -> Level`, pure and deterministic for a seed.
- Every level must be solvable. Include a solver or a construct-by-reverse-play proof, and a test over many seeds.
- Level data is serializable JSON so levels can be stored or swapped.
