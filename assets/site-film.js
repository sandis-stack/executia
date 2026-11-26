/**
 * BACKLOG-888 — site films (homepage + /pilot).
 * Markup autoplays muted + loops (native). This file adds: pause/play button (WCAG 2.2.2),
 * sound button (only when the markup has one = the file has an audio track), pause while off-screen,
 * reduced-motion → poster only (no autoplay; native controls so the visitor can start it on purpose).
 * Sound is never on without a tap.
 */
(function () {
  'use strict';
  var mqReduce = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };

  function setLabel(btn, state, label) {
    btn.setAttribute('data-state', state);
    btn.setAttribute('aria-label', label);
  }

  function init(root) {
    var video = root.querySelector('video');
    if (!video) return;
    var playBtn = root.querySelector('[data-site-film-play]');
    var soundBtn = root.querySelector('[data-site-film-sound]');
    var userPaused = false;
    var visible = true;

    function syncPlay() {
      if (!playBtn) return;
      if (video.paused) setLabel(playBtn, 'paused', 'Play film');
      else setLabel(playBtn, 'playing', 'Pause film');
    }
    function syncSound() {
      if (!soundBtn) return;
      var on = !video.muted && video.volume > 0;
      soundBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
      setLabel(soundBtn, on ? 'sound-on' : 'sound-off', on ? 'Turn sound off' : 'Turn sound on');
    }
    function tryPlay() {
      var p = video.play();
      if (p && typeof p.catch === 'function') p.catch(function () {});
    }

    if (mqReduce.matches) {
      video.removeAttribute('autoplay');
      video.setAttribute('controls', '');
      video.pause();
    }

    if (playBtn) {
      playBtn.hidden = false;
      playBtn.addEventListener('click', function () {
        if (video.paused) { userPaused = false; tryPlay(); }
        else { userPaused = true; video.pause(); }
      });
    }
    if (soundBtn) {
      soundBtn.hidden = false;
      soundBtn.addEventListener('click', function () {
        if (video.muted || video.volume === 0) {
          video.muted = false;
          video.volume = 1;
          if (video.paused) { userPaused = false; tryPlay(); }
        } else {
          video.muted = true;
        }
        syncSound();
      });
      video.addEventListener('volumechange', syncSound);
    }
    video.addEventListener('play', syncPlay);
    video.addEventListener('pause', syncPlay);
    syncPlay();
    syncSound();

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        visible = entries[entries.length - 1].isIntersecting;
        if (mqReduce.matches || userPaused) return;
        if (visible) { if (video.paused && video.readyState >= 1) tryPlay(); }
        else video.pause();
      }, { threshold: 0.15 }).observe(video);
    }

    var onReduce = function () {
      if (mqReduce.matches) { video.pause(); video.setAttribute('controls', ''); }
    };
    if (typeof mqReduce.addEventListener === 'function') mqReduce.addEventListener('change', onReduce);
  }

  function boot() {
    var roots = document.querySelectorAll('[data-site-film]');
    for (var i = 0; i < roots.length; i++) init(roots[i]);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
