// The painted village houses of stage 4 Chitwan (public/textures/chitwan_houses_<set>.webp + src/chitwanHousesData.ts,
// drawn by src/chitwanHouses.ts), and the Chitwan Safari Lodge (chitwan_hotel.webp).
// Sources = per set two 2048 x 2048 green-screen sheets with the same 3 x 3 houses: the fronts and their right side walls
// (art/chitwan_houses/set<N>_fronts.png, set<N>_walls.png, made from art/chitwan_houses/PROMPTS.md).
//   node make_chitwan_houses.mjs <art/chitwan_houses> <public/textures> <src/chitwanHousesData.ts>   (where sharp is installed)
//
// The generator draws front and side with slightly different heights, and every house is another shape, so the places
// that have to meet were measured by hand on the sheets (all numbers below are sheet px). The script then
//  - moves the rows of the side picture so ridge, eaves, floors, plinth and ground are level with the front's,
//  - straightens gable roofs (painted narrower at the ridge) so their ridge is as long as their eaves,
//  - cuts the side's roof into a picture of its own: it lies on another plane than the wall below it,
//  - fades the painted yard out at its ends.
import sharp from 'sharp';
import { writeFileSync } from 'node:fs';
const [art, outDir, tsOut] = process.argv.slice(2);
const SIDE_X = 0.5; // the sides are squeezed a lot in the game: half that across
const PAD = 4, SOFFIT = 0.45;

// front: rows  ridge, eave (the roof's tips), under (lower edge of roof / beam), floor (upper edge of the plinth), base (its
//        lower edge), yard (last painted row); x pairs left / right: tip (eaves), top (ridge), post (outermost posts or
//        wall), wall (house wall), plinth. slabs = concrete slabs [row, row, left, right]. porch = lean-to roof in front.
// side:  near = front post (or wall), wall = where the house wall begins, far; lower = lower edge of the roof from the
//        near tip to the far tip (or poly = the roof's whole outline); tips / apex = [x, row]; rows = [side row, front row]
const SETS = [[
  { kind: 'hip', ridge: 222, eave: 372, under: 382, floor: 560, base: 588, yard: 618, tip: [30, 653], top: [115, 578], post: [75, 609], wall: [98, 585], plinth: [55, 630],
    side: { near: 105, wall: 218, far: 585, lower: [[45, 416], [120, 408], [215, 364], [590, 364], [650, 396]], tips: [[58, 408], [640, 385]], apex: [402, 200], rows: [[200, 222], [410, 374], [560, 560], [590, 588]] } },
  { kind: 'hip', ridge: 198, eave: 345, under: 354, floor: 542, base: 583, yard: 618, tip: [712, 1335], top: [810, 1243], post: [777, 1290], wall: [788, 1260], plinth: [742, 1305],
    side: { near: 795, wall: 928, far: 1273, lower: [[735, 398], [800, 392], [925, 350], [1275, 350], [1332, 364]], tips: [[745, 390], [1322, 350]], apex: [1100, 173], rows: [[173, 198], [388, 347], [548, 542], [588, 583]] } },
  { kind: 'hip', ridge: 132, eave: 223, under: 233, floor: 570, base: 593, yard: 618, tip: [1407, 2003], top: [1490, 1925], post: [1449, 1963], wall: [1478, 1930], plinth: [1433, 1980],
    side: { near: 1500, wall: 1612, far: 1942, lower: [[1440, 230], [1500, 234], [1945, 234], [2010, 230]], tips: [[1450, 222], [2000, 222]], apex: [1728, 100], rows: [[100, 132], [224, 224], [380, 380], [570, 570], [593, 593]] } },
  { kind: 'gable', ridge: 908, eave: 1070, under: 1096, base: 1262, yard: 1304, tip: [52, 635], top: [118, 570], post: [90, 595], plinth: [88, 600],
    side: { near: 187, far: 575, lower: [[120, 1094], [190, 1062], [382, 928], [575, 1057], [637, 1094]], tips: [[130, 1080], [628, 1080]], apex: [382, 893], rows: [[893, 908], [1085, 1075], [1200, 1200], [1265, 1262]] } },
  { kind: 'gable', ridge: 876, eave: 1020, under: 1034, base: 1262, yard: 1302, tip: [735, 1315], top: [800, 1268], post: [771, 1277], plinth: [765, 1282],
    side: { near: 860, far: 1255, lower: [[790, 1058], [865, 1005], [1057, 880], [1250, 1000], [1317, 1058]], tips: [[800, 1045], [1308, 1040]], apex: [1057, 855], rows: [[855, 876], [1045, 1025], [1265, 1262]] } },
  { kind: 'flat', ridge: 762, floor: 1255, base: 1277, yard: 1302, post: [1455, 1958], plinth: [1440, 1973], slabs: [[872, 911, 1413, 2000], [1059, 1094, 1422, 1990]],
    side: { near: 1517, far: 1956, erase: [[[1540, 740], [1724, 740], [1724, 832], [1540, 832]], [[1752, 740], [1932, 740], [1932, 832], [1752, 832]]], rows: [[762, 762], [873, 873], [1060, 1060], [1255, 1255], [1275, 1277]] } },
  { kind: 'gable', ridge: 1492, eave: 1598, under: 1614, floor: 1938, base: 1955, yard: 1978, tip: [60, 623], top: [118, 565], post: [72, 611], wall: [100, 583], plinth: [57, 625],
    porch: { top: 1703, eave: 1753, under: 1764, tip: [47, 637], topX: [98, 600] },
    side: { near: 94, wall: 215, far: 582, lower: [[160, 1612], [215, 1587], [398, 1506], [580, 1584], [640, 1612]], porch: [[40, 1690], [216, 1690], [216, 1728], [100, 1772], [40, 1790]], porchTip: 62, tips: [[168, 1602], [632, 1602]], apex: [398, 1478], rows: [[1478, 1492], [1602, 1602], [1710, 1703], [1768, 1756], [1938, 1938], [1955, 1955]] } },
  { kind: 'gable', ridge: 1505, eave: 1613, under: 1628, base: 1935, yard: 1974, tip: [735, 1312], top: [805, 1243], post: [778, 1268], plinth: [774, 1272],
    side: { near: 848, far: 1267, lower: [[793, 1640], [860, 1614], [1057, 1514], [1262, 1607], [1323, 1640]], tips: [[800, 1628], [1315, 1625]], apex: [1057, 1488], rows: [[1488, 1505], [1628, 1615], [1935, 1935]] } },
  { kind: 'hip', ridge: 1480, eave: 1640, under: 1652, base: 1940, yard: 1974, tip: [1408, 2000], top: [1516, 1912], post: [1470, 1947], plinth: [1455, 1960],
    side: { near: 1535, far: 1942, lower: [[1470, 1656], [2008, 1656]], tips: [[1478, 1640], [1998, 1640]], apex: [1737, 1436], rows: [[1436, 1480], [1640, 1640], [1757, 1757], [1940, 1940]] } },
], [
  { kind: 'gable', ridge: 222, eave: 365, under: 374, floor: 558, base: 588, tip: [30, 652], top: [105, 590], post: [72, 617], plinth: [43, 642],
    // (its left end is the closed one: a picture of its own)
    left: { from: [3, 0], near: 143, far: 541, lower: [[60, 402], [141, 393], [145, 363], [341, 240], [538, 363], [542, 393], [620, 402]], tips: [[70, 375], [611, 375]], apex: [341, 180], rows: [[180, 222], [375, 367], [500, 500], [560, 558], [590, 588]] },
    side: { near: 218, far: 565, lower: [[100, 392], [215, 318], [388, 232], [560, 318], [630, 392]], tips: [[110, 370], [622, 370]], apex: [395, 202], rows: [[202, 222], [370, 367], [565, 558], [595, 588]] } },
  { kind: 'hip', ridge: 140, eave: 310, under: 322, floor: 540, base: 595, tip: [712, 1335], top: [824, 1225], post: [761, 1287], plinth: [727, 1322],
    side: { near: 872, far: 1250, lower: [[812, 330], [1308, 330]], tips: [[822, 312], [1298, 312]], apex: [1060, 122], rows: [[122, 140], [314, 314], [545, 540], [597, 595]] } },
  { kind: 'gable', ridge: 205, eave: 330, under: 344, base: 590, yard: 616, tip: [1408, 2005], top: [1462, 1935], post: [1448, 1965], plinth: [1446, 1978],
    // (the left end is the old mud house: it gets the side wall of the ruined one of set 1)
    left: { from: [0, 4], near: 860, far: 1255, lower: [[790, 1058], [865, 1005], [1057, 880], [1250, 1000], [1317, 1058]], tips: [[800, 1045], [1308, 1040]], apex: [1057, 855], rows: [[855, 205], [1045, 335], [1265, 590], [1300, 616]] },
    side: { near: 1614, far: 1937, poly: [[1626, 352], [1640, 326], [1793, 180], [1992, 336], [1985, 350], [1945, 340], [1793, 212], [1650, 346]], tips: [[1632, 345], [1985, 340]], apex: [1793, 188], rows: [[188, 205], [342, 334], [600, 590]] } },
  { kind: 'hip', ridge: 792, eave: 920, under: 932, floor: 1255, base: 1288, tip: [40, 643], top: [136, 562], post: [82, 602], wall: [110, 573], plinth: [62, 622],
    side: { near: 140, wall: 250, far: 562, lower: [[85, 944], [623, 944]], tips: [[95, 930], [613, 930]], apex: [355, 745], rows: [[745, 792], [930, 922], [1070, 1070], [1255, 1255], [1290, 1288]] } },
  { kind: 'gable', ridge: 895, eave: 1008, under: 1021, floor: 1252, base: 1282, tip: [735, 1305], top: [812, 1232], post: [777, 1267], plinth: [745, 1312],
    side: { near: 885, far: 1268, lower: [[833, 1024], [885, 994], [1075, 910], [1265, 994], [1320, 1024]], tips: [[840, 1010], [1312, 1010]], apex: [1075, 883], erase: [[[955, 815], [1050, 815], [1050, 885], [1036, 898], [955, 935]]], rows: [[883, 895], [1012, 1010], [1255, 1252], [1290, 1282]] } },
  { kind: 'gable', ridge: 868, eave: 1030, under: 1044, base: 1278, yard: 1306, tip: [1410, 2002], top: [1462, 1948], post: [1455, 1965], plinth: [1450, 1970],
    side: { near: 1597, far: 1938, poly: [[1548, 1046], [1598, 982], [1765, 830], [1995, 1040], [1985, 1056], [1940, 1024], [1765, 882], [1610, 1004], [1566, 1050]], tips: [[1555, 1038], [1985, 1040]], apex: [1765, 840], rows: [[840, 868], [1035, 1030], [1290, 1278]] } },
  { kind: 'flat', ridge: 1436, floor: 1950, base: 1970, post: [110, 583], plinth: [75, 620], slabs: [[1579, 1601, 83, 611]],
    // (the picture is an edited front with two doors on its left: the side begins to the right of them)
    side: { from: [4, 0], near: 266, far: 581, rows: [[167, 1531], [213, 1579], [227, 1601], [393, 1758], [407, 1771], [586, 1950], [604, 1970]] } },
  { kind: 'gable', ridge: 1588, eave: 1705, under: 1737, floor: 1925, base: 1965, tip: [710, 1340], top: [805, 1247], post: [750, 1297], wall: [788, 1257], plinth: [730, 1320],
    side: { near: 783, wall: 943, far: 1292, lower: [[730, 1726], [783, 1722], [1062, 1600], [1290, 1700], [1350, 1726]], tips: [[738, 1708], [1343, 1700]], apex: [1062, 1557], erase: [[[848, 1738], [941, 1738], [941, 1805], [922, 1840], [848, 1840]]], rows: [[1557, 1588], [1710, 1710], [1925, 1925], [1965, 1965]] } },
  { kind: 'gable', ridge: 1613, eave: 1755, under: 1774, floor: 1925, base: 1960, tip: [1445, 1975], top: [1495, 1925], post: [1498, 1925], plinth: [1455, 1965],
    side: { near: 1550, far: 1885, lower: [[1495, 1778], [1552, 1744], [1717, 1637], [1882, 1744], [1942, 1778]], tips: [[1502, 1760], [1933, 1760]], apex: [1717, 1608], rows: [[1608, 1613], [1760, 1757], [1925, 1925], [1965, 1960]] } },
], [
  // the lodge (hotel_front.jpeg 2688 px, hotel_side.jpeg 1728 px wide): its ends are the two low wings, so only the roofs
  // of the wings run back (wing = where they start), the taller middle part stays as painted; of the side picture only
  // the thatch above the eaves is used, the tower and the water tank behind it belong to the middle part
  { kind: 'hip', ridge: 540, eave: 733, under: 750, floor: 1266, base: 1332, yard: 1428, noFade: true, tip: [66, 2622], top: [290, 2394], post: [139, 2558], wall: [183, 2512], plinth: [86, 2602], wing: [552, 2207],
    // (the right wing's roof comes out behind the tower's wall, then behind the edge of its tin roof: row, row, x, x)
    tin: [[540, 611, 1945, 1945], [611, 715, 2110, 2198], [715, 750, 2207, 2207]],
    side: { near: 388, wall: 903, far: 1364, roofOnlyAbove: 1150, poly: [[867, 690], [1215, 925], [1470, 1090], [1500, 1168], [225, 1168], [300, 1090], [510, 925]], erase: [[[1402, 1150], [1728, 1150], [1728, 2200], [1402, 2200]]], tips: [[251, 1139], [1477, 1139]], apex: [864, 715], rows: [[715, 540], [1139, 735], [1516, 970], [1964, 1266], [2066, 1332]] } },
]];

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const hotelSheet = (f) => f.includes('hotel');
/** the grass by the houses keeps its green */
const GROUND_ROWS = [590, 1275, 1960];
/** places where the backdrop shines through: fishing traps, balusters */
const HOLES = { front: [[1900, 1765, 1962, 1862], [90, 1010, 135, 1072], [555, 1010, 602, 1072], [90, 1700, 130, 1760]], side: [[1880, 1765, 1922, 1862], [140, 1010, 250, 1072]] };
/** green out: a soft edge by how much green stands out, one px off the edge, then the green cast off what is left */
async function cut(file, holes = [], width = 0) {
  const { data: d, info: { width: w, height: h } } = await (width ? sharp(file).resize(width) : sharp(file)).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const a = new Float32Array(w * h), o = new Float32Array(w * h * 4);
  for (let i = 0; i < w * h; i++) a[i] = clamp((150 - (d[i * 3 + 1] - Math.max(d[i * 3], d[i * 3 + 2]))) / 90, 0, 1);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x; let edge = false, m = a[i];
    for (let v = -2; v <= 2; v++) for (let u = -2; u <= 2; u++) { const q = a[clamp(y + v, 0, h - 1) * w + clamp(x + u, 0, w - 1)]; if (q < 0.5) edge = true; if (Math.abs(u) + Math.abs(v) < 2) m = Math.min(m, q); }
    const r = d[i * 3], g = d[i * 3 + 1], b = d[i * 3 + 2], al = edge ? (m + a[i]) / 2 : a[i];
    // green that shines darker through nets, railings and smoke loses its colour too (grass is far less pure)
    const near = !hotelSheet(file) && GROUND_ROWS.every((q) => y < q - 80 || y > q + 50);
    if (near) for (let v = -6; v <= 6 && !edge; v += 3) for (let u = -6; u <= 6; u += 3) if (a[clamp(y + v, 0, h - 1) * w + clamp(x + u, 0, w - 1)] < 0.5) { edge = true; break; }
    if (Math.max(r, b) < g * 0.62 || holes.some(([x0, y0, x1, y1]) => x >= x0 && x < x1 && y >= y0 && y < y1)) edge = true;
    o[i * 4] = r * al; o[i * 4 + 1] = (edge ? Math.min(g, (r + b) / 2) : g) * al; o[i * 4 + 2] = b * al; o[i * 4 + 3] = al;
  }
  return { d: o, w, h };
}
/** piecewise linear, going on with the last slope outside */
function lerp(p, v) {
  let i = 0; while (i < p.length - 2 && v > p[i + 1][0]) i++;
  const [a, b] = [p[i], p[i + 1]];
  return a[1] + ((v - a[0]) * (b[1] - a[1])) / (b[0] - a[0]);
}
const inside = (poly, x, y) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [a, b] = [poly[i], poly[j]]; if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
/** a picture w x h whose pixel (x, y) is the mean of a small patch of the sheet; at(x, y) = [sheet x, sheet y, x size, y size, shade, alpha] */
function render(S, w, h, at) {
  const o = Buffer.alloc(w * h * 4), N = 3;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let r = 0, g = 0, b = 0, a = 0;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const q = at(x + (i + 0.5) / N, y + (j + 0.5) / N); if (!q) continue;
      const X = q[0] - 0.5, Y = q[1] - 0.5, x0 = Math.floor(X), y0 = Math.floor(Y), fx = X - x0, fy = Y - y0, sh = q[2] ?? 1, al = q[3] ?? 1;
      for (const [dx, dy, k] of [[0, 0, (1 - fx) * (1 - fy)], [1, 0, fx * (1 - fy)], [0, 1, (1 - fx) * fy], [1, 1, fx * fy]]) {
        const u = x0 + dx, v = y0 + dy; if (u < 0 || v < 0 || u >= S.w || v >= S.h) continue;
        const n = (v * S.w + u) * 4, m = k * al;
        r += S.d[n] * m * sh; g += S.d[n + 1] * m * sh; b += S.d[n + 2] * m * sh; a += S.d[n + 3] * m;
      }
    }
    const n = (y * w + x) * 4; if (a < 0.02) continue;
    o[n] = clamp(r / a, 0, 255); o[n + 1] = clamp(g / a, 0, 255); o[n + 2] = clamp(b / a, 0, 255); o[n + 3] = clamp(Math.round((255 * a) / (N * N)), 0, 255);
  }
  return { w, h, d: o };
}
const F = [], W = [];
const HOTEL = 2;
for (const n of [1, 2]) { F.push(await cut(`${art}/set${n}_fronts.png`, n === 2 ? HOLES.front : [])); W.push(await cut(`${art}/set${n}_walls.png`, n === 2 ? HOLES.side : [])); }
F.push(await cut(`${art}/hotel_front.jpeg`)); W.push(await cut(`${art}/hotel_side.jpeg`));
// sides with a picture of their own, brought to the size of a cell of the sheets
W.push(await cut(`${art}/hay_barn_left_side.jpeg`, [], 683), await cut(`${art}/ladder_house_side.jpeg`, [], 683));
const r1 = (v) => Math.round(v * 10) / 10, r3 = (v) => Math.round(v * 1000) / 1000;
const meta = [];
for (const [si, set] of SETS.entries()) {
  const parts = [], metas = [], hotel = si === HOTEL, STORE = hotel ? 0.5 : 0.75, CELL = hotel ? 2688 : 683;
  for (const [k, H] of set.entries()) {
    const col = (k % 3) * CELL, wall = H.wall ?? H.post, mid = (wall[0] + wall[1]) / 2, bottom = H.yard ?? H.base + 14, base = H.base;
    const top = hotel ? 90 : (k < 3 ? 0 : k < 6 ? 1 : 2) * 683 + (k < 3 ? 60 : 68);
    // the roof's outline is stretched to the eaves' width from the ridge down (gables only)
    const fit = (r) => {
      const one = (r0, r1_, L, R) => { const t = clamp((r - r0) / (r1_ - r0), 0, 1); return [L[0] + (R[0] - L[0]) * t, L[1] + (R[1] - L[1]) * t]; };
      if (H.kind === 'gable' && r < H.eave) return [one(H.ridge, H.eave, H.top, H.tip), H.tip];
      if (H.porch && r >= H.porch.top && r < H.porch.eave) return [one(H.porch.top, H.porch.eave, H.porch.topX, H.porch.tip), H.porch.tip];
      return null;
    };
    const yard = (x, r, a, b) => (r <= base || H.noFade ? 1 : clamp((bottom - 3 - r) / ((bottom - base) * 0.6), 0, 1) * clamp((x - a + 34) / 30, 0, 1) * clamp((b + 34 - x) / 30, 0, 1));
    const x0 = Math.max(col + 2, Math.min(H.plinth[0], H.tip?.[0] ?? 9999, H.porch?.tip[0] ?? 9999, H.slabs?.[0][2] ?? 9999) - 26), x1 = Math.min(col + CELL - 2, Math.max(H.plinth[1], H.tip?.[1] ?? 0, H.porch?.tip[1] ?? 0, H.slabs?.[0][3] ?? 0) + 34);
    const front = render(F[si], Math.round((x1 - x0) * STORE), Math.round((bottom - top) * STORE), (x, y) => {
      const r = top + y / STORE; let X = x0 + x / STORE; const f = fit(r);
      if (f) X = f[0][0] + ((X - f[1][0]) * (f[0][1] - f[0][0])) / (f[1][1] - f[1][0]);
      return [X, r, 1, H.yard ? yard(X, r, H.plinth[0], H.plinth[1]) : 1];
    });
    const side = (D) => {
      const [fs, fk] = D.from ?? [si, k], S = W[fs], c = (fk % 3) * CELL, back = D.rows.map(([a, b]) => [b, a]);
      const roof = D.poly ?? (D.lower && [...D.lower, [D.lower.at(-1)[0], D.rows[0][0] - 60], [D.lower[0][0], D.rows[0][0] - 60]]);
      const ux0 = D.near - 4, ux1 = Math.min(c + CELL - 2, D.far + 75), isRoof = (u, v) => (roof && inside(roof, u, v)) || (D.porch && inside(D.porch, u, v));
      const pick = (x, r) => {
        let u = x, v = lerp(back, r);
        if (D.roofOnlyAbove && v < D.roofOnlyAbove && !inside(roof, u, v)) return null;
        return D.erase?.some((p) => inside(p, u, v)) ? null : [u, v];
      };
      const topR = H.kind === 'flat' ? top : H.ridge - 14;
      const body = render(S, Math.round((ux1 - ux0) * STORE * SIDE_X), Math.round((bottom - topR) * STORE), (x, y) => {
        const r = topR + y / STORE, X = ux0 + x / STORE / SIDE_X, p = pick(X, r);
        // a gable's wall reaches up under the roof: what the roof covers there is its dark underside
        return p && [p[0], p[1], isRoof(...p) ? SOFFIT : 1, r > base ? (hotel ? 0 : yard(X, r, D.near, D.far)) : 1];
      });
      const m = { b: [0, 0, body.w, body.h], bu: r1(ux0), bt: r1(base - topR), near: D.near, far: D.far, wall: D.wall ?? D.near };
      const mean = (P, y0, y1, f) => { const c = [0, 0, 0, 0]; for (let y = Math.max(0, y0); y < Math.min(P.h, y1); y++) for (let x = 0; x < P.w; x++) { const i = (y * P.w + x) * 4; if (P.d[i + 3] > 200) { for (let j = 0; j < 3; j++) c[j] += P.d[i + j]; c[3]++; } } return '#' + c.slice(0, 3).map((v) => clamp(Math.round((v / Math.max(1, c[3])) * f), 0, 255).toString(16).padStart(2, '0')).join(''); };
      if (H.floor) m.fc = mean(body, Math.round((H.floor - topR) * STORE), Math.round((base - topR) * STORE), 1.12);
      const out = { body, m };
      if (roof) {
        const ru0 = Math.max(c + 1, Math.min(D.tips[0][0], D.porchTip ?? 9999, roof[0][0]) - 6), ru1 = Math.min(c + CELL - 2, D.tips[1][0] + 14);
        const rb = Math.round(D.porch ? H.porch.under + 26 : H.eave + 34);
        out.roof = render(S, Math.round((ru1 - ru0) * STORE * SIDE_X), Math.round((rb - topR) * STORE), (x, y) => { const p = pick(ru0 + x / STORE / SIDE_X, topR + y / STORE); return p && isRoof(...p) ? p : null; });
        // how deep the roof's near tip, its ridge and its far tip stand (0 = front post, 1 = far end of the wall)
        const z = (u) => (u - D.near) / (D.far - D.near);
        Object.assign(m, { r: [0, 0, out.roof.w, out.roof.h], ru: r1(ru0), rz: [[D.tips[0][0], r3(Math.max(-0.16, z(D.tips[0][0])))], [D.apex[0], r3(z(D.apex[0]))], [D.tips[1][0], r3(Math.min(1.16, z(D.tips[1][0])))]] });
        // its mean colour, a little darker: shows where the two roof pictures do not quite meet
        m.fe = r1(base - lerp(D.rows, D.tips[1][1]));
        m.rc = mean(out.roof, 0, out.roof.h, 0.8);
        if (D.porch) { m.porchZ = r3(z(D.porchTip)); m.porchU = D.wall; }
      }
      return out;
    };
    const right = side(H.side), left = H.left ? side(H.left) : null, up = (r) => base - r, rel = ([a, b]) => [r1(mid - a), r1(b - mid)];
    const e = {
      kind: H.kind, f: [0, 0, front.w, front.h], fx: r1(x0 - mid), ft: up(top), fb: up(bottom), ridge: up(H.ridge), post: rel(H.post), wall: rel(wall), plinth: rel(H.plinth), floor: up(H.floor ?? base),
      ...(H.kind !== 'flat' && { eave: up(H.eave), under: up(H.under), tip: rel(H.tip), top: rel(H.kind === 'hip' ? H.top : H.tip) }),
      ...(H.porch && { porch: { top: up(H.porch.top), eave: up(H.porch.eave), under: up(H.porch.under), tip: rel(H.porch.tip) } }),
      ...(H.slabs && { slabs: H.slabs.map(([a, b, l, r]) => [up(a), up(b), ...rel([l, r])]) }),
      ...(H.wing && { wing: rel(H.wing), tin: H.tin.map(([a, b, c, d]) => [up(a), up(b), r1(c - mid), r1(d - mid)]) }), side: right.m, ...(left && { left: left.m }),
    };
    metas.push(e);
    parts.push([front, e.f], [right.body, right.m.b]); if (right.roof) parts.push([right.roof, right.m.r]);
    if (left) parts.push([left.body, left.m.b], [left.roof, left.m.r]);
  }
  // shelves, tallest first
  parts.sort((a, b) => b[0].h - a[0].h);
  const AW = 2040; let x = PAD, y = PAD, sh = 0; const comp = [];
  for (const [p, rect] of parts) {
    if (x + p.w + PAD > AW) { x = PAD; y += sh + PAD; sh = 0; }
    rect[0] = x; rect[1] = y; comp.push({ input: p.d, raw: { width: p.w, height: p.h, channels: 4 }, left: x, top: y }); x += p.w + PAD; sh = Math.max(sh, p.h);
  }
  const AH = y + sh + PAD;
  await sharp({ create: { width: AW, height: AH, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite(comp).webp({ quality: 86, effort: 6 }).toFile(`${outDir}/${hotel ? 'chitwan_hotel' : `chitwan_houses_${si + 1}`}.webp`);
  console.log('set', si + 1, AW, AH); meta.push(metas);
}
writeFileSync(tsOut, `// Generated by scratch/make_chitwan_houses.mjs: do not edit by hand.
type Pair = [number, number];
type Rect = [number, number, number, number];
/** a side wall: b = its picture and r = its roof's in the atlas; bu / ru = sheet x of their left edges, bt = height of
 *  their upper edge; near / wall / far = sheet x of the front post, the house wall and the far end; rz = depth of the
 *  roof's near tip, ridge and far tip by sheet x; rc / fc = colour of roof and plinth; fe = height of the far eaves; porchU / porchZ = where a lean-to roof ends, how deep its tip stands */
export interface ChitwanSide { b: Rect; bu: number; bt: number; near: number; far: number; wall: number; r?: Rect; ru?: number; rz?: Pair[]; rc?: string; fe?: number; fc?: string; porchZ?: number; porchU?: number }
/** a house in sheet px: heights above the ground line, x pairs = distance left / right of the middle of its walls */
export interface ChitwanHouse {
  kind: string; f: Rect; fx: number; ft: number; fb: number; ridge: number; floor: number; post: Pair; wall: Pair; plinth: Pair;
  eave?: number; under?: number; tip?: Pair; top?: Pair; porch?: { top: number; eave: number; under: number; tip: Pair };
  slabs?: number[][]; wing?: Pair; tin?: number[][]; side: ChitwanSide; left?: ChitwanSide;
}
/** atlas px per sheet px of the houses and of the lodge; the sides have SIDE_X of that across */
export const HOUSE_STORE = 0.75;
export const HOTEL_STORE = 0.5;
export const SIDE_X = ${SIDE_X};
export const CHITWAN_HOUSE_SETS = ${JSON.stringify(meta.slice(0, 2))} as unknown as ChitwanHouse[][];
export const CHITWAN_HOTEL = ${JSON.stringify(meta[HOTEL][0])} as unknown as ChitwanHouse;
`);
