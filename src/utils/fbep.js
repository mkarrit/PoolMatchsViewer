// Logique pure de la feuille de match FBEP (16 parties, 4 titulaires + 3 remplaçants par équipe).
export const STORAGE_KEY = "fbep_draft";
export const FRAMES = 16;
export const LETTERS = { L: ["A", "B", "C", "D", "E", "F", "G"], V: ["T", "U", "V", "W", "X", "Y", "Z"] };
// Parties où l'équipe casse (ligne "C" de la feuille).
export const BREAKS = {
  L: [2, 3, 5, 8, 10, 11, 13, 16],
  V: [1, 4, 6, 7, 9, 12, 14, 15],
};

// Casse ferme : l'équipe qui casse (ligne C) marque 0, 1 ou 3 ; l'adversaire 0, 1 ou 2.
export const allowedScores = (side, i) => (BREAKS[side].includes(i + 1) ? [0, 1, 3] : [0, 1, 2]);

// Titulaire prévu pour la partie i (0-15) : locaux A-D en boucle, visiteurs décalés d'un cran tous les 4 parties.
export const scheduled = (side, i) =>
  side === "L" ? i % 4 : (i + Math.floor(i / 4)) % 4;

// team = { name, players: [7 noms] } saisis sur l'écran de départ (tous optionnels sauf name).
const emptyTeam = ({ name, players = [] }) => ({
  name,
  num: "",
  players: Array.from({ length: 7 }, (_, k) => ({ name: (players[k] || "").trim(), lic: "" })),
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
  if (!allowedScores(side, i).includes(v)) return sheet;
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

// Équipe à 3 joueurs : le 4e titulaire est vide, ses 4 parties sont perdues d'office (1 point à l'adversaire).
export const isForfeit = (sheet, side, i) =>
  scheduled(side, i) === 3 && sheet.frames[side][i].by === 3 && !sheet[side].players[3].name.trim();

// Valeur réellement comptée pour une case, forfaits compris.
export const frameValue = (sheet, side, i) => {
  if (isForfeit(sheet, side, i)) return 0;
  if (isForfeit(sheet, other(side), i)) return 1;
  return sheet.frames[side][i].v;
};

export const won = (sheet, side, i) => frameValue(sheet, side, i) > 0;

export function stats(sheet, side, idx) {
  let played = 0, points = 0;
  sheet.frames[side].forEach((f, i) => {
    const v = frameValue(sheet, side, i);
    if (f.by === idx && v !== null && !isForfeit(sheet, side, i)) { played++; points += v; }
  });
  return { played, points };
}

export const total = (sheet, side) =>
  sheet.frames[side].filter((_, i) => won(sheet, side, i)).length;

// Retourne la liste des problèmes bloquant "Terminer".
export function validate(sheet) {
  const errs = [];
  ["L", "V"].forEach((s) => {
    const t = sheet[s];
    const label = s === "L" ? "locale" : "visiteuse";
    if (!t.name.trim()) errs.push(`Nom de l'équipe ${label} manquant`);
    // 3 premiers titulaires requis ; le 4e est optionnel (équipe à 3) ; remplaçants requis s'ils ont joué
    const used = new Set(sheet.frames[s].map((f) => f.by));
    t.players.forEach((p, k) => {
      if ((k < 3 || (k >= 4 && used.has(k))) && !p.name.trim())
        errs.push(`Joueur ${LETTERS[s][k]} (équipe ${label}) sans nom`);
    });
    if (!t.signature) errs.push(`Signature de l'équipe ${label} manquante`);
  });
  const open = [];
  for (let i = 0; i < FRAMES; i++) {
    // deux forfaits sur la même partie : rien à saisir
    if (isForfeit(sheet, "L", i) && isForfeit(sheet, "V", i)) continue;
    if (!(won(sheet, "L", i) || won(sheet, "V", i))) open.push(i + 1);
  }
  if (open.length) errs.push(`Parties non saisies : ${open.join(", ")}`);
  return errs;
}
