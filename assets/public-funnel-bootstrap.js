/**
 * Public funnel — non-module bootstrap for static pages (engine demo, request prefill).
 * Module consumers import ./public-funnel.js directly.
 */
(function () {
  'use strict';

  var ENGINE_RUN_KEY = 'executia.publicFunnel.engine.v1';
  var CALC_KEY = 'executia.executionValue.v1';
  var ASSESS_KEY = 'executia.organizationAssessment.v1';

  function readJson(key) {
    try {
      var raw = sessionStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch (_e) {
      return null;
    }
  }

  function loadCtx() {
    return {
      calculator: readJson(CALC_KEY),
      assessment: readJson(ASSESS_KEY),
      engine: readJson(ENGINE_RUN_KEY),
    };
  }

  function sanitizeCurrency(code) {
    var u = String(code || 'USD').toUpperCase();
    return /^[A-Z]{3}$/.test(u) ? u : 'USD';
  }

  function calculatorCurrency(ctx) {
    var calc = ctx && ctx.calculator;
    return sanitizeCurrency(
      (calc && calc.currency) ||
        (calc && calc.results && calc.results.currency) ||
        (calc && calc.inputs && calc.inputs.currency) ||
        'USD',
    );
  }

  function fmtMoney(n, currency) {
    var code = sanitizeCurrency(currency || 'USD');
    var locales = { NOK: 'nb-NO', SEK: 'sv-SE', DKK: 'da-DK', EUR: 'de-DE', GBP: 'en-GB', USD: 'en-US', AED: 'en-AE' };
    var locale = locales[code] || 'en-US';
    try {
      return new Intl.NumberFormat(locale, { style: 'currency', currency: code, maximumFractionDigits: 0 }).format(n);
    } catch (_e) {
      return code + ' ' + Math.round(Number(n) || 0).toLocaleString('en-US');
    }
  }

  /** BACKLOG-731 X1 — height follows content (no inner scroll). */
  function sizeCalculatorSummaryTextarea(el) {
    if (!el || el.tagName !== 'TEXTAREA') return;
    el.style.fieldSizing = 'fixed';
    el.style.overflowY = 'hidden';
    el.style.height = '0px';
    var next = Math.max(el.scrollHeight, 1);
    el.style.height = next + 'px';
    var guard = 0;
    while (el.scrollHeight > el.clientHeight + 1 && guard < 6) {
      next = el.scrollHeight + (el.offsetHeight - el.clientHeight);
      el.style.height = next + 'px';
      guard += 1;
    }
  }

  /** BACKLOG-660 — editable summary input + hidden meta; never HTML from URL/session. */
  function setCalculatorSummary(form, line) {
    var wrap = form.querySelector('#calculator-summary-wrap');
    var summary = form.querySelector('#calculator-summary');
    var meta = form.querySelector('#calculator-meta');
    if (wrap) wrap.hidden = false;
    if (summary) {
      if (summary.tagName === 'INPUT' || summary.tagName === 'TEXTAREA') {
        summary.value = line;
        sizeCalculatorSummaryTextarea(summary);
        requestAnimationFrame(function () {
          sizeCalculatorSummaryTextarea(summary);
        });
        summary.oninput = function () {
          if (meta) meta.value = summary.value;
          sizeCalculatorSummaryTextarea(summary);
        };
      } else {
        // Legacy div host — text only.
        summary.hidden = false;
        summary.textContent = line;
      }
    }
    if (meta) meta.value = line;
  }

  function buildCalculatorLine(people, annualLoss, hours, currency) {
    var parts = [];
    var code = sanitizeCurrency(currency || 'USD');
    if (people) parts.push(String(people) + ' people');
    if (annualLoss != null && annualLoss !== '') {
      parts.push('about ' + fmtMoney(Number(annualLoss), code) + ' a year');
    }
    if (hours != null && hours !== '') {
      parts.push(String(hours) + ' hours a year');
    }
    return parts.length ? 'From the calculator: ' + parts.join(' · ') : 'From the calculator.';
  }

  function buildSummary(ctx) {
    var lines = [];
    var calc = ctx.calculator && ctx.calculator.results;
    var assessment = ctx.assessment && ctx.assessment.results;
    var engine = ctx.engine;
    if (calc) {
      // BACKLOG-556 / PO A — transparent annualLoss; no Score / Recoverable on public summary.
      if (calc.annualLoss != null) {
        lines.push('Estimated annual loss: ' + fmtMoney(calc.annualLoss, calculatorCurrency(ctx)));
      } else if (calc.estimatedExecutionLoss && calc.estimatedExecutionLoss.value != null) {
        lines.push('Estimated execution loss: ' + fmtMoney(calc.estimatedExecutionLoss.value, calculatorCurrency(ctx)));
      }
      if (calc.hoursPerYear != null) {
        lines.push('Hours per year: ' + calc.hoursPerYear);
      }
    }
    if (assessment && assessment.ok) {
      lines.push('Pilot readiness: ' + assessment.pilotRecommendation.readiness);
      lines.push('Pilot recommendation: ' + assessment.pilotRecommendation.value);
      if (assessment.gapAnalysis && assessment.gapAnalysis.value) {
        lines.push('Gap analysis areas: ' + assessment.gapAnalysis.value.length);
      }
    }
    if (engine && engine.completed) {
      lines.push('Living Engine: ' + (engine.decision || 'EXECUTION_READY'));
      lines.push('Engine mission: ' + engine.missionText);
      if (engine.outputs && engine.outputs.estimatedTimeline) {
        lines.push('Estimated timeline: ' + engine.outputs.estimatedTimeline.months + ' months');
      }
    }
    lines.push('Note: Estimated demonstration values — verify in formal assessment.');
    return lines.join('\n');
  }

  function buildRequestUrl() {
    var ctx = loadCtx();
    var params = new URLSearchParams({ source: 'public-funnel' });
    var score = (ctx.assessment && ctx.assessment.results && ctx.assessment.results.executionScore && ctx.assessment.results.executionScore.value)
      || (ctx.calculator && ctx.calculator.results && ctx.calculator.results.executionScore && ctx.calculator.results.executionScore.value);
    if (score != null) params.set('executionScore', String(score));
    if (ctx.calculator && ctx.calculator.results && ctx.calculator.results.recoverableValue) {
      params.set('recoverableValue', String(ctx.calculator.results.recoverableValue.value));
    }
    if (ctx.assessment && ctx.assessment.results && ctx.assessment.results.pilotRecommendation) {
      params.set('pilotReadiness', ctx.assessment.results.pilotRecommendation.readiness);
    }
    if (ctx.calculator && ctx.calculator.results && ctx.calculator.results.estimatedExecutionLoss) {
      params.set('estimatedLoss', String(ctx.calculator.results.estimatedExecutionLoss.value));
    }
    if (ctx.engine && ctx.engine.completed) params.set('engineDemo', '1');
    if (ctx.engine && ctx.engine.missionText) params.set('mission', ctx.engine.missionText.slice(0, 120));
    return '/request?' + params.toString();
  }

  function buildOneUrl() {
    var ctx = loadCtx();
    var params = new URLSearchParams({ source: 'executia-entry-funnel' });
    var score = (ctx.assessment && ctx.assessment.results && ctx.assessment.results.executionScore && ctx.assessment.results.executionScore.value)
      || (ctx.calculator && ctx.calculator.results && ctx.calculator.results.executionScore && ctx.calculator.results.executionScore.value);
    if (score != null) params.set('executionScore', String(score));
    if (ctx.assessment && ctx.assessment.inputs && ctx.assessment.inputs.organization) {
      params.set('organization', ctx.assessment.inputs.organization);
    }
    if (ctx.engine && ctx.engine.missionText) params.set('mission', ctx.engine.missionText.slice(0, 120));
    return 'https://one.executia.io/?' + params.toString();
  }

  function prefillRequest(form) {
    if (!form) return;
    var ctx = loadCtx();
    var org = form.querySelector('#organization');
    var operator = form.querySelector('#operator');
    var email = form.querySelector('#email');
    var sector = form.querySelector('#sector');
    var context = form.querySelector('#context');
    if (ctx.assessment && ctx.assessment.inputs) {
      if (org && ctx.assessment.inputs.organization) org.value = ctx.assessment.inputs.organization;
      if (operator && ctx.assessment.inputs.contact) operator.value = ctx.assessment.inputs.contact;
      if (email && ctx.assessment.inputs.email) email.value = ctx.assessment.inputs.email;
      if (sector && ctx.assessment.inputs.executionDomain) {
        for (var i = 0; i < sector.options.length; i += 1) {
          if (sector.options[i].value === ctx.assessment.inputs.executionDomain) {
            sector.value = ctx.assessment.inputs.executionDomain;
            break;
          }
        }
      }
    }
    // BACKLOG-660 — never write calculator/funnel numbers into visitor's own-words field.
    // (context stays empty for the visitor.)

    // Calculator → editable summary above the form (URL params and/or session).
    try {
      var params = new URLSearchParams(window.location.search || '');
      var source = params.get('source');
      var calc = ctx.calculator && ctx.calculator.results;
      var inputs = ctx.calculator && ctx.calculator.inputs;
      var fromCalc =
        source === 'calculator' ||
        source === 'execution-value-calculator' ||
        Boolean(calc);
      if (fromCalc) {
        var people =
          params.get('people') ||
          (inputs && (inputs.people != null ? inputs.people : inputs.employees));
        var currency = sanitizeCurrency(
          params.get('currency') || calculatorCurrency(ctx),
        );
        var annualLoss =
          params.get('annualLoss') ||
          (calc && (calc.annualLoss != null ? calc.annualLoss : calc.display && calc.display.annualLoss));
        var hours =
          params.get('hours') ||
          (calc && calc.hoursPerYear);
        var hasFigure = Boolean(people) || (annualLoss != null && annualLoss !== '') || (hours != null && hours !== '');
        if (hasFigure) setCalculatorSummary(form, buildCalculatorLine(people, annualLoss, hours, currency));
      }
    } catch (_e) {}
  }

  function wirePilotLinks() {
    var cta = document.getElementById('ev-cta-pilot-request');
    if (cta && ctxHasAssessment()) cta.href = buildRequestUrl();
    document.querySelectorAll('[data-funnel-request]').forEach(function (el) {
      if (ctxHasAssessment()) el.href = buildRequestUrl();
    });
  }

  function wireOneLinks() {
    if (!ctxHasAssessment()) return;
    var url = buildOneUrl();
    document.querySelectorAll('[data-funnel-one]').forEach(function (el) {
      el.href = url;
    });
  }

  function ctxHasAssessment() {
    var ctx = loadCtx();
    return ctx.assessment && ctx.assessment.results && ctx.assessment.results.ok;
  }

  function refreshEngineHandoff() {
    var banner = document.getElementById('ev-engine-handoff');
    if (banner) {
      banner.hidden = true;
      banner.innerHTML = '';
    }
  }

  window.EXECUTIA_PUBLIC_FUNNEL = {
    loadCtx: loadCtx,
    buildRequestUrl: buildRequestUrl,
    buildOneUrl: buildOneUrl,
    prefillRequest: prefillRequest,
    wirePilotLinks: wirePilotLinks,
    wireOneLinks: wireOneLinks,
    wirePilotBanner: wirePilotBanner,
    wireOneBanner: wireOneBanner,
    refreshEngineHandoff: refreshEngineHandoff,
    ENGINE_RUN_KEY: ENGINE_RUN_KEY,
  };

  function wirePilotBanner() {
    var host = document.getElementById('ev-pilot-handoff');
    if (host) {
      host.hidden = true;
      host.innerHTML = '';
    }
  }

  function wireOneBanner() {
    var banner = document.getElementById('ev-one-handoff');
    if (!banner || !ctxHasAssessment()) return;
    var ctx = loadCtx();
    var calc = ctx.calculator && ctx.calculator.results;
    var loss = null;
    var cur = calculatorCurrency(ctx);
    if (calc && calc.annualLoss != null) loss = 'Estimated annual loss ' + fmtMoney(calc.annualLoss, cur);
    else if (calc && calc.estimatedExecutionLoss && calc.estimatedExecutionLoss.value != null) {
      loss = 'Estimated execution loss ' + fmtMoney(calc.estimatedExecutionLoss.value, cur);
    }
    var mission = (ctx.engine && ctx.engine.missionText) || 'Assessment mission context preserved';
    banner.hidden = false;
    banner.className = 'evc-handoff';
    banner.textContent = '';
    var strong = document.createElement('strong');
    strong.textContent = 'Funnel context preserved:';
    banner.appendChild(strong);
    banner.appendChild(
      document.createTextNode(
        ' ' + (loss ? loss + ' · ' : '') + 'Mission: ' + String(mission).slice(0, 80) + '… · Sign in without re-entering assessment data.',
      ),
    );
  }

  document.addEventListener('DOMContentLoaded', function () {
    prefillRequest(document.getElementById('request-form'));
    wirePilotLinks();
    wireOneLinks();
    wirePilotBanner();
    wireOneBanner();
    refreshEngineHandoff();
  });
})();
