/**
 * BACKLOG-888 — site films (homepage + /pilot).
 * Markup has NO autoplay attribute (D849). This file:
 * - starts muted loop playback only when reduced motion is OFF and the frame is ≥15 % in view
 * - pauses when out of view (or when the visitor pauses)
 * - reduced motion: poster stays; our Play button starts on tap; no native controls;
 *   sound button (if present in markup) appears only while playing
 * - without JS: poster only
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
    var frame = root.querySelector('.site-film-frame') || video;
    var playBtn = root.querySelector('[data-site-film-play]');
    var soundBtn = root.querySelector('[data-site-film-sound]');
    var userPaused = false;
    var visible = false;

    // Ensure no native chrome and no autoplay attr leftovers.
    video.removeAttribute('autoplay');
    video.removeAttribute('controls');
    video.muted = true;
    video.loop = true;
    video.setAttribute('playsinline', '');
    video.playsInline = true;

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
    function syncSoundVisibility() {
      if (!soundBtn) return;
      // Reduced motion: sound only while playing. Default motion: always available.
      soundBtn.hidden = mqReduce.matches ? video.paused : false;
    }
    function tryPlay() {
      video.removeAttribute('controls');
      var p = video.play();
      if (p && typeof p.catch === 'function') p.catch(function () {});
    }
    function maybeAutoplay() {
      if (mqReduce.matches || userPaused || !visible) return;
      if (video.paused && video.readyState >= 1) tryPlay();
    }

    if (playBtn) {
      playBtn.hidden = false;
      playBtn.addEventListener('click', function () {
        if (video.paused) {
          userPaused = false;
          tryPlay();
        } else {
          userPaused = true;
          video.pause();
        }
        syncSoundVisibility();
      });
    }
    if (soundBtn) {
      syncSoundVisibility();
      soundBtn.addEventListener('click', function () {
        if (video.muted || video.volume === 0) {
          video.muted = false;
          video.volume = 1;
          if (video.paused) { userPaused = false; tryPlay(); }
        } else {
          video.muted = true;
        }
        syncSound();
        syncSoundVisibility();
      });
      video.addEventListener('volumechange', syncSound);
    }
    video.addEventListener('play', function () { syncPlay(); syncSoundVisibility(); });
    video.addEventListener('pause', function () { syncPlay(); syncSoundVisibility(); });
    syncPlay();
    syncSound();
    syncSoundVisibility();

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        var last = entries[entries.length - 1];
        // threshold 0.15 → isIntersecting means ≥15 % visible
        visible = last.isIntersecting;
        if (mqReduce.matches) return;
        if (userPaused) return;
        if (visible) maybeAutoplay();
        else video.pause();
      }, { threshold: 0.15 }).observe(frame);
    } else if (!mqReduce.matches) {
      visible = true;
      maybeAutoplay();
    }

    video.addEventListener('loadeddata', maybeAutoplay);
    video.addEventListener('canplay', maybeAutoplay);

    var onReduce = function () {
      video.removeAttribute('controls');
      if (mqReduce.matches) {
        userPaused = true;
        video.pause();
      } else {
        userPaused = false;
        maybeAutoplay();
      }
      syncSoundVisibility();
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
