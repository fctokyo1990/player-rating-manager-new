
'use strict';

// ========================================
// フォーメーション管理
// ========================================

(() => {
  const FORMATIONS = [
    {
      id: 'default-433',
      name: '4-3-3',
      builtIn: true,
      slots: [
        { position: 'GK', x: 50, y: 91 },
        { position: 'DF', x: 15, y: 73 },
        { position: 'DF', x: 38, y: 77 },
        { position: 'DF', x: 62, y: 77 },
        { position: 'DF', x: 85, y: 73 },
        { position: 'MF', x: 25, y: 51 },
        { position: 'MF', x: 50, y: 57 },
        { position: 'MF', x: 75, y: 51 },
        { position: 'FW', x: 20, y: 22 },
        { position: 'FW', x: 50, y: 15 },
        { position: 'FW', x: 80, y: 22 }
      ]
    },
    {
      id: 'default-442',
      name: '4-4-2',
      builtIn: true,
      slots: [
        { position: 'GK', x: 50, y: 91 },
        { position: 'DF', x: 15, y: 73 },
        { position: 'DF', x: 38, y: 77 },
        { position: 'DF', x: 62, y: 77 },
        { position: 'DF', x: 85, y: 73 },
        { position: 'MF', x: 15, y: 52 },
        { position: 'MF', x: 38, y: 57 },
        { position: 'MF', x: 62, y: 57 },
        { position: 'MF', x: 85, y: 52 },
        { position: 'FW', x: 35, y: 22 },
        { position: 'FW', x: 65, y: 22 }
      ]
    },
    {
      id: 'default-4231',
      name: '4-2-3-1',
      builtIn: true,
      slots: [
        { position: 'GK', x: 50, y: 91 },
        { position: 'DF', x: 15, y: 73 },
        { position: 'DF', x: 38, y: 77 },
        { position: 'DF', x: 62, y: 77 },
        { position: 'DF', x: 85, y: 73 },
        { position: 'MF', x: 35, y: 62 },
        { position: 'MF', x: 65, y: 62 },
        { position: 'MF', x: 20, y: 39 },
        { position: 'MF', x: 50, y: 35 },
        { position: 'MF', x: 80, y: 39 },
        { position: 'FW', x: 50, y: 16 }
      ]
    }
  ];

  let selectedId = '';
  let selectedSlot = null;
  let dragging = null;

  const $ = id => document.getElementById(id);

  function makeId() {
    return crypto.randomUUID();
  }

  function escape(value) {
    return String(value ?? '').replace(/[&<>"']/g, c => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    })[c]);
  }

  function currentFormation() {
    return state.formations.find(item => item.id === selectedId);
  }

  function getPlayers() {
    return state.players
      .filter(player => player.status === '在籍中')
      .sort((a, b) => a.jerseyNumber - b.jerseyNumber);
  }

  function getFormationStyles() {
    if ($('formation-style')) return;

    const style = document.createElement('style');
    style.id = 'formation-style';

    style.textContent = `
      .formation-panel {
        background:white;
        border:1px solid #e0e8e1;
        border-radius:12px;
        padding:12px;
        margin:12px 0;
      }

      .formation-controls {
        display:flex;
        gap:7px;
        flex-wrap:wrap;
        margin:10px 0;
      }

      .formation-controls button {
        flex:1;
        min-width:90px;
      }

      .formation-select {
        width:100%;
        margin:8px 0;
      }

      .formation-pitch {
        position:relative;
        width:100%;
        aspect-ratio:0.72;
        max-height:650px;
        margin:12px auto;
        overflow:hidden;
        border:3px solid white;
        border-radius:9px;
        background:
          repeating-linear-gradient(
            0deg,
            #32864b 0%,
            #32864b 10%,
            #287b42 10%,
            #287b42 20%
          );
        box-shadow:0 0 0 1px #246d3b;
        touch-action:none;
      }

      .formation-pitch::before {
        content:"";
        position:absolute;
        left:0;
        right:0;
        top:50%;
        border-top:2px solid #ffffffaa;
      }

      .formation-pitch::after {
        content:"";
        position:absolute;
        width:32%;
        aspect-ratio:1;
        border:2px solid #ffffffaa;
        border-radius:50%;
        left:34%;
        top:calc(50% - 16%);
      }

      .formation-box-top,
      .formation-box-bottom {
        position:absolute;
        left:22%;
        width:56%;
        height:16%;
        border:2px solid #ffffffaa;
      }

      .formation-box-top { top:0; }
      .formation-box-bottom { bottom:0; }

      .formation-slot {
        position:absolute;
        z-index:2;
        width:64px;
        min-height:54px;
        transform:translate(-50%,-50%);
        display:flex;
        flex-direction:column;
        align-items:center;
        justify-content:center;
        gap:2px;
        padding:3px;
        border:1px solid #ffffffcc;
        border-radius:9px;
        background:#173d2a;
        color:white;
        font-size:10px;
        text-align:center;
        box-shadow:0 2px 5px #0005;
        touch-action:none;
        user-select:none;
      }

      .formation-slot.selected {
        outline:3px solid #ffdf59;
      }

      .formation-slot strong {
        font-size:11px;
      }

      .formation-slot small {
        font-size:9px;
        line-height:1.1;
      }

      .formation-slot .slot-position {
        color:#c9e8d1;
        font-weight:700;
      }

      .formation-slot-empty {
        background:#355d43;
        border-style:dashed;
      }

      .formation-help {
        color:#68776d;
        font-size:12px;
        line-height:1.6;
      }

      .formation-assignment {
        margin-top:12px;
        padding:12px;
        border-radius:10px;
        background:#f0f5f1;
      }

      .formation-assignment select {
        width:100%;
        margin-top:7px;
      }

      .formation-list-item {
        display:flex;
        justify-content:space-between;
        align-items:center;
        gap:8px;
        padding:10px 0;
        border-bottom:1px solid #edf0ed;
      }

      .formation-list-item strong {
        font-size:14px;
      }

      .formation-list-item small {
        color:#718076;
      }

      .formation-name-input {
        width:100%;
        margin:8px 0;
      }

      @media(max-width:380px) {
        .formation-slot {
          width:55px;
          min-height:48px;
          font-size:9px;
        }
      }
    `;

    document.head.appendChild(style);
  }

  function initializeFormations() {
    if (!Array.isArray(state.formations)) {
      state.formations = [];
    }

    FORMATIONS.forEach(defaultFormation => {
      if (!state.formations.some(item => item.id === defaultFormation.id)) {
        state.formations.push(JSON.parse(JSON.stringify(defaultFormation)));
      }
    });

    if (!selectedId || !state.formations.some(item => item.id === selectedId)) {
      selectedId = state.formations[0]?.id || '';
    }

    return saveState();
  }

  function createUI() {
    const root = $('formation-manager');
    if (!root) return;

    root.innerHTML = `
      <div class="formation-panel">
        <h3>フォーメーション選択</h3>
        <select id="formation-choice" class="formation-select"></select>

        <div class="formation-controls">
          <button id="formation-new" type="button" class="primary">
            新規作成
          </button>
          <button id="formation-rename" type="button" class="secondary">
            名前変更
          </button>
          <button id="formation-delete" type="button" class="danger">
            削除
          </button>
        </div>

        <p class="formation-help">
          選手を配置したい場所をタップして選手を選択できます。
          選手の位置はピッチ上でドラッグして移動できます。
        </p>
      </div>

      <div class="formation-panel">
        <h3 id="formation-title">フォーメーション</h3>

        <div id="formation-pitch" class="formation-pitch">
          <div class="formation-box-top"></div>
          <div class="formation-box-bottom"></div>
        </div>

        <div id="formation-assignment" class="formation-assignment">
          配置する選手を選択してください。
        </div>

        <div class="formation-controls">
          <button id="formation-save" type="button" class="primary wide">
            配置を保存
          </button>
        </div>
      </div>

      <div class="formation-panel">
        <h3>登録済みフォーメーション</h3>
        <div id="formation-list"></div>
      </div>
    `;

    $('formation-choice').addEventListener('change', event => {
      selectedId = event.target.value;
      selectedSlot = null;
      render();
    });

    $('formation-new').addEventListener('click', createFormation);
    $('formation-rename').addEventListener('click', renameFormation);
    $('formation-delete').addEventListener('click', deleteFormation);
    $('formation-save').addEventListener('click', saveFormation);
  }

  function renderChoice() {
    const select = $('formation-choice');
    if (!select) return;

    select.innerHTML = '';

    state.formations.forEach(formation => {
      const option = document.createElement('option');
      option.value = formation.id;
      option.textContent = formation.name;
      select.appendChild(option);
    });

    select.value = selectedId;
  }

  function renderPitch() {
    const formation = currentFormation();
    const pitch = $('formation-pitch');
    if (!formation || !pitch) return;

    pitch.querySelectorAll('.formation-slot').forEach(node => node.remove());

    formation.slots.forEach((slot, index) => {
      const player = state.players.find(item => item.id === slot.playerId);

      const node = document.createElement('button');
      node.type = 'button';
      node.className = 'formation-slot';
      if (!player) node.classList.add('formation-slot-empty');
      if (selectedSlot === index) node.classList.add('selected');

      node.style.left = `${slot.x}%`;
      node.style.top = `${slot.y}%`;

      node.innerHTML = `
        <span class="slot-position">${escape(slot.position)}</span>
        <strong>${player ? escape(player.name) : '未設定'}</strong>
        <small>${player ? `No.${player.jerseyNumber}` : '選手を選択'}</small>
      `;

      node.addEventListener('click', event => {
        if (dragging?.moved) return;
        event.stopPropagation();
        selectedSlot = index;
        renderPitch();
        renderAssignment();
      });

      node.addEventListener('pointerdown', event => {
        dragging = {
          index,
          startX: event.clientX,
          startY: event.clientY,
          moved: false
        };
        node.setPointerCapture(event.pointerId);
      });

      node.addEventListener('pointermove', event => {
        if (!dragging || dragging.index !== index) return;

        const dx = event.clientX - dragging.startX;
        const dy = event.clientY - dragging.startY;

        if (Math.abs(dx) + Math.abs(dy) < 5) return;

        dragging.moved = true;

        const rect = pitch.getBoundingClientRect();
        slot.x = Math.max(5, Math.min(95,
          ((event.clientX - rect.left) / rect.width) * 100
        ));
        slot.y = Math.max(5, Math.min(95,
          ((event.clientY - rect.top) / rect.height) * 100
        ));

        node.style.left = `${slot.x}%`;
        node.style.top = `${slot.y}%`;
      });

      node.addEventListener('pointerup', () => {
        if (dragging?.index === index) {
          const moved = dragging.moved;
          dragging = null;
          if (moved) {
            selectedSlot = index;
            saveState();
            renderAssignment();
          }
        }
      });

      node.addEventListener('pointercancel', () => {
        dragging = null;
      });

      pitch.appendChild(node);
    });
  }

  function renderAssignment() {
    const root = $('formation-assignment');
    const formation = currentFormation();

    if (!root || !formation || selectedSlot === null) {
      if (root) root.textContent = 'ピッチ上の選手枠をタップしてください。';
      return;
    }

    const slot = formation.slots[selectedSlot];
    const players = getPlayers();

    root.innerHTML = `
      <strong>${escape(slot.position)} の選手を選択</strong>
      <select id="formation-player-select">
        <option value="">未設定</option>
        ${players.map(player => `
          <option value="${escape(player.id)}">
            ${escape(player.position)}　${player.jerseyNumber}　${escape(player.name)}
          </option>
        `).join('')}
      </select>
      <p class="formation-help">
        別のポジションの選手も選択できます。
      </p>
    `;

    const select = $('formation-player-select');
    select.value = slot.playerId || '';

    select.addEventListener('change', () => {
      slot.playerId = select.value || '';
      renderPitch();
      renderAssignment();
      saveState();
    });
  }

  function renderList() {
    const root = $('formation-list');
    if (!root) return;

    root.innerHTML = '';

    state.formations.forEach(formation => {
      const row = document.createElement('div');
      row.className = 'formation-list-item';

      const info = document.createElement('div');
      info.innerHTML = `
        <strong>${escape(formation.name)}</strong><br>
        <small>${formation.slots.length}ポジション</small>
      `;

      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'secondary';
      button.textContent = '表示';
      button.addEventListener('click', () => {
        selectedId = formation.id;
        selectedSlot = null;
        render();
      });

      row.append(info, button);
      root.appendChild(row);
    });
  }

  function render() {
    renderChoice();

    const formation = currentFormation();
    if (!formation) return;

    $('formation-title').textContent = formation.name;

    renderPitch();
    renderAssignment();
    renderList();
  }

  async function createFormation() {
    const base = currentFormation();
    if (!base) return;

    const name = prompt('新しいフォーメーション名を入力してください。');
    if (name === null) return;

    if (!name.trim()) {
      alert('名前を入力してください。');
      return;
    }

    const formation = {
      id: makeId(),
      name: name.trim(),
      builtIn: false,
      slots: base.slots.map(slot => ({
        position: slot.position,
        x: slot.x,
        y: slot.y,
        playerId: ''
      }))
    };

    state.formations.push(formation);
    selectedId = formation.id;
    selectedSlot = null;

    await saveState();
    render();
  }

  async function renameFormation() {
    const formation = currentFormation();
    if (!formation) return;

    const name = prompt('フォーメーション名を変更してください。', formation.name);
    if (name === null) return;

    if (!name.trim()) {
      alert('名前を入力してください。');
      return;
    }

    formation.name = name.trim();

    await saveState();
    render();
  }

  async function deleteFormation() {
    const formation = currentFormation();
    if (!formation) return;

    if (formation.builtIn) {
      alert('初期フォーメーションは削除できません。');
      return;
    }

    if (!confirm(`「${formation.name}」を削除しますか？`)) return;

    state.formations = state.formations.filter(item => item.id !== formation.id);
    selectedId = state.formations[0]?.id || '';

    await saveState();
    render();
  }

  async function saveFormation() {
    await saveState();
    alert('フォーメーションを保存しました。');
  }

  // ========================================
  // 試合登録画面との連携
  // ========================================

  function injectMatchFormation() {
    const setup = $('match-setup');
    if (!setup || $('match-formation-choice')) return;

    const heading = document.createElement('div');
    heading.className = 'divider';
    heading.id = 'match-formation-divider';

    const wrapper = document.createElement('div');
    wrapper.id = 'match-formation-wrapper';
    wrapper.innerHTML = `
      <h3>フォーメーション</h3>
      <label>
        使用するフォーメーション
        <select id="match-formation-choice"></select>
      </label>
    `;

    const starters = $('match-starters');
    starters.parentElement.insertBefore(heading, starters);
    starters.parentElement.insertBefore(wrapper, starters);

    const select = $('match-formation-choice');

    select.addEventListener('change', async () => {
      if (!state.matchDraft) state.matchDraft = {};
      state.matchDraft.formationId = select.value;
      await saveState();
    });

    renderMatchFormationChoice();
  }

  function renderMatchFormationChoice() {
    const select = $('match-formation-choice');
    if (!select) return;

    const previous = select.value;

    select.innerHTML = '';
    state.formations.forEach(formation => {
      const option = document.createElement('option');
      option.value = formation.id;
      option.textContent = formation.name;
      select.appendChild(option);
    });

    const draftId = state.matchDraft?.formationId || previous;
    select.value = state.formations.some(item => item.id === draftId)
      ? draftId
      : state.formations[0]?.id || '';
  }

  function connectMatchSave() {
    const button = $('match-save');
    if (!button || button.dataset.formationConnected) return;

    button.dataset.formationConnected = 'true';

    button.addEventListener('click', () => {
      const formationId = $('match-formation-choice')?.value || '';
      if (!formationId) return;

      // 既存の試合保存処理が完了した後に記録する
      window.setTimeout(async () => {
        const match = [...state.matches]
          .sort((a, b) =>
            new Date(b.createdAt || 0) - new Date(a.createdAt || 0)
          )[0];

        if (!match || match.status !== 'メンバー登録済み') return;

        match.formationId = formationId;
        const formation = state.formations.find(item => item.id === formationId);

        if (formation) {
          match.formationName = formation.name;
          match.formationSlots = formation.slots.map(slot => ({
            position: slot.position,
            x: slot.x,
            y: slot.y,
            playerId: slot.playerId || ''
          }));
        }

        await saveState();
      }, 300);
    });
  }

  function connectTab() {
    const tab = document.querySelector('.tab[data-tab="formation"]');
    if (!tab || tab.dataset.formationConnected) return;

    tab.dataset.formationConnected = 'true';
    tab.addEventListener('click', render);
  }

  async function initialize() {
    // app.js の IndexedDB 初期化完了を待つ
    let attempts = 0;

    const wait = () => {
      if (typeof state === 'undefined' ||
          typeof saveState !== 'function' ||
          typeof db === 'undefined' ||
          !db) {
        attempts++;
        if (attempts < 100) {
          window.setTimeout(wait, 100);
        }
        return;
      }

      start();
    };

    wait();
  }

  async function start() {
    try {
      getFormationStyles();
      await initializeFormations();
      createUI();
      injectMatchFormation();
      connectMatchSave();
      connectTab();
      render();

      // 試合登録画面の復元後にも選択肢を整える
      window.setTimeout(() => {
        renderMatchFormationChoice();
        connectMatchSave();
      }, 500);

    } catch (error) {
      console.error('フォーメーション初期化エラー:', error);
      alert('フォーメーション機能の初期化に失敗しました。');
    }
  }

  document.addEventListener('DOMContentLoaded', initialize);
})();
