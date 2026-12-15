// Keep index records and user state independent of the current storage assignments.
// SQLite's JSON table function avoids a parameter per directory.
export function assignedLocations(ids: Iterable<string>) {
  return JSON.stringify([...new Set(ids)])
}

export const assignedLocationSql = 'location_id IN (SELECT value FROM json_each(@assignedLocations))'
