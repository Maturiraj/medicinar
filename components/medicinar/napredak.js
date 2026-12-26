// Podatak koji nije zabilježen je null, a ne 0. Nula je stvaran rezultat i prikazuje se.
export const NEMA_PODATAKA = 'Još nema podataka'

const broj = (v) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v))
const udio = (dio, ukupno) => (broj(ukupno) > 0 && broj(dio) !== null ? Math.round((Number(dio) / Number(ukupno)) * 100) : null)

/** Mjere jednog predmeta u postocima. Baza točnost upisuje kao 0 i prije prvog pokušaja, pa uz
 * broj pokušaja odlučuje on. Roditeljski pregled šalje samo postotak, null kad pokušaja nema. */
export function mjere(p) {
  const bezPokusaja = !!p && 'vjezbe_total_attempts' in p && !(broj(p.vjezbe_total_attempts) > 0)
  const tocnost = bezPokusaja ? null : broj(p?.vjezbe_accuracy)
  const simulator = broj(p?.simulator_best_score)
  return {
    gradivo: udio(p?.skripte_viewed_chapters, p?.skripte_total_chapters),
    usvojeno: udio(p?.skripte_mastered_chapters, p?.skripte_total_chapters),
    vjezbe: tocnost === null ? null : Math.round(tocnost),
    simulator: simulator === null ? null : Math.round(simulator),
  }
}

/** Ukupno po predmetu samo iz zabilježenih mjera. Bez ijedne je null. */
export function ukupnoPredmeta(p) {
  const m = mjere(p)
  const dijelovi = [[m.gradivo, 0.3], [m.usvojeno, 0.3], [m.vjezbe, 0.4]].filter(([v]) => v !== null)
  if (!dijelovi.length) return null
  const tezina = dijelovi.reduce((z, [, t]) => z + t, 0)
  return Math.round(dijelovi.reduce((z, [v, t]) => z + v * t, 0) / tezina)
}

const ocjene = (pokusaji) => (pokusaji ?? []).filter((a) => broj(a.score_pct) !== null)

/** Rezultati simulatora bez pokušaja kojima rezultat nije upisan. */
export function sazetakSimulatora(pokusaji) {
  const s = ocjene(pokusaji).map((a) => Math.round(Number(a.score_pct)))
  return { broj: s.length, najbolji: s.length ? Math.max(...s) : null, zadnji: s[0] ?? null }
}

/** Opis napretka za model. Mjera koja nije zabilježena se ne navodi. */
export function napredakZaModel(progress) {
  const redci = (progress ?? []).map((p) => {
    const m = mjere(p)
    const dijelovi = [['gradivo', m.gradivo], ['usvojeno', m.usvojeno], ['vježbe', m.vjezbe], ['najbolji simulator', m.simulator]]
      .filter(([, v]) => v !== null).map(([naziv, v]) => `${naziv} ${v}%`)
    return dijelovi.length ? `- ${p.predmet}: ${dijelovi.join(', ')}` : null
  }).filter(Boolean)
  return redci.length ? redci.join('\n') : 'Nema zabilježenog napretka.'
}

export function simulatoriZaModel(pokusaji) {
  const redci = ocjene(pokusaji).map((a) => `- ${Math.round(Number(a.score_pct))}% (${new Date(a.created_at).toLocaleDateString('hr-HR')})`)
  return redci.length ? redci.join('\n') : 'Nema zabilježenih simulatora.'
}
