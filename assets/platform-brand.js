/**
 * EXECUTIA global brand + footers.
 * Canonical: one compact institutional footer site-wide (BACKLOG-737).
 * Legal destination pages use the same compact footer (no separate legal-footer family).
 *
 * TASK-37: footers are also inlined in HTML for crawlers (SSR). mountFooter is a no-op when
 * the static footer is already present (no [data-platform-footer] mount left).
 * BACKLOG-660: compact band — desktop ≤160px, phone ≤360px.
 */
(function () {
  var LEGAL_NAV =
    '<a href="/privacy">Privacy</a>' +
    '<span class="legal-footer-sep" aria-hidden="true">\u00b7</span>' +
    '<a href="/terms">Terms</a>' +
    '<span class="legal-footer-sep" aria-hidden="true">\u00b7</span>' +
    '<a href="/cookies">Cookies</a>' +
    '<span class="legal-footer-sep" aria-hidden="true">\u00b7</span>' +
    '<a href="/gdpr">Data Protection</a>' +
    '<span class="legal-footer-sep" aria-hidden="true">\u00b7</span>' +
    '<a href="/contact">Contact</a>' +
    '<span class="legal-footer-sep" aria-hidden="true">\u00b7</span>' +
    '<a href="/about">About</a>';

  var LEGAL_COPY =
    '\u00a9 2026 EXECUTIA AS \u00b7 Org. no. 838 230 962';

  // BACKLOG-737 G3 — separators via ::before on following segments (never orphan · at line start/end).
  var LEGAL_LINE =
    '<span class="entry-footer-legal-seg">' +
    LEGAL_COPY +
    '</span>' +
    '<span class="entry-footer-legal-seg entry-footer-legal-seg--next">Lerkeveien 6B, 4314 Sandnes, Norway</span>' +
    '<span class="entry-footer-legal-seg entry-footer-legal-seg--next"><a href="mailto:contact@executia.io">contact@executia.io</a></span>';

  function renderBrandIdentity() {
    return (
      '<a class="brand shell-brand" href="/" aria-label="EXECUTIA home">' +
      '<svg class="brand-mark" viewBox="3 4 56 56" aria-hidden="true" focusable="false"><circle cx="10" cy="32" r="4" fill="#008C9C"/><path fill="currentColor" d="M24 8h32v8H32v12h20v8H32v12h24v8H24V36h-6v-8h6z"/></svg><span class="brand-main">EXECUTIA<span class="brand-tm">\u00ae</span></span></a>'
    );
  }

  /** Canonical platform footer — compact band (BACKLOG-660). */
  function renderInstitutionalFooter() {
    return (
      '<footer class="site-footer entry-footer" role="contentinfo" data-footer-ssr="true">' +
      '<div class="entry-footer-inner entry-footer-inner--compact">' +
      '<div class="entry-footer-brand-block">' +
      /* BACKLOG-740 K1 — lockup row: mark centres on wordmark only (not whole text block). */
      '<div class="entry-footer-lockup">' +
      '<svg class="entry-footer-mark" viewBox="3 4 56 56" aria-hidden="true" focusable="false"><circle cx="10" cy="32" r="4" fill="#008C9C"/><path fill="currentColor" d="M24 8h32v8H32v12h20v8H32v12h24v8H24V36h-6v-8h6z"/></svg>' +
      '<p class="entry-footer-brand">EXECUTIA<span class="brand-tm">\u00ae</span></p>' +
      '</div>' +
      '<div class="entry-footer-brand-text">' +
      '<p class="entry-footer-standard">EXECUTIA validates execution before it happens.</p>' +
      '<p class="entry-footer-model">Built around the Execution Integrity Model\u00ae</p>' +
      '</div>' +
      '</div>' +
      '<nav class="entry-footer-nav entry-footer-nav--inline" aria-label="Legal and contact">' +
      '<a href="/privacy">Privacy</a>' +
      '<a href="/terms">Terms</a>' +
      '<a href="/cookies">Cookies</a>' +
      '<a href="/gdpr">Data Protection</a>' +
      '<a href="/contact">Contact</a>' +
      '<a href="/about">About</a>' +
      '<a href="https://www.linkedin.com/in/sandis-boiko-189405281" target="_blank" rel="noopener noreferrer">LinkedIn</a>' +
      '</nav>' +
      '<p class="entry-footer-legal">' +
      LEGAL_LINE +
      '</p>' +
      '</div>' +
      '</footer>'
    );
  }

  /** BACKLOG-737 — legal pages use the same compact footer (alias). */
  function renderLegalFooter() {
    return renderInstitutionalFooter();
  }

  function resolveFooterVariant(mount) {
    return 'institutional';
  }

  window.EXECUTIA_BRAND = {
    renderBrandIdentity: renderBrandIdentity,
    renderInstitutionalFooter: renderInstitutionalFooter,
    renderLegalFooter: renderLegalFooter,
    /** @deprecated Use renderInstitutionalFooter — kept as alias for callers. */
    renderEntryFooter: renderInstitutionalFooter,
    /** @deprecated Legacy multi-column footer removed; alias to institutional. */
    renderPlatformFooter: renderInstitutionalFooter,
    mountFooter: function () {
      // Already server-rendered — leave alone (TASK-37 crawler SSR).
      if (document.querySelector('footer[data-footer-ssr="true"]')) return;
      var mount = document.querySelector('[data-platform-footer]');
      if (!mount) return;
      var variant = resolveFooterVariant(mount);
      mount.outerHTML = renderInstitutionalFooter();
    },
  };

  function bootFooter() {
    window.EXECUTIA_BRAND.mountFooter();
  }
  if (document.querySelector('[data-platform-footer]') || document.querySelector('footer[data-footer-ssr="true"]')) {
    bootFooter();
  } else if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootFooter);
  } else {
    bootFooter();
  }
})();
