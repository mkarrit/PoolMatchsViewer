// Auto-vérification : node src/utils/fbep.check.mjs
import { scheduled, newSheet, setScore, won } from "./fbep.js";
  const assert = (c, m) => { if (!c) throw new Error(m); };
  const pairs = [0, 4, 8, 12].map((b) => [0, 1, 2, 3].map((k) => scheduled("V", b + k)));
  assert(pairs[1].join() === "1,2,3,0" && pairs[3].join() === "3,0,1,2", "calendrier visiteurs");
  let s = newSheet("a", "b");
  s = setScore(s, "L", 0, 2);
  assert(s.frames.V[0].v === 0 && won(s, "L", 0), "0 auto adverse");
  s = setScore(s, "V", 0, 0);
  assert(s.frames.L[0].v === 2, "garde le vainqueur");
  s = setScore(s, "L", 0, 0);
  assert(!(s.frames.V[0].v === 0 && s.frames.L[0].v === 0), "pas de 0-0");
  console.log("ok");
