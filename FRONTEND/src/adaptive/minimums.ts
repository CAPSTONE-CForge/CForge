// Learning Analytics only: below these counts a number would mislead, so the page says "Not enough data" instead.
export const MIN_RATE = 2 // a percentage needs at least this many in its total; each side of a before/after needs as many submissions
export const BEFORE_AFTER = 3 // submissions compared on each side of a change, on the same objective
export const EARLY_LATE = 10 // the first and the last submissions compared
export const MIN_EARLY_LATE = 20 // fewer submissions in total, and the first and last 10 would overlap
