'use strict';

const [EMPTY, STAR, SAND, WATER, OIL, WALL, WOOD, FIRE, SMOKE, STEAM, LAVA, ICE, SEED, STONE, STEM, FLOWER, ACID, FIREWORK, SPARK] =
  Array.from({ length: 19 }, (_, index) => index);

const materials = [
  ['空（消す）', 0x0b1026], ['星砂', 0xf5cf78], ['砂', 0xc8a078],
  ['水', 0x428dee], ['油', 0xa68449], ['壁', 0x6d7395],
  ['木', 0x906049], ['火', 0xff853b], ['煙', 0x62647e],
  ['蒸気', 0x9eb6d1], ['溶岩', 0xff592d], ['氷', 0x9ce1ef],
  ['種', 0xa3bc55], ['石', 0x51576c], ['茎', 0x54b473], ['花', 0xf397c3],
  ['酸', 0xb9ed46], ['花火玉', 0xf473a0], ['火花', 0xffe1a0],
];

const adjacent = {
  '-1': [[0, 1], [-1, 0], [1, 0], [0, -1]],
  1: [[0, 1], [1, 0], [-1, 0], [0, -1]],
};

const rays = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]];
const sparkColors = [0xff597f, 0xffb74f, 0xffed74, 0x81f6b5, 0x60dfff, 0x9da2ff, 0xec8fff, 0xfff5e4];

class Sandbox {
  constructor(width, height, random = Math.random) {
    this.width = width;
    this.height = height;
    this.random = random;
    this.wind = 0;
    this.cells = new Uint8Array(width * height);
    this.life = new Uint8Array(this.cells.length);
    this.variant = new Uint8Array(this.cells.length);
    this.updated = new Uint8Array(this.cells.length);
  }

  set(index, type, life) {
    this.cells[index] = type;
    this.variant[index] = type === EMPTY ? 0 : this.random() * 256;
    this.life[index] = life ?? this.initialLife(type);
    this.updated[index] = 1;
  }

  initialLife(type) {
    if (type === FIRE) return 16 + this.random() * 25;
    if (type === SMOKE || type === STEAM) return 28 + this.random() * 45;
    if (type === ACID) return 3;
    if (type === FIREWORK) return 65 + this.random() * 150;
    return 0;
  }

  neighbor(index, dx, dy) {
    const x = index % this.width + dx;
    const target = index + dx + dy * this.width;
    return x >= 0 && x < this.width && target >= 0 && target < this.cells.length ? target : -1;
  }

  move(from, to, displaced = EMPTY) {
    if (to < 0 || this.updated[to]) return false;
    if (this.cells[to] !== EMPTY && this.cells[to] !== displaced) return false;

    const type = this.cells[to];
    const life = this.life[to];
    const variant = this.variant[to];
    this.cells[to] = this.cells[from];
    this.life[to] = this.life[from];
    this.variant[to] = this.variant[from];
    this.cells[from] = type;
    this.life[from] = life;
    this.variant[from] = variant;
    this.updated[from] = this.updated[to] = 1;
    return true;
  }

  flow(i, side, displaced, spread) {
    return this.move(i, this.neighbor(i, 0, 1), displaced)
      || this.move(i, this.neighbor(i, side, 1), displaced)
      || this.move(i, this.neighbor(i, -side, 1), displaced)
      || (spread && (this.move(i, this.neighbor(i, side, 0))
        || this.move(i, this.neighbor(i, -side, 0))));
  }

  thermal(i, type, side) {
    for (const [dx, dy] of adjacent[side]) {
      const j = this.neighbor(i, dx, dy);
      if (j < 0) continue;
      const other = this.cells[j];
      if ((type === WATER && other === LAVA) || (type === LAVA && other === WATER)) {
        this.set(type === LAVA ? i : j, STONE);
        this.set(type === WATER ? i : j, STEAM);
        return true;
      }
      if ((type === WATER && other === FIRE) || (type === FIRE && other === WATER)) {
        this.set(type === FIRE ? i : j, EMPTY);
        if (this.random() < 0.45) this.set(type === WATER ? i : j, STEAM);
        return true;
      }
    }
    return false;
  }

  ignite(i, side) {
    for (const [dx, dy] of adjacent[side]) {
      const j = this.neighbor(i, dx, dy);
      if (j < 0) continue;
      const type = this.cells[j];
      if (type === FIREWORK) this.life[j] = 1;
      if (this.updated[j]) continue;
      if (type === ICE) {
        if (this.random() < 0.18) this.set(j, WATER);
      } else if (type === OIL || type === WOOD || type === SEED || type === STEM || type === FLOWER) {
        const chance = type === OIL ? 0.48 : type === WOOD ? 0.12 : 0.22;
        if (this.random() >= chance) continue;
        this.set(j, FIRE);
        const above = this.neighbor(j, 0, -1);
        if (type === WOOD && this.cells[above] === EMPTY && !this.updated[above]) this.set(above, SMOKE);
      }
    }
  }

  corrode(i, side) {
    for (const [dx, dy] of adjacent[side]) {
      const j = this.neighbor(i, dx, dy);
      const other = this.cells[j];
      if (other === WATER) {
        this.set(i, WATER);
        return true;
      }
      if (other === SAND || other === STAR || other === WOOD || other === ICE) {
        this.set(j, SMOKE);
        if (--this.life[i] === 0) this.set(i, WATER);
        return true;
      }
    }
    return false;
  }

  burst(i) {
    this.set(i, EMPTY);
    const firstColor = Math.floor(this.random() * sparkColors.length);
    for (let direction = 0; direction < rays.length; direction++) {
      const [dx, dy] = rays[direction];
      for (let distance = 1; distance <= 3; distance++) {
        const j = this.neighbor(i, dx * distance, dy * distance);
        if (j < 0 || (this.cells[j] !== EMPTY && this.cells[j] !== SMOKE && this.cells[j] !== STEAM)) break;
        this.set(j, SPARK, 21 + distance * 3 + Math.floor(this.random() * 10));
        const color = (firstColor + direction + distance) % sparkColors.length;
        this.variant[j] = direction + color * rays.length;
      }
    }
  }

  flySpark(i) {
    const life = --this.life[i];
    if (!life) {
      this.set(i, EMPTY);
      return;
    }
    const [dx, dy] = rays[this.variant[i] % rays.length];
    const drift = life % 3 === 0 ? this.wind : 0;
    const x = Math.max(-1, Math.min(1, (life > 12 ? dx : 0) + drift));
    const y = life > 20 ? dy : life > 12 ? Math.max(0, dy) : 1;
    if (x || y) this.move(i, this.neighbor(i, x, y));
  }

  growSeed(i) {
    const support = this.cells[this.neighbor(i, 0, 1)];
    if (support !== WOOD && support !== WALL && support !== STONE && support !== SAND && support !== STAR) return;
    const wet = this.cells[this.neighbor(i, -1, 0)] === WATER
      || this.cells[this.neighbor(i, 1, 0)] === WATER
      || this.cells[this.neighbor(i, 0, -1)] === WATER;
    if (wet) this.set(i, STEM, 4 + Math.floor(this.random() * 6));
  }

  growStem(i) {
    if (!this.life[i] || this.random() >= 0.18) return;
    const tip = this.neighbor(i, 0, -1);
    if (tip < 0 || this.updated[tip] || this.cells[tip] !== EMPTY) return;
    const remaining = this.life[i] - 1;
    this.life[i] = 0;
    this.set(tip, remaining ? STEM : FLOWER, remaining);
  }

  step() {
    this.updated.fill(0);
    for (let y = this.height - 1; y >= 0; y--) {
      const rightward = this.random() < 0.5;
      const start = y * this.width + (rightward ? 0 : this.width - 1);
      const direction = rightward ? 1 : -1;
      for (let column = 0; column < this.width; column++) {
        const i = start + column * direction;
        const type = this.cells[i];
        if (this.updated[i] || type === EMPTY || type === WALL || type === STONE
          || type === WOOD || type === ICE || type === FLOWER) continue;
        const side = this.random() < 0.5 ? -1 : 1;

        switch (type) {
          case SAND:
          case STAR:
            this.flow(i, side, WATER, false);
            break;
          case SEED:
            this.growSeed(i);
            if (!this.updated[i] && !(this.wind && this.random() < 0.4
              && this.move(i, this.neighbor(i, this.wind, 0)))) this.flow(i, side, WATER, false);
            break;
          case STEM:
            this.growStem(i);
            break;
          case WATER:
            if (!this.thermal(i, type, side)) this.flow(i, side, OIL, true);
            break;
          case ACID:
            if (!this.corrode(i, side)) this.flow(i, side, EMPTY, true);
            break;
          case FIREWORK:
            if (--this.life[i] === 0 || adjacent[side].some(([dx, dy]) => {
              const other = this.cells[this.neighbor(i, dx, dy)];
              return other === FIRE || other === LAVA;
            })) this.burst(i);
            else this.flow(i, side, WATER, false);
            break;
          case SPARK:
            this.flySpark(i);
            break;
          case OIL:
            if (!this.move(i, this.neighbor(i, 0, -1), WATER)) this.flow(i, side, EMPTY, true);
            break;
          case LAVA:
            if (this.thermal(i, type, side)) break;
            this.ignite(i, side);
            if (this.random() < 0.24) this.flow(i, side, EMPTY, true);
            break;
          case FIRE:
          case SMOKE:
          case STEAM:
            if (type === FIRE) {
              if (this.thermal(i, type, side)) break;
              this.ignite(i, side);
            }
            if (--this.life[i] === 0) {
              this.set(i, type === FIRE && this.random() < 0.62 ? SMOKE
                : type === STEAM && this.random() < 0.025 ? WATER : EMPTY);
            } else {
              const drift = this.wind || (this.random() < (type === FIRE ? 0.65 : 0.35) ? side : 0);
              this.move(i, this.neighbor(i, drift, -1))
                || (this.wind && this.move(i, this.neighbor(i, this.wind, 0)))
                || this.move(i, this.neighbor(i, drift ? 0 : side, -1))
                || this.move(i, this.neighbor(i, -side, -1))
                || this.move(i, this.neighbor(i, side, 0))
                || this.move(i, this.neighbor(i, -side, 0));
            }
            break;
        }
      }
    }
  }

  preset(scene) {
    this.cells.fill(EMPTY);
    const { width, height } = this;
    const put = (x, y, type) => this.set(y * width + x, type);

    if (scene === 'volcano') {
      for (let x = 0; x < width; x++) {
        const slope = Math.min(1, Math.abs(x / width - 0.52) / 0.43);
        const rim = Math.floor(height * (0.33 + slope * 0.54));
        const crater = x / width > 0.46 && x / width < 0.57;
        const surface = crater ? rim + Math.floor(height * 0.12) : rim;
        for (let y = surface; y < height; y++) put(x, y, STONE);
        if (crater || (x / width >= 0.57 && x / width < 0.86)) {
          const top = crater ? Math.floor(height * 0.36) : surface - 2;
          for (let y = top; y < surface; y++) put(x, y, LAVA);
        }
      }
    } else if (scene === 'aquarium') {
      const left = Math.floor(width * 0.13);
      const right = width - left - 1;
      const bottom = Math.floor(height * 0.86);
      for (let y = Math.floor(height * 0.23); y <= bottom; y++) {
        for (let x = left; x <= right; x++) {
          if (x === left || x === right || y === bottom) put(x, y, WALL);
          else if (y >= bottom - Math.ceil(height * 0.09)) put(x, y, SAND);
          else if (y >= height * 0.48) put(x, y, WATER);
          else if (y >= height * 0.41) put(x, y, OIL);
        }
      }
    } else if (scene === 'garden') {
      for (let x = 0; x < width; x++) {
        const ground = Math.floor(height * (0.77 + 0.045 * Math.cos(x / width * Math.PI * 4)));
        for (let y = ground; y < height; y++) put(x, y, y === ground ? SAND : WALL);
        if (x < 2 || x >= width - 2 || x % 3 !== 0) continue;
        put(x, ground - 1, SEED);
        for (let y = 2 + x % 5; y < ground - 1; y += 6 + x % 5) put(x, y, WATER);
      }
    }
  }

  terrain() {
    this.cells.fill(EMPTY);
    const { width, height, random } = this;
    const pond = width * (0.26 + random() * 0.08);
    const vent = width * (0.74 + random() * 0.08);
    const phase = random() * Math.PI * 2;
    const surface = new Uint16Array(width);
    for (let x = 0; x < width; x++) {
      const pondDepth = Math.max(0, 1 - Math.abs(x - pond) / (width * 0.15));
      const ventDepth = Math.max(0, 1 - Math.abs(x - vent) / (width * 0.12));
      const hill = Math.sin(x / width * Math.PI * 4 + phase) * 0.055;
      const floor = Math.round(height * (0.68 + hill + pondDepth * 0.24 + ventDepth * 0.24));
      surface[x] = floor;
      for (let y = floor; y < height; y++) {
        this.set(y * width + x, y <= floor + 1 ? (ventDepth > 0 ? STONE : WALL)
          : y < floor + 5 ? (ventDepth > 0 ? STONE : SAND) : WALL);
      }
      if (pondDepth > 0.15) {
        for (let y = Math.ceil(height * 0.76); y < floor; y++) this.set(y * width + x, WATER);
      }
      if (ventDepth > 0.15) {
        for (let y = Math.ceil(height * 0.78); y < floor; y++) this.set(y * width + x, LAVA);
      }
    }
    for (const position of [0.09, 0.51, 0.62, 0.95]) {
      const x = Math.round(width * (position + (random() - 0.5) * 0.035));
      const treeHeight = Math.max(4, Math.round(height * (0.07 + random() * 0.075)));
      const top = surface[x] - treeHeight;
      for (let y = top; y < surface[x]; y++) this.set(y * width + x, WOOD);
      const crown = Math.max(2, Math.round(treeHeight * 0.39));
      for (let dy = -crown; dy <= crown; dy++) {
        for (let dx = -crown; dx <= crown; dx++) {
          if (dx * dx + dy * dy <= crown * crown && x + dx >= 0 && x + dx < width && top + dy >= 0) {
            const i = (top + dy) * width + x + dx;
            if (this.cells[i] === EMPTY) this.set(i, random() < 0.08 ? FLOWER : STEM);
          }
        }
      }
    }
    for (let n = 0; n < width * 1.6; n++) {
      const x = Math.floor(width * (0.06 + random() * 0.53));
      const y = Math.floor(height * (0.06 + random() * 0.27));
      this.set(y * width + x, STAR);
    }
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { Sandbox, EMPTY, STAR, SAND, WATER, OIL, WALL, WOOD, FIRE, SMOKE, STEAM, LAVA, ICE, SEED, STONE, STEM, FLOWER, ACID, FIREWORK, SPARK };
}

if (typeof document !== 'undefined') start();

function start() {
  const byId = (id) => document.getElementById(id);
  const canvas = byId('world');
  const ctx = canvas.getContext('2d');
  const buffer = document.createElement('canvas');
  const bufferCtx = buffer.getContext('2d');
  const palette = byId('palette');
  const play = byId('play');
  const size = byId('size');
  const line = byId('line');
  const fps = byId('fps');
  const notice = byId('notice');
  const buttons = [];
  let world;
  let pixels;
  let selected = STAR;
  let playing = true;
  let pointer = null;
  let frameId;
  let intervalStart = 0;
  let frameCount = 0;
  let slowIntervals = 0;
  let fastIntervals = 0;
  let substeps = 3;

  function select(type) {
    buttons[selected].setAttribute('aria-pressed', 'false');
    selected = type;
    buttons[selected].setAttribute('aria-pressed', 'true');
  }

  for (const [type, [name, color]] of materials.entries()) {
    if (type === SPARK) continue;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'material';
    button.setAttribute('aria-pressed', String(type === selected));
    const swatch = document.createElement('span');
    swatch.className = 'swatch';
    swatch.style.setProperty('--chip', '#' + color.toString(16).padStart(6, '0'));
    button.append(swatch, name);
    button.addEventListener('click', () => select(type));
    buttons.push(button);
    palette.append(button);
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(24, Math.round(rect.width / 3));
    const height = Math.max(24, Math.round(rect.height / 3));
    canvas.width = Math.max(1, Math.round(rect.width));
    canvas.height = Math.max(1, Math.round(rect.height));
    if (world?.width !== width || world?.height !== height) {
      const next = new Sandbox(width, height);
      if (world) {
        next.wind = world.wind;
        for (let y = 0; y < height; y++) {
          const oldRow = Math.floor((y + 0.5) * world.height / height) * world.width;
          for (let x = 0; x < width; x++) {
            const old = oldRow + Math.floor((x + 0.5) * world.width / width);
            const i = y * width + x;
            next.cells[i] = world.cells[old];
            next.life[i] = world.life[old];
            next.variant[i] = world.variant[old];
          }
        }
      } else {
        next.terrain();
      }
      world = next;
      pointer = null;
      buffer.width = width;
      buffer.height = height;
      pixels = bufferCtx.createImageData(width, height);
    }
    render(performance.now());
  }

  const clamp = (value) => Math.max(0, Math.min(255, value));
  const phase = Array.from({ length: 256 }, (_, index) => index * Math.PI / 128);

  function render(time) {
    const data = pixels.data;
    for (let i = 0, p = 0; i < world.cells.length; i++, p += 4) {
      const type = world.cells[i];
      let color = materials[type][1];
      const variant = world.variant[i];
      let light = type === EMPTY ? 0 : (variant - 128) * 0.15;
      if (type === STAR) {
        const glow = Math.sin(time * 0.007 + phase[variant]);
        color = glow > 0.12 ? (glow > 0.89 ? 0xfff3ba : 0xf4cd79) : 0xceaff5;
        light += glow * 15;
      } else if (type === LAVA) {
        const glow = Math.sin(time * 0.005 + phase[variant]);
        color = glow > 0.74 ? 0xffae42 : 0xf15a29;
        light += glow * 14;
      } else if (type === SPARK) {
        color = sparkColors[Math.floor(variant / rays.length)];
        light = world.life[i] > 27 ? 45 : Math.min(0, (world.life[i] - 14) * 9);
      } else if (type === ACID) {
        light -= (3 - world.life[i]) * 18;
      } else if (type === FLOWER) {
        color = variant < 90 ? 0xf5d482 : variant < 180 ? 0xf397c3 : 0xb9a0fa;
      }

      data[p] = clamp((color >> 16) + light);
      data[p + 1] = clamp(((color >> 8) & 255) + light);
      data[p + 2] = clamp((color & 255) + light);
      data[p + 3] = 255;
    }
    bufferCtx.putImageData(pixels, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(buffer, 0, 0, canvas.width, canvas.height);
    if (pointer?.straight) {
      ctx.beginPath();
      ctx.moveTo((pointer.start.x + 0.5) * canvas.width / world.width, (pointer.start.y + 0.5) * canvas.height / world.height);
      ctx.lineTo((pointer.last.x + 0.5) * canvas.width / world.width, (pointer.last.y + 0.5) * canvas.height / world.height);
      ctx.strokeStyle = '#ffffff9c';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }

  function tick(now) {
    if (playing) {
      for (let step = 0; step < substeps; step++) world.step();
    }
    render(now);
    if (!intervalStart) intervalStart = now;
    frameCount++;
    const elapsed = now - intervalStart;
    if (elapsed >= 1000) {
      const rate = Math.round(frameCount * 1000 / elapsed);
      fps.textContent = rate + ' FPS';
      if (playing) {
        slowIntervals = rate < 42 ? slowIntervals + 1 : 0;
        fastIntervals = rate >= 55 ? fastIntervals + 1 : 0;
        if (slowIntervals >= 3) substeps = 2;
        if (fastIntervals >= 8) substeps = 3;
      }
      intervalStart = now;
      frameCount = 0;
    }
    frameId = requestAnimationFrame(tick);
  }

  function point(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(world.width - 1, Math.floor((event.clientX - rect.left) * world.width / rect.width))),
      y: Math.max(0, Math.min(world.height - 1, Math.floor((event.clientY - rect.top) * world.height / rect.height))),
    };
  }

  function brush(centerX, centerY, type, radius) {
    const limit = Math.floor(radius);
    for (let dy = -limit; dy <= limit; dy++) {
      for (let dx = -limit; dx <= limit; dx++) {
        const x = centerX + dx;
        const y = centerY + dy;
        if (dx * dx + dy * dy > radius * radius || x < 0 || x >= world.width || y < 0 || y >= world.height) continue;
        const i = y * world.width + x;
        if (world.cells[i] !== type) world.set(i, type);
      }
    }
  }

  function stroke(from, to) {
    const distance = Math.max(Math.abs(to.x - from.x), Math.abs(to.y - from.y));
    for (let i = 0; i <= distance; i++) {
      const fraction = distance ? i / distance : 0;
      brush(Math.round(from.x + (to.x - from.x) * fraction), Math.round(from.y + (to.y - from.y) * fraction),
        pointer.type, pointer.radius);
    }
  }

  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  canvas.addEventListener('pointerdown', (event) => {
    if (pointer) return;
    const pos = point(event);
    if (event.button === 2 || event.altKey) {
      const type = world.cells[pos.y * world.width + pos.x];
      if (type !== SPARK) select(type);
      return;
    }
    if (event.button !== 0) return;
    pointer = { id: event.pointerId, start: pos, last: pos, straight: line.checked, type: selected, radius: (Number(size.value) - 1) / 2 };
    canvas.setPointerCapture(event.pointerId);
    if (!pointer.straight) stroke(pos, pos);
  });
  canvas.addEventListener('pointermove', (event) => {
    if (pointer?.id !== event.pointerId) return;
    const next = point(event);
    if (!pointer.straight) stroke(pointer.last, next);
    pointer.last = next;
  });
  canvas.addEventListener('pointerup', (event) => {
    if (pointer?.id !== event.pointerId) return;
    stroke(pointer.straight ? pointer.start : pointer.last, point(event));
    pointer = null;
  });
  for (const eventName of ['pointercancel', 'lostpointercapture']) {
    canvas.addEventListener(eventName, (event) => {
      if (pointer?.id === event.pointerId) pointer = null;
    });
  }

  size.addEventListener('input', () => { byId('size-value').value = size.value; });
  play.addEventListener('click', () => {
    playing = !playing;
    slowIntervals = fastIntervals = 0;
    play.textContent = playing ? 'Ⅱ 一時停止' : '▶ 再生';
  });
  byId('clear').addEventListener('click', () => {
    world.cells.fill(EMPTY);
    notice.value = 'キャンバスを消去しました。';
  });
  byId('terrain').addEventListener('click', () => {
    world.terrain();
    notice.value = '新しい地形を作りました。';
  });
  const wind = byId('wind');
  wind.addEventListener('click', () => {
    world.wind = world.wind === 1 ? -1 : world.wind + 1;
    wind.textContent = ['左風', '無風', '右風'][world.wind + 1];
    wind.setAttribute('aria-label', '風向き ' + wind.textContent + '。押して切替');
  });
  for (const button of document.querySelectorAll('[data-scene]')) {
    button.addEventListener('click', () => {
      pointer = null;
      world.preset(button.dataset.scene);
      notice.value = button.textContent + 'を作りました。';
    });
  }
  byId('save').addEventListener('click', () => {
    render(performance.now());
    canvas.toBlob((blob) => {
      if (!blob) {
        notice.value = '画像を保存できませんでした。';
        return;
      }
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'ほしざらサンドボックス.png';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      notice.value = 'PNGのダウンロードを開始しました。';
    }, 'image/png');
  });

  document.addEventListener('visibilitychange', () => {
    cancelAnimationFrame(frameId);
    intervalStart = frameCount = slowIntervals = fastIntervals = 0;
    if (document.hidden) {
      pointer = null;
      fps.textContent = '— FPS';
    } else {
      frameId = requestAnimationFrame(tick);
    }
  });
  resize();
  new ResizeObserver(resize).observe(canvas);
  if (!document.hidden) frameId = requestAnimationFrame(tick);
}
