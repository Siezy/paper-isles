// Vehicles: the paper car (land) and the paper boat (water). Each waits at its mooring
// until the player presses E beside it; E again steps out. Speed per terrain is handled by
// the player's TERRAIN_MULT via the current mode.

export function makeVehicles(defs) {
  return defs.map((d) => ({ ...d, riding: false }));
}
