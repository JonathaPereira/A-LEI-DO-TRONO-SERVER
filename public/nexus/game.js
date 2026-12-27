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
    selectedTargetUid: null,
    hoverUid: null,
  };

  const POS_LABELS = ['FRENTE', 'ATRÁS ↑', 'ATRÁS ↓'];
  const STATUS_ICONS = {
    burn: '🔥 Queima',
    bleed: '🩸 Sangra',
    regen: '✦ Regen',
    taunt: '🛡 Provoca',
    vulnerable: '⚡ Vuln.',
    atkUp: '▲ +ATK',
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

  function renderSideCards(containerId, team, actor, validsSet, human) {
    const el = $(containerId);
    el.innerHTML = '';
    const units = battle.state.units
      .filter((u) => u.team === team)
      .sort((a, b) => {
        // Order cleanly vertically matching arena: ATRÁS ↑ (slot 1), FRENTE (slot 0), ATRÁS ↓ (slot 2)
        const order = { 1: 0, 0: 1, 2: 2 };
        return (order[a.slot] ?? a.slot) - (order[b.slot] ?? b.slot);
      });

    for (const u of units) {
      const cls = D.CLASS_BY_ID[u.classId];
      const shieldCap = Math.round(u.maxHp * 0.6);
      const hpPct = Math.max(0, Math.min(100, (u.hp / u.maxHp) * 100));
      const enPct = Math.max(0, Math.min(100, (u.energy / u.maxEnergy) * 100));
      const shPct = Math.max(0, Math.min(100, (u.shield / Math.max(1, shieldCap)) * 100));

      let advHtml = '';
      if (actor && u.alive && u.team !== actor.team) {
        const mult = battle.classMultiplier(actor.classId, u.classId);
        if (mult > 1) advHtml = `<span class="uh-adv strong">VULNERÁVEL +25%</span>`;
        else if (mult < 1) advHtml = `<span class="uh-adv weak">RESISTENTE -15%</span>`;
      }

      const chips = [];
      if (u.guarding) chips.push('<span class="uh-chip">🛡 Postura</span>');
      for (const [k, turns] of Object.entries(u.statuses)) {
        if (turns > 0 && STATUS_ICONS[k]) chips.push(`<span class="uh-chip">${STATUS_ICONS[k]}</span>`);
      }

      const isActive = actor?.uid === u.uid;
      const isSelected = uiState.selectedTargetUid === u.uid && validsSet.has(u.uid);
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `unit-hud-card${isActive ? ' active-turn' : ''}${isSelected ? ' selected-target' : ''}${!u.alive ? ' ko' : ''}`;
      card.dataset.unitUid = u.uid;
      card.innerHTML = `
        <div class="uh-head">
          <strong>${u.name}</strong>
          <span class="uh-pos">${POS_LABELS[u.slot] || ''}</span>
        </div>
        <div class="uh-sub">
          <span style="color:${cls.color}">${cls.name.toUpperCase()} · ${u.role}</span>
          ${advHtml}
        </div>
        <div class="bar-row"><span>VIDA</span><div class="bar-track"><div class="bar-fill hp" style="width:${hpPct}%"></div><span class="bar-val">${u.hp} / ${u.maxHp}</span></div></div>
        <div class="bar-row"><span>ENERGIA</span><div class="bar-track"><div class="bar-fill en" style="width:${enPct}%"></div><span class="bar-val">${u.energy} / ${u.maxEnergy}</span></div></div>
        <div class="bar-row"><span>ESCUDO</span><div class="bar-track"><div class="bar-fill sh" style="width:${shPct}%"></div><span class="bar-val">${u.shield} / ${shieldCap}</span></div></div>
        ${chips.length ? `<div class="uh-statuses">${chips.join('')}</div>` : ''}
      `;
      card.addEventListener('click', () => {
        if (!human || !validsSet.has(u.uid)) return;
        if (uiState.selectedTargetUid === u.uid) {
          performMove(uiState.selectedSkill, u.uid);
        } else {
          uiState.selectedTargetUid = u.uid;
          syncBattleHud();
        }
      });
      el.appendChild(card);
    }
  }

  function syncBattleHud() {
    if (!battle) return;
    const s = battle.state;
    const actor = battle.getActiveUnit();
    const human = isHumanTurn(actor) && !renderer.anim;

    // Ensure selectedSkill is legal for current actor
    if (actor && !battle.canUseSkill(actor, uiState.selectedSkill)) {
      uiState.selectedSkill = 'basic';
    }
    const valids = actor ? battle.validTargets(actor, uiState.selectedSkill) : [];
    const validsSet = new Set(valids.map((u) => u.uid));
    if (!uiState.selectedTargetUid || !validsSet.has(uiState.selectedTargetUid)) {
      uiState.selectedTargetUid = valids[0]?.uid || null;
    }

    $('activeActorBanner').textContent = actor
      ? `${actor.name} · ${human ? 'sua vez' : 'vez do rival'}`
      : 'Combate encerrado';
    $('missionTitlePill').textContent = s.mission
      ? `${s.mission.name}${s.mission.field ? ` · ✦ ${s.mission.field.name}` : ''}`
      : s.mode === 'local'
        ? 'Duelo Local 2P'
        : 'Arena Livre vs IA';

    // Fracture Countdown + Live Damage Preview Banner (exact classic Nexus experience!)
    const roundsToFracture = Math.max(0, (s.fractureRound || 12) - s.round);
    $('roundFractureLine').textContent =
      roundsToFracture > 0
        ? `RODADA ${String(s.round).padStart(2, '0')} · FRATURA EM ${roundsToFracture} ${roundsToFracture === 1 ? 'RODADA' : 'RODADAS'}`
        : `RODADA ${String(s.round).padStart(2, '0')} · ⚠ FRATURA ATIVA`;

    const prev = actor ? battle.previewAction(actor.uid, uiState.selectedSkill, uiState.selectedTargetUid) : null;
    if (prev) {
      if (prev.kind === 'guard') {
        $('previewLine').textContent = `PRÉVIA · ${prev.skillName} · +${prev.shieldGain} esc. · +${prev.energyGain} EN · -35% dano recebido`;
      } else if (prev.kind === 'heal') {
        $('previewLine').textContent = `PRÉVIA · ${prev.skillName} (${prev.cost} EN) · Alvo: ${prev.targetName} · +${prev.amount} PV e Purificação`;
      } else if (prev.kind === 'shield') {
        $('previewLine').textContent = `PRÉVIA · ${prev.skillName} (${prev.cost} EN) · Alvo: ${prev.targetName} · +${prev.amount} esc. e +ATK`;
      } else {
        const advTag = prev.advantage === 'strong' ? ' · +25% VANTAGEM' : prev.advantage === 'weak' ? ' · -15% RESIST.' : '';
        const comboTag = prev.combo ? ' · ✦ COMBO!' : '';
        $('previewLine').textContent = `PRÉVIA · ${prev.skillName} · custo ${prev.cost} EN · Normal: -${prev.normalHp} PV / -${prev.normalShield} esc. | Crítico: -${prev.critHp} PV / -${prev.critShield} esc.${advTag}${comboTag}`;
      }
    } else {
      $('previewLine').textContent = 'Aguardando próximo turno…';
    }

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

    // Flanking 3v3 Unit Cards
    renderSideCards('allyCards', 0, actor, validsSet, human);
    renderSideCards('rivalCards', 1, actor, validsSet, human);

    // Resonance inline meter
    const resVal = actor ? s.resonance[actor.team] : s.resonance[0];
    $('resPct').textContent = `${resVal}%`;
    $('resFill').style.width = `${resVal}%`;

    // Active Actor Card (with 3 separate VIDA / ENERGIA / ESCUDO bars!)
    if (actor) {
      const cls = D.CLASS_BY_ID[actor.classId];
      const shCap = Math.round(actor.maxHp * 0.6);
      $('actorCard').innerHTML = `
        <div class="actor-head">
          <div class="hero-thumb" style="background-image:url('./assets/poses/${actor.heroId}.webp');border-color:${cls.color}"></div>
          <div>
            <strong>${actor.name}</strong>
            <small style="color:${cls.color}">${cls.name} · ${actor.role}</small>
          </div>
        </div>
        <div class="bar-row"><span>VIDA</span><div class="bar-track"><div class="bar-fill hp" style="width:${(actor.hp / actor.maxHp) * 100}%"></div><span class="bar-val">${actor.hp} / ${actor.maxHp}</span></div></div>
        <div class="bar-row"><span>ENERGIA</span><div class="bar-track"><div class="bar-fill en" style="width:${(actor.energy / actor.maxEnergy) * 100}%"></div><span class="bar-val">${actor.energy} / ${actor.maxEnergy}</span></div></div>
        <div class="bar-row"><span>ESCUDO</span><div class="bar-track"><div class="bar-fill sh" style="width:${(actor.shield / Math.max(1, shCap)) * 100}%"></div><span class="bar-val">${actor.shield} / ${shCap}</span></div></div>
      `;
    }

    // 4 Core Classic Skills (1 ATAQUE, 2 TÉCNICA, 3 SUPREMO, 4 DEFESA) + 5 TRIO when ready!
    const deck = $('skillDeck');
    deck.innerHTML = '';
    const trioReady = actor && battle.canUseSkill(actor, 'trio');
    deck.classList.toggle('has-trio', !!trioReady);
    const keys = [
      { key: 'basic', label: '1 · ATAQUE' },
      { key: 'skill', label: '2 · TÉCNICA' },
      { key: 'ultimate', label: '3 · SUPREMO' },
      { key: 'guard', label: '4 · DEFESA' },
    ];
    if (trioReady) keys.push({ key: 'trio', label: '5 · TRIO 100%' });

    for (const item of keys) {
      if (!actor) break;
      const sk = battle.getSkillDef(actor, item.key);
      const ok = human && battle.canUseSkill(actor, item.key);
      const cd = item.key === 'skill' && actor.cooldowns.skill > 0 ? `REC ${actor.cooldowns.skill}T` : '';
      const costTxt =
        item.key === 'basic'
          ? `+${24 + (s.mission?.field?.basicEnergyBonus || 0)} EN`
          : item.key === 'guard'
            ? '+25 EN · ESC'
            : item.key === 'trio'
              ? '✦ 100%'
              : `${sk.cost} EN`;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `skill-card${uiState.selectedSkill === item.key ? ' active' : ''}${item.key === 'trio' ? ' trio-ready' : ''}`;
      btn.disabled = !ok;
      btn.dataset.skillKey = item.key;
      btn.innerHTML = `
        <div class="skill-card-head">
          <span>${item.label}</span>
          <span>${cd || costTxt}</span>
        </div>
        <strong>${sk.name}</strong>
        <small>${sk.kind === 'aoe' || item.key === 'trio' ? 'ÁREA · Todos os rivais' : item.key === 'guard' ? 'VOCÊ · Escudo + Energia' : sk.description}</small>
      `;
      btn.addEventListener('click', () => {
        if (!ok) return;
        uiState.selectedSkill = item.key;
        syncBattleHud();
      });
      deck.appendChild(btn);
    }

    // Skill Description + Target Quick-Select Pills + Confirm CTA!
    const selSk = actor ? battle.getSkillDef(actor, uiState.selectedSkill) : null;
    $('skillDescLine').textContent = selSk ? selSk.description : '';

    const pills = $('targetPills');
    pills.innerHTML = '';
    for (const t of valids) {
      const mult = actor && t.team !== actor.team ? battle.classMultiplier(actor.classId, t.classId) : 1;
      const adv = mult > 1 ? ' +25%' : mult < 1 ? ' -15%' : '';
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `target-pill${uiState.selectedTargetUid === t.uid ? ' selected' : ''}`;
      b.textContent = `${t.name}${adv}`;
      b.disabled = !human;
      b.addEventListener('click', () => {
        uiState.selectedTargetUid = t.uid;
        syncBattleHud();
      });
      pills.appendChild(b);
    }

    const confirmBtn = $('confirmActionBtn');
    const selectedTarget = valids.find((u) => u.uid === uiState.selectedTargetUid) || valids[0];
    confirmBtn.disabled = !human || !selectedTarget;
    confirmBtn.textContent = !human
      ? renderer.anim
        ? 'Executando…'
        : 'Turno rival…'
      : uiState.selectedSkill === 'guard'
        ? 'Defender (+25 EN)'
        : uiState.selectedSkill === 'trio' || selSk?.kind === 'aoe'
          ? 'Lançar em Área'
          : selectedTarget
            ? `Usar em ${selectedTarget.name}`
            : 'Usar habilidade';

    $('autoBtn').textContent = autoCombat ? 'Auto: On [A]' : 'Auto: Off [A]';
    $('speedBtn').textContent = `${speed}×`;
    $('battleMuteBtn').textContent = audio.muted ? 'Mudo' : 'Som';
  }

  function canvasCoords(e) {
    const rect = canvas.getBoundingClientRect();
    // Matches CSS object-fit: cover on 1280x720 canvas!
    const sc = Math.max(rect.width / 1280, rect.height / 720);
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
      uiState.selectedTargetUid = hit.uid;
      performMove(uiState.selectedSkill, hit.uid);
    }
  });

  $('confirmActionBtn').addEventListener('click', () => {
    if (!battle || renderer.anim || battle.state.status !== 'playing') return;
    const actor = battle.getActiveUnit();
    if (!isHumanTurn(actor)) return;
    const valids = battle.validTargets(actor, uiState.selectedSkill);
    const tgt = valids.find((u) => u.uid === uiState.selectedTargetUid) || valids[0];
    if (tgt) performMove(uiState.selectedSkill, tgt.uid);
  });

  // Classic Nexus Keyboard Shortcuts (1-5 skills, Left/Right targets, Enter confirm, A auto, Esc menu)
  window.addEventListener('keydown', (e) => {
    if (!battle || battleView.classList.contains('hidden')) return;
    const actor = battle.getActiveUnit();
    if (e.key.toLowerCase() === 'a') {
      autoCombat = !autoCombat;
      syncBattleHud();
      scheduleTurnIfNeeded();
      return;
    }
    if (e.key === 'Escape') {
      $('retreatBtn').click();
      return;
    }
    if (!isHumanTurn(actor) || renderer.anim) return;
    const keyMap = { '1': 'basic', '2': 'skill', '3': 'ultimate', '4': 'guard', '5': 'trio' };
    if (keyMap[e.key] && battle.canUseSkill(actor, keyMap[e.key])) {
      uiState.selectedSkill = keyMap[e.key];
      syncBattleHud();
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      const valids = battle.validTargets(actor, uiState.selectedSkill);
      if (valids.length > 1) {
        const idx = Math.max(0, valids.findIndex((u) => u.uid === uiState.selectedTargetUid));
        const next = (idx + (e.key === 'ArrowRight' ? 1 : -1) + valids.length) % valids.length;
        uiState.selectedTargetUid = valids[next].uid;
        syncBattleHud();
      }
    } else if (e.key === 'Enter') {
      e.preventDefault();
      $('confirmActionBtn').click();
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
