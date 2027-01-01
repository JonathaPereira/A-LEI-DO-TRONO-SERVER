import { addGenderPicker } from '../avatar-customizer';
import { template } from './template';
import {
  defaultAvatarForId,
  COURT_SEATS,
  COURT_ZONE,
  COURT_EMOTES,
  EMOTE_MS,
  courtLayout,
  nearCourtMirror,
  nearCourtTable,
  fireworksActive,
  loadSavedHallAvatar,
  saveHallAvatar,
  sanitizeHallAvatar,
  sanitizeHallStatePayload,
} from '../../../lib/hall-event/model';

export function mountCourt(host, accountId, actions) {
  const root = host.shadowRoot || host.attachShadow({ mode: 'open' });
  root.innerHTML = template;
  const {
    roomScene,
    world,
    tv0,
    tv1,
    tv2,
    toolsHot,
    glassHot,
    status,
    linkState,
    games,
    chat,
    rift,
    tourBtn,
    modeBtn,
    settings13,
    day,
    edit,
    voiceLabel,
    mic,
    sound,
    trigger,
    cam,
    share,

    seat,
    notice,
    glassBox,
    glassTitle,
    closeGlass,
    reflection,
    turnGlass,
    styleGlass,
    editor,
    closeBtn,
    preview,
    views,
    tabs,
    options,
    reset,
    undo,
    save,
    gate,
    arch,
    gateway,
    gateTitle,
    enterHall,
    jumpHall,
    plain,
    guide,
    spot,
    pointer,
    tip,
    progressText,
    stepTitle,
    explain,
    skipStep,
    prevStep,
    nextStep,
    prefs,
    prefsTitle,
    donePrefs,
    skyMode,
    quality14,
    clockHint,
    effectsToggle,
    callOptions,
    replayGate,
    replayTour,
    classicBtn,
  } = Object.fromEntries(Array.from(root.querySelectorAll('[id]'), (el) => [el.id, el]));
  const lifecycle = new AbortController();
  const { signal } = lifecycle;
  let raf = 0,
    delay = 0,
    toastTimer = 0;
  const images = [
    'night',
    'day',
    'faces',
    'table',
    'walk',
    'seat',
    'poses',
    'hair',
    'outfits',
    'gear',
    'weapons',
    'hats',
  ].map((name) => {
    const img = new Image();
    img.src = '/assets/court/' + name + '.webp';
    return img;
  });
  const crest = new Image();
  crest.src = '/assets/court-crown.svg';
  let tableRequest = null,
    home = null,
    preferredSeat = null,
    awaitingSeat = false,
    fallbackAt = Infinity,
    localSeats = false;
  let layout = courtLayout([]);
  // Voice-only clients have no illustrated presence. Fill unreserved places
  // locally, without writing synthetic accounts into the presence service.
  const voiceOnly = new Map();
  let occupancyKey = '';
  function rebuildSeats() {
    const ids = [];
    if (home !== null) ids.push(home);
    for (const m of members.values()) if (m.courtSeat !== null) ids.push(m.courtSeat);
    const present = new Set([...members.values()].map((m) => m.accountId));
    const callers = state.participants
      .filter((person) => !person.self && !present.has(person.accountId))
      .sort((a, b) => a.id.localeCompare(b.id));
    const active = new Set();
    for (const caller of callers) {
      const id = COURT_SEATS.findIndex((_, i) => !ids.includes(i));
      if (id === -1) break;
      ids.push(id);
      active.add(caller.id);
      const cached = voiceOnly.get(caller.id);
      voiceOnly.set(caller.id, {
        caller,
        id,
        avatar: cached?.avatar ?? unpack(defaultAvatarForId(caller.accountId || caller.id)),
      });
    }
    for (const id of voiceOnly.keys()) if (!active.has(id)) voiceOnly.delete(id);
    const key = ids.join(',');
    if (key !== occupancyKey) {
      occupancyKey = key;
      layout = courtLayout(ids);
      const spot = layout.byId.get(home);
      if (spot && returning && path.length) path = route(spot.x, spot.y);
      if (spot && goal === 1) {
        x = spot.x;
        y = spot.y;
        back = y > 554;
      }
    }
    world.dataset.tier = String(layout.tier);
    world.dataset.occupants = String(ids.length);
  }
  function drawChairs(front) {
    for (const spot of layout.spots) if (spot.y > 554 === front) chair(spot.x, spot.y);
  }
  const members = new Map();

  const feeds = [null, null, null],
    tvs = [tv0, tv1, tv2];
  let reverseGlass = false,
    lastGlass = 0;
  const [dark, light, sheet, oak, steps, bench, rest] = images;
  const init = {
      gender: 'masculino',
      fits: {},
      job: 1,
      weapon: 5,
      edge: '#55d6ff',
      cloth: '#3458c7',
      trim: '#f3b653',
      hairTint: null,
      hatColor: '#3458c7',
      mark: 0,
      auto: !matchMedia('(prefers-reduced-motion: reduce)').matches,
      emote: 0,
      model: 0,
      face: 0,
      skin: 2,
      brow: 2,
      beard: 3,
      iris: 0,
      fuzz: 0,
      tone: 0,
      frame: 1,
      rim: '#47c2ad',
      jewel: 0,
      dye: 0,
    },
    palette = ['#47c2ad', '#ffce68', '#e6e6f0', '#211923', '#b891fc', '#e35a52'];
  let player = { ...init },
    draft,
    historyList = [],
    view = 0,
    cache = new Map(),
    night = new Date().getHours() < 5 || new Date().getHours() >= 17;
  const skins = ['#ffddbd', '#f3b37c', '#cf8355', '#ab603b', '#83432d', '#552b24'];
  const pigments = ['#281914', '#64321e', '#a8451d', '#edb469', '#d3cbca', '#763847'];
  const irises = ['#784122', '#469985', '#4980ae', '#6d873c', '#935cac'];
  function mix(c, d) {
    return (
      'rgb(' + [1, 3, 5].map((i) => Math.round(parseInt(c.slice(i, i + 2), 16) * d)).join(',') + ')'
    );
  }
  function features(g, a, x, y, face) {
    const skin = skins[a.skin],
      hair = pigments[a.fuzz],
      eye = irises[a.iris],
      line = '#351b15';
    g.save();
    g.translate(x, y);
    g.scale(1, (148 - y) / 54);
    function shape(path, f, s, w = 1) {
      let p = new Path2D(path);
      if (f) {
        g.fillStyle = f;
        g.fill(p);
      }
      if (s) {
        g.strokeStyle = s;
        g.lineWidth = w;
        g.stroke(p);
      }
    }
    function oval(x, y, w, h, c) {
      g.beginPath();
      g.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
      g.fillStyle = c;
      g.fill();
    }
    function grad(y, h, c, l = 1.3, r = 0.62) {
      let z = g.createLinearGradient(0, y, 0, y + h);
      z.addColorStop(0, mix(c, l));
      z.addColorStop(1, mix(c, r));
      return z;
    }
    function both(f) {
      for (let j of [-1, 1]) {
        g.save();
        g.scale(j, 1);
        f();
        g.restore();
      }
    }
    both(() => {
      oval(40, 13, 10, 13, line);
      oval(40, 13, 9, 12, skin);
      oval(40, 13, 6, 8, mix(skin, 0.74));
    });
    const feminine = a.gender === 'feminino';
    let variant = face;
    face %= 4;
    let jaw = [
      'Q40 37 12 50 Q0 56 -12 50 Q-40 37 -40 4',
      'Q39 40 0 54 Q-39 40 -40 4',
      'L34 32 Q30 46 0 54 Q-30 46 -34 32 L-40 4',
      'Q43 43 0 54 Q-43 43 -40 4',
    ][face];
    if (variant > 3)
      jaw = [
        'Q38 30 0 56Q-38 30 -40 4',
        'L40 28Q35 48 0 49Q-35 48 -40 28Z',
        'L34 25L0 55L-34 25Z',
        'L36 31L17 50H-17L-36 31Z',
        'Q29 45 0 47Q-29 45 -40 4',
        'Q49 48 13 53H-13Q-49 48 -40 4',
        'L28 38Q0 70 -28 38Z',
        'Q47 38 0 49Q-47 38 -40 4',
      ][variant - 4];
    if (feminine) {
      const chin = [47, 51, 54, 46, 52, 47, 50, 51, 46, 49, 54, 46][variant];
      const cheek = [37, 36, 35, 42, 34, 43, 32, 36, 33, 43, 30, 38][variant];
      jaw =
        'Q' +
        cheek +
        ' 34 10 ' +
        (chin - 3) +
        ' Q0 ' +
        (chin + 3) +
        ' -10 ' +
        (chin - 3) +
        ' Q-' +
        cheek +
        ' 34 -40 4';
    }
    let high = [-45, -76, -44, -58][a.model] ?? -55;
    let outline = new Path2D(
      'M-40 4 Q-44 ' + high + ' 0 ' + high + ' Q44 ' + high + ' 40 4 ' + jaw + 'Z',
    );
    // Keep the collar fixed while the jaw changes shape and height.
    const collar = ((160 - y) * 54) / (148 - y);
    const neck = new Path2D(
      `M-14 36 Q-12 51 -15 ${collar - 10} Q-7 ${collar - 2} 0 ${collar} Q7 ${collar - 2} 15 ${collar - 10} Q12 51 14 36Z`,
    );
    g.save();
    g.clip(neck);
    g.fillStyle = grad(47, collar - 47, skin, 0.99, 0.89);
    g.fill(neck);
    for (const offset of [8, 5, 3]) {
      g.save();
      g.translate(0, offset);
      g.fillStyle = '#42130c16';
      g.fill(outline);
      g.restore();
    }
    g.restore();
    g.strokeStyle = mix(skin, 0.52);
    g.lineWidth = 0.9;
    g.stroke(neck);
    let color = g.createRadialGradient(-6, 8, 2, 0, 5, 49);
    color.addColorStop(0, mix(skin, 1.14));
    color.addColorStop(0.68, skin);
    color.addColorStop(1, mix(skin, 0.79));
    g.fillStyle = color;
    g.fill(outline);
    const edge = g.createLinearGradient(0, 24, 0, 51);
    edge.addColorStop(0, line);
    edge.addColorStop(1, mix(skin, 0.58));
    g.strokeStyle = edge;
    g.lineWidth = 1.25;
    g.stroke(outline);
    g.save();
    g.clip(outline);
    both(() => {
      let glow = g.createRadialGradient(26, 16, 1, 26, 16, 13);
      glow.addColorStop(0, '#f4715259');
      glow.addColorStop(1, '#e7402100');
      oval(26, 16, 13, 9, glow);
      g.save();
      g.translate([19, 19, 19, 19, 17, 21, 18, 20, 16, 21, 16, 19][variant], 1);
      g.rotate([0, 0, 0, 0, -0.16, 0.12, -0.13, 0.09, -0.11, 0.12, 0.04, -0.07][variant]);
      g.scale(feminine ? 1.07 : 1, feminine ? 1.13 : 0.94);
      if (a.blink) {
        shape('M-11 1Q0 9 13 -2', null, line, 2.4);
      } else {
        g.scale(
          variant === 8 ? 1.13 : 1,
          [0.94, 1.13, 0.86, 1.04, 1.28, 0.83, 1.03, 0.74, 1.32, 0.92, 0.84, 1.24][variant],
        );
        shape(
          [
            'M-12 3Q-5 -13 12 -4 Q13 10 1 10Q-8 10 -12 3',
            'M-13 1Q-1 -13 13 -3Q6 14 -13 1',
            'M-13 2L-7 -6Q4 -9 13 -5Q10 9 0 9Q-8 8 -13 2',
            'M-12 2Q-4 -15 11 -5Q14 12 0 11Q-9 11 -12 2',
          ][variant % 4],
          '#fff4dc',
        );
        oval(0, 1, 8.6, 9.3, '#21100f');
        oval(0, 1, 7.6, 8.5, grad(-6, 15, eye, 0.35, 1.6));
        oval(0, 0, 4.8, 6.6, '#1d1114');
        oval(-3, -3, 2.55, 2.7, 'white');
        oval(4, 4, 1.15, 1.15, '#fff4c8');
        shape('M-13 3 Q-8 -12 11 -7L15 -9Q14 -4 11 -2Q-3 -11 -13 3', '#281411');
        if (feminine) shape('M5 -7Q12 -6 18 -13L14 -6L19 -8L12 -2Z', '#2d1522');
        else if (face % 2) shape('M8 -6L15 -12L12 -6Z', '#281410');
      }
      g.restore();
      g.save();
      g.translate(0, feminine ? -6 : ((variant % 3) - 1) * 2);
      g.scale(1, feminine ? 0.78 : 1.08);
      shape(
        [
          'M6 -12Q16 -23 34 -13Q20 -18 8 -10Z',
          'M6 -11Q15 -26 33 -15Q19 -21 8 -9Z',
          'M6 -18Q23 -23 34 -12Q20 -16 7 -11Z',
          'M5 -11L22 -20L34 -14L22 -16L8 -7Z',
        ][a.brow],
        grad(-21, 14, hair, 1.4, 0.65),
        mix(hair, 0.55),
        0.75,
      );
      g.restore();
    });
    shape('M-3 18Q0 21 4 18', null, mix(skin, 0.48), 1.4);
    oval(0, 15, 2, 1, '#ffffff70');
    if (a.mouth === 1) {
      oval(0, 32, 6, 5, '#491715');
      oval(0, 34, 4, 2, '#c06053');
    } else if (a.mouth === 2) {
      shape('M-13 27Q0 25 13 27Q11 41 0 40Q-11 41 -13 27', '#4d1719', line);
      oval(0, 37, 6, 2, '#df756b');
      shape('M-11 27Q0 26 11 27L9 30H-9Z', '#fff5db');
    } else if (a.mouth === 3) {
      shape('M-11 30Q0 35 11 30', null, line, 1.8);
    } else if (feminine) {
      shape(
        [
          'M-13 27Q-6 24 0 27Q6 24 13 27Q0 41 -13 27',
          'M-14 26Q0 32 14 26Q0 44 -14 26',
          'M-12 29Q-3 25 1 28L13 24Q5 39 -12 29',
          'M-11 29Q-5 25 0 27Q6 25 11 29Q0 36 -11 29',
        ][face],
        '#a7404a',
        '#612328',
      );
      shape('M-9 28Q0 32 9 28', null, '#ffe4c8', 1.4);
    } else if (variant % 3 === 1) {
      shape('M-12 28Q0 37 14 25', null, line, 2.6);
    } else if (variant % 3 === 2) {
      shape('M-11 30Q0 26 11 30', null, line, 2.5);
    } else {
      shape(
        face === 2 ? 'M-15 29Q2 34 16 25Q4 41 -15 29' : 'M-16 27Q0 31 16 27Q0 48 -16 27',
        '#511d18',
        line,
        1,
      );
      shape('M-13 28Q0 31 13 28Q1 35 -13 28', '#fffbed');
    }
    if (a.beard === 1 || a.beard === 3) {
      const short = a.beard === 1;
      shape(
        short
          ? 'M-42 0 Q-33 32 -15 34Q0 46 15 34 Q33 32 42 0V60H-42Z'
          : 'M-43 -5 Q-29 31 -16 29Q0 45 16 29Q29 31 43 -5V60H-43Z',
        grad(19, 36, hair, 1.55, 0.64),
      );
      both(() => {
        for (let i = 0; i < 12; i++) {
          let u = i * 2.8,
            v = 44 - u * u * 0.021;
          shape('M' + u + ' ' + v + 'l-2 4', null, '#ffffff2b', 0.8);
        }
      });
    }
    if (a.beard === 2 || a.beard === 3)
      both(() =>
        shape(
          'M0 23Q7 19 15 24Q20 28 24 25Q21 33 12 28Q5 25 0 26Z',
          grad(21, 9, hair),
          mix(hair, 0.52),
          0.6,
        ),
      );
    if (a.beard === 2) shape('M-9 41Q0 37 9 41L5 54H-5Z', grad(40, 15, hair));
    if (a.beard >= 4) {
      let ink = grad(21, 38, hair, 1.52, 0.53),
        dark = mix(hair, 0.54);
      if ([4, 6, 7, 9].includes(a.beard))
        both(() =>
          shape(
            a.beard === 4
              ? 'M0 22Q12 18 19 25Q26 28 29 19Q29 36 15 29Q4 24 0 26Z'
              : 'M0 23Q12 18 19 26L17 30Q7 25 0 27Z',
            ink,
            dark,
            0.8,
          ),
        );
      if (a.beard === 5 || a.beard === 6 || a.beard === 9) {
        both(() => {
          for (let j = 0; j < 68; j++) {
            let u = (j * 13.7) % 36,
              v = 49 - u * u * 0.016 - (j % 6) * 1.54;
            shape('M' + u + ' ' + v + 'l-1 1.4', null, mix(hair, 0.9), 0.65);
          }
        });
      }
      if ([6, 7, 8, 9].includes(a.beard)) {
        shape(
          [
            'M-40 9Q-30 42 -13 37Q0 46 13 37Q30 42 40 9V58H-40Z',
            'M-38 6L-21 35Q0 42 21 35L38 6L43 60H-43Z',
            'M-11 38Q0 43 11 38L6 54H-6Z',
            'M-40 1L-22 29L-26 44L-42 21ZM40 1L22 29L26 44L42 21Z',
          ][a.beard - 6],
          ink,
          dark,
          0.75,
        );
      }
    }
    g.restore();
    if (a.beard === 7 || a.beard === 8) {
      let w = a.beard === 7 ? 25 : 8;
      shape(
        'M-' + w + ' 40Q0 44 ' + w + ' 40Q' + w + ' 56 0 65Q-' + w + ' 56 -' + w + ' 40Z',
        grad(39, 25, hair, 1.1, 0.56),
      );
      both(() => {
        for (let i = 1; i < 5; i++)
          shape('M' + (w * i) / 6 + ' 44l-' + i + ' ' + (17 - i * 2), null, '#ffffff29', 1);
      });
    }
    if (a.mark === 1)
      both(() => {
        for (let i = 0; i < 7; i++)
          oval(14 + i * 2.7, 13 + Math.sin(i * 8) * 3, 0.77, 0.86, mix(skin, 0.56));
      });
    if (a.mark === 2) shape('M21 -28L28 -10M29 9L33 21', null, '#992f25', 1.7);
    if (a.mark === 3) both(() => shape('M14 15L36 9L24 17L33 17L18 22', a.edge));
    if (a.mark === 4) shape('M0 -31L5 -23L0 -14L-5 -23Z', a.edge, '#ffdc87');
    g.restore();
  }

  const catalog = new Map();
  // The front hair tiles include painted ears. Keep their shading independent of hair dye.
  const earBounds = [
    [67, 259, 202, 10, 20],
    [65, 250, 211, 17, 25],
    [70, 248, 205, 13, 19],
    [58, 248, 209, 16, 23],
    [80, 253, 215, 16, 22],
    [60, 251, 207, 9, 21],
    [65, 248, 214, 16, 22],
    [55, 210, 212, 12, 18],
  ];
  function piece(kind, i, tint, trim, skin) {
    let key = [kind, i, tint, trim, skin].join();
    if (catalog.has(key)) return recent(catalog, key);
    let el = document.createElement('canvas');
    el.width = el.height = 312;
    let c = el.getContext('2d', { willReadFrequently: true }),
      img = images[7 + kind],
      size = img.width / (kind === 3 ? 2 : 4);
    c.drawImage(
      img,
      (i % (kind === 3 ? 2 : 4)) * size + 1,
      Math.floor(i / (kind === 3 ? 2 : 4)) * size + 1,
      size - 2,
      size - 2,
      0,
      0,
      312,
      312,
    );
    const rgb = (s) => s && [1, 3, 5].map((j) => parseInt(s.slice(j, j + 2), 16));
    let color = rgb(tint),
      accent = rgb(trim);
    const complexion = rgb(skin);
    const ears = complexion && earBounds[(i % 4) + (i >= 8 ? 4 : 0)];
    if (color || accent || kind === 0) {
      let im = c.getImageData(0, 0, 312, 312),
        d = im.data;
      for (let k = 0; k < d.length; k += 4) {
        if (d[k + 3] < 15) {
          d[k + 3] = 0;
          continue;
        }
        let r = d[k],
          f = d[k + 1],
          b = d[k + 2],
          lum = r * 0.3 + f * 0.58 + b * 0.12;
        let blue = b > r * 1.17 && b > f * 1.05,
          metal = r > f * 1.1 && f > b * 1.16 && r > 105;
        let target =
          kind === 0
            ? color
            : kind === 1 || kind === 3
              ? blue
                ? color
                : metal
                  ? accent
                  : null
              : i === 10 && f > r && f > b
                ? color
                : blue || i === 11 || (i === 14 && b > r)
                  ? color
                  : null;
        if (kind === 2 && i < 8 && !metal && b > r * 1.02 && lum > 20) target = color;
        if (kind === 2 && i === 8 && blue) target = color;
        if (kind === 4 && i === 3 && r > f * 1.25 && f > b && r > 55 && r < 167) target = color;
        if (ears) {
          const [left, right, cy, rx, ry] = ears;
          const x = (k / 4) % 312,
            y = Math.floor(k / 1248);
          const dx = x - (x < 156 ? left : right);
          const fade = (i === 1 || i === 10) && y > 124 && y < 192 && Math.abs(dx) < 23;
          if ((dx / rx) ** 2 + ((y - cy) / ry) ** 2 < 1.22 || fade) {
            const blend = fade ? Math.min(1, (y - 124) / 60) : 1;
            for (let j = 0; j < 3; j++) {
              const base = color ? (color[j] * lum) / 90 : d[k + j];
              d[k + j] = base * (1 - blend) + ((complexion[j] * lum) / 165) * blend;
            }
            continue;
          }
        }
        if (!target) continue;
        let amount = kind === 0 ? lum / 90 : blue ? b / 171 : lum / 182;
        for (let j = 0; j < 3; j++)
          d[k + j] = Math.min(255, target[j] * Math.min(1, amount) + Math.max(0, amount - 1) * 146);
      }
      c.putImageData(im, 0, 0);
    }
    return remember(catalog, key, el, 48);
  }
  function newHair(c, a, back) {
    const n = a.model - 4,
      i = (n % 4) + 8 * Math.floor(n / 4) + (back ? 4 : 0);
    const img = piece(0, i, a.hairTint, null, back ? null : skins[a.skin]);
    const w = [181, 168, 182, 170, 174, 178, 169, 177][n];
    let left = [164, 158, 164, 159, 164, 157, 155, 151][n];
    c.drawImage(
      img,
      192 - (left * w) / 312,
      back ? 2 : [-2, -6, -5, -6, -12, -18, -8, -8][n],
      w,
      w,
    );
  }
  const widths = [65, 56, 57, 55, 54, 53, 62, 55, 58, 55, 50, 54];
  const tops = [2, 4, 1, 7, 3, 0, 2, 1, -2, -1, -1, -1];
  function fitID(a, type) {
    return type + ':' + a.model + ':' + a[type];
  }
  function fit(a, type) {
    return a.fits?.[fitID(a, type)] || [100, 0];
  }
  function mount(a, rev) {
    const m = a.model,
      index = a.jewel - 4;
    const head = widths[m] + (rev ? [0, 0, 0, 1, 1, 0, 0, 0, 0, 0, 0, -1][m] : 0);
    const [scale, lift] = fit(a, 'jewel');
    const w =
      (head *
        [
          1.49, 1.16, 1.25, 1.03, 1.49, 1.37, 1.14, 1.03, 1.32, 1.26, 1.1, 1.19, 1.11, 1.13, 1.46,
          1.13,
        ][index] *
        scale) /
      100;
    const h =
      w *
      [
        0.74, 0.72, 0.77, 0.68, 0.71, 0.72, 0.75, 0.71, 0.92, 0.77, 0.76, 0.96, 0.81, 0.79, 0.87,
        0.85,
      ][index];
    const top = tops[m] + (rev ? 2 : 0);
    const base =
      (index >= 8 || index === 0 ? 0 : top) +
      [24, 15, 15, -10, 18, 14, 8, 17, 26, 25, 18, 24, 21, 22, 25, 24][index] +
      lift;
    const offset = [2, 0, 0, 0, 0, -1, 0, 0, 0, 5, 0, 0, -2, 0, 0, 0][index];
    return {
      w,
      h,
      left: offset - w / 2,
      y:
        base -
        h *
          [
            0.845, 0.46, 0.65, 0.5, 0.62, 0.65, 0.35, 0.53, 0.61, 0.57, 0.64, 0.49, 0.59, 0.63,
            0.54, 0.69,
          ][index],
    };
  }
  function hat(c, a, rev = false) {
    if (a.jewel < 4) return;
    const { w, h, left, y } = mount(a, rev);

    const art =
      a.jewel >= 12 ? piece(4, a.jewel - 12, a.hatColor) : piece(2, a.jewel + 4, a.hatColor);
    c.save();
    if (a.jewel === 4) {
      c.translate(left, y);
      c.scale(w, h);
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(1, 0);
      c.lineTo(1, 1);
      c.lineTo(0.81, 1);
      c.lineTo(0.81, 0.91);
      c.bezierCurveTo(0.67, 0.86, 0.36, 0.75, 0.14, 0.89);
      c.lineTo(0.14, 1);
      c.lineTo(0, 1);
      c.closePath();
      c.clip();
      c.shadowOffsetY = 2;
      c.shadowBlur = 4;
      c.shadowColor = '#210c07aa';
      c.drawImage(art, 0, 0, 1, 1);
    } else c.drawImage(art, left, y, w, h);
    c.restore();
  }
  function above(a) {
    return a.jewel < 4 ? 5 : Math.max(3, -mount(a, false).y);
  }
  function adjust(type, label) {
    if (!draft[type]) return;
    const box = document.createElement('div');
    box.className = 'fitting';
    const key = fitID(draft, type);
    let old = fit(draft, type);
    const title = document.createElement('strong');
    title.textContent = label;
    box.append(title);
    button(box, 'Restaurar encaixe', false, () => {
      let f = { ...draft.fits };
      delete f[key];
      change('fits', f);
    });
    for (const [idx, name, min, max] of [
      [0, 'Tamanho', 80, 120],
      [1, 'Altura', -7, 7],
    ]) {
      const l = document.createElement('label'),
        i = document.createElement('input'),
        out = document.createElement('output');
      i.type = 'range';
      i.min = String(min);
      i.max = String(max);
      i.value = idx ? -old[idx] : old[idx];
      i.setAttribute('aria-label', label + ' · ' + name);
      function display() {
        out.textContent = i.value + (idx ? '' : '%');
      }
      display();
      l.append(String(name), i, out);
      box.append(l);
      let before;
      i.oninput = () => {
        before ??= { ...draft };
        const v = [...fit(draft, type)];
        v[idx] = Number(i.value) * (idx ? -1 : 1);
        draft.fits = { ...draft.fits, [key]: v };
        display();
        if (view > 2) return;
        portrait(preview, draft, view);
      };
      i.onchange = () => {
        if (before) {
          rememberEdit(before);
          before = null;
          undo.disabled = false;
        }
      };
    }
    options.append(box);
  }
  function garment(c, a, row, offset, side = 0) {
    if (a.perform && a.perform !== 3 && a.job) {
      let w = 104;
      c.drawImage(piece(3, a.job - 1, a.cloth, a.trim), -45, -143 + offset, w, row === 3 ? 80 : 92);
      return;
    }
    if (!a.job) return;
    let w = row === 3 ? 98 : 96,
      h = row === 3 ? 73 : 87;
    c.drawImage(piece(1, a.job - 1 + row * 4, a.cloth, a.trim), -w / 2 + side, -143 + offset, w, h);
  }
  function weapon(c, a, x, y, rot, l = 103, num = a.weapon) {
    if (!num) return;
    c.save();
    c.translate(x, y);
    c.rotate(rot);
    let pivot = [0, 0.82, 0.83, 0.84, 0.84, 0.78, 0.8, 0.5, 0.81][num];
    c.drawImage(piece(2, num - 1, a.edge), -l * 0.51, -l * pivot, l, l);
    c.restore();
  }
  function rack(c, a, rev, offset) {
    if (a.weapon && (!a.perform || a.perform === 3))
      weapon(
        c,
        a,
        rev ? -14 : -16,
        -96 + offset,
        0.96,
        [0, 113, 110, 114, 111, 105, 98, 99, 119][a.weapon],
      );
  }
  function action(c, a, k, p) {
    if (!k || p < 0 || p >= 1) return;
    let u = Math.sin(p * Math.PI),
      h = a.edge;
    c.save();
    c.lineCap = 'round';
    c.lineJoin = 'round';
    function line(x, y, X, Y, w, f) {
      c.strokeStyle = f;
      c.lineWidth = w;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(X, Y);
      c.stroke();
    }
    function disk(x, y, r, f) {
      c.fillStyle = f;
      c.beginPath();
      c.arc(x, y, r, 0, 7);
      c.fill();
    }
    function glow(x, y, r) {
      let f = c.createRadialGradient(x, y, 0, x, y, r);
      f.addColorStop(0, '#ffffff');
      f.addColorStop(0.2, h);
      f.addColorStop(1, h + '00');
      disk(x, y, r, f);
    }
    function ring(x, y, r, w, col, start = 0, end = 7) {
      c.lineWidth = w;
      c.strokeStyle = col;
      c.beginPath();
      c.arc(x, y, r, start, end);
      c.stroke();
    }
    const sword = k === 2 || k === 4;
    let px = a.job ? 48 : 29,
      py = a.job ? 12 : 52;
    if (k !== 3) {
      if (sword) {
        let turn = k === 4 ? p * 6.283 + 0.2 : 0.52 + u * 1.12 + Math.sin(6.28 * p) * 0.76;
        let num = a.weapon && ![5, 7].includes(a.weapon) ? a.weapon : 1;
        c.globalAlpha = u;
        ring(px, py, 67, 6, h + '88', turn - 2.24, turn - 1.58);
        ring(px, py, 68, 2, '#fffcda', turn - 2.1, turn - 1.55);
        c.globalAlpha = 1;
        weapon(c, a, px, py, turn, 86, num);
      }
    }
    c.globalAlpha = u;
    if (k === 1) {
      let X = px + 15,
        Y = py - 18 - u * 16;
      glow(X, Y, 29 * u);
      for (let j = 0; j < 9; j++) {
        let b = p * 8 + (j * 6.28) / 9;
        disk(X + Math.cos(b) * 22, Y + Math.sin(b) * 22, 2, '#fff5bb');
      }
      ring(X, Y, 17 + 6 * u, 1.7, h);
      ring(X, Y, 12, 1, 'white');
    }
    // All paths are functions of normalized time. No random sparks per frame or per viewer.
    if (k >= 5) {
      c.translate(px + 9, py - 9);
      const rise = Math.min(1, p * 4),
        release = Math.min(1, (1 - p) * 4);
      c.globalAlpha = rise * release;
      glow(0, 0, 13 + 7 * u);
      if (k === 5) {
        const charge = Math.max(0, Math.min(1, (p - 0.14) * 5));
        const height = charge * (78 + 8 * u);
        const bolt = new Path2D();
        bolt.moveTo(0, 0);
        for (let i = 1; i <= 10; i++) {
          const x = charge * (i * 2.5 + (i % 2 ? 6 : -5) + 3 * Math.sin(i * 4 + p * 27));
          const y = (-height * i) / 10;
          bolt.lineTo(x, y);
          if (i === 3 || i === 6 || i === 8) {
            const d = i === 6 ? -1 : 1;
            bolt.lineTo(x + d * 11 * charge, y - height * 0.07);
            bolt.lineTo(x + d * 9 * charge, y - height * 0.13);
            bolt.lineTo(x + d * 20 * charge, y - height * 0.22);
            bolt.moveTo(x, y);
          }
        }
        c.globalAlpha *= charge;
        for (const [w, col] of [
          [12, h + '28'],
          [6, h + '88'],
          [3, h],
          [1.35, '#fff'],
        ]) {
          c.strokeStyle = col;
          c.lineWidth = w;
          c.stroke(bolt);
        }
        glow(24, -height, 12 * charge);
        for (let i = 0; i < 6; i++) {
          const v = (p * 2 + i / 6) % 1;
          disk(
            24 + Math.cos(i * 5) * v * 22,
            -height + Math.sin(i * 5) * v * 20,
            1.9 * (1 - v),
            '#fff',
          );
        }
      } else if (k === 6) {
        c.translate(12, -68 * p);
        glow(0, 0, 25 * u);
        for (const d of [-1, 1]) {
          for (let i = 0; i < 5; i++) {
            const wing = -24 - 14 * Math.sin(p * 14) + 8 * i;
            c.beginPath();
            c.moveTo(0, 6);
            c.quadraticCurveTo(d * 12, -7, d * (30 - i * 4), wing);
            c.quadraticCurveTo(d * 14, 14, 0, 10 + i * 2);
            c.fillStyle = i % 2 ? h : '#fff2ad';
            c.fill();
          }
        }
        disk(0, -3, 4, '#fff');
      } else if (k === 7) {
        for (let i = -2; i <= 2; i++) {
          c.save();
          c.rotate(i * 0.34);
          const size = (i % 2 ? 14 : 20) * u;
          c.translate(0, -(21 + 22 * u));
          c.beginPath();
          c.moveTo(0, -size);
          c.lineTo(6, 0);
          c.lineTo(0, size * 0.62);
          c.lineTo(-6, 0);
          c.closePath();
          c.fillStyle = h + 'cc';
          c.fill();
          c.strokeStyle = '#e6fcff';
          c.lineWidth = 1.3;
          c.stroke();
          line(0, -size, 0, size * 0.62, 1, 'white');
          c.restore();
        }
      } else if (k === 8) {
        for (let i = 0; i < 6; i++) {
          const v = (p + i / 6) % 1,
            x = 38 - 52 * v + i * 4,
            y = -102 + 113 * v;
          const r = 6 * Math.sin(v * Math.PI);
          line(x, y, x + 12, y - 26, 3, h + '88');
          glow(x, y, 2 * r);
          line(x - r, y, x + r, y, 1.6, 'white');
          line(x, y - r, x, y + r, 1.6, 'white');
        }
      } else if (k === 9) {
        for (let i = 0; i < 6; i++) {
          const v = (p + i / 6) % 1,
            x = 8 + 19 * Math.sin(v * 9),
            y = -v * 83,
            r = 5 * Math.sin(v * Math.PI);
          glow(x, y, r * 3);
          line(x - r, y, x + r, y, 2.5, '#edfff0');
          line(x, y - r, x, y + r, 2.5, '#edfff0');
        }
      }
    }
    if (k === 3) {
      let r = 45 + u * 17;
      ring(0, -10, r, 5, h + '66');
      ring(0, -10, r - 3, 1.4, '#fff6c9');
      for (let j = 0; j < 9; j++) {
        let b = p * 4 + j * 0.698;
        glow(Math.sin(b) * r, -10 + Math.cos(b) * r, 8);
      }
    }
    c.restore();
  }
  let effect = null,
    nextEffect = 0;
  function schedule() {
    nextEffect = performance.now() + 18000 + Math.random() * 23000;
  }
  function perform(k) {
    effect = { id: Date.now(), k, start: performance.now() };
    schedule();
  }
  function tickEffects(ms) {
    for (const m of members.values()) {
      if (m.effect && ms - m.effect.start >= EMOTE_MS) m.effect = null;
    }
    if (effect && (ms - effect.start >= EMOTE_MS || walking() || goal !== pose)) effect = null;
    if (
      !editor.open &&
      !walking() &&
      goal === pose &&
      ms > nextEffect &&
      player.auto &&
      !document.hidden
    ) {
      perform(player.emote || 1 + Math.floor(Math.random() * (COURT_EMOTES.length - 1)));
    }
  }
  function motion(c, a, fx, now) {
    if (!fx) return;
    action(c, a, fx.k, (now - fx.start) / EMOTE_MS);
  }
  schedule();
  trigger.onclick = () => {
    if (walking() || pose !== goal || returning || awaitingSeat) {
      tell('Espere o personagem parar.');
      return;
    }
    perform(player.emote || 1 + Math.floor(Math.random() * (COURT_EMOTES.length - 1)));
  };

  function sprite(a, back = false) {
    let key = JSON.stringify([
      a.gender,
      a.model,
      a.tone,
      a.hairTint,
      a.face,
      a.skin,
      a.mark,
      a.beard,
      a.brow,
      a.fuzz,
      a.iris,
      a.mouth,
      a.blink,
      a.rim,
      a.frame,
      a.jewel <= 3 ? a.jewel : 0,
      fit(a, 'frame'),
      a.jewel <= 3 ? fit(a, 'jewel') : null,
      back,
    ]);
    if (cache.has(key)) return recent(cache, key);
    let el = document.createElement('canvas');
    el.width = 384;
    el.height = 512;
    let g = el.getContext('2d'),
      m = a.model > 3 ? 0 : a.model;
    g.drawImage(sheet, m * 384, back ? 512 : 0, 384, 512, 0, 0, 384, 512);
    let face = a.face ?? m,
      x = [196, 196, 190, 192][m],
      y = [94, 105, 93, 99][m];
    if ((a.hairTint || a.tone) && a.model < 4) {
      let im = g.getImageData(0, 0, 384, m === 3 ? 310 : 146),
        d = im.data;
      for (let k = 0; k < d.length; k += 4) {
        let dx = ((k / 4) % 384) - x,
          v = Math.floor(k / 1536),
          dy = v - y;
        if (!d[k + 3] || Math.abs(dx) > 120) continue;
        if (
          !back &&
          ((dx / 39) ** 2 + ((dy + 1) / 43) ** 2 < 1 ||
            (Math.abs(dx) < 51 && dy >= -3 && dy < 26) ||
            (Math.abs(dx) < 27 && dy > 15))
        )
          continue;
        if (v > 133 && Math.abs(dx) < 32) continue;
        if (v > 145 && (Math.abs(dx) < 57 || Math.abs(dx) > 110 || d[k] > d[k + 2] * 2.25))
          continue;
        let l = (0.3 * d[k] + 0.6 * d[k + 1] + 0.1 * d[k + 2]) * [3.1, 0.92, 1.32, 3.3][m];
        let color = a.hairTint
          ? [1, 3, 5].map((j) => parseInt(a.hairTint.slice(j, j + 2), 16) / 141)
          : [
              [],
              [0.31, 0.24, 0.23],
              [1.16, 0.51, 0.23],
              [1.32, 1.02, 0.57],
              [0.96, 0.96, 1.07],
              [0.68, 0.32, 0.69],
            ][a.tone];
        for (let j = 0; j < 3; j++) d[k + j] = color[j] * l;
      }
      g.putImageData(im, 0, 0);
    }

    let src = el;
    el = document.createElement('canvas');
    el.width = 768;
    el.height = 1024;
    g = el.getContext('2d');
    g.scale(2, 2);
    if (a.model > 3) {
      x = 192;
      y = 94;
      if (!back) features(g, a, x, y, face);
      newHair(g, a, back);
    } else {
      g.save();
      g.beginPath();
      // Exclude the original portrait's jaw and neck under the custom face.
      const bottom = [141, 151, 139, 143][m];
      g.rect(0, 0, 384, bottom);
      if (!back) {
        g.moveTo(x - 39, y + 16);
        g.lineTo(x + 39, y + 16);
        g.lineTo(x + 30, bottom);
        g.lineTo(x - 30, bottom);
        g.closePath();
      }
      g.clip('evenodd');
      g.drawImage(src, 0, 0);
      g.restore();
      if (back && m === 3) {
        g.save();
        g.clip(new Path2D('M103 128L263 128L280 230L252 285L213 283L197 314L163 303L128 264Z'));
        g.drawImage(src, 0, 0);
        g.restore();
      }
      if (!back) {
        features(g, a, x, y, face);
        let fringes = [
          'M137 42L153 78Q158 54 170 69Q187 75 190 54L202 59Q228 47 233 79L250 45Z',
          'M140 45L139 111Q161 93 166 75L172 83Q180 44 213 58L239 103L245 44Z',
          'M121 30L150 96L163 67L166 81Q178 69 186 52L197 53L208 49L223 53L235 69L257 27Z',
          'M107 140L126 53L181 25L255 40L278 140L240 106Q198 16 145 110Z',
        ];
        g.save();
        g.clip(new Path2D(fringes[m]));
        g.drawImage(src, 0, 0);
        g.restore();
        if (m === 3) {
          g.save();
          g.clip(
            new Path2D(
              'M115 125L145 138L123 262L110 248L101 217L81 222L76 190ZM269 125L239 138L261 262L274 248L283 217L303 222L308 190Z',
            ),
          );
          g.drawImage(src, 0, 0);
          g.restore();
        }
      }
    }
    g.translate(x, y);
    g.lineJoin = g.lineCap = 'round';
    function paint(path, c, w = 2, fill) {
      let p = new Path2D(path);
      if (fill) {
        g.fillStyle = fill;
        g.fill(p);
      }
      g.strokeStyle = c;
      g.lineWidth = w;
      g.stroke(p);
    }
    if (!back && a.frame) {
      const [size, lift] = fit(a, 'frame');
      g.save();
      g.translate(0, lift * 1.55);
      g.scale((0.93 * size) / 100, (0.87 * size) / 100);
      for (let [color, w] of [
        ['#28181a', 4],
        [a.rim, 1.85],
      ]) {
        for (let j of [-1, 1]) {
          g.save();
          g.scale(j, 1);
          g.beginPath();
          if (a.frame === 1) g.arc(21, 1, 18, 0, Math.PI * 2);
          else if (a.frame === 2) g.roundRect(3, -12, 36, 26, 7);
          else {
            g.moveTo(3, -8);
            g.lineTo(42, -14);
            g.quadraticCurveTo(36, 25, 10, 12);
            g.closePath();
          }
          g.fillStyle = '#c5ffff12';
          g.fill();
          g.lineWidth = w;
          g.strokeStyle = color;
          g.stroke();
          paint('M39 -4L46 -5', color, w);
          g.restore();
        }
        paint('M-3 -2Q0 -5 3 -2', color, w);
      }
      g.restore();
    }
    const [adj, dy] = fit(a, 'jewel');
    if (a.jewel === 1) {
      g.translate(0, -y + tops[a.model] * 2.5 + 6 + dy * 2.5);
      g.scale(adj / 100, adj / 100);
      paint('M-46 3L-25 17L-16 2L0 18L16 2L25 17L46 3L38 33Q0 40 -38 33Z', '#512e15', 3, '#e69d36');
      paint('M-37 27Q0 34 37 27', '#ffe4a0', 4);
      paint('M0 7L9 20L0 32L-9 20Z', '#fff0a1', 2, a.rim);
    }
    if (a.jewel === 2) {
      g.translate((back ? 1 : -1) * widths[a.model] * 0.83, -y + 56 + dy * 2.5);
      g.scale(adj / 124, adj / 124);
      for (let j = 0; j < 6; j++) {
        g.rotate(Math.PI / 3);
        paint('M0 0Q-16 -18 0 -23Q16 -18 0 0', '#7a351c', 1.6, '#ffcc67');
      }
      paint('M-6 0A6 6 0 1 0 6 0A6 6 0 1 0 -6 0', '#7e411b', 2, a.rim);
    }
    if (a.jewel === 3 && !back)
      for (let j of [-1, 1]) {
        g.save();
        g.scale(j, 1);
        g.translate(43, 21 + dy * 1.5);
        g.scale(adj / 110, adj / 110);
        paint('M0 0V6L5 13L0 21L-5 13L0 6', '#ffca61', 2, a.rim);
        g.restore();
      }
    return remember(cache, key, el, 26);
  }
  const categories = ['Rosto', 'Cabelo', 'Barba', 'Acessórios', 'Traje', 'Armas', 'Emotes'];
  let tab = 0,
    previewStart = 0;
  function portrait(canvas, a, mode) {
    let c = canvas.getContext('2d'),
      w = canvas.width,
      h = canvas.height;
    c.clearRect(0, 0, w, h);
    c.save();
    let z =
      mode === 0
        ? Math.min(5.75, 710 / (121 + above(a)))
        : mode === 6
          ? 2.04
          : Math.min(3.2, 726 / (198 + above(a)));
    c.translate(w / 2, mode === 0 ? 40 + z * (198 + above(a)) : mode === 6 ? 615 : 740);
    c.scale(z, z);
    seatedArt(c, 0, 0, a, mode === 2, 0, 0);
    c.restore();
  }
  function button(root, text, active, fn) {
    let b = document.createElement('button');
    b.textContent = text;
    b.classList.toggle('active', active);
    b.onclick = fn;
    root.append(b);
    return b;
  }
  function rememberEdit(snapshot) {
    if (historyList.length >= 64) historyList.shift();
    historyList.push(snapshot);
  }
  function change(key, value) {
    let scroll = options.scrollTop;
    rememberEdit({ ...draft });
    draft[key] = value;
    if (key === 'hairTint') draft.tone = 0;
    previewStart = performance.now();
    render();
    options.scrollTop = scroll;
  }
  function render() {
    lastPose = -1;
    views.replaceChildren();
    options.replaceChildren();
    tabs.replaceChildren();
    undo.disabled = !historyList.length;
    portrait(preview, draft, view);
    ['Retrato', 'Frente', 'Costas', 'Andar', 'Sentar', 'Falar', 'Emote'].forEach((n, i) =>
      button(views, n, view === i, () => {
        view = i;
        previewStart = performance.now();
        render();
      }),
    );
    categories.forEach((n, i) =>
      button(tabs, n, tab === i, () => {
        tab = i;
        view = i === 6 ? 6 : i >= 4 ? 1 : 0;
        previewStart = performance.now();
        options.scrollTop = 0;
        render();
      }),
    );
    function row(title, cl = 'tiles') {
      let h = document.createElement('h3'),
        box = document.createElement('div');
      h.textContent = title;
      box.className = cl;
      options.append(h, box);
      return box;
    }
    function swatches(title, key, colors, names, custom = false) {
      let root = row(title, 'row palette');
      colors.forEach((c, i) => {
        let v = custom ? c : i,
          b = button(root, '', draft[key] === v, () => change(key, v));
        b.classList.add('dot');
        b.style.background = c;
        b.title = names?.[i] || c;
        b.setAttribute('aria-label', title + ' ' + b.title);
      });
      if (custom) {
        let p = document.createElement('input');
        p.type = 'color';
        p.value = draft[key] || colors[0];
        p.title = 'Cor livre · ' + title;
        p.onchange = () => change(key, p.value);
        root.append(p);
      }
    }
    const colors = [
      '#19836b',
      '#4463c8',
      '#941f3d',
      '#8655bc',
      '#da8030',
      '#243044',
      '#84e4ea',
      '#f3e4c7',
      '#dd5895',
    ];
    function set(title, key, names, n = 4) {
      let root = row(title);
      root.style.setProperty('--cols', String(n));
      names.forEach((name, i) => {
        let b = button(root, '', draft[key] === i, () => {
          view = key === 'emote' ? 6 : key === 'weapon' || key === 'job' ? 1 : 0;
          change(key, i);
        });
        b.classList.add('tile');
        b.title = name;
        let c = document.createElement('canvas');
        c.width = 200;
        c.height = 138;
        let ctx = c.getContext('2d'),
          a = { ...draft, [key]: i };
        b.append(c);
        if (key === 'job') {
          if (i) ctx.drawImage(piece(1, i - 1, a.cloth, a.trim), 36, 3, 132, 132);
          else ctx.drawImage(walkBody(a, 0, 1), 20, 0, 322, 230, 6, 1, 188, 136);
        } else if (key === 'jewel') {
          ctx.translate(100, 3);
          let zoom = 132 / (69 + above(a));
          ctx.scale(zoom, zoom);
          ctx.translate(0, above(a));
          drawHead(ctx, a, sprite(a), 0, false, 196);
        } else if (key === 'weapon') {
          if (i) {
            ctx.translate(100, 69);
            if (key === 'weapon') ctx.rotate(0.7);
            let w = key === 'weapon' ? 158 : 132;
            ctx.drawImage(
              piece(2, key === 'weapon' ? i - 1 : i + 4, key === 'weapon' ? a.edge : a.hatColor),
              -w / 2,
              -w / 2,
              w,
              w,
            );
          } else {
            ctx.font = '48px serif';
            ctx.fillStyle = '#e5c087';
            ctx.fillText('∅', 80, 87);
          }
        } else if (key === 'emote') {
          ctx.translate(82, 82);
          ctx.scale(0.65, 0.65);
          if (i) {
            ctx.translate(i === 3 ? 14 : -30, 0);
            ctx.scale(1.45, 1.45);
            action(ctx, a, i, 0.44);
          } else {
            ctx.font = 'bold 47px serif';
            ctx.fillStyle = '#ffdd89';
            ctx.fillText('✦ ✧', -29, -2);
          }
        } else {
          if (key !== 'frame') a.frame = 0;
          if (key !== 'jewel') a.jewel = 0;
          if (key === 'face') a.beard = 0;
          let detail = key === 'brow' || key === 'beard' || key === 'frame';
          ctx.drawImage(
            sprite(a),
            detail ? 242 : 155,
            detail ? (key === 'beard' ? 177 : 100) : 0,
            detail ? 285 : 460,
            detail ? 197 : 318,
            0,
            0,
            200,
            138,
          );
        }
        let span = document.createElement('span');
        span.textContent = name;
        b.append(span);
      });
    }
    if (tab === 0) {
      addGenderPicker(row('Gênero', 'row'), draft.gender, (gender) => {
        if (gender === draft.gender) return;
        rememberEdit({ ...draft });
        draft = { ...draft, gender, beard: 0, brow: gender === 'feminino' ? 1 : 2 };
        render();
      });
      set('Formato do rosto', 'face', [
        'Quadrado',
        'Oval',
        'Alongado',
        'Redondo',
        'Coração',
        'Largo',
        'Diamante',
        'Angular',
        'Delicado',
        'Robusto',
        'Estreito',
        'Suave',
      ]);
      swatches('Tom de pele', 'skin', skins, [
        'Porcelana',
        'Pêssego',
        'Mel',
        'Cobre',
        'Cacau',
        'Ébano',
      ]);
      swatches('Olhos', 'iris', irises, ['Castanho', 'Jade', 'Azul', 'Verde', 'Violeta']);
      set('Marcas', 'mark', ['Nenhuma', 'Sardas', 'Cicatriz', 'Pintura', 'Runa'], 5);
    } else if (tab === 1) {
      set('Corte', 'model', [
        'Afro',
        'Coque',
        'Franja',
        'Tranças',
        'Liso longo',
        'Degradê',
        'Cacheado',
        'Liso curto',
        'Espetado',
        'Chanel',
        'Moicano',
        'Rabo alto',
      ]);
      swatches(
        'Cor do cabelo',
        'hairTint',
        ['#271e20', '#673821', '#a64621', '#e4b875', '#dfdfe7', '#854081', '#447799', '#cf4571'],
        ['Preto', 'Castanho', 'Cobre', 'Loiro', 'Prata', 'Ameixa', 'Azul', 'Rosa'],
        true,
      );
      button(options, 'Cor natural', !draft.hairTint, () => change('hairTint', null));
    } else if (tab === 2) {
      set(
        'Barba',
        'beard',
        [
          'Sem barba',
          'Curta',
          'Cavanhaque',
          'Cheia',
          'Bigode',
          'Por fazer',
          'Contornada',
          'Viking',
          'Bode',
          'Costeletas',
        ],
        5,
      );
      set('Sobrancelhas', 'brow', ['Fina', 'Arqueada', 'Cheia', 'Angular']);
      swatches('Barba e sobrancelhas', 'fuzz', pigments, [
        'Preto',
        'Castanho',
        'Ruivo',
        'Dourado',
        'Prata',
        'Ameixa',
      ]);
    } else if (tab === 3) {
      set('Adorno', 'jewel', [
        'Nenhum',
        'Coroa',
        'Flor',
        'Brincos',
        'Mago',
        'Valquíria',
        'Caçador',
        'Auréola',
        'Viking',
        'Pirata',
        'Orelhas',
        'Tiara',
        'Cavaleiro',
        'Faixa',
        'Rei de ferro',
        'Aviador',
        'Boina',
        'Gorro',
        'Samurai',
        'Boné',
      ]);
      adjust('jewel', 'Adorno');
      swatches('Cor do adorno', 'hatColor', colors, null, true);
      set('Óculos', 'frame', ['Sem óculos', 'Redondo', 'Retangular', 'Gatinho']);
      adjust('frame', 'Óculos');
      swatches('Armação e joias', 'rim', palette, null, true);
    } else if (tab === 4) {
      set('Traje de aventura', 'job', ['Viajante', 'Mago', 'Guerreiro', 'Arqueiro', 'Monge'], 3);
      if (!draft.job)
        swatches(
          'Capa',
          'dye',
          ['#194f31', '#269780', '#447ad8', '#bd3545', '#835dc7'],
          ['Original', 'Jade', 'Azul', 'Carmim', 'Violeta'],
        );
      else {
        swatches('Tecido', 'cloth', colors, null, true);
        swatches(
          'Bordados e metal',
          'trim',
          ['#efbb55', '#f2e7d4', '#af6845', '#8baed9', '#e17181', '#694228', '#494c5a', '#72dcaa'],
          null,
          true,
        );
      }
    } else if (tab === 5) {
      set(
        'Equipamento',
        'weapon',
        [
          'Desarmado',
          'Espada real',
          'Montante',
          'Katana',
          'Gélida',
          'Cajado',
          'Machado',
          'Arco',
          'Lança',
        ],
        3,
      );
      swatches('Cristais e efeitos', 'edge', colors, null, true);
    } else {
      set('Movimento', 'emote', COURT_EMOTES, 3);
      swatches('Cor dos efeitos', 'edge', colors, null, true);
      button(options, draft.auto ? '✓ Automático ligado' : 'Automático desligado', draft.auto, () =>
        change('auto', !draft.auto),
      );
      let note = document.createElement('p');
      note.textContent =
        'Quando o avatar está parado, um emote pode aparecer a cada 18 a 41 segundos. Use Emote no salão para disparar na hora.';
      options.append(note);
    }
  }
  edit.onclick = () => {
    tab = 0;
    draft = { ...player };
    view = 0;
    historyList = [];
    render();
    editor.showModal();
  };
  editor.onclose = () => {
    historyList = [];
    draft = undefined;
    options.replaceChildren();
    trimArt(12);
  };
  closeBtn.onclick = () => editor.close();
  undo.onclick = () => {
    draft = historyList.pop();
    render();
  };
  reset.onclick = () => {
    rememberEdit(draft);
    draft = { ...init };
    render();
  };

  save.onclick = () => {
    player = { ...draft };
    const original = loadSavedHallAvatar(accountId);
    appearance = sanitizeHallAvatar({ ...original, ...pack(player) });
    saveHallAvatar(accountId, appearance);
    persist(
      '.editor',
      JSON.stringify({ auto: player.auto, emote: player.emote, fits: player.fits }),
    );
    schedule();
    editor.close();
  };
  const g = world.getContext('2d');
  g.scale(1.5, 1.5);
  let x = 116,
    y = 635,
    back = false,
    sitting = false,
    path = [],
    t = 0,
    leaving = false;
  function box(x, y, w, h, c, s, l = 6) {
    g.beginPath();
    g.roundRect(x, y, w, h, l);
    g.fillStyle = c;
    g.fill();
    if (s) {
      g.strokeStyle = s;
      g.lineWidth = 1.3;
      g.stroke();
    }
  }
  function oval(x, y, w, h, c) {
    g.fillStyle = c;
    g.beginPath();
    g.ellipse(x, y, w, h, 0, 0, 7);
    g.fill();
  }
  function text(str, x, y, n = 13, color = '#ffedcc') {
    g.textAlign = 'center';
    g.fillStyle = color;
    g.font = '600 ' + n + 'px system-ui';
    g.fillText(str, x, y);
  }
  function glow(x, y, w, c) {
    let a = g.createRadialGradient(x, y, 0, x, y, w);
    a.addColorStop(0, c);
    a.addColorStop(1, 'transparent');
    oval(x, y, w, w, a);
  }

  function chair(x, y) {
    oval(x, y - 3, 46, 9, '#180b08a6');
    g.drawImage(bench, x - 60, y - 94, 120, 101);
  }
  let stride = 0,
    dir = 0;
  function walkBody(a, side, phase) {
    let key = 'walk' + [a.dye, side, phase, !!a.job];
    if (cache.has(key)) return recent(cache, key);
    let part = document.createElement('canvas');
    part.width = 362;
    part.height = 362;
    let c = part.getContext('2d');
    if (side >= 3) c.drawImage(rest, phase * 512, (side - 3) * 512, 512, 512, 0, 0, 362, 362);
    else c.drawImage(steps, phase * 362, side * 362, 362, 362, 0, 0, 362, 362);
    let dye = a.dye;
    if (dye) {
      let im = c.getImageData(0, 0, 362, 362),
        d = im.data;
      for (let i = 0; i < d.length; i += 4) {
        if (!d[i + 3] || d[i + 1] <= d[i] || d[i + 1] < d[i + 2] * 0.95) continue;
        let l = d[i + 1] * 1.55,
          col = [
            [],
            [0.21, 0.85, 0.74],
            [0.37, 0.62, 1],
            [1, 0.28, 0.37],
            [0.74, 0.46, 1],
            [1.35, 0.83, 0.28],
          ][dye];
        for (let j = 0; j < 3; j++) d[i + j] = l * col[j];
      }
      c.putImageData(im, 0, 0);
    }
    if (a.job) {
      c.globalCompositeOperation = 'destination-in';
      c.beginPath();
      let h = side < 3 ? 187 : [191, 216, 238][phase];

      let center = side < 3 ? 182 : [199, 180, 159][phase],
        span = side === 1 ? 67 : side < 3 ? 53 : phase === 2 ? 53 : 44;
      c.moveTo(center - span, h - 19);
      c.lineTo(center + span, h - 19);
      if (side === 1) {
        c.lineTo(244, 228);
        c.lineTo(330, 342);
        c.lineTo(330, 362);
        c.lineTo(0, 362);
        c.lineTo(0, 288);
        c.lineTo(128, 232);
      } else {
        c.lineTo(center + span, 280);
        c.lineTo(center + span + 16, 362);
        c.lineTo(center - span - 16, 362);
        c.lineTo(center - span, 280);
      }
      c.fill();
    }
    return remember(cache, key, part, 26);
  }
  function drawStep(g, x, y, a, art, dir, rev, phase) {
    let side = dir ? 1 : rev ? 2 : 0;
    let cx = [
      [192, 184, 184, 182],
      [201, 193, 198, 191],
      [188, 181, 181, 181],
    ][side][phase];
    let bob = phase % 2 ? 0 : 2;
    g.save();
    g.translate(x, y);
    if (dir < 0) g.scale(-1, 1);
    rack(g, a, rev, bob);
    g.drawImage(walkBody(a, side, phase), -cx * 0.431, -148 + bob, 156, 156);
    garment(g, a, rev ? 1 : dir ? 2 : 0, bob, dir ? 3 : 0);
    drawHead(g, a, art, dir, rev, bob);
    g.restore();
  }
  function drawHead(g, a, art, dir, rev, bob) {
    let cut = a.model >= 4 ? 190 : 161;
    if (a.jewel === 4) {
      let { left, y, w, h } = mount(a, rev);
      g.drawImage(piece(2, 8, a.hatColor), left + (dir ? 4 : 0), y - 196 + bob, w, h);
    }

    g.drawImage(art, 140, 0, 488, cut * 2, -48 + (dir ? 4 : 0), -196 + bob, 96, cut * 0.4);
    if (!rev && a.model === 3) {
      g.save();
      g.translate(-48 + (dir ? 4 : 0), -196 + bob);
      g.scale(96 / 244, 0.4);
      g.translate(-70, 0);
      g.clip(
        new Path2D(
          'M115 125L145 138L123 262L110 248L101 217L81 222L76 190ZM269 125L239 138L261 262L274 248L283 217L303 222L308 190Z',
        ),
      );
      g.drawImage(art, 0, 0, 384, 512);
      g.restore();
    }
    if (rev && a.model === 3) {
      g.save();
      g.translate(-75, -196 + bob);
      g.scale(0.392, 0.4);
      g.clip(new Path2D('M103 128L263 128L280 230L252 285L213 283L197 314L163 303L128 264Z'));
      g.drawImage(art, 0, 0, 384, 512);
      g.restore();
    }
    g.save();
    g.translate(dir ? 4 : 0, -196 + bob);
    hat(g, a, rev);
    g.restore();
  }
  let speaking = false,
    muted = true,
    pose = 0,
    goal = 0,
    returning = false;
  function faceAt(a, time, voice) {
    let blink = (time + a.model * 0.84) % 4.33 < 0.125;
    let mouth = voice ? [2, 1, 2, 3, 0, 1, 2, 3, 3, 1, 2, 0, 3, 3][Math.floor(time * 9) % 14] : 0;
    return blink || mouth ? { ...a, blink, mouth } : a;
  }
  function seatedArt(ctx, x, y, a, rev, amount, clock) {
    let phase = amount < 0.23 ? 0 : amount < 0.73 ? 1 : 2;
    let center = [282, 766 - 512, 1248 - 1024][phase],
      height = [198, 179, 164][phase];
    ctx.save();
    ctx.translate(x, y);
    rack(ctx, a, rev, 198 - height);
    ctx.drawImage(walkBody(a, rev ? 4 : 3, phase), -center * 0.303, -149, 155, 155);
    garment(ctx, a, rev ? 1 : phase === 2 ? 3 : 0, 198 - height);
    drawHead(ctx, a, sprite(a, rev), 0, rev, 196 - height + Math.sin(clock * 2.7) * 0.7);
    ctx.restore();
  }
  function person(x, y, a, name, rev = false, amount = 1, walk = false) {
    let mine = a === player,
      voice = mine ? speaking && sitting : !!a.voice;
    const fx = walk ? null : mine ? effect : a.effect;
    if (mine || a.remote) {
      const value = [
        a.seat ?? (mine ? home : null),
        walk ? 'walk' : amount === 1 ? 'seated' : amount > 0 ? 'transition' : 'standing',
        fx?.k || 0,
        fx?.id || 0,
      ].join('/');
      if (!mine) peerPoses.push(value);
      else if (world.dataset.selfPose !== value) world.dataset.selfPose = value;
    }
    let yy = y - 198 + 34 * amount - above(a),
      actor = { ...(rev ? a : faceAt(a, t, voice)), perform: fx?.k || 0 };
    oval(x, y - 2, 48, 9, '#0e090bbb');

    if (walk)
      drawStep(
        g,
        x,
        y,
        actor,
        sprite(actor, rev),
        a.remote ? a.dir : dir,
        rev,
        a.step ?? Math.floor((a.remote ? a.stride : stride) / 29) % 4,
      );
    else seatedArt(g, x, y, actor, fx ? false : rev, amount, t);
    if (fx) {
      g.save();
      g.translate(x, y - 134 + 34 * amount);
      motion(g, a, fx, performance.now());
      g.restore();
    }
    if (rev && amount > 0 && y > 554) {
      // The front lip occludes the seated hips, with boots below the cushion.
      g.save();
      g.globalAlpha = amount;
      g.beginPath();
      g.rect(x - 61, y - 52, 122, 78);
      g.clip();
      g.drawImage(bench, x - 60, y - 82, 120, 101);
      g.restore();
    }
    if (name) {
      if ((mine && muted && !speaking) || a.quiet) name += ' · Mudo';
      if (amount > 0 && y > 554) yy = y + 10;
      if (amount > 0 && name.length > 13) name = name.slice(0, 12) + '…';
      let l = 28 + name.length * 7 + (voice ? 18 : 0);
      box(
        x - l / 2,
        yy - 28,
        l,
        23,
        '#091a19f5',
        voice ? '#60ed97' : mine ? '#f1ba65' : '#807153',
        11,
      );
      text(name, x - (voice ? 10 : 0), yy - 12, 12);
      if (voice)
        for (let j = 0; j < 4; j++) {
          let h = 5 + 9 * Math.abs(Math.sin(t * 10 + j));
          box(x + l / 2 - 29 + j * 4, yy - 16 - h / 2, 2, h, '#69e69b', null, 1);
        }
    }
  }
  function table(x, y, w, h) {
    oval(x, y + h - 12, w / 2 + 10, 22, '#09090b88');
    // Stretch only the clear wood between the food and the central runner.
    const fixed = Math.min(w, 490);
    const extra = (w - fixed) / 2;
    const cuts = [0, 0.3, 0.35, 0.65, 0.7, 1];
    let left = x - w / 2;
    for (let i = 0; i < cuts.length - 1; i++) {
      const fraction = cuts[i + 1] - cuts[i];
      const width = fixed * fraction + (i === 1 || i === 3 ? extra : 0);
      g.drawImage(
        oak,
        oak.width * cuts[i],
        0,
        oak.width * fraction,
        oak.height,
        left,
        y,
        width + 0.5,
        h,
      );
      left += width;
    }
    glow(x, y + 12, 38 + Math.sin(t * 5) * 4, '#ffbc4659');
  }
  const keys = new Set();
  let approach = false;
  function walking() {
    return (keys.size > 0 || path.length > 0) && pose === 0;
  }
  function me() {
    person(x, y - 12 * pose, player, actions.name, back, pose, walking());
  }
  function banner() {
    g.save();
    g.translate(640, 201);
    g.shadowColor = '#150605';
    g.shadowBlur = 5;
    const cloth = g.createLinearGradient(0, -20, 0, 20);
    cloth.addColorStop(0, '#235341');
    cloth.addColorStop(1, '#0a231d');
    for (const side of [1, -1]) {
      g.save();
      g.scale(side, 1);
      const tail = new Path2D('M113 -12L164 -8L151 6L164 21L111 17Z');
      g.fillStyle = cloth;
      g.fill(tail);
      g.strokeStyle = '#d9a346';
      g.stroke(tail);
      g.restore();
    }
    box(-137, -19, 274, 38, cloth, '#f2c16e', 5);
    g.shadowBlur = 0;
    g.drawImage(crest, -129, -14, 28, 28);
    g.font = 'bold 16px Georgia';
    g.fillStyle = '#f8d383';
    g.textAlign = 'left';
    g.fillText('M&N', -95, 6);
    g.fillRect(-47, -11, 1, 22);
    g.fillStyle = '#ffedb3';
    g.font = 'bold 20px Georgia';
    g.fillText('Feliz Ano Novo', -35, 7);
    g.restore();
  }
  const peerPoses = [];
  function paint() {
    peerPoses.length = 0;
    g.drawImage(night ? dark : light, 0, 0, 1280, 720);
    for (let j = 0; j < 3; j++) wallTV(j);
    drawGlass();
    ambience();
    banner();
    box(43, 352, 136, 26, '#241309eb', '#cc8c42');
    text('Configurações', 111, 370);
    if (!sitting && !leaving) {
      const { top, bottom, marginX, marginY } = COURT_ZONE;
      g.save();
      g.beginPath();
      g.roundRect(
        640 - layout.width / 2 - marginX,
        top - marginY,
        layout.width + 2 * marginX,
        bottom - top + 2 * marginY,
        { x: marginX, y: marginY },
      );
      g.setLineDash([9, 7]);
      g.lineWidth = 2;
      g.strokeStyle = '#ffe495aa';
      g.stroke();
      g.restore();
    }
    drawChairs(false);
    renderMembers(false);
    if (y < 554) me();
    table(640, 432, layout.width, 188);
    drawChairs(true);
    renderMembers(true);
    if (y >= 554) me();
    const poses = peerPoses.join(',');
    if (world.dataset.peerPose !== poses) world.dataset.peerPose = poses;
  }
  let lastPose = -1;

  function frame(ms) {
    if (signal.aborted || document.hidden) return;
    if (keys.size && !canWalk()) keys.clear();
    if (approach && !canWalk()) {
      approach = false;
      path = [];
    }
    if (sitting && awaitingSeat && ms >= fallbackAt) {
      localSeats = true;
      update();
    }
    if (
      (gate.open || prefs.open || guide.open || actions.covered()) &&
      !path.length &&
      goal === pose
    )
      delay = setTimeout(() => {
        raf = requestAnimationFrame(frame);
      }, 80);
    else raf = requestAnimationFrame(frame);
    if (gate.open || document.hidden) {
      publish(ms);
      t = ms / 1000;
      return;
    }
    tickEffects(ms);
    publish(ms);
    if (editor.open) {
      if (view >= 4) {
        let key = Math.floor(ms / 70);
        if (key !== lastPose) {
          lastPose = key;
          let clock = ms / 1000;
          if (view === 6) {
            let ctx = preview.getContext('2d'),
              age = ms - previewStart;
            ctx.clearRect(0, 0, 720, 780);
            ctx.save();
            ctx.translate(278, 720);
            ctx.scale(2.54, 2.54);
            seatedArt(
              ctx,
              0,
              0,
              {
                ...draft,
                perform: draft.emote || 1 + (Math.floor(age / 2400) % (COURT_EMOTES.length - 1)),
              },
              false,
              0,
              clock,
            );
            ctx.translate(0, -134);
            action(
              ctx,
              draft,
              draft.emote || 1 + (Math.floor(age / 2400) % (COURT_EMOTES.length - 1)),
              (age % 2400) / EMOTE_MS,
            );
            ctx.restore();
          } else if (view === 5) portrait(preview, faceAt(draft, clock, true), 0);
          else {
            let ctx = preview.getContext('2d');
            ctx.clearRect(0, 0, 720, 780);
            ctx.save();
            let z = Math.min(3.12, 720 / (198 + above(draft)));
            ctx.translate(360 - 104 * z, 735 - 211 * z);
            ctx.scale(z, z);
            ctx.drawImage(bench, 52, 127, 104, 91);
            seatedArt(
              ctx,
              104,
              211,
              faceAt(draft, clock, false),
              false,
              Math.min(1, Math.max(0, 0.5 - Math.cos(clock * 2) * 1.2)),
              clock,
            );
            ctx.restore();
          }
        }
      } else if (view === 3) {
        let pose = Math.floor(ms / 145) % 16;
        if (pose !== lastPose) {
          let ctx = preview.getContext('2d'),
            dir = [1, 0, -1, 0][pose >> 2],
            rev = pose >= 12;
          ctx.clearRect(0, 0, 720, 780);
          ctx.save();
          let z = Math.min(3.12, 720 / (198 + above(draft)));
          ctx.translate(360 - 104 * z, 735 - 211 * z);
          ctx.scale(z, z);
          drawStep(ctx, 104, 211, draft, sprite(draft, rev), dir, rev, pose % 4);
          ctx.restore();
          lastPose = pose;
        }
      }
      return;
    }
    if (ms / 1000 - t < 0.032) return;
    let dt = Math.min(0.07, ms / 1000 - t);
    t = ms / 1000;
    if (goal !== pose) {
      pose += Math.sign(goal - pose) * Math.min(Math.abs(goal - pose), dt / 0.52);
      if (Math.abs(pose - goal) < 0.001) pose = goal;
      if (pose === 1) {
        returning = false;

        update();
      }
    }
    if (keys.size && pose === 0) {
      const dx = Number(keys.has('KeyD')) - Number(keys.has('KeyA'));
      const dy = Number(keys.has('KeyS')) - Number(keys.has('KeyW'));
      const step = (dt * 195) / (Math.hypot(dx, dy) || 1);
      const u = clampX(x + dx * step),
        v = clampY(y + dy * step);
      dir = dx;
      back = !dx && dy < 0;
      stride += Math.hypot(u - x, v - y);
      x = u;
      y = v;
      if (nearCourtTable(x, y, layout.width)) requestSeat();
    } else if (path.length && pose === 0) {
      let [u, v] = path[0],
        dx = u - x,
        dy = v - y,
        d = Math.hypot(dx, dy);
      dir = Math.abs(dx) > Math.abs(dy) * 1.2 ? Math.sign(dx) : 0;
      back = !dir && dy < -2;
      stride += Math.min(d, dt * 195);
      if (d < dt * 195) {
        x = u;
        y = v;
        path.shift();
        if (!path.length) {
          if (nearCourtMirror(x, y)) back = true;
          leaving = false;
          if (returning) {
            back = y > 554;
            goal = 1;
          }
          update();
        }
      } else {
        x += (dx / d) * dt * 195;
        y += (dy / d) * dt * 195;
      }
    }
    if (approach && canWalk() && nearCourtTable(x, y, layout.width)) requestSeat();
    if (!path.length) approach = false;
    drawScene(ms);
  }

  let state = actions.read();
  function walkHome() {
    rebuildSeats();
    const spot = layout.byId.get(home);
    returning = true;
    goal = 0;
    path = route(spot.x, spot.y);
  }
  function confirmSeat(m) {
    if (!sitting) return;
    // Older presence relays echo seatIdx but have no reservation fields.
    if (!('courtSeat' in m) && !('courtTable' in m)) {
      localSeats = true;
      return;
    }
    if (m.courtTable !== tableRequest) return;
    localSeats = false;
    assignSeat(m.courtSeat);
  }
  function assignSeat(id) {
    awaitingSeat = false;
    const slot = Number.isInteger(id) ? COURT_SEATS[id] : null;
    if (!slot) {
      if (home !== null) {
        home = null;
        returning = false;
        goal = 0;
        path = route(116, 635);
      }
      return;
    }
    if (home === id) return;
    home = id;
    walkHome();
  }
  function isSeated() {
    return sitting && home !== null && goal === 1 && pose === 1 && !awaitingSeat;
  }
  function update() {
    const { buttons } = state;
    muted = buttons.muteMicBtn.active;
    speaking = state.participants.some((m) => m.self && m.speaking);
    if (sitting && localSeats) {
      const accounts = new Set([accountId]);
      for (const peer of state.participants)
        if (!peer.self && peer.accountId) accounts.add(peer.accountId);
      const rank = [...accounts].sort().indexOf(accountId);
      assignSeat(rank);
    }
    voiceLabel.textContent = sitting ? 'Em chamada' : 'Fora da voz';
    rebuildSeats();
    world.dataset.courtSeat = home === null ? '' : String(home);
    world.dataset.seated = String(isSeated());
    status.textContent = awaitingSeat
      ? 'Reservando lugar…'
      : sitting && home === null
        ? 'Em chamada · aguardando vaga'
        : sitting
          ? isSeated()
            ? '● ' + state.room
            : 'A caminho da mesa'
          : 'WASD ou clique · Área dourada ativa a voz';
    linkState.textContent = members.size + 1 + ' no salão';
    seat.disabled =
      state.pending || leaving || returning || (sitting && buttons.joinVoiceBtn.disabled);
    seat.textContent = state.pending
      ? 'Aguarde…'
      : leaving
        ? 'Saindo…'
        : returning
          ? 'Sentando…'
          : sitting
            ? 'Levantar'
            : 'Sentar';
    for (const [el, key, label] of [
      [mic, 'muteMicBtn', muted ? 'Mudo' : 'Mic'],
      [sound, 'deafenVoiceBtn', 'Áudio'],
      [cam, 'cameraBtn', 'Câmera'],
      [share, 'screenShareBtn', 'Transmitir TV'],
    ]) {
      const button = buttons[key];
      el.disabled = button.disabled || !sitting;
      el.textContent = label;
      el.setAttribute('aria-pressed', String(button.active));
      el.classList.toggle('active', button.active);
      el.onclick = () => actions.activate(key);
    }
  }
  function requestSeat(index = null) {
    if (seat.disabled || sitting) return;
    keys.clear();
    path = [];
    approach = false;
    const taken = new Set(layout.byId.values());
    const available = layout.spots.filter((spot) => !taken.has(spot));
    const distance = (spot) =>
      Math.hypot(x - spot.x, y - spot.y) + (spot.y > 554 !== y > 554 ? 600 : 0);
    const closest = available.sort((a, b) => distance(a) - distance(b))[0];
    preferredSeat = index ?? (closest ? layout.spots.indexOf(closest) : null);
    actions.voice(true);
  }
  seat.onclick = () => {
    if (seat.disabled) return;
    if (sitting) actions.voice(false);
    else requestSeat();
  };
  chat.onclick = actions.chat;
  games.onclick = actions.games;
  rift.onclick = () => {
    prefs.close();
    window.TronoHallCinematic?.replay();
  };
  callOptions.onclick = () => {
    prefs.close();
    actions.settings();
  };
  tvs.forEach(
    (el, i) =>
      (el.onclick = () => {
        if (!state.screens[i]) return tell('TV livre. Entre na chamada e use Transmitir TV.');
        actions.watch(i);
      }),
  );
  const clampX = (value) => Math.min(1220, Math.max(60, value));
  const clampY = (value) => Math.min(700, Math.max(441, value));
  function canWalk() {
    return (
      !sitting &&
      !leaving &&
      !returning &&
      !state.pending &&
      !pose &&
      !document.hidden &&
      !gate.open &&
      !prefs.open &&
      !guide.open &&
      !glassBox.open &&
      !editor.open &&
      !actions.covered() &&
      !document.querySelector('dialog[open], [data-hall-drawer]')
    );
  }
  window.addEventListener(
    'keydown',
    (e) => {
      if (
        !['KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(e.code) ||
        e.ctrlKey ||
        e.altKey ||
        e.metaKey ||
        e.defaultPrevented ||
        e.isComposing ||
        e.repeat ||
        !canWalk() ||
        e
          .composedPath()
          .some(
            (node) =>
              node instanceof HTMLElement &&
              (node.isContentEditable || node.matches('input,textarea,select,[role=textbox]')),
          )
      )
        return;
      e.preventDefault();
      if (!keys.size) actions.primeAudio();
      keys.add(e.code);
      path = [];
      approach = false;
      effect = null;
    },
    { signal },
  );
  window.addEventListener('keyup', (e) => keys.delete(e.code), { signal });
  window.addEventListener('blur', () => keys.clear(), { signal });
  function route(u, v) {
    // Only take a detour if the segment crosses the table, never for a short
    // click on the same side. Keep aisles aligned with the current table size.
    const half = layout.width / 2 + COURT_ZONE.marginX + 6;
    const start = [];
    if (y < 554 !== v < 554 && Math.min(x, u) < 640 + half && Math.max(x, u) > 640 - half) {
      const lane = 640 + (x + u < 1280 ? -half : half);
      if (Math.abs(x - 640) < half) start.push([lane, y]);
      start.push([Math.abs(x - 640) < half ? lane : x, v]);
    }
    return [...start, [u, v]];
  }
  world.onclick = (e) => {
    if (!canWalk()) return;
    const bounds = world.getBoundingClientRect();
    let u = ((e.clientX - bounds.left) / bounds.width) * 1280,
      v = ((e.clientY - bounds.top) / bounds.height) * 720;
    if (u > 1085 && v < 401) {
      glassHot.click();
      return;
    }
    if (v < 392) return;
    const index = layout.spots.findIndex(
      (spot) => spot.y > 554 && Math.abs(u - spot.x) <= 48 && v >= spot.y - 85 && v <= spot.y,
    );
    if (index !== -1) {
      if ([...layout.byId.values()].includes(layout.spots[index]))
        return tell('Este banco já está ocupado.');
      requestSeat(index);
      return;
    }
    keys.clear();
    u = clampX(u);
    v = clampY(v);
    approach = !nearCourtMirror(u, v);
    if (approach) actions.primeAudio();
    if (v > 530 && v < 657 && Math.abs(u - 640) < layout.width / 2 + 30) v = y < 554 ? 528 : 665;
    path = route(u, v);
    update();
  };
  function tell(msg) {
    clearTimeout(toastTimer);
    notice.textContent = msg;
    notice.hidden = false;
    toastTimer = setTimeout(() => (notice.hidden = true), 4200);
  }
  const hairs = ['afro', 'manbun', 'messy-med', 'box-braids'],
    faces6 = ['square', 'oval', 'long', 'round'],
    brows6 = ['thin', 'arched', 'thick', 'medium'],
    beards = ['none', 'stubble', 'goatee', 'full'],
    lenses = ['none', 'round', 'rect', 'shades'],
    cloaks = ['#194f31', '#269780', '#447ad8', '#bd3545', '#835dc7'];
  function pack(a) {
    const { fits, auto, emote, ...outfit } = a;
    return {
      gender: a.gender,
      court: { ...outfit, v: 1, jewelFit: fit(a, 'jewel'), frameFit: fit(a, 'frame') },
      headgear:
        {
          1: 'crown',
          4: 'wizard',
          7: 'halo',
          13: 'bandana',
          14: 'crown',
          16: 'cap',
          17: 'beanie',
          19: 'cap',
        }[a.jewel] || 'none',
      headgearColor: a.hatColor,
      hairStyle: hairs[a.model] || 'side-part',
      skin: skins[a.skin],
      faceShape: faces6[a.face % 4],
      brows: brows6[a.brow],
      beard: beards[a.beard] || 'mustache',
      glasses: lenses[a.frame],
      glassesColor: a.rim,
      eyeColor: irises[a.iris],
      cloak: cloaks[a.dye],
    };
  }
  function unpack(a) {
    const clean = a.court;
    if (clean) {
      const { v, jewelFit, frameFit, ...look } = clean;
      return {
        ...init,
        ...look,
        fits: { [fitID(look, 'jewel')]: jewelFit, [fitID(look, 'frame')]: frameFit },
      };
    }
    return {
      ...init,
      gender: a.gender,
      jewel: { wizard: 4, crown: 1, halo: 7, bandana: 13, beanie: 17, cap: 19 }[a.headgear] || 0,
      hatColor: a.headgearColor,
      model: Math.max(0, hairs.indexOf(a.hairStyle)),
      face: Math.max(0, faces6.indexOf(a.faceShape)),
      brow: Math.max(0, brows6.indexOf(a.brows)),
      skin: Math.max(0, skins.indexOf(a.skin)),
      iris: Math.max(0, irises.indexOf(a.eyeColor)),
      frame: Math.max(0, lenses.indexOf(a.glasses)),
      beard: Math.max(0, beards.indexOf(a.beard)),
      dye: Math.max(0, cloaks.indexOf(a.cloak)),
      rim: a.glassesColor,
    };
  }
  function fitVideo(v, cx, cy, w, h) {
    if (v.readyState < 2 || !v.videoWidth) return;
    const z = Math.min(w / v.videoWidth, h / v.videoHeight);
    const a = v.videoWidth * z,
      b = v.videoHeight * z;
    g.drawImage(v, cx - a / 2, cy - b / 2, a, b);
  }
  function wallTV(i) {
    const cx = 459 + i * 184,
      f = feeds[i];
    if (!f) {
      box(cx - 14, 94, 28, 18, '#101d29', '#dab57a', 3);
      box(cx - 7, 115, 14, 2, '#dab57a');
      text('+', cx, 108, 15, '#dab57a');
      text('TV ' + (i + 1) + '   ·   Livre', cx, 139, 14);
    } else {
      box(cx - 77, 75, 154, 88, '#030807');
      fitVideo(f.preview, cx, 119, 154, 87);
      box(cx - 74, 78, 56, 16, '#92242c', null, 4);
      text('AO VIVO', cx - 46, 90, 10, 'white');
    }
  }
  function mirrorFigure(ctx, a, cx, cy, z, turned, voice) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(-z, z);
    seatedArt(ctx, 0, 0, faceAt(a, t, voice), turned, 0, t);
    ctx.restore();
  }
  function drawGlass() {
    const local = nearCourtMirror(x, y);
    const nearby = [...members.values()].filter((m) => nearCourtMirror(m.px, m.py));
    const peer = nearby[0];
    const friend = peer?.avatar;
    const reflections = local ? [{ avatar: player, voice: speaking }, ...nearby] : nearby;
    world.dataset.reflections = String(reflections.length);
    const talkSelf = sitting && speaking;
    g.save();
    g.beginPath();
    g.moveTo(1115, 355);
    g.lineTo(1127, 237);
    g.bezierCurveTo(1134, 183, 1203, 186, 1196, 248);
    g.lineTo(1183, 362);
    g.closePath();
    g.clip();
    g.fillStyle = '#1b353960';
    g.fillRect(1100, 180, 105, 200);
    const group = reflections.slice(0, 3);
    const scale = [0, 0.48, 0.31, 0.22][group.length];
    group.forEach((m, i) =>
      mirrorFigure(
        g,
        m.avatar,
        1151 + (i - (group.length - 1) / 2) * scale * 107,
        352,
        scale,
        false,
        m.voice,
      ),
    );
    g.restore();
    if (!local && glassBox.open) glassBox.close();
    if (!glassBox.open || t - lastGlass < 0.06) return;
    lastGlass = t;
    const ctx = reflection.getContext('2d');
    ctx.drawImage(night ? dark : light, 0, 0, 980, 720);
    ctx.fillStyle = '#05191dcc';
    ctx.fillRect(0, 0, 980, 720);
    function figure(a, pos, name, voice, turned) {
      mirrorFigure(ctx, a, pos, 630, Math.min(2.45, 555 / (198 + above(a))), turned, voice);
      ctx.textAlign = 'center';
      ctx.font = 'bold 26px Georgia';
      ctx.fillStyle = '#ffe0a0';
      ctx.fillText(name, pos, 680);
    }
    figure(player, friend ? 690 : 490, 'Você', talkSelf, reverseGlass);
    if (friend) figure(friend, 290, peer.name, peer.voice, peer.facingY < 0);
  }
  glassHot.onclick = () => {
    if (!nearCourtMirror(x, y)) {
      if (sitting || leaving || returning || state.pending)
        tell('Use Levantar antes de ir ao espelho.');
      else {
        // Stand beside the glass so the full-size sprite cannot cover the reflection.
        const leftBusy = [...members.values()].some(
          (m) => m.px < 1150 && nearCourtMirror(m.px, m.py),
        );
        keys.clear();
        approach = false;
        path = route(leftBusy ? 1220 : 1064, 451);
        tell('Clique no espelho ao chegar para ampliar.');
      }
      return;
    }
    reverseGlass = false;
    turnGlass.textContent = 'Ver costas';
    glassBox.showModal();
    lastGlass = -1;
    drawGlass();
  };
  turnGlass.onclick = () => {
    reverseGlass = !reverseGlass;
    turnGlass.textContent = reverseGlass ? 'Ver frente' : 'Ver costas';
  };
  closeGlass.onclick = () => glassBox.close();
  styleGlass.onclick = () => {
    glassBox.close();
    edit.click();
  };

  const quality = quality14;
  const gateKey = 'mn.court.330.' + accountId;
  function pref(k, fallback) {
    try {
      return localStorage.getItem(gateKey + k) ?? fallback;
    } catch {
      return fallback;
    }
  }
  function persist(k, v) {
    try {
      localStorage.setItem(gateKey + k, v);
    } catch {}
  }
  const quietMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let guideIndex = 0,
    gateFrame = 0;
  skyMode.value = pref('.sky', 'auto');
  effectsToggle.checked = pref('.effects', quietMotion ? 'off' : 'on') === 'on';
  function localSky(now = new Date()) {
    const hour = now.getHours();
    night = skyMode.value === 'night' || (skyMode.value !== 'day' && (hour < 5 || hour >= 17));
    day.textContent = night ? '☾ Noite' : '☀ Dia';
    clockHint.textContent =
      'Agora são ' +
      now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) +
      '. No modo automático, o dia começa às 05h e a noite às 17h.';
  }
  function openPrefs() {
    localSky();
    prefs.showModal();
  }
  toolsHot.onclick = day.onclick = settings13.onclick = openPrefs;
  donePrefs.onclick = () => prefs.close();
  skyMode.onchange = () => {
    persist('.sky', skyMode.value);
    localSky();
  };
  effectsToggle.onchange = () => persist('.effects', effectsToggle.checked ? 'on' : 'off');
  localSky();
  let ready = false;
  const clockInterval = setInterval(() => {
    if (!document.hidden) localSky();
  }, 10000);
  document.addEventListener(
    'visibilitychange',
    () => {
      keys.clear();
      cancelAnimationFrame(raf);
      clearTimeout(delay);
      clearTimeout(gateFrame);
      if (!document.hidden) {
        localSky();
        if (ready) {
          if (gate.open) gateArt(performance.now());
          raf = requestAnimationFrame(frame);
        }
      }
    },
    { signal },
  );
  function ambience() {
    const fireworks =
      window.__mnForceFireworks ??
      (night && fireworksActive(new Date().getHours()) && effectsToggle.checked);
    world.dataset.fireworks = String(Boolean(fireworks));
    if (!effectsToggle.checked && !fireworks) return;
    glow(640, 339, 106 + 8 * Math.sin(t * 4) + 5 * Math.sin(t * 8), '#ff922266');
    for (let j = 0; j < 14; j++) {
      const q = (t * (0.36 + j * 0.009) + j * 0.271) % 1;
      oval(
        641 + Math.sin(j * 4) * 34 + 10 * Math.cos(q * 8 + j),
        353 - 79 * q,
        1.5 - q,
        2.2 - q,
        'rgba(255,196,97,' + (1 - q) + ')',
      );
    }
    if (!fireworks) return;
    const colors = ['#ffe5a1', '#75e2ff', '#ff8ca9', '#abffcf', '#e9acff'];
    for (const [side, cx] of [301, 982].entries()) {
      const cycle = t + side * 1.25;
      const age = cycle % 2.5;

      const color = colors[(Math.floor(cycle / 2.5) + side * 2) % colors.length];
      const cy = 168 + Math.sin(Math.floor(cycle / 2.5) * 7) * 15;
      g.save();
      g.globalCompositeOperation = 'lighter';
      g.globalAlpha = 0.13 * Math.max(0, 1 - Math.abs(age - 0.65));
      glow(cx, cy, 95, color);
      g.globalAlpha = 1;
      g.beginPath();
      g.roundRect(cx - 42, 111, 84, 154, [42, 42, 0, 0]);
      g.clip();
      g.strokeStyle = color;
      if (age < 0.48) {
        const yy = 262 - ((262 - cy) * age) / 0.48;
        g.beginPath();
        g.moveTo(cx, yy + 19);
        g.lineTo(cx, yy);
        g.stroke();
        oval(cx, yy, 1.8, 2, 'white');
      } else {
        const d = age - 0.48;
        g.globalAlpha = Math.pow(1 - d / 2.02, 1.35);
        for (let i = 0; i < 30; i++) {
          const angle = i * 2.4 + side,
            r = (1 - Math.exp(-d * 3)) * (24 + 17 * Math.sin(i * 2.8));
          const dx = r * Math.cos(angle),
            dy = r * Math.sin(angle);
          const xx = cx + dx,
            yy = cy + dy + 12 * d * d;
          g.lineWidth = 0.9;
          g.beginPath();
          g.moveTo(xx - dx * 0.28, yy - dy * 0.28 - 6 * d);
          g.lineTo(xx, yy);
          g.stroke();
          oval(xx, yy, 1.4, 1.4, i % 3 === 0 ? '#fff8ca' : color);
        }
      }
      g.restore();
    }
  }
  function gateArt(ms) {
    if (!gate.open || document.hidden) return;
    const c = gateway.getContext('2d'),
      k = quietMotion ? 1 : ms / 1000;
    c.drawImage(night ? dark : light, 330, 0, 620, 720, 0, 0, 560, 700);
    const shade = c.createLinearGradient(0, 0, 0, 700);
    shade.addColorStop(0, '#061717d4');
    shade.addColorStop(0.54, '#04171364');
    shade.addColorStop(1, '#021514f7');
    c.fillStyle = shade;
    c.fillRect(0, 0, 560, 700);
    const aura = c.createRadialGradient(280, 344, 16, 280, 344, 275);
    aura.addColorStop(0, '#ffca76a8');
    aura.addColorStop(0.72, '#65f7bc28');
    aura.addColorStop(1, '#08251900');
    c.fillStyle = aura;
    c.fillRect(0, 0, 560, 700);
    c.save();
    c.translate(280, 619);
    const z = Math.min(2.54, 510 / (198 + above(player)));
    c.scale(z, z);
    seatedArt(c, 0, 0, faceAt(player, k, false), false, 0, k);
    c.restore();
    for (let j = 0; j < 56; j++) {
      const q = (k * 0.112 + j * 0.731) % 1;
      c.fillStyle = 'rgba(255,225,150,' + Math.sin(q * Math.PI) + ')';
      c.beginPath();
      c.arc(280 + 250 * Math.sin(j * 3.87 + q * 0.53), 700 - q * 700, 1 + (j % 3), 0, 7);
      c.fill();
    }
    if (!quietMotion) gateFrame = setTimeout(() => gateArt(performance.now()), 65);
  }
  function showGate() {
    prefs.close();
    gate.showModal();
    gateArt(performance.now());
  }

  function setMode(compact) {
    persist('.mode', 'hall');
    actions.selectHall();
    if (compact) actions.classic();
  }
  modeBtn.onclick = actions.classic;
  classicBtn.onclick = () => {
    prefs.close();
    modeBtn.click();
  };
  replayGate.onclick = showGate;
  gate.oncancel = (e) => {
    e.preventDefault();
    enterMode(false, false);
  };
  function enterMode(compact, tour) {
    clearTimeout(gateFrame);
    gate.close();
    setMode(compact);
    if (tour) startTour();
  }
  plain.onclick = () => enterMode(true, false);
  enterHall.onclick = () => enterMode(false, true);
  jumpHall.onclick = () => enterMode(false, false);
  /** @type {Array<[HTMLElement[],string,string]>} */
  const stops = [
    [
      [toolsHot],
      'A bancada de configurações',
      'As configurações mudaram de lugar. Clique na engrenagem para ajustar a iluminação, reduzir os efeitos ou rever o portal.',
    ],
    [
      [glassHot],
      'Seu reflexo',
      'Chegue perto do espelho para ver seu reflexo e o de quem estiver ao lado. Clique nele para ampliar.',
    ],
    [
      [seat],
      'Entrar e sair da chamada',
      'Use WASD ou clique no chão. Chegar à mesa, clicar em um banco livre ou usar Sentar conecta a voz. Levantar sai da chamada.',
    ],
    [
      [mic, sound],
      'Voz e áudio',
      'Use os controles da chamada para silenciar o microfone ou o áudio.',
    ],
    [
      tvs,
      'As três TVs',
      'Clique em uma TV ocupada para assistir ou use Transmitir TV para compartilhar sua tela.',
    ],
    [
      [modeBtn],
      'Seu jeito de usar',
      'O modo clássico reúne os controles em uma lista. Você pode voltar ao salão sem interromper a conversa.',
    ],
  ];
  function placeGuide() {
    if (!guide.open) return;
    const rects = stops[guideIndex][0].map((e) => e.getBoundingClientRect());
    const edge = (key, fn) => fn(...rects.map((r) => r[key]));
    const l = edge('left', Math.min) - 3,
      r = edge('right', Math.max) + 3,
      u = edge('top', Math.min) - 3,
      b = edge('bottom', Math.max) + 3;
    const center = (l + r) / 2,
      h = tip.offsetHeight,
      w = tip.offsetWidth;
    Object.assign(spot.style, {
      left: l + 'px',
      top: u + 'px',
      width: r - l + 'px',
      height: b - u + 'px',
    });
    const below = innerHeight - b >= u;
    const leftPos = Math.max(10, Math.min(center - w / 2, innerWidth - w - 10));
    const topPos = Math.max(4, Math.min(innerHeight - h - 4, below ? b + 29 : u - h - 29));
    Object.assign(tip.style, { left: leftPos + 'px', top: topPos + 'px' });
    pointer.textContent = below ? '↑' : '↓';
    Object.assign(pointer.style, { left: center + 'px', top: (below ? b + 1 : u - 27) + 'px' });
  }
  function guideTo(i) {
    if (i >= stops.length) {
      guide.close();
      return;
    }
    guideIndex = i;
    const [targets, title, body] = stops[i];
    progressText.textContent = 'Tour da Corte  ·  ' + (i + 1) + ' / ' + stops.length;
    stepTitle.textContent = title;
    explain.textContent = body;
    prevStep.disabled = !i;
    nextStep.textContent = i === stops.length - 1 ? 'Concluir' : 'Avançar';
    if (document.documentElement.scrollHeight > innerHeight)
      targets[0].scrollIntoView({ block: 'center' });
    placeGuide();
    nextStep.focus({ preventScroll: true });
  }
  function startTour() {
    prefs.close();

    guide.showModal();
    guideTo(0);
  }
  tourBtn.onclick = replayTour.onclick = startTour;
  skipStep.onclick = () => guide.close();
  nextStep.onclick = () => guideTo(guideIndex + 1);
  prevStep.onclick = () => guideTo(Math.max(0, guideIndex - 1));
  guide.onkeydown = (e) => {
    if (e.key === 'ArrowRight') nextStep.click();
    if (e.key === 'ArrowLeft') prevStep.click();
  };
  window.addEventListener('resize', placeGuide, { signal });
  window.addEventListener('scroll', placeGuide, { signal });
  quality.value = pref('.quality', 'auto');
  function resizeScene() {
    const logical = world.clientWidth || innerWidth;
    const w =
      quality.value === 'high'
        ? 1920
        : Math.min(
            quality.value === 'eco' ? 960 : 1920,
            Math.max(720, Math.ceil((logical * devicePixelRatio) / 16) * 16),
          );
    if (w !== world.width) {
      world.width = w;
      world.height = (w * 9) / 16;
      g.setTransform(w / 1280, 0, 0, w / 1280, 0, 0);
    }
  }
  quality.onchange = () => {
    persist('.quality', quality.value);
    resizeScene();
    if (t && !document.hidden) paint();
  };
  window.addEventListener('resize', resizeScene, { signal });
  resizeScene();
  function releaseCanvas(map, key) {
    const canvas = map.get(key);
    map.delete(key);
    // Drop the pixel buffer immediately, including on repeated color changes.
    canvas.width = 0;
  }
  function trimArt(keep) {
    for (const map of [cache, catalog]) {
      while (map.size > keep) releaseCanvas(map, map.keys().next().value);
    }
  }
  function remember(map, key, el, max) {
    if (map.size >= max) releaseCanvas(map, map.keys().next().value);
    map.set(key, el);
    return el;
  }
  function recent(map, key) {
    const item = map.get(key);
    map.delete(key);
    map.set(key, item);
    return item;
  }
  let lastScene = -Infinity;
  function drawScene(ms) {
    if (
      gate.open ||
      editor.open ||
      document.hidden ||
      prefs.open ||
      guide.open ||
      actions.covered()
    )
      return;
    let moving = walking() || pose !== goal || effect;
    let talking = speaking;
    for (const member of members.values()) {
      moving ||= member.effect || member.walk || member.amount !== member.seatPose;
      talking ||= member.voice;
    }
    // A speaking indicator or a wall thumbnail doesn't require a full-rate room.
    const fps =
      quality.value === 'high'
        ? 30
        : moving
          ? quality.value === 'eco'
            ? 18
            : 30
          : quality.value === 'eco'
            ? 6
            : feeds.some(Boolean)
              ? 15
              : talking
                ? 12
                : 8;
    if (ms - lastScene < 1000 / fps - 1) return;
    lastScene = ms;
    paint();
  }
  const saved = loadSavedHallAvatar(accountId);
  let appearance = saved;
  player = unpack(saved);
  if (!saved.court) appearance = sanitizeHallAvatar({ ...saved, ...pack(player) });
  try {
    const prefs = JSON.parse(pref('.editor', '{}'));
    if (typeof prefs.auto === 'boolean') player.auto = prefs.auto;
    if (Number.isInteger(prefs.emote) && prefs.emote >= 0 && prefs.emote < COURT_EMOTES.length)
      player.emote = prefs.emote;
    for (const [key, value] of Object.entries(prefs.fits || {})) {
      if (
        /^(frame|jewel):\d{1,2}:\d{1,2}$/.test(key) &&
        Array.isArray(value) &&
        value[0] >= 80 &&
        value[0] <= 120 &&
        Math.abs(value[1]) <= 7
      ) {
        player.fits ??= {};
        player.fits[key] = value.map(Number);
      }
    }
  } catch {}
  let lastSent = -Infinity,
    previous = '';
  // A socket can be open before account authentication has finished.
  // Retry until the server echoes this connection's presence.
  let confirmed = false,
    nextSync = 0;
  let lastAvatar;
  function publish(ms) {
    if (ms - lastSent < 85 || !state.connected) return;
    lastSent = ms;
    const data = {
      x: Math.round(x),
      y: Math.round(y),
      facingX: dir,
      facingY: back ? -1 : 1,
      courtTable: tableRequest,
      preferredSeat: sitting ? preferredSeat : null,
      effect: effect
        ? { id: effect.id, k: effect.k, age: Math.max(0, Math.floor(ms - effect.start)) }
        : null,
      step: walking() ? Math.floor(stride / 29) % 4 : null,
      seatPose: Math.round(pose * 20) / 20,
      seated: isSeated(),
      seatIdx: isSeated() ? home : null,
      avatar: appearance,
    };
    const key = [
      data.x,
      data.y,
      dir,
      back,
      data.effect?.id,
      data.step,
      data.seatPose,
      data.seated,
      data.seatIdx,
      data.courtTable,
    ].join();
    if ((!confirmed || awaitingSeat) && ms >= nextSync) {
      actions.snapshot();
      previous = '';
      nextSync = ms + 1500;
    }
    if (previous !== key || lastAvatar !== appearance) {
      lastAvatar = appearance;
      actions.publish(data);
      previous = key;
    }
  }
  function renderMembers(front) {
    for (const { caller, avatar, id } of voiceOnly.values()) {
      const spot = layout.byId.get(id);
      if (spot && spot.y > 554 === front)
        person(
          spot.x,
          spot.y - 12,
          { ...avatar, voice: caller.speaking, quiet: caller.muted },
          caller.name,
          front,
          1,
        );
    }
    for (const member of members.values()) {
      const slot = layout.byId.get(member.courtSeat);
      if (slot && (member.seated || member.seatPose > 0)) {
        member.x = slot.x;
        member.y = slot.y;
        member.facingY = slot.y > 554 ? -1 : 1;
      }
      if (member.py >= 554 !== front) continue;
      const target = member.seated ? 1 : member.seatPose;
      member.amount +=
        Math.sign(target - member.amount) * Math.min(0.12, Math.abs(target - member.amount));
      const dx = member.x - member.px,
        dy = member.y - member.py;
      member.walk = Math.abs(dx) + Math.abs(dy) > 1;
      member.px += dx * 0.41;
      member.py += dy * 0.41;
      member.stride += Math.hypot(dx, dy) * 0.41;
      const participant = state.participants.find((p) => p.accountId === member.accountId);
      member.voice = !!participant?.speaking;
      person(
        member.px,
        member.py - member.amount * 12,
        {
          ...member.avatar,
          remote: true,
          seat: member.courtSeat,
          effect: member.effect,
          step: member.step,
          dir: member.facingX,
          stride: member.stride,
          voice: member.voice,
          quiet: participant?.muted,
        },
        member.name + (participant?.deafened ? ' · Sem áudio' : ''),
        member.facingY < 0,
        member.amount,
        member.walk && member.amount === 0 && !member.seated,
      );
    }
  }
  function apply(m) {
    if (!m || typeof m.clientId !== 'string' || typeof m.accountId !== 'string' || !state.connected)
      return;
    if (m.clientId === state.clientId) {
      confirmed = true;
      confirmSeat(m);
      return;
    }
    if (m.accountId === accountId) return;
    const safe = sanitizeHallStatePayload(m),
      old = members.get(m.clientId);
    const id = 'courtSeat' in m ? m.courtSeat : safe.seatIdx;
    members.set(m.clientId, {
      ...safe,
      effect: safe.effect
        ? old?.effect?.id === safe.effect.id
          ? old.effect
          : { ...safe.effect, start: performance.now() - safe.effect.age }
        : null,
      courtSeat: Number.isInteger(id) && COURT_SEATS[id] ? id : null,
      accountId: m.accountId,
      avatar: unpack(safe.avatar),
      name: String(m.name || 'Membro').slice(0, 22),
      px: old?.px ?? safe.x,
      py: old?.py ?? safe.y,
      amount: old?.amount ?? safe.seatPose,
      stride: old?.stride ?? 0,
      walk: !!old,
    });
  }
  function receive(msg) {
    if (signal.aborted || !state.connected) return;
    if (msg.type === 'hall-update') apply(msg.member);
    else if (msg.type === 'hall-leave') members.delete(msg.clientId);
    else if (msg.type === 'hall-snapshot' && Array.isArray(msg.members)) {
      const live = new Set(msg.members.map((m) => m?.clientId));
      for (const id of members.keys()) if (!live.has(id)) members.delete(id);
      msg.members.forEach(apply);
    } else return;

    update();
  }
  function detach(i) {
    const video = feeds[i]?.preview;
    if (video) {
      video.pause();
      video.srcObject = null;
    }
    feeds[i] = null;
  }

  function sync() {
    if (signal.aborted) return;
    const next = actions.read();
    if (!next.connected || next.clientId !== state.clientId) {
      confirmed = false;
      nextSync = 0;
      if (sitting && !awaitingSeat && !localSeats) {
        awaitingSeat = true;
        fallbackAt = performance.now() + 1800;
      }
      members.clear();

      previous = '';
    }
    state = next;

    if (sitting !== state.joined) {
      sitting = state.joined;
      localSeats = false;
      keys.clear();
      approach = false;
      fallbackAt = sitting ? performance.now() + 1800 : Infinity;
      returning = false;
      leaving = !sitting;
      goal = 0;
      home = null;
      nextSync = 0;
      if (!sitting) preferredSeat = null;
      tableRequest = sitting ? 'large' : null;
      awaitingSeat = sitting;
      path = sitting ? [] : route(x < 640 ? 88 : 1192, 675);
    }
    for (let i = 0; i < 3; i++) {
      const source = state.screens[i];
      if (!source) {
        detach(i);
        continue;
      }
      const media = source.watching ? source.screenStream : null;
      if (feeds[i]?.preview.srcObject === media) continue;
      detach(i);
      const preview = document.createElement('video');
      preview.muted = true;
      preview.playsInline = true;
      preview.srcObject = media;
      if (media) preview.play().catch(() => {});
      feeds[i] = { preview };
    }
    update();
  }
  const off = actions.subscribe(receive);
  sync();
  Promise.all([...images, crest].map((img) => img.decode()))
    .then(() => {
      if (signal.aborted) return;
      ready = true;
      if (!document.hidden) paint();
      if (!pref('.mode', '')) showGate();
      if (!document.hidden) raf = requestAnimationFrame(frame);
    })
    .catch(() => {
      if (!signal.aborted) actions.failed();
    });
  function dispose() {
    lifecycle.abort();
    off();
    if (state.connected) actions.publish({ leaveHall: true });
    clearInterval(clockInterval);
    clearTimeout(gateFrame);
    clearTimeout(delay);
    clearTimeout(toastTimer);
    cancelAnimationFrame(raf);
    feeds.forEach((_, i) => detach(i));
    trimArt(0);
    members.clear();
    root.replaceChildren();
  }
  return { sync, dispose };
}
