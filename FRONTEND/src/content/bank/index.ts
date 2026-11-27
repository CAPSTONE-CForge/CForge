import type { Activity } from '../dsl'
import { FUNCTIONS_BANK } from './functions'
import { POINTERS_BANK } from './pointers'
import { PARAMS_BANK } from './params'
import type { SOId } from '../objectives'

export const ACTIVITIES: Activity[] = [...FUNCTIONS_BANK, ...POINTERS_BANK, ...PARAMS_BANK]
export const ACT = Object.fromEntries(ACTIVITIES.map((a) => [a.id, a])) as Record<string, Activity>
export const BY_SO = ACTIVITIES.reduce((m, a) => { (m[a.so] ||= []).push(a); return m }, {} as Record<SOId, Activity[]>)
