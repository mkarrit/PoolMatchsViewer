// Logique pure de la feuille de match FBEP (16 parties, 4 titulaires + 3 remplaçants par équipe).
export const STORAGE_KEY = "fbep_draft";
export const FRAMES = 16;
export const LETTERS = { L: ["A", "B", "C", "D", "E", "F", "G"], V: ["T", "U", "V", "W", "X", "Y", "Z"] };
// Parties où l'équipe casse (ligne "C" de la feuille).
export const BREAKS = {
  L: [2, 3, 5, 8, 10, 11, 13, 16],
  V: [1, 4, 6, 7, 9, 12, 14, 15],
};

// Titulaire prévu pour la partie i (0-15) : locaux A-D en boucle, visiteurs décalés d'un cran tous les 4 parties.
export const scheduled = (side, i) =>
  side === "L" ? i % 4 : (i + Math.floor(i / 4)) % 4;

const emptyTeam = (name) => ({
  name,
  num: "",
  players: Array.from({ length: 7 }, () => ({ name: "", lic: "" })),
  signature: "",
});

export const newSheet = (local, visitor) => ({
  header: {
    operator: "",
    operatorNum: "",
    division: "",
    group: "",
    journee: "",
    date: new Date().toLocaleDateString("fr-FR"),
  },
  L: emptyTeam(local),
  V: emptyTeam(visitor),
  // frames[side][i] = { by: index joueur qui a joué, v: 0-3 ou null }
  frames: {
    L: Array.from({ length: FRAMES }, (_, i) => ({ by: scheduled("L", i), v: null })),
    V: Array.from({ length: FRAMES }, (_, i) => ({ by: scheduled("V", i), v: null })),
  },
});

const other = (s) => (s === "L" ? "V" : "L");

// Saisit une valeur 0-3 ; la règle "un seul vainqueur par partie, pas de 0-0" est appliquée ici.
export function setScore(sheet, side, i, v) {
  const o = other(side);
  const frames = { L: [...sheet.frames.L], V: [...sheet.frames.V] };
  frames[side][i] = { ...frames[side][i], v };
  const ov = frames[o][i].v;
  if (v > 0) frames[o][i] = { ...frames[o][i], v: 0 };
  else if (v === 0 && ov === 0) frames[o][i] = { ...frames[o][i], v: null };
  return { ...sheet, frames };
}

// Efface la saisie d'une partie pour une équipe (et le 0 automatique de l'adversaire).
export const clearFrame = (sheet, side, i) => {
  const o = other(side);
  const frames = { L: [...sheet.frames.L], V: [...sheet.frames.V] };
  frames[side][i] = { ...frames[side][i], v: null };
  if (frames[o][i].v === 0) frames[o][i] = { ...frames[o][i], v: null };
  return { ...sheet, frames };
};

// Fait jouer `by` à la place du titulaire (sa case sera barrée) ; repart d'une case vide.
export function setPlayer(sheet, side, i, by) {
  const s = clearFrame(sheet, side, i);
  s.frames[side][i] = { ...s.frames[side][i], by };
  return s;
}

export const won = (sheet, side, i) => sheet.frames[side][i].v > 0;

export function stats(sheet, side, idx) {
  let played = 0, points = 0;
  sheet.frames[side].forEach((f) => {
    if (f.by === idx && f.v !== null) { played++; points += f.v; }
  });
  return { played, points };
}

export const total = (sheet, side) =>
  sheet.frames[side].filter((f) => f.v > 0).length;

// Retourne la liste des problèmes bloquant "Terminer".
export function validate(sheet) {
  const errs = [];
  ["L", "V"].forEach((s) => {
    const t = sheet[s];
    const label = s === "L" ? "locale" : "visiteuse";
    if (!t.name.trim()) errs.push(`Nom de l'équipe ${label} manquant`);
    // remplaçants requis seulement s'ils ont joué
    const used = new Set(sheet.frames[s].map((f) => f.by));
    t.players.forEach((p, k) => {
      if ((k < 4 || used.has(k)) && !p.name.trim())
        errs.push(`Joueur ${LETTERS[s][k]} (équipe ${label}) sans nom`);
    });
    if (!t.signature) errs.push(`Signature de l'équipe ${label} manquante`);
  });
  const open = [];
  for (let i = 0; i < FRAMES; i++) {
    const l = sheet.frames.L[i].v, v = sheet.frames.V[i].v;
    if (!(l > 0 || v > 0)) open.push(i + 1);
  }
  if (open.length) errs.push(`Parties non saisies : ${open.join(", ")}`);
  return errs;
}
