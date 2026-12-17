"use client";
// Playful easter egg, triggered by three quick clicks on the light/dark toggle.
// The three parts of the Wint mark melt into their matching green dots, the dots swirl down in a helix to above
// the user row, melt back into the mark, walk four natural steps (lift, forward, squash, settle), split back into
// dots, swirl home, and re-form in the workspace tile.

import { useMemo } from "react";
import { createPortal } from "react-dom";
import { motion } from "motion/react";

export type LogoFlight = {
  startX: number;
  startY: number;
  landX: number;
  landY: number;
};

const W = 44;
const H = (W * 303) / 480;
const DURATION = 4500;
const STEP_MS = 20;
const LOGO_GREEN = "#04a74b";

// Alpha centroids of the logo's three vertical thirds, as fractions of the full image.
const CENTROIDS = [
  { x: 0.195, y: 0.671 },
  { x: 0.505, y: 0.555 },
  { x: 0.796, y: 0.577 },
];
const CLIPS = ["inset(0 66.667% 0 0)", "inset(0 33.333% 0 33.333%)", "inset(0 0 0 66.667%)"];
const SLICE_ORIGINS = CENTROIDS.map((c) => `${(c.x * 100).toFixed(1)}% ${(c.y * 100).toFixed(1)}%`);

const MORPH_OUT_END = 340;
const FLIGHT_OUT_END = 1300;
const REFORM_END = 1660;
const WALK_START = 1740;
const WALK_END = 2740;
const DOTS_OUT_START = 2860;
const DOTS_OUT_END = 3220;
const FLIGHT_BACK_END = 4100;
const REFORM_BACK_END = 4440;
const STEPS = 4;
const STEP_DX = 10;

const clamp = (v: number) => Math.max(0, Math.min(1, v));
const smooth = (u: number) => {
  const c = clamp(u);
  return c * c * (3 - 2 * c);
};
const mix = (a: number, b: number, p: number) => a + (b - a) * p;

export function LogoJump({ flight, onDone }: { flight: LogoFlight | null; onDone: () => void }) {
  const frames = useMemo(() => {
    if (!flight) return null;
    const { startX, startY, landX, landY } = flight;
    const offsets = CENTROIDS.map((c) => ({ x: (c.x - 0.5) * W, y: (c.y - 0.5) * H }));
    const stepDistance = STEPS * STEP_DX;
    const walkEndX = landX + stepDistance;

    const logo = { x: [] as number[], y: [] as number[], sx: [] as number[], sy: [] as number[] };
    const slice = {
      opacity: [] as number[],
      scale: [] as number[],
      blur: [] as number[],
    };
    const dots = CENTROIDS.map(() => ({ x: [] as number[], y: [] as number[], opacity: [] as number[], scale: [] as number[] }));

    for (let t = 0; t <= DURATION; t += STEP_MS) {
      // ---------- Logo group: position + size ----------
      let lx = startX;
      let ly = startY;
      let sxMul = 1;
      let syMul = 1;

      if (t < 1050) {
        lx = startX;
        ly = startY;
      } else if (t < FLIGHT_OUT_END) {
        // Hidden move into place before the dots reform into the logo.
        const p = smooth((t - 1050) / (FLIGHT_OUT_END - 1050));
        lx = mix(startX, landX, p);
        ly = mix(startY, landY, p);
      } else if (t <= WALK_START) {
        lx = landX;
        ly = landY;
      } else if (t < WALK_END) {
        const elapsed = t - WALK_START;
        const step = Math.min(STEPS - 1, Math.floor(elapsed / 250));
        const u = (elapsed - step * 250) / 250;
        const travel = smooth(clamp(u / 0.85));
        lx = landX + step * STEP_DX + STEP_DX * travel;

        const hop = Math.sin(Math.PI * clamp(u / 0.85));
        ly = landY - 4.5 * hop;
        const land = u > 0.68 ? Math.sin(Math.PI * clamp((u - 0.68) / 0.32)) : 0;
        sxMul = 1 - 0.03 * hop + 0.075 * land;
        syMul = 1 + 0.055 * hop - 0.095 * land;
      } else if (t <= 3600) {
        lx = walkEndX;
        ly = landY;
      } else if (t < FLIGHT_BACK_END) {
        // Hidden move back to the tile while the dots are on their way home.
        const p = smooth((t - 3600) / (FLIGHT_BACK_END - 3600));
        lx = mix(walkEndX, startX, p);
        ly = mix(landY, startY, p);
      } else {
        lx = startX;
        ly = startY;
      }

      // The tile mark is half the hero size. The change happens while the slices are invisible.
      let base = 1;
      if (t <= 500) base = 0.5;
      else if (t < 1000) base = mix(0.5, 1, smooth((t - 500) / 500));
      else if (t <= 3500) base = 1;
      else if (t < 4000) base = mix(1, 0.5, smooth((t - 3500) / 500));
      else base = 0.5;

      logo.x.push(lx);
      logo.y.push(ly);
      logo.sx.push(base * (t >= WALK_START && t < WALK_END ? sxMul : 1));
      logo.sy.push(base * (t >= WALK_START && t < WALK_END ? syMul : 1));

      // ---------- Logo slices: melt into / out of dots ----------
      let sliceScale = 1;
      let sliceOpacity = 1;
      let sliceBlur = 0;
      if (t <= MORPH_OUT_END) {
        const shrink = smooth((t - 60) / 270);
        const fade = smooth((t - 100) / 230);
        sliceScale = mix(1, 0.18, shrink);
        sliceOpacity = 1 - fade;
        sliceBlur = 1.2 * Math.sin(Math.PI * clamp((t - 70) / 250));
      } else if (t < FLIGHT_OUT_END) {
        sliceScale = 0.18;
        sliceOpacity = 0;
      } else if (t <= REFORM_END) {
        const grow = smooth((t - FLIGHT_OUT_END) / (REFORM_END - FLIGHT_OUT_END));
        const fade = smooth((t - FLIGHT_OUT_END) / 300);
        sliceScale = mix(0.18, 1, grow);
        sliceOpacity = fade;
        sliceBlur = Math.sin(Math.PI * clamp((t - FLIGHT_OUT_END) / 360));
      } else if (t <= DOTS_OUT_START) {
        sliceScale = 1;
        sliceOpacity = 1;
      } else if (t <= DOTS_OUT_END) {
        const shrink = smooth((t - DOTS_OUT_START) / 330);
        const fade = smooth((t - DOTS_OUT_START - 20) / 320);
        sliceScale = mix(1, 0.18, shrink);
        sliceOpacity = 1 - fade;
        sliceBlur = 1.2 * Math.sin(Math.PI * clamp((t - DOTS_OUT_START) / 360));
      } else if (t < FLIGHT_BACK_END) {
        sliceScale = 0.18;
        sliceOpacity = 0;
      } else if (t <= REFORM_BACK_END) {
        const grow = smooth((t - FLIGHT_BACK_END) / (REFORM_BACK_END - FLIGHT_BACK_END));
        const fade = smooth((t - FLIGHT_BACK_END) / 280);
        sliceScale = mix(0.18, 1, grow);
        sliceOpacity = fade;
        sliceBlur = Math.sin(Math.PI * clamp((t - FLIGHT_BACK_END) / 360));
      }
      slice.scale.push(sliceScale);
      slice.opacity.push(sliceOpacity);
      slice.blur.push(sliceBlur);

      // ---------- Dots: appear, swirl out, merge, appear, swirl home, merge ----------
      for (let i = 0; i < CENTROIDS.length; i += 1) {
        const dot = dots[i];
        const origin = {
          x: startX + offsets[i].x * 0.5,
          y: startY + offsets[i].y * 0.5,
        };
        const land = {
          x: landX + offsets[i].x,
          y: landY + offsets[i].y,
        };
        const home = {
          x: walkEndX + offsets[i].x,
          y: landY + offsets[i].y,
        };
        const phase = i * 0.8;

        let dx = origin.x;
        let dy = origin.y;
        let dOpacity = 0;
        let dScale = 0.22;

        if (t <= MORPH_OUT_END) {
          const appear = smooth((t - 80) / 250);
          dOpacity = appear;
          dScale = mix(0.22, 0.62, appear);
        } else if (t <= FLIGHT_OUT_END) {
          const p = smooth((t - MORPH_OUT_END) / (FLIGHT_OUT_END - MORPH_OUT_END));
          const env = Math.sin(Math.PI * p);
          const angle = Math.PI * 2 * 1.25 * p + phase;
          dx = mix(origin.x, land.x, p) + 22 * env * Math.cos(angle);
          dy = mix(origin.y, land.y, p) - 24 * Math.sin(Math.PI * p) + 15 * env * Math.sin(angle);
          dOpacity = 1;
          dScale = mix(0.62, 1, smooth(p / 0.25));
        } else if (t <= REFORM_END) {
          const merge = smooth((t - FLIGHT_OUT_END) / (REFORM_END - FLIGHT_OUT_END));
          dx = land.x;
          dy = land.y;
          dOpacity = 1 - merge;
          dScale = mix(1, 0.22, merge);
        } else if (t <= DOTS_OUT_START) {
          dx = home.x;
          dy = home.y;
          dOpacity = 0;
          dScale = 0.22;
        } else if (t <= DOTS_OUT_END) {
          const appear = smooth((t - DOTS_OUT_START) / (DOTS_OUT_END - DOTS_OUT_START));
          dx = home.x;
          dy = home.y;
          dOpacity = appear;
          dScale = mix(0.22, 1, appear);
        } else if (t <= FLIGHT_BACK_END) {
          const p = smooth((t - DOTS_OUT_END) / (FLIGHT_BACK_END - DOTS_OUT_END));
          const env = Math.sin(Math.PI * p);
          const angle = -Math.PI * 2 * 1.25 * p + phase;
          dx = mix(home.x, origin.x, p) + 22 * env * Math.cos(angle);
          dy = mix(home.y, origin.y, p) - 22 * Math.sin(Math.PI * p) + 15 * env * Math.sin(angle);
          dOpacity = 1;
          dScale = mix(1, 0.62, smooth((p - 0.75) / 0.25));
        } else if (t <= REFORM_BACK_END) {
          const merge = smooth((t - FLIGHT_BACK_END) / (REFORM_BACK_END - FLIGHT_BACK_END));
          dx = origin.x;
          dy = origin.y;
          dOpacity = 1 - merge;
          dScale = mix(0.62, 0.22, merge);
        } else {
          dOpacity = 0;
          dScale = 0.22;
        }

        dot.x.push(dx);
        dot.y.push(dy);
        dot.opacity.push(dOpacity);
        dot.scale.push(dScale);
      }
    }

    return {
      times: Array.from({ length: logo.x.length }, (_, i) => (i * STEP_MS) / DURATION),
      logo,
      slice,
      dots,
    };
  }, [flight]);

  if (!flight || !frames) return null;

  const logoTransition = { duration: DURATION / 1000, ease: "linear" as const };
  const sliceBlurFrames = frames.slice.blur.map((b) => `blur(${b}px)`);

  return createPortal(
    <div aria-hidden className="pointer-events-none fixed inset-0 z-[100] overflow-hidden">
      <motion.div
        className="absolute left-0 top-0"
        style={{ width: W, height: H, marginLeft: -W / 2, marginTop: -H / 2, transformOrigin: "center" }}
        initial={{ x: frames.logo.x[0], y: frames.logo.y[0], scaleX: frames.logo.sx[0], scaleY: frames.logo.sy[0] }}
        animate={{ x: frames.logo.x, y: frames.logo.y, scaleX: frames.logo.sx, scaleY: frames.logo.sy }}
        transition={logoTransition}
        onAnimationComplete={onDone}
      >
        {CLIPS.map((clip, i) => (
          <motion.div
            key={i}
            className="absolute inset-0"
            style={{
              backgroundImage: "url('/wint-logo.png')",
              backgroundSize: "100% 100%",
              backgroundRepeat: "no-repeat",
              clipPath: clip,
              transformOrigin: SLICE_ORIGINS[i],
            }}
            initial={{ opacity: frames.slice.opacity[0], scale: frames.slice.scale[0], filter: sliceBlurFrames[0] }}
            animate={{ opacity: frames.slice.opacity, scale: frames.slice.scale, filter: sliceBlurFrames }}
            transition={logoTransition}
          />
        ))}
      </motion.div>

      {frames.dots.map((dot, i) => (
        <motion.span
          key={i}
          className="absolute left-0 top-0 rounded-full"
          style={{ width: 9, height: 9, marginLeft: -4.5, marginTop: -4.5, backgroundColor: LOGO_GREEN }}
          initial={{ x: dot.x[0], y: dot.y[0], opacity: dot.opacity[0], scale: dot.scale[0] }}
          animate={{ x: dot.x, y: dot.y, opacity: dot.opacity, scale: dot.scale }}
          transition={logoTransition}
        />
      ))}
    </div>,
    document.body,
  );
}
