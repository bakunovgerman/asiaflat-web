---
description: Refresh the OpenAPI snapshot from ../fazwaz-backend and regenerate types
---

Update the contract and types: run `npm run sync:api` (copies `../fazwaz-backend/openapi.yaml` to `openapi/fazwaz-api.yaml` and runs `npm run gen:api`), then `npm run typecheck`. If type errors appear outside `src/lib/api/*`, do not fix them silently — list the files and the essence of the errors. Describe contract changes in the report. Do not commit.
