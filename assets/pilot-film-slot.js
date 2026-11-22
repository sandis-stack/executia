/**
 * BACKLOG-576 N2 / #655 / #665C — show /pilot film when data-film-src is non-empty.
 * Prefer <source> children (responsive 4:5 / 16:9); do not force download before play
 * (preload=metadata only; no autoplay). Phone poster 4:5 via matchMedia.
 */
(function () {
  function syncPoster(video) {
    if (!video) return;
    var phone = video.getAttribute('data-poster-phone');
    var desk = video.getAttribute('data-poster-desk') || video.getAttribute('poster');
    if (!phone || !desk) return;
    var mq = window.matchMedia('(max-width: 767px)');
    function apply() {
      video.setAttribute('poster', mq.matches ? phone : desk);
    }
    apply();
    if (typeof mq.addEventListener === 'function') mq.addEventListener('change', apply);
    else if (typeof mq.addListener === 'function') mq.addListener(apply);
  }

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
    syncPoster(video);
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
