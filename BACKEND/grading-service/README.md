# Internal grading service

Content, interpreter, adaptive model, DTOs and tutor rules are copied unchanged from CARCUEVA_BRANCH commit `d70acfa9eb7e17a29b992380a44c50ab9eb30d64`. The copied package manifest and lockfile retain the upstream dependency versions. Never serve this directory or its reference answers as static web assets. Run `npm ci`, set `CFORGE_GRADING_SECRET` to a random secret of at least 32 characters, then run `npx tsx src/server-main.ts` (Node >=22.12). The service listens only on 127.0.0.1:8081. Spring Boot calls it with the same secret.
