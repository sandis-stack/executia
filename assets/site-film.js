/**
 * BACKLOG-888 — site films (homepage + /pilot).
 * Markup has NO autoplay attribute (D849). This file:
 * - reveals the control row (D871: ships hidden → no-JS = poster only)
 * - starts muted loop playback only when reduced motion is OFF and the frame is ≥15 % in view
 * - pauses when out of view (or when the visitor pauses)
 * - reduced motion: poster stays; our Play button starts on tap; no native controls
 * - D870: play/pause is always the right-most control; sound (if present) sits to its left
 *   and appears only while playing — no empty reserved slot
 * - D890: preload stays "none" until play() resolves; a rejected play (NotAllowedError)
 *   before the first start calls video.load() so the poster art is never replaced by a blank frame
 * - D902: restorePoster()/load() ONLY for NotAllowedError when the film never played
 *   (playAllowed === false AND currentTime === 0). AbortError or any rejection after a start
 *   keeps the element as-is (position preserved; no load()).
 * - D968: .site-film-poster <img> is the above-fold LCP paint; .is-playing hides it once
 *   playback has started (or currentTime > 0). restorePoster() shows the img again.
 * - D968b: if the frame is already ≥15 % in view on the first IntersectionObserver
 *   callback (above-fold at load, e.g. /pilot), do NOT autoplay — wait for a tap.
 *   Above-fold autoplay was still selecting video.site-film-video as LCP (~2.4–3.0 s)
 *   after D968. Below-fold films (homepage) keep in-view autoplay after scroll.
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
    var controls = root.querySelector('.site-film-controls');
    var playBtn = root.querySelector('[data-site-film-play]');
    var soundBtn = root.querySelector('[data-site-film-sound]');
    var posterImg = root.querySelector('.site-film-poster');
    var userPaused = false;
    var visible = false;
    var playAllowed = false;
    var autoplayBlocked = false; // NotAllowedError — wait for a tap, do not retry-loop
    var sawFirstIntersection = false;
    var requireTapForStart = false; // D968b: above-fold at boot → tap only

    // D871 — reveal controls only when JS runs.
    if (controls) controls.hidden = false;

    // Ensure no native chrome and no autoplay attr leftovers.
    video.removeAttribute('autoplay');
    video.removeAttribute('controls');
    // D890 — keep poster until a play() actually resolves.
    video.preload = 'none';
    video.setAttribute('preload', 'none');
    // D968b — img is the painted poster; video poster attr would compete for LCP.
    video.removeAttribute('poster');
    video.muted = true;
    video.loop = true;
    video.setAttribute('playsinline', '');
    video.playsInline = true;

    function syncPoster() {
      // D968: show the LCP <img> until playback has actually started.
      if (!posterImg) return;
      var showPoster = video.paused && video.currentTime === 0 && !playAllowed;
      root.classList.toggle('is-playing', !showPoster);
    }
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
      // D870: sound only while playing (any motion preference); collapse when hidden.
      soundBtn.hidden = video.paused;
    }
    function restorePoster() {
      // Reload with preload=none so a blocked/failed play cannot leave a blank frame.
      playAllowed = false;
      try { video.pause(); } catch (e) {}
      try {
        video.preload = 'none';
        video.setAttribute('preload', 'none');
        video.load();
      } catch (e2) {}
      syncPlay();
      syncSoundVisibility();
      syncPoster();
    }
    function tryPlay() {
      video.removeAttribute('controls');
      // Allow the UA to fetch media only when we intentionally play.
      if (!playAllowed) {
        video.preload = 'metadata';
        video.setAttribute('preload', 'metadata');
      }
      var p = video.play();
      if (p && typeof p.then === 'function') {
        p.then(function () {
          playAllowed = true;
          autoplayBlocked = false;
        }).catch(function (err) {
          var name = err && err.name ? err.name : '';
          // D902: restore poster ONLY for NotAllowedError before the first start.
          // AbortError (e.g. IO pause during pending play) or any rejection after a start:
          // keep element as-is — no load(), position kept.
          if (name === 'NotAllowedError') {
            autoplayBlocked = true;
            if (!playAllowed && video.currentTime === 0) restorePoster();
          }
        });
      }
    }
    function maybeAutoplay() {
      if (mqReduce.matches || userPaused || !visible || autoplayBlocked) return;
      // D968b: above-fold at load → wait for tap so LCP stays on poster/text.
      if (requireTapForStart) return;
      // D890: with preload=none, readyState stays 0 until tryPlay arms metadata — still try.
      if (video.paused) tryPlay();
    }

    if (playBtn) {
      playBtn.addEventListener('click', function () {
        if (video.paused) {
          userPaused = false;
          autoplayBlocked = false; // user gesture — retry even after NotAllowedError
          requireTapForStart = false; // tap satisfies D968b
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
          if (video.paused) { userPaused = false; autoplayBlocked = false; tryPlay(); }
        } else {
          video.muted = true;
        }
        syncSound();
        syncSoundVisibility();
      });
      video.addEventListener('volumechange', syncSound);
    }
    video.addEventListener('play', function () { syncPlay(); syncSoundVisibility(); syncPoster(); });
    video.addEventListener('pause', function () { syncPlay(); syncSoundVisibility(); syncPoster(); });
    syncPlay();
    syncSound();
    syncSoundVisibility();
    syncPoster();

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        var last = entries[entries.length - 1];
        // threshold 0.15 → isIntersecting means ≥15 % visible
        visible = last.isIntersecting;
        if (!sawFirstIntersection) {
          sawFirstIntersection = true;
          // D968b: already on screen at boot → do not autoplay (LCP).
          if (visible) requireTapForStart = true;
        }
        if (mqReduce.matches) return;
        if (userPaused) return;
        if (visible) maybeAutoplay();
        else video.pause();
      }, { threshold: 0.15 }).observe(frame);
    } else if (!mqReduce.matches) {
      // No IO: treat as above-fold → tap only (safe for LCP).
      visible = true;
      requireTapForStart = true;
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
