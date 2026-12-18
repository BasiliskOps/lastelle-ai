(function () {
  var docEl = document.documentElement;
  var curtain = document.getElementById('void-curtain');
  var canvas = document.getElementById('void-canvas');
  var logoImg = document.getElementById('void-logo-img');

  if (!curtain) {
    docEl.classList.remove('is-entering');
    return;
  }

  var STAR_AXIS_Y_RATIO = 1100 / 4467; // Exact horizontal arm center of official standalone mark
  var MIN_HOLD_MS = 560;               // Unhurried, poised arrival on the crisp standalone star
  var BURST_DURATION_MS = 2480;        // Deliberate ~3.04s luxury cadence
  var MAX_WAIT_MS = 2400;
  var SECONDARY_GRACE_MS = 450;
  var MAX_TOTAL_LIFETIME_MS = 7000;

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }
  function easeOutQuad(t) {
    return 1 - (1 - t) * (1 - t);
  }
  function easeInCubic(t) {
    return t * t * t;
  }
  function easeOutCubic(t) {
    var inv = 1 - t;
    return 1 - inv * inv * inv;
  }
  function easeInOutCubic(t) {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }
  function easeOutQuart(t) {
    var inv = 1 - t;
    return 1 - inv * inv * inv * inv;
  }

  function decodeImg(img) {
    if (!img) return Promise.resolve();
    if (img.complete && img.naturalWidth > 0) {
      return typeof img.decode === 'function'
        ? img.decode().catch(function () {})
        : Promise.resolve();
    }
    return new Promise(function (resolve) {
      var settled = false;
      function done() {
        if (settled) return;
        settled = true;
        if (typeof img.decode === 'function' && img.naturalWidth > 0) {
          img.decode().catch(function () {}).then(resolve);
        } else {
          resolve();
        }
      }
      img.addEventListener('load', done, { once: true });
      img.addEventListener('error', done, { once: true });
    });
  }

  function timeoutPromise(ms) {
    return new Promise(function (resolve) {
      window.setTimeout(resolve, ms);
    });
  }

  function setThemeColor(hex) {
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', hex);
  }

  function unlockPage() {
    if (docEl.classList.contains('is-entering')) {
      docEl.classList.remove('is-entering');
      setThemeColor('#F2F2F0');
      if (window.location.hash) {
        var target = null;
        try {
          target = document.querySelector(window.location.hash);
        } catch (e) {}
        if (target && typeof target.scrollIntoView === 'function') {
          target.scrollIntoView({ behavior: 'auto' });
        }
      }
    }
  }

  function releaseOffscreenBuffers() {
    var buffers = [crispLogoCanvas, logoBloomCanvas, starWorkCanvas, bloomWorkCanvas];
    for (var i = 0; i < buffers.length; i++) {
      if (buffers[i]) {
        buffers[i].width = 0;
        buffers[i].height = 0;
      }
    }
    crispLogoCanvas = null;
    logoBloomCanvas = null;
    starWorkCanvas = null;
    starWorkCtx = null;
    bloomWorkCanvas = null;
    bloomWorkCtx = null;
    lastLogoPixelW = 0;
    lastLogoPixelH = 0;
  }

  function finishAndCleanup() {
    unlockPage();
    releaseOffscreenBuffers();
    if (canvas) {
      canvas.width = 0;
      canvas.height = 0;
    }
    if (curtain && curtain.parentNode) {
      curtain.classList.add('is-done');
      curtain.parentNode.removeChild(curtain);
    }
  }

  function waitForSiteReadiness() {
    var fontsReady =
      document.fonts && document.fonts.ready
        ? document.fonts.ready.catch(function () {})
        : Promise.resolve();

    var criticalImages = [
      logoImg,
      document.querySelector('.brand-img'),
      document.querySelector('.hero-plate'),
      document.querySelector('.contact-emblem')
    ];

    var secondaryImages = [
      document.querySelector('.about-plate'),
      document.querySelector('.footer-plate')
    ];

    var criticalReady = Promise.all(
      [fontsReady].concat(criticalImages.map(decodeImg))
    );

    var secondaryReady = Promise.all(secondaryImages.map(decodeImg));

    var combined = criticalReady.then(function () {
      return Promise.race([secondaryReady, timeoutPromise(SECONDARY_GRACE_MS)]);
    });

    return Promise.race([combined, timeoutPromise(MAX_WAIT_MS)]);
  }

  // Progressive 2x mipmap downscaler so the 2048x4467 official mark stays laser-crisp at every edge (zero aliasing!)
  function buildMipmappedLogo(img, targetW, targetH, scaleDpr) {
    var tw = Math.max(1, Math.round(targetW * scaleDpr));
    var th = Math.max(1, Math.round(targetH * scaleDpr));
    var cur = img;
    var cw = img.naturalWidth;
    var ch = img.naturalHeight;

    while (cw * 0.5 > tw * 1.15 && ch * 0.5 > th * 1.15) {
      var nw = Math.max(tw, Math.round(cw * 0.5));
      var nh = Math.max(th, Math.round(ch * 0.5));
      var step = document.createElement('canvas');
      step.width = nw;
      step.height = nh;
      var sctx = step.getContext('2d');
      if (!sctx) break;
      sctx.imageSmoothingEnabled = true;
      sctx.imageSmoothingQuality = 'high';
      sctx.drawImage(cur, 0, 0, nw, nh);
      cur = step;
      cw = nw;
      ch = nh;
    }

    var finalCanvas = document.createElement('canvas');
    finalCanvas.width = tw;
    finalCanvas.height = th;
    var fctx = finalCanvas.getContext('2d');
    if (fctx) {
      fctx.imageSmoothingEnabled = true;
      fctx.imageSmoothingQuality = 'high';
      fctx.drawImage(cur, 0, 0, tw, th);
    }
    return finalCanvas;
  }

  if (!canvas || !canvas.getContext) {
    var startFallback = performance.now();
    waitForSiteReadiness().then(function () {
      var remaining = Math.max(0, 320 - (performance.now() - startFallback));
      window.setTimeout(function () {
        unlockPage();
        curtain.classList.add('is-reduced-fade');
        window.setTimeout(finishAndCleanup, 380);
      }, remaining);
    });
    return;
  }

  var ctx = canvas.getContext('2d', { alpha: true });
  if (!ctx) {
    waitForSiteReadiness().then(finishAndCleanup);
    return;
  }

  var vw = 0;
  var vh = 0;
  var dpr = 1;
  var logoX = 0;
  var logoY = 0;
  var logoW = 0;
  var logoH = 0;
  var cx = 0;
  var horizonY = 0;

  var crispLogoCanvas = null; // Multi-step mipmapped official mark at exact device pixels
  var logoBloomCanvas = null; // Cohesive self-emitted incandescent white bloom of the exact star geometry
  var starWorkCanvas = null;  // Scratch buffer for unified radial/anisotropic starlight decay
  var starWorkCtx = null;
  var bloomWorkCanvas = null; // Scratch buffer so bloom extinguishes identically with the star geometry
  var bloomWorkCtx = null;
  var lastLogoPixelW = 0;
  var lastLogoPixelH = 0;
  var BLOOM_PAD_CSS = 28;     // Padding around logo for soft cohesive self-emission glow
  var MAX_CANVAS_PIXELS = 9000000; // Keeps Retina crisp on laptops/phones while bounding VRAM on 4K/5K displays

  var booted = false;
  var finished = false;
  var siteReady = false;
  var burstStarted = false;
  var burstStartTime = 0;
  var holdStartTime = performance.now();
  var releasedPage = false;
  var rafId = 0;
  var failsafeTimer = 0;

  // Strictly mirror-symmetric physical lens dispersion palette
  var CHAMPAGNE_RGB = [242, 214, 166]; // Brushed champagne-silver inner refraction
  var COBALT_RGB = [28, 110, 232];     // Lastelle mineral cobalt outer refraction

  function measureLayout() {
    vw = Math.max(1, window.innerWidth);
    vh = Math.max(1, window.innerHeight);
    var rawDpr = Math.min(window.devicePixelRatio || 1, 2.5);
    var maxSafeDpr = Math.sqrt(MAX_CANVAS_PIXELS / (vw * vh));
    dpr = Math.max(1, Math.min(rawDpr, maxSafeDpr));
    canvas.width = Math.max(1, Math.round(vw * dpr));
    canvas.height = Math.max(1, Math.round(vh * dpr));

    var rect = logoImg ? logoImg.getBoundingClientRect() : null;
    if (rect && rect.width > 10 && rect.height > 10) {
      logoW = rect.width;
      logoH = rect.height;
      logoX = rect.left;
      logoY = rect.top;
    } else {
      logoH = clamp(vh * 0.24, 148, 236);
      logoW = logoH * (2048 / 4467);
      logoX = (vw - logoW) * 0.5;
      logoY = (vh - logoH) * 0.5;
    }

    // Snap logo origin to exact device pixels so thin star needles & rings stay razor-crisp
    logoX = Math.round(logoX * dpr) / dpr;
    logoY = Math.round(logoY * dpr) / dpr;
    logoW = Math.round(logoW * dpr) / dpr;
    logoH = Math.round(logoH * dpr) / dpr;

    cx = logoX + logoW * 0.5;
    horizonY = logoY + logoH * STAR_AXIS_Y_RATIO;

    var targetPxW = Math.max(1, Math.round(logoW * dpr));
    var targetPxH = Math.max(1, Math.round(logoH * dpr));

    if (
      logoImg &&
      logoImg.naturalWidth > 0 &&
      (targetPxW !== lastLogoPixelW || targetPxH !== lastLogoPixelH)
    ) {
      releaseOffscreenBuffers();
      lastLogoPixelW = targetPxW;
      lastLogoPixelH = targetPxH;

      crispLogoCanvas = buildMipmappedLogo(logoImg, logoW, logoH, dpr);
      starWorkCanvas = document.createElement('canvas');
      starWorkCanvas.width = crispLogoCanvas.width;
      starWorkCanvas.height = crispLogoCanvas.height;
      starWorkCtx = starWorkCanvas.getContext('2d');

      // Pre-render cohesive self-emitted incandescent white bloom directly from the mipmapped star geometry
      var padPx = Math.round(BLOOM_PAD_CSS * dpr);
      logoBloomCanvas = document.createElement('canvas');
      logoBloomCanvas.width = crispLogoCanvas.width + padPx * 2;
      logoBloomCanvas.height = crispLogoCanvas.height + padPx * 2;
      var bctx = logoBloomCanvas.getContext('2d');
      if (bctx) {
        bctx.save();
        bctx.shadowColor = 'rgba(255, 252, 245, 0.92)';
        bctx.shadowBlur = Math.round(10 * dpr);
        bctx.drawImage(crispLogoCanvas, padPx, padPx);
        bctx.shadowColor = 'rgba(242, 214, 166, 0.42)';
        bctx.shadowBlur = Math.round(22 * dpr);
        bctx.drawImage(crispLogoCanvas, padPx, padPx);
        bctx.restore();
      }
      bloomWorkCanvas = document.createElement('canvas');
      bloomWorkCanvas.width = logoBloomCanvas.width;
      bloomWorkCanvas.height = logoBloomCanvas.height;
      bloomWorkCtx = bloomWorkCanvas.getContext('2d');
    }
  }

  function drawSolidVoid() {
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, vw, vh);
    ctx.restore();
  }

  function makeHorizontalFadeGradient(halfSpan, rgb, peakAlpha) {
    var grad = ctx.createLinearGradient(cx - halfSpan, horizonY, cx + halfSpan, horizonY);
    var c0 = 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',0)';
    var cMid = 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',' + (peakAlpha * 0.68).toFixed(4) + ')';
    var cPeak = 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',' + peakAlpha.toFixed(4) + ')';
    grad.addColorStop(0.0, c0);
    grad.addColorStop(0.14, cMid);
    grad.addColorStop(0.36, cPeak);
    grad.addColorStop(0.5, cPeak);
    grad.addColorStop(0.64, cPeak);
    grad.addColorStop(0.86, cMid);
    grad.addColorStop(1.0, c0);
    return grad;
  }

  function drawHorizontalLightSpindle(halfSpan, halfHeight, rgb, alpha, yCenter) {
    if (halfSpan <= 1.5 || halfHeight <= 0.08 || alpha <= 0.002) return;
    var yc = typeof yCenter === 'number' ? yCenter : horizonY;
    var left = cx - halfSpan;
    var right = cx + halfSpan;
    var grad = ctx.createLinearGradient(left, yc, right, yc);
    var r = rgb[0], g = rgb[1], b = rgb[2];
    grad.addColorStop(0.0, 'rgba(' + r + ',' + g + ',' + b + ',0)');
    grad.addColorStop(0.12, 'rgba(' + r + ',' + g + ',' + b + ',' + (alpha * 0.56).toFixed(4) + ')');
    grad.addColorStop(0.32, 'rgba(' + r + ',' + g + ',' + b + ',' + (alpha * 0.94).toFixed(4) + ')');
    grad.addColorStop(0.5, 'rgba(' + r + ',' + g + ',' + b + ',' + alpha.toFixed(4) + ')');
    grad.addColorStop(0.68, 'rgba(' + r + ',' + g + ',' + b + ',' + (alpha * 0.94).toFixed(4) + ')');
    grad.addColorStop(0.88, 'rgba(' + r + ',' + g + ',' + b + ',' + (alpha * 0.56).toFixed(4) + ')');
    grad.addColorStop(1.0, 'rgba(' + r + ',' + g + ',' + b + ',0)');

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(left, yc);
    ctx.quadraticCurveTo(cx, yc - halfHeight, right, yc);
    ctx.quadraticCurveTo(cx, yc + halfHeight, left, yc);
    ctx.closePath();
    ctx.fill();
  }

  function drawSymmetricStreamlinedPair(halfSpan, yOffset, waveAmp, freq, speed, phase, p, rgb, alphaWide, alphaMid, alphaFine, wWide, wMid, wFine) {
    if (halfSpan < 16 || alphaFine <= 0.003) return;
    var steps = 120;
    var xStart = cx - halfSpan;
    var xEnd = cx + halfSpan;

    for (var sign = -1; sign <= 1; sign += 2) {
      ctx.beginPath();
      for (var i = 0; i <= steps; i++) {
        var frac = i / steps;
        var s = frac * 2 - 1;
        var d = Math.abs(s);
        var x = xStart + (xEnd - xStart) * frac;

        var env = Math.pow(Math.sin(Math.PI * Math.pow(d, 0.82)), 1.45);
        var ripple = Math.sin(d * freq - p * speed + phase);

        var y = horizonY + sign * (yOffset * env + ripple * waveAmp * env);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }

      ctx.strokeStyle = makeHorizontalFadeGradient(halfSpan, rgb, alphaWide);
      ctx.lineWidth = wWide;
      ctx.stroke();

      ctx.strokeStyle = makeHorizontalFadeGradient(halfSpan, rgb, alphaMid);
      ctx.lineWidth = wMid;
      ctx.stroke();

      ctx.strokeStyle = makeHorizontalFadeGradient(halfSpan, rgb, alphaFine);
      ctx.lineWidth = wFine;
      ctx.stroke();
    }
  }

  // Applies the exact same physical extinction mask to both the crisp star and its self-emitted bloom
  // so the logo and its light behave as ONE single physical luminous body (zero separate-asset seam, zero round-dot swap).
  function applyUnifiedStarMask(targetCtx, width, height, localCx, localCy, radiusX, radiusY, opacity) {
    targetCtx.save();
    targetCtx.globalCompositeOperation = 'destination-in';
    targetCtx.translate(localCx, localCy);
    targetCtx.scale(1, radiusY / Math.max(1, radiusX));
    var maskGrad = targetCtx.createRadialGradient(0, 0, 0, 0, 0, radiusX);
    maskGrad.addColorStop(0.0, 'rgba(255,255,255,' + opacity.toFixed(4) + ')');
    maskGrad.addColorStop(0.32, 'rgba(255,255,255,' + (0.94 * opacity).toFixed(4) + ')');
    maskGrad.addColorStop(0.60, 'rgba(255,255,255,' + (0.50 * opacity).toFixed(4) + ')');
    maskGrad.addColorStop(0.84, 'rgba(255,255,255,' + (0.12 * opacity).toFixed(4) + ')');
    maskGrad.addColorStop(1.0, 'rgba(255,255,255,0)');
    targetCtx.fillStyle = maskGrad;
    targetCtx.beginPath();
    targetCtx.arc(0, 0, radiusX, 0, Math.PI * 2);
    targetCtx.fill();
    targetCtx.restore();
  }

  // Unified Starlight Physics (one coherent incandescent light object from frame 0 straight into the surgical horizontal line):
  // 1. Entire mark glows with the exact same cohesive incandescent white light as the horizontal line.
  // 2. Distant starlight (tail tip -> lower tail -> outer reticle -> diagonal rays) extinguishes radially inward first.
  // 3. As the outer starlight finishes retracting, the vertical extinction smoothly narrows onto the star's own horizontal arms
  //    while those exact horizontal arms ignite directly into the streamlined surgical horizontal line (zero round-dot swap!).
  function drawStarlightCollapse(holdSec, u) {
    if (u >= 0.38 || !crispLogoCanvas || !starWorkCtx) return;

    var pulse = 0.5 + 0.5 * Math.sin(holdSec * 2.0);
    var sw = starWorkCanvas.width;
    var sh = starWorkCanvas.height;
    var localCx = sw * 0.5;
    var localCy = sh * STAR_AXIS_Y_RATIO;

    // Phase A (u = 0.00 -> 0.28): Radial extinction pulls distant tail & outer rings inward toward the inner star
    var radialT = clamp(u / 0.28, 0, 1);
    var radialEase = easeInOutCubic(radialT);

    // Phase B (u = 0.18 -> 0.36): Vertical limbs softly extinguish straight into the horizontal star axis (never a round dot!)
    var horizMergeT = clamp((u - 0.18) / 0.18, 0, 1);
    var horizEase = easeInOutCubic(horizMergeT);

    // Final smooth handoff of the inner star silhouette into the razor horizontal line (u = 0.26 -> 0.38)
    var handoffFade = 1 - easeInOutCubic(clamp((u - 0.26) / 0.12, 0, 1));
    if (handoffFade <= 0.002) return;

    // Compute unified physical light field radii (in device pixels):
    // Horizontal radius contracts only down to the star's own horizontal arm reach (~0.55 * sw), then stays open into the burst!
    // Vertical radius contracts smoothly all the way down into the razor horizontal axis.
    var maxReach = sh * 1.48;
    var innerStarR = sw * 0.56;
    var radiusX = maxReach * Math.pow(innerStarR / maxReach, Math.pow(radialEase, 0.85));
    var minVertR = Math.max(3, sw * 0.045);
    var radiusY = radiusX * (1 - horizEase) + minVertR * horizEase;

    // 1. Prepare masked crisp star emission
    starWorkCtx.save();
    starWorkCtx.setTransform(1, 0, 0, 1, 0, 0);
    starWorkCtx.globalCompositeOperation = 'source-over';
    starWorkCtx.clearRect(0, 0, sw, sh);
    starWorkCtx.drawImage(crispLogoCanvas, 0, 0);
    if (u > 0.001) {
      applyUnifiedStarMask(starWorkCtx, sw, sh, localCx, localCy, radiusX, radiusY, handoffFade);
    }
    starWorkCtx.restore();

    // 2. Prepare identically masked self-emitted incandescent white bloom (exact same light temperature & geometry!)
    if (logoBloomCanvas && bloomWorkCtx) {
      var padPx = Math.round(BLOOM_PAD_CSS * dpr);
      var bw = bloomWorkCanvas.width;
      var bh = bloomWorkCanvas.height;
      bloomWorkCtx.save();
      bloomWorkCtx.setTransform(1, 0, 0, 1, 0, 0);
      bloomWorkCtx.globalCompositeOperation = 'source-over';
      bloomWorkCtx.clearRect(0, 0, bw, bh);
      bloomWorkCtx.drawImage(logoBloomCanvas, 0, 0);
      if (u > 0.001) {
        applyUnifiedStarMask(
          bloomWorkCtx,
          bw,
          bh,
          localCx + padPx,
          localCy + padPx,
          radiusX + padPx * 0.65,
          radiusY + padPx * (0.65 * (1 - horizEase) + 0.12 * horizEase),
          handoffFade
        );
      }
      bloomWorkCtx.restore();

      // Subtle atmospheric luminescence strictly coupled to the star's own self-emission
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = (0.58 + 0.08 * pulse + 0.28 * radialEase) * handoffFade;
      ctx.drawImage(
        bloomWorkCanvas,
        0, 0, bw, bh,
        logoX - BLOOM_PAD_CSS, logoY - BLOOM_PAD_CSS, logoW + BLOOM_PAD_CSS * 2, logoH + BLOOM_PAD_CSS * 2
      );
      ctx.restore();
    }

    // 3. Draw the razor-crisp unified white star geometry on top
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(starWorkCanvas, 0, 0, sw, sh, logoX, logoY, logoW, logoH);
    ctx.restore();

    // 4. Cohesive incandescent white highlight building seamlessly along the star's own horizontal axis
    //    right as the vertical limbs extinguish and hand off continuously into the surgical horizontal line
    var axisCharge = easeInOutCubic(clamp((u - 0.10) / 0.16, 0, 1)) * handoffFade;
    if (axisCharge > 0.004) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      var armHalf = logoW * (0.48 + 0.14 * horizEase);
      drawHorizontalLightSpindle(armHalf, 4.2 * (1 - 0.4 * horizEase), [255, 250, 242], 0.42 * axisCharge);
      drawHorizontalLightSpindle(armHalf, 1.8, [255, 255, 255], 0.88 * axisCharge);
      ctx.restore();
    }
  }

  // Phase 2: Streamlined razor-thin surgical horizontal line extending seamlessly from the star's own horizontal arms
  // with strictly mirror-symmetric Champagne Silver (inner) + Mineral Cobalt (outer) on BOTH edges.
  function drawStreamlinedHorizonLine(u) {
    // Ignites continuously from the star's own horizontal arm reach (u = 0.22) — zero gap, zero separate burst pop!
    // Absorbs cleanly into the LOCKED pure-white luminance flood BEFORE the site opens (u < 0.75).
    if (u < 0.22 || u >= 0.75) return;
    var p = clamp((u - 0.22) / 0.53, 0, 1);

    // Extends continuously outward from the star's exact horizontal arm half-width (logoW * 0.48) to full viewport span
    var startHalf = logoW * 0.48;
    var maxHalf = Math.max(cx, vw - cx) * 0.99;
    var glideT = clamp(p * 1.65, 0, 1);
    var reachNorm = 1 - Math.pow(1 - glideT, 3.0);
    var halfSpan = startHalf + (maxHalf - startHalf) * reachNorm;

    var rise = easeInOutCubic(clamp(p / 0.18, 0, 1));
    var floodAbsorb = 1 - easeInOutCubic(clamp((u - 0.63) / 0.12, 0, 1));
    var energy = rise * floodAbsorb;
    if (energy <= 0.002) return;

    var shimmerPresence = easeOutCubic(clamp((p - 0.08) / 0.30, 0, 1));

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // 1. Streamlined Elliptical Brilliance Envelope tightly hugging the surgical line (never bloated!)
    var veilH = clamp(vh * 0.036, 20, 34);
    ctx.save();
    ctx.translate(cx, horizonY);
    ctx.scale(halfSpan / Math.max(1, veilH), 1);
    var veilGrad = ctx.createRadialGradient(0, 0, 0, 0, 0, veilH);
    veilGrad.addColorStop(0.0, 'rgba(255,255,255,' + (0.34 * energy).toFixed(4) + ')');
    veilGrad.addColorStop(0.28, 'rgba(242,214,166,' + (0.24 * energy).toFixed(4) + ')');
    veilGrad.addColorStop(0.62, 'rgba(28,110,232,' + (0.20 * energy).toFixed(4) + ')');
    veilGrad.addColorStop(1.0, 'rgba(0,0,0,0)');
    ctx.fillStyle = veilGrad;
    ctx.beginPath();
    ctx.arc(0, 0, veilH, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 2. Strictly Mirror-Symmetric Champagne-Silver (inner) & Mineral-Cobalt (outer) on BOTH upper & lower edges
    var dispEnergy = energy * (0.55 + 0.45 * shimmerPresence);

    drawHorizontalLightSpindle(halfSpan * 0.96, 4.4, COBALT_RGB, 0.34 * dispEnergy, horizonY - 6.2);
    drawHorizontalLightSpindle(halfSpan * 0.96, 4.4, COBALT_RGB, 0.34 * dispEnergy, horizonY + 6.2);

    drawHorizontalLightSpindle(halfSpan * 0.94, 2.4, CHAMPAGNE_RGB, 0.40 * dispEnergy, horizonY - 2.6);
    drawHorizontalLightSpindle(halfSpan * 0.94, 2.4, CHAMPAGNE_RGB, 0.40 * dispEnergy, horizonY + 2.6);

    drawSymmetricStreamlinedPair(
      halfSpan * 0.95,
      6.0,
      2.6 * shimmerPresence,
      4.2,
      3.2,
      0.7,
      p,
      COBALT_RGB,
      0.11 * dispEnergy,
      0.30 * dispEnergy,
      0.64 * dispEnergy,
      8.5,
      2.4,
      0.95
    );

    drawSymmetricStreamlinedPair(
      halfSpan * 0.91,
      2.6,
      1.4 * shimmerPresence,
      5.4,
      3.8,
      2.1,
      p,
      CHAMPAGNE_RGB,
      0.10 * dispEnergy,
      0.28 * dispEnergy,
      0.62 * dispEnergy,
      5.5,
      1.8,
      0.85
    );

    // 3. THE STREAMLINED RAZOR-THIN SURGICAL INCANDESCENT WHITE LINE
    drawHorizontalLightSpindle(halfSpan * 0.985, 3.2, [255, 250, 242], 0.46 * energy);
    drawHorizontalLightSpindle(halfSpan * 0.994, 1.5, [255, 255, 255], 0.92 * energy);
    drawHorizontalLightSpindle(halfSpan * 1.0, 0.95, [255, 255, 255], energy);

    ctx.strokeStyle = makeHorizontalFadeGradient(halfSpan, [255, 255, 255], 0.98 * energy);
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(cx - halfSpan, horizonY);
    ctx.lineTo(cx + halfSpan, horizonY);
    ctx.stroke();

    ctx.restore();
  }

  // Phase 3 & 4: Seamless wide optical luminance flood from the surgical line into pure #FFFFFF
  // (no chunky expanding bar), then serene exposure settle straight into the 100%-loaded #F2F2F0 site.
  function drawLuminanceSpawn(u) {
    if (u < 0.61) return;

    var floodT = clamp((u - 0.61) / 0.17, 0, 1);
    var settleT = clamp((u - 0.78) / 0.22, 0, 1);
    var whiteFieldAlpha = 1 - easeOutQuart(settleT);

    if (floodT >= 0.999) {
      if (whiteFieldAlpha > 0.002) {
        ctx.save();
        ctx.globalCompositeOperation = 'source-over';
        ctx.fillStyle = 'rgba(255,255,255,' + whiteFieldAlpha.toFixed(4) + ')';
        ctx.fillRect(0, 0, vw, vh);
        ctx.restore();
      }
      return;
    }

    var bloomEase = easeInOutCubic(floodT);
    var maxR = Math.hypot(vw, vh) * 0.95;
    var rY = clamp(vh * 0.06, 36, 60) + maxR * Math.pow(bloomEase, 1.55);

    ctx.save();
    ctx.globalCompositeOperation = 'source-over';

    ctx.save();
    ctx.translate(cx, horizonY);
    ctx.scale(2.1, 1);
    var rad = ctx.createRadialGradient(0, 0, 0, 0, 0, rY);
    rad.addColorStop(0.0, 'rgba(255,255,255,' + clamp(0.95 * easeOutQuad(floodT / 0.45), 0, 1).toFixed(4) + ')');
    rad.addColorStop(0.42, 'rgba(255,252,246,' + clamp(0.82 * bloomEase, 0, 1).toFixed(4) + ')');
    rad.addColorStop(0.72, 'rgba(232,238,248,' + clamp(0.45 * bloomEase, 0, 0.85).toFixed(4) + ')');
    rad.addColorStop(1.0, 'rgba(255,255,255,0)');
    ctx.fillStyle = rad;
    ctx.beginPath();
    ctx.arc(0, 0, rY, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    var lockAlpha = easeInCubic(floodT);
    if (lockAlpha > 0.002) {
      ctx.fillStyle = 'rgba(255,255,255,' + lockAlpha.toFixed(4) + ')';
      ctx.fillRect(0, 0, vw, vh);
    }

    ctx.restore();
  }

  function renderFrame(now) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, vw, vh);

    if (!burstStarted) {
      var holdElapsed = now - holdStartTime;
      var holdSec = holdElapsed / 1000;

      drawSolidVoid();
      drawStarlightCollapse(holdSec, 0);

      if (siteReady && holdElapsed >= MIN_HOLD_MS) {
        burstStarted = true;
        burstStartTime = now;
      }

      rafId = window.requestAnimationFrame(renderFrame);
      return;
    }

    var u = clamp((now - burstStartTime) / BURST_DURATION_MS, 0, 1);

    if (u < 0.78) {
      drawSolidVoid();
    } else if (!releasedPage) {
      releasedPage = true;
      curtain.classList.add('is-releasing');
      unlockPage();
    }

    drawStarlightCollapse((now - holdStartTime) / 1000, u);
    drawStreamlinedHorizonLine(u);
    drawLuminanceSpawn(u);

    if (u >= 1) {
      cleanupAndFinish();
      return;
    }

    rafId = window.requestAnimationFrame(renderFrame);
  }

  function onPageShow(ev) {
    if (ev && ev.persisted) {
      cleanupAndFinish();
    }
  }

  function cleanupAndFinish() {
    if (finished) return;
    finished = true;
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
    if (failsafeTimer) {
      window.clearTimeout(failsafeTimer);
      failsafeTimer = 0;
    }
    window.removeEventListener('resize', measureLayout);
    window.removeEventListener('orientationchange', measureLayout);
    window.removeEventListener('pageshow', onPageShow);
    finishAndCleanup();
  }

  function bootCanvas() {
    if (booted || finished) return;
    booted = true;

    if (!logoImg || logoImg.naturalWidth === 0) {
      waitForSiteReadiness().then(cleanupAndFinish);
      return;
    }

    measureLayout();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawSolidVoid();
    drawStarlightCollapse(0, 0);
    curtain.classList.add('is-canvas-live');

    holdStartTime = performance.now();
    window.addEventListener('resize', measureLayout);
    window.addEventListener('orientationchange', measureLayout);
    rafId = window.requestAnimationFrame(renderFrame);
  }

  window.addEventListener('pageshow', onPageShow);
  failsafeTimer = window.setTimeout(cleanupAndFinish, MAX_TOTAL_LIFETIME_MS);

  waitForSiteReadiness().then(function () {
    siteReady = true;
  });

  decodeImg(logoImg).then(function () {
    bootCanvas();
  });
})();
