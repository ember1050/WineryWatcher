/** A member a shared winery's work can be assigned to. */
export interface Member {
  userId: string
  displayName: string
}

/** Minutes as typed: none when empty, a whole number, or why it isn't one. */
export function parseMinutes(value: string, invalid = 'Estimated time must be a whole number of minutes.') {
  if (!value.trim()) return { minutes: undefined }
  const minutes = Number(value)
  if (!Number.isFinite(minutes) || minutes < 0 || !Number.isInteger(minutes)) {
    return { error: invalid }
  }
  return { minutes }
}
