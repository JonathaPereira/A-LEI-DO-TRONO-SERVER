(function () {
  'use strict';

  const D = window.NexusData;
  const E = window.NexusEngine;
  const audio = new window.NexusAudio();
  const canvas = document.getElementById('battleCanvas');
  const renderer = new window.NexusRenderer(canvas);

  const SAVE_KEY = 'nexus-v2-save';
  function loadSave() {
    try {
      const raw = JSON.parse(localStorage.getItem(SAVE_KEY) || '{}');
      return {
        cleared: Array.isArray(raw.cleared) ? raw.cleared : [],
        team: Array.isArray(raw.team) && raw.team.length === 3 ? raw.team : D.DEFAULT_TEAM.slice(),
        rival: Array.isArray(raw.rival) && raw.rival.length === 3 ? raw.rival : D.DEFAULT_RIVAL.slice(),
        gems: raw.gems && typeof raw.gems === 'object' ? raw.gems : { ember: 3, sap: 3, pulse: 3, crit: 3 },
        equipped: raw.equipped && typeof raw.equipped === 'object' ? raw.equipped : {},
      };
    } catch {
      return {
        cleared: [],
        team: D.DEFAULT_TEAM.slice(),
        rival: D.DEFAULT_RIVAL.slice(),
        gems: { ember: 3, sap: 3, pulse: 3, crit: 3 },
        equipped: {},
      };
    }
  }
  function persist() {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(save));
    } catch {}
  }

  const save = loadSave();
  let currentTab = 'campaign';
  let inspectedHeroId = save.team[0] || 'veyra';
  let arenaMap = 'sanctum';
  let battle = null;
  let autoCombat = false;
  let speed = 1;
  let aiTimer = null;
  let subtitleTimer = null;

  const uiState = {
    selectedSkill: 'basic',
    hoverUid: null,
  };

  const $ = (id) => document.getElementById(id);
  const hubView = $('hubView');
  const battleView = $('battleView');
  const hubBody = $('hubBody');
  const activeTrioSlots = $('activeTrioSlots');
  const campaignProgressPill = $('campaignProgressPill');
  const storyOverlay = $('storyOverlay');
  const resultOverlay = $('resultOverlay');
  const voiceSubtitle = $('voiceSubtitle');

  function showSubtitle(speaker, text) {
    if (!text) return;
    voiceSubtitle.textContent = speaker ? `${speaker}: “${text}”` : text;
    voiceSubtitle.classList.add('show');
    clearTimeout(subtitleTimer);
    subtitleTimer = setTimeout(() => voiceSubtitle.classList.remove('show'), 2600);
  }

  function renderTrioBar() {
    campaignProgressPill.textContent = `${save.cleared.length} / ${D.MISSIONS.length} Missões`;
    activeTrioSlots.innerHTML = '';
    save.team.forEach((hid, idx) => {
      const h = D.HERO_BY_ID[hid];
      const cls = D.CLASS_BY_ID[h.classId];
      const gCount = (save.equipped[hid] || []).length;
      const div = document.createElement('div');
      div.className = 'trio-chip';
      div.style.borderColor = cls.color + '66';
      div.innerHTML = `
        <div class="hero-thumb" style="background-image:url('./assets/poses/${hid}.webp')"></div>
        <div>
          <strong>${idx + 1}. ${h.name}</strong>
          <small style="color:${cls.color}">${cls.name} · ${h.role}${gCount ? ` · ✦${gCount}` : ''}</small>
        </div>
      `;
      activeTrioSlots.appendChild(div);
    });
  }

  function renderCampaignTab() {
    const grid = document.createElement('div');
    grid.className = 'chapter-grid';
    for (const ch of D.CHAPTERS) {
      const col = document.createElement('div');
      col.className = 'chapter-col';
      col.innerHTML = `
        <div class="chapter-head">
          <small style="color:${ch.color}">${ch.eyebrow}</small>
          <h2>${ch.name}</h2>
          <p>${ch.summary}</p>
        </div>
      `;
      const chMissions = D.MISSIONS.filter((m) => m.chapter === ch.id);
      for (const m of chMissions) {
        const done = save.cleared.includes(m.id);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `mission-btn${done ? ' cleared' : ''}${m.boss ? ' boss' : ''}`;
        btn.dataset.missionId = m.id;
        btn.innerHTML = `
          <div class="mission-meta">
            <span>${m.location}</span>
            <span>${done ? '✓ Concluída' : m.boss ? '☠ Chefe' : 'Jogar →'}</span>
          </div>
          <strong>${m.name}</strong>
          <small>${m.story}</small>
        `;
        btn.addEventListener('click', () => openStoryMission(m));
        col.appendChild(btn);
      }
      grid.appendChild(col);
    }
    hubBody.innerHTML = '';
    hubBody.appendChild(grid);
  }

  function renderHeroesTab() {
    const wrap = document.createElement('div');
    wrap.className = 'heroes-layout';

    const grid = document.createElement('div');
    grid.className = 'hero-grid';
    for (const h of D.HEROES) {
      const cls = D.CLASS_BY_ID[h.classId];
      const inTeam = save.team.includes(h.id);
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `hero-card${h.id === inspectedHeroId ? ' selected' : ''}${inTeam ? ' in-team' : ''}`;
      card.dataset.heroId = h.id;
      card.innerHTML = `
        <div class="hero-thumb" style="background-image:url('./assets/poses/${h.id}.webp');border-color:${cls.color}"></div>
        <strong>${h.name}</strong>
        <small style="color:${cls.color}">${cls.name} · ${h.role}</small>
      `;
      card.addEventListener('click', () => {
        inspectedHeroId = h.id;
        audio.playVoice(h.id, 'select');
        renderHub();
      });
      grid.appendChild(card);
    }

    const h = D.HERO_BY_ID[inspectedHeroId];
    const cls = D.CLASS_BY_ID[h.classId];
    const eq = save.equipped[h.id] || [];
    const detail = document.createElement('aside');
    detail.className = 'hero-detail';
    detail.innerHTML = `
      <div class="detail-top">
        <div class="detail-portrait" style="background-image:url('./assets/poses/${h.id}.webp');border-color:${cls.color}"></div>
        <div>
          <h3>${h.name}</h3>
          <small style="color:${cls.color}">${h.title} · ${cls.name} (${h.role})</small>
          <div style="font-size:11px;color:var(--muted);margin-top:4px">${h.origin} · Voz ${h.gender === 'F' ? 'Feminina' : 'Masculina'} PT-BR Neural</div>
        </div>
      </div>
      <div class="voice-row">
        <button type="button" data-cue="select">🔊 Seleção</button>
        <button type="button" data-cue="skill">🔊 Técnica</button>
        <button type="button" data-cue="ultimate">🔊 Supremo</button>
      </div>
      <p style="margin:0;font-size:11.5px;color:#d6e5f5;line-height:1.5">${h.story}</p>
      <div class="stat-row">
        <div><b>${h.hp}</b>Vida</div>
        <div><b>${h.attack}</b>Ataque</div>
        <div><b>${h.defense}</b>Defesa</div>
        <div><b>${h.speed}</b>Veloc.</div>
      </div>
      <div class="skill-mini"><strong>Básico · ${h.basic.name}:</strong> ${h.basic.description}</div>
      <div class="skill-mini"><strong>Técnica (${h.skill.cost} EN) · ${h.skill.name}:</strong> ${h.skill.description}</div>
      <div class="skill-mini"><strong>Supremo (${h.ultimate.cost} EN) · ${h.ultimate.name}:</strong> ${h.ultimate.description}</div>
      <div>
        <div style="font-size:10.5px;font-weight:800;color:var(--gold);margin-bottom:5px">ENGASTES DE GEMAS (${eq.length}/3)</div>
        <div class="gem-slots" id="gemSlots"></div>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap" id="slotAssignBtns"></div>
    `;

    detail.querySelectorAll('[data-cue]').forEach((b) => {
      b.addEventListener('click', () => audio.playVoice(h.id, b.dataset.cue));
    });

    const gemSlots = detail.querySelector('#gemSlots');
    for (const g of D.GEMS) {
      const countEquipped = eq.filter((id) => id === g.id).length;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'gem-btn';
      b.style.borderColor = g.color;
      b.textContent = `${g.name} (${g.desc})${countEquipped ? ` ×${countEquipped}` : ''}`;
      b.addEventListener('click', () => {
        const cur = (save.equipped[h.id] || []).slice();
        if (cur.length >= 3) cur.shift();
        cur.push(g.id);
        save.equipped[h.id] = cur;
        persist();
        renderHub();
      });
      gemSlots.appendChild(b);
    }
    if (eq.length) {
      const clearB = document.createElement('button');
      clearB.type = 'button';
      clearB.className = 'gem-btn';
      clearB.textContent = 'Limpar gemas';
      clearB.addEventListener('click', () => {
        save.equipped[h.id] = [];
        persist();
        renderHub();
      });
      gemSlots.appendChild(clearB);
    }

    const assignWrap = detail.querySelector('#slotAssignBtns');
    [0, 1, 2].forEach((slot) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = save.team[slot] === h.id ? 'gold-btn' : 'primary-btn';
      b.textContent = save.team[slot] === h.id ? `No Slot ${slot + 1} ✓` : `Colocar no Slot ${slot + 1}`;
      b.addEventListener('click', () => {
        const prevIdx = save.team.indexOf(h.id);
        if (prevIdx >= 0) save.team[prevIdx] = save.team[slot];
        save.team[slot] = h.id;
        persist();
        audio.playVoice(h.id, 'select');
        renderHub();
      });
      assignWrap.appendChild(b);
    });

    wrap.appendChild(grid);
    wrap.appendChild(detail);
    hubBody.innerHTML = '';
    hubBody.appendChild(wrap);
  }

  function renderArenaTab() {
    const box = document.createElement('div');
    box.className = 'chapter-col';
    box.style.maxWidth = '820px';
    box.innerHTML = `
      <div class="chapter-head">
        <small style="color:var(--cyan)">COMBATE TÁTICO LIVRE</small>
        <h2>Arena Livre & Duelo Local (2 Jogadores)</h2>
        <p>Enfrente uma formação rival controlada pela IA tática ou desafie um amigo no mesmo dispositivo controlando os dois trios turno a turno.</p>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
        <span style="font-size:12px;color:var(--muted)">Cenário:</span>
        <button type="button" data-arena="sanctum" class="${arenaMap === 'sanctum' ? 'gold-btn' : ''}">Sanctum do Farol</button>
        <button type="button" data-arena="tides" class="${arenaMap === 'tides' ? 'gold-btn' : ''}">Observatório das Marés</button>
        <button type="button" data-arena="forge" class="${arenaMap === 'forge' ? 'gold-btn' : ''}">A Última Fornalha</button>
      </div>
      <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:8px">
        <button type="button" id="startArenaAiBtn" class="primary-btn" style="padding:11px 20px">⚔ Iniciar Treino vs IA</button>
        <button type="button" id="startLocal2pBtn" class="gold-btn" style="padding:11px 20px">👥 Iniciar Duelo Local 2P</button>
      </div>
    `;
    box.querySelectorAll('[data-arena]').forEach((b) => {
      b.addEventListener('click', () => {
        arenaMap = b.dataset.arena;
        renderArenaTab();
      });
    });
    box.querySelector('#startArenaAiBtn').addEventListener('click', () => {
      const pool = D.HEROES.filter((h) => !save.team.includes(h.id));
      const rival = pool.sort(() => Math.random() - 0.5).slice(0, 3).map((h) => h.id);
      launchBattle({ mode: 'arena', arena: arenaMap, enemies: rival });
    });
    box.querySelector('#startLocal2pBtn').addEventListener('click', () => {
      const pool = D.HEROES.filter((h) => !save.team.includes(h.id));
      const rival = pool.slice(0, 3).map((h) => h.id);
      launchBattle({ mode: 'local', arena: arenaMap, enemies: rival });
    });
    hubBody.innerHTML = '';
    hubBody.appendChild(box);
  }

  function renderHub() {
    renderTrioBar();
    document.querySelectorAll('.tab-btn[data-tab]').forEach((b) => {
      b.setAttribute('aria-selected', b.dataset.tab === currentTab ? 'true' : 'false');
    });
    $('hubMuteBtn').textContent = audio.muted ? 'Som: Mudo' : 'Som: Ligado';
    if (currentTab === 'campaign') renderCampaignTab();
    else if (currentTab === 'heroes') renderHeroesTab();
    else renderArenaTab();
  }

  // Visual-Novel Story Cutscene before Story Missions!
  let pendingMission = null;
  let dialogueIdx = 0;
  function openStoryMission(mission) {
    pendingMission = mission;
    dialogueIdx = 0;
    storyOverlay.classList.remove('hidden');
    renderCutsceneStep();
  }

  function renderCutsceneStep() {
    const m = pendingMission;
    const dlg = m.dialogue || [];
    const line = dlg[dialogueIdx] || { hero: save.team[0], text: m.story };
    const h = D.HERO_BY_ID[line.hero] || D.HEROES[0];
    $('vnLocation').textContent = m.location;
    $('vnMissionName').textContent = m.name;
    $('vnPortrait').style.backgroundImage = `url('./assets/poses/${h.id}.webp')`;
    $('vnSpeaker').textContent = `${h.name} · ${h.title}`;
    $('vnQuote').textContent = `“${line.text}”`;
    $('vnStory').textContent = m.story;
    $('vnTip').textContent = `✦ Dica tática: ${m.tip}`;
    $('vnNextBtn').textContent = dialogueIdx + 1 < dlg.length ? 'Próximo diálogo →' : 'Iniciar Combate ⚔';
    audio.playVoice(h.id, 'select');
  }

  $('vnVoiceBtn').addEventListener('click', () => {
    const dlg = pendingMission?.dialogue || [];
    const line = dlg[dialogueIdx] || { hero: save.team[0] };
    audio.playVoice(line.hero, 'select');
  });

  $('vnNextBtn').addEventListener('click', () => {
    const dlg = pendingMission?.dialogue || [];
    if (dialogueIdx + 1 < dlg.length) {
      dialogueIdx++;
      renderCutsceneStep();
    } else {
      storyOverlay.classList.add('hidden');
      launchBattle({ mode: 'story', missionId: pendingMission.id });
    }
  });

  $('vnSkipBtn').addEventListener('click', () => {
    storyOverlay.classList.add('hidden');
    if (pendingMission) launchBattle({ mode: 'story', missionId: pendingMission.id });
  });

  // Launch & Run Battle
  let lastBattleOpts = null;
  function launchBattle(opts) {
    clearTimeout(aiTimer);
    lastBattleOpts = opts;
    battle = E.createBattle({
      ...opts,
      team: save.team,
      equippedGems: save.equipped,
    });
    window.__nexusBattle = battle;
    uiState.selectedSkill = 'basic';
    uiState.hoverUid = null;
    resultOverlay.classList.add('hidden');
    hubView.classList.add('hidden');
    battleView.classList.remove('hidden');
    syncBattleHud();
    scheduleTurnIfNeeded();
  }

  function isHumanTurn(unit) {
    if (!unit || battle.state.status !== 'playing') return false;
    if (autoCombat) return false;
    if (battle.state.mode === 'local') return true;
    return unit.team === 0;
  }

  function scheduleTurnIfNeeded() {
    clearTimeout(aiTimer);
    if (!battle || battle.state.status !== 'playing' || renderer.anim) return;
    const actor = battle.getActiveUnit();
    if (!actor) return;
    if (!isHumanTurn(actor)) {
      aiTimer = setTimeout(() => {
        if (!battle || battle.state.status !== 'playing' || renderer.anim) return;
        const move = battle.chooseAiAction(actor);
        if (move) performMove(move.slotKey, move.targetUid);
      }, 420 / speed);
    }
  }

  function performMove(slotKey, targetUid) {
    if (!battle || renderer.anim || battle.state.status !== 'playing') return;
    const actor = battle.getActiveUnit();
    const res = battle.executeAction(slotKey, targetUid);
    if (!res.ok) return;
    const lineText =
      slotKey === 'ultimate' || slotKey === 'trio'
        ? actor.def.lines.ultimate
        : slotKey === 'skill'
          ? actor.def.lines.skill
          : '';
    if (lineText) showSubtitle(actor.name, lineText);
    syncBattleHud();
    renderer.playActionAnimation(battle, res.entry, audio, speed, () => {
      uiState.selectedSkill = 'basic';
      syncBattleHud();
      if (battle.state.status !== 'playing') {
        showResult();
      } else {
        scheduleTurnIfNeeded();
      }
    });
  }

  function showResult() {
    const s = battle.state;
    const won = s.status === 'victory';
    if (won) audio.victory();
    else audio.defeat();

    let rewardMsg = '';
    if (won && s.mission) {
      if (!save.cleared.includes(s.mission.id)) {
        save.cleared.push(s.mission.id);
        const g = D.GEM_BY_ID[s.mission.reward];
        if (g) {
          save.gems[g.id] = (save.gems[g.id] || 0) + 1;
          rewardMsg = `✦ Recompensa de 1ª vitória: +1 ${g.name} (${g.desc})`;
        }
        persist();
      } else {
        rewardMsg = 'Missão concluída novamente · Trio pronto para o próximo capítulo!';
      }
    }

    $('resTitle').textContent = won
      ? s.mode === 'local'
        ? '✦ Vitória da Equipe 1!'
        : '✦ Vitória do Trio!'
      : s.mode === 'local'
        ? '✦ Vitória da Equipe 2!'
        : 'Derrota no Sanctum';
    $('resEnding').textContent =
      won && s.mission
        ? s.mission.ending
        : won
          ? `Combate vencido em ${s.round} rodadas (${s.actionsTaken} ações táticas).`
          : 'Reorganize suas gemas, explore vantagens de classe (+25%) e tente novamente!';
    $('resReward').textContent = rewardMsg;
    resultOverlay.classList.remove('hidden');
  }

  function syncBattleHud() {
    if (!battle) return;
    const s = battle.state;
    const actor = battle.getActiveUnit();
    $('roundPill').textContent = `Rodada ${s.round}`;
    $('missionTitlePill').textContent = s.mission
      ? `${s.mission.name}${s.mission.field ? ` · ✦ ${s.mission.field.name}` : ''}`
      : s.mode === 'local'
        ? 'Duelo Local 2P'
        : 'Arena Livre vs IA';

    // Turn Order Strip
    const strip = $('turnStrip');
    strip.innerHTML = '';
    s.turnOrder.forEach((uid, i) => {
      const u = battle.getUnit(uid);
      if (!u || !u.alive) return;
      const pip = document.createElement('span');
      pip.className = `turn-pip${i === s.turnCursor ? ' current' : ''}${u.team === 1 ? ' enemy' : ''}`;
      pip.innerHTML = `<span class="turn-dot" style="background-image:url('./assets/poses/${u.heroId}.webp')"></span>${u.name}`;
      strip.appendChild(pip);
    });

    // Active Actor Card & Skill Deck
    const resVal = actor ? s.resonance[actor.team] : s.resonance[0];
    $('resPct').textContent = `${resVal}%`;
    $('resFill').style.width = `${resVal}%`;

    if (actor) {
      const cls = D.CLASS_BY_ID[actor.classId];
      $('actorCard').innerHTML = `
        <div class="hero-thumb" style="background-image:url('./assets/poses/${actor.heroId}.webp');border-color:${cls.color}"></div>
        <div>
          <strong>${actor.name}</strong>
          <small style="color:${cls.color}">${cls.name} · ${actor.role} · EN ${actor.energy}/100</small>
        </div>
      `;
    }

    const deck = $('skillDeck');
    deck.innerHTML = '';
    const human = isHumanTurn(actor) && !renderer.anim;
    const keys = [
      { key: 'basic', label: '1 · BÁSICO' },
      { key: 'skill', label: '2 · TÉCNICA' },
      { key: 'ultimate', label: '3 · SUPREMO' },
      { key: 'trio', label: '4 · TRIO 100%' },
    ];
    for (const item of keys) {
      if (!actor) break;
      const sk = battle.getSkillDef(actor, item.key);
      const ok = human && battle.canUseSkill(actor, item.key);
      const cd = item.key === 'skill' && actor.cooldowns.skill > 0 ? `CD ${actor.cooldowns.skill}` : '';
      const costTxt =
        item.key === 'basic'
          ? `+${24 + (s.mission?.field?.basicEnergyBonus || 0)} EN`
          : item.key === 'trio'
            ? `${s.resonance[actor.team]}%`
            : `${sk.cost} EN`;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `skill-card${uiState.selectedSkill === item.key ? ' active' : ''}${item.key === 'trio' && ok ? ' trio-ready' : ''}`;
      btn.disabled = !ok;
      btn.dataset.skillKey = item.key;
      btn.innerHTML = `
        <div class="skill-card-head">
          <span>${item.label}</span>
          <span>${cd || costTxt}</span>
        </div>
        <strong>${sk.name}</strong>
        <small>${sk.description}</small>
      `;
      btn.addEventListener('click', () => {
        uiState.selectedSkill = item.key;
        const valids = battle.validTargets(actor, item.key);
        // Auto-execute AoE / Trio immediately for punchy responsive feel!
        if (item.key === 'trio' || sk.kind === 'aoe') {
          if (valids[0]) performMove(item.key, valids[0].uid);
          return;
        }
        syncBattleHud();
      });
      deck.appendChild(btn);
    }

    $('targetHint').textContent = !human
      ? renderer.anim
        ? 'Executando ação…'
        : 'Turno do adversário…'
      : 'Clique no alvo na arena para atacar/curar';

    $('autoBtn').textContent = autoCombat ? 'Auto: On' : 'Auto: Off';
    $('speedBtn').textContent = `${speed}×`;
    $('battleMuteBtn').textContent = audio.muted ? 'Mudo' : 'Som';
  }

  function canvasCoords(e) {
    const rect = canvas.getBoundingClientRect();
    const sc = Math.min(rect.width / 1280, rect.height / 720);
    const ox = (rect.width - 1280 * sc) / 2;
    const oy = (rect.height - 720 * sc) / 2;
    return { x: (e.clientX - rect.left - ox) / sc, y: (e.clientY - rect.top - oy) / sc };
  }

  canvas.addEventListener('pointermove', (e) => {
    if (!battle || renderer.anim) return;
    const pos = canvasCoords(e);
    const hit = renderer.hitTestUnit(battle, pos.x, pos.y);
    uiState.hoverUid = hit ? hit.uid : null;
    canvas.style.cursor = hit ? 'pointer' : 'default';
  });

  canvas.addEventListener('pointerdown', (e) => {
    if (!battle || renderer.anim || battle.state.status !== 'playing') return;
    const actor = battle.getActiveUnit();
    if (!isHumanTurn(actor)) return;
    const pos = canvasCoords(e);
    const hit = renderer.hitTestUnit(battle, pos.x, pos.y);
    if (!hit) return;
    const valids = battle.validTargets(actor, uiState.selectedSkill);
    if (valids.some((u) => u.uid === hit.uid)) {
      performMove(uiState.selectedSkill, hit.uid);
    }
  });

  // Hub & Battle Toolbar events
  document.querySelectorAll('.tab-btn[data-tab]').forEach((b) => {
    b.addEventListener('click', () => {
      currentTab = b.dataset.tab;
      renderHub();
    });
  });

  $('hubMuteBtn').addEventListener('click', () => {
    audio.muted = !audio.muted;
    renderHub();
  });
  $('battleMuteBtn').addEventListener('click', () => {
    audio.muted = !audio.muted;
    syncBattleHud();
  });
  $('autoBtn').addEventListener('click', () => {
    autoCombat = !autoCombat;
    syncBattleHud();
    scheduleTurnIfNeeded();
  });
  $('speedBtn').addEventListener('click', () => {
    speed = speed === 1 ? 2 : 1;
    syncBattleHud();
  });
  $('retreatBtn').addEventListener('click', () => {
    clearTimeout(aiTimer);
    battle = null;
    battleView.classList.add('hidden');
    hubView.classList.remove('hidden');
    renderHub();
  });
  $('resHubBtn').addEventListener('click', () => {
    resultOverlay.classList.add('hidden');
    battle = null;
    battleView.classList.add('hidden');
    hubView.classList.remove('hidden');
    renderHub();
  });
  $('resRetryBtn').addEventListener('click', () => {
    resultOverlay.classList.add('hidden');
    if (lastBattleOpts) launchBattle(lastBattleOpts);
  });

  // Main 60 FPS loop
  let lastNow = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - lastNow) / 1000);
    lastNow = now;
    if (battle) {
      renderer.update(dt);
      renderer.render(battle, uiState);
    }
    requestAnimationFrame(loop);
  }

  renderHub();
  window.parent?.postMessage({ type: 'nexus-ready' }, '*');
  requestAnimationFrame(loop);
})();
