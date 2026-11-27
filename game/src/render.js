// The picture of Ridgeline Run: a pseudo-3D chase view down a river valley, the
// plane in frame, and a lit instrument cluster. The valley is painted as depth
// slices, far to near, each slice a band of ground whose colour comes from its
// height and place (river, runway, meadow, pine, rock, snow), hazed with distance.
import {
  CEILING,
  CLEARANCE,
  GOAL_DISTANCE,
  RING_RADIUS,
  RUNWAY_HALF,
  RUNWAY_LENGTH,
  SNOW_LINE,
  STEP,
  TREE_LINE,
  VALLEY_HALF_WIDTH,
  VIEW_DISTANCE,
  WARNING_CLEARANCE,
} from './config.js';
import { isMeadow, terrainHeightAt, valleyCenterAt } from './world.js';
import { hash2 } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const SLICES = 26;
const SAMPLES = 22;
const SKY_TOP = '#5fb2ee';
const SKY_HORIZON = '#cfeefb';
const FOG = [207, 238, 251];

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function mix(color, fog, amount) {
  return `rgb(${Math.round(color[0] + (fog[0] - color[0]) * amount)},${Math.round(
    color[1] + (fog[1] - color[1]) * amount,
  )},${Math.round(color[2] + (fog[2] - color[2]) * amount)})`;
}

function groundColor(height, lateral, z) {
  const centre = valleyCenterAt(z);
  const d = Math.abs(lateral - centre);
  if (z < RUNWAY_LENGTH && d < RUNWAY_HALF) return [86, 91, 99];
  if (d < 18) return [61, 143, 196];
  if (height > SNOW_LINE) return [238, 242, 246];
  if (height > TREE_LINE) return [112, 116, 118];
  if (height > 55) return [74, 106, 62];
  return [93, 158, 74];
}

function fmt(n) {
  return Math.round(n).toLocaleString('en-US');
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let width = 0;
  let height = 0;
  let frame = 0;
  const particles = [];

  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.floor(canvas.clientWidth * dpr);
    const h = Math.floor(canvas.clientHeight * dpr);
    if (w !== width || h !== height) {
      width = w;
      height = h;
      canvas.width = w;
      canvas.height = h;
    }
  }

  function burst(x, y, color) {
    for (let i = 0; i < 26; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const sp = 40 + Math.random() * 160;
      particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.7, color });
    }
  }

  function project(wx, wy, wz, cam, focal, cx, horizonY) {
    const depth = wz - cam.z;
    if (depth < 2) return null;
    const s = focal / depth;
    return {
      x: cx + (wx - cam.x) * s - cam.heading * focal * 1.15,
      y: horizonY - (wy - cam.y) * s,
      s,
      depth,
    };
  }

  function drawSky(w, h, horizonY, cam, time) {
    const g = ctx.createLinearGradient(0, 0, 0, horizonY + 40);
    g.addColorStop(0, SKY_TOP);
    g.addColorStop(1, SKY_HORIZON);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, horizonY + 42);
    // Sun, upper right, and slow clouds drifting with the wind.
    const sunX = w * 0.78;
    const sunY = h * 0.16;
    ctx.fillStyle = 'rgba(255, 244, 200, 0.95)';
    ctx.beginPath();
    ctx.arc(sunX, sunY, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 244, 200, 0.25)';
    ctx.beginPath();
    ctx.arc(sunX, sunY, 52, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (let i = 0; i < 7; i += 1) {
      const cx = ((i * 317 + time * 6) % (w + 320)) - 160;
      const cy = h * (0.08 + (i % 4) * 0.07);
      ctx.beginPath();
      ctx.ellipse(cx, cy, 64 + (i % 3) * 26, 15 + (i % 2) * 6, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Far ridge silhouettes under the horizon.
    ctx.fillStyle = '#8fa8c0';
    ctx.beginPath();
    ctx.moveTo(0, horizonY);
    for (let x = 0; x <= w; x += 40) {
      ctx.lineTo(x, horizonY - 26 - 22 * Math.sin(x * 0.011 + 1.3) - 12 * Math.sin(x * 0.031));
    }
    ctx.lineTo(w, horizonY + 2);
    ctx.lineTo(0, horizonY + 2);
    ctx.closePath();
    ctx.fill();
  }

  function drawTerrain(w, h, horizonY, cam, focal, cx) {
    const sliceDepth = VIEW_DISTANCE / SLICES;
    const span = VALLEY_HALF_WIDTH + 70;
    // A base ground wash below the horizon so no gap ever shows.
    ctx.fillStyle = '#5d8a4e';
    ctx.fillRect(0, horizonY, w, h - horizonY);
    for (let i = SLICES - 1; i >= 0; i -= 1) {
      const zFar = cam.z + 8 + (i + 1) * sliceDepth;
      const zNear = cam.z + 8 + i * sliceDepth;
      const centreFar = valleyCenterAt(zFar);
      const centreNear = valleyCenterAt(zNear);
      // Sample laterals on a regular grid, plus extra points hugging the
      // centreline: without them the river (36 m wide) and the runway (28 m)
      // fall between samples and never show.
      const lats = [];
      for (let j = 0; j <= SAMPLES; j += 1) lats.push(-span + (2 * span * j) / SAMPLES);
      for (const extra of [-40, -18, -14, 0, 14, 18, 40]) {
        if (!lats.includes(extra)) lats.push(extra);
      }
      lats.sort((a, b) => a - b);
      const count = lats.length;
      const farPts = [];
      const nearPts = [];
      for (let j = 0; j < count; j += 1) {
        const lat = lats[j];
        const pf = project(centreFar + lat, terrainHeightAt(centreFar + lat, zFar), zFar, cam, focal, cx, horizonY);
        const pn = project(centreNear + lat, terrainHeightAt(centreNear + lat, zNear), zNear, cam, focal, cx, horizonY);
        farPts.push(pf);
        nearPts.push(pn);
      }
      const fogAmount = clamp(0.15 + 0.5 * (zFar / (cam.z + VIEW_DISTANCE)), 0, 0.62);
      for (let j = 0; j < count - 1; j += 1) {
        const f0 = farPts[j];
        const f1 = farPts[j + 1];
        const n0 = nearPts[j];
        const n1 = nearPts[j + 1];
        if (!f0 || !f1 || !n0 || !n1) continue;
        const latMid = centreNear + (lats[j] + lats[j + 1]) / 2;
        const hMid = terrainHeightAt(latMid, zNear);
        ctx.fillStyle = mix(groundColor(hMid, latMid, zNear), FOG, fogAmount);
        ctx.beginPath();
        ctx.moveTo(f0.x, f0.y);
        ctx.lineTo(f1.x, f1.y);
        ctx.lineTo(n1.x, n1.y);
        ctx.lineTo(n0.x, n0.y);
        ctx.closePath();
        ctx.fill();
      }
      // Runway centreline dashes, painted on the flat strip near the start.
      if (zNear < RUNWAY_LENGTH) {
        const dash = Math.floor(zNear / 24) % 2 === 0;
        if (dash) {
          const p0 = project(centreNear, 1.5, zNear, cam, focal, cx, horizonY);
          const p1 = project(centreNear, 1.5, Math.min(zFar, RUNWAY_LENGTH), cam, focal, cx, horizonY);
          if (p0 && p1) {
            ctx.strokeStyle = 'rgba(255,255,255,0.85)';
            ctx.lineWidth = Math.max(1, 2.2 * p0.s);
            ctx.beginPath();
            ctx.moveTo(p0.x, p0.y);
            ctx.lineTo(p1.x, p1.y);
            ctx.stroke();
          }
        }
      }
    }
  }

  function drawTrees(horizonY, cam, focal, cx) {
    for (let z = cam.z + 40; z < cam.z + VIEW_DISTANCE; z += 18) {
      for (let slot = 0; slot < 3; slot += 1) {
        if (hash2(Math.floor(z / 18), slot * 7 + 3) > 0.42) continue;
        const centre = valleyCenterAt(z);
        const lat = (hash2(slot * 13 + 5, Math.floor(z / 18)) - 0.5) * 2 * (VALLEY_HALF_WIDTH - 60);
        const x = centre + lat;
        if (!isMeadow(x, z)) continue;
        const base = project(x, terrainHeightAt(x, z), z, cam, focal, cx, horizonY);
        if (!base || base.y > horizonY + 400) continue;
        const size = 13 * base.s;
        if (size < 1.5) continue;
        const fogAmount = clamp(0.1 + 0.45 * (base.depth / VIEW_DISTANCE), 0, 0.6);
        ctx.fillStyle = mix([38, 92, 46], FOG, fogAmount);
        ctx.beginPath();
        ctx.moveTo(base.x, base.y - size * 1.9);
        ctx.lineTo(base.x - size * 0.55, base.y);
        ctx.lineTo(base.x + size * 0.55, base.y);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  function drawRings(rings, horizonY, cam, focal, cx, nextRing) {
    for (let i = rings.length - 1; i >= 0; i -= 1) {
      const ring = rings[i];
      if (ring.passed || ring.z < cam.z + 4 || ring.z > cam.z + VIEW_DISTANCE) continue;
      const p = project(ring.x, ring.y, ring.z, cam, focal, cx, horizonY);
      if (!p) continue;
      const r = Math.max(2, RING_RADIUS * p.s);
      const isNext = ring === nextRing;
      const pulse = isNext ? 0.75 + 0.25 * Math.sin(frame * 0.12) : 0.55;
      ctx.save();
      ctx.globalAlpha = pulse;
      ctx.strokeStyle = isNext ? '#ffb02e' : '#ff8c2e';
      ctx.lineWidth = Math.max(2, r * 0.14);
      ctx.shadowColor = '#ffb02e';
      ctx.shadowBlur = isNext ? 18 : 8;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.lineWidth = Math.max(1, r * 0.05);
      ctx.beginPath();
      ctx.arc(p.x, p.y, r * 0.82, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function drawPlane(w, h, state, titleMode) {
    const px = w / 2;
    // On the title screen the plane sits lower and smaller, clear of the
    // controls text; in play it rides higher, closer to the rings.
    const py = (titleMode ? h * 0.72 : h * 0.64) - state.pitchVis * 26;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(state.roll * 0.9);
    const s = (Math.min(w, h) / 720) * 0.62 * (titleMode ? 0.8 : 1);
    ctx.scale(s, s);
    // Soft shadow on the ground below, for depth.
    // Prop disc, spinning.
    ctx.fillStyle = 'rgba(40,40,50,0.10)';
    ctx.beginPath();
    ctx.ellipse(0, -118, 26, 42, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(30,30,40,0.35)';
    const blade = frame * 0.9;
    ctx.save();
    ctx.translate(0, -118);
    ctx.rotate(blade);
    ctx.fillRect(-3, -42, 6, 84);
    ctx.restore();
    ctx.fillStyle = '#e8b23a';
    ctx.beginPath();
    ctx.arc(0, -118, 7, 0, Math.PI * 2);
    ctx.fill();
    // Wings, cream with red tips.
    ctx.fillStyle = '#f2e6c9';
    ctx.beginPath();
    ctx.roundRect(-118, -96, 236, 26, 10);
    ctx.fill();
    ctx.fillStyle = '#d8442e';
    ctx.beginPath();
    ctx.roundRect(-118, -96, 22, 26, 9);
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(96, -96, 22, 26, 9);
    ctx.fill();
    // Tailplane and fin.
    ctx.fillStyle = '#d8442e';
    ctx.beginPath();
    ctx.roundRect(-58, 66, 116, 18, 8);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-14, 62);
    ctx.lineTo(14, 62);
    ctx.lineTo(8, 8);
    ctx.lineTo(-8, 8);
    ctx.closePath();
    ctx.fill();
    // Fuselage, seen from behind: cream body, red spine stripe, dark canopy.
    ctx.fillStyle = '#f2e6c9';
    ctx.beginPath();
    ctx.ellipse(0, -8, 30, 82, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#d8442e';
    ctx.beginPath();
    ctx.ellipse(0, -8, 30, 82, 0, Math.PI * 0.5, Math.PI * 1.5);
    ctx.fill();
    ctx.fillStyle = '#22303e';
    ctx.beginPath();
    ctx.ellipse(0, -52, 17, 24, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath();
    ctx.ellipse(-6, -60, 6, 10, -0.4, 0, Math.PI * 2);
    ctx.fill();
    // Navigation lights, blinking.
    if (frame % 40 < 26) {
      ctx.fillStyle = '#ff2e2e';
      ctx.beginPath();
      ctx.arc(-118, -83, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#2eff5e';
      ctx.beginPath();
      ctx.arc(118, -83, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawParticles(dt) {
    for (let i = particles.length - 1; i >= 0; i -= 1) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 60 * dt;
      ctx.globalAlpha = Math.max(0, p.life / 0.7);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawHud(w, h, state, rings, screen) {
    const kts = Math.round(state.speed * 1.944);
    const ft = Math.round(state.y * 3.281);
    const hdg = Math.round(((state.heading * 180) / Math.PI % 360) + 360) % 360;
    const clearance = state.y - terrainHeightAt(state.x, state.z);
    ctx.textBaseline = 'alphabetic';
    // Top-left instrument readouts.
    ctx.fillStyle = 'rgba(10, 20, 32, 0.55)';
    ctx.fillRect(14, 12, 300, 64);
    ctx.fillStyle = '#9fd8ff';
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.fillText('ALT', 26, 32);
    ctx.fillText('SPD', 126, 32);
    ctx.fillText('HDG', 226, 32);
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 22px system-ui, sans-serif';
    ctx.fillText(`${fmt(ft)} FT`, 26, 60);
    ctx.fillText(`${kts} KT`, 126, 60);
    ctx.fillText(`${String(hdg).padStart(3, '0')}°`, 226, 60);
    // Top-right score, rings, lives.
    ctx.fillStyle = 'rgba(10, 20, 32, 0.55)';
    ctx.fillRect(w - 314, 12, 300, 64);
    ctx.fillStyle = '#9fd8ff';
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.fillText('SCORE', w - 302, 32);
    ctx.fillText('RINGS', w - 202, 32);
    ctx.fillText('LIVES', w - 102, 32);
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 22px system-ui, sans-serif';
    ctx.fillText(fmt(state.score), w - 302, 60);
    ctx.fillText(`${state.rings}/${state.ringsTotal}`, w - 202, 60);
    ctx.fillStyle = '#ff5a3c';
    for (let i = 0; i < state.lives; i += 1) {
      const lx = w - 92 + i * 24;
      ctx.beginPath();
      ctx.moveTo(lx, 52);
      ctx.lineTo(lx + 8, 60);
      ctx.lineTo(lx + 16, 52);
      ctx.lineTo(lx + 8, 44);
      ctx.closePath();
      ctx.fill();
    }
    // Progress to the pass, top centre.
    const progress = clamp(state.z / GOAL_DISTANCE, 0, 1);
    const bw = Math.min(420, w * 0.34);
    const bx = (w - bw) / 2;
    ctx.fillStyle = 'rgba(10, 20, 32, 0.55)';
    ctx.fillRect(bx - 8, 16, bw + 16, 26);
    ctx.fillStyle = '#2c4a63';
    ctx.fillRect(bx, 26, bw, 6);
    ctx.fillStyle = '#ffb02e';
    ctx.fillRect(bx, 26, bw * progress, 6);
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`RIDGE PASS ${fmt(Math.max(0, GOAL_DISTANCE - state.z))} m`, w / 2, 36);
    ctx.textAlign = 'left';
    // Artificial horizon, bottom centre, with throttle bar beside it.
    const hx = w / 2;
    const hy = h - 64;
    const hr = 44;
    ctx.save();
    ctx.beginPath();
    ctx.arc(hx, hy, hr, 0, Math.PI * 2);
    ctx.clip();
    ctx.translate(hx, hy);
    ctx.rotate(-state.roll);
    ctx.translate(0, state.pitchVis * 18);
    ctx.fillStyle = '#5fb2ee';
    ctx.fillRect(-hr - 4, -hr - 40, hr * 2 + 8, hr + 40);
    ctx.fillStyle = '#7a5a34';
    ctx.fillRect(-hr - 4, 0, hr * 2 + 8, hr + 40);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-hr - 4, -1, hr * 2 + 8, 2);
    ctx.restore();
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(hx, hy, hr, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffb02e';
    ctx.beginPath();
    ctx.moveTo(hx - 12, hy);
    ctx.lineTo(hx + 12, hy);
    ctx.lineTo(hx, hy + 6);
    ctx.closePath();
    ctx.fill();
    // Throttle bar, bottom left of the horizon.
    ctx.fillStyle = 'rgba(10, 20, 32, 0.55)';
    ctx.fillRect(hx - 118, hy - 34, 16, 68);
    ctx.fillStyle = '#2c4a63';
    ctx.fillRect(hx - 116, hy - 32, 12, 64);
    ctx.fillStyle = '#37d67a';
    const th = state.throttle * 64;
    ctx.fillRect(hx - 116, hy + 32 - th, 12, th);
    ctx.fillStyle = '#9fd8ff';
    ctx.font = '700 11px system-ui, sans-serif';
    ctx.fillText('THR', hx - 118, hy + 48);
    // PULL UP warning.
    if (screen === SCREEN_PLAY && clearance < WARNING_CLEARANCE && clearance > CLEARANCE) {
      if (frame % 30 < 20) {
        ctx.fillStyle = '#ff2e2e';
        ctx.font = '900 34px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('⚠ PULL UP', w / 2, h * 0.3);
        ctx.textAlign = 'left';
      }
    }
    // Combo callout.
    if (state.combo >= 2 && screen === SCREEN_PLAY) {
      ctx.fillStyle = '#ffb02e';
      ctx.font = '900 20px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`COMBO x${state.combo}`, w / 2, h * 0.36);
      ctx.textAlign = 'left';
    }
  }

  function overlayTitle(w, h, best) {
    ctx.fillStyle = 'rgba(8, 16, 28, 0.45)';
    ctx.fillRect(0, 0, w, h);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 64px system-ui, sans-serif';
    ctx.fillText('RIDGELINE RUN', w / 2, h * 0.32);
    ctx.fillStyle = '#ffb02e';
    ctx.font = '700 24px system-ui, sans-serif';
    ctx.fillText('Thread the rings. Clear the pass.', w / 2, h * 0.32 + 40);
    ctx.fillStyle = '#dfeefc';
    ctx.font = '400 17px system-ui, sans-serif';
    ctx.fillText('← → / A D steer      ↑ ↓ / W S climb & descend      Shift throttle      Mouse steers too', w / 2, h * 0.55);
    ctx.fillText('Fly through the glowing rings for points. Mind the ridges — 3 lives.', w / 2, h * 0.55 + 28);
    ctx.fillText('P pauses · M mutes · R restarts', w / 2, h * 0.55 + 56);
    if (best > 0) {
      ctx.fillStyle = '#9fd8ff';
      ctx.font = '700 19px system-ui, sans-serif';
      ctx.fillText(`Best score: ${fmt(best)}`, w / 2, h * 0.55 + 92);
    }
    if (frame % 50 < 32) {
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 26px system-ui, sans-serif';
      ctx.fillText('PRESS ENTER OR CLICK TO FLY', w / 2, h * 0.78);
    }
    ctx.textAlign = 'left';
  }

  function overlayPaused(w, h) {
    ctx.fillStyle = 'rgba(8, 16, 28, 0.55)';
    ctx.fillRect(0, 0, w, h);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 48px system-ui, sans-serif';
    ctx.fillText('PAUSED', w / 2, h / 2);
    ctx.font = '400 18px system-ui, sans-serif';
    ctx.fillText('Press P or Enter to keep flying', w / 2, h / 2 + 36);
    ctx.textAlign = 'left';
  }

  function overlayOver(w, h, state, best) {
    ctx.fillStyle = 'rgba(8, 16, 28, 0.6)';
    ctx.fillRect(0, 0, w, h);
    ctx.textAlign = 'center';
    const cleared = state.over === 'cleared';
    ctx.fillStyle = cleared ? '#37d67a' : '#ff5a3c';
    ctx.font = '900 56px system-ui, sans-serif';
    ctx.fillText(cleared ? 'PASS CLEARED!' : 'CRASHED', w / 2, h * 0.36);
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 24px system-ui, sans-serif';
    ctx.fillText(
      cleared ? `You cleared the ridge in ${Math.round(state.time)}s` : 'The ridge wins this time.',
      w / 2,
      h * 0.36 + 40,
    );
    ctx.font = '400 20px system-ui, sans-serif';
    ctx.fillText(`Score ${fmt(state.score)}   ·   Rings ${state.rings}/${state.ringsTotal}   ·   Best ${fmt(best)}`, w / 2, h * 0.52);
    if (frame % 50 < 32) {
      ctx.font = '900 24px system-ui, sans-serif';
      ctx.fillText('PRESS ENTER TO FLY AGAIN', w / 2, h * 0.72);
    }
    ctx.textAlign = 'left';
  }

  function draw(state, rings, screen, best) {
    resize();
    frame += 1;
    const w = width;
    const h = height;
    const focal = h * 0.85;
    const cx = w / 2;
    const horizonY = h * 0.44 - state.pitchVis * 40 - (state.y - 26) * 0.12;
    const cam = { x: state.x, y: state.y + 2.5, z: state.z - 8, heading: state.heading };
    const nextRing = rings.find((ring) => !ring.passed);

    drawSky(w, h, horizonY, cam, state.time);
    drawTerrain(w, h, horizonY, cam, focal, cx);
    drawTrees(horizonY, cam, focal, cx);
    drawRings(rings, horizonY, cam, focal, cx, nextRing);
    drawPlane(w, h, state, screen === SCREEN_TITLE);
    drawParticles(STEP);
    // Vignette for a cockpit feel.
    const vg = ctx.createRadialGradient(cx, h / 2, Math.min(w, h) * 0.42, cx, h / 2, Math.max(w, h) * 0.72);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(4,10,18,0.28)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, w, h);
    drawHud(w, h, state, rings, screen);
    if (screen === SCREEN_TITLE) overlayTitle(w, h, best);
    else if (screen === SCREEN_PAUSED) overlayPaused(w, h);
    else if (screen === SCREEN_OVER) overlayOver(w, h, state, best);
  }

  return { draw, burst };
}
