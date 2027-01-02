# Aprincar Curriculum — BNCC

Optional curriculum crosswalk. This repository does **not** redefine Aprincar skills and does not prove school mastery. The published crosswalk uses explicit `partial`, `supports` or `prerequisite` relations; direct equivalence remains blocked pending independent review.

The initial crosswalk is intentionally conservative and must be expanded only after pedagogical review. Source reference: Base Nacional Comum Curricular, MEC — https://basenacionalcomum.mec.gov.br/

Validation and the Skill → mapping → BNCC boundary are described in `docs/README.md`.

## Referential integrity

`mappings.json` is validated against two versioned local catalogs: `schemas/skill-ids.json` (the Aprincar V1 Skill Graph snapshot) and `references/bncc-v1.json` (only the BNCC references used by this conservative V1 crosswalk). Unknown Skill IDs or BNCC codes, duplicate relations, missing catalog stage or grade, missing explanatory notes and confidence fields are rejected. Direct relations are blocked pending independent review; adding a review-shaped object alone cannot satisfy this gate.

The BNCC catalog stores identifiers and structural metadata only; it does not reproduce BNCC text and does not imply that an Aprincar skill, game or progress state is equivalent to school assessment or complete mastery of a BNCC objective.

The local Skill ID snapshot is checked against the platform Skill Graph by `packages/core-tests/skill-graph.test.ts`. Including an ID in the snapshot does not create or approve a curriculum mapping. The current six relations are partial or supporting proposals and omit numerical confidence; each remains subject to independent pedagogical review. A future direct relation must carry explicit review metadata before the repository test accepts it.

`draft-official-review.json` inventories all skills declared by the current official games, candidate references, PDF page numbers and limitations for independent review. It is a draft and is not loaded as an approved mapping or used as evidence of learning.
