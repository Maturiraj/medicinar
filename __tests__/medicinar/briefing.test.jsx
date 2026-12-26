// @vitest-environment happy-dom
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import AIBriefingCard from '@/components/medicinar/AIBriefingCard.js?lang.jsx';
import { POST } from '@/app/api/medicinar/briefing/generate/route.js';
import { AI_CUT_OFF_MESSAGE, AI_LIMIT_MESSAGE } from '@/lib/ai-usage/messages';
import { SONNET } from '@/lib/ai-usage/models';
import { TierUnavailableError } from '@/lib/billing/tierUnavailable';

const m = vi.hoisted(() => ({ tier: 'pro', studij: null, postojeci: null, ai: vi.fn(), rezerviraj: vi.fn(), zavrsi: vi.fn(), nesigurno: vi.fn(), upis: vi.fn() }));
vi.mock('@/lib/billing/subscriptions', () => ({ loadUserTier: async () => { if (m.tier instanceof Error) throw m.tier; return m.tier; } }));
vi.mock('@/lib/config/featureFlags', () => ({ isAiEndpointsEnabled: () => true }));
vi.mock('@/lib/ai-usage/ledger', () => ({ reserveUsage: m.rezerviraj, completeUsage: m.zavrsi, markUsageUncertain: m.nesigurno, releaseUsage: async () => {} }));
vi.mock('@anthropic-ai/sdk', () => ({ default: class { messages = { create: m.ai }; } }));
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => ({
  auth: { getUser: async () => ({ data: { user: { id: 'u1' } } }) },
  from: (t) => {
    // Profil i dalje kaže Pro: istek vidi samo getUserTier.
    const data = { profiles: { plan_type: 'pro' }, studiji_view: m.studij, ai_briefings: m.postojeci, user_prijemni_scores: null }[t] ?? (t === 'studiji_view' || t === 'ai_briefings' || t === 'user_prijemni_scores' ? null : []);
    const c = { select: () => c, eq: () => c, order: () => c, limit: () => c, single: async () => ({ data }), maybeSingle: async () => ({ data }), then: (ok) => ok({ data }),
      insert: (r) => { m.upis(r); return { select: () => ({ single: async () => ({ data: { week_of: '2026-12-21', ...r }, error: null }) }) }; } };
    return c;
  },
}) }));
vi.mock('@/lib/supabase/client', () => ({ createClient: () => ({ auth: { getSession: async () => ({ data: { session: { access_token: 't' } } }) } }) }));
vi.mock('@/lib/prijemni/medicinarMode', () => ({ getLatestBriefing: async () => null }));
vi.mock('@/lib/ab/usePaywallVariant', () => ({ usePaywallVariant: () => 'a' }));
vi.mock('@/components/prijemni/skeletons/ComponentSkeletons', () => ({ AIBriefingSkeleton: () => null }));

const posalji = () => POST(new Request('http://localhost/', { method: 'POST', headers: { authorization: 'Bearer t' }, body: JSON.stringify({ studij_id: 'mef_zg__medicina' }) }));
const plan = JSON.stringify({ summary: 'Sažetak tjedna', priorities: [], encouragement: 'Samo tako' });
const odgovor = (x) => ({ content: [{ type: 'thinking', thinking: 'skriveno' }, { type: 'text', text: plan }], usage: { input_tokens: 1, output_tokens: 1 }, stop_reason: 'end_turn', ...x });
const kartica = async () => { render(<AIBriefingCard studij={{ id: 'mef_zg__medicina' }} isPro />); fireEvent.click(await screen.findByRole('button')); };

beforeEach(() => {
  vi.clearAllMocks();
  m.tier = 'pro';
  m.postojeci = null;
  m.studij = { id: 'mef_zg__medicina', naziv: 'Medicina', fak_name: 'MEF', fak_short: 'MEF', tip_upisa_label: 'x', predmeti: [], prag_2025: 111 };
  m.rezerviraj.mockResolvedValue({ requestId: 'r' });
  m.ai.mockResolvedValue(odgovor());
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.stubGlobal('fetch', async () => posalji());
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it('istekli Pro ne dobiva briefing iako profil još piše Pro', async () => {
  m.tier = 'free';
  expect((await posalji()).status).toBe(403);
  expect(m.ai).not.toHaveBeenCalled();
});

it('neprovjeren plan nije besplatan plan, a učenik vidi zašto pregleda nema', async () => {
  m.tier = new TierUnavailableError('test');
  await kartica();
  expect((await screen.findByRole('alert')).textContent).toContain('ne možemo provjeriti');
  expect(m.ai).not.toHaveBeenCalled();
});

it('koristi zajednički model i službeni prag, a kartica prikaže rezultat', async () => {
  await kartica();
  expect(await screen.findByText('Sažetak tjedna')).toBeTruthy();
  const poziv = m.ai.mock.calls[0][0];
  expect(poziv.model).toBe(SONNET);
  expect(m.rezerviraj).toHaveBeenCalledWith(expect.objectContaining({ model: SONNET, maxOutputTokens: poziv.max_tokens }));
  expect(poziv.messages[0].content).toContain('654.3 bodova');
  expect(poziv.messages[0].content).not.toContain('111');
});

it('potrošen limit i prekinut odgovor imaju jasnu poruku', async () => {
  m.rezerviraj.mockRejectedValueOnce(Object.assign(new Error('x'), { code: 'AI_BUDGET_EXCEEDED' }));
  await kartica();
  expect((await screen.findByRole('alert')).textContent).toBe(AI_LIMIT_MESSAGE);
  cleanup();
  m.ai.mockResolvedValueOnce(odgovor({ stop_reason: 'max_tokens' }));
  await kartica();
  expect((await screen.findByRole('alert')).textContent).toBe(AI_CUT_OFF_MESSAGE);
  expect(m.upis).not.toHaveBeenCalled();
});

it('neispravan odgovor ne mijenja već zaključenu potrošnju', async () => {
  m.ai.mockResolvedValue(odgovor({ content: [{ type: 'text', text: 'nije JSON' }] }));
  expect((await posalji()).status).toBe(503);
  expect(m.zavrsi).toHaveBeenCalledOnce();
  expect(m.nesigurno).not.toHaveBeenCalled();
});

it('pregled za drugi studij ne prikazuje se kao plan za ovaj', async () => {
  m.postojeci = { target_studij_id: 'sfzg__dentalna', summary: 'Plan za dentalnu', week_of: '2026-12-21' };
  await kartica();
  expect((await screen.findByRole('alert')).textContent).toContain('već imaš pregled za drugi studij');
  expect(screen.queryByText('Plan za dentalnu')).toBeNull();
  cleanup();
  m.postojeci = { target_studij_id: 'mef_zg__medicina', summary: 'Plan za medicinu', week_of: '2026-12-21' };
  await kartica();
  expect(await screen.findByText('Plan za medicinu')).toBeTruthy();
  expect(m.ai).not.toHaveBeenCalled();
});

it('nepostojeći studij ne troši AI', async () => {
  m.studij = null;
  expect((await posalji()).status).toBe(404);
  expect(m.rezerviraj).not.toHaveBeenCalled();
});
