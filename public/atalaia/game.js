(function () {
  'use strict';

  const D = window.AtalaiaData;
  const E = window.AtalaiaEngine;
  const AudioCtor = window.AtalaiaAudio;
  const RendererCtor = window.AtalaiaRenderer;

  const SAVE_KEY = 'atalaia-v2-profile';

  function loadProfile() {
    try {
      const raw = JSON.parse(localStorage.getItem(SAVE_KEY) || '{}');
      return {
        shards: Number(raw.shards) || 0,
        stars: raw.stars && typeof raw.stars === 'object' ? raw.stars : {},
        bestEndless: Number(raw.bestEndless) || 0,
        talents: raw.talents && typeof raw.talents === 'object' ? raw.talents : {},
      };
    } catch {
      return { shards: 0, stars: {}, bestEndless: 0, talents: {} };
    }
  }

  function saveProfile(profile) {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(profile));
    } catch {}
  }

  const profile = loadProfile();
  const audio = new AudioCtor();
  const canvas = document.getElementById('gameCanvas');
  const renderer = new RendererCtor(canvas);

  let selectedMapId = D.MAPS[0].id;
  let selectedMode = 'chronicle';
  let engine = E.createEngine({ mapId: selectedMapId, mode: selectedMode, talents: profile.talents });
  let inMenu = true;
  let lastFrame = performance.now();
  let toastTimer = null;

  const uiState = {
    selectedBuildType: 'ballista',
    selectedTowerId: null,
    activeSpellIndex: null,
    hoverPadIndex: null,
    mouse: null,
  };

  // DOM refs
  const $ = (id) => document.getElementById(id);
  const hpText = $('hpText');
  const goldText = $('goldText');
  const manaText = $('manaText');
  const manaFill = $('manaFill');
  const waveText = $('waveText');
  const mutatorBadge = $('mutatorBadge');
  const waveBtn = $('waveBtn');
  const relicStrip = $('relicStrip');
  const speedBtn = $('speedBtn');
  const pauseBtn = $('pauseBtn');
  const muteBtn = $('muteBtn');
  const towerBar = $('towerBar');
  const spellBar = $('spellBar');
  const buildHint = $('buildHint');
  const spellHint = $('spellHint');
  const bossBanner = $('bossBanner');
  const bossName = $('bossName');
  const bossHpText = $('bossHpText');
  const bossBarFill = $('bossBarFill');
  const toastEl = $('toast');
  const inspector = $('inspector');
  const inspArt = $('inspArt');
  const inspName = $('inspName');
  const inspTier = $('inspTier');
  const inspDmg = $('inspDmg');
  const inspRange = $('inspRange');
  const inspKills = $('inspKills');
  const inspActions = $('inspActions');
  const targetModeBtn = $('targetModeBtn');
  const sellBtn = $('sellBtn');
  const menuOverlay = $('menuOverlay');
  const tributeOverlay = $('tributeOverlay');
  const tributeGrid = $('tributeGrid');
  const talentOverlay = $('talentOverlay');
  const talentGrid = $('talentGrid');
  const codexOverlay = $('codexOverlay');
  const endOverlay = $('endOverlay');

  const TARGET_LABELS = {
    first: 'Alvo: Primeiro',
    strong: 'Alvo: Mais Forte',
    last: 'Alvo: Último',
    close: 'Alvo: Mais Perto',
  };

  const RARITY_LABELS = {
    common: 'Comum',
    rare: 'Rara',
    epic: 'Épica',
    legendary: 'Lendária',
  };

  function artBgPos(idx) {
    const col = idx % 4;
    const row = Math.floor(idx / 4);
    return `${(col / 3) * 100}% ${row * 100}%`;
  }

  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2200);
  }

  function buildCodex() {
    $('synergyList').innerHTML = Object.values(D.SYNERGIES)
      .map(
        (syn) => `
      <div class="synergy-item" style="border-color:${syn.color}66">
        <strong style="color:${syn.color}">✦ ${syn.name}</strong>
        <p>${syn.desc}</p>
      </div>`,
      )
      .join('');
  }

  function renderMenu() {
    $('shardsText').textContent = String(profile.shards);
    $('bestEndlessText').textContent = `Recorde: Onda ${profile.bestEndless}`;
    document.querySelectorAll('.mode-btn').forEach((btn) => {
      btn.setAttribute('aria-pressed', btn.dataset.mode === selectedMode ? 'true' : 'false');
    });
    const grid = $('mapGrid');
    grid.innerHTML = '';
    for (const map of D.MAPS) {
      const st = profile.stars[map.id] || 0;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `map-card${map.id === selectedMapId ? ' selected' : ''}`;
      btn.dataset.mapId = map.id;
      btn.innerHTML = `
        <span class="map-act">${map.act}</span>
        <strong>${map.name}</strong>
        <small>${map.subtitle}</small>
        <span class="map-stars">${'★'.repeat(st)}${'☆'.repeat(3 - st)}</span>
      `;
      btn.addEventListener('click', () => {
        selectedMapId = map.id;
        renderMenu();
      });
      grid.appendChild(btn);
    }
  }

  function renderTalents() {
    $('talentShardsText').textContent = String(profile.shards);
    talentGrid.innerHTML = '';
    for (const t of D.TALENTS) {
      const lvl = profile.talents[t.id] || 0;
      const maxed = lvl >= t.max;
      const cost = Math.round(t.baseCost * (1 + lvl * 0.65));
      const card = document.createElement('div');
      card.className = 'talent-card';
      card.innerHTML = `
        <span class="map-act">${t.branch} · ${lvl}/${t.max}</span>
        <h4>${t.name}</h4>
        <p>${t.desc}</p>
      `;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = maxed ? '' : 'primary-btn';
      btn.disabled = maxed || profile.shards < cost;
      btn.textContent = maxed ? 'Maximizado' : `Desbloquear (✦ ${cost})`;
      btn.addEventListener('click', () => {
        if (maxed || profile.shards < cost) return;
        profile.shards -= cost;
        profile.talents[t.id] = lvl + 1;
        saveProfile(profile);
        audio.upgrade();
        renderTalents();
        renderMenu();
      });
      card.appendChild(btn);
      talentGrid.appendChild(card);
    }
  }

  function buildTowerBar() {
    towerBar.innerHTML = '';
    for (const t of D.TOWERS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'tower-card';
      btn.dataset.towerType = t.id;
      btn.title = `${t.name} (${t.cost}g) — ${t.role}`;
      btn.innerHTML = `
        <span class="tower-key">${t.hotkey}</span>
        <div class="tower-thumb" style="background-image:url('./assets/hd/turret_${t.id}.webp')"></div>
        <div class="tower-meta">
          <strong>${t.short}</strong>
          <span>${t.cost}g</span>
        </div>
      `;
      btn.addEventListener('click', () => {
        uiState.activeSpellIndex = null;
        uiState.selectedTowerId = null;
        uiState.selectedBuildType = uiState.selectedBuildType === t.id ? null : t.id;
        syncHud();
      });
      towerBar.appendChild(btn);
    }
  }

  let lastSpellSig = '';
  let lastInspSig = '';
  let lastTributeSig = '';
  let lastRelicSig = '';

  function resetHudCache() {
    lastSpellSig = '';
    lastInspSig = '';
    lastTributeSig = '';
    lastRelicSig = '';
  }

  function renderSpellBar() {
    const s = engine.state;
    const keys = ['Q', 'W', 'E', 'R'];
    const sig =
      s.hand
        .map((card, idx) => {
          const cost = engine.getSpellCost(card);
          const canAfford = s.mana >= cost ? 1 : 0;
          const active = uiState.activeSpellIndex === idx ? 1 : 0;
          return `${card.uid}:${cost}:${canAfford}:${active}`;
        })
        .join('|') || 'empty';
    if (sig === lastSpellSig) return;
    lastSpellSig = sig;
    spellBar.innerHTML = '';
    s.hand.forEach((card, idx) => {
      const cost = engine.getSpellCost(card);
      const canAfford = s.mana >= cost;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `spell-card${uiState.activeSpellIndex === idx ? ' active' : ''}${canAfford ? '' : ' unaffordable'}`;
      btn.dataset.handIndex = String(idx);
      btn.title = `${card.def.name} (${cost} Mana) — ${card.def.desc}`;
      btn.innerHTML = `
        <span class="spell-key">${keys[idx] || ''}</span>
        <span class="spell-mana">${cost}</span>
        <div class="spell-thumb" style="background-position:${artBgPos(card.def.artIndex)}"></div>
        <div class="spell-meta">
          <strong>${card.def.name}</strong>
          <small>${card.def.target === 'global' ? 'Global · Clique p/ lançar' : 'Mire no mapa'}</small>
        </div>
      `;
      btn.addEventListener('click', () => activateSpellSlot(idx));
      spellBar.appendChild(btn);
    });
  }

  function activateSpellSlot(idx) {
    const s = engine.state;
    const card = s.hand[idx];
    if (!card) return;
    const cost = engine.getSpellCost(card);
    if (s.mana < cost) {
      showToast(`Mana insuficiente (precisa ${cost} ✦)`);
      return;
    }
    if (card.def.target === 'global') {
      const res = engine.playCard(idx, D.WORLD_W / 2, D.WORLD_H / 2);
      if (res.ok) {
        uiState.activeSpellIndex = null;
        showToast(`✦ ${card.def.name} ativado!`);
        syncHud();
      }
      return;
    }
    uiState.selectedBuildType = null;
    uiState.selectedTowerId = null;
    uiState.activeSpellIndex = uiState.activeSpellIndex === idx ? null : idx;
    syncHud();
  }

  function renderInspector() {
    const s = engine.state;
    const tower = uiState.selectedTowerId
      ? s.towers.find((t) => t.id === uiState.selectedTowerId)
      : null;
    if (!tower) {
      inspector.classList.add('hidden');
      lastInspSig = '';
      return;
    }
    inspector.classList.remove('hidden');
    const base = D.TOWER_BY_ID[tower.typeId];
    const stats = engine.computeTowerStats(tower);
    const evo = tower.evolution ? base.evolutions[tower.evolution] : null;
    inspArt.style.backgroundImage = `url('./assets/hd/turret_${tower.typeId}.webp')`;
    inspArt.style.backgroundPosition = 'center';
    inspName.textContent = evo ? evo.name : base.name;
    inspTier.textContent = evo
      ? `Evolução Mestra (Nv. 4 · ${evo.tag})`
      : `Nível ${tower.level} · ${D.ELEMENTS[base.element].name}`;
    inspDmg.textContent = base.isSupport ? `+${Math.round((evo?.auraDmg || base.auraDmg) * 100)}%` : String(Math.round(stats.dmg));
    inspRange.textContent = String(Math.round(stats.range));
    inspKills.textContent = String(tower.kills);
    targetModeBtn.textContent = TARGET_LABELS[tower.targetMode];
    targetModeBtn.style.display = base.isSupport ? 'none' : '';
    sellBtn.textContent = `Vender (+${Math.round(tower.invested * 0.75)}g)`;

    const upgCost = tower.level < 3 ? engine.getUpgradeCost(tower) : 0;
    const evoCostA = tower.level === 3 && !tower.evolution ? engine.getEvolutionCost(tower, 'A') : 0;
    const evoCostB = tower.level === 3 && !tower.evolution ? engine.getEvolutionCost(tower, 'B') : 0;
    const inspSig = [
      tower.id,
      tower.level,
      tower.evolution || '',
      upgCost,
      s.gold >= upgCost ? 1 : 0,
      evoCostA,
      s.gold >= evoCostA ? 1 : 0,
      evoCostB,
      s.gold >= evoCostB ? 1 : 0,
    ].join(':');
    if (inspSig === lastInspSig) return;
    lastInspSig = inspSig;

    inspActions.innerHTML = '';
    if (tower.level < 3) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'primary-btn';
      btn.disabled = s.gold < upgCost;
      btn.textContent = `Melhorar p/ Nv. ${tower.level + 1} (${upgCost}g) [U]`;
      btn.addEventListener('click', () => {
        if (engine.upgradeTower(tower.id).ok) syncHud();
      });
      inspActions.appendChild(btn);
    } else if (tower.level === 3 && !tower.evolution) {
      const grid = document.createElement('div');
      grid.className = 'evo-grid';
      for (const branch of ['A', 'B']) {
        const eDef = base.evolutions[branch];
        const cost = branch === 'A' ? evoCostA : evoCostB;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'evo-btn';
        btn.disabled = s.gold < cost;
        btn.innerHTML = `<strong>${eDef.name}</strong><span>${eDef.desc}</span><em>${cost}g</em>`;
        btn.addEventListener('click', () => {
          if (engine.evolveTower(tower.id, branch).ok) syncHud();
        });
        grid.appendChild(btn);
      }
      inspActions.appendChild(grid);
    } else {
      const done = document.createElement('div');
      done.style.cssText = 'font-size:11px;color:var(--gold);text-align:center;font-weight:700';
      done.textContent = '★ Evolução Mestra Concluída ★';
      inspActions.appendChild(done);
    }
  }

  function renderTributeModal() {
    const list = engine.state.pendingTribute;
    if (!list) {
      tributeOverlay.classList.add('hidden');
      lastTributeSig = '';
      return;
    }
    tributeOverlay.classList.remove('hidden');
    const sig = list.map((r) => r.id).join('|');
    if (sig === lastTributeSig) return;
    lastTributeSig = sig;
    tributeGrid.innerHTML = '';
    for (const relic of list) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'tribute-card';
      btn.dataset.rarity = relic.rarity;
      btn.dataset.relicId = relic.id;
      btn.innerHTML = `
        <div class="tribute-art" style="background-position:${artBgPos(relic.artIndex)}"></div>
        <div class="tribute-body">
          <span class="rarity-tag">${RARITY_LABELS[relic.rarity] || relic.rarity}</span>
          <strong>${relic.name}</strong>
          <p>${relic.desc}</p>
        </div>
      `;
      btn.addEventListener('click', () => {
        if (engine.chooseTribute(relic.id).ok) {
          audio.evolve();
          showToast(`✦ Relíquia adquirida: ${relic.name}`);
          syncHud();
        }
      });
      tributeGrid.appendChild(btn);
    }
  }

  let endShown = false;
  function checkEndOverlay() {
    const s = engine.state;
    if (s.status === 'playing') {
      endShown = false;
      endOverlay.classList.add('hidden');
      return;
    }
    if (endShown) return;
    endShown = true;

    // Persist meta progress!
    profile.shards += s.shardsEarned;
    if (s.status === 'victory') {
      profile.stars[s.map.id] = Math.max(profile.stars[s.map.id] || 0, s.stars);
    }
    if (s.mode === 'endless' && s.wave > profile.bestEndless) {
      profile.bestEndless = s.wave;
    }
    saveProfile(profile);
    renderMenu();

    $('endTitle').textContent = s.status === 'victory' ? '✦ Cristal Protegido!' : 'Cristal Estilhaçado';
    $('endStars').textContent =
      s.status === 'victory' ? '★'.repeat(s.stars) + '☆'.repeat(3 - s.stars) : '✦';
    $('endSubtitle').textContent =
      s.status === 'victory'
        ? `Você defendeu ${s.map.name} contra todas as ondas e conquistou Fragmentos de Cristal!`
        : `Você resistiu até a Onda ${s.wave} em ${s.map.name}. Use seus Fragmentos na Árvore de Talentos!`;
    $('endWaves').textContent = String(s.wave);
    $('endKills').textContent = String(s.kills);
    $('endCombos').textContent = String(s.combos);
    $('endShards').textContent = `+${s.shardsEarned}`;
    endOverlay.classList.remove('hidden');
  }

  function syncHud() {
    const s = engine.state;
    hpText.textContent = `${s.crystalHp}/${s.crystalMax}`;
    goldText.textContent = String(s.gold);
    manaText.textContent = `${Math.floor(s.mana)}/${s.manaMax}`;
    manaFill.style.width = `${Math.min(100, (s.mana / s.manaMax) * 100)}%`;
    waveText.textContent =
      s.mode === 'endless' ? `Onda ${s.wave} · ∞` : `Onda ${s.wave} / ${s.maxWaves}`;

    if (s.mutator) {
      mutatorBadge.style.display = '';
      mutatorBadge.textContent = `⚡ ${s.mutator.name}`;
      mutatorBadge.title = s.mutator.desc;
    } else {
      mutatorBadge.style.display = 'none';
    }

    if (s.wave === 0) {
      waveBtn.disabled = false;
      waveBtn.textContent = 'Iniciar Onda 1 (Espaço)';
    } else if (!s.waveActive && (s.mode === 'endless' || s.wave < s.maxWaves)) {
      const earlyGold = Math.round(12 + Math.max(0, s.betweenTimer) * 3.5);
      waveBtn.disabled = false;
      waveBtn.textContent = `Chamar Onda ${s.wave + 1} (+${earlyGold}g)`;
    } else {
      waveBtn.disabled = true;
      waveBtn.textContent = `Onda ${s.wave} em curso…`;
    }

    // Relics strip
    const relicSig = s.relics.map((r) => r.id).join('|');
    if (relicSig !== lastRelicSig) {
      lastRelicSig = relicSig;
      relicStrip.innerHTML = s.relics
        .slice(-6)
        .map((r) => `<span class="relic-pip" title="${r.name}: ${r.desc}" style="border-color:${r.color}">✦</span>`)
        .join('');
    }

    // Boss HP bar
    const boss = s.enemies.find((e) => !e.dead && e.def.boss);
    if (boss) {
      bossBanner.classList.remove('hidden');
      bossName.textContent = `☠ ${boss.def.name}${boss.phase2Triggered ? ' · FASE II' : ''}`;
      bossHpText.textContent = `${Math.max(0, Math.ceil(boss.hp))} / ${boss.maxHp}`;
      bossBarFill.style.width = `${Math.max(0, (boss.hp / boss.maxHp) * 100)}%`;
    } else {
      bossBanner.classList.add('hidden');
    }

    // Tower cards affordability & selection
    towerBar.querySelectorAll('.tower-card').forEach((btn) => {
      const def = D.TOWER_BY_ID[btn.dataset.towerType];
      btn.classList.toggle('active', uiState.selectedBuildType === def.id);
      btn.classList.toggle('unaffordable', s.gold < def.cost);
    });

    if (uiState.selectedBuildType) {
      const def = D.TOWER_BY_ID[uiState.selectedBuildType];
      buildHint.textContent = `${def.name} (${def.cost}g) — ${def.role}`;
    } else {
      buildHint.textContent = 'Clique em uma torre colocada para evoluir ou selecione 1–8';
    }

    if (uiState.activeSpellIndex !== null && s.hand[uiState.activeSpellIndex]) {
      const c = s.hand[uiState.activeSpellIndex];
      spellHint.textContent = `Mirando: ${c.def.name} — clique no campo para lançar!`;
    } else {
      spellHint.textContent = 'Gaste Mana para lançar magias decisivas';
    }

    speedBtn.textContent = `${s.speed}×`;
    pauseBtn.textContent = s.paused ? 'Retomar' : 'Pausar';
    muteBtn.textContent = audio.muted ? 'Mudo' : 'Som';

    renderSpellBar();
    renderInspector();
    renderTributeModal();
    checkEndOverlay();
  }

  function startNewRun() {
    inMenu = false;
    endShown = false;
    menuOverlay.classList.add('hidden');
    endOverlay.classList.add('hidden');
    engine = E.createEngine({ mapId: selectedMapId, mode: selectedMode, talents: profile.talents });
    uiState.selectedBuildType = 'ballista';
    uiState.selectedTowerId = null;
    uiState.activeSpellIndex = null;
    uiState.hoverPadIndex = null;
    resetHudCache();
    renderer.clearVfx?.();
    renderer.resetCamera?.();
    renderer.resize?.();
    window.__atalaiaEngine = engine;
    syncHud();
    showToast(`${engine.state.map.act} · ${engine.state.map.name}`);
  }

  function canvasCoords(e) {
    if (typeof renderer.screenToWorld === 'function') {
      return renderer.screenToWorld(e.clientX, e.clientY);
    }
    const rect = canvas.getBoundingClientRect();
    const scale = Math.min(rect.width / D.WORLD_W, rect.height / D.WORLD_H);
    const drawW = D.WORLD_W * scale;
    const drawH = D.WORLD_H * scale;
    const offX = (rect.width - drawW) / 2;
    const offY = (rect.height - drawH) / 2;
    return {
      x: (e.clientX - rect.left - offX) / scale,
      y: (e.clientY - rect.top - offY) / scale,
    };
  }

  canvas.addEventListener('pointermove', (e) => {
    const pos = canvasCoords(e);
    uiState.mouse = pos;
    let found = null;
    for (const pad of engine.state.pads) {
      if (pad.towerId === null && Math.hypot(pos.x - pad.x, pos.y - pad.y) <= 38) {
        found = pad.index;
        break;
      }
    }
    uiState.hoverPadIndex = found;
  });

  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    if (inMenu || engine.state.pendingTribute || engine.state.status !== 'playing') return;
    audio.ensure();
    const pos = canvasCoords(e);

    // 1. Casting targeted spell?
    if (uiState.activeSpellIndex !== null) {
      const card = engine.state.hand[uiState.activeSpellIndex];
      const res = engine.playCard(uiState.activeSpellIndex, pos.x, pos.y);
      if (res.ok) {
        uiState.activeSpellIndex = null;
        showToast(`✦ ${card.def.name} lançado!`);
        syncHud();
      }
      return;
    }

    // 2. Clicked an existing tower?
    for (const t of engine.state.towers) {
      if (Math.hypot(pos.x - t.x, pos.y - t.y) <= 30) {
        uiState.selectedTowerId = t.id;
        uiState.selectedBuildType = null;
        syncHud();
        return;
      }
    }

    // 3. Clicked an empty build pad?
    if (uiState.selectedBuildType) {
      for (const pad of engine.state.pads) {
        if (pad.towerId === null && Math.hypot(pos.x - pad.x, pos.y - pad.y) <= 32) {
          const res = engine.placeTower(pad.index, uiState.selectedBuildType);
          if (res.ok) {
            uiState.selectedTowerId = res.tower.id;
            syncHud();
          } else if (res.reason === 'gold') {
            showToast('Ouro insuficiente para esta torre!');
          }
          return;
        }
      }
    }

    uiState.selectedTowerId = null;
    syncHud();
  });

  // Button wiring
  waveBtn.addEventListener('click', () => {
    audio.ensure();
    const res = engine.startNextWave(true);
    if (res.ok && res.bonusGold > 0) showToast(`Onda antecipada! +${res.bonusGold}g e +1.5 Mana`);
    syncHud();
  });

  speedBtn.addEventListener('click', () => {
    engine.state.speed = engine.state.speed === 1 ? 2 : engine.state.speed === 2 ? 3 : 1;
    syncHud();
  });

  pauseBtn.addEventListener('click', () => {
    engine.state.paused = !engine.state.paused;
    syncHud();
  });

  muteBtn.addEventListener('click', () => {
    audio.muted = !audio.muted;
    syncHud();
  });

  const camResetBtn = $('camResetBtn');
  if (camResetBtn) {
    camResetBtn.addEventListener('click', () => {
      renderer.resetCamera?.();
      showToast('🎥 Câmera centralizada (Roda dá zoom · Botão direito arrasta)');
    });
  }

  $('codexBtn').addEventListener('click', () => codexOverlay.classList.remove('hidden'));
  $('openCodexMenuBtn').addEventListener('click', () => codexOverlay.classList.remove('hidden'));
  $('closeCodexBtn').addEventListener('click', () => codexOverlay.classList.add('hidden'));

  $('openTalentsBtn').addEventListener('click', () => {
    renderTalents();
    talentOverlay.classList.remove('hidden');
  });
  $('endTalentsBtn').addEventListener('click', () => {
    renderTalents();
    talentOverlay.classList.remove('hidden');
  });
  $('closeTalentsBtn').addEventListener('click', () => talentOverlay.classList.add('hidden'));

  $('menuBtn').addEventListener('click', () => {
    inMenu = true;
    engine.state.paused = true;
    renderMenu();
    menuOverlay.classList.remove('hidden');
  });

  $('startRunBtn').addEventListener('click', () => {
    audio.ensure();
    startNewRun();
  });

  $('endMenuBtn').addEventListener('click', () => {
    endOverlay.classList.add('hidden');
    inMenu = true;
    renderMenu();
    menuOverlay.classList.remove('hidden');
  });

  $('endRetryBtn').addEventListener('click', () => startNewRun());

  $('inspClose').addEventListener('click', () => {
    uiState.selectedTowerId = null;
    syncHud();
  });

  targetModeBtn.addEventListener('click', () => {
    if (uiState.selectedTowerId) {
      engine.cycleTargetMode(uiState.selectedTowerId);
      syncHud();
    }
  });

  sellBtn.addEventListener('click', () => {
    if (uiState.selectedTowerId && engine.sellTower(uiState.selectedTowerId).ok) {
      uiState.selectedTowerId = null;
      syncHud();
    }
  });

  document.querySelectorAll('.mode-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedMode = btn.dataset.mode;
      renderMenu();
    });
  });

  // Keyboard shortcuts
  window.addEventListener('keydown', (e) => {
    if (inMenu) return;
    if (e.key >= '1' && e.key <= '8') {
      const t = D.TOWERS[Number(e.key) - 1];
      if (t) {
        uiState.selectedBuildType = t.id;
        uiState.activeSpellIndex = null;
        uiState.selectedTowerId = null;
        syncHud();
      }
    } else if (['q', 'w', 'e', 'r'].includes(e.key.toLowerCase())) {
      activateSpellSlot(['q', 'w', 'e', 'r'].indexOf(e.key.toLowerCase()));
    } else if (e.code === 'Space') {
      e.preventDefault();
      waveBtn.click();
    } else if (e.key.toLowerCase() === 'u' && uiState.selectedTowerId) {
      if (engine.upgradeTower(uiState.selectedTowerId).ok) syncHud();
    } else if (e.key.toLowerCase() === 'p') {
      pauseBtn.click();
    } else if (e.key === 'Escape') {
      uiState.activeSpellIndex = null;
      uiState.selectedTowerId = null;
      codexOverlay.classList.add('hidden');
      talentOverlay.classList.add('hidden');
      syncHud();
    }
  });

  // Main 60 FPS loop
  let hudTick = 0;
  let reportedFrameError = false;
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, Math.max(0, (now - lastFrame) / 1000));
    lastFrame = now;

    try {
      if (!inMenu) {
        engine.step(dt);
        const evs = engine.drainEvents();
        if (evs.length) {
          renderer.ingestEvents(evs, audio);
          for (const ev of evs) {
            if (ev.type === 'boss_phase2') showToast(`☠ ${ev.name}: ${ev.text}`);
          }
        }
      }
      renderer.updateVfx(dt);
      renderer.render(engine, uiState);

      hudTick += dt;
      if (!inMenu && hudTick >= 0.14) {
        hudTick = 0;
        syncHud();
      }
    } catch (err) {
      if (!reportedFrameError) {
        reportedFrameError = true;
        console.error('[Atalaia] Erro no loop principal:', err);
      }
    }
  }

  buildTowerBar();
  buildCodex();
  renderMenu();
  syncHud();
  window.__atalaiaEngine = engine;
  window.parent?.postMessage({ type: 'atalaia-ready' }, '*');
  requestAnimationFrame(frame);
})();
