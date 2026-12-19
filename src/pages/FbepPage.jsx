import React, { useEffect, useRef, useState } from "react";
import { toBlob } from "html-to-image";
import {
  STORAGE_KEY, FRAMES, LETTERS, BREAKS, scheduled, newSheet, setScore, allowedScores,
  setPlayer, clearFrame, won, stats, total, validate, isForfeit, frameValue,
} from "../utils/fbep";

// 1158 (colonnes) + 21 (interstices) + 4 (padding) = 1183, +1 de marge.
const SHEET_W = 1184;
// Plein écran : la largeur en plus est répartie entre la colonne des noms et les 16 parties.
const cols = (extra) => `24px 30px ${200 + extra * 0.4}px 110px repeat(16,${34 + (extra * 0.6) / 16}px) 50px 50px 150px`;
const SHEET_H = 718; // hauteur naturelle mesurée à l'échelle 1 (20 lignes de 28 px)

const loadDraft = () => {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY)); } catch { return null; }
};

function Modal({ children, danger, success }) {
  return (
    <div className={`fixed inset-0 z-50 flex items-center justify-center p-4 ${danger ? "bg-black/75" : "bg-black/70"}`}>
      <div className={`bg-primary rounded-xl p-5 w-full max-w-md text-text-primary ${danger ? "border border-red-500/60" : success ? "border border-emerald-500/60" : "border border-white/10"}`}>
        {children}
      </div>
    </div>
  );
}

const SCORE_LABEL = { 0: "Perdu", 1: "Gagné", 2: "Reprise ferme", 3: "Casse ferme" };

const btn = "px-4 py-2 rounded-lg font-semibold text-sm transition-colors";
const btnAccent = `${btn} bg-accent text-black hover:opacity-90`;
const btnGhost = `${btn} bg-white/10 hover:bg-white/20`;

function TeamCard({ title, letters, team, onChange }) {
  const field = "w-full px-3 py-2 rounded-lg bg-glass-medium border border-white/10 focus:outline-none focus:border-accent";
  const setName = (k, v) => onChange({ ...team, players: team.players.map((p, n) => (n === k ? v : p)) });
  const row = (k, placeholder) => (
    <label key={k} className="flex items-center gap-2">
      <span className="w-7 h-7 shrink-0 rounded-md bg-white/10 flex items-center justify-center text-xs font-bold">{letters[k]}</span>
      <input className={field} placeholder={placeholder} value={team.players[k]} onChange={(e) => setName(k, e.target.value)} />
    </label>
  );
  return (
    <section className="bg-glass-light border border-white/10 rounded-2xl p-4 space-y-3">
      <h2 className="text-sm font-semibold uppercase tracking-wide text-accent">{title}</h2>
      <input className={`${field} font-bold text-base`} placeholder="Nom de l'équipe" value={team.name}
        onChange={(e) => onChange({ ...team, name: e.target.value })} />
      <p className="text-xs text-text-muted pt-1">Joueurs titulaires</p>
      {[0, 1, 2].map((k) => row(k, "Nom du joueur"))}
      {row(3, "4e joueur (optionnel)")}
      {!team.players[3].trim() && team.players.slice(4).some((n) => n.trim()) && (
        <p className="text-xs text-amber-300">Le premier remplaçant saisi deviendra le 4e titulaire.</p>
      )}
      <p className="text-xs text-text-muted pt-1">Remplaçants (optionnel)</p>
      {[4, 5, 6].map((k) => row(k, "Nom du remplaçant"))}
    </section>
  );
}

// 4e titulaire vide + un remplaçant saisi : le remplaçant devient le 4e titulaire.
const prepare = (team) => {
  const players = [...team.players];
  const k = players.findIndex((n, idx) => idx > 3 && n.trim());
  if (!players[3].trim() && k > -1) [players[3], players[k]] = [players[k], ""];
  return { name: team.name.trim(), players };
};

// Aperçu en lecture seule de la feuille telle qu'elle sera créée.
function Preview({ sheet, onClose }) {
  const scale = Math.max(0.5, Math.min(1, (window.innerWidth - 16) / (SHEET_W + 24)));
  return (
    <div className="fixed inset-0 z-50 bg-black/85 overflow-auto">
      <div className="sticky top-0 z-10 bg-primary/95 backdrop-blur border-b border-white/10 px-4 py-2 flex items-center gap-2">
        <h2 className="font-bold mr-auto">Aperçu de la feuille</h2>
        <button className={btnAccent} onClick={onClose}>Fermer</button>
      </div>
      <div className="p-2" style={{ zoom: scale }}>
        <Paper sheet={sheet} readOnly />
      </div>
    </div>
  );
}

const blankTeam = () => ({ name: "", players: Array(7).fill("") });

function StartScreen({ onStart }) {
  const [local, setLocal] = useState(blankTeam);
  const [visitor, setVisitor] = useState(blankTeam);
  const [preview, setPreview] = useState(false);
  const ok = local.name.trim() && visitor.name.trim();
  return (
    <div className="max-w-3xl mx-auto p-4 pb-16 space-y-4">
      <img src="/logo_fbep.png" alt="FBEP" className="h-16 mx-auto" />
      <h1 className="text-xl font-bold text-center">Feuille de match FBEP régional</h1>
      <div className="grid md:grid-cols-2 gap-4">
        <TeamCard title="Équipe locale" letters={LETTERS.L} team={local} onChange={setLocal} />
        <TeamCard title="Équipe visiteur" letters={LETTERS.V} team={visitor} onChange={setVisitor} />
      </div>
      <button className={`${btnGhost} w-full py-3 text-base`} onClick={() => setPreview(true)}>Aperçu de la feuille</button>
      <button disabled={!ok} onClick={() => onStart(newSheet(prepare(local), prepare(visitor)))}
        className={`${btnAccent} w-full py-3 text-base disabled:opacity-40`}>
        Commencer
      </button>
      <p className="text-xs text-text-muted text-center">Les noms restent modifiables depuis la feuille.</p>
      {preview && <Preview sheet={newSheet(prepare(local), prepare(visitor))} onClose={() => setPreview(false)} />}
    </div>
  );
}

function SignaturePad({ onSave, onClose }) {
  const ref = useRef(null);
  const drawing = useRef(false);
  const pos = (e) => {
    const r = ref.current.getBoundingClientRect();
    return [(e.clientX - r.left) * (ref.current.width / r.width), (e.clientY - r.top) * (ref.current.height / r.height)];
  };
  const down = (e) => {
    drawing.current = true;
    ref.current.setPointerCapture(e.pointerId);
    const c = ref.current.getContext("2d");
    c.lineWidth = 3; c.lineCap = "round"; c.strokeStyle = "#1e1b8f";
    c.beginPath(); c.moveTo(...pos(e));
  };
  const move = (e) => {
    if (!drawing.current) return;
    const c = ref.current.getContext("2d");
    c.lineTo(...pos(e)); c.stroke();
  };
  const clear = () => ref.current.getContext("2d").clearRect(0, 0, 600, 240);
  return (
    <Modal>
      <p className="font-semibold mb-2">Signature du capitaine</p>
      <canvas ref={ref} width={600} height={240}
        className="w-full bg-white rounded-lg touch-none"
        onPointerDown={down} onPointerMove={move}
        onPointerUp={() => (drawing.current = false)} onPointerLeave={() => (drawing.current = false)} />
      <div className="flex gap-2 justify-end mt-3">
        <button className={btnGhost} onClick={onClose}>Annuler</button>
        <button className={btnGhost} onClick={clear}>Effacer</button>
        <button className={btnAccent} onClick={() => onSave(ref.current.toDataURL("image/png"))}>Valider</button>
      </div>
    </Modal>
  );
}

// Fenêtre de saisie d'une case : confirmation du remplacement puis pavé 0-3.
function CellModal({ sheet, cell, onChange, onClose }) {
  const { side, i, r } = cell;
  const f = sheet.frames[side][i];
  const sched = scheduled(side, i);
  const isSub = r >= 4;
  const name = (k) => sheet[side].players[k].name || LETTERS[side][k];
  const crossed = !isSub && f.by !== r;
  const needsConfirm = isSub && f.by !== r;

  if (crossed) {
    return (
      <Modal>
        <p className="mb-4">Annuler le remplacement de <b>{name(r)}</b> (partie {i + 1}) ?</p>
        <div className="flex gap-2 justify-end">
          <button className={btnGhost} onClick={onClose}>Non</button>
          <button className={btnAccent} onClick={() => { onChange(setPlayer(sheet, side, i, sched)); onClose(); }}>Oui</button>
        </div>
      </Modal>
    );
  }
  if (needsConfirm) {
    return (
      <Modal>
        <p className="mb-4">
          Quel joueur est remplacé ? Partie {i + 1} : <b>{name(sched)}</b> sera barré et remplacé par <b>{name(r)}</b>.
        </p>
        <div className="flex gap-2 justify-end">
          <button className={btnGhost} onClick={onClose}>Annuler</button>
          <button className={btnAccent} onClick={() => onChange(setPlayer(sheet, side, i, r))}>Confirmer</button>
        </div>
      </Modal>
    );
  }
  return (
    <Modal>
      <p className="font-semibold mb-3">{name(r)} - partie {i + 1}</p>
      <div className="grid grid-cols-3 gap-2">
        {allowedScores(side, i).map((v) => (
          <button key={v} className={`${btnAccent} py-4 text-sm leading-tight`}
            onClick={() => { onChange(setScore(sheet, side, i, v)); onClose(); }}>
            {SCORE_LABEL[v]}
          </button>
        ))}
      </div>
      <div className="flex gap-2 justify-end mt-4 flex-wrap">
        {isSub && (
          <button className={btnGhost} onClick={() => { onChange(setPlayer(sheet, side, i, sched)); onClose(); }}>
            Annuler le remplacement
          </button>
        )}
        <button className={btnGhost} onClick={() => { onChange(clearFrame(sheet, side, i)); onClose(); }}>Effacer</button>
        <button className={btnGhost} onClick={onClose}>Fermer</button>
      </div>
    </Modal>
  );
}

const Cross = () => (
  <svg className="absolute inset-0 w-full h-full" viewBox="0 0 10 10" preserveAspectRatio="none">
    <path d="M0 0L10 10M10 0L0 10" stroke="#1e1b8f" strokeWidth="0.6" vectorEffect="non-scaling-stroke" />
  </svg>
);

const input = "w-full h-full bg-transparent px-1.5 text-[13px] outline-none";
const inputName = "w-full h-full bg-transparent px-2 text-[16px] font-bold text-slate-900 outline-none";
const head = "bg-slate-700 flex items-center justify-center text-[12px] font-semibold text-white text-center leading-tight";
const light = "bg-slate-100 flex items-center justify-center text-[12px] font-semibold text-slate-600";

function Block({ sheet, side, setSheet, openCell, openSign, readOnly, fit }) {
  const t = sheet[side];
  const isL = side === "L";
  const upd = (patch) => setSheet({ ...sheet, [side]: { ...t, ...patch } });
  const updPlayer = (k, patch) =>
    upd({ players: t.players.map((p, n) => (n === k ? { ...p, ...patch } : p)) });
  const pos = (row, col, rs = 1, cs = 1) => ({ gridRow: `${row} / span ${rs}`, gridColumn: `${col + 1} / span ${cs}` });
  const cells = [];

  cells.push(<div key="h1" className={head} style={pos(1, 1, 1, 2)}>{isL ? "EQUIPE LOCALE" : "EQUIPE VISITEUR"}</div>);
  cells.push(<div key="h2" className={head} style={pos(1, 3)}>N° EQUIPE</div>);
  cells.push(<div key="n1" className="bg-white" style={pos(2, 1, 1, 2)}>
    <input className={inputName} readOnly={readOnly} value={t.name} onChange={(e) => upd({ name: e.target.value })} /></div>);
  cells.push(<div key="n2" className="bg-white" style={pos(2, 3)}>
    <input className={input} readOnly={readOnly} value={t.num} onChange={(e) => upd({ num: e.target.value })} /></div>);
  cells.push(<div key="j1" className={head} style={pos(3, 1, 1, 2)}>JOUEUR</div>);
  cells.push(<div key="j2" className={head} style={pos(3, 3)}>N° LICENCE</div>);
  cells.push(<div key="nb" className={head} style={pos(1, 20, 3)}>Nb<br />parties<br />jouées</div>);
  cells.push(<div key="cu" className={head} style={pos(1, 21, 3)}>Cumul<br />des<br />points</div>);
  cells.push(<div key="sg" className="bg-white italic text-[12px] text-slate-600 flex items-center justify-center" style={pos(1, 22, 3)}>Signature du capitaine</div>);
  cells.push(
    <button key="sig" type="button" disabled={readOnly} onClick={() => openSign(side)} className="bg-white flex items-center justify-center" style={pos(4, 22, 4)}>
      {t.signature
        ? <img src={t.signature} alt="Signature" className="max-h-full max-w-full" />
        : <span className="text-[11px] text-slate-400 print:hidden">Toucher pour signer</span>}
    </button>);
  cells.push(<div key="tt" className="bg-emerald-700 flex items-center justify-center text-[13px] font-bold text-white tracking-wider" style={pos(8, 22)}>TOTAL</div>);
  cells.push(<div key="tv" className="bg-white flex items-center justify-center text-4xl font-bold text-emerald-700" style={pos(9, 22, 2)}>{total(sheet, side)}</div>);
  cells.push(<div key="logo" className="bg-white flex items-center justify-center" style={pos(8, 4, 3, 4)}>
    <img src="/logo_fbep.png" alt="" className="h-16" /></div>);

  cells.push(<div key="tagfill" className="bg-slate-100" style={{ gridRow: "1 / span 7", gridColumn: 1 }} />);
  cells.push(
    <div key="tag" className="bg-emerald-700 text-white text-[9px] font-bold tracking-wide whitespace-nowrap flex items-center justify-center"
      style={{ gridRow: "8 / span 3", gridColumn: 1, writingMode: "vertical-rl", transform: "rotate(180deg)" }}>
      REMPLAÇANTS
    </div>);

  for (let i = 0; i < FRAMES; i++) {
    const filled = won(sheet, side, i);
    cells.push(<div key={`c${i}`} className="bg-white flex items-center justify-center" style={pos(1, 4 + i)}>
      <span className={`w-4 h-4 rounded-full border-2 border-slate-400 ${filled ? "!border-emerald-700 bg-emerald-600" : ""}`} /></div>);
    cells.push(<div key={`f${i}`} className={light} style={pos(2, 4 + i)}>{i + 1}</div>);
    cells.push(<div key={`b${i}`} className={`${light} !text-emerald-700 !font-bold`} style={pos(3, 4 + i)}>{BREAKS[side].includes(i + 1) ? "C" : ""}</div>);
  }

  for (let r = 0; r < 7; r++) {
    const row = 4 + r;
    const p = t.players[r];
    cells.push(<div key={`l${r}`} className={`${light} ${r >= 4 ? "!bg-emerald-100 !text-emerald-800" : "!bg-slate-200"}`} style={pos(row, 1)}>{LETTERS[side][r]}</div>);
    cells.push(<div key={`pn${r}`} className={r >= 4 ? "bg-emerald-50" : "bg-white"} style={pos(row, 2)}>
      <input className={inputName} readOnly={readOnly} value={p.name} onChange={(e) => updPlayer(r, { name: e.target.value })} /></div>);
    cells.push(<div key={`pl${r}`} className={r >= 4 ? "bg-emerald-50" : "bg-white"} style={pos(row, 3)}>
      <input className={input} readOnly={readOnly} value={p.lic} onChange={(e) => updPlayer(r, { lic: e.target.value })} /></div>);
    const st = stats(sheet, side, r);
    cells.push(<div key={`s1${r}`} className="bg-white flex items-center justify-center text-[13px]" style={pos(row, 20)}>{st.played || ""}</div>);
    cells.push(<div key={`s2${r}`} className="bg-white flex items-center justify-center text-[13px]" style={pos(row, 21)}>{st.played ? st.points : ""}</div>);
    for (let i = 0; i < FRAMES; i++) {
      const f = sheet.frames[side][i];
      const sched = scheduled(side, i) === r;
      if (r < 4 && !sched) { cells.push(<div key={`x${r}-${i}`} className="bg-slate-200" style={pos(row, 4 + i)} />); continue; }
      if (r >= 4 && i < 4) continue; // logo
      const mine = f.by === r;
      const ownForfeit = isForfeit(sheet, side, i);
      // Parties forfait : non modifiables. Équipe à 3 : pas de remplaçant.
      const locked = ownForfeit || isForfeit(sheet, side === "L" ? "V" : "L", i) || (r >= 4 && !t.players[3].name.trim());
      const v = frameValue(sheet, side, i);
      cells.push(
        <button key={`x${r}-${i}`} type="button" disabled={locked || readOnly} onClick={() => openCell({ side, i, r })}
          className={`relative flex items-center justify-center ${locked || readOnly ? "cursor-default" : "hover:bg-cyan-100"} ${r >= 4 ? "bg-emerald-50" : "bg-white"}`} style={pos(row, 4 + i)}>
          {mine && r >= 4 && <span className="absolute inset-0 border-2 border-blue-900" />}
          {((r < 4 && !mine) || (ownForfeit && r === 3)) && <Cross />}
          {mine && !ownForfeit && v !== null && <span className="text-[15px] font-bold text-blue-900">{v}</span>}
        </button>);
    }
  }

  return (
    <div className="grid bg-slate-500 gap-px p-[2px] mb-5 text-slate-900 rounded-md overflow-hidden"
      style={{ gridTemplateColumns: cols(fit.extra), gridAutoRows: `${fit.rowH}px`, width: SHEET_W + fit.extra }}>
      {cells}
    </div>
  );
}

// La feuille complète (en-tête + 2 blocs) ; readOnly pour l'aperçu.
function Paper({ sheet, setSheet = () => {}, openCell = () => {}, openSign = () => {}, innerRef, readOnly, fit = { extra: 0, rowH: 28 }, bleed }) {
  const h = sheet.header;
  const setH = (k) => (e) => setSheet({ ...sheet, header: { ...h, [k]: e.target.value } });
  const hf = "h-7 bg-white border border-slate-400 px-1.5 text-[13px] text-slate-900 w-full";
  return (
    <div ref={innerRef} className={`bg-white p-3 text-slate-900 ${bleed ? "" : "mx-auto rounded-xl shadow-lg"}`} style={{ width: SHEET_W + 24 + fit.extra }}>
      <div className="flex gap-4 items-start mb-2">
        <img src="/logo_fbep.png" alt="FBEP" className="h-14 mr-2" />
        <div className="text-[13px] space-y-1 w-72 whitespace-nowrap">
          <label className="flex gap-2 items-center">Opérateur :<input className={hf} readOnly={readOnly} value={h.operator} onChange={setH("operator")} /></label>
          <label className="flex gap-2 items-center">N° :<input className={hf} readOnly={readOnly} value={h.operatorNum} onChange={setH("operatorNum")} /></label>
        </div>
        {[["division", "DIVISION"], ["group", "GROUPE"], ["journee", "JOURNEE"], ["date", "DATE"]].map(([k, l]) => (
          <label key={k} className="flex-1 text-center text-[12px]">
            <div className="bg-slate-700 text-white py-0.5 font-semibold rounded-t">{l}</div>
            <input className={`${hf} text-center h-8`} readOnly={readOnly} value={h[k]} onChange={setH(k)} />
          </label>
        ))}
      </div>
      <Block sheet={sheet} side="L" setSheet={setSheet} openCell={openCell} openSign={openSign} readOnly={readOnly} fit={fit} />
      <Block sheet={sheet} side="V" setSheet={setSheet} openCell={openCell} openSign={openSign} readOnly={readOnly} fit={fit} />
    </div>
  );
}

// Enregistre la feuille en image. Rien n'est supprimé tant que l'utilisateur ne confirme pas.
function ExportModal({ exportRef, sheet, scale, onBack, onDone }) {
  const [img, setImg] = useState(null); // { blob, url }
  const [failed, setFailed] = useState(false);
  const [tried, setTried] = useState(false);
  const name = `feuille_fbep_${sheet.L.name}_${sheet.V.name}`.replace(/\W+/g, "_");

  // L'image est prête avant le clic : iOS refuse le partage si on attend trop après le geste.
  useEffect(() => {
    let url;
    let cancelled = false;
    const node = exportRef.current;
    const wrap = node.parentElement;
    (async () => {
      try {
        wrap.style.zoom = 1; // capture à l'échelle 1, indépendante de l'écran
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        const opts = {
          pixelRatio: 2, backgroundColor: "#ffffff", width: SHEET_W + 24, height: node.scrollHeight,
          // la marge auto qui centre la feuille décalerait la capture
          style: { margin: "0", borderRadius: "0", boxShadow: "none" },
        };
        // Safari omet les images (logo, signatures) à la 1re capture : on la refait.
        if (/^((?!chrome|android).)*safari/i.test(navigator.userAgent)) await toBlob(node, opts);
        const blob = await toBlob(node, opts);
        if (!blob) throw new Error("capture vide");
        url = URL.createObjectURL(blob);
        if (!cancelled) setImg({ blob, url });
      } catch (e) {
        console.error(e);
        if (!cancelled) setFailed(true);
      } finally {
        wrap.style.zoom = scale;
      }
    })();
    return () => { cancelled = true; if (url) URL.revokeObjectURL(url); };
  }, [exportRef, scale]);

  const save = async () => {
    const file = new File([img.blob], `${name}.png`, { type: "image/png" });
    try {
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: "Feuille de match FBEP" }); // « Enregistrer l'image » -> Photos
      } else {
        const a = document.createElement("a");
        a.href = img.url; a.download = file.name; a.click();
      }
      setTried(true);
    } catch (e) {
      if (e.name !== "AbortError") setFailed(true); // annulé par l'utilisateur : pas une erreur
    }
  };

  return (
    <Modal success>
      <div className="flex flex-col items-center text-center gap-3">
        <h2 className="text-lg font-bold">Feuille terminée</h2>
        {img && <img src={img.url} alt="Aperçu de la feuille" className="w-full rounded-lg bg-white" />}
        {!img && !failed && <p className="text-sm text-text-muted">Préparation de l'image…</p>}
        {failed && <p className="text-sm text-red-300">L'enregistrement a échoué. Vos données sont conservées : réessayez.</p>}
        <button disabled={!img} className={`${btn} w-full bg-emerald-600 hover:bg-emerald-500 text-white disabled:opacity-50`} onClick={save}>
          {tried ? "Enregistrer à nouveau" : "Enregistrer l'image"}
        </button>
        {img && <p className="text-xs text-text-muted">Sur iPhone : choisissez « Enregistrer l'image » pour l'ajouter à Photos. Sinon, appui long sur l'image.</p>}
        <div className="flex gap-2 w-full">
          <button className={`${btn} flex-1 bg-white/10 hover:bg-white/20`} onClick={onBack}>Retour à la feuille</button>
          <button disabled={!tried} className={`${btn} flex-1 bg-white/10 hover:bg-white/20 disabled:opacity-40`} onClick={onDone}>
            C'est enregistré, terminer
          </button>
        </div>
      </div>
    </Modal>
  );
}

function Sheet({ sheet, setSheet, exportRef, scale, fit, addToast, onClear, full, onToggleFull }) {
  const [cell, setCell] = useState(null);
  const [signSide, setSignSide] = useState(null);
  const [confirmAbort, setConfirmAbort] = useState(false);
  const [errors, setErrors] = useState(null);
  const [exportOpen, setExportOpen] = useState(false);
    const finish = () => {
    const errs = validate(sheet);
    if (errs.length) setErrors(errs); else setExportOpen(true);
  };

  return (
    <>
      {full ? (
        <button aria-label="Quitter le plein écran" onClick={onToggleFull}
          className="fixed top-2 left-1/2 -translate-x-1/2 z-[70] w-10 h-10 rounded-full bg-black/60 text-white text-lg shadow-lg opacity-40 hover:opacity-100 transition-opacity">
          ✕
        </button>
      ) : (
      <div className="sticky top-0 z-40 bg-primary/95 backdrop-blur border-b border-white/10 px-4 py-2 flex gap-2 justify-end">
        <button className={btnGhost} onClick={onToggleFull} aria-label="Plein écran" title="Plein écran">
          <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
          </svg>
        </button>
        <button className={btnGhost} onClick={() => setConfirmAbort(true)}>Abandonner</button>
        <button className={btnAccent} onClick={finish}>Terminer</button>
      </div>
      )}

      <div className={full ? "overflow-hidden" : "overflow-x-auto pb-14"} style={{ zoom: scale }}>
        <Paper sheet={sheet} setSheet={setSheet} openCell={setCell} openSign={setSignSide} innerRef={exportRef} fit={fit} bleed={full} />
      </div>

      {cell && <CellModal sheet={sheet} cell={cell} onChange={setSheet} onClose={() => setCell(null)} />}
      {signSide && (
        <SignaturePad onClose={() => setSignSide(null)}
          onSave={(d) => { setSheet({ ...sheet, [signSide]: { ...sheet[signSide], signature: d } }); setSignSide(null); }} />
      )}
      {confirmAbort && (
        <Modal danger>
          <div className="flex flex-col items-center text-center gap-3">
            <div className="w-12 h-12 rounded-full bg-red-600/20 flex items-center justify-center text-2xl">⚠️</div>
            <h2 className="text-lg font-bold">Abandonner la feuille ?</h2>
            <p className="text-sm">
              Si vous abandonnez, <b>tous vos changements seront perdus</b>.
            </p>
            <div className="flex gap-3 w-full mt-2">
              <button className={`${btn} flex-1 bg-white/10 hover:bg-white/20`} onClick={() => setConfirmAbort(false)}>Non, continuer</button>
              <button className={`${btn} flex-1 bg-red-600 hover:bg-red-500 text-white`} onClick={onClear}>Oui, abandonner</button>
            </div>
          </div>
        </Modal>
      )}
      {errors && (
        <Modal>
          <p className="font-semibold mb-2">Feuille incomplète</p>
          <ul className="list-disc pl-5 text-sm space-y-1 mb-4">{errors.map((e) => <li key={e}>{e}</li>)}</ul>
          <div className="flex justify-end"><button className={btnAccent} onClick={() => setErrors(null)}>OK</button></div>
        </Modal>
      )}
      {exportOpen && (
        <ExportModal exportRef={exportRef} sheet={sheet} scale={scale}
          onBack={() => setExportOpen(false)} onDone={() => { onClear(); addToast("Feuille terminée", "success"); }} />
      )}
    </>
  );
}

export default function FbepPage({ addToast }) {
  const [sheet, setSheet] = useState(loadDraft);
  const [win, setWin] = useState({ w: window.innerWidth, h: window.innerHeight });
  const [full, setFull] = useState(false);
  const exportRef = useRef(null);

  useEffect(() => {
    try {
      if (sheet) localStorage.setItem(STORAGE_KEY, JSON.stringify(sheet));
      else localStorage.removeItem(STORAGE_KEY);
    } catch { addToast("Brouillon non sauvegardé (stockage plein)", "error"); }
  }, [sheet, addToast]);

  useEffect(() => {
    const fit = () => setWin({ w: window.innerWidth, h: window.innerHeight });
    fit();
    window.addEventListener("resize", fit);
    window.addEventListener("orientationchange", fit);
    return () => { window.removeEventListener("resize", fit); window.removeEventListener("orientationchange", fit); };
  }, []);

  // iOS iPhone n'a pas d'API plein écran : le mode CSS (fixed) masque alors seulement le menu.
  const toggleFull = async () => {
    const next = !full;
    setFull(next);
    try {
      if (next) {
        await document.documentElement.requestFullscreen?.();
        await screen.orientation?.lock?.("landscape");
      } else {
        screen.orientation?.unlock?.();
        if (document.fullscreenElement) await document.exitFullscreen();
      }
    } catch { /* API non disponible : le mode CSS suffit */ }
  };

  useEffect(() => {
    const sync = () => { if (!document.fullscreenElement) setFull(false); };
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);

  useEffect(() => {
    if (!sheet) {
      setFull(false);
      if (document.fullscreenElement) document.exitFullscreen();
    }
  }, [sheet]);

  if (!sheet) return <StartScreen onStart={setSheet} />;

  // Plein écran en portrait : la feuille pivote à 90° pour exploiter la longueur de l'écran.
  const rotated = full && win.h > win.w;
  const ew = rotated ? win.h : win.w;
  const eh = rotated ? win.w : win.h;
  const W0 = SHEET_W + 24;
  // Plein écran : la feuille entière remplit l'écran, sans marge. Échelle limitée par le côté serré,
  // l'espace restant sur l'autre axe est absorbé par des colonnes (largeur) ou des lignes (hauteur) plus grandes.
  const fs = Math.min(ew / W0, eh / SHEET_H);
  const scale = full ? fs : Math.max(win.w > win.h ? 0.5 : 0.7, Math.min(1, ew / W0));
  const fit = full
    ? { extra: Math.max(0, ew / fs - W0), rowH: 28 + Math.max(0, (eh / fs - SHEET_H) / 20) }
    : { extra: 0, rowH: 28 };
  const wrapStyle = rotated
    ? { top: 0, left: win.w, width: win.h, height: win.w, transformOrigin: "top left", transform: "rotate(90deg)" }
    : undefined;
  return (
    <div style={wrapStyle}
      className={full ? `fixed z-[60] overflow-hidden bg-white ${rotated ? "" : "inset-0"}` : ""}>
      <Sheet sheet={sheet} setSheet={setSheet} exportRef={exportRef} scale={scale} fit={fit} addToast={addToast}
        onClear={() => setSheet(null)} full={full} onToggleFull={toggleFull} />
    </div>
  );
}
