// Exports CForge content for the backend team.
//   npm run export:content            → export/catalog.public.json   (exactly what GET /content/catalog returns)
//                                        export/activities.public.json (GET /content/activities/{id} for every id)
//                                        export/content.server.json  (SERVER ONLY: reference solutions, hidden tests,
//                                                                     concept-check patterns, item answers)
// Never serve content.server.json to browsers. Output is git-ignored.
import { mkdirSync, writeFileSync } from 'node:fs'
import { ACTIVITIES } from '../src/content/bank/index'
import { ITEMS } from '../src/content/items'
import { CONTENT_VERSION, buildCatalog, toActivityDTO } from '../src/content/catalog'
import { CHALLENGES } from '../src/content/challenges'

const out = new URL('../export/', import.meta.url)
mkdirSync(out, { recursive: true })
const catalog = buildCatalog()
writeFileSync(new URL('catalog.public.json', out), JSON.stringify(catalog, null, 2))
writeFileSync(new URL('activities.public.json', out), JSON.stringify([...ACTIVITIES, ...CHALLENGES].map(toActivityDTO), null, 2))
writeFileSync(
  new URL('content.server.json', out),
  JSON.stringify({ version: CONTENT_VERSION, warning: 'SERVER ONLY — contains reference solutions and answers.', activities: ACTIVITIES, challenges: CHALLENGES, items: ITEMS }, null, 2),
)
console.log(`Exported content ${CONTENT_VERSION}: ${catalog.activities.length} activities, ${catalog.items.length} items, ${catalog.subSkills.length} sub-skills → ${out.pathname}`)
