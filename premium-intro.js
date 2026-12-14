/* Kishori Global Hospital — 6-second animated brand intro.
   Production splash adaptation of the supplied KGH animation concept.
   Loaded by index.html as /premium-intro.js.
*/
(() => {
  "use strict";

  const SESSION_KEY = "kghBrandIntroSeenV1";
  const DURATION = 6000;
  const COLORS = {
    mark: "#539DB8",
    markLight: "#7CC0D6",
    title: "#2485A8",
    tagline: "#4F575B"
  };

  let alreadySeen = false;
  try {
    alreadySeen = window.sessionStorage.getItem(SESSION_KEY) === "1";
  } catch (_) {
    // Storage can be unavailable in privacy-restricted browser contexts.
  }

  const reduceMotion = Boolean(
    window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );

  if (alreadySeen || reduceMotion || document.querySelector(".kgh-intro-stage")) {
    return;
  }

  const SVG_NS = "http://www.w3.org/2000/svg";

  function svgElement(tag, attributes = {}) {
    const element = document.createElementNS(SVG_NS, tag);
    Object.entries(attributes).forEach(([key, value]) => {
      element.setAttribute(key, String(value));
    });
    return element;
  }

  function addStyles() {
    if (document.getElementById("kgh-brand-intro-styles")) return;

    const style = document.createElement("style");
    style.id = "kgh-brand-intro-styles";
    style.textContent = `
      .kgh-intro-stage {
        position: fixed;
        inset: 0;
        z-index: 2147483000;
        display: flex;
        align-items: center;
        justify-content: center;
        overflow: hidden;
        background: #fff;
        opacity: 1;
        user-select: none;
        -webkit-user-select: none;
        font-family: Montserrat, Poppins, "Segoe UI", Arial, sans-serif;
        isolation: isolate;
      }
      .kgh-intro-lockup {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        width: min(88vw, 520px);
        text-align: center;
        transform: translateY(-1.5vh);
      }
      .kgh-intro-logo {
        display: block;
        width: clamp(118px, 22vw, 174px);
        height: auto;
        overflow: visible;
      }
      .kgh-intro-wordmark {
        display: flex;
        flex-direction: column;
        align-items: center;
        margin-top: 13px;
      }
      .kgh-intro-mask {
        overflow: hidden;
        padding: 2px 7px;
      }
      .kgh-intro-title {
        margin: 0;
        color: ${COLORS.title};
        font-size: clamp(20px, 4vw, 32px);
        font-weight: 750;
        line-height: 1.15;
        letter-spacing: .04em;
        opacity: 0;
        will-change: transform, opacity;
      }
      .kgh-intro-subtitle {
        margin: 5px 0 0;
        padding-left: .42em;
        color: ${COLORS.title};
        font-size: clamp(12px, 2.2vw, 18px);
        font-weight: 650;
        line-height: 1.2;
        letter-spacing: .42em;
        opacity: 0;
        will-change: transform, opacity, letter-spacing;
      }
      .kgh-intro-tagline {
        margin: 12px 0 0;
        color: ${COLORS.tagline};
        font-family: "Plus Jakarta Sans", Poppins, "Segoe UI", sans-serif;
        font-size: clamp(14px, 2.2vw, 19px);
        font-weight: 400;
        font-style: italic;
        letter-spacing: .03em;
        opacity: 0;
        will-change: transform, opacity;
      }
      .kgh-intro-skip {
        position: absolute;
        right: max(18px, env(safe-area-inset-right));
        bottom: max(18px, env(safe-area-inset-bottom));
        border: 1px solid rgba(15,45,77,.16);
        border-radius: 999px;
        padding: 9px 16px;
        background: rgba(255,255,255,.92);
        color: #344054;
        font: 600 12px/1.2 Poppins, Arial, sans-serif;
        cursor: pointer;
      }
      .kgh-intro-skip:focus-visible {
        outline: 3px solid ${COLORS.markLight};
        outline-offset: 3px;
      }
      @media (max-width: 480px) {
        .kgh-intro-lockup { transform: translateY(-2vh); }
        .kgh-intro-wordmark { margin-top: 9px; }
      }
    `;
    document.head.appendChild(style);
  }

  function animate(element, frames, options) {
    if (!element || typeof element.animate !== "function") {
      const last = frames[frames.length - 1] || {};
      Object.entries(last).forEach(([key, value]) => {
        if (key in element.style) element.style[key] = value;
      });
      return null;
    }

    const animation = element.animate(frames, {
      fill: "forwards",
      ...options
    });
    return animation;
  }

  function buildIntro() {
    const stage = document.createElement("div");
    stage.className = "kgh-intro-stage";
    stage.setAttribute("role", "dialog");
    stage.setAttribute("aria-modal", "true");
    stage.setAttribute("aria-label", "Kishori Global Hospital introduction");

    const lockup = document.createElement("div");
    lockup.className = "kgh-intro-lockup";

    const logo = svgElement("svg", {
      class: "kgh-intro-logo",
      viewBox: "0 0 200 250",
      role: "img",
      "aria-label": "Kishori Global Hospital logo"
    });

    const defs = svgElement("defs");
    const gradient = svgElement("linearGradient", {
      id: "kgh-intro-sheen-gradient",
      x1: "0%", y1: "0%", x2: "100%", y2: "100%"
    });
    gradient.appendChild(svgElement("stop", { offset: "0%", "stop-color": "#fff", "stop-opacity": "0" }));
    gradient.appendChild(svgElement("stop", { offset: "45%", "stop-color": "#fff", "stop-opacity": "0" }));
    gradient.appendChild(svgElement("stop", { offset: "50%", "stop-color": "#fff", "stop-opacity": ".42" }));
    gradient.appendChild(svgElement("stop", { offset: "55%", "stop-color": "#fff", "stop-opacity": "0" }));
    gradient.appendChild(svgElement("stop", { offset: "100%", "stop-color": "#fff", "stop-opacity": "0" }));
    defs.appendChild(gradient);

    const clip = svgElement("clipPath", { id: "kgh-intro-mark-clip" });
    const stemPath = "M 32 0 L 128 0 C 78 36 52 78 52 125 C 52 172 78 214 128 250 L 32 250 A 32 32 0 0 1 0 218 L 0 32 A 32 32 0 0 1 32 0 Z";
    const topLeafPath = "M 70 126 C 70 62 118 8 198 0 C 194 64 148 118 74 123 L 70 126 Z";
    const bottomLeafPath = "M 70 124 C 70 188 118 242 198 250 C 194 186 148 132 74 127 L 70 124 Z";
    clip.appendChild(svgElement("path", { d: stemPath }));
    clip.appendChild(svgElement("path", { d: topLeafPath }));
    clip.appendChild(svgElement("path", { d: bottomLeafPath }));
    defs.appendChild(clip);
    logo.appendChild(defs);

    const mark = svgElement("g");
    const stem = svgElement("path", { d: stemPath, fill: COLORS.mark });
    const topLeaf = svgElement("path", { d: topLeafPath, fill: COLORS.mark });
    const bottomLeaf = svgElement("path", { d: bottomLeafPath, fill: COLORS.mark });
    [stem, topLeaf, bottomLeaf].forEach((shape) => {
      shape.style.opacity = "0";
      shape.style.transformBox = "fill-box";
      shape.style.transformOrigin = "center";
      mark.appendChild(shape);
    });
    logo.appendChild(mark);

    const sheen = svgElement("rect", {
      x: "-250", y: "-20", width: "240", height: "290",
      fill: "url(#kgh-intro-sheen-gradient)",
      "clip-path": "url(#kgh-intro-mark-clip)"
    });
    sheen.style.opacity = "0";
    logo.appendChild(sheen);

    const ecg = svgElement("path", {
      d: "M -35 125 L 24 125 L 35 104 L 46 149 L 58 84 L 70 142 L 79 125 L 122 125",
      fill: "none", stroke: COLORS.mark, "stroke-width": "3.5",
      "stroke-linecap": "round", "stroke-linejoin": "round"
    });
    logo.appendChild(ecg);

    const pulse = svgElement("circle", {
      cx: "70", cy: "125", r: "7.5", fill: COLORS.markLight
    });
    pulse.style.opacity = "0";
    pulse.style.transformBox = "fill-box";
    pulse.style.transformOrigin = "center";
    logo.appendChild(pulse);

    const wordmark = document.createElement("div");
    wordmark.className = "kgh-intro-wordmark";

    const titleMask = document.createElement("div");
    titleMask.className = "kgh-intro-mask";
    const title = document.createElement("h1");
    title.className = "kgh-intro-title";
    title.textContent = "KISHORI GLOBAL";
    titleMask.appendChild(title);

    const subtitleMask = document.createElement("div");
    subtitleMask.className = "kgh-intro-mask";
    const subtitle = document.createElement("p");
    subtitle.className = "kgh-intro-subtitle";
    subtitle.textContent = "HOSPITAL";
    subtitleMask.appendChild(subtitle);

    const taglineMask = document.createElement("div");
    taglineMask.className = "kgh-intro-mask";
    const tagline = document.createElement("p");
    tagline.className = "kgh-intro-tagline";
    tagline.textContent = "Caring for Life";
    taglineMask.appendChild(tagline);

    wordmark.append(titleMask, subtitleMask, taglineMask);
    lockup.append(logo, wordmark);
    stage.appendChild(lockup);

    const skip = document.createElement("button");
    skip.type = "button";
    skip.className = "kgh-intro-skip";
    skip.textContent = "Skip intro";
    skip.setAttribute("aria-label", "Skip hospital introduction");
    stage.appendChild(skip);

    return { stage, stem, topLeaf, bottomLeaf, sheen, ecg, pulse, title, subtitle, tagline, skip };
  }

  addStyles();
  const elements = buildIntro();
  document.body.appendChild(elements.stage);

  const previousOverflow = document.body.style.overflow;
  document.body.style.overflow = "hidden";

  const animations = [];
  let finished = false;
  let finishTimer = null;

  function finishIntro() {
    if (finished) return;
    finished = true;
    if (finishTimer) window.clearTimeout(finishTimer);
    try { window.sessionStorage.setItem(SESSION_KEY, "1"); } catch (_) {}

    const fade = animate(elements.stage, [{ opacity: 1 }, { opacity: 0 }], {
      duration: 260,
      easing: "ease-out"
    });
    if (fade) animations.push(fade);

    window.setTimeout(() => {
      animations.forEach((animation) => {
        try { animation.cancel(); } catch (_) {}
      });
      elements.stage.remove();
      document.body.style.overflow = previousOverflow;
    }, 280);
  }

  elements.skip.addEventListener("click", finishIntro, { once: true });

  try {
    const ecgLength = elements.ecg.getTotalLength();
    elements.ecg.style.strokeDasharray = String(ecgLength);
    elements.ecg.style.strokeDashoffset = String(ecgLength);

    const addAnimation = (element, frames, timing) => {
      const animation = animate(element, frames, timing);
      if (animation) animations.push(animation);
    };

    addAnimation(elements.ecg, [
      { strokeDashoffset: ecgLength, opacity: .9 },
      { strokeDashoffset: 0, opacity: 1, offset: .65 },
      { strokeDashoffset: -ecgLength * .35, opacity: 0 }
    ], { duration: 1500, delay: 0, easing: "cubic-bezier(.4,0,.2,1)" });

    addAnimation(elements.pulse, [
      { transform: "scale(.2)", opacity: 0 },
      { transform: "scale(1.6)", opacity: .85, offset: .4 },
      { transform: "scale(3)", opacity: 0 }
    ], { duration: 1150, delay: 800, easing: "ease-out" });

    addAnimation(elements.stem, [
      { transform: "translateX(-28px) scaleY(.86)", opacity: 0 },
      { transform: "translateX(0) scaleY(1)", opacity: 1 }
    ], { duration: 1400, delay: 1050, easing: "cubic-bezier(.22,1,.36,1)" });

    addAnimation(elements.topLeaf, [
      { transform: "scale(.22) rotate(14deg)", opacity: 0 },
      { transform: "scale(1.02) rotate(-1deg)", opacity: 1, offset: .78 },
      { transform: "scale(1) rotate(0deg)", opacity: 1 }
    ], { duration: 1700, delay: 1600, easing: "cubic-bezier(.22,1,.36,1)" });

    addAnimation(elements.bottomLeaf, [
      { transform: "scale(.22) rotate(-14deg)", opacity: 0 },
      { transform: "scale(1.02) rotate(1deg)", opacity: 1, offset: .78 },
      { transform: "scale(1) rotate(0deg)", opacity: 1 }
    ], { duration: 1700, delay: 1720, easing: "cubic-bezier(.22,1,.36,1)" });

    addAnimation(elements.title, [
      { transform: "translateY(110%)", opacity: 0 },
      { transform: "translateY(0%)", opacity: 1 }
    ], { duration: 1300, delay: 2900, easing: "cubic-bezier(.16,1,.3,1)" });

    addAnimation(elements.subtitle, [
      { transform: "translateY(75%)", letterSpacing: ".58em", opacity: 0 },
      { transform: "translateY(0%)", letterSpacing: ".42em", opacity: 1 }
    ], { duration: 1300, delay: 3350, easing: "cubic-bezier(.16,1,.3,1)" });

    addAnimation(elements.tagline, [
      { transform: "translateY(65%)", opacity: 0 },
      { transform: "translateY(0%)", opacity: 1 }
    ], { duration: 1150, delay: 4050, easing: "cubic-bezier(.22,1,.36,1)" });

    addAnimation(elements.sheen, [
      { transform: "translateX(0px)", opacity: 0 },
      { transform: "translateX(90px)", opacity: 1, offset: .2 },
      { transform: "translateX(380px)", opacity: 1, offset: .8 },
      { transform: "translateX(470px)", opacity: 0 }
    ], { duration: 1200, delay: 4350, easing: "ease-in-out" });
  } catch (error) {
    console.error("KGH intro animation could not start:", error);
  }

  finishTimer = window.setTimeout(finishIntro, DURATION);
})();
