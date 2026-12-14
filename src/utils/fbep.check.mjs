// Auto-vérification : node src/utils/fbep.check.mjs
import { scheduled, newSheet, setScore, won, total, stats, isForfeit, validate, allowedScores } from "./fbep.js";
  const assert = (c, m) => { if (!c) throw new Error(m); };
  const pairs = [0, 4, 8, 12].map((b) => [0, 1, 2, 3].map((k) => scheduled("V", b + k)));
  assert(pairs[1].join() === "1,2,3,0" && pairs[3].join() === "3,0,1,2", "calendrier visiteurs");
  let s = newSheet({ name: "a", players: ["p1"] }, { name: "b" });
  s = setScore(s, "L", 0, 2);
  assert(s.frames.V[0].v === 0 && won(s, "L", 0), "0 auto adverse");
  s = setScore(s, "V", 0, 0);
  assert(s.frames.L[0].v === 2, "garde le vainqueur");
  s = setScore(s, "L", 0, 0);
  assert(!(s.frames.V[0].v === 0 && s.frames.L[0].v === 0), "pas de 0-0");
  assert(s.L.players[0].name === "p1" && s.V.players[0].name === "", "joueurs saisis au départ");
// équipe locale à 3 joueurs : parties 4, 8, 12, 16 forfait, 1 point chacune pour les visiteurs
const f = newSheet({ name: "a", players: ["p1", "p2", "p3"] }, { name: "b", players: ["q1", "q2", "q3", "q4"] });
assert(isForfeit(f, "L", 3) && isForfeit(f, "L", 15) && !isForfeit(f, "L", 0), "forfait du 4e");
assert(total(f, "V") === 4 && total(f, "L") === 0, "départ 4-0");
assert(stats(f, "V", 3).points === 1 && stats(f, "L", 3).played === 0, "1 point forfait, absent sans partie");
assert(!validate(f).some((e) => e.includes("Joueur D")), "4e titulaire optionnel");
assert(validate(newSheet({ name: "a", players: ["p1", "p2"] }, { name: "b" })).some((e) => e.includes("Joueur C")), "3e titulaire requis");
// casse ferme : la partie 1 est cassée par les visiteurs (C), les locaux cassent la partie 2
assert(allowedScores("V", 0).join() === "0,1,3" && allowedScores("L", 0).join() === "0,1,2", "scores autorisés selon la casse");
assert(allowedScores("L", 1).join() === "0,1,3" && allowedScores("V", 1).join() === "0,1,2", "casse locale");
const g = newSheet({ name: "a", players: ["p1"] }, { name: "b" });
assert(setScore(g, "L", 0, 3) === g && setScore(g, "V", 0, 2) === g, "valeur interdite ignorée");
assert(setScore(g, "V", 0, 3).frames.V[0].v === 3 && setScore(g, "L", 0, 2).frames.L[0].v === 2, "valeur autorisée acceptée");
console.log("ok");
