/**
 * BACKLOG-576 N2 / #655 — show /pilot film when data-film-src is non-empty.
 * Prefer <source> children (responsive 4:5 / 16:9); do not force download before play
 * (preload=metadata only; no autoplay).
 */
(function () {
  function activateFilmSlot(section) {
    if (!section || section.dataset.filmActivated === '1') return;
    var src = String(section.getAttribute('data-film-src') || '').trim();
    if (!src) {
      section.hidden = true;
      return;
    }
    var video = section.querySelector('video');
    if (!video) return;
    var hasSources = video.querySelectorAll('source[src]').length > 0;
    if (!hasSources) {
      video.setAttribute('src', src);
    }
    video.setAttribute('controls', '');
    video.setAttribute('playsinline', '');
    video.setAttribute('preload', 'metadata');
    video.setAttribute('muted', '');
    video.removeAttribute('autoplay');
    section.hidden = false;
    section.dataset.filmActivated = '1';
  }

  function boot() {
    document.querySelectorAll('section.pf-film[data-film-src]').forEach(activateFilmSlot);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
