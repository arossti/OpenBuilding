// top-floor.mjs
// The top floor: the floor area whose inside area is OBJECTIVE's ceiling, S11
// Roof d_85 (roadmap §4 V4-7, ruled 2026-12-03; Andy: "Top floor's inside area
// is the way to do ceilings"). Shared by Take Off, Eh!'s summary table, which
// shows and moves the flag, and OBJECTIVE's import, which writes d_85 from it.
//
// A floor polygon carries `top_floor: true` once the user picks it. Until one
// does, the default is the floor on the last floor sheet (the highest page
// number with one); on that sheet, the largest. Garage floors never count.

export const FLOOR_COMPONENTS = ["slab_foundation", "slab_above_grade"];

function shoelace(v) {
  let a = 0;
  for (let i = 0; i < v.length; i++) {
    const j = (i + 1) % v.length;
    a += v[i].x * v[j].y - v[j].x * v[i].y;
  }
  return Math.abs(a) / 2;
}

export function isFloor(p) {
  return !!p && p.closed !== false && FLOOR_COMPONENTS.includes(p.component) && p.scope !== "garage";
}

// { pageNum, polyIdx, polygon, sheetId, areaM2 (null without a scale), explicit } or null.
export function topFloor(projectJson) {
  const floors = [];
  for (const page of (projectJson && projectJson.pages) || []) {
    (page.polygons || []).forEach((p, polyIdx) => {
      if (!isFloor(p) || !p.vertices || p.vertices.length < 3) return;
      const upm = page.calibration && page.calibration.pdfUnitsPerMetre;
      floors.push({
        pageNum: page.pageNum,
        polyIdx,
        polygon: p,
        sheetId: page.sheetId || null,
        areaM2: upm ? shoelace(p.vertices) / (upm * upm) : null,
        explicit: p.top_floor === true
      });
    });
  }
  if (!floors.length) return null;
  const picked = floors.find((f) => f.explicit);
  if (picked) return picked;
  const last = Math.max(...floors.map((f) => f.pageNum));
  return floors.filter((f) => f.pageNum === last).sort((a, b) => (b.areaM2 || 0) - (a.areaM2 || 0))[0];
}
