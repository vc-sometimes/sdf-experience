#!/usr/bin/env node

// ═══════════════════════════════════════════════════════════
//  ISOMETRIC CITY - TERMINAL RENDERER
//  Fakes isometric 3D using Unicode blocks + ANSI truecolor
// ═══════════════════════════════════════════════════════════

const GRID = 28;
const MAX_H = 14;
const TICK_MS = 80;

// ── City layouts encoded as height arrays ──
function generateCity(type) {
  const h = new Float32Array(GRID * GRID);

  if (type === 'nyc') {
    // Manhattan: dense midtown spine, FiDi cluster, central park void
    for (let z = 0; z < GRID; z++) {
      for (let x = 0; x < GRID; x++) {
        const nx = x / GRID, nz = z / GRID;
        let v = 0;

        // Street grid gaps
        const isStreetX = x % 3 === 0;
        const isStreetZ = z % 4 === 0;
        if (isStreetX || isStreetZ) { h[z * GRID + x] = 0; continue; }

        // Midtown spine
        const midDist = Math.abs(nx - 0.5);
        v += Math.max(0, 1 - midDist * 4) * 12;

        // FiDi cluster (bottom)
        const fiDist = Math.sqrt((nx - 0.45) ** 2 + (nz - 0.85) ** 2);
        v += Math.max(0, 1 - fiDist * 5) * 10;

        // General density
        v += (Math.sin(x * 1.5) * Math.cos(z * 1.2) * 0.5 + 0.5) * 4;

        // Central park void
        if (nx > 0.35 && nx < 0.65 && nz > 0.25 && nz < 0.45) v = 0;

        // Some random tall towers
        if (Math.sin(x * 7.3 + z * 11.1) > 0.92) v += 5;

        h[z * GRID + x] = Math.min(Math.max(v, 0), MAX_H);
      }
    }
  } else if (type === 'sf') {
    // SF: hilly terrain + FiDi/SoMa cluster
    for (let z = 0; z < GRID; z++) {
      for (let x = 0; x < GRID; x++) {
        const nx = x / GRID, nz = z / GRID;
        const isStreet = x % 3 === 0 || z % 3 === 0;
        if (isStreet) { h[z * GRID + x] = 0; continue; }

        // Hills
        let terrain = Math.sin(nx * 5) * Math.cos(nz * 4) * 2;

        // FiDi cluster
        const fiDist = Math.sqrt((nx - 0.7) ** 2 + (nz - 0.6) ** 2);
        let buildings = Math.max(0, 1 - fiDist * 4) * 11;

        // SoMa
        const somaDist = Math.sqrt((nx - 0.55) ** 2 + (nz - 0.75) ** 2);
        buildings += Math.max(0, 1 - somaDist * 5) * 7;

        // Low residential elsewhere
        buildings += (Math.sin(x * 2.1 + z * 1.7) * 0.5 + 0.5) * 2;

        // Bay (empty)
        if (nz < 0.15 && nx > 0.3) buildings = 0;

        h[z * GRID + x] = Math.min(Math.max(terrain + buildings, 0), MAX_H);
      }
    }
  } else if (type === 'london') {
    // London: scattered clusters, river Thames
    for (let z = 0; z < GRID; z++) {
      for (let x = 0; x < GRID; x++) {
        const nx = x / GRID, nz = z / GRID;
        const isStreet = (x + z) % 4 === 0; // irregular streets
        if (isStreet && Math.random() > 0.3) { h[z * GRID + x] = 0; continue; }

        let v = 0;

        // City cluster
        const cityDist = Math.sqrt((nx - 0.55) ** 2 + (nz - 0.45) ** 2);
        v += Math.max(0, 1 - cityDist * 5) * 9;

        // Canary Wharf
        const cwDist = Math.sqrt((nx - 0.8) ** 2 + (nz - 0.7) ** 2);
        v += Math.max(0, 1 - cwDist * 7) * 11;

        // General low buildings
        v += (Math.sin(x * 1.8 + z * 2.3) * 0.5 + 0.5) * 3;

        // The Shard spike
        if (Math.abs(nx - 0.48) < 0.02 && Math.abs(nz - 0.52) < 0.02) v = MAX_H;

        // Thames river
        const riverZ = 0.5 + Math.sin(nx * 3) * 0.04;
        if (Math.abs(nz - riverZ) < 0.04) v = 0;

        h[z * GRID + x] = Math.min(Math.max(v, 0), MAX_H);
      }
    }
  } else if (type === 'tokyo') {
    for (let z = 0; z < GRID; z++) {
      for (let x = 0; x < GRID; x++) {
        const nx = x / GRID, nz = z / GRID;
        const isStreet = x % 4 === 0 || z % 4 === 0;
        if (isStreet) { h[z * GRID + x] = 0; continue; }

        let v = 0;

        // Shinjuku cluster
        const sDist = Math.sqrt((nx - 0.35) ** 2 + (nz - 0.4) ** 2);
        v += Math.max(0, 1 - sDist * 5) * 12;

        // Shibuya
        const shDist = Math.sqrt((nx - 0.5) ** 2 + (nz - 0.65) ** 2);
        v += Math.max(0, 1 - shDist * 6) * 8;

        // Dense mid-rise everywhere
        v += (Math.sin(x * 2.5) * Math.cos(z * 2.8) * 0.5 + 0.5) * 5;
        v += 2;

        // Tokyo Tower spike
        if (Math.abs(nx - 0.6) < 0.015 && Math.abs(nz - 0.5) < 0.015) v = MAX_H;

        h[z * GRID + x] = Math.min(Math.max(v, 0), MAX_H);
      }
    }
  }

  return h;
}

// ── Isometric projection ──
// Map (gridX, gridZ, height) to screen (col, row)
function isoProject(gx, gz, gy) {
  const sx = (gx - gz) * 2;
  const sy = (gx + gz) - gy * 1.1;
  return { x: sx, y: sy };
}

// ── ANSI truecolor helpers ──
function rgb(r, g, b) {
  r = Math.max(0, Math.min(255, Math.round(r)));
  g = Math.max(0, Math.min(255, Math.round(g)));
  b = Math.max(0, Math.min(255, Math.round(b)));
  return `\x1b[38;2;${r};${g};${b}m`;
}

function rgbBg(r, g, b) {
  r = Math.max(0, Math.min(255, Math.round(r)));
  g = Math.max(0, Math.min(255, Math.round(g)));
  b = Math.max(0, Math.min(255, Math.round(b)));
  return `\x1b[48;2;${r};${g};${b}m`;
}

const RESET = '\x1b[0m';

// ── Render frame ──
function render(heightMap, accentR, accentG, accentB, time) {
  const cols = process.stdout.columns || 120;
  const rows = process.stdout.rows || 40;

  // Z-buffer approach: for each screen pixel, track the closest (highest priority) voxel
  // Using a 2D char buffer
  const buf = [];
  const depth = [];
  for (let r = 0; r < rows; r++) {
    buf[r] = [];
    depth[r] = [];
    for (let c = 0; c < cols; c++) {
      buf[r][c] = { char: ' ', fg: [10, 10, 14], bg: null };
      depth[r][c] = 99999;
    }
  }

  // Center offset
  const cx = Math.floor(cols / 2);
  const cy = Math.floor(rows * 0.35);

  // Render back-to-front (painter's algorithm)
  for (let gz = 0; gz < GRID; gz++) {
    for (let gx = 0; gx < GRID; gx++) {
      const h = heightMap[gz * GRID + gx];
      if (h < 0.5) continue;

      const ih = Math.round(h);
      const depthVal = gx + gz;

      // Draw column from bottom to top
      for (let y = 0; y <= ih; y++) {
        const p = isoProject(gx, gz, y);
        const screenX = Math.round(p.x + cx);
        const screenY = Math.round(p.y + cy);

        if (screenX < 0 || screenX >= cols - 1 || screenY < 0 || screenY >= rows) continue;

        const heightNorm = ih / MAX_H;
        const yNorm = y / Math.max(ih, 1);

        // Brightness based on height and face
        const intensity = 0.15 + heightNorm * 0.7;
        const topBoost = y === ih ? 1.4 : 0.6;

        const r = accentR * intensity * topBoost;
        const g = accentG * intensity * topBoost;
        const b = accentB * intensity * topBoost;

        // Top face character
        let ch;
        if (y === ih) {
          // Top of building
          if (heightNorm > 0.7) ch = '█';
          else if (heightNorm > 0.4) ch = '▓';
          else ch = '▒';
        } else {
          // Side face
          ch = '░';
        }

        // Left face (one column to the left)
        if (screenX > 0 && depthVal >= depth[screenY][screenX]) {
          buf[screenY][screenX] = {
            char: ch,
            fg: [r * 255, g * 255, b * 255],
          };
          depth[screenY][screenX] = depthVal;
        }

        // Right face (one column to the right)
        if (screenX + 1 < cols && depthVal >= depth[screenY][screenX + 1]) {
          const shadowR = r * 0.55;
          const shadowG = g * 0.55;
          const shadowB = b * 0.55;
          buf[screenY][screenX + 1] = {
            char: y === ih ? '▓' : '░',
            fg: [shadowR * 255, shadowG * 255, shadowB * 255],
          };
          depth[screenY][screenX + 1] = depthVal;
        }
      }
    }
  }

  // Compose output string
  let output = '\x1b[H'; // cursor home
  for (let r = 0; r < rows; r++) {
    let line = '';
    for (let c = 0; c < cols; c++) {
      const cell = buf[r][c];
      line += rgb(cell.fg[0], cell.fg[1], cell.fg[2]) + cell.char;
    }
    output += line + RESET + '\n';
  }

  return output;
}

// ── HUD overlay ──
function drawHUD(output, cityName, buildingCount, tallest, frame) {
  const cols = process.stdout.columns || 120;
  const rows = process.stdout.rows || 40;

  function writeAt(row, col, text, r, g, b) {
    // Position cursor and write
    return `\x1b[${row + 1};${col + 1}H${rgb(r, g, b)}${text}${RESET}`;
  }

  let hud = '';

  // Top left
  hud += writeAt(1, 2, 'CITYGRID', 50, 50, 60);
  hud += writeAt(2, 2, '─'.repeat(12), 30, 30, 40);
  hud += writeAt(3, 2, `city  ${cityName.toUpperCase()}`, 60, 60, 70);

  // Top right
  const stats = `structures ${buildingCount}`;
  hud += writeAt(1, cols - stats.length - 3, stats, 50, 50, 60);
  const tall = `tallest    ${tallest}m`;
  hud += writeAt(2, cols - tall.length - 3, tall, 50, 50, 60);
  const fr = `frame      ${frame}`;
  hud += writeAt(3, cols - fr.length - 3, fr, 40, 40, 50);

  // Bottom
  const hint = '[ 1:NYC  2:SF  3:LDN  4:TKY  Q:QUIT ]';
  hud += writeAt(rows - 2, Math.floor((cols - hint.length) / 2), hint, 35, 35, 45);

  // Corner brackets
  hud += writeAt(0, 0, '┌', 25, 25, 35);
  hud += writeAt(0, cols - 1, '┐', 25, 25, 35);
  hud += writeAt(rows - 1, 0, '└', 25, 25, 35);
  hud += writeAt(rows - 1, cols - 1, '┘', 25, 25, 35);

  return hud;
}

// ═══════════════════════════════════════════════════════════
//  MAIN
// ═══════════════════════════════════════════════════════════
const cityConfigs = {
  nyc:    { name: 'Manhattan',      r: 0.2, g: 0.7, b: 1.0 },
  sf:     { name: 'San Francisco',  r: 1.0, g: 0.5, b: 0.2 },
  london: { name: 'London',         r: 0.3, g: 1.0, b: 0.5 },
  tokyo:  { name: 'Tokyo',          r: 1.0, g: 0.3, b: 0.5 },
};

let currentCityKey = 'nyc';
let heightData = generateCity(currentCityKey);
let frame = 0;
let animatedHeights = new Float32Array(GRID * GRID);

// Setup terminal
process.stdout.write('\x1b[?25l');   // hide cursor
process.stdout.write('\x1b[2J');     // clear
process.stdout.write('\x1b[?1049h'); // alt screen buffer

// Keyboard input
if (process.stdin.isTTY) {
  process.stdin.setRawMode(true);
}
process.stdin.resume();
process.stdin.setEncoding('utf8');

process.stdin.on('data', function(key) {
  if (key === 'q' || key === '\x03') {
    // Restore terminal
    process.stdout.write('\x1b[?25h');
    process.stdout.write('\x1b[?1049l');
    process.exit(0);
  }
  if (key === '1') { currentCityKey = 'nyc'; heightData = generateCity('nyc'); }
  if (key === '2') { currentCityKey = 'sf'; heightData = generateCity('sf'); }
  if (key === '3') { currentCityKey = 'london'; heightData = generateCity('london'); }
  if (key === '4') { currentCityKey = 'tokyo'; heightData = generateCity('tokyo'); }
});

// Animation loop
function tick() {
  frame++;

  // Animate heights rising
  for (let i = 0; i < GRID * GRID; i++) {
    animatedHeights[i] += (heightData[i] - animatedHeights[i]) * 0.08;
  }

  const city = cityConfigs[currentCityKey];

  let count = 0, tallest = 0;
  for (let i = 0; i < GRID * GRID; i++) {
    if (heightData[i] > 0.5) count++;
    if (heightData[i] > tallest) tallest = heightData[i];
  }

  const output = render(animatedHeights, city.r, city.g, city.b, frame);
  const hud = drawHUD(output, city.name, count, Math.round(tallest * 20), frame);

  process.stdout.write(output + hud);

  setTimeout(tick, TICK_MS);
}

tick();

// Cleanup on exit
process.on('exit', function() {
  process.stdout.write('\x1b[?25h');
  process.stdout.write('\x1b[?1049l');
  process.stdout.write(RESET);
});
