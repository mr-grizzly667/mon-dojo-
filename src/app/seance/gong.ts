"use client";
let audio: AudioContext | undefined;

/** Les téléphones n'autorisent le son qu'après un toucher : on le prépare au lancement du minuteur. */
export function preparerGong() { try { audio ??= new AudioContext(); if (audio.state === "suspended") audio.resume(); } catch {} }

/** Un gong doux, fabriqué par l'app : aucun fichier à télécharger. */
export function sonner(avecSon: boolean) {
  try { navigator.vibrate?.([180, 90, 180]); } catch {}
  if (!avecSon || audio?.state !== "running") return;
  const t = audio.currentTime;
  for (const [hz, force, duree] of [[196, .22, 4], [294, .1, 3], [523, .05, 2]]) {
    const note = audio.createOscillator(), volume = audio.createGain();
    note.frequency.value = hz;
    volume.gain.setValueAtTime(0, t); volume.gain.linearRampToValueAtTime(force, t + .02); volume.gain.exponentialRampToValueAtTime(.0001, t + duree);
    note.connect(volume).connect(audio.destination); note.start(t); note.stop(t + duree);
  }
}

/** Garde l'écran allumé. Le téléphone annule la demande quand on quitte l'app : on la refait au retour. */
export function eveiller() {
  let verrou: WakeLockSentinel | undefined, fini = false;
  const demander = async () => {
    if (document.visibilityState !== "visible") return;
    try { const v = await navigator.wakeLock?.request("screen"); if (fini) v?.release(); else verrou = v; } catch {}
  };
  demander();
  document.addEventListener("visibilitychange", demander);
  return () => { fini = true; document.removeEventListener("visibilitychange", demander); verrou?.release().catch(() => {}); };
}
