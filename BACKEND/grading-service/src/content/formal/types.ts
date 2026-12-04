// Formal Assessment Mode content model (SRS FR-FAM-04, FR-FAM-05, FR-FAM-13; Proposal "Assessment equivalence and
// conditions"). Server-only: forms contain reference solutions and hidden tests, so the app never imports this folder.
import type { Activity } from '../dsl'
import type { SOId } from '../objectives'

/** FR-FAM-05: each objective is assessed through a graded set of task types. */
export type FormalTaskType = 'tracing' | 'repair' | 'completion' | 'construction'

/**
 * fixture:   technical test content written by the developers. NEVER a research instrument; refused unless the grading
 *            service runs with CFORGE_ALLOW_FIXTURE_FORMS=true (tests only).
 * draft:     instructor content not yet validated (form equivalence, rubrics, pilot) — refused for sessions.
 * validated: approved by the instructors and the adviser for formal evaluation (approval recorded in `validation`).
 */
export type FormalFormStatus = 'fixture' | 'draft' | 'validated'

export type FormalTask = {
  id: string
  objective: SOId
  taskType: FormalTaskType
  /** Integrated task (combines objectives) and near-transfer task (FR-FAM-05). */
  integrated: boolean
  transfer: 'near' | null
  /** The task, graded by the same evaluation engine as practice (FR-FAM-01). */
  activity: Activity
}

export type FormalForm = {
  /** 'A' or 'B' for the research forms; fixtures use their own ids. */
  id: string
  title: string
  version: string
  status: FormalFormStatus
  /** Who approved the form and when (required for status 'validated'). */
  validation?: { approvedBy: string; approvedOn: string; note?: string }
  /** Whether the student sees test pass/fail after a submission. Default false: only compiler and runtime messages
   *  (FR-FAM-06, FR-FAM-09); the final choice is part of the formal procedure awaiting validation. */
  showTestResults?: boolean
  tasks: FormalTask[]
}
