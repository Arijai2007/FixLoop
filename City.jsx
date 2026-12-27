import React, { useEffect, useRef } from "react";

// Street artwork adapted from the supplied Stitch export. Pointer coordinates
// stay in CSS pixels, independent of the SVG viewBox and device pixel ratio.
export default function City() {
  const root = useRef(null);
  useEffect(() => {
    const el = root.current,
      host = el.parentElement;
    const allowed = matchMedia(
      "(hover:hover) and (pointer:fine) and (prefers-reduced-motion:no-preference)",
    );
    const pins = Array.from(el.querySelectorAll(".signal"));
    let frame = 0,
      x = 0,
      y = 0,
      tx = 0,
      ty = 0,
      active = false;
    function draw() {
      frame = 0;
      x += (tx - x) * 0.16;
      y += (ty - y) * 0.16;
      const w = el.clientWidth,
        h = el.clientHeight;
      el.style.setProperty("--spotX", x + "px");
      el.style.setProperty("--spotY", y + "px");
      el.style.setProperty("--px", active ? (x / w - 0.5) * 24 + "px" : "0px");
      el.style.setProperty("--py", active ? (y / h - 0.5) * 24 + "px" : "0px");
      for (const pin of pins) {
        const dx = x - (w * Number(pin.dataset.x)) / 1600,
          dy = y - (h * Number(pin.dataset.y)) / 900;
        const pull = active ? Math.max(0, 1 - Math.hypot(dx, dy) / 155) : 0;
        pin.style.transform =
          "translate(" +
          dx * pull * 0.23 +
          "px," +
          dy * pull * 0.23 +
          "px) scale(" +
          (1 + 0.24 * pull) +
          ")";
      }
      if (active && Math.hypot(tx - x, ty - y) > 0.35)
        frame = requestAnimationFrame(draw);
    }
    function reset() {
      active = false;
      cancelAnimationFrame(frame);
      el.classList.remove("lit");
      draw();
    }
    function move(e) {
      if (!allowed.matches || e.pointerType === "touch") return;
      const box = el.getBoundingClientRect();
      tx = e.clientX - box.left;
      ty = e.clientY - box.top;
      if (!active) {
        active = true;
        x = tx;
        y = ty;
        el.classList.add("lit");
      }
      if (!frame) frame = requestAnimationFrame(draw);
    }
    function pulse(e) {
      if (!allowed.matches || e.target !== host) return;
      const ring = el.querySelector(".radar"),
        r = el.getBoundingClientRect();
      ring.style.left = e.clientX - r.left + "px";
      ring.style.top = e.clientY - r.top + "px";
      ring.getAnimations().forEach((a) => a.cancel());
      ring.animate(
        [
          { transform: "scale(.15)", opacity: 1 },
          { transform: "scale(5)", opacity: 0 },
        ],
        { duration: 720, easing: "ease-out" },
      );
    }
    host.addEventListener("pointermove", move);
    host.addEventListener("pointerleave", reset);
    host.addEventListener("pointerdown", pulse);
    allowed.addEventListener("change", reset);
    window.addEventListener("blur", reset);
    return () => {
      cancelAnimationFrame(frame);
      host.removeEventListener("pointermove", move);
      host.removeEventListener("pointerleave", reset);
      host.removeEventListener("pointerdown", pulse);
      allowed.removeEventListener("change", reset);
      window.removeEventListener("blur", reset);
    };
  }, []);
  return (
    <div ref={root} className="atlas" aria-hidden="true">
      <div className="survey" />
      <svg
        className="district"
        viewBox="0 0 1600 900"
        preserveAspectRatio="none"
      >
        <defs>
          <radialGradient id="ambientGlow" cx="54%" cy="46%" r="55%">
            <stop offset="0%" stopColor="#14B8A6" stopOpacity="0.14"></stop>
            <stop offset="55%" stopColor="#0A2234" stopOpacity="0.06"></stop>
            <stop offset="100%" stopColor="#061826" stopOpacity="0"></stop>
          </radialGradient>
          <linearGradient id="waterGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#0A2D42" stopOpacity="0.85"></stop>
            <stop offset="100%" stopColor="#072133" stopOpacity="0.55"></stop>
          </linearGradient>
          <pattern
            id="blocks"
            width="57"
            height="39"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(-22)"
          >
            <path
              fill="none"
              stroke="#27778a"
              strokeWidth=".8"
              d="M0 0H57V39H0Z M19 0V39 M19 18H57"
            />
          </pattern>
          <pattern id="litGrid" href="#blocks">
            <path
              fill="none"
              stroke="#41fce8"
              strokeWidth="1.5"
              d="M0 0H57V39H0Z"
            />
          </pattern>
          <g id="quarter">
            <rect width="900" height="960" fill="url(#ambientGlow)"></rect>

            <g id="layer-grid" className="parallax-layer">
              <g stroke="#102D42" strokeWidth="0.75" opacity="0.55">
                <line
                  x1="0"
                  y1="160"
                  x2="900"
                  y2="160"
                  strokeDasharray="3 6"
                ></line>
                <line
                  x1="0"
                  y1="360"
                  x2="900"
                  y2="360"
                  strokeDasharray="3 6"
                ></line>
                <line
                  x1="0"
                  y1="560"
                  x2="900"
                  y2="560"
                  strokeDasharray="3 6"
                ></line>
                <line
                  x1="0"
                  y1="760"
                  x2="900"
                  y2="760"
                  strokeDasharray="3 6"
                ></line>
                <line
                  x1="180"
                  y1="0"
                  x2="180"
                  y2="960"
                  strokeDasharray="3 6"
                ></line>
                <line
                  x1="420"
                  y1="0"
                  x2="420"
                  y2="960"
                  strokeDasharray="3 6"
                ></line>
                <line
                  x1="660"
                  y1="0"
                  x2="660"
                  y2="960"
                  strokeDasharray="3 6"
                ></line>
              </g>

              <g stroke="#163952" strokeWidth="1" fill="none" opacity="0.5">
                <path d="M-40 130 C130 95, 290 190, 480 145 C650 105, 760 170, 940 125"></path>
                <path d="M-40 175 C140 140, 300 235, 490 190 C660 150, 770 215, 940 170"></path>
                <path d="M-40 650 C170 610, 340 695, 530 635 C690 585, 780 650, 940 615"></path>
                <path d="M-40 705 C180 665, 350 750, 540 690 C700 640, 790 705, 940 670"></path>
                <path d="M-40 760 C190 720, 360 800, 550 745 C710 695, 800 755, 940 725"></path>
              </g>
            </g>

            <g id="layer-streets-blocks" className="parallax-layer">
              <path
                d="M-20 260 C95 250, 145 295, 210 275 C270 258, 250 190, 180 180 C110 170, 40 205, -20 215 Z"
                fill="url(#waterGrad)"
                stroke="#144560"
                strokeWidth="1"
              ></path>
              <path
                d="M210 275 C310 310, 420 355, 555 390 C690 425, 795 410, 930 445"
                stroke="#0F3B54"
                strokeWidth="14"
                strokeLinecap="round"
                fill="none"
                opacity="0.7"
              ></path>
              <path
                d="M210 275 C310 310, 420 355, 555 390 C690 425, 795 410, 930 445"
                stroke="#185170"
                strokeWidth="1.2"
                strokeLinecap="round"
                fill="none"
                opacity="0.6"
              ></path>

              <g fill="#0A2D33" stroke="#144D53" strokeWidth="1" opacity="0.85">
                <rect
                  className="city-block"
                  x="335"
                  y="135"
                  width="115"
                  height="78"
                  rx="8"
                ></rect>
                <rect
                  className="city-block"
                  x="615"
                  y="515"
                  width="135"
                  height="92"
                  rx="8"
                ></rect>
                <rect
                  className="city-block"
                  x="115"
                  y="505"
                  width="95"
                  height="72"
                  rx="8"
                ></rect>
              </g>

              <g
                id="city-blocks-group"
                fill="#0A2234"
                stroke="#15354D"
                strokeWidth="1"
                opacity="0.92"
              >
                <rect
                  className="city-block"
                  x="60"
                  y="330"
                  width="76"
                  height="52"
                  rx="3"
                ></rect>
                <rect
                  className="city-block"
                  x="150"
                  y="330"
                  width="84"
                  height="52"
                  rx="3"
                ></rect>
                <rect
                  className="city-block"
                  x="255"
                  y="330"
                  width="66"
                  height="52"
                  rx="3"
                ></rect>
                <rect
                  className="city-block"
                  x="480"
                  y="140"
                  width="95"
                  height="62"
                  rx="3"
                ></rect>
                <rect
                  className="city-block"
                  x="595"
                  y="140"
                  width="110"
                  height="62"
                  rx="3"
                ></rect>
                <rect
                  className="city-block"
                  x="725"
                  y="140"
                  width="95"
                  height="62"
                  rx="3"
                ></rect>
                <rect
                  className="city-block"
                  x="480"
                  y="220"
                  width="95"
                  height="68"
                  rx="3"
                ></rect>
                <rect
                  className="city-block"
                  x="595"
                  y="220"
                  width="110"
                  height="68"
                  rx="3"
                ></rect>
                <rect
                  className="city-block"
                  x="725"
                  y="220"
                  width="95"
                  height="68"
                  rx="3"
                ></rect>
                <rect
                  className="city-block"
                  x="245"
                  y="420"
                  width="90"
                  height="66"
                  rx="3"
                ></rect>
                <rect
                  className="city-block"
                  x="355"
                  y="420"
                  width="105"
                  height="66"
                  rx="3"
                ></rect>
                <rect
                  className="city-block"
                  x="480"
                  y="430"
                  width="98"
                  height="62"
                  rx="3"
                ></rect>
                <rect
                  className="city-block"
                  x="355"
                  y="515"
                  width="105"
                  height="72"
                  rx="3"
                ></rect>
                <rect
                  className="city-block"
                  x="480"
                  y="515"
                  width="110"
                  height="72"
                  rx="3"
                ></rect>
                <rect
                  className="city-block"
                  x="245"
                  y="615"
                  width="95"
                  height="64"
                  rx="3"
                ></rect>
                <rect
                  className="city-block"
                  x="355"
                  y="615"
                  width="105"
                  height="64"
                  rx="3"
                ></rect>
                <rect
                  className="city-block"
                  x="480"
                  y="615"
                  width="110"
                  height="64"
                  rx="3"
                ></rect>
                <rect
                  className="city-block"
                  x="615"
                  y="630"
                  width="125"
                  height="58"
                  rx="3"
                ></rect>
              </g>

              <g
                id="street-network"
                stroke="#183A54"
                strokeWidth="1.35"
                fill="none"
              >
                <path d="M-20 308 L920 308"></path>
                <path d="M-20 404 L920 404"></path>
                <path d="M-20 500 L920 500"></path>
                <path d="M-20 600 L920 600"></path>
                <path d="M235 0 L235 960"></path>
                <path d="M345 0 L345 960"></path>
                <path d="M468 0 L468 960"></path>
                <path d="M590 0 L590 960"></path>
                <path d="M715 0 L715 960"></path>
                <path
                  d="M35 840 L345 500 L590 308 L850 95"
                  strokeWidth="2"
                  stroke="#1E4766"
                ></path>
                <path
                  d="M120 85 L468 404 L760 720"
                  strokeWidth="1.6"
                  stroke="#1C425E"
                ></path>
                <circle
                  cx="468"
                  cy="404"
                  r="18"
                  fill="#061826"
                  stroke="#225275"
                  strokeWidth="2"
                ></circle>
                <line
                  x1="345"
                  y1="318"
                  x2="345"
                  y2="352"
                  stroke="#2DD4BF"
                  strokeWidth="2.5"
                  opacity="0.4"
                ></line>
                <line
                  x1="590"
                  y1="378"
                  x2="590"
                  y2="416"
                  stroke="#2DD4BF"
                  strokeWidth="2.5"
                  opacity="0.4"
                ></line>
              </g>

              <g
                id="turquoise-pathways"
                stroke="#14B8A6"
                strokeWidth="1.5"
                fill="none"
                opacity="0.32"
              >
                <path d="M235 500 L345 500 L345 404 L450 404"></path>
                <path d="M486 404 L590 404 L590 308 L715 308"></path>
                <path d="M590 500 L590 600 L715 600"></path>
              </g>

              <g
                fill="#5B7B93"
                fontFamily="JetBrains Mono, monospace"
                fontSize="10"
                letterSpacing="0.12em"
                opacity="0.85"
              >
                <text x="86" y="242">
                  ULSOOR LAKE
                </text>
                <text x="488" y="128">
                  INDIRANAGAR
                </text>
                <text x="615" y="498">
                  HAL 2ND STAGE
                </text>
                <text x="255" y="705">
                  DOMLUR
                </text>
              </g>
            </g>
          </g>
          <g id="districts">
            <use href="#quarter" x="-80" y="35" />
            <use href="#quarter" x="820" y="-65" />
          </g>
        </defs>
        <use href="#districts" />
        <rect width="1600" height="900" fill="url(#blocks)" opacity=".23" />
        <g fill="none" strokeLinejoin="round" strokeLinecap="round">
          {[
            "M-5 635 H155 V535 H265 V439 H388 V343 H510 L735 159",
            "M936 570 L1165 435 H1288 V339 H1410 V243 L1560 120 H1620",
          ].map((d) => (
            <g key={d}>
              <path d={d} stroke="#13b7b5" strokeWidth="7" opacity=".16" />
              <path d={d} stroke="#28cebd" opacity=".8" strokeWidth="2" />
              <path
                className="flow"
                pathLength="100"
                d={d}
                stroke="#defffa"
                strokeWidth="4"
                strokeDasharray="4 96"
              />
            </g>
          ))}
        </g>
      </svg>
      <div className="shine">
        <svg viewBox="0 0 1600 900" preserveAspectRatio="none">
          <rect width="1600" height="900" fill="url(#litGrid)" />
        </svg>
      </div>
      {[
        [155, 535, "#ff885a"],
        [388, 439, "#2dd4bf"],
        [1288, 339, "#2dd4bf"],
        [1410, 243, "#60efbc"],
      ].map(([a, b, color], i) => (
        <div
          key={a}
          data-x={a}
          data-y={b}
          className="signal"
          style={{ left: a / 16 + "%", top: b / 9 + "%", color }}
        >
          <span>{i === 3 ? "✓" : i === 0 ? "!" : "•"}</span>
        </div>
      ))}
      <div className="radar" />
    </div>
  );
}
