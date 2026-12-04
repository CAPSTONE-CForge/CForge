// Reserved verification pool (proposal "Verification and transfer items"; SRS FR-IV-02; decision D4).
// Two Hard activities per objective are reserved as verification-eligible: Hard Tasks 2 and 3 of the release
// (HARD_SELECTION in release.ts, where the selection rules are written down). They are bank activities (not new items,
// not double-counted), never offered in ordinary practice, recommendations or reinforcement, and served by the API only
// while they count toward Independent Competency Verification (or after the student has seen them). Hard Task 1 is the
// objective's ordinary Hard practice activity. Changing the selection is a new release (RELEASE_ID in adaptive/versions.ts).
import type { ObjectiveId } from '../services/api/types'
import { HARD_SELECTION } from './release'

export const RESERVED_PER_OBJECTIVE = 2
/** Per objective, in the order they are offered: Hard Task 2, then Hard Task 3. */
export const RESERVED_VERIFICATION = Object.fromEntries(Object.entries(HARD_SELECTION).map(([o, s]) => [o, [...s.verification]])) as Record<ObjectiveId, string[]>
/** Per objective: Hard Task 1, the ordinary Hard practice activity. */
export const PRACTICE_HARD = Object.fromEntries(Object.entries(HARD_SELECTION).map(([o, s]) => [o, s.practice])) as Record<ObjectiveId, string>
export const RESERVED_IDS = new Set(Object.values(RESERVED_VERIFICATION).flat())
