import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import Anthropic from '@anthropic-ai/sdk'
import { reserveUsage, completeUsage, markUsageUncertain, releaseUsage } from '@/lib/ai-usage/ledger'
import { isAiEndpointsEnabled } from '@/lib/config/featureFlags'
import { answerText } from '@/lib/ai-usage/answer'
import { AI_CUT_OFF_MESSAGE, AI_LIMIT_MESSAGE, AI_REFUSED_MESSAGE } from '@/lib/ai-usage/messages'
import { SONNET } from '@/lib/ai-usage/models'
import { loadUserTier } from '@/lib/billing/subscriptions'
import { TierUnavailableError, tierUnavailableResponse } from '@/lib/billing/tierUnavailable'
import { primijeniSluzbene } from '@/lib/prijemni/sluzbeno'
import { mjere, napredakZaModel, simulatoriZaModel } from '@/components/medicinar/napredak'

// Razmišljanje se broji u izlaz, pa granica mora biti veća od samog odgovora.
const MAX_TOKENS = 4000

let anthropic

function getAnthropic() {
  if (!anthropic) {
    anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })
  }
  return anthropic
}

function mondayOfWeek(d = new Date()) {
  const result = new Date(d)
  const day = result.getDay()
  const diff = day === 0 ? -6 : 1 - day
  result.setDate(result.getDate() + diff)
  result.setHours(0, 0, 0, 0)
  return result.toISOString().split('T')[0]
}

export async function POST(request) {
  if (!isAiEndpointsEnabled()) {
    return NextResponse.json(
      { error: 'AI je privremeno nedostupan.', code: 'FEATURE_DISABLED' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } }
    )
  }

  // Auth
  const authHeader = request.headers.get('authorization')
  const token = authHeader?.replace('Bearer ', '')
  if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const supabase = createAdminClient()

  // Cron: CRON_SECRET + X-User-Id (service-role ključ se ne šalje mrežom)
  let userId
  const isCronCall = !!process.env.CRON_SECRET && token === process.env.CRON_SECRET
  if (isCronCall) {
    userId = request.headers.get('x-user-id')
    if (!userId) return NextResponse.json({ error: 'Missing X-User-Id' }, { status: 400 })
  } else {
    const { data: { user } } = await supabase.auth.getUser(token)
    if (!user) return NextResponse.json({ error: 'Invalid token' }, { status: 401 })
    userId = user.id
  }

  // Vlastiti Pro ili Pro preko obiteljskog računa, uz provjeru isteka.
  let tier
  try {
    tier = await loadUserTier(userId)
  } catch (error) {
    // Pregled je samo Pro, a potvrđeni Pro ne baca grešku. Nepoznat plan nije razlog za ponudu kupnje.
    if (error instanceof TierUnavailableError) return tierUnavailableResponse()
    throw error
  }
  if (tier !== 'pro') {
    return NextResponse.json({ error: 'Pro required' }, { status: 403 })
  }

  const { studij_id } = await request.json()

  // Weekly idempotency
  const week = mondayOfWeek()
  const { data: existing } = await supabase
    .from('ai_briefings')
    .select('*')
    .eq('user_id', userId)
    .eq('week_of', week)
    .maybeSingle()

  // Tjedno se izrađuje jedan pregled; tuđi studij ne smije izgledati kao plan za ovaj.
  if (existing?.target_studij_id && existing.target_studij_id !== studij_id && !isCronCall) {
    return NextResponse.json({ error: 'Ovaj tjedan već imaš pregled za drugi studij. Za ovaj ga možeš zatražiti od ponedjeljka.', code: 'OTHER_STUDY' }, { status: 409 })
  }
  if (existing) {
    return NextResponse.json(existing)
  }

  // Fetch context
  const [studijRes, progressRes, simAttemptsRes, userScoresRes] = await Promise.all([
    supabase.from('studiji_view').select('*').eq('id', studij_id).single(),
    supabase.from('user_predmet_progress').select('*').eq('user_id', userId),
    supabase.from('simulator_attempts').select('score_pct, breakdown, created_at').eq('user_id', userId).eq('status', 'completed').order('created_at', { ascending: false }).limit(5),
    supabase.from('user_prijemni_scores').select('*').eq('user_id', userId).maybeSingle(),
  ])

  if (!studijRes.data) return NextResponse.json({ error: 'Studij nije pronađen.' }, { status: 404 })
  // Pragovi u bazi nisu potvrđeni; službeni dolaze iz istog popisa kao u prijemnima.
  const studij = primijeniSluzbene(studijRes.data)
  const progress = progressRes.data || []
  const attempts = simAttemptsRes.data || []
  const scores = userScoresRes.data

  // Gradi prompt
  const systemPrompt = `Ti si stručni mentor za pripremu prijemnih ispita u Hrvatskoj. Govoriš hrvatski (ti-forma). Tvoj stil je direktan, topao, motivacijski ali realan — nikad lažno pozitivan.

Za student-a koji cilja ${studij.naziv} (${studij.fak_name}), analiziraj njegov trenutni progress i generiraj tjedni plan.

Vrati ISKLJUČIVO valid JSON u ovom formatu (bez markdown fence, bez dodatnog teksta):
{
  "summary": "2-3 rečenice TL;DR — gdje je student i što treba ovaj tjedan.",
  "priorities": [
    {"topic": "Konkretna tema", "why": "Zašto je prioritet (1 rečenica)", "action": "Konkretna akcija za ovaj tjedan"}
  ],
  "encouragement": "1-2 rečenice motivacije — konkretno, ne generično."
}

Daj 2-4 prioriteta, nikad više od 4. Akcije moraju biti specifične i izvedive (npr. "riješi 20 zadataka iz organske kemije" umjesto "uči kemiju").

Podatak koji nije naveden nije zabilježen. Ne zaključuj da je rezultat loš ili 0 % i ne spominji ga kao rezultat.`

  const userPrompt = `Studij cilja: ${studij.naziv} (${studij.fak_short})
Prag 2025.: ${studij.prag_2025 ? `${studij.prag_2025} bodova` : 'nije potvrđen'}
Tip upisa: ${studij.tip_upisa_label}
Predmeti ispita: ${studij.predmeti.join(', ')}

Progress po predmetima:
${napredakZaModel(progress)}

Slabe teme:
${progress.flatMap(p => (p.weak_topics || []).map(w => `- ${w.topic} (${p.predmet}): ${Math.round(w.accuracy)}% na ${w.attempts} pokušaja`)).join('\n') || 'Nema zabilježenih slabih tema.'}

Zadnjih 5 simulatora:
${simulatoriZaModel(attempts)}

${scores ? `Uneseni bodovi: prosjeci ${scores.prosjek_r1 || '-'}/${scores.prosjek_r2 || '-'}/${scores.prosjek_r3 || '-'}/${scores.prosjek_r4 || '-'}, Mat A ${scores.mat_a_pct || '-'}%, Hrv A ${scores.hrv_a_pct || '-'}%` : ''}

Generiraj tjedni briefing.`

  let requestId
  const model = SONNET
  try {
    ({ requestId } = await reserveUsage({
      userId, feature: 'medicinar-briefing', tier: 'pro', model,
      estimatedInputTokens: new TextEncoder().encode(systemPrompt + userPrompt).length + 2048,
      maxOutputTokens: MAX_TOKENS,
    }))
    const response = await getAnthropic().messages.create({
      model,
      max_tokens: MAX_TOKENS,
      thinking: { type: 'adaptive' },
      output_config: { effort: 'medium' },
      system: systemPrompt,
      messages: [{ role: 'user', content: userPrompt }],
    })
    await completeUsage({ requestId, model, usage: response.usage })
    requestId = undefined // potrošnja je zaključena; kasnija greška je ne smije mijenjati

    if (response.stop_reason === 'refusal') return NextResponse.json({ error: AI_REFUSED_MESSAGE }, { status: 502 })
    if (response.stop_reason === 'max_tokens') return NextResponse.json({ error: AI_CUT_OFF_MESSAGE }, { status: 502 })
    const text = answerText(response)
    let parsed
    try {
      parsed = JSON.parse(text.trim())
    } catch {
      // Retry with stripped markdown fence
      const cleaned = text.replace(/```json\n?|```\n?/g, '').trim()
      parsed = JSON.parse(cleaned)
    }

    const inputs_snapshot = {
      studij_id,
      progress_summary: progress.map(p => ({ predmet: p.predmet, accuracy: mjere(p).vjezbe, sim: mjere(p).simulator })),
      attempts_count: attempts.length,
      generated_at: new Date().toISOString(),
    }

    const { data, error } = await supabase.from('ai_briefings').insert({
      user_id: userId,
      week_of: week,
      target_studij_id: studij_id,
      inputs_snapshot,
      summary: parsed.summary,
      priorities: parsed.priorities,
      encouragement: parsed.encouragement,
      model,
      tokens_in: response.usage.input_tokens,
      tokens_out: response.usage.output_tokens,
    }).select().single()

    if (error) throw error
    return NextResponse.json(data)

  } catch (err) {
    if (requestId && [400, 401, 403, 429].includes(err?.status)) await releaseUsage({ requestId }).catch(() => {})
    else if (requestId) await markUsageUncertain({ requestId }).catch(() => {})
    console.error('Briefing generation failed:', err)
    if (err?.code === 'AI_BUDGET_EXCEEDED') return NextResponse.json({ error: AI_LIMIT_MESSAGE, code: err.code }, { status: 429 })
    return NextResponse.json({ error: 'AI ili evidencija potrošnje nije dostupna.' }, { status: 503 })
  }
}
