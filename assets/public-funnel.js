/**
 * Public funnel context — single session bridge for ENTRY funnel.
 * Execution Value → Assessment → Engine → Pilot → ONE
 */

import { loadExecutionValue, formatCurrency } from './execution-value-engine.js';
import { loadOrganizationAssessment, ASSESSMENT_STORAGE_KEY } from './organization-assessment-engine.js';

export const ENGINE_RUN_KEY = 'executia.publicFunnel.engine.v1';

/** BACKLOG-585 — ISO 4217 whitelist for URL/session currency. */
export function sanitizeCurrency(code) {
  const u = String(code || 'USD').toUpperCase();
  return /^[A-Z]{3}$/.test(u) ? u : 'USD';
}

export function loadEngineRun() {
  if (typeof sessionStorage === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(ENGINE_RUN_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function persistEngineRun(payload) {
  if (typeof sessionStorage === 'undefined') return;
  sessionStorage.setItem(ENGINE_RUN_KEY, JSON.stringify({
    ...payload,
    recordedAt: new Date().toISOString(),
  }));
  notifyFunnelUpdate();
}

export function notifyFunnelUpdate() {
  if (typeof document === 'undefined') return;
  document.dispatchEvent(new CustomEvent('executia:funnel-update'));
}

/** @returns {{ calculator: object|null, assessment: object|null, engine: object|null }} */
export function loadPublicFunnelContext() {
  return {
    calculator: loadExecutionValue(),
    assessment: loadOrganizationAssessment(),
    engine: loadEngineRun(),
  };
}

export function funnelIsReady(stage) {
  const ctx = loadPublicFunnelContext();
  switch (stage) {
    case 'calculator':
      return Boolean(ctx.calculator?.results);
    case 'assessment':
      return Boolean(ctx.assessment?.results?.ok);
    case 'engine':
      return Boolean(ctx.engine?.completed);
    case 'pilot':
      return funnelIsReady('assessment');
    case 'one':
      return funnelIsReady('assessment');
    default:
      return false;
  }
}

export function priorityAreas(ctx) {
  const assessment = ctx.assessment?.results;
  const calculator = ctx.calculator?.results;
  const gaps = assessment?.gapAnalysis?.value?.map((g) => g.area) ?? [];
  const calcPriorities = calculator?.priorityImprovementAreas?.value ?? [];
  return [...new Set([...gaps.slice(0, 2), ...calcPriorities.slice(0, 2)])].slice(0, 3);
}

export function refinedExecutionScore(ctx) {
  return ctx.assessment?.results?.executionScore?.value
    ?? ctx.calculator?.results?.executionScore?.value
    ?? null;
}

export function recoverableValue(ctx) {
  return ctx.calculator?.results?.recoverableValue?.value ?? null;
}

export function missionContext(ctx) {
  const engineMission = ctx.engine?.missionText;
  if (engineMission) return engineMission;
  const recover = recoverableValue(ctx);
  if (recover != null) {
    return `Govern mission portfolio — recover ${formatCurrency(recover)} execution value (demo)`;
  }
  return '';
}

export function engineScenarioSummary(ctx) {
  const engine = ctx.engine;
  if (!engine?.completed) return null;
  const outputs = engine.outputs;
  if (!outputs) {
    return {
      mission: engine.missionText,
      score: engine.executionScore ?? null,
      decision: engine.decision,
    };
  }
  return {
    mission: outputs.missionSummary?.headline ?? engine.missionText,
    score: outputs.executionScore?.value ?? engine.executionScore,
    readiness: engine.executionReadiness ?? outputs.executionScore?.value,
    budget: outputs.estimatedBudget?.total,
    timelineMonths: outputs.estimatedTimeline?.months,
    risks: outputs.executionRisks?.count,
    pilotReadiness: outputs.recommendedNextActions?.readiness,
    decision: engine.decision,
  };
}

/** @typedef {'complete'|'active'|'pending'} JourneyStatus */

/**
 * Live hero journey — reflects funnel session state (no fabricated metrics).
 * @param {ReturnType<typeof loadPublicFunnelContext>} [ctx]
 */
export function buildFunnelJourney(ctx = loadPublicFunnelContext()) {
  const calc = ctx.calculator?.results;
  const assessment = ctx.assessment?.results;
  const engine = ctx.engine;
  const engineSummary = engineScenarioSummary(ctx);
  const refinedScore = refinedExecutionScore(ctx);

  const steps = [
    {
      id: 'mission',
      label: 'Mission',
      complete: Boolean(engine?.missionText),
      detail: engine?.missionText
        ? engine.missionText.slice(0, 56)
        : 'No mission yet',
      kind: engine?.missionText ? 'Calculated' : 'Demo',
      href: '#living-engine',
    },
    {
      id: 'execution-value',
      label: 'Execution Value',
      complete: Boolean(calc),
      detail: calc
        ? `Score ${calc.executionScore.value}/100`
        : 'Not calculated',
      kind: calc ? 'Estimated' : 'Demo',
      href: '#execution-value',
    },
    {
      id: 'assessment',
      label: 'Assessment',
      complete: Boolean(assessment?.ok),
      detail: assessment?.ok
        ? `Score ${assessment.executionScore.value}/100`
        : 'Not completed',
      kind: assessment?.ok ? 'Calculated' : 'Demo',
      href: '#organization-assessment',
    },
    {
      id: 'living-engine',
      label: 'Living Engine',
      complete: Boolean(engine?.completed),
      detail: engine?.completed
        ? (engineSummary?.readiness != null
          ? `Readiness ${engineSummary.readiness}%`
          : 'Execution scenario ready')
        : 'Ready after assessment',
      kind: engine?.completed ? 'Demonstration' : 'Demo',
      href: '#living-engine',
    },
    {
      id: 'pilot',
      label: 'Pilot Ready',
      complete: Boolean(assessment?.ok),
      detail: assessment?.ok
        ? assessment.pilotRecommendation.readiness
        : 'Complete assessment',
      kind: assessment?.ok ? 'Calculated' : 'Demo',
      href: '#pilot',
    },
    {
      id: 'one',
      label: 'One Core',
      complete: Boolean(assessment?.ok),
      detail: assessment?.ok && refinedScore != null
        ? `Score ${refinedScore}/100 · context preserved`
        : 'Complete Assessment',
      kind: assessment?.ok ? 'Calculated' : 'Demo',
      href: '#one-core',
    },
  ];

  const firstIncomplete = steps.findIndex((step) => !step.complete);
  return steps.map((step, index) => ({
    ...step,
    status: step.complete
      ? 'complete'
      : index === firstIncomplete
        ? 'active'
        : 'pending',
  }));
}

export function buildFunnelSummary(ctx = loadPublicFunnelContext()) {
  const lines = [];
  const calc = ctx.calculator?.results;
  const assessment = ctx.assessment?.results;
  const engine = ctx.engine;

  if (calc) {
    // BACKLOG-556 / #585 — transparent annualLoss; currency from calculator; no Score / Recoverable.
    const currency = sanitizeCurrency(
      ctx.calculator?.currency || calc.currency || ctx.calculator?.inputs?.currency || 'USD',
    );
    if (calc.annualLoss != null) {
      lines.push(`Estimated annual loss: ${formatCurrency(calc.annualLoss, currency)}`);
    } else if (calc.estimatedExecutionLoss?.value != null) {
      lines.push(`Estimated execution loss: ${formatCurrency(calc.estimatedExecutionLoss.value, currency)}`);
    }
    if (calc.hoursPerYear != null) {
      lines.push(`Hours per year: ${calc.hoursPerYear}`);
    }
  }
  if (assessment?.ok) {
    // BACKLOG-556 / PO A — do not surface unsourced Execution Score on public funnel copy.
    lines.push(`Pilot readiness: ${assessment.pilotRecommendation.readiness}`);
    lines.push(`Pilot recommendation: ${assessment.pilotRecommendation.value}`);
    lines.push(`Gap analysis areas: ${assessment.gapAnalysis.value.length}`);
    lines.push(`Priority areas: ${priorityAreas(ctx).join('; ')}`);
  }
  if (engine?.completed) {
    const summary = engineScenarioSummary(ctx);
    lines.push(`Living Engine: ${engine.decision ?? 'EXECUTION_READY'} — demonstration scenario`);
    lines.push(`Engine mission: ${summary?.mission ?? engine.missionText}`);
    if (summary?.timelineMonths != null) lines.push(`Estimated timeline: ${summary.timelineMonths} months`);
    if (summary?.budget != null) lines.push(`Estimated budget: ${formatCurrency(summary.budget)}`);
    if (summary?.risks != null) lines.push(`Execution risks identified: ${summary.risks}`);
    if (summary?.pilotReadiness) lines.push(`Pilot readiness: ${summary.pilotReadiness}`);
  }
  lines.push('Note: Estimated demonstration values — verify in formal assessment.');
  return lines.join('\n');
}

export function buildRequestUrl() {
  const ctx = loadPublicFunnelContext();
  const params = new URLSearchParams({ source: 'public-funnel' });
  const score = refinedExecutionScore(ctx);
  if (score != null) params.set('executionScore', String(score));
  if (recoverableValue(ctx) != null) params.set('recoverableValue', String(recoverableValue(ctx)));
  if (ctx.assessment?.results?.pilotRecommendation?.readiness) {
    params.set('pilotReadiness', ctx.assessment.results.pilotRecommendation.readiness);
  }
  if (ctx.calculator?.results?.estimatedExecutionLoss?.value != null) {
    params.set('estimatedLoss', String(ctx.calculator.results.estimatedExecutionLoss.value));
  }
  if (ctx.engine?.completed) {
    params.set('engineDemo', '1');
    const summary = engineScenarioSummary(ctx);
    if (summary?.mission) params.set('mission', summary.mission.slice(0, 120));
    if (summary?.readiness != null) params.set('executionReadiness', String(summary.readiness));
  }
  return `/request?${params.toString()}`;
}

export function buildOneUrl() {
  const ctx = loadPublicFunnelContext();
  const params = new URLSearchParams({ source: 'executia-entry-funnel' });
  const score = refinedExecutionScore(ctx);
  if (score != null) params.set('executionScore', String(score));
  if (ctx.assessment?.inputs?.organization) {
    params.set('organization', ctx.assessment.inputs.organization);
  }
  const engineSummary = engineScenarioSummary(ctx);
  if (engineSummary?.mission) params.set('mission', engineSummary.mission.slice(0, 120));
  else if (ctx.engine?.missionText) params.set('mission', ctx.engine.missionText.slice(0, 120));
  if (engineSummary?.score != null) params.set('engineScore', String(engineSummary.score));
  return `https://one.executia.io/?${params.toString()}`;
}

export function applyEngineHandoff(_ctx = loadPublicFunnelContext()) {
  const banner = document.getElementById('ev-engine-handoff');
  if (banner) {
    banner.hidden = true;
    banner.innerHTML = '';
  }
}

export function applyPilotHandoff(_ctx = loadPublicFunnelContext()) {
  const host = document.getElementById('ev-pilot-handoff');
  const cta = document.getElementById('ev-cta-pilot-request');
  if (host) {
    host.hidden = true;
    host.innerHTML = '';
  }
  if (cta) {
    cta.href = buildRequestUrl();
  }
}

export function applyOneHandoff() {
  const ctx = loadPublicFunnelContext();
  const signIn = document.getElementById('ev-cta-one-signin');
  const banner = document.getElementById('ev-one-handoff');
  if (!funnelIsReady('assessment')) {
    if (banner) banner.hidden = true;
    return;
  }

  if (signIn) signIn.href = buildOneUrl();

  if (banner) {
    const calc = ctx.calculator?.results;
    const currency = sanitizeCurrency(
      ctx.calculator?.currency || calc?.currency || ctx.calculator?.inputs?.currency || 'USD',
    );
    const loss =
      calc?.annualLoss != null
        ? `Estimated annual loss ${formatCurrency(calc.annualLoss, currency)}`
        : calc?.estimatedExecutionLoss?.value != null
          ? `Estimated execution loss ${formatCurrency(calc.estimatedExecutionLoss.value, currency)}`
          : null;
    banner.hidden = false;
    banner.className = 'evc-handoff';
    // Security (#585): session/mission text as text nodes only (never innerHTML).
    banner.textContent = '';
    const strong = document.createElement('strong');
    strong.textContent = 'Funnel context preserved:';
    banner.appendChild(strong);
    banner.appendChild(
      document.createTextNode(
        ` ${loss ? `${loss} · ` : ''}Mission: ${missionContext(ctx).slice(0, 80)}… · Sign in without re-entering assessment data.`,
      ),
    );
  }
}

export function prefillRequestForm(form) {
  if (!form) return;
  const ctx = loadPublicFunnelContext();
  const params = new URLSearchParams(location.search);
  const source = params.get('source');
  if (
    source !== 'public-funnel' &&
    source !== 'organization-assessment' &&
    source !== 'execution-value-calculator' &&
    source !== 'calculator'
  ) {
    if (!ctx.assessment?.results?.ok && !ctx.calculator?.results) return;
  }

  const org = form.querySelector('#organization');
  const operator = form.querySelector('#operator');
  const email = form.querySelector('#email');
  const sector = form.querySelector('#sector');
  const context = form.querySelector('#context');

  if (ctx.assessment?.inputs) {
    if (org && ctx.assessment.inputs.organization) org.value = ctx.assessment.inputs.organization;
    if (operator && ctx.assessment.inputs.contact) operator.value = ctx.assessment.inputs.contact;
    if (email && ctx.assessment.inputs.email) email.value = ctx.assessment.inputs.email;
    if (sector && ctx.assessment.inputs.executionDomain) {
      for (const opt of sector.options) {
        if (opt.value === ctx.assessment.inputs.executionDomain) {
          sector.value = opt.value;
          break;
        }
      }
    }
  }

  // BACKLOG-660 — never prefill #context (visitor's own words).

  const calc = ctx.calculator?.results;
  const inputs = ctx.calculator?.inputs;
  const fromCalc =
    source === 'calculator' ||
    source === 'execution-value-calculator' ||
    Boolean(calc);

  if (fromCalc) {
    const people =
      params.get('people') ||
      (inputs?.people != null ? inputs.people : inputs?.employees);
    const currency = sanitizeCurrency(
      params.get('currency') ||
        ctx.calculator?.currency ||
        calc?.currency ||
        inputs?.currency ||
        'USD',
    );
    const annualLoss =
      params.get('annualLoss') ||
      (calc?.annualLoss != null ? calc.annualLoss : calc?.display?.annualLoss);
    const hours = params.get('hours') || calc?.hoursPerYear;
    const parts = [];
    if (people) parts.push(`${people} people`);
    if (annualLoss != null && annualLoss !== '') {
      parts.push(`about ${formatCurrency(Number(annualLoss), currency)} a year`);
    }
    if (hours != null && hours !== '') parts.push(`${hours} hours a year`);
    const line = parts.length ? `From the calculator: ${parts.join(' · ')}` : 'From the calculator.';
    const wrap = form.querySelector('#calculator-summary-wrap');
    const summary = form.querySelector('#calculator-summary');
    const meta = form.querySelector('#calculator-meta');
    if (wrap) wrap.hidden = false;
    if (summary) {
      if (summary.tagName === 'INPUT' || summary.tagName === 'TEXTAREA') {
        summary.value = line;
        sizeCalculatorSummaryTextarea(summary);
        // Second pass after layout/fonts so wrap height is final (BACKLOG-731 X1).
        requestAnimationFrame(() => sizeCalculatorSummaryTextarea(summary));
        summary.oninput = () => {
          if (meta) meta.value = summary.value;
          sizeCalculatorSummaryTextarea(summary);
        };
      } else {
        summary.hidden = false;
        summary.textContent = line;
      }
    }
    if (meta) meta.value = line;
  }
}

/** BACKLOG-731 X1 — textarea height = scrollHeight (field-sizing:content fallback). */
export function sizeCalculatorSummaryTextarea(el) {
  if (!el || el.tagName !== 'TEXTAREA') return;
  // Chromium field-sizing:content can lock a short height; force measurable scrollHeight.
  el.style.fieldSizing = 'fixed';
  el.style.overflowY = 'hidden';
  el.style.height = '0px';
  // border-box: height includes padding/border, so raw scrollHeight alone leaves ~2px clip.
  let next = Math.max(el.scrollHeight, 1);
  el.style.height = `${next}px`;
  let guard = 0;
  while (el.scrollHeight > el.clientHeight + 1 && guard < 6) {
    next = el.scrollHeight + (el.offsetHeight - el.clientHeight);
    el.style.height = `${next}px`;
    guard += 1;
  }
}

export function initPublicFunnelIntegration() {
  const ctx = loadPublicFunnelContext();
  applyEngineHandoff(ctx);
  applyPilotHandoff(ctx);
  applyOneHandoff();
  prefillRequestForm(document.getElementById('request-form'));
}

/** Storage keys exported for tests */
export const STORAGE_KEYS = {
  calculator: 'executia.executionValue.v1',
  assessment: ASSESSMENT_STORAGE_KEY,
  engine: ENGINE_RUN_KEY,
};
