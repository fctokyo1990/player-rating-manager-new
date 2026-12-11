'use strict';
'use strict';



const DB_NAME = 'player-rating-manager-new-v1';

const DB_VERSION = 1;

const STORE = 'appState';

const KEY = 'main';

const POSITIONS = ['FW', 'MF', 'DF', 'GK'];



let db;

let state = {

  schemaVersion: 4,

  players: [],

  matches: [],

  formations: [],

  lineupPatterns: [],

  liveMatch: null,

  matchDraft: null,

  settings: { season: '' }

};



const $ = id => document.getElementById(id);



// ========================================

// 共通処理

// ========================================



function escapeHTML(value) {

  return String(value ?? '').replace(/[&<>"']/g, char => ({

    '&': '&amp;',

    '<': '&lt;',

    '>': '&gt;',

    '"': '&quot;',

    "'": '&#39;'

  })[char]);

}



function normalizePlayer(player, index) {

  return {

    ...player,

    status: ['在籍中', '退団・引退', '削除済み'].includes(player.status)

      ? player.status : '在籍中',

    departureSeason: player.departureSeason || '',

    deletedAt: player.deletedAt || null,

    sortOrder: Number.isFinite(player.sortOrder) ? player.sortOrder : index,

    statsStartAt: player.statsStartAt || null

  };

}



function clone(value) {

  return JSON.parse(JSON.stringify(value));

}



function makeButton(label, type, callback) {

  const button = document.createElement('button');

  button.type = 'button';

  button.className = `small ${type}`;

  button.textContent = label;

  button.addEventListener('click', callback);

  return button;

}



// ========================================

// IndexedDB

// ========================================



function openDB() {

  return new Promise((resolve, reject) => {

    const request = indexedDB.open(DB_NAME, DB_VERSION);



    request.onupgradeneeded = () => {

      const database = request.result;

      if (!database.objectStoreNames.contains(STORE)) {

        database.createObjectStore(STORE);

      }

    };



    request.onsuccess = () => resolve(request.result);

    request.onerror = () => reject(request.error);

  });

}



function loadState() {

  return new Promise((resolve, reject) => {

    const tx = db.transaction(STORE, 'readonly');

    const request = tx.objectStore(STORE).get(KEY);

    request.onsuccess = () => resolve(request.result || null);

    request.onerror = () => reject(request.error);

  });

}



function saveState() {

  const status = $('save-status');

  if (status) status.textContent = '保存中…';



  return new Promise((resolve, reject) => {

    const tx = db.transaction(STORE, 'readwrite');

    tx.objectStore(STORE).put(state, KEY);



    tx.oncomplete = () => {

      if (status) status.textContent = '保存済み';

      resolve();

    };



    tx.onerror = () => {

      if (status) status.textContent = '保存エラー';

      reject(tx.error);

    };



    tx.onabort = () => {

      if (status) status.textContent = '保存エラー';

      reject(tx.error);

    };

  });

}



// ========================================

// タブ切り替え

// ========================================



function switchTab(tab) {
  document.querySelectorAll('.tab').forEach(button => {
    button.classList.toggle('active', button.dataset.tab === tab);
  });

  document.querySelectorAll('.view').forEach(view => {
    view.classList.toggle('active', view.id === `view-${tab}`);
  });

  if (tab === 'matches') {
    window.refreshMatchFormation?.();
  }

  if (tab === 'ranking') {
    renderRanking();
  }

  if (tab === 'formation') {
    window.renderFormationManager?.();
  }
}

// ========================================

// 選手管理画面

// ========================================



function injectPlayerManagementUI() {

  const root = $('player-groups');



  if (!$('player-season-setting')) {

    const setting = document.createElement('div');

    setting.id = 'player-season-setting';

    setting.className = 'player-season-setting';

    setting.innerHTML = `

      <label for="current-season">現在のシーズン</label>

      <div class="season-input-row">

        <input id="current-season" type="text" maxlength="30"

          placeholder="例：1年目">

        <button id="save-season" type="button" class="secondary">保存</button>

      </div>

      <p class="season-help">

        退団・引退に変更した選手は、ここで設定したシーズンに分類されます。

      </p>

    `;

    root.before(setting);

  }



  $('current-season').value = state.settings.season || '';

  $('save-season').addEventListener('click', saveSeason);



  if (!$('player-status-tabs')) {

    const tabs = document.createElement('div');

    tabs.id = 'player-status-tabs';

    tabs.className = 'player-status-tabs';

    tabs.innerHTML = `

      <button type="button" data-status="在籍中" class="active">在籍中</button>

      <button type="button" data-status="退団・引退">退団・引退</button>

      <button type="button" data-status="削除済み">削除済み</button>

    `;

    root.before(tabs);



    tabs.querySelectorAll('button').forEach(button => {

      button.addEventListener('click', () => {

        tabs.querySelectorAll('button').forEach(item => {

          item.classList.toggle('active', item === button);

        });

        renderPlayers(button.dataset.status);

      });

    });

  }



  if (!$('player-management-style')) {

    const style = document.createElement('style');

    style.id = 'player-management-style';

    style.textContent = `

      .player-season-setting {

        background:white;border:1px solid #e0e8e1;

        border-radius:12px;padding:12px;margin:12px 0;

      }

      .player-season-setting label {margin:0 0 6px;font-size:13px}

      .season-input-row {display:flex;align-items:center;gap:8px}

      .season-input-row input {flex:1;min-width:0;margin:0}

      .season-help {font-size:11px;margin-top:7px}

      .player-status-tabs {

        display:grid;grid-template-columns:repeat(3,1fr);

        gap:5px;margin:14px 0;background:#e3eae4;

        padding:5px;border-radius:11px;

      }

      .player-status-tabs button {

        padding:10px 3px;background:transparent;

        color:#496052;font-size:12px;

      }

      .player-status-tabs button.active {

        background:white;color:#14532d;

        box-shadow:0 1px 4px #00000012;

      }

      .player-row .row-actions {display:flex;flex-wrap:wrap;gap:5px}

      .season-heading {

        padding:12px 14px;background:#eaf1eb;color:#1d4d2b;

        font-weight:700;margin-top:12px;border-radius:10px;

      }

      .player-empty {

        text-align:center;padding:24px 10px;color:#718076;

        background:white;border-radius:12px;margin:12px 0;font-size:13px;

      }

      @media(max-width:430px) {

        .player-row {flex-wrap:wrap}

        .player-row .player-main {min-width:90px}

        .player-row .row-actions {width:100%;padding-left:40px}

        .player-row .row-actions button {

          flex:1;min-width:0;padding:8px 5px;font-size:11px;

        }

      }

    `;

    document.head.appendChild(style);

  }

}



async function saveSeason() {

  const season = $('current-season').value.trim();

  if (!season) {

    alert('シーズンを入力してください。');

    return;

  }

  state.settings.season = season;

  await saveState();

  alert(`現在のシーズンを「${season}」に設定しました。`);

}



function currentStatus() {

  return $('player-status-tabs')

    ?.querySelector('button.active')?.dataset.status || '在籍中';

}



function renderPlayers(status = currentStatus()) {

  const root = $('player-groups');

  root.innerHTML = '';

  $('empty-players').classList.add('hidden');



  const players = state.players.filter(player => player.status === status);



  if (!players.length) {

    const message = document.createElement('div');

    message.className = 'player-empty';

    message.textContent = status === '在籍中'

      ? '在籍中の選手がいません。'

      : status === '退団・引退'

        ? '退団・引退した選手はいません。'

        : '削除済みの選手はいません。';

    root.appendChild(message);

    return;

  }



  if (status === '在籍中') {

    POSITIONS.forEach(position => {

      const groupPlayers = players

        .filter(player => player.position === position)

        .sort((a, b) => a.jerseyNumber - b.jerseyNumber);



      if (!groupPlayers.length) return;



      const group = document.createElement('section');

      group.className = 'player-group';



      const heading = document.createElement('button');

      heading.className = 'group-title';

      heading.type = 'button';

      heading.innerHTML =

        `<span>${position}</span><span>${groupPlayers.length}人　⌄</span>`;



      const list = document.createElement('div');

      heading.addEventListener('click', () => list.classList.toggle('hidden'));



      groupPlayers.forEach(player => {

        list.appendChild(createPlayerRow(player, status));

      });



      group.append(heading, list);

      root.appendChild(group);

    });

  } else if (status === '退団・引退') {

    const seasons = [

      ...new Set(players.map(player =>

        player.departureSeason || 'シーズン未設定'

      ))

    ].sort((a, b) => b.localeCompare(a, 'ja', { numeric: true }));



    seasons.forEach(season => {

      const heading = document.createElement('div');

      heading.className = 'season-heading';

      heading.textContent = season;

      root.appendChild(heading);



      players

        .filter(player =>

          (player.departureSeason || 'シーズン未設定') === season

        )

        .sort((a, b) => a.jerseyNumber - b.jerseyNumber)

        .forEach(player => root.appendChild(createPlayerRow(player, status)));

    });

  } else {

    players

      .sort((a, b) => new Date(b.deletedAt || 0) - new Date(a.deletedAt || 0))

      .forEach(player => root.appendChild(createPlayerRow(player, status)));

  }

}



function createPlayerRow(player, status) {

  const row = document.createElement('div');

  row.className = 'player-row';



  const number = document.createElement('span');

  number.className = 'number';

  number.textContent = player.jerseyNumber;



  const main = document.createElement('div');

  main.className = 'player-main';



  const name = document.createElement('div');

  name.className = 'player-name';

  name.textContent = player.name;



  const meta = document.createElement('div');

  meta.className = 'player-meta';

  meta.textContent = `${player.position} ・ ${status}`;

  main.append(name, meta);



  const actions = document.createElement('div');

  actions.className = 'row-actions';



  if (status === '在籍中') {

    actions.append(

      makeButton('編集', 'edit', () => openPlayerForm(player)),

      makeButton('退団・引退', 'delete', () => retirePlayer(player.id)),

      makeButton('削除', 'delete', () => moveToDeleted(player.id))

    );

  } else if (status === '退団・引退') {

    actions.append(

      makeButton('編集', 'edit', () => openPlayerForm(player)),

      makeButton('在籍に戻す', 'edit', () => reactivatePlayer(player.id)),

      makeButton('削除', 'delete', () => moveToDeleted(player.id))

    );

  } else {

    actions.append(

      makeButton('復元', 'edit', () => restorePlayer(player.id)),

      makeButton('完全削除', 'delete', () =>

        permanentlyDeletePlayer(player.id)

      )

    );

  }



  row.append(number, main, actions);

  return row;

}



// ========================================

// 選手の追加・編集

// ========================================



function openPlayerForm(player = null) {

  $('player-form').classList.remove('hidden');

  $('player-form-title').textContent = player ? '選手を編集' : '選手を追加';

  $('player-id').value = player?.id || '';

  $('player-name').value = player?.name || '';

  $('player-number').value = player?.jerseyNumber || '';

  $('player-position').value = player?.position || 'FW';

  $('player-name').focus();

}



function closePlayerForm() {

  $('player-form').classList.add('hidden');

  $('player-editor').reset();

  $('player-id').value = '';

}



async function savePlayer(event) {

  event.preventDefault();



  const id = $('player-id').value;

  const name = $('player-name').value.trim();

  const jerseyNumber = Number($('player-number').value);

  const position = $('player-position').value;



  if (!name) {

    alert('選手名を入力してください。');

    return;

  }



  if (!Number.isInteger(jerseyNumber) ||

      jerseyNumber < 1 || jerseyNumber > 99) {

    alert('背番号は1〜99の整数で入力してください。');

    return;

  }



  const duplicate = state.players.find(player =>

    player.status === '在籍中' &&

    player.jerseyNumber === jerseyNumber &&

    player.id !== id

  );



  if (duplicate) {

    alert(`背番号${jerseyNumber}は「${duplicate.name}」が使用しています。`);

    return;

  }



  if (id) {

    const player = state.players.find(item => item.id === id);

    if (!player) return;

    player.name = name;

    player.jerseyNumber = jerseyNumber;

    player.position = position;

  } else {

    state.players.push({

      id: crypto.randomUUID(),

      name,

      jerseyNumber,

      position,

      status: '在籍中',

      departureSeason: '',

      deletedAt: null,

      sortOrder: 0,

      createdAt: new Date().toISOString(),

      statsStartAt: null

    });

  }



  await saveState();

  closePlayerForm();

  renderPlayers(currentStatus());

}



// ========================================

// 退団・引退・削除・復元

// ========================================



async function retirePlayer(id) {

  const player = state.players.find(item => item.id === id);

  if (!player) return;



  let season = state.settings.season || '';



  if (!season) {

    season = prompt('退団・引退したシーズンを入力してください。\n例：1年目');

    if (season === null) return;

    season = season.trim();



    if (!season) {

      alert('シーズンを入力してください。');

      return;

    }



    state.settings.season = season;

    $('current-season').value = season;

  }



  if (!confirm(

    `「${player.name}」を退団・引退扱いにしますか？\n` +

    `退団シーズン：${season}\n過去の試合記録と成績は保持されます。`

  )) return;



  player.status = '退団・引退';

  player.departureSeason = season;

  await saveState();

  renderPlayers('在籍中');

}



async function reactivatePlayer(id) {

  const player = state.players.find(item => item.id === id);

  if (!player) return;



  if (!confirm(`「${player.name}」を在籍中に戻しますか？`)) return;



  const duplicate = state.players.find(item =>

    item.status === '在籍中' &&

    item.jerseyNumber === player.jerseyNumber &&

    item.id !== player.id

  );



  if (duplicate) {

    const input = prompt(

      `背番号${player.jerseyNumber}は「${duplicate.name}」が使用中です。\n` +

      '新しい背番号を入力してください。'

    );

    if (input === null) return;



    const number = Number(input);

    if (!Number.isInteger(number) || number < 1 || number > 99) {

      alert('背番号は1〜99の整数で入力してください。');

      return;

    }



    const conflict = state.players.find(item =>

      item.status === '在籍中' &&

      item.jerseyNumber === number &&

      item.id !== player.id

    );



    if (conflict) {

      alert(`背番号${number}も使用されています。`);

      return;

    }



    player.jerseyNumber = number;

  }



  player.status = '在籍中';

  player.departureSeason = '';

  await saveState();

  renderPlayers('退団・引退');

}



async function moveToDeleted(id) {

  const player = state.players.find(item => item.id === id);

  if (!player) return;



  if (!confirm(

    `「${player.name}」を削除済みに移動しますか？\n` +

    'この操作では過去の試合記録は削除されません。'

  )) return;



  player.status = '削除済み';

  player.deletedAt = new Date().toISOString();

  await saveState();

  renderPlayers(currentStatus());

}



async function restorePlayer(id) {

  const player = state.players.find(item => item.id === id);

  if (!player) return;



  const duplicate = state.players.find(item =>

    item.status === '在籍中' &&

    item.jerseyNumber === player.jerseyNumber

  );



  let newNumber = player.jerseyNumber;



  if (duplicate) {

    const input = prompt(

      `背番号${player.jerseyNumber}は「${duplicate.name}」が使用中です。\n` +

      '新しい背番号を入力してください。'

    );

    if (input === null) return;



    newNumber = Number(input);

    if (!Number.isInteger(newNumber) || newNumber < 1 || newNumber > 99) {

      alert('背番号は1〜99の整数で入力してください。');

      return;

    }



    if (state.players.some(item =>

      item.status === '在籍中' && item.jerseyNumber === newNumber

    )) {

      alert(`背番号${newNumber}も使用されています。`);

      return;

    }

  }



  if (!confirm(

    `「${player.name}」を復元しますか？\n` +

    '復元前の試合成績は、復元後の個人成績集計には含めません。'

  )) return;



  player.status = '在籍中';

  player.jerseyNumber = newNumber;

  player.deletedAt = null;

  player.departureSeason = '';

  player.statsStartAt = new Date().toISOString();



  await saveState();

  renderPlayers('削除済み');

}



// ========================================

// 完全削除時の履歴整理

// ========================================



function removePlayerReferences(value, playerId) {

  const referenceKeys = [

    'playerId', 'scorerId', 'assisterId',

    'playerOutId', 'playerInId',

    'outgoingPlayerId', 'incomingPlayerId'

  ];



  if (Array.isArray(value)) {

    return value

      .filter(item => {

        if (!item || typeof item !== 'object') return true;



        if (item.id === playerId &&

            ('name' in item || 'jerseyNumber' in item)) return false;



        return !referenceKeys.some(key => item[key] === playerId);

      })

      .map(item => removePlayerReferences(item, playerId));

  }



  if (value && typeof value === 'object') {

    const result = {};

    Object.entries(value).forEach(([key, item]) => {

      if (referenceKeys.includes(key) && item === playerId) return;

      result[key] = removePlayerReferences(item, playerId);

    });

    return result;

  }



  return value;

}



async function permanentlyDeletePlayer(id) {

  const player = state.players.find(item => item.id === id);

  if (!player) return;



  if (!confirm(

    `「${player.name}」を完全に削除しますか？\n\n` +

    '・選手情報を完全に削除します。\n' +

    '・過去の試合履歴からも、この選手に関する記録を削除します。\n' +

    '・試合自体と他の選手の記録は残ります。\n\n' +

    'この操作は取り消せません。'

  )) return;



  state.matches = removePlayerReferences(state.matches, id);

  state.formations = removePlayerReferences(state.formations, id);

  state.lineupPatterns = removePlayerReferences(state.lineupPatterns, id);



  if (state.liveMatch) {

    state.liveMatch = removePlayerReferences(state.liveMatch, id);

  }



  state.players = state.players.filter(item => item.id !== id);

  await saveState();

  renderPlayers('削除済み');

  alert('選手情報を完全に削除しました。');

}

// ========================================
// 試合登録機能
// ========================================

function getMatchStages(competition) {
  if (['N1リーグ', 'N2リーグ', 'Sリーグ', 'Fリーグ'].includes(competition)) {
    return Array.from({ length: 52 }, (_, i) => `${i + 1}節`);
  }

  if (competition === 'ジャパン杯') {
    return ['1回戦', '2回戦', '準々決勝', '準決勝', '決勝'];
  }

  if (competition === 'アジアCT') {
    return ['リーグ戦 第1戦', 'リーグ戦 第2戦', 'リーグ戦 第3戦', '決勝'];
  }

  if (competition === 'ワールドCC') {
    return ['準々決勝', '準決勝', '決勝'];
  }

  return [];
}

function getActivePlayers() {
  return state.players
    .filter(player => player.status === '在籍中')
    .sort((a, b) => {
      const order = POSITIONS.indexOf(a.position) - POSITIONS.indexOf(b.position);
      return order || a.jerseyNumber - b.jerseyNumber;
    });
}

function createPlayerSelect(selectedId = '', excludedIds = [], preferred = '') {
  const select = document.createElement('select');
  select.className = 'match-player-select';

  const empty = document.createElement('option');
  empty.value = '';
  empty.textContent = '選手を選択';
  select.appendChild(empty);

  getActivePlayers().sort((a,b) => Number(b.position === preferred) - Number(a.position === preferred)).forEach(player => {
    if (excludedIds.includes(player.id) && player.id !== selectedId) return;

    const option = document.createElement('option');
    option.value = player.id;
    option.textContent =
      `${player.position}　${player.jerseyNumber}　${player.name}`;
    select.appendChild(option);
  });

  select.value = selectedId;
  return select;
}

function getMatchSelections() {
  const starters = [
    ...$('match-starters').querySelectorAll('select')
  ].map(select => select.value);

  const bench = [
    ...$('match-bench').querySelectorAll('select')
  ].map(select => select.value);

  return { starters, bench };
}

function refreshMatchSelects() {
  const { starters, bench } = getMatchSelections();
  const selectedIds = [...starters, ...bench].filter(Boolean);

  $('match-starters').querySelectorAll('select').forEach((oldSelect, index) => {
    const select = createPlayerSelect(starters[index], selectedIds, window.matchSlotPosition?.(index));
    select.addEventListener('change', onMatchPlayerChange);
    oldSelect.replaceWith(select);
  });

  $('match-bench').querySelectorAll('select').forEach((oldSelect, index) => {
    const select = createPlayerSelect(bench[index], selectedIds);
    select.addEventListener('change', onMatchPlayerChange);
    oldSelect.replaceWith(select);
  });
}

function onMatchPlayerChange() {
  refreshMatchSelects();
  saveMatchDraft();
  window.refreshMatchFormation?.();
}

function renderStarterSlots() {
  const root = $('match-starters');
  root.innerHTML = '';

  for (let i = 0; i < 11; i++) {
    const row = document.createElement('label');
    row.className = 'match-player-row';
    row.appendChild(document.createTextNode(`スタメン ${i + 1}`));

    const select = createPlayerSelect();
    select.addEventListener('change', onMatchPlayerChange);
    row.appendChild(select);
    root.appendChild(row);
  }
}

function addBenchSlot(selectedId = '') {
  const root = $('match-bench');

  if (root.querySelectorAll('select').length >= 7) {
    alert('ベンチは最大7人までです。');
    return;
  }

  const row = document.createElement('div');
  row.className = 'match-player-row match-bench-row';

  const select = createPlayerSelect(selectedId);
  select.addEventListener('change', onMatchPlayerChange);

  const remove = document.createElement('button');
  remove.type = 'button';
  remove.className = 'small delete';
  remove.textContent = '削除';

  remove.addEventListener('click', () => {
    row.remove();
    refreshMatchSelects();
    saveMatchDraft();
  });

  row.append(select, remove);
  root.appendChild(row);
}

function updateMatchStages(selectedStage = '') {
  const competition = $('match-competition').value;
  const stageSelect = $('match-stage');
  stageSelect.innerHTML = '';

  getMatchStages(competition).forEach(stage => {
    const option = document.createElement('option');
    option.value = stage;
    option.textContent = stage;
    stageSelect.appendChild(option);
  });

  if (selectedStage && getMatchStages(competition).includes(selectedStage)) {
    stageSelect.value = selectedStage;
  }
}

function saveMatchDraft() {
  if (state.liveMatch) return;

  const { starters, bench } = getMatchSelections();

  state.matchDraft = {
    competition: $('match-competition').value,
    stage: $('match-stage').value,
    opponent: $('match-opponent').value,
    starters,
    bench,
    formation: window.getMatchFormation?.() || state.matchDraft?.formation || null
  };

  saveState().catch(error => {
    console.error('試合入力の保存に失敗しました:', error);
  });
}

function restoreMatchDraft() {
  const draft = state.matchDraft || {};

  $('match-competition').value = draft.competition || 'N1リーグ';
  updateMatchStages(draft.stage || '');
  $('match-opponent').value = draft.opponent || '';

  renderStarterSlots();

  const starters = Array.isArray(draft.starters) ? draft.starters : [];
  const bench = Array.isArray(draft.bench) ? draft.bench : [];

  const starterSelects = [...$('match-starters').querySelectorAll('select')];
  starterSelects.forEach((select, index) => {
    select.value = starters[index] || '';
  });

  $('match-bench').innerHTML = '';
  bench.slice(0, 7).forEach(playerId => addBenchSlot(playerId));
  refreshMatchSelects();
  window.restoreMatchFormation?.();
}

// ========================================
// 試合中入力画面
// ========================================

function injectLiveMatchUI() {
  if ($('live-match-panel')) return;

  const style = document.createElement('style');
  style.id = 'live-match-style';
  style.textContent = `
    .live-match-panel {padding:12px 0}
    .live-score {
      background:#173d2a;color:white;border-radius:14px;
      padding:18px;text-align:center;margin-bottom:14px;
    }
    .live-score-title {font-size:13px;opacity:.85}
    .live-score-number {font-size:32px;font-weight:800;margin:7px 0}
    .live-section {
      background:white;border:1px solid #e0e8e1;
      border-radius:12px;padding:12px;margin:12px 0;
    }
    .live-player {
      border:1px solid #e2e8e3;border-radius:10px;
      padding:10px;margin:8px 0;
    }
    .live-player.off-pitch {opacity:.55;background:#f2f4f2}
    .live-player-name {font-weight:700;margin-bottom:8px}
    .live-player-status {font-size:11px;color:#718076;margin-left:5px}
    .live-counter-row {
      display:grid;grid-template-columns:1fr auto auto;
      gap:8px;align-items:center;margin:7px 0;
    }
    .live-counter-buttons {display:flex;gap:5px}
    .live-counter-buttons button {min-width:42px;padding:8px 10px}
    .live-counter-value {font-weight:700;min-width:20px;text-align:center}
    .live-action-buttons {display:flex;gap:7px;flex-wrap:wrap}
    .live-action-buttons button {flex:1;min-width:100px}
    .live-log-item {
      font-size:12px;padding:7px 0;border-bottom:1px solid #edf0ed;
    }
    .live-form-row {margin:8px 0}
    .live-form-row label {display:block;font-size:12px;margin-bottom:4px}
    .live-form-row select {width:100%}
    .live-substitution {
      border:1px solid #e1e8e2;border-radius:9px;
      padding:9px;margin:7px 0;font-size:12px;
    }
    .live-danger {background:#a83232;color:white}
    .live-muted {color:#718076;font-size:12px}
  `;
  document.head.appendChild(style);

  const panel = document.createElement('div');
  panel.id = 'live-match-panel';
  panel.className = 'live-match-panel hidden';

  $('match-module').prepend(panel);
}

// ========================================
// 試合後評価画面
// ========================================

function injectPostMatchUI() {
  if ($('post-match-panel')) return;

  const style = document.createElement('style');
  style.id = 'post-match-style';
  style.textContent = `
    .post-match-panel {padding:12px 0}
    .post-match-header {
      background:#173d2a;color:white;border-radius:14px;
      padding:16px;text-align:center;margin-bottom:14px;
    }
    .post-match-score {font-size:30px;font-weight:800;margin:8px 0}
    .post-match-section {
      background:white;border:1px solid #e0e8e1;
      border-radius:12px;padding:12px;margin:12px 0;
    }
    .rating-position-title {
      background:#eaf1eb;color:#1d4d2b;
      font-weight:700;padding:10px 12px;
      border-radius:9px;margin:14px 0 8px;
    }
    .rating-player {
      background:white;border:1px solid #e0e8e1;
      border-radius:10px;padding:12px;margin:8px 0;
    }
    .rating-player-name {font-weight:700}
    .rating-player-info {
      font-size:12px;color:#718076;margin:4px 0 10px;
    }
    .rating-buttons {
      display:grid;grid-template-columns:repeat(6,1fr);
      gap:5px;
    }
    .rating-buttons button {
      padding:10px 2px;font-size:13px;min-width:0;
    }
    .rating-buttons button.selected {
      background:#14532d;color:white;
      outline:2px solid #14532d;
    }
    .rating-progress {
      font-size:13px;color:#496052;margin:8px 0;
    }
    .rating-confirm {
      width:100%;margin-top:12px;
    }
    .rating-confirm:disabled {opacity:.45}
    .match-detail-row {
      padding:8px 0;border-bottom:1px solid #edf0ed;
      font-size:13px;
    }
    .match-detail-muted {font-size:12px;color:#718076}
    .match-detail-player {
      display:flex;justify-content:space-between;
      gap:8px;padding:8px 0;border-bottom:1px solid #edf0ed;
      font-size:13px;
    }
    .match-detail-player span:last-child {
      text-align:right;font-weight:700;
    }
  `;
  document.head.appendChild(style);

  const panel = document.createElement('div');
  panel.id = 'post-match-panel';
  panel.className = 'post-match-panel hidden';

  $('match-module').insertBefore(panel, $('match-saved-list'));
}

// 10点満点の評価。過去の主観評価は変更せず、表示時に再計算する。
const RATING_WEIGHTS = {
  FW: [1.5, 1, .20, .15, .5, .10],
  MF: [1.1, 1.2, .25, .35, .5, .25],
  DF: [.7, .7, .15, .55, .5, .8],
  GK: [.2, .3, .10, .5, .6, 1.2]
};
function calculateRating(match, player, subjective) {
  if (!player || !RATING_WEIGHTS[player.position]) return null;
  const [g,a,at,d,m,c] = RATING_WEIGHTS[player.position];
  const count = key => Math.max(0, Number(player[key]) || 0);
  const cleanSheet = match.score?.opponent === 0 ? c : 0;
  const automatic = Math.min(10, Math.max(1, 5 + count('goals')*g +
    count('assists')*a + count('attack')*at + count('defense')*d -
    count('mistakes')*m + cleanSheet));
  const valid = Number.isInteger(subjective) && subjective >= 1 && subjective <= 5;
  return { automatic, cleanSheet, subjective: valid ? subjective : null,
    total: valid ? Math.round((automatic*.7 + subjective*2*.3)*10)/10 : null };
}
function savedRatingBreakdown(match, rating) {
  if (rating.ratingNone || rating.rating == null) return null;
  if (rating.ratingBreakdown?.total != null) return rating.ratingBreakdown;
  const player = match.liveData?.players?.find(p => p.playerId === rating.playerId);
  return calculateRating(match, player && {...player, position: rating.position || player.position}, Number(rating.rating));
}

function getAppearedPlayers(match) {
  const players = match.liveData?.players || [];

  return players
    .filter(player => player.status === '出場' ||
                      player.status === '途中出場')
    .sort((a, b) => {
      const positionOrder =
        POSITIONS.indexOf(a.position) - POSITIONS.indexOf(b.position);

      if (positionOrder !== 0) return positionOrder;

      const aSub = a.status === '途中出場' ? 1 : 0;
      const bSub = b.status === '途中出場' ? 1 : 0;

      return aSub - bSub ||
        a.jerseyNumber - b.jerseyNumber;
    });
}

function openRating(matchId) {
  const match = state.matches.find(item => item.id === matchId);
  if (!match) return;

  renderRatingPanel(match);
  $('post-match-panel').scrollIntoView({
    behavior: 'smooth',
    block: 'start'
  });
}

function renderRatingPanel(match) {
  const panel = $('post-match-panel');
  panel.classList.remove('hidden');
  panel.innerHTML = '';

  const players = getAppearedPlayers(match);

  if (!match.ratingDraft) {
    match.ratingDraft = {};
  }

  const score = match.score || { own: 0, opponent: 0 };

  const header = document.createElement('div');
  header.className = 'post-match-header';
  header.innerHTML = `
    <div>${escapeHTML(match.competition)}　${escapeHTML(match.stage)}</div>
    <div>対戦相手：${escapeHTML(match.opponent)}</div>
    <div class="post-match-score">
      ${score.own ?? 0} - ${score.opponent ?? 0}
    </div>
    <div>試合後の選手評価</div>
  `;
  panel.appendChild(header);

  const section = document.createElement('div');
  section.className = 'post-match-section';

  const heading = document.createElement('h3');
  heading.textContent = '選手評価';
  section.appendChild(heading);

  const description = document.createElement('p');
  description.className = 'match-detail-muted';
  description.textContent =
    '主観評価を1〜5で入力してください。総合評価は自動70％・主観30％の10点満点です。評価なしも選択できます。';
  section.appendChild(description);

  const ratedCount = players.filter(player =>
    Object.prototype.hasOwnProperty.call(
      match.ratingDraft, player.playerId
    )
  ).length;

  const progress = document.createElement('p');
  progress.className = 'rating-progress';
  progress.textContent = `評価済み：${ratedCount} / ${players.length}人`;
  section.appendChild(progress);

  POSITIONS.forEach(position => {
    const positionPlayers = players.filter(player =>
      player.position === position
    );

    if (!positionPlayers.length) return;

    const title = document.createElement('div');
    title.className = 'rating-position-title';
    title.textContent = `${position}（${positionPlayers.length}人）`;
    section.appendChild(title);

    positionPlayers.forEach(player => {
      const card = document.createElement('div');
      card.className = 'rating-player';

      const name = document.createElement('div');
      name.className = 'rating-player-name';
      name.textContent =
        `${player.jerseyNumber}　${player.name}`;

      const info = document.createElement('div');
      info.className = 'rating-player-info';
      info.textContent =
        `${player.status} ／ 得点 ${player.goals || 0} ／ ` +
        `アシスト ${player.assists || 0}`;

      const buttons = document.createElement('div');
      buttons.className = 'rating-buttons';

      const current = match.ratingDraft[player.playerId];

      for (let rating = 1; rating <= 5; rating++) {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = rating;
        button.className =
          current === rating ? 'selected' : 'secondary';

        button.addEventListener('click', () => {
          match.ratingDraft[player.playerId] = rating;
          saveState().then(() => renderRatingPanel(match));
        });

        buttons.appendChild(button);
      }

      const noneButton = document.createElement('button');
      noneButton.type = 'button';
      noneButton.textContent = '評価なし';
      noneButton.className =
        current === 'none' ? 'selected' : 'secondary';

      noneButton.addEventListener('click', () => {
        match.ratingDraft[player.playerId] = 'none';
        saveState().then(() => renderRatingPanel(match));
      });

      buttons.appendChild(noneButton);
      const preview = document.createElement('div');
      preview.className = 'rating-player-info';
      const breakdown = calculateRating(match, player, current);
      if (breakdown) {
        preview.textContent = `自動 ${breakdown.automatic.toFixed(2)} ／ 無失点加算 +${breakdown.cleanSheet.toFixed(2)} ／ 総合 ${current === 'none' ? '評価なし' : breakdown.total == null ? '未入力' : breakdown.total.toFixed(1)}`;
      }
      card.append(name, info, buttons, preview);
      section.appendChild(card);
    });
  });

  const confirmButton = document.createElement('button');
  confirmButton.type = 'button';
  confirmButton.className = 'primary rating-confirm';
  confirmButton.textContent = '評価を確定する';

  const allRated = players.length > 0 &&
    players.every(player =>
      Object.prototype.hasOwnProperty.call(
        match.ratingDraft, player.playerId
      )
    );

  confirmButton.disabled = !allRated;
  confirmButton.addEventListener('click', () =>
    confirmPlayerRatings(match.id)
  );

  section.appendChild(confirmButton);

  const backButton = document.createElement('button');
  backButton.type = 'button';
  backButton.className = 'secondary wide';
  backButton.textContent = '閉じる';
  backButton.addEventListener('click', () => {
    panel.classList.add('hidden');
  });

  section.appendChild(backButton);
  panel.appendChild(section);
}

// 次回試合の下書き作成（確定済み試合やパターンは変更しない）
function buildNextMatchDraft(match, keepFormation, keepMembers, activeIds) {
  const stages = getMatchStages(match.competition);
  const index = stages.indexOf(match.stage);
  const used = new Set();
  let excluded = 0;
  const clean = member => {
    const id = member?.playerId;
    if (!id) return '';
    if (!activeIds.has(id) || used.has(id)) { excluded++; return ''; }
    used.add(id);
    return id;
  };
  const starters = keepMembers ? Array.from({length: 11}, (_, i) => clean(match.starters?.[i])) : [];
  const bench = keepMembers ? (match.bench || []).slice(0, 7).map(clean) : [];
  return { excluded, draft: {
    competition: match.competition,
    stage: index >= 0 && index + 1 < stages.length ? stages[index + 1] : match.stage,
    opponent: '', starters, bench,
    formation: keepFormation && match.formation ? JSON.parse(JSON.stringify(match.formation)) : null
  }};
}

async function confirmPlayerRatings(matchId) {
  const match = state.matches.find(item => item.id === matchId);
  if (!match) return;

  const players = getAppearedPlayers(match);

  const allRated = players.length > 0 &&
    players.every(player =>
      Object.prototype.hasOwnProperty.call(
        match.ratingDraft || {}, player.playerId
      )
    );

  if (!allRated) {
    alert('まだ評価が入力されていない選手がいます。');
    return;
  }

  if (!confirm('入力した選手評価を確定しますか？')) return;

  // 既に入力した別の試合の下書きを無断で上書きしない。
  const oldDraft = state.matchDraft;
  const hasDraft = Boolean(oldDraft?.opponent?.trim() ||
    oldDraft?.starters?.some(Boolean) || oldDraft?.bench?.some(Boolean) ||
    (oldDraft && (oldDraft.competition !== match.competition || oldDraft.stage !== match.stage || oldDraft.formation)));
  const prepareNext = !state.liveMatch && (!hasDraft || confirm('入力中の次回試合情報を置き換えますか？ キャンセルすると現在の入力を保持します。'));
  let next = null;
  if (prepareNext) {
    const keepFormation = Boolean(match.formation) && confirm('前の試合のフォーメーションを引き継ぎますか？');
    const keepMembers = confirm('前の試合のスタメン・ベンチを引き継ぎますか？');
    next = buildNextMatchDraft(match, keepFormation, keepMembers, new Set(getActivePlayers().map(p => p.id)));
  }
  const oldMatch = JSON.parse(JSON.stringify(match));

  match.ratings = players.map(player => {
    const value = match.ratingDraft[player.playerId];

    return {
      playerId: player.playerId,
      name: player.name,
      jerseyNumber: player.jerseyNumber,
      position: player.position,
      status: player.status,
      rating: value === 'none' ? null : value,
      ratingNone: value === 'none',
      ratingBreakdown: value === 'none' ? null : calculateRating(match, player, value)
    };
  });

  match.status = '試合終了';
  match.ratedAt = new Date().toISOString();
  delete match.ratingDraft;

  if (next) state.matchDraft = next.draft;
  try {
    await saveState();
  } catch (error) {
    Object.keys(match).forEach(key => delete match[key]);
    Object.assign(match, oldMatch);
    state.matchDraft = oldDraft;
    alert('評価の保存に失敗しました。再度お試しください。');
    return;
  }
  if (next) restoreMatchDraft();
  $('post-match-panel').classList.add('hidden');
  renderSavedMatches();
  renderRanking();
  alert('選手評価を確定しました。' + (next ? `\n次回：${next.draft.competition} ${next.draft.stage}` + (next.excluded ? `\n在籍中ではない選手など ${next.excluded}人を除外しました。` : '') : ''));

}

// ========================================
// 試合内容の確認
// ========================================

function openMatchDetail(matchId) {
  const match = state.matches.find(item => item.id === matchId);
  if (!match) return;

  renderMatchDetail(match);
  $('post-match-panel').scrollIntoView({
    behavior: 'smooth',
    block: 'start'
  });
}

function renderMatchDetail(match) {
  const panel = $('post-match-panel');
  panel.classList.remove('hidden');
  panel.innerHTML = '';

  const score = match.score || { own: 0, opponent: 0 };
  const live = match.liveData || {};

  const header = document.createElement('div');
  header.className = 'post-match-header';
  header.innerHTML = `
    <div>${escapeHTML(match.competition)}　${escapeHTML(match.stage)}</div>
    <div>対戦相手：${escapeHTML(match.opponent)}</div>
    <div class="post-match-score">
      ${score.own ?? 0} - ${score.opponent ?? 0}
    </div>
    <div>試合結果</div>
  `;
  panel.appendChild(header);

  const section = document.createElement('div');
  section.className = 'post-match-section';

  window.appendMatchFormation?.(section, match);

  const goalHeading = document.createElement('h3');
  goalHeading.textContent = '得点記録';
  section.appendChild(goalHeading);

  const goals = live.goalEvents || [];

  if (!goals.length && !(live.opponentGoals > 0)) {
    const empty = document.createElement('p');
    empty.className = 'match-detail-muted';
    empty.textContent = '得点記録はありません。';
    section.appendChild(empty);
  }

  goals.forEach(goal => {
    const row = document.createElement('div');
    row.className = 'match-detail-row';

    row.textContent = goal.ownGoal
      ? '相手チームの得点'
      : `得点：${goal.scorerName || '選手不明'}` +
        (goal.assisterName ? `（アシスト：${goal.assisterName}）` : '');

    section.appendChild(row);
  });

  for (let i = 0; i < (live.opponentGoals || 0); i++) {
    const row = document.createElement('div');
    row.className = 'match-detail-row';
    row.textContent = '相手チームの得点';
    section.appendChild(row);
  }

  const subHeading = document.createElement('h3');
  subHeading.textContent = '選手交代';
  subHeading.style.marginTop = '20px';
  section.appendChild(subHeading);

  const substitutions = live.substitutions || [];

  if (!substitutions.length) {
    const empty = document.createElement('p');
    empty.className = 'match-detail-muted';
    empty.textContent = '選手交代はありません。';
    section.appendChild(empty);
  }

  substitutions.forEach(sub => {
    const row = document.createElement('div');
    row.className = 'match-detail-row';
    row.textContent =
      `${sub.playerOutName} OUT ／ ${sub.playerInName} IN`;
    section.appendChild(row);
  });

  const playerHeading = document.createElement('h3');
  playerHeading.textContent = '選手別記録';
  playerHeading.style.marginTop = '20px';
  section.appendChild(playerHeading);

  const players = live.players || [];

  POSITIONS.forEach(position => {
    const group = players.filter(player =>
      player.position === position
    );

    if (!group.length) return;

    const positionTitle = document.createElement('div');
    positionTitle.className = 'rating-position-title';
    positionTitle.textContent = position;
    section.appendChild(positionTitle);

    group.forEach(player => {
      const row = document.createElement('div');
      row.className = 'match-detail-player';

      const left = document.createElement('span');
      left.textContent =
        `${player.jerseyNumber} ${player.name}（${player.status}）`;

      const right = document.createElement('span');
      right.textContent =
        `攻撃 ${player.attack || 0} ／ 守備 ${player.defense || 0} ／ ` +
        `ミス ${player.mistakes || 0}`;

      row.append(left, right);
      section.appendChild(row);
    });
  });

  const ratingHeading = document.createElement('h3');
  ratingHeading.textContent = '選手評価';
  ratingHeading.style.marginTop = '20px';
  section.appendChild(ratingHeading);

  if (!match.ratings?.length) {
    const empty = document.createElement('p');
    empty.className = 'match-detail-muted';
    empty.textContent = '選手評価はまだありません。';
    section.appendChild(empty);
  } else {
    match.ratings.forEach(rating => {
      const row = document.createElement('div');
      row.className = 'match-detail-player';

      const left = document.createElement('span');
      left.textContent =
        `${rating.jerseyNumber} ${rating.name}`;

      const right = document.createElement('span');
      const breakdown = savedRatingBreakdown(match, rating);
      right.textContent = rating.ratingNone ? '評価なし' : breakdown?.total == null
        ? '総合評価算出不可' : `総合 ${breakdown.total.toFixed(1)} / 10（自動 ${breakdown.automatic.toFixed(2)}・主観 ${breakdown.subjective}/5・無失点 +${breakdown.cleanSheet.toFixed(2)}）`;

      row.append(left, right);
      section.appendChild(row);
    });
  }

  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'secondary wide';
  close.textContent = '閉じる';
  close.addEventListener('click', () => {
    panel.classList.add('hidden');
  });

  section.appendChild(close);
  panel.appendChild(section);
}

// ========================================
// 試合中の選手・得点・交代
// ========================================

function getLivePlayer(playerId) {
  return state.liveMatch?.players.find(player => player.playerId === playerId);
}

function liveScore() {
  const live = state.liveMatch;
  const ownGoals = live.goalEvents.filter(goal => !goal.ownGoal).length;
  const ownGoalsAgainst = live.goalEvents.filter(goal => goal.ownGoal).length;

  return {
    own: ownGoals,
    opponent: live.opponentGoals + ownGoalsAgainst
  };
}

function livePlayerLabel(player) {
  return `${player.position} ${player.jerseyNumber} ${player.name}`;
}

function renderLiveMatch() {
  const live = state.liveMatch;
  const panel = $('live-match-panel');

  if (!live) {
    panel.classList.add('hidden');
    $('match-setup').classList.remove('hidden');
    $('match-saved-list').classList.remove('hidden');
    return;
  }

  panel.classList.remove('hidden');
  $('match-setup').classList.add('hidden');
  $('match-saved-list').classList.add('hidden');

  const score = liveScore();
  const onPitch = live.players.filter(player => player.onPitch);
  const offPitch = live.players.filter(player => !player.onPitch);

  panel.innerHTML = `
    <div class="live-score">
      <div class="live-score-title">
        ${escapeHTML(live.competition)}　${escapeHTML(live.stage)}
      </div>
      <div>${escapeHTML(live.opponent)}</div>
      <div class="live-score-number">${score.own} - ${score.opponent}</div>
      <div class="live-score-title">試合中</div>
    </div>

    <div class="live-section">
      <h3>得点記録</h3>
      <div class="live-action-buttons">
        <button type="button" id="live-add-goal">自チームの得点</button>
        <button type="button" id="live-add-opponent-goal" class="secondary">
          相手の得点
        </button>
      </div>
      <p class="live-muted">
        得点者とアシスト選手を背番号・選手名から選択できます。
      </p>
    </div>

    <div class="live-section">
      <h3>出場中の選手</h3>
      <div id="live-on-pitch"></div>
    </div>

    <div class="live-section">
      <h3>選手交代</h3>
      <div id="live-substitution-form"></div>
    </div>

    <div class="live-section">
      <h3>交代済みの選手</h3>
      <div id="live-off-pitch"></div>
    </div>

    <div class="live-section">
      <h3>試合記録</h3>
      <div id="live-event-log"></div>
    </div>

    <div class="live-section">
      <button type="button" id="live-finish" class="live-danger">
        試合を終了する
      </button>
    </div>
  `;

  renderLivePlayerList(onPitch, $('live-on-pitch'), true);
  renderLivePlayerList(offPitch, $('live-off-pitch'), false);
  renderSubstitutionForm();
  renderLiveLog();

  $('live-add-goal').addEventListener('click', addGoal);
  $('live-add-opponent-goal').addEventListener('click', addOpponentGoal);
  $('live-finish').addEventListener('click', confirmFinishMatch);
}

function renderLivePlayerList(players, root, canScore) {
  root.innerHTML = '';

  if (!players.length) {
    root.textContent = '該当する選手はいません。';
    return;
  }

  players.forEach(player => {
    const card = document.createElement('div');
    card.className = `live-player ${player.onPitch ? '' : 'off-pitch'}`;

    const heading = document.createElement('div');
    heading.className = 'live-player-name';
    heading.textContent = livePlayerLabel(player);

    const status = document.createElement('span');
    status.className = 'live-player-status';
    status.textContent = player.status;
    heading.appendChild(status);
    card.appendChild(heading);

    ['attack', 'defense', 'mistakes'].forEach(key => {
      const labels = {
        attack: '攻撃',
        defense: '守備',
        mistakes: 'ミス'
      };

      const row = document.createElement('div');
      row.className = 'live-counter-row';

      const label = document.createElement('span');
      label.textContent = labels[key];

      const value = document.createElement('span');
      value.className = 'live-counter-value';
      value.textContent = player[key] || 0;

      const buttons = document.createElement('div');
      buttons.className = 'live-counter-buttons';

      const plus = document.createElement('button');
      plus.type = 'button';
      plus.textContent = '+1';
      plus.addEventListener('click', () =>
        changeLivePoint(player.playerId, key, 1)
      );

      const minus = document.createElement('button');
      minus.type = 'button';
      minus.className = 'secondary';
      minus.textContent = '−1';
      minus.disabled = (player[key] || 0) <= 0;
      minus.addEventListener('click', () =>
        changeLivePoint(player.playerId, key, -1)
      );

      buttons.append(plus, minus);
      row.append(label, value, buttons);
      card.appendChild(row);
    });

    const stats = document.createElement('div');
    stats.className = 'live-muted';
    stats.textContent =
      `得点 ${player.goals || 0} ／ アシスト ${player.assists || 0}`;
    card.appendChild(stats);

    root.appendChild(card);
  });
}

async function changeLivePoint(playerId, key, amount) {
  const player = getLivePlayer(playerId);
  if (!player || !player.onPitch) return;

  player[key] = Math.max(0, (player[key] || 0) + amount);

  await saveState();
  renderLiveMatch();
}

function renderSubstitutionForm() {
  const root = $('live-substitution-form');
  const live = state.liveMatch;

  const outgoing = live.players.filter(player => player.onPitch);
  const incoming = live.players.filter(player =>
    player.status === '未出場' && !player.onPitch
  );

  if (!outgoing.length || !incoming.length) {
    root.textContent = '交代できる選手がいません。';
    return;
  }

  const outSelect = document.createElement('select');
  const inSelect = document.createElement('select');

  outgoing.forEach(player => {
    const option = document.createElement('option');
    option.value = player.playerId;
    option.textContent = livePlayerLabel(player);
    outSelect.appendChild(option);
  });

  incoming.forEach(player => {
    const option = document.createElement('option');
    option.value = player.playerId;
    option.textContent = livePlayerLabel(player);
    inSelect.appendChild(option);
  });

  const outRow = document.createElement('div');
  outRow.className = 'live-form-row';
  outRow.innerHTML = '<label>交代する選手（退く選手）</label>';
  outRow.appendChild(outSelect);

  const inRow = document.createElement('div');
  inRow.className = 'live-form-row';
  inRow.innerHTML = '<label>交代で入る選手</label>';
  inRow.appendChild(inSelect);

  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = '交代を記録する';
  button.addEventListener('click', () =>
    makeSubstitution(outSelect.value, inSelect.value)
  );

  root.append(outRow, inRow, button);
}

async function makeSubstitution(outId, inId) {
  const outgoing = getLivePlayer(outId);
  const incoming = getLivePlayer(inId);

  if (!outgoing || !incoming ||
      !outgoing.onPitch ||
      incoming.status !== '未出場' ||
      incoming.onPitch) {
    alert('交代する選手を確認してください。');
    return;
  }

  if (!confirm(
    `${outgoing.name} に代わって ${incoming.name} を出場させますか？`
  )) return;

  outgoing.onPitch = false;
  outgoing.substitutedOff = true;

  incoming.onPitch = true;
  incoming.status = '途中出場';

  state.liveMatch.substitutions.push({
    playerOutId: outgoing.playerId,
    playerOutName: outgoing.name,
    playerInId: incoming.playerId,
    playerInName: incoming.name,
    createdAt: new Date().toISOString()
  });

  state.liveMatch.log.push({
    type: 'substitution',
    text: `${outgoing.name} OUT ／ ${incoming.name} IN`,
    createdAt: new Date().toISOString()
  });

  await saveState();
  renderLiveMatch();
}

function addGoal() {
  const live = state.liveMatch;
  if (!live || document.getElementById('goal-picker')) return;
  const players = live.players.filter(p => p.onPitch).sort((a,b)=>a.jerseyNumber-b.jerseyNumber);
  if (!players.length) return;
  const dialog = document.createElement('dialog');
  dialog.id = 'goal-picker';
  dialog.style.cssText = 'width:min(90vw,400px);border:1px solid #ccc;border-radius:12px;padding:20px';
  dialog.innerHTML = '<form style="display:grid;gap:12px"><h3>得点記録</h3><label>得点者<select name="scorer" required></select></label><label>アシスト<select name="assist"></select></label><button type="submit">記録する</button><button type="button" class="secondary">キャンセル</button></form>';
  const form = dialog.querySelector('form'), scorerSelect = form.elements.scorer, assistSelect = form.elements.assist;
  scorerSelect.add(new Option('選手を選択',''));
  players.forEach(p=>scorerSelect.add(new Option(livePlayerLabel(p),p.playerId)));
  const refresh = () => { const old = assistSelect.value; assistSelect.replaceChildren(new Option('アシストなし','')); players.filter(p=>p.playerId!==scorerSelect.value).forEach(p=>assistSelect.add(new Option(livePlayerLabel(p),p.playerId))); if([...assistSelect.options].some(o=>o.value===old)) assistSelect.value=old; };
  scorerSelect.addEventListener('change',refresh); refresh();
  dialog.addEventListener('close',()=>dialog.remove(),{once:true});
  form.querySelector('button[type=button]').onclick=()=>dialog.close();
  form.onsubmit=async e=>{
    e.preventDefault();
    if(state.liveMatch!==live) {dialog.close();return;}
    const scorer=players.find(p=>p.playerId===scorerSelect.value && p.onPitch);
    const assister=players.find(p=>p.playerId===assistSelect.value && p.onPitch && p!==scorer);
    if(!scorer || (assistSelect.value && !assister)) return;
    const old=clone(live); const createdAt=new Date().toISOString();
    live.goalEvents.push({id:crypto.randomUUID(),scorerId:scorer.playerId,scorerName:scorer.name,assisterId:assister?.playerId||null,assisterName:assister?.name||'',ownGoal:false,createdAt});
    scorer.goals=(scorer.goals||0)+1; if(assister) assister.assists=(assister.assists||0)+1;
    live.log.push({type:'goal',text:`得点：${scorer.name}${assister?'（アシスト：'+assister.name+'）':''}`,createdAt});
    form.querySelectorAll('button,select').forEach(el=>el.disabled=true);
    try {await saveState(); dialog.close(); renderLiveMatch();} catch(e){state.liveMatch=old;dialog.close();renderLiveMatch();alert('得点の保存に失敗しました。');}
  };
  document.body.appendChild(dialog);dialog.showModal();
}

async function addOpponentGoal() {
  state.liveMatch.opponentGoals++;
  state.liveMatch.log.push({
    type: 'opponentGoal',
    text: '相手チームの得点',
    createdAt: new Date().toISOString()
  });

  await saveState();
  renderLiveMatch();
}

function renderLiveLog() {
  const root = $('live-event-log');
  const log = state.liveMatch.log || [];

  if (!log.length) {
    root.textContent = 'まだ記録はありません。';
    return;
  }

  root.innerHTML = '';

  [...log].reverse().forEach(item => {
    const row = document.createElement('div');
    row.className = 'live-log-item';
    row.textContent = item.text;
    root.appendChild(row);
  });
}

// ========================================
// 試合開始・終了
// ========================================

async function startMatch(matchId) {
  if (state.liveMatch) {
    alert('すでに試合中です。');
    renderLiveMatch();
    return;
  }

  const match = state.matches.find(item => item.id === matchId);
  if (!match) return;

  if (match.status !== 'メンバー登録済み') {
    alert('この試合は開始できません。');
    return;
  }

  if (!confirm(
    `${match.competition} ${match.stage}\n` +
    `対戦相手：${match.opponent}\n\n試合を開始しますか？`
  )) return;

  const players = [
    ...match.starters.map(player => ({
      ...clone(player),
      status: '出場',
      isStarter: true,
      onPitch: true,
      substitutedOff: false,
      attack: 0,
      defense: 0,
      mistakes: 0,
      goals: 0,
      assists: 0
    })),
    ...match.bench.map(player => ({
      ...clone(player),
      status: '未出場',
      isStarter: false,
      onPitch: false,
      substitutedOff: false,
      attack: 0,
      defense: 0,
      mistakes: 0,
      goals: 0,
      assists: 0
    }))
  ];

  state.liveMatch = {
    matchId: match.id,
    competition: match.competition,
    stage: match.stage,
    opponent: match.opponent,
    players,
    goalEvents: [],
    opponentGoals: 0,
    substitutions: [],
    log: [],
    startedAt: new Date().toISOString()
  };

  match.status = '試合中';

  await saveState();
  renderLiveMatch();
}

function requestFinalScore(live, initial) {
  return new Promise(resolve => {
    const dialog = document.createElement('dialog');
    dialog.id = 'finish-score-dialog';
    dialog.style.cssText = 'width:min(90vw,380px);max-height:85vh;overflow:auto;border:1px solid #ccc;border-radius:12px;padding:20px;box-sizing:border-box;background:white;color:#17251c';
    dialog.innerHTML = `<form style="display:grid;gap:14px">
      <h3>試合終了確認</h3>
      <div id="finish-score-info"></div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
        <label>自チーム<input name="own" type="number" inputmode="numeric" min="0" max="999" step="1" required style="width:100%;font-size:24px;text-align:center"></label>
        <label>相手チーム<input name="opponent" type="number" inputmode="numeric" min="0" max="999" step="1" required style="width:100%;font-size:24px;text-align:center"></label>
      </div>
      <strong id="finish-score-result" aria-live="polite"></strong>
      <small>選手個人の得点・アシスト記録は変更されません。</small>
      <button type="submit">試合終了・選手評価へ</button>
      <button type="button" id="finish-score-cancel">キャンセル</button>
    </form>`;
    const form = dialog.querySelector('form');
    const own = form.elements.namedItem('own');
    const opponent = form.elements.namedItem('opponent');
    own.value = initial.own;
    opponent.value = initial.opponent;
    dialog.querySelector('#finish-score-info').textContent = `${live.competition} ${live.stage} / 対戦相手：${live.opponent}`;
    const read = () => ({own: own.valueAsNumber, opponent: opponent.valueAsNumber});
    const update = () => {
      const v = read();
      dialog.querySelector('#finish-score-result').textContent = form.checkValidity() ?
        (v.own > v.opponent ? '勝利' : v.own < v.opponent ? '敗戦' : '引き分け') + (v.opponent === 0 ? '・無失点' : '') : '0〜999の整数を入力してください';
    };
    let result = null;
    dialog.addEventListener('close', () => { dialog.remove(); resolve(result); }, {once:true});
    form.addEventListener('input', update);
    form.addEventListener('submit', event => {
      event.preventDefault();
      if (!form.reportValidity()) return;
      result = read();
      dialog.close();
    });
    dialog.querySelector('#finish-score-cancel').addEventListener('click', () => dialog.close());
    document.body.appendChild(dialog);
    update();
    dialog.showModal();
  });
}

async function confirmFinishMatch() {
  const live = state.liveMatch;
  if (!live) return;

  if (document.getElementById('finish-score-dialog')) return;
  const score = await requestFinalScore(live, liveScore());
  if (!score || state.liveMatch !== live) return;

  const match = state.matches.find(item => item.id === live.matchId);
  if (!match) {
    alert('対象の試合が見つかりません。');
    return;
  }

  const previousMatch = clone(match);
  match.status = '試合終了・評価待ち';
  match.finishedAt = new Date().toISOString();
  match.score = {
    own: score.own,
    opponent: score.opponent
  };
  match.liveData = clone(live);
  match.ratingDraft = {};

  state.liveMatch = null;

  try {
    await saveState();
  } catch (error) {
    Object.keys(match).forEach(key => delete match[key]);
    Object.assign(match, previousMatch);
    state.liveMatch = live;
    alert('保存できませんでした。試合終了をやり直してください。');
    return;
  }

  renderLiveMatch();
  renderSavedMatches();
  renderRatingPanel(match);

  alert(
    `試合を終了しました。\n` +
    `スコア：${score.own} - ${score.opponent}\n\n` +
    '続けて選手評価を入力してください。'
  );
}

// ========================================
// 保存済み試合一覧
// ========================================

function renderSavedMatches() {
  const root = $('match-saved-list');
  root.innerHTML = '';

  const heading = document.createElement('h3');
  heading.textContent = '保存済みの試合';
  root.appendChild(heading);

  if (!state.matches.length) {
    const empty = document.createElement('p');
    empty.className = 'empty-state';
    empty.textContent = 'まだ試合が登録されていません。';
    root.appendChild(empty);
    return;
  }

  [...state.matches]
    .sort((a, b) =>
      new Date(b.createdAt || 0) - new Date(a.createdAt || 0)
    )
    .forEach(match => {
      const panel = document.createElement('div');
      panel.className = 'panel';

      const title = document.createElement('strong');
      title.textContent = `${match.competition}　${match.stage}`;

      const opponent = document.createElement('p');
      opponent.textContent = `対戦相手：${match.opponent}`;

      const members = document.createElement('p');
      members.textContent =
        `スタメン ${match.starters.length}人 ／ ベンチ ${match.bench.length}人`;

      const status = document.createElement('p');
      status.textContent = `状態：${match.status || 'メンバー登録済み'}`;

      panel.append(title, opponent, members, status);
      if (match.formation) {
        const info = document.createElement('p');
        info.textContent = `フォーメーション：${match.formation.name}`;
        panel.appendChild(info);
      }

      if (match.status === 'メンバー登録済み') {
        const start = document.createElement('button');
        start.type = 'button';
        start.textContent = '試合開始';
        start.addEventListener('click', () => startMatch(match.id));
        panel.appendChild(start);
      } else if (match.status === '試合終了・評価待ち') {
        const score = document.createElement('p');
        score.textContent =
          `試合結果：${match.score?.own ?? 0} - ${match.score?.opponent ?? 0}`;

        const ratingButton = document.createElement('button');
        ratingButton.type = 'button';
        ratingButton.className = 'primary wide';
        ratingButton.textContent = '選手評価を入力';
        ratingButton.addEventListener('click', () => openRating(match.id));

        panel.append(score, ratingButton);
      } else if (match.status === '試合終了') {
        const score = document.createElement('p');
        score.textContent =
          `試合結果：${match.score?.own ?? 0} - ${match.score?.opponent ?? 0}`;

        const detailButton = document.createElement('button');
        detailButton.type = 'button';
        detailButton.className = 'secondary wide';
        detailButton.textContent = '試合内容・選手評価を見る';
        detailButton.addEventListener('click', () =>
          openMatchDetail(match.id)
        );

        panel.append(score, detailButton);
      }

      root.appendChild(panel);
    });
}

async function saveMatch() {
  if (state.liveMatch) {
    alert('試合中は新しい試合を登録できません。');
    return;
  }

  const competition = $('match-competition').value;
  const stage = $('match-stage').value;
  const opponent = $('match-opponent').value.trim();
  const { starters, bench: rawBench } = getMatchSelections();
  const bench = rawBench.filter(Boolean);

  if (!opponent) {
    alert('対戦相手を入力してください。');
    return;
  }

  if (starters.length !== 11 || starters.some(id => !id)) {
    alert('スタメン11人をすべて選択してください。');
    return;
  }

  if (new Set([...starters, ...bench]).size !==
      starters.length + bench.length) {
    alert('同じ選手を重複して登録することはできません。');
    return;
  }

  const activeIds = new Set(getActivePlayers().map(player => player.id));

  if ([...starters, ...bench].some(id => !activeIds.has(id))) {
    alert('在籍中ではない選手が含まれています。選択し直してください。');
    refreshMatchSelects();
    return;
  }

  const makeSnapshot = id => {
    const player = state.players.find(item => item.id === id);
    return {
      playerId: player.id,
      name: player.name,
      jerseyNumber: player.jerseyNumber,
      position: player.position
    };
  };

  const match = {
    id: crypto.randomUUID(),
    competition,
    stage,
    opponent,
    formation: window.getMatchFormation?.() || null,
    starters: starters.map((id, formationSlot) => ({...makeSnapshot(id), formationSlot})),
    bench: bench.filter(Boolean).map(makeSnapshot),
    createdAt: new Date().toISOString(),
    status: 'メンバー登録済み'
  };

  const previousDraft = state.matchDraft;
  state.matches.push(match);

  state.matchDraft = {
    competition,
    stage,
    opponent: '',
    starters: [],
    bench: []
  };

  try {
    await saveState();

    $('match-opponent').value = '';
    renderStarterSlots();
    $('match-bench').innerHTML = '';
    window.restoreMatchFormation?.();
    renderSavedMatches();

    alert('試合情報を保存しました。');
  } catch (error) {
    state.matches = state.matches.filter(item => item.id !== match.id);
    state.matchDraft = previousDraft;
    alert('保存に失敗しました。もう一度お試しください。');
    console.error(error);
  }
}

function initMatchModule() {
  $('match-competition').addEventListener('change', () => {
    updateMatchStages();
    saveMatchDraft();
  });

  $('match-stage').addEventListener('change', saveMatchDraft);
  $('match-opponent').addEventListener('input', saveMatchDraft);

  $('match-add-bench').addEventListener('click', () => {
    addBenchSlot();
    saveMatchDraft();
  });

  $('match-save').addEventListener('click', saveMatch);

  restoreMatchDraft();
  renderSavedMatches();
}

// ========================================
// 個人成績・ランキング機能
// ========================================

function injectRankingUI() {
  let tabButton = document.querySelector('.tab[data-tab="ranking"]');
  let view = $('view-ranking');

  if (!view) {
    view = document.createElement('section');
    view.id = 'view-ranking';
    view.className = 'view';

    const existingView = document.querySelector('.view');
    if (existingView?.parentElement) {
      existingView.parentElement.appendChild(view);
    } else {
      document.body.appendChild(view);
    }
  }

  if (!tabButton) {
    const firstTab = document.querySelector('.tab');
    const tabContainer = firstTab?.parentElement;

    if (tabContainer) {
      tabButton = document.createElement('button');
      tabButton.type = 'button';
      tabButton.className = 'tab';
      tabButton.dataset.tab = 'ranking';
      tabButton.textContent = 'ランキング';
      tabContainer.appendChild(tabButton);
      tabButton.addEventListener('click', () => switchTab('ranking'));
    }
  }

  if (!$('ranking-style')) {
    const style = document.createElement('style');
    style.id = 'ranking-style';
    style.textContent = `
      #view-ranking {padding-bottom:24px}
      .ranking-wrap {padding:12px 0}
      .ranking-heading {
        font-size:19px;font-weight:800;margin:8px 0 14px;
      }
      .ranking-section {
        background:white;border:1px solid #e0e8e1;
        border-radius:12px;padding:12px;margin:12px 0;
      }
      .ranking-tabs {
        display:grid;grid-template-columns:repeat(3,1fr);
        gap:5px;background:#e7eee8;padding:5px;border-radius:10px;
        margin:12px 0;
      }
      .ranking-tabs button {
        background:transparent;color:#496052;padding:10px 3px;
        font-size:12px;
      }
      .ranking-tabs button.active {
        background:white;color:#14532d;font-weight:700;
      }
      .ranking-row {
        display:grid;grid-template-columns:32px 1fr auto;
        gap:8px;align-items:center;padding:11px 4px;
        border-bottom:1px solid #edf0ed;cursor:pointer;
      }
      .ranking-row:last-child {border-bottom:0}
      .ranking-rank {font-weight:800;text-align:center;color:#496052}
      .ranking-player-name {font-weight:700}
      .ranking-player-meta {font-size:11px;color:#718076;margin-top:3px}
      .ranking-value {font-weight:800;font-size:17px;text-align:right}
      .ranking-empty {
        text-align:center;padding:22px 8px;color:#718076;font-size:13px;
      }
      .player-detail-back {margin-bottom:12px}
      .player-detail-header {
        background:#173d2a;color:white;border-radius:14px;
        padding:17px;margin-bottom:12px;
      }
      .player-detail-name {font-size:21px;font-weight:800}
      .player-detail-meta {font-size:12px;opacity:.85;margin-top:5px}
      .player-stat-grid {
        display:grid;grid-template-columns:repeat(2,1fr);
        gap:8px;margin:12px 0;
      }
      .player-stat-box {
        background:#f0f5f1;border-radius:10px;padding:12px;
      }
      .player-stat-label {font-size:11px;color:#647568}
      .player-stat-value {font-size:21px;font-weight:800;margin-top:4px}
      .player-detail-match {
        border-bottom:1px solid #edf0ed;padding:11px 0;
      }
      .player-detail-match-title {font-weight:700;font-size:13px}
      .player-detail-match-meta {
        color:#718076;font-size:11px;margin-top:4px;
      }
      .player-detail-match-stats {
        font-size:12px;margin-top:6px;line-height:1.7;
      }
      .player-detail-competition {
        padding:10px 0;border-bottom:1px solid #edf0ed;
      }
      .player-detail-competition:last-child {border-bottom:0}
      .player-detail-competition strong {display:block;margin-bottom:5px}
      .ranking-filter-note {font-size:11px;color:#718076;margin:6px 0}
    `;
    document.head.appendChild(style);
  }

  if (!$('ranking-content')) {
    const content = document.createElement('div');
    content.id = 'ranking-content';
    content.className = 'ranking-wrap';
    view.appendChild(content);
  }
}

// 評価確定済みの試合だけを集計対象にする
function getConfirmedMatches() {
  return state.matches.filter(match =>
    match.status === '試合終了' &&
    Array.isArray(match.ratings) &&
    match.ratings.length > 0
  );
}

function createEmptyStats(playerId, name, jerseyNumber, position) {
  return {
    playerId,
    name,
    jerseyNumber,
    position,
    appearances: 0,
    ratedAppearances: 0,
    ratingTotal: 0,
    ratingCount: 0,
    ratingNoneCount: 0,
    goals: 0,
    assists: 0,
    attack: 0,
    defense: 0,
    mistakes: 0,
    matches: [],
    competitions: {}
  };
}

function addStatsValue(target, source) {
  target.appearances++;
  target.goals += Number(source.goals) || 0;
  target.assists += Number(source.assists) || 0;
  target.attack += Number(source.attack) || 0;
  target.defense += Number(source.defense) || 0;
  target.mistakes += Number(source.mistakes) || 0;
}

function getPlayerStatistics() {
  const result = new Map();
  const confirmedMatches = getConfirmedMatches();

  confirmedMatches.forEach(match => {
    const livePlayers = match.liveData?.players || [];
    const ratings = match.ratings || [];

    ratings.forEach(rating => {
      const playerId = rating.playerId;
      if (!playerId) return;

      const currentPlayer = state.players.find(player =>
        player.id === playerId
      );

      // 復元時に設定した日時より前の試合成績は除外
      if (currentPlayer?.statsStartAt) {
        const matchDate = match.finishedAt || match.createdAt || '';
        if (matchDate && matchDate <= currentPlayer.statsStartAt) return;
      }

      const livePlayer = livePlayers.find(player =>
        player.playerId === playerId
      );

      if (!livePlayer) return;

      let stats = result.get(playerId);

      if (!stats) {
        stats = createEmptyStats(
          playerId,
          rating.name || livePlayer.name,
          rating.jerseyNumber ?? livePlayer.jerseyNumber,
          rating.position || livePlayer.position
        );
        result.set(playerId, stats);
      }

      // 試合時点の情報を使う
      stats.name = rating.name || livePlayer.name || stats.name;
      stats.jerseyNumber =
        rating.jerseyNumber ?? livePlayer.jerseyNumber ?? stats.jerseyNumber;
      stats.position = rating.position || livePlayer.position || stats.position;

      addStatsValue(stats, livePlayer);
      const totalRating = savedRatingBreakdown(match, rating)?.total ?? null;

      if (rating.ratingNone || rating.rating === null ||
          rating.rating === undefined) {
        stats.ratingNoneCount++;
      } else {
        const numericRating = totalRating;
        if (Number.isFinite(numericRating)) {
          stats.ratingTotal += numericRating;
          stats.ratingCount++;
          stats.ratedAppearances++;
        }
      }

      const competitionName = match.competition || '大会未設定';

      if (!stats.competitions[competitionName]) {
        stats.competitions[competitionName] = createEmptyStats(
          playerId,
          stats.name,
          stats.jerseyNumber,
          stats.position
        );
      }

      const competitionStats = stats.competitions[competitionName];
      addStatsValue(competitionStats, livePlayer);

      if (rating.ratingNone || rating.rating === null ||
          rating.rating === undefined) {
        competitionStats.ratingNoneCount++;
      } else {
        const numericRating = totalRating;
        if (Number.isFinite(numericRating)) {
          competitionStats.ratingTotal += numericRating;
          competitionStats.ratingCount++;
          competitionStats.ratedAppearances++;
        }
      }

      stats.matches.push({
        matchId: match.id,
        date: match.finishedAt || match.createdAt || '',
        competition: match.competition || '大会未設定',
        stage: match.stage || '',
        opponent: match.opponent || '',
        score: match.score || { own: 0, opponent: 0 },
        status: rating.status || livePlayer.status || '',
        rating: totalRating,
        ratingNone: Boolean(rating.ratingNone),
        goals: Number(livePlayer.goals) || 0,
        assists: Number(livePlayer.assists) || 0,
        attack: Number(livePlayer.attack) || 0,
        defense: Number(livePlayer.defense) || 0,
        mistakes: Number(livePlayer.mistakes) || 0
      });
    });
  });

  result.forEach(stats => {
    stats.matches.sort((a, b) =>
      new Date(b.date || 0) - new Date(a.date || 0)
    );
  });

  return result;
}

function averageRating(stats) {
  if (!stats || stats.ratingCount === 0) return null;
  return stats.ratingTotal / stats.ratingCount;
}

function formatAverage(value) {
  return value === null ? '－' : value.toFixed(2);
}

function renderRanking() {
  const root = $('ranking-content');
  if (!root) return;

  root.innerHTML = '';

  const statsMap = getPlayerStatistics();
  const allStats = [...statsMap.values()];

  const heading = document.createElement('div');
  heading.className = 'ranking-heading';
  heading.textContent = '個人成績・ランキング';
  root.appendChild(heading);

  const note = document.createElement('p');
  note.className = 'ranking-filter-note';
  note.textContent =
    '試合後の選手評価を確定した試合のみ集計しています。評価なしの選手も出場記録・得点・アシストなどは集計されます。';
  root.appendChild(note);

  const rankingSection = document.createElement('div');
  rankingSection.className = 'ranking-section';

  const tabs = document.createElement('div');
  tabs.className = 'ranking-tabs';

  const list = document.createElement('div');
  list.id = 'ranking-list';

  const categories = [
    { key: 'average', label: '平均評価（10点満点）' },
    { key: 'goals', label: '得点' },
    { key: 'assists', label: 'アシスト' }
  ];

  let selectedCategory = 'average';

  function drawCategory() {
    tabs.querySelectorAll('button').forEach(button => {
      button.classList.toggle(
        'active',
        button.dataset.category === selectedCategory
      );
    });

    list.innerHTML = '';

    let sorted = [...allStats];

    if (selectedCategory === 'average') {
      sorted = sorted
        .filter(stats => stats.ratingCount > 0)
        .sort((a, b) =>
          averageRating(b) - averageRating(a) ||
          b.appearances - a.appearances ||
          a.jerseyNumber - b.jerseyNumber
        );
    } else if (selectedCategory === 'goals') {
      sorted = sorted.sort((a, b) =>
        b.goals - a.goals ||
        b.appearances - a.appearances ||
        a.jerseyNumber - b.jerseyNumber
      );
    } else {
      sorted = sorted.sort((a, b) =>
        b.assists - a.assists ||
        b.appearances - a.appearances ||
        a.jerseyNumber - b.jerseyNumber
      );
    }

    if (!sorted.length) {
      const empty = document.createElement('div');
      empty.className = 'ranking-empty';
      empty.textContent = '集計できる成績がありません。';
      list.appendChild(empty);
      return;
    }

    sorted.forEach((stats, index) => {
      const row = document.createElement('div');
      row.className = 'ranking-row';

      const rank = document.createElement('div');
      rank.className = 'ranking-rank';
      rank.textContent = `${index + 1}位`;

      const player = document.createElement('div');

      const name = document.createElement('div');
      name.className = 'ranking-player-name';
      name.textContent =
        `${stats.jerseyNumber}　${stats.name}`;

      const meta = document.createElement('div');
      meta.className = 'ranking-player-meta';
      meta.textContent =
        `${stats.position} ／ 出場 ${stats.appearances}試合`;

      player.append(name, meta);

      const value = document.createElement('div');
      value.className = 'ranking-value';

      if (selectedCategory === 'average') {
        value.textContent = formatAverage(averageRating(stats));
      } else if (selectedCategory === 'goals') {
        value.textContent = `${stats.goals}点`;
      } else {
        value.textContent = `${stats.assists}回`;
      }

      row.append(rank, player, value);
      row.addEventListener('click', () => openPlayerStatistics(stats.playerId));
      list.appendChild(row);
    });
  }

  categories.forEach(category => {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.category = category.key;
    button.textContent = category.label;
    button.addEventListener('click', () => {
      selectedCategory = category.key;
      drawCategory();
    });
    tabs.appendChild(button);
  });

  rankingSection.append(tabs, list);
  root.appendChild(rankingSection);

  drawCategory();

  const totalsSection = document.createElement('div');
  totalsSection.className = 'ranking-section';

  const totalsHeading = document.createElement('h3');
  totalsHeading.textContent = 'チーム全体の集計対象';
  totalsSection.appendChild(totalsHeading);

  const totalAppearances = allStats.reduce(
    (sum, stats) => sum + stats.appearances, 0
  );

  const totalGoals = allStats.reduce(
    (sum, stats) => sum + stats.goals, 0
  );

  const totalAssists = allStats.reduce(
    (sum, stats) => sum + stats.assists, 0
  );

  const summary = document.createElement('p');
  summary.textContent =
    `選手 ${allStats.length}人 ／ 延べ出場 ${totalAppearances}回 ／ ` +
    `得点 ${totalGoals} ／ アシスト ${totalAssists}`;

  totalsSection.appendChild(summary);
  root.appendChild(totalsSection);
}

function openPlayerStatistics(playerId) {
  const stats = getPlayerStatistics().get(playerId);

  if (!stats) {
    alert('この選手の集計データが見つかりません。');
    return;
  }

  renderPlayerStatistics(stats);
}

function createStatBox(label, value) {
  const box = document.createElement('div');
  box.className = 'player-stat-box';

  const title = document.createElement('div');
  title.className = 'player-stat-label';
  title.textContent = label;

  const number = document.createElement('div');
  number.className = 'player-stat-value';
  number.textContent = value;

  box.append(title, number);
  return box;
}

function renderPlayerStatistics(stats) {
  const root = $('ranking-content');
  root.innerHTML = '';

  const back = document.createElement('button');
  back.type = 'button';
  back.className = 'secondary wide player-detail-back';
  back.textContent = 'ランキングに戻る';
  back.addEventListener('click', renderRanking);
  root.appendChild(back);

  const header = document.createElement('div');
  header.className = 'player-detail-header';

  const name = document.createElement('div');
  name.className = 'player-detail-name';
  name.textContent = `${stats.jerseyNumber}　${stats.name}`;

  const meta = document.createElement('div');
  meta.className = 'player-detail-meta';
  meta.textContent = `${stats.position} ／ 個人成績`;

  header.append(name, meta);
  root.appendChild(header);

  const summary = document.createElement('div');
  summary.className = 'ranking-section';

  const summaryHeading = document.createElement('h3');
  summaryHeading.textContent = '通算成績';
  summary.appendChild(summaryHeading);

  const grid = document.createElement('div');
  grid.className = 'player-stat-grid';

  grid.append(
    createStatBox('出場試合', `${stats.appearances}試合`),
    createStatBox('平均評価', formatAverage(averageRating(stats))),
    createStatBox('評価あり', `${stats.ratingCount}試合`),
    createStatBox('評価なし', `${stats.ratingNoneCount}試合`),
    createStatBox('得点', `${stats.goals}点`),
    createStatBox('アシスト', `${stats.assists}回`),
    createStatBox('攻撃ポイント', `${stats.attack}`),
    createStatBox('守備ポイント', `${stats.defense}`),
    createStatBox('ミスポイント', `${stats.mistakes}`)
  );

  summary.appendChild(grid);
  root.appendChild(summary);

  const competitionSection = document.createElement('div');
  competitionSection.className = 'ranking-section';

  const competitionHeading = document.createElement('h3');
  competitionHeading.textContent = '大会別成績';
  competitionSection.appendChild(competitionHeading);

  const competitionNames = Object.keys(stats.competitions)
    .sort((a, b) => a.localeCompare(b, 'ja'));

  if (!competitionNames.length) {
    const empty = document.createElement('p');
    empty.className = 'ranking-empty';
    empty.textContent = '大会別成績はありません。';
    competitionSection.appendChild(empty);
  }

  competitionNames.forEach(competition => {
    const item = stats.competitions[competition];

    const block = document.createElement('div');
    block.className = 'player-detail-competition';

    const title = document.createElement('strong');
    title.textContent = competition;

    const detail = document.createElement('div');
    detail.className = 'player-detail-match-stats';
    detail.textContent =
      `出場 ${item.appearances}試合 ／ ` +
      `平均評価 ${formatAverage(averageRating(item))}\n` +
      `得点 ${item.goals} ／ アシスト ${item.assists}\n` +
      `攻撃 ${item.attack} ／ 守備 ${item.defense} ／ ミス ${item.mistakes}`;

    block.append(title, detail);
    competitionSection.appendChild(block);
  });

  root.appendChild(competitionSection);

  const matchSection = document.createElement('div');
  matchSection.className = 'ranking-section';

  const matchHeading = document.createElement('h3');
  matchHeading.textContent = '試合別成績';
  matchSection.appendChild(matchHeading);

  if (!stats.matches.length) {
    const empty = document.createElement('p');
    empty.className = 'ranking-empty';
    empty.textContent = '試合記録はありません。';
    matchSection.appendChild(empty);
  }

  stats.matches.forEach(item => {
    const block = document.createElement('div');
    block.className = 'player-detail-match';

    const title = document.createElement('div');
    title.className = 'player-detail-match-title';
    title.textContent =
      `${item.competition} ${item.stage} ／ ${item.opponent}`;

    const score = document.createElement('div');
    score.className = 'player-detail-match-meta';
    score.textContent =
      `${formatDate(item.date)}　${item.score.own ?? 0} - ${item.score.opponent ?? 0}`;

    const detail = document.createElement('div');
    detail.className = 'player-detail-match-stats';

    const ratingText = item.ratingNone
      ? '評価なし'
      : item.rating === null || item.rating === undefined
        ? '評価未登録'
        : `総合評価 ${item.rating.toFixed(1)} / 10`;

    detail.textContent =
      `${ratingText} ／ ${item.status}\n` +
      `得点 ${item.goals} ／ アシスト ${item.assists}\n` +
      `攻撃 ${item.attack} ／ 守備 ${item.defense} ／ ミス ${item.mistakes}`;

    block.append(title, score, detail);
    matchSection.appendChild(block);
  });

  root.appendChild(matchSection);

  const bottomBack = document.createElement('button');
  bottomBack.type = 'button';
  bottomBack.className = 'secondary wide';
  bottomBack.textContent = 'ランキングに戻る';
  bottomBack.addEventListener('click', renderRanking);
  root.appendChild(bottomBack);
}

function formatDate(value) {
  if (!value) return '日付未設定';

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '日付未設定';

  return `${date.getFullYear()}/${String(date.getMonth() + 1).padStart(2, '0')}/${String(date.getDate()).padStart(2, '0')}`;
}

// ========================================
// バックアップ
// ========================================

function exportBackup() {
  const payload = {
    app: 'player-rating-manager-new',
    backupVersion: 1,
    exportedAt: new Date().toISOString(),
    data: state
  };

  const blob = new Blob(
    [JSON.stringify(payload, null, 2)],
    { type: 'application/json' }
  );

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');

  link.href = url;
  link.download =
    `player-rating-backup-${new Date().toISOString().slice(0, 10)}.json`;

  link.click();
  URL.revokeObjectURL(url);
}

async function importBackup() {
  if (state.liveMatch) {
    alert('試合中はバックアップを復元できません。');
    return;
  }

  const file = $('import-file').files[0];

  if (!file) {
    alert('先にバックアップファイルを選択してください。');
    return;
  }

  if (!confirm(
    '現在の新アプリのデータを、選択したバックアップの内容に置き換えます。よろしいですか？'
  )) return;

  try {
    const parsed = JSON.parse(await file.text());

    if (
      parsed.app !== 'player-rating-manager-new' ||
      parsed.backupVersion !== 1 ||
      !parsed.data ||
      !Array.isArray(parsed.data.players) ||
      !Array.isArray(parsed.data.matches)
    ) {
      throw new Error('このアプリの有効なバックアップではありません。');
    }

    state = {
      ...state,
      ...parsed.data,
      players: parsed.data.players.map(normalizePlayer),
      matches: parsed.data.matches,
      formations: Array.isArray(parsed.data.formations)
        ? parsed.data.formations : [],
      lineupPatterns: Array.isArray(parsed.data.lineupPatterns)
        ? parsed.data.lineupPatterns : [],
      liveMatch: parsed.data.liveMatch || null,
      matchDraft: parsed.data.matchDraft || null,
      settings: {
        season: parsed.data.settings?.season || ''
      },
      schemaVersion: 4
    };

    await saveState();

    $('current-season').value = state.settings.season;
    renderPlayers('在籍中');
    restoreMatchDraft();
    renderSavedMatches();
    renderRanking();

    if (state.liveMatch) renderLiveMatch();

    alert('バックアップを復元しました。');
  } catch (error) {
    alert(`復元できませんでした。\n${error.message}`);
  }
}

// ========================================
// イベント登録
// ========================================

function bindEvents() {
  document.querySelectorAll('.tab').forEach(button => {
    button.addEventListener('click', () => {
      switchTab(button.dataset.tab);
    });
  });

  $('add-player-open').addEventListener('click', () => openPlayerForm());
  $('player-cancel').addEventListener('click', closePlayerForm);
  $('player-editor').addEventListener('submit', savePlayer);
  $('export-backup').addEventListener('click', exportBackup);
  $('import-backup').addEventListener('click', importBackup);
}

// ========================================
// アプリ初期化
// ========================================

async function init() {
  try {
    db = await openDB();

    const saved = await loadState();

    if (saved) {
      state = {
        ...state,
        ...saved,
        players: (saved.players || []).map(normalizePlayer),
        matches: saved.matches || [],
        formations: saved.formations || [],
        lineupPatterns: saved.lineupPatterns || [],
        liveMatch: saved.liveMatch || null,
        matchDraft: saved.matchDraft || null,
        settings: {
          season: saved.settings?.season || ''
        },
        schemaVersion: 4
      };
    }

    injectPlayerManagementUI();
    injectLiveMatchUI();
    injectPostMatchUI();
    injectRankingUI();

    bindEvents();
    renderPlayers('在籍中');
    if (typeof window.initFormationFeature === 'function') {
      window.initFormationFeature();
    }
    initMatchModule();

    renderRanking();

    if (state.liveMatch) {
      renderLiveMatch();
      switchTab('matches');
    } else {
      const pendingMatch = state.matches.find(match =>
        match.status === '試合終了・評価待ち'
      );

      if (pendingMatch) {
        switchTab('matches');
        renderRatingPanel(pendingMatch);
      }
    }

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('./sw.js')
        .catch(error => {
          console.warn('Service Worker registration failed:', error);
        });
    }
  } catch (error) {
    console.error(error);
    alert(
      'アプリの初期化に失敗しました。' +
      'ブラウザのIndexedDB利用設定を確認してください。'
    );
  }
}

document.addEventListener('DOMContentLoaded', init);



const DB_NAME = 'player-rating-manager-new-v1';

const DB_VERSION = 1;

const STORE = 'appState';

const KEY = 'main';

const POSITIONS = ['FW', 'MF', 'DF', 'GK'];



let db;

let state = {

  schemaVersion: 4,

  players: [],

  matches: [],

  formations: [],

  lineupPatterns: [],

  liveMatch: null,

  matchDraft: null,

  settings: { season: '' }

};



const $ = id => document.getElementById(id);



// ========================================

// 共通処理

// ========================================



function escapeHTML(value) {

  return String(value ?? '').replace(/[&<>"']/g, char => ({

    '&': '&amp;',

    '<': '&lt;',

    '>': '&gt;',

    '"': '&quot;',

    "'": '&#39;'

  })[char]);

}



function normalizePlayer(player, index) {

  return {

    ...player,

    status: ['在籍中', '退団・引退', '削除済み'].includes(player.status)

      ? player.status : '在籍中',

    departureSeason: player.departureSeason || '',

    deletedAt: player.deletedAt || null,

    sortOrder: Number.isFinite(player.sortOrder) ? player.sortOrder : index,

    statsStartAt: player.statsStartAt || null

  };

}



function clone(value) {

  return JSON.parse(JSON.stringify(value));

}



function makeButton(label, type, callback) {

  const button = document.createElement('button');

  button.type = 'button';

  button.className = `small ${type}`;

  button.textContent = label;

  button.addEventListener('click', callback);

  return button;

}



// ========================================

// IndexedDB

// ========================================



function openDB() {

  return new Promise((resolve, reject) => {

    const request = indexedDB.open(DB_NAME, DB_VERSION);



    request.onupgradeneeded = () => {

      const database = request.result;

      if (!database.objectStoreNames.contains(STORE)) {

        database.createObjectStore(STORE);

      }

    };



    request.onsuccess = () => resolve(request.result);

    request.onerror = () => reject(request.error);

  });

}



function loadState() {

  return new Promise((resolve, reject) => {

    const tx = db.transaction(STORE, 'readonly');

    const request = tx.objectStore(STORE).get(KEY);

    request.onsuccess = () => resolve(request.result || null);

    request.onerror = () => reject(request.error);

  });

}



function saveState() {

  const status = $('save-status');

  if (status) status.textContent = '保存中…';



  return new Promise((resolve, reject) => {

    const tx = db.transaction(STORE, 'readwrite');

    tx.objectStore(STORE).put(state, KEY);



    tx.oncomplete = () => {

      if (status) status.textContent = '保存済み';

      resolve();

    };



    tx.onerror = () => {

      if (status) status.textContent = '保存エラー';

      reject(tx.error);

    };



    tx.onabort = () => {

      if (status) status.textContent = '保存エラー';

      reject(tx.error);

    };

  });

}



// ========================================

// タブ切り替え

// ========================================



function switchTab(tab) {
  document.querySelectorAll('.tab').forEach(button => {
    button.classList.toggle('active', button.dataset.tab === tab);
  });

  document.querySelectorAll('.view').forEach(view => {
    view.classList.toggle('active', view.id === `view-${tab}`);
  });

  if (tab === 'matches') {
    window.refreshMatchFormation?.();
  }

  if (tab === 'ranking') {
    renderRanking();
  }

  if (tab === 'formation') {
    window.renderFormationManager?.();
  }
}

// ========================================

// 選手管理画面

// ========================================



function injectPlayerManagementUI() {

  const root = $('player-groups');



  if (!$('player-season-setting')) {

    const setting = document.createElement('div');

    setting.id = 'player-season-setting';

    setting.className = 'player-season-setting';

    setting.innerHTML = `

      <label for="current-season">現在のシーズン</label>

      <div class="season-input-row">

        <input id="current-season" type="text" maxlength="30"

          placeholder="例：1年目">

        <button id="save-season" type="button" class="secondary">保存</button>

      </div>

      <p class="season-help">

        退団・引退に変更した選手は、ここで設定したシーズンに分類されます。

      </p>

    `;

    root.before(setting);

  }



  $('current-season').value = state.settings.season || '';

  $('save-season').addEventListener('click', saveSeason);



  if (!$('player-status-tabs')) {

    const tabs = document.createElement('div');

    tabs.id = 'player-status-tabs';

    tabs.className = 'player-status-tabs';

    tabs.innerHTML = `

      <button type="button" data-status="在籍中" class="active">在籍中</button>

      <button type="button" data-status="退団・引退">退団・引退</button>

      <button type="button" data-status="削除済み">削除済み</button>

    `;

    root.before(tabs);



    tabs.querySelectorAll('button').forEach(button => {

      button.addEventListener('click', () => {

        tabs.querySelectorAll('button').forEach(item => {

          item.classList.toggle('active', item === button);

        });

        renderPlayers(button.dataset.status);

      });

    });

  }



  if (!$('player-management-style')) {

    const style = document.createElement('style');

    style.id = 'player-management-style';

    style.textContent = `

      .player-season-setting {

        background:white;border:1px solid #e0e8e1;

        border-radius:12px;padding:12px;margin:12px 0;

      }

      .player-season-setting label {margin:0 0 6px;font-size:13px}

      .season-input-row {display:flex;align-items:center;gap:8px}

      .season-input-row input {flex:1;min-width:0;margin:0}

      .season-help {font-size:11px;margin-top:7px}

      .player-status-tabs {

        display:grid;grid-template-columns:repeat(3,1fr);

        gap:5px;margin:14px 0;background:#e3eae4;

        padding:5px;border-radius:11px;

      }

      .player-status-tabs button {

        padding:10px 3px;background:transparent;

        color:#496052;font-size:12px;

      }

      .player-status-tabs button.active {

        background:white;color:#14532d;

        box-shadow:0 1px 4px #00000012;

      }

      .player-row .row-actions {display:flex;flex-wrap:wrap;gap:5px}

      .season-heading {

        padding:12px 14px;background:#eaf1eb;color:#1d4d2b;

        font-weight:700;margin-top:12px;border-radius:10px;

      }

      .player-empty {

        text-align:center;padding:24px 10px;color:#718076;

        background:white;border-radius:12px;margin:12px 0;font-size:13px;

      }

      @media(max-width:430px) {

        .player-row {flex-wrap:wrap}

        .player-row .player-main {min-width:90px}

        .player-row .row-actions {width:100%;padding-left:40px}

        .player-row .row-actions button {

          flex:1;min-width:0;padding:8px 5px;font-size:11px;

        }

      }

    `;

    document.head.appendChild(style);

  }

}



async function saveSeason() {

  const season = $('current-season').value.trim();

  if (!season) {

    alert('シーズンを入力してください。');

    return;

  }

  state.settings.season = season;

  await saveState();

  alert(`現在のシーズンを「${season}」に設定しました。`);

}



function currentStatus() {

  return $('player-status-tabs')

    ?.querySelector('button.active')?.dataset.status || '在籍中';

}



function renderPlayers(status = currentStatus()) {

  const root = $('player-groups');

  root.innerHTML = '';

  $('empty-players').classList.add('hidden');



  const players = state.players.filter(player => player.status === status);



  if (!players.length) {

    const message = document.createElement('div');

    message.className = 'player-empty';

    message.textContent = status === '在籍中'

      ? '在籍中の選手がいません。'

      : status === '退団・引退'

        ? '退団・引退した選手はいません。'

        : '削除済みの選手はいません。';

    root.appendChild(message);

    return;

  }



  if (status === '在籍中') {

    POSITIONS.forEach(position => {

      const groupPlayers = players

        .filter(player => player.position === position)

        .sort((a, b) => a.jerseyNumber - b.jerseyNumber);



      if (!groupPlayers.length) return;



      const group = document.createElement('section');

      group.className = 'player-group';



      const heading = document.createElement('button');

      heading.className = 'group-title';

      heading.type = 'button';

      heading.innerHTML =

        `<span>${position}</span><span>${groupPlayers.length}人　⌄</span>`;



      const list = document.createElement('div');

      heading.addEventListener('click', () => list.classList.toggle('hidden'));



      groupPlayers.forEach(player => {

        list.appendChild(createPlayerRow(player, status));

      });



      group.append(heading, list);

      root.appendChild(group);

    });

  } else if (status === '退団・引退') {

    const seasons = [

      ...new Set(players.map(player =>

        player.departureSeason || 'シーズン未設定'

      ))

    ].sort((a, b) => b.localeCompare(a, 'ja', { numeric: true }));



    seasons.forEach(season => {

      const heading = document.createElement('div');

      heading.className = 'season-heading';

      heading.textContent = season;

      root.appendChild(heading);



      players

        .filter(player =>

          (player.departureSeason || 'シーズン未設定') === season

        )

        .sort((a, b) => a.jerseyNumber - b.jerseyNumber)

        .forEach(player => root.appendChild(createPlayerRow(player, status)));

    });

  } else {

    players

      .sort((a, b) => new Date(b.deletedAt || 0) - new Date(a.deletedAt || 0))

      .forEach(player => root.appendChild(createPlayerRow(player, status)));

  }

}



function createPlayerRow(player, status) {

  const row = document.createElement('div');

  row.className = 'player-row';



  const number = document.createElement('span');

  number.className = 'number';

  number.textContent = player.jerseyNumber;



  const main = document.createElement('div');

  main.className = 'player-main';



  const name = document.createElement('div');

  name.className = 'player-name';

  name.textContent = player.name;



  const meta = document.createElement('div');

  meta.className = 'player-meta';

  meta.textContent = `${player.position} ・ ${status}`;

  main.append(name, meta);



  const actions = document.createElement('div');

  actions.className = 'row-actions';



  if (status === '在籍中') {

    actions.append(

      makeButton('編集', 'edit', () => openPlayerForm(player)),

      makeButton('退団・引退', 'delete', () => retirePlayer(player.id)),

      makeButton('削除', 'delete', () => moveToDeleted(player.id))

    );

  } else if (status === '退団・引退') {

    actions.append(

      makeButton('編集', 'edit', () => openPlayerForm(player)),

      makeButton('在籍に戻す', 'edit', () => reactivatePlayer(player.id)),

      makeButton('削除', 'delete', () => moveToDeleted(player.id))

    );

  } else {

    actions.append(

      makeButton('復元', 'edit', () => restorePlayer(player.id)),

      makeButton('完全削除', 'delete', () =>

        permanentlyDeletePlayer(player.id)

      )

    );

  }



  row.append(number, main, actions);

  return row;

}



// ========================================

// 選手の追加・編集

// ========================================



function openPlayerForm(player = null) {

  $('player-form').classList.remove('hidden');

  $('player-form-title').textContent = player ? '選手を編集' : '選手を追加';

  $('player-id').value = player?.id || '';

  $('player-name').value = player?.name || '';

  $('player-number').value = player?.jerseyNumber || '';

  $('player-position').value = player?.position || 'FW';

  $('player-name').focus();

}



function closePlayerForm() {

  $('player-form').classList.add('hidden');

  $('player-editor').reset();

  $('player-id').value = '';

}



async function savePlayer(event) {

  event.preventDefault();



  const id = $('player-id').value;

  const name = $('player-name').value.trim();

  const jerseyNumber = Number($('player-number').value);

  const position = $('player-position').value;



  if (!name) {

    alert('選手名を入力してください。');

    return;

  }



  if (!Number.isInteger(jerseyNumber) ||

      jerseyNumber < 1 || jerseyNumber > 99) {

    alert('背番号は1〜99の整数で入力してください。');

    return;

  }



  const duplicate = state.players.find(player =>

    player.status === '在籍中' &&

    player.jerseyNumber === jerseyNumber &&

    player.id !== id

  );



  if (duplicate) {

    alert(`背番号${jerseyNumber}は「${duplicate.name}」が使用しています。`);

    return;

  }



  if (id) {

    const player = state.players.find(item => item.id === id);

    if (!player) return;

    player.name = name;

    player.jerseyNumber = jerseyNumber;

    player.position = position;

  } else {

    state.players.push({

      id: crypto.randomUUID(),

      name,

      jerseyNumber,

      position,

      status: '在籍中',

      departureSeason: '',

      deletedAt: null,

      sortOrder: 0,

      createdAt: new Date().toISOString(),

      statsStartAt: null

    });

  }



  await saveState();

  closePlayerForm();

  renderPlayers(currentStatus());

}



// ========================================

// 退団・引退・削除・復元

// ========================================



async function retirePlayer(id) {

  const player = state.players.find(item => item.id === id);

  if (!player) return;



  let season = state.settings.season || '';



  if (!season) {

    season = prompt('退団・引退したシーズンを入力してください。\n例：1年目');

    if (season === null) return;

    season = season.trim();



    if (!season) {

      alert('シーズンを入力してください。');

      return;

    }



    state.settings.season = season;

    $('current-season').value = season;

  }



  if (!confirm(

    `「${player.name}」を退団・引退扱いにしますか？\n` +

    `退団シーズン：${season}\n過去の試合記録と成績は保持されます。`

  )) return;



  player.status = '退団・引退';

  player.departureSeason = season;

  await saveState();

  renderPlayers('在籍中');

}



async function reactivatePlayer(id) {

  const player = state.players.find(item => item.id === id);

  if (!player) return;



  if (!confirm(`「${player.name}」を在籍中に戻しますか？`)) return;



  const duplicate = state.players.find(item =>

    item.status === '在籍中' &&

    item.jerseyNumber === player.jerseyNumber &&

    item.id !== player.id

  );



  if (duplicate) {

    const input = prompt(

      `背番号${player.jerseyNumber}は「${duplicate.name}」が使用中です。\n` +

      '新しい背番号を入力してください。'

    );

    if (input === null) return;



    const number = Number(input);

    if (!Number.isInteger(number) || number < 1 || number > 99) {

      alert('背番号は1〜99の整数で入力してください。');

      return;

    }



    const conflict = state.players.find(item =>

      item.status === '在籍中' &&

      item.jerseyNumber === number &&

      item.id !== player.id

    );



    if (conflict) {

      alert(`背番号${number}も使用されています。`);

      return;

    }



    player.jerseyNumber = number;

  }



  player.status = '在籍中';

  player.departureSeason = '';

  await saveState();

  renderPlayers('退団・引退');

}



async function moveToDeleted(id) {

  const player = state.players.find(item => item.id === id);

  if (!player) return;



  if (!confirm(

    `「${player.name}」を削除済みに移動しますか？\n` +

    'この操作では過去の試合記録は削除されません。'

  )) return;



  player.status = '削除済み';

  player.deletedAt = new Date().toISOString();

  await saveState();

  renderPlayers(currentStatus());

}



async function restorePlayer(id) {

  const player = state.players.find(item => item.id === id);

  if (!player) return;



  const duplicate = state.players.find(item =>

    item.status === '在籍中' &&

    item.jerseyNumber === player.jerseyNumber

  );



  let newNumber = player.jerseyNumber;



  if (duplicate) {

    const input = prompt(

      `背番号${player.jerseyNumber}は「${duplicate.name}」が使用中です。\n` +

      '新しい背番号を入力してください。'

    );

    if (input === null) return;



    newNumber = Number(input);

    if (!Number.isInteger(newNumber) || newNumber < 1 || newNumber > 99) {

      alert('背番号は1〜99の整数で入力してください。');

      return;

    }



    if (state.players.some(item =>

      item.status === '在籍中' && item.jerseyNumber === newNumber

    )) {

      alert(`背番号${newNumber}も使用されています。`);

      return;

    }

  }



  if (!confirm(

    `「${player.name}」を復元しますか？\n` +

    '復元前の試合成績は、復元後の個人成績集計には含めません。'

  )) return;



  player.status = '在籍中';

  player.jerseyNumber = newNumber;

  player.deletedAt = null;

  player.departureSeason = '';

  player.statsStartAt = new Date().toISOString();



  await saveState();

  renderPlayers('削除済み');

}



// ========================================

// 完全削除時の履歴整理

// ========================================



function removePlayerReferences(value, playerId) {

  const referenceKeys = [

    'playerId', 'scorerId', 'assisterId',

    'playerOutId', 'playerInId',

    'outgoingPlayerId', 'incomingPlayerId'

  ];



  if (Array.isArray(value)) {

    return value

      .filter(item => {

        if (!item || typeof item !== 'object') return true;



        if (item.id === playerId &&

            ('name' in item || 'jerseyNumber' in item)) return false;



        return !referenceKeys.some(key => item[key] === playerId);

      })

      .map(item => removePlayerReferences(item, playerId));

  }



  if (value && typeof value === 'object') {

    const result = {};

    Object.entries(value).forEach(([key, item]) => {

      if (referenceKeys.includes(key) && item === playerId) return;

      result[key] = removePlayerReferences(item, playerId);

    });

    return result;

  }



  return value;

}



async function permanentlyDeletePlayer(id) {

  const player = state.players.find(item => item.id === id);

  if (!player) return;



  if (!confirm(

    `「${player.name}」を完全に削除しますか？\n\n` +

    '・選手情報を完全に削除します。\n' +

    '・過去の試合履歴からも、この選手に関する記録を削除します。\n' +

    '・試合自体と他の選手の記録は残ります。\n\n' +

    'この操作は取り消せません。'

  )) return;



  state.matches = removePlayerReferences(state.matches, id);

  state.formations = removePlayerReferences(state.formations, id);

  state.lineupPatterns = removePlayerReferences(state.lineupPatterns, id);



  if (state.liveMatch) {

    state.liveMatch = removePlayerReferences(state.liveMatch, id);

  }



  state.players = state.players.filter(item => item.id !== id);

  await saveState();

  renderPlayers('削除済み');

  alert('選手情報を完全に削除しました。');

}

// ========================================
// 試合登録機能
// ========================================

function getMatchStages(competition) {
  if (['N1リーグ', 'N2リーグ', 'Sリーグ', 'Fリーグ'].includes(competition)) {
    return Array.from({ length: 52 }, (_, i) => `${i + 1}節`);
  }

  if (competition === 'ジャパン杯') {
    return ['1回戦', '2回戦', '準々決勝', '準決勝', '決勝'];
  }

  if (competition === 'アジアCT') {
    return ['リーグ戦 第1戦', 'リーグ戦 第2戦', 'リーグ戦 第3戦', '決勝'];
  }

  if (competition === 'ワールドCC') {
    return ['準々決勝', '準決勝', '決勝'];
  }

  return [];
}

function getActivePlayers() {
  return state.players
    .filter(player => player.status === '在籍中')
    .sort((a, b) => {
      const order = POSITIONS.indexOf(a.position) - POSITIONS.indexOf(b.position);
      return order || a.jerseyNumber - b.jerseyNumber;
    });
}

function createPlayerSelect(selectedId = '', excludedIds = [], preferred = '') {
  const select = document.createElement('select');
  select.className = 'match-player-select';

  const empty = document.createElement('option');
  empty.value = '';
  empty.textContent = '選手を選択';
  select.appendChild(empty);

  getActivePlayers().sort((a,b) => Number(b.position === preferred) - Number(a.position === preferred)).forEach(player => {
    if (excludedIds.includes(player.id) && player.id !== selectedId) return;

    const option = document.createElement('option');
    option.value = player.id;
    option.textContent =
      `${player.position}　${player.jerseyNumber}　${player.name}`;
    select.appendChild(option);
  });

  select.value = selectedId;
  return select;
}

function getMatchSelections() {
  const starters = [
    ...$('match-starters').querySelectorAll('select')
  ].map(select => select.value);

  const bench = [
    ...$('match-bench').querySelectorAll('select')
  ].map(select => select.value);

  return { starters, bench };
}

function refreshMatchSelects() {
  const { starters, bench } = getMatchSelections();
  const selectedIds = [...starters, ...bench].filter(Boolean);

  $('match-starters').querySelectorAll('select').forEach((oldSelect, index) => {
    const select = createPlayerSelect(starters[index], selectedIds, window.matchSlotPosition?.(index));
    select.addEventListener('change', onMatchPlayerChange);
    oldSelect.replaceWith(select);
  });

  $('match-bench').querySelectorAll('select').forEach((oldSelect, index) => {
    const select = createPlayerSelect(bench[index], selectedIds);
    select.addEventListener('change', onMatchPlayerChange);
    oldSelect.replaceWith(select);
  });
}

function onMatchPlayerChange() {
  refreshMatchSelects();
  saveMatchDraft();
  window.refreshMatchFormation?.();
}

function renderStarterSlots() {
  const root = $('match-starters');
  root.innerHTML = '';

  for (let i = 0; i < 11; i++) {
    const row = document.createElement('label');
    row.className = 'match-player-row';
    row.appendChild(document.createTextNode(`スタメン ${i + 1}`));

    const select = createPlayerSelect();
    select.addEventListener('change', onMatchPlayerChange);
    row.appendChild(select);
    root.appendChild(row);
  }
}

function addBenchSlot(selectedId = '') {
  const root = $('match-bench');

  if (root.querySelectorAll('select').length >= 7) {
    alert('ベンチは最大7人までです。');
    return;
  }

  const row = document.createElement('div');
  row.className = 'match-player-row match-bench-row';

  const select = createPlayerSelect(selectedId);
  select.addEventListener('change', onMatchPlayerChange);

  const remove = document.createElement('button');
  remove.type = 'button';
  remove.className = 'small delete';
  remove.textContent = '削除';

  remove.addEventListener('click', () => {
    row.remove();
    refreshMatchSelects();
    saveMatchDraft();
  });

  row.append(select, remove);
  root.appendChild(row);
}

function updateMatchStages(selectedStage = '') {
  const competition = $('match-competition').value;
  const stageSelect = $('match-stage');
  stageSelect.innerHTML = '';

  getMatchStages(competition).forEach(stage => {
    const option = document.createElement('option');
    option.value = stage;
    option.textContent = stage;
    stageSelect.appendChild(option);
  });

  if (selectedStage && getMatchStages(competition).includes(selectedStage)) {
    stageSelect.value = selectedStage;
  }
}

function saveMatchDraft() {
  if (state.liveMatch) return;

  const { starters, bench } = getMatchSelections();

  state.matchDraft = {
    competition: $('match-competition').value,
    stage: $('match-stage').value,
    opponent: $('match-opponent').value,
    starters,
    bench,
    formation: window.getMatchFormation?.() || state.matchDraft?.formation || null
  };

  saveState().catch(error => {
    console.error('試合入力の保存に失敗しました:', error);
  });
}

function restoreMatchDraft() {
  const draft = state.matchDraft || {};

  $('match-competition').value = draft.competition || 'N1リーグ';
  updateMatchStages(draft.stage || '');
  $('match-opponent').value = draft.opponent || '';

  renderStarterSlots();

  const starters = Array.isArray(draft.starters) ? draft.starters : [];
  const bench = Array.isArray(draft.bench) ? draft.bench : [];

  const starterSelects = [...$('match-starters').querySelectorAll('select')];
  starterSelects.forEach((select, index) => {
    select.value = starters[index] || '';
  });

  $('match-bench').innerHTML = '';
  bench.slice(0, 7).forEach(playerId => addBenchSlot(playerId));
  refreshMatchSelects();
  window.restoreMatchFormation?.();
}

// ========================================
// 試合中入力画面
// ========================================

function injectLiveMatchUI() {
  if ($('live-match-panel')) return;

  const style = document.createElement('style');
  style.id = 'live-match-style';
  style.textContent = `
    .live-match-panel {padding:12px 0}
    .live-score {
      background:#173d2a;color:white;border-radius:14px;
      padding:18px;text-align:center;margin-bottom:14px;
    }
    .live-score-title {font-size:13px;opacity:.85}
    .live-score-number {font-size:32px;font-weight:800;margin:7px 0}
    .live-section {
      background:white;border:1px solid #e0e8e1;
      border-radius:12px;padding:12px;margin:12px 0;
    }
    .live-player {
      border:1px solid #e2e8e3;border-radius:10px;
      padding:10px;margin:8px 0;
    }
    .live-player.off-pitch {opacity:.55;background:#f2f4f2}
    .live-player-name {font-weight:700;margin-bottom:8px}
    .live-player-status {font-size:11px;color:#718076;margin-left:5px}
    .live-counter-row {
      display:grid;grid-template-columns:1fr auto auto;
      gap:8px;align-items:center;margin:7px 0;
    }
    .live-counter-buttons {display:flex;gap:5px}
    .live-counter-buttons button {min-width:42px;padding:8px 10px}
    .live-counter-value {font-weight:700;min-width:20px;text-align:center}
    .live-action-buttons {display:flex;gap:7px;flex-wrap:wrap}
    .live-action-buttons button {flex:1;min-width:100px}
    .live-log-item {
      font-size:12px;padding:7px 0;border-bottom:1px solid #edf0ed;
    }
    .live-form-row {margin:8px 0}
    .live-form-row label {display:block;font-size:12px;margin-bottom:4px}
    .live-form-row select {width:100%}
    .live-substitution {
      border:1px solid #e1e8e2;border-radius:9px;
      padding:9px;margin:7px 0;font-size:12px;
    }
    .live-danger {background:#a83232;color:white}
    .live-muted {color:#718076;font-size:12px}
  `;
  document.head.appendChild(style);

  const panel = document.createElement('div');
  panel.id = 'live-match-panel';
  panel.className = 'live-match-panel hidden';

  $('match-module').prepend(panel);
}

// ========================================
// 試合後評価画面
// ========================================

function injectPostMatchUI() {
  if ($('post-match-panel')) return;

  const style = document.createElement('style');
  style.id = 'post-match-style';
  style.textContent = `
    .post-match-panel {padding:12px 0}
    .post-match-header {
      background:#173d2a;color:white;border-radius:14px;
      padding:16px;text-align:center;margin-bottom:14px;
    }
    .post-match-score {font-size:30px;font-weight:800;margin:8px 0}
    .post-match-section {
      background:white;border:1px solid #e0e8e1;
      border-radius:12px;padding:12px;margin:12px 0;
    }
    .rating-position-title {
      background:#eaf1eb;color:#1d4d2b;
      font-weight:700;padding:10px 12px;
      border-radius:9px;margin:14px 0 8px;
    }
    .rating-player {
      background:white;border:1px solid #e0e8e1;
      border-radius:10px;padding:12px;margin:8px 0;
    }
    .rating-player-name {font-weight:700}
    .rating-player-info {
      font-size:12px;color:#718076;margin:4px 0 10px;
    }
    .rating-buttons {
      display:grid;grid-template-columns:repeat(6,1fr);
      gap:5px;
    }
    .rating-buttons button {
      padding:10px 2px;font-size:13px;min-width:0;
    }
    .rating-buttons button.selected {
      background:#14532d;color:white;
      outline:2px solid #14532d;
    }
    .rating-progress {
      font-size:13px;color:#496052;margin:8px 0;
    }
    .rating-confirm {
      width:100%;margin-top:12px;
    }
    .rating-confirm:disabled {opacity:.45}
    .match-detail-row {
      padding:8px 0;border-bottom:1px solid #edf0ed;
      font-size:13px;
    }
    .match-detail-muted {font-size:12px;color:#718076}
    .match-detail-player {
      display:flex;justify-content:space-between;
      gap:8px;padding:8px 0;border-bottom:1px solid #edf0ed;
      font-size:13px;
    }
    .match-detail-player span:last-child {
      text-align:right;font-weight:700;
    }
  `;
  document.head.appendChild(style);

  const panel = document.createElement('div');
  panel.id = 'post-match-panel';
  panel.className = 'post-match-panel hidden';

  $('match-module').insertBefore(panel, $('match-saved-list'));
}

// 10点満点の評価。過去の主観評価は変更せず、表示時に再計算する。
const RATING_WEIGHTS = {
  FW: [1.5, 1, .20, .15, .5, .10],
  MF: [1.1, 1.2, .25, .35, .5, .25],
  DF: [.7, .7, .15, .55, .5, .8],
  GK: [.2, .3, .10, .5, .6, 1.2]
};
function calculateRating(match, player, subjective) {
  if (!player || !RATING_WEIGHTS[player.position]) return null;
  const [g,a,at,d,m,c] = RATING_WEIGHTS[player.position];
  const count = key => Math.max(0, Number(player[key]) || 0);
  const cleanSheet = match.score?.opponent === 0 ? c : 0;
  const automatic = Math.min(10, Math.max(1, 5 + count('goals')*g +
    count('assists')*a + count('attack')*at + count('defense')*d -
    count('mistakes')*m + cleanSheet));
  const valid = Number.isInteger(subjective) && subjective >= 1 && subjective <= 5;
  return { automatic, cleanSheet, subjective: valid ? subjective : null,
    total: valid ? Math.round((automatic*.7 + subjective*2*.3)*10)/10 : null };
}
function savedRatingBreakdown(match, rating) {
  if (rating.ratingNone || rating.rating == null) return null;
  if (rating.ratingBreakdown?.total != null) return rating.ratingBreakdown;
  const player = match.liveData?.players?.find(p => p.playerId === rating.playerId);
  return calculateRating(match, player && {...player, position: rating.position || player.position}, Number(rating.rating));
}

function getAppearedPlayers(match) {
  const players = match.liveData?.players || [];

  return players
    .filter(player => player.status === '出場' ||
                      player.status === '途中出場')
    .sort((a, b) => {
      const positionOrder =
        POSITIONS.indexOf(a.position) - POSITIONS.indexOf(b.position);

      if (positionOrder !== 0) return positionOrder;

      const aSub = a.status === '途中出場' ? 1 : 0;
      const bSub = b.status === '途中出場' ? 1 : 0;

      return aSub - bSub ||
        a.jerseyNumber - b.jerseyNumber;
    });
}

function openRating(matchId) {
  const match = state.matches.find(item => item.id === matchId);
  if (!match) return;

  renderRatingPanel(match);
  $('post-match-panel').scrollIntoView({
    behavior: 'smooth',
    block: 'start'
  });
}

function renderRatingPanel(match) {
  const panel = $('post-match-panel');
  panel.classList.remove('hidden');
  panel.innerHTML = '';

  const players = getAppearedPlayers(match);

  if (!match.ratingDraft) {
    match.ratingDraft = {};
  }

  const score = match.score || { own: 0, opponent: 0 };

  const header = document.createElement('div');
  header.className = 'post-match-header';
  header.innerHTML = `
    <div>${escapeHTML(match.competition)}　${escapeHTML(match.stage)}</div>
    <div>対戦相手：${escapeHTML(match.opponent)}</div>
    <div class="post-match-score">
      ${score.own ?? 0} - ${score.opponent ?? 0}
    </div>
    <div>試合後の選手評価</div>
  `;
  panel.appendChild(header);

  const section = document.createElement('div');
  section.className = 'post-match-section';

  const heading = document.createElement('h3');
  heading.textContent = '選手評価';
  section.appendChild(heading);

  const description = document.createElement('p');
  description.className = 'match-detail-muted';
  description.textContent =
    '主観評価を1〜5で入力してください。総合評価は自動70％・主観30％の10点満点です。評価なしも選択できます。';
  section.appendChild(description);

  const ratedCount = players.filter(player =>
    Object.prototype.hasOwnProperty.call(
      match.ratingDraft, player.playerId
    )
  ).length;

  const progress = document.createElement('p');
  progress.className = 'rating-progress';
  progress.textContent = `評価済み：${ratedCount} / ${players.length}人`;
  section.appendChild(progress);

  POSITIONS.forEach(position => {
    const positionPlayers = players.filter(player =>
      player.position === position
    );

    if (!positionPlayers.length) return;

    const title = document.createElement('div');
    title.className = 'rating-position-title';
    title.textContent = `${position}（${positionPlayers.length}人）`;
    section.appendChild(title);

    positionPlayers.forEach(player => {
      const card = document.createElement('div');
      card.className = 'rating-player';

      const name = document.createElement('div');
      name.className = 'rating-player-name';
      name.textContent =
        `${player.jerseyNumber}　${player.name}`;

      const info = document.createElement('div');
      info.className = 'rating-player-info';
      info.textContent =
        `${player.status} ／ 得点 ${player.goals || 0} ／ ` +
        `アシスト ${player.assists || 0}`;

      const buttons = document.createElement('div');
      buttons.className = 'rating-buttons';

      const current = match.ratingDraft[player.playerId];

      for (let rating = 1; rating <= 5; rating++) {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = rating;
        button.className =
          current === rating ? 'selected' : 'secondary';

        button.addEventListener('click', () => {
          match.ratingDraft[player.playerId] = rating;
          saveState().then(() => renderRatingPanel(match));
        });

        buttons.appendChild(button);
      }

      const noneButton = document.createElement('button');
      noneButton.type = 'button';
      noneButton.textContent = '評価なし';
      noneButton.className =
        current === 'none' ? 'selected' : 'secondary';

      noneButton.addEventListener('click', () => {
        match.ratingDraft[player.playerId] = 'none';
        saveState().then(() => renderRatingPanel(match));
      });

      buttons.appendChild(noneButton);
      const preview = document.createElement('div');
      preview.className = 'rating-player-info';
      const breakdown = calculateRating(match, player, current);
      if (breakdown) {
        preview.textContent = `自動 ${breakdown.automatic.toFixed(2)} ／ 無失点加算 +${breakdown.cleanSheet.toFixed(2)} ／ 総合 ${current === 'none' ? '評価なし' : breakdown.total == null ? '未入力' : breakdown.total.toFixed(1)}`;
      }
      card.append(name, info, buttons, preview);
      section.appendChild(card);
    });
  });

  const confirmButton = document.createElement('button');
  confirmButton.type = 'button';
  confirmButton.className = 'primary rating-confirm';
  confirmButton.textContent = '評価を確定する';

  const allRated = players.length > 0 &&
    players.every(player =>
      Object.prototype.hasOwnProperty.call(
        match.ratingDraft, player.playerId
      )
    );

  confirmButton.disabled = !allRated;
  confirmButton.addEventListener('click', () =>
    confirmPlayerRatings(match.id)
  );

  section.appendChild(confirmButton);

  const backButton = document.createElement('button');
  backButton.type = 'button';
  backButton.className = 'secondary wide';
  backButton.textContent = '閉じる';
  backButton.addEventListener('click', () => {
    panel.classList.add('hidden');
  });

  section.appendChild(backButton);
  panel.appendChild(section);
}

// 次回試合の下書き作成（確定済み試合やパターンは変更しない）
function buildNextMatchDraft(match, keepFormation, keepMembers, activeIds) {
  const stages = getMatchStages(match.competition);
  const index = stages.indexOf(match.stage);
  const used = new Set();
  let excluded = 0;
  const clean = member => {
    const id = member?.playerId;
    if (!id) return '';
    if (!activeIds.has(id) || used.has(id)) { excluded++; return ''; }
    used.add(id);
    return id;
  };
  const starters = keepMembers ? Array.from({length: 11}, (_, i) => clean(match.starters?.[i])) : [];
  const bench = keepMembers ? (match.bench || []).slice(0, 7).map(clean) : [];
  return { excluded, draft: {
    competition: match.competition,
    stage: index >= 0 && index + 1 < stages.length ? stages[index + 1] : match.stage,
    opponent: '', starters, bench,
    formation: keepFormation && match.formation ? JSON.parse(JSON.stringify(match.formation)) : null
  }};
}

async function confirmPlayerRatings(matchId) {
  const match = state.matches.find(item => item.id === matchId);
  if (!match) return;

  const players = getAppearedPlayers(match);

  const allRated = players.length > 0 &&
    players.every(player =>
      Object.prototype.hasOwnProperty.call(
        match.ratingDraft || {}, player.playerId
      )
    );

  if (!allRated) {
    alert('まだ評価が入力されていない選手がいます。');
    return;
  }

  if (!confirm('入力した選手評価を確定しますか？')) return;

  // 既に入力した別の試合の下書きを無断で上書きしない。
  const oldDraft = state.matchDraft;
  const hasDraft = Boolean(oldDraft?.opponent?.trim() ||
    oldDraft?.starters?.some(Boolean) || oldDraft?.bench?.some(Boolean) ||
    (oldDraft && (oldDraft.competition !== match.competition || oldDraft.stage !== match.stage || oldDraft.formation)));
  const prepareNext = !state.liveMatch && (!hasDraft || confirm('入力中の次回試合情報を置き換えますか？ キャンセルすると現在の入力を保持します。'));
  let next = null;
  if (prepareNext) {
    const keepFormation = Boolean(match.formation) && confirm('前の試合のフォーメーションを引き継ぎますか？');
    const keepMembers = confirm('前の試合のスタメン・ベンチを引き継ぎますか？');
    next = buildNextMatchDraft(match, keepFormation, keepMembers, new Set(getActivePlayers().map(p => p.id)));
  }
  const oldMatch = JSON.parse(JSON.stringify(match));

  match.ratings = players.map(player => {
    const value = match.ratingDraft[player.playerId];

    return {
      playerId: player.playerId,
      name: player.name,
      jerseyNumber: player.jerseyNumber,
      position: player.position,
      status: player.status,
      rating: value === 'none' ? null : value,
      ratingNone: value === 'none',
      ratingBreakdown: value === 'none' ? null : calculateRating(match, player, value)
    };
  });

  match.status = '試合終了';
  match.ratedAt = new Date().toISOString();
  delete match.ratingDraft;

  if (next) state.matchDraft = next.draft;
  try {
    await saveState();
  } catch (error) {
    Object.keys(match).forEach(key => delete match[key]);
    Object.assign(match, oldMatch);
    state.matchDraft = oldDraft;
    alert('評価の保存に失敗しました。再度お試しください。');
    return;
  }
  if (next) restoreMatchDraft();
  $('post-match-panel').classList.add('hidden');
  renderSavedMatches();
  renderRanking();
  alert('選手評価を確定しました。' + (next ? `\n次回：${next.draft.competition} ${next.draft.stage}` + (next.excluded ? `\n在籍中ではない選手など ${next.excluded}人を除外しました。` : '') : ''));

}

// ========================================
// 試合内容の確認
// ========================================

function openMatchDetail(matchId) {
  const match = state.matches.find(item => item.id === matchId);
  if (!match) return;

  renderMatchDetail(match);
  $('post-match-panel').scrollIntoView({
    behavior: 'smooth',
    block: 'start'
  });
}

function renderMatchDetail(match) {
  const panel = $('post-match-panel');
  panel.classList.remove('hidden');
  panel.innerHTML = '';

  const score = match.score || { own: 0, opponent: 0 };
  const live = match.liveData || {};

  const header = document.createElement('div');
  header.className = 'post-match-header';
  header.innerHTML = `
    <div>${escapeHTML(match.competition)}　${escapeHTML(match.stage)}</div>
    <div>対戦相手：${escapeHTML(match.opponent)}</div>
    <div class="post-match-score">
      ${score.own ?? 0} - ${score.opponent ?? 0}
    </div>
    <div>試合結果</div>
  `;
  panel.appendChild(header);

  const section = document.createElement('div');
  section.className = 'post-match-section';

  window.appendMatchFormation?.(section, match);

  const goalHeading = document.createElement('h3');
  goalHeading.textContent = '得点記録';
  section.appendChild(goalHeading);

  const goals = live.goalEvents || [];

  if (!goals.length && !(live.opponentGoals > 0)) {
    const empty = document.createElement('p');
    empty.className = 'match-detail-muted';
    empty.textContent = '得点記録はありません。';
    section.appendChild(empty);
  }

  goals.forEach(goal => {
    const row = document.createElement('div');
    row.className = 'match-detail-row';

    row.textContent = goal.ownGoal
      ? `オウンゴール：${goal.scorerName || '選手不明'}`
      : `得点：${goal.scorerName || '選手不明'}` +
        (goal.assisterName ? `（アシスト：${goal.assisterName}）` : '');

    section.appendChild(row);
  });

  for (let i = 0; i < (live.opponentGoals || 0); i++) {
    const row = document.createElement('div');
    row.className = 'match-detail-row';
    row.textContent = '相手チームの得点';
    section.appendChild(row);
  }

  const subHeading = document.createElement('h3');
  subHeading.textContent = '選手交代';
  subHeading.style.marginTop = '20px';
  section.appendChild(subHeading);

  const substitutions = live.substitutions || [];

  if (!substitutions.length) {
    const empty = document.createElement('p');
    empty.className = 'match-detail-muted';
    empty.textContent = '選手交代はありません。';
    section.appendChild(empty);
  }

  substitutions.forEach(sub => {
    const row = document.createElement('div');
    row.className = 'match-detail-row';
    row.textContent =
      `${sub.playerOutName} OUT ／ ${sub.playerInName} IN`;
    section.appendChild(row);
  });

  const playerHeading = document.createElement('h3');
  playerHeading.textContent = '選手別記録';
  playerHeading.style.marginTop = '20px';
  section.appendChild(playerHeading);

  const players = live.players || [];

  POSITIONS.forEach(position => {
    const group = players.filter(player =>
      player.position === position
    );

    if (!group.length) return;

    const positionTitle = document.createElement('div');
    positionTitle.className = 'rating-position-title';
    positionTitle.textContent = position;
    section.appendChild(positionTitle);

    group.forEach(player => {
      const row = document.createElement('div');
      row.className = 'match-detail-player';

      const left = document.createElement('span');
      left.textContent =
        `${player.jerseyNumber} ${player.name}（${player.status}）`;

      const right = document.createElement('span');
      right.textContent =
        `攻撃 ${player.attack || 0} ／ 守備 ${player.defense || 0} ／ ` +
        `ミス ${player.mistakes || 0}`;

      row.append(left, right);
      section.appendChild(row);
    });
  });

  const ratingHeading = document.createElement('h3');
  ratingHeading.textContent = '選手評価';
  ratingHeading.style.marginTop = '20px';
  section.appendChild(ratingHeading);

  if (!match.ratings?.length) {
    const empty = document.createElement('p');
    empty.className = 'match-detail-muted';
    empty.textContent = '選手評価はまだありません。';
    section.appendChild(empty);
  } else {
    match.ratings.forEach(rating => {
      const row = document.createElement('div');
      row.className = 'match-detail-player';

      const left = document.createElement('span');
      left.textContent =
        `${rating.jerseyNumber} ${rating.name}`;

      const right = document.createElement('span');
      const breakdown = savedRatingBreakdown(match, rating);
      right.textContent = rating.ratingNone ? '評価なし' : breakdown?.total == null
        ? '総合評価算出不可' : `総合 ${breakdown.total.toFixed(1)} / 10（自動 ${breakdown.automatic.toFixed(2)}・主観 ${breakdown.subjective}/5・無失点 +${breakdown.cleanSheet.toFixed(2)}）`;

      row.append(left, right);
      section.appendChild(row);
    });
  }

  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'secondary wide';
  close.textContent = '閉じる';
  close.addEventListener('click', () => {
    panel.classList.add('hidden');
  });

  section.appendChild(close);
  panel.appendChild(section);
}

// ========================================
// 試合中の選手・得点・交代
// ========================================

function getLivePlayer(playerId) {
  return state.liveMatch?.players.find(player => player.playerId === playerId);
}

function liveScore() {
  const live = state.liveMatch;
  const ownGoals = live.goalEvents.filter(goal => !goal.ownGoal).length;
  const ownGoalsAgainst = live.goalEvents.filter(goal => goal.ownGoal).length;

  return {
    own: ownGoals,
    opponent: live.opponentGoals + ownGoalsAgainst
  };
}

function livePlayerLabel(player) {
  return `${player.position} ${player.jerseyNumber} ${player.name}`;
}

function renderLiveMatch() {
  const live = state.liveMatch;
  const panel = $('live-match-panel');

  if (!live) {
    panel.classList.add('hidden');
    $('match-setup').classList.remove('hidden');
    $('match-saved-list').classList.remove('hidden');
    return;
  }

  panel.classList.remove('hidden');
  $('match-setup').classList.add('hidden');
  $('match-saved-list').classList.add('hidden');

  const score = liveScore();
  const onPitch = live.players.filter(player => player.onPitch);
  const offPitch = live.players.filter(player => !player.onPitch);

  panel.innerHTML = `
    <div class="live-score">
      <div class="live-score-title">
        ${escapeHTML(live.competition)}　${escapeHTML(live.stage)}
      </div>
      <div>${escapeHTML(live.opponent)}</div>
      <div class="live-score-number">${score.own} - ${score.opponent}</div>
      <div class="live-score-title">試合中</div>
    </div>

    <div class="live-section">
      <h3>得点記録</h3>
      <div class="live-action-buttons">
        <button type="button" id="live-add-goal">自チームの得点</button>
        <button type="button" id="live-add-opponent-goal" class="secondary">
          相手の得点
        </button>
      </div>
      <p class="live-muted">
        オウンゴールは相手の得点として記録します。
      </p>
    </div>

    <div class="live-section">
      <h3>出場中の選手</h3>
      <div id="live-on-pitch"></div>
    </div>

    <div class="live-section">
      <h3>選手交代</h3>
      <div id="live-substitution-form"></div>
    </div>

    <div class="live-section">
      <h3>交代済みの選手</h3>
      <div id="live-off-pitch"></div>
    </div>

    <div class="live-section">
      <h3>試合記録</h3>
      <div id="live-event-log"></div>
    </div>

    <div class="live-section">
      <button type="button" id="live-finish" class="live-danger">
        試合を終了する
      </button>
    </div>
  `;

  renderLivePlayerList(onPitch, $('live-on-pitch'), true);
  renderLivePlayerList(offPitch, $('live-off-pitch'), false);
  renderSubstitutionForm();
  renderLiveLog();

  $('live-add-goal').addEventListener('click', addGoal);
  $('live-add-opponent-goal').addEventListener('click', addOpponentGoal);
  $('live-finish').addEventListener('click', confirmFinishMatch);
}

function renderLivePlayerList(players, root, canScore) {
  root.innerHTML = '';

  if (!players.length) {
    root.textContent = '該当する選手はいません。';
    return;
  }

  players.forEach(player => {
    const card = document.createElement('div');
    card.className = `live-player ${player.onPitch ? '' : 'off-pitch'}`;

    const heading = document.createElement('div');
    heading.className = 'live-player-name';
    heading.textContent = livePlayerLabel(player);

    const status = document.createElement('span');
    status.className = 'live-player-status';
    status.textContent = player.status;
    heading.appendChild(status);
    card.appendChild(heading);

    ['attack', 'defense', 'mistakes'].forEach(key => {
      const labels = {
        attack: '攻撃',
        defense: '守備',
        mistakes: 'ミス'
      };

      const row = document.createElement('div');
      row.className = 'live-counter-row';

      const label = document.createElement('span');
      label.textContent = labels[key];

      const value = document.createElement('span');
      value.className = 'live-counter-value';
      value.textContent = player[key] || 0;

      const buttons = document.createElement('div');
      buttons.className = 'live-counter-buttons';

      const plus = document.createElement('button');
      plus.type = 'button';
      plus.textContent = '+1';
      plus.addEventListener('click', () =>
        changeLivePoint(player.playerId, key, 1)
      );

      const minus = document.createElement('button');
      minus.type = 'button';
      minus.className = 'secondary';
      minus.textContent = '−1';
      minus.disabled = (player[key] || 0) <= 0;
      minus.addEventListener('click', () =>
        changeLivePoint(player.playerId, key, -1)
      );

      buttons.append(plus, minus);
      row.append(label, value, buttons);
      card.appendChild(row);
    });

    const stats = document.createElement('div');
    stats.className = 'live-muted';
    stats.textContent =
      `得点 ${player.goals || 0} ／ アシスト ${player.assists || 0}`;
    card.appendChild(stats);

    root.appendChild(card);
  });
}

async function changeLivePoint(playerId, key, amount) {
  const player = getLivePlayer(playerId);
  if (!player || !player.onPitch) return;

  player[key] = Math.max(0, (player[key] || 0) + amount);

  await saveState();
  renderLiveMatch();
}

function renderSubstitutionForm() {
  const root = $('live-substitution-form');
  const live = state.liveMatch;

  const outgoing = live.players.filter(player => player.onPitch);
  const incoming = live.players.filter(player =>
    player.status === '未出場' && !player.onPitch
  );

  if (!outgoing.length || !incoming.length) {
    root.textContent = '交代できる選手がいません。';
    return;
  }

  const outSelect = document.createElement('select');
  const inSelect = document.createElement('select');

  outgoing.forEach(player => {
    const option = document.createElement('option');
    option.value = player.playerId;
    option.textContent = livePlayerLabel(player);
    outSelect.appendChild(option);
  });

  incoming.forEach(player => {
    const option = document.createElement('option');
    option.value = player.playerId;
    option.textContent = livePlayerLabel(player);
    inSelect.appendChild(option);
  });

  const outRow = document.createElement('div');
  outRow.className = 'live-form-row';
  outRow.innerHTML = '<label>交代する選手（退く選手）</label>';
  outRow.appendChild(outSelect);

  const inRow = document.createElement('div');
  inRow.className = 'live-form-row';
  inRow.innerHTML = '<label>交代で入る選手</label>';
  inRow.appendChild(inSelect);

  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = '交代を記録する';
  button.addEventListener('click', () =>
    makeSubstitution(outSelect.value, inSelect.value)
  );

  root.append(outRow, inRow, button);
}

async function makeSubstitution(outId, inId) {
  const outgoing = getLivePlayer(outId);
  const incoming = getLivePlayer(inId);

  if (!outgoing || !incoming ||
      !outgoing.onPitch ||
      incoming.status !== '未出場' ||
      incoming.onPitch) {
    alert('交代する選手を確認してください。');
    return;
  }

  if (!confirm(
    `${outgoing.name} に代わって ${incoming.name} を出場させますか？`
  )) return;

  outgoing.onPitch = false;
  outgoing.substitutedOff = true;

  incoming.onPitch = true;
  incoming.status = '途中出場';

  state.liveMatch.substitutions.push({
    playerOutId: outgoing.playerId,
    playerOutName: outgoing.name,
    playerInId: incoming.playerId,
    playerInName: incoming.name,
    createdAt: new Date().toISOString()
  });

  state.liveMatch.log.push({
    type: 'substitution',
    text: `${outgoing.name} OUT ／ ${incoming.name} IN`,
    createdAt: new Date().toISOString()
  });

  await saveState();
  renderLiveMatch();
}

function addGoal() {
  const live = state.liveMatch;
  const players = live.players.filter(player => player.onPitch);

  if (!players.length) return;

  const scorerId = prompt(
    '得点した選手のIDを選択してください。\n' +
    players.map(player =>
      `${player.playerId}：${livePlayerLabel(player)}`
    ).join('\n')
  );

  if (scorerId === null) return;

  const scorer = players.find(player =>
    player.playerId === scorerId.trim()
  );

  if (!scorer) {
    alert('選手を正しく選択してください。');
    return;
  }

  const assistChoice = prompt(
    'アシストした選手の背番号または名前を入力してください。\n' +
    'アシストなしの場合は「なし」と入力してください。\n\n' +
    players
      .filter(player => player.playerId !== scorer.playerId)
      .map(player => `${player.jerseyNumber}：${player.name}`)
      .join('\n')
  );

  if (assistChoice === null) return;

  let assister = null;
  const normalized = assistChoice.trim();

  if (normalized !== 'なし' && normalized !== '') {
    assister = players.find(player =>
      player.playerId !== scorer.playerId &&
      (String(player.jerseyNumber) === normalized ||
       player.name === normalized)
    );

    if (!assister) {
      alert('アシスト選手を確認できませんでした。');
      return;
    }
  }

  const ownGoal = confirm(
    'この得点はオウンゴールですか？\n\n' +
    '「キャンセル」を押すと通常の得点として記録します。'
  );

  const event = {
    id: crypto.randomUUID(),
    scorerId: scorer.playerId,
    scorerName: scorer.name,
    assisterId: assister?.playerId || null,
    assisterName: assister?.name || '',
    ownGoal,
    createdAt: new Date().toISOString()
  };

  live.goalEvents.push(event);

  if (!ownGoal) {
    scorer.goals = (scorer.goals || 0) + 1;
    if (assister) assister.assists = (assister.assists || 0) + 1;
  }

  live.log.push({
    type: 'goal',
    text: ownGoal
      ? `オウンゴール：${scorer.name}`
      : `得点：${scorer.name}${assister ? `（アシスト：${assister.name}）` : ''}`,
    createdAt: new Date().toISOString()
  });

  saveState().then(renderLiveMatch);
}

async function addOpponentGoal() {
  state.liveMatch.opponentGoals++;
  state.liveMatch.log.push({
    type: 'opponentGoal',
    text: '相手チームの得点',
    createdAt: new Date().toISOString()
  });

  await saveState();
  renderLiveMatch();
}

function renderLiveLog() {
  const root = $('live-event-log');
  const log = state.liveMatch.log || [];

  if (!log.length) {
    root.textContent = 'まだ記録はありません。';
    return;
  }

  root.innerHTML = '';

  [...log].reverse().forEach(item => {
    const row = document.createElement('div');
    row.className = 'live-log-item';
    row.textContent = item.text;
    root.appendChild(row);
  });
}

// ========================================
// 試合開始・終了
// ========================================

async function startMatch(matchId) {
  if (state.liveMatch) {
    alert('すでに試合中です。');
    renderLiveMatch();
    return;
  }

  const match = state.matches.find(item => item.id === matchId);
  if (!match) return;

  if (match.status !== 'メンバー登録済み') {
    alert('この試合は開始できません。');
    return;
  }

  if (!confirm(
    `${match.competition} ${match.stage}\n` +
    `対戦相手：${match.opponent}\n\n試合を開始しますか？`
  )) return;

  const players = [
    ...match.starters.map(player => ({
      ...clone(player),
      status: '出場',
      isStarter: true,
      onPitch: true,
      substitutedOff: false,
      attack: 0,
      defense: 0,
      mistakes: 0,
      goals: 0,
      assists: 0
    })),
    ...match.bench.map(player => ({
      ...clone(player),
      status: '未出場',
      isStarter: false,
      onPitch: false,
      substitutedOff: false,
      attack: 0,
      defense: 0,
      mistakes: 0,
      goals: 0,
      assists: 0
    }))
  ];

  state.liveMatch = {
    matchId: match.id,
    competition: match.competition,
    stage: match.stage,
    opponent: match.opponent,
    players,
    goalEvents: [],
    opponentGoals: 0,
    substitutions: [],
    log: [],
    startedAt: new Date().toISOString()
  };

  match.status = '試合中';

  await saveState();
  renderLiveMatch();
}

async function confirmFinishMatch() {
  const live = state.liveMatch;
  if (!live) return;

  const score = liveScore();

  const confirmed = confirm(
    `試合を終了しますか？\n\n` +
    `${live.competition} ${live.stage}\n` +
    `対戦相手：${live.opponent}\n` +
    `現在のスコア：${score.own} - ${score.opponent}\n\n` +
    '「キャンセル」を押すと試合中の画面に戻ります。'
  );

  if (!confirmed) return;

  const match = state.matches.find(item => item.id === live.matchId);
  if (!match) {
    alert('対象の試合が見つかりません。');
    return;
  }

  match.status = '試合終了・評価待ち';
  match.finishedAt = new Date().toISOString();
  match.score = {
    own: score.own,
    opponent: score.opponent
  };
  match.liveData = clone(live);
  match.ratingDraft = {};

  state.liveMatch = null;

  await saveState();

  renderLiveMatch();
  renderSavedMatches();
  renderRatingPanel(match);

  alert(
    `試合を終了しました。\n` +
    `スコア：${score.own} - ${score.opponent}\n\n` +
    '続けて選手評価を入力してください。'
  );
}

// ========================================
// 保存済み試合一覧
// ========================================

function renderSavedMatches() {
  const root = $('match-saved-list');
  root.innerHTML = '';

  const heading = document.createElement('h3');
  heading.textContent = '保存済みの試合';
  root.appendChild(heading);

  if (!state.matches.length) {
    const empty = document.createElement('p');
    empty.className = 'empty-state';
    empty.textContent = 'まだ試合が登録されていません。';
    root.appendChild(empty);
    return;
  }

  [...state.matches]
    .sort((a, b) =>
      new Date(b.createdAt || 0) - new Date(a.createdAt || 0)
    )
    .forEach(match => {
      const panel = document.createElement('div');
      panel.className = 'panel';

      const title = document.createElement('strong');
      title.textContent = `${match.competition}　${match.stage}`;

      const opponent = document.createElement('p');
      opponent.textContent = `対戦相手：${match.opponent}`;

      const members = document.createElement('p');
      members.textContent =
        `スタメン ${match.starters.length}人 ／ ベンチ ${match.bench.length}人`;

      const status = document.createElement('p');
      status.textContent = `状態：${match.status || 'メンバー登録済み'}`;

      panel.append(title, opponent, members, status);
      if (match.formation) {
        const info = document.createElement('p');
        info.textContent = `フォーメーション：${match.formation.name}`;
        panel.appendChild(info);
      }

      if (match.status === 'メンバー登録済み') {
        const start = document.createElement('button');
        start.type = 'button';
        start.textContent = '試合開始';
        start.addEventListener('click', () => startMatch(match.id));
        panel.appendChild(start);
      } else if (match.status === '試合終了・評価待ち') {
        const score = document.createElement('p');
        score.textContent =
          `試合結果：${match.score?.own ?? 0} - ${match.score?.opponent ?? 0}`;

        const ratingButton = document.createElement('button');
        ratingButton.type = 'button';
        ratingButton.className = 'primary wide';
        ratingButton.textContent = '選手評価を入力';
        ratingButton.addEventListener('click', () => openRating(match.id));

        panel.append(score, ratingButton);
      } else if (match.status === '試合終了') {
        const score = document.createElement('p');
        score.textContent =
          `試合結果：${match.score?.own ?? 0} - ${match.score?.opponent ?? 0}`;

        const detailButton = document.createElement('button');
        detailButton.type = 'button';
        detailButton.className = 'secondary wide';
        detailButton.textContent = '試合内容・選手評価を見る';
        detailButton.addEventListener('click', () =>
          openMatchDetail(match.id)
        );

        panel.append(score, detailButton);
      }

      root.appendChild(panel);
    });
}

async function saveMatch() {
  if (state.liveMatch) {
    alert('試合中は新しい試合を登録できません。');
    return;
  }

  const competition = $('match-competition').value;
  const stage = $('match-stage').value;
  const opponent = $('match-opponent').value.trim();
  const { starters, bench: rawBench } = getMatchSelections();
  const bench = rawBench.filter(Boolean);

  if (!opponent) {
    alert('対戦相手を入力してください。');
    return;
  }

  if (starters.length !== 11 || starters.some(id => !id)) {
    alert('スタメン11人をすべて選択してください。');
    return;
  }

  if (new Set([...starters, ...bench]).size !==
      starters.length + bench.length) {
    alert('同じ選手を重複して登録することはできません。');
    return;
  }

  const activeIds = new Set(getActivePlayers().map(player => player.id));

  if ([...starters, ...bench].some(id => !activeIds.has(id))) {
    alert('在籍中ではない選手が含まれています。選択し直してください。');
    refreshMatchSelects();
    return;
  }

  const makeSnapshot = id => {
    const player = state.players.find(item => item.id === id);
    return {
      playerId: player.id,
      name: player.name,
      jerseyNumber: player.jerseyNumber,
      position: player.position
    };
  };

  const match = {
    id: crypto.randomUUID(),
    competition,
    stage,
    opponent,
    formation: window.getMatchFormation?.() || null,
    starters: starters.map((id, formationSlot) => ({...makeSnapshot(id), formationSlot})),
    bench: bench.filter(Boolean).map(makeSnapshot),
    createdAt: new Date().toISOString(),
    status: 'メンバー登録済み'
  };

  const previousDraft = state.matchDraft;
  state.matches.push(match);

  state.matchDraft = {
    competition,
    stage,
    opponent: '',
    starters: [],
    bench: []
  };

  try {
    await saveState();

    $('match-opponent').value = '';
    renderStarterSlots();
    $('match-bench').innerHTML = '';
    window.restoreMatchFormation?.();
    renderSavedMatches();

    alert('試合情報を保存しました。');
  } catch (error) {
    state.matches = state.matches.filter(item => item.id !== match.id);
    state.matchDraft = previousDraft;
    alert('保存に失敗しました。もう一度お試しください。');
    console.error(error);
  }
}

function initMatchModule() {
  $('match-competition').addEventListener('change', () => {
    updateMatchStages();
    saveMatchDraft();
  });

  $('match-stage').addEventListener('change', saveMatchDraft);
  $('match-opponent').addEventListener('input', saveMatchDraft);

  $('match-add-bench').addEventListener('click', () => {
    addBenchSlot();
    saveMatchDraft();
  });

  $('match-save').addEventListener('click', saveMatch);

  restoreMatchDraft();
  renderSavedMatches();
}

// ========================================
// 個人成績・ランキング機能
// ========================================

function injectRankingUI() {
  let tabButton = document.querySelector('.tab[data-tab="ranking"]');
  let view = $('view-ranking');

  if (!view) {
    view = document.createElement('section');
    view.id = 'view-ranking';
    view.className = 'view';

    const existingView = document.querySelector('.view');
    if (existingView?.parentElement) {
      existingView.parentElement.appendChild(view);
    } else {
      document.body.appendChild(view);
    }
  }

  if (!tabButton) {
    const firstTab = document.querySelector('.tab');
    const tabContainer = firstTab?.parentElement;

    if (tabContainer) {
      tabButton = document.createElement('button');
      tabButton.type = 'button';
      tabButton.className = 'tab';
      tabButton.dataset.tab = 'ranking';
      tabButton.textContent = 'ランキング';
      tabContainer.appendChild(tabButton);
      tabButton.addEventListener('click', () => switchTab('ranking'));
    }
  }

  if (!$('ranking-style')) {
    const style = document.createElement('style');
    style.id = 'ranking-style';
    style.textContent = `
      #view-ranking {padding-bottom:24px}
      .ranking-wrap {padding:12px 0}
      .ranking-heading {
        font-size:19px;font-weight:800;margin:8px 0 14px;
      }
      .ranking-section {
        background:white;border:1px solid #e0e8e1;
        border-radius:12px;padding:12px;margin:12px 0;
      }
      .ranking-tabs {
        display:grid;grid-template-columns:repeat(3,1fr);
        gap:5px;background:#e7eee8;padding:5px;border-radius:10px;
        margin:12px 0;
      }
      .ranking-tabs button {
        background:transparent;color:#496052;padding:10px 3px;
        font-size:12px;
      }
      .ranking-tabs button.active {
        background:white;color:#14532d;font-weight:700;
      }
      .ranking-row {
        display:grid;grid-template-columns:32px 1fr auto;
        gap:8px;align-items:center;padding:11px 4px;
        border-bottom:1px solid #edf0ed;cursor:pointer;
      }
      .ranking-row:last-child {border-bottom:0}
      .ranking-rank {font-weight:800;text-align:center;color:#496052}
      .ranking-player-name {font-weight:700}
      .ranking-player-meta {font-size:11px;color:#718076;margin-top:3px}
      .ranking-value {font-weight:800;font-size:17px;text-align:right}
      .ranking-empty {
        text-align:center;padding:22px 8px;color:#718076;font-size:13px;
      }
      .player-detail-back {margin-bottom:12px}
      .player-detail-header {
        background:#173d2a;color:white;border-radius:14px;
        padding:17px;margin-bottom:12px;
      }
      .player-detail-name {font-size:21px;font-weight:800}
      .player-detail-meta {font-size:12px;opacity:.85;margin-top:5px}
      .player-stat-grid {
        display:grid;grid-template-columns:repeat(2,1fr);
        gap:8px;margin:12px 0;
      }
      .player-stat-box {
        background:#f0f5f1;border-radius:10px;padding:12px;
      }
      .player-stat-label {font-size:11px;color:#647568}
      .player-stat-value {font-size:21px;font-weight:800;margin-top:4px}
      .player-detail-match {
        border-bottom:1px solid #edf0ed;padding:11px 0;
      }
      .player-detail-match-title {font-weight:700;font-size:13px}
      .player-detail-match-meta {
        color:#718076;font-size:11px;margin-top:4px;
      }
      .player-detail-match-stats {
        font-size:12px;margin-top:6px;line-height:1.7;
      }
      .player-detail-competition {
        padding:10px 0;border-bottom:1px solid #edf0ed;
      }
      .player-detail-competition:last-child {border-bottom:0}
      .player-detail-competition strong {display:block;margin-bottom:5px}
      .ranking-filter-note {font-size:11px;color:#718076;margin:6px 0}
    `;
    document.head.appendChild(style);
  }

  if (!$('ranking-content')) {
    const content = document.createElement('div');
    content.id = 'ranking-content';
    content.className = 'ranking-wrap';
    view.appendChild(content);
  }
}

// 評価確定済みの試合だけを集計対象にする
function getConfirmedMatches() {
  return state.matches.filter(match =>
    match.status === '試合終了' &&
    Array.isArray(match.ratings) &&
    match.ratings.length > 0
  );
}

function createEmptyStats(playerId, name, jerseyNumber, position) {
  return {
    playerId,
    name,
    jerseyNumber,
    position,
    appearances: 0,
    ratedAppearances: 0,
    ratingTotal: 0,
    ratingCount: 0,
    ratingNoneCount: 0,
    goals: 0,
    assists: 0,
    attack: 0,
    defense: 0,
    mistakes: 0,
    matches: [],
    competitions: {}
  };
}

function addStatsValue(target, source) {
  target.appearances++;
  target.goals += Number(source.goals) || 0;
  target.assists += Number(source.assists) || 0;
  target.attack += Number(source.attack) || 0;
  target.defense += Number(source.defense) || 0;
  target.mistakes += Number(source.mistakes) || 0;
}

function getPlayerStatistics() {
  const result = new Map();
  const confirmedMatches = getConfirmedMatches();

  confirmedMatches.forEach(match => {
    const livePlayers = match.liveData?.players || [];
    const ratings = match.ratings || [];

    ratings.forEach(rating => {
      const playerId = rating.playerId;
      if (!playerId) return;

      const currentPlayer = state.players.find(player =>
        player.id === playerId
      );

      // 復元時に設定した日時より前の試合成績は除外
      if (currentPlayer?.statsStartAt) {
        const matchDate = match.finishedAt || match.createdAt || '';
        if (matchDate && matchDate <= currentPlayer.statsStartAt) return;
      }

      const livePlayer = livePlayers.find(player =>
        player.playerId === playerId
      );

      if (!livePlayer) return;

      let stats = result.get(playerId);

      if (!stats) {
        stats = createEmptyStats(
          playerId,
          rating.name || livePlayer.name,
          rating.jerseyNumber ?? livePlayer.jerseyNumber,
          rating.position || livePlayer.position
        );
        result.set(playerId, stats);
      }

      // 試合時点の情報を使う
      stats.name = rating.name || livePlayer.name || stats.name;
      stats.jerseyNumber =
        rating.jerseyNumber ?? livePlayer.jerseyNumber ?? stats.jerseyNumber;
      stats.position = rating.position || livePlayer.position || stats.position;

      addStatsValue(stats, livePlayer);
      const totalRating = savedRatingBreakdown(match, rating)?.total ?? null;

      if (rating.ratingNone || rating.rating === null ||
          rating.rating === undefined) {
        stats.ratingNoneCount++;
      } else {
        const numericRating = totalRating;
        if (Number.isFinite(numericRating)) {
          stats.ratingTotal += numericRating;
          stats.ratingCount++;
          stats.ratedAppearances++;
        }
      }

      const competitionName = match.competition || '大会未設定';

      if (!stats.competitions[competitionName]) {
        stats.competitions[competitionName] = createEmptyStats(
          playerId,
          stats.name,
          stats.jerseyNumber,
          stats.position
        );
      }

      const competitionStats = stats.competitions[competitionName];
      addStatsValue(competitionStats, livePlayer);

      if (rating.ratingNone || rating.rating === null ||
          rating.rating === undefined) {
        competitionStats.ratingNoneCount++;
      } else {
        const numericRating = totalRating;
        if (Number.isFinite(numericRating)) {
          competitionStats.ratingTotal += numericRating;
          competitionStats.ratingCount++;
          competitionStats.ratedAppearances++;
        }
      }

      stats.matches.push({
        matchId: match.id,
        date: match.finishedAt || match.createdAt || '',
        competition: match.competition || '大会未設定',
        stage: match.stage || '',
        opponent: match.opponent || '',
        score: match.score || { own: 0, opponent: 0 },
        status: rating.status || livePlayer.status || '',
        rating: totalRating,
        ratingNone: Boolean(rating.ratingNone),
        goals: Number(livePlayer.goals) || 0,
        assists: Number(livePlayer.assists) || 0,
        attack: Number(livePlayer.attack) || 0,
        defense: Number(livePlayer.defense) || 0,
        mistakes: Number(livePlayer.mistakes) || 0
      });
    });
  });

  result.forEach(stats => {
    stats.matches.sort((a, b) =>
      new Date(b.date || 0) - new Date(a.date || 0)
    );
  });

  return result;
}

function averageRating(stats) {
  if (!stats || stats.ratingCount === 0) return null;
  return stats.ratingTotal / stats.ratingCount;
}

function formatAverage(value) {
  return value === null ? '－' : value.toFixed(2);
}

function renderRanking() {
  const root = $('ranking-content');
  if (!root) return;

  root.innerHTML = '';

  const statsMap = getPlayerStatistics();
  const allStats = [...statsMap.values()];

  const heading = document.createElement('div');
  heading.className = 'ranking-heading';
  heading.textContent = '個人成績・ランキング';
  root.appendChild(heading);

  const note = document.createElement('p');
  note.className = 'ranking-filter-note';
  note.textContent =
    '試合後の選手評価を確定した試合のみ集計しています。評価なしの選手も出場記録・得点・アシストなどは集計されます。';
  root.appendChild(note);

  const rankingSection = document.createElement('div');
  rankingSection.className = 'ranking-section';

  const tabs = document.createElement('div');
  tabs.className = 'ranking-tabs';

  const list = document.createElement('div');
  list.id = 'ranking-list';

  const categories = [
    { key: 'average', label: '平均評価（10点満点）' },
    { key: 'goals', label: '得点' },
    { key: 'assists', label: 'アシスト' }
  ];

  let selectedCategory = 'average';

  function drawCategory() {
    tabs.querySelectorAll('button').forEach(button => {
      button.classList.toggle(
        'active',
        button.dataset.category === selectedCategory
      );
    });

    list.innerHTML = '';

    let sorted = [...allStats];

    if (selectedCategory === 'average') {
      sorted = sorted
        .filter(stats => stats.ratingCount > 0)
        .sort((a, b) =>
          averageRating(b) - averageRating(a) ||
          b.appearances - a.appearances ||
          a.jerseyNumber - b.jerseyNumber
        );
    } else if (selectedCategory === 'goals') {
      sorted = sorted.sort((a, b) =>
        b.goals - a.goals ||
        b.appearances - a.appearances ||
        a.jerseyNumber - b.jerseyNumber
      );
    } else {
      sorted = sorted.sort((a, b) =>
        b.assists - a.assists ||
        b.appearances - a.appearances ||
        a.jerseyNumber - b.jerseyNumber
      );
    }

    if (!sorted.length) {
      const empty = document.createElement('div');
      empty.className = 'ranking-empty';
      empty.textContent = '集計できる成績がありません。';
      list.appendChild(empty);
      return;
    }

    sorted.forEach((stats, index) => {
      const row = document.createElement('div');
      row.className = 'ranking-row';

      const rank = document.createElement('div');
      rank.className = 'ranking-rank';
      rank.textContent = `${index + 1}位`;

      const player = document.createElement('div');

      const name = document.createElement('div');
      name.className = 'ranking-player-name';
      name.textContent =
        `${stats.jerseyNumber}　${stats.name}`;

      const meta = document.createElement('div');
      meta.className = 'ranking-player-meta';
      meta.textContent =
        `${stats.position} ／ 出場 ${stats.appearances}試合`;

      player.append(name, meta);

      const value = document.createElement('div');
      value.className = 'ranking-value';

      if (selectedCategory === 'average') {
        value.textContent = formatAverage(averageRating(stats));
      } else if (selectedCategory === 'goals') {
        value.textContent = `${stats.goals}点`;
      } else {
        value.textContent = `${stats.assists}回`;
      }

      row.append(rank, player, value);
      row.addEventListener('click', () => openPlayerStatistics(stats.playerId));
      list.appendChild(row);
    });
  }

  categories.forEach(category => {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.category = category.key;
    button.textContent = category.label;
    button.addEventListener('click', () => {
      selectedCategory = category.key;
      drawCategory();
    });
    tabs.appendChild(button);
  });

  rankingSection.append(tabs, list);
  root.appendChild(rankingSection);

  drawCategory();

  const totalsSection = document.createElement('div');
  totalsSection.className = 'ranking-section';

  const totalsHeading = document.createElement('h3');
  totalsHeading.textContent = 'チーム全体の集計対象';
  totalsSection.appendChild(totalsHeading);

  const totalAppearances = allStats.reduce(
    (sum, stats) => sum + stats.appearances, 0
  );

  const totalGoals = allStats.reduce(
    (sum, stats) => sum + stats.goals, 0
  );

  const totalAssists = allStats.reduce(
    (sum, stats) => sum + stats.assists, 0
  );

  const summary = document.createElement('p');
  summary.textContent =
    `選手 ${allStats.length}人 ／ 延べ出場 ${totalAppearances}回 ／ ` +
    `得点 ${totalGoals} ／ アシスト ${totalAssists}`;

  totalsSection.appendChild(summary);
  root.appendChild(totalsSection);
}

function openPlayerStatistics(playerId) {
  const stats = getPlayerStatistics().get(playerId);

  if (!stats) {
    alert('この選手の集計データが見つかりません。');
    return;
  }

  renderPlayerStatistics(stats);
}

function createStatBox(label, value) {
  const box = document.createElement('div');
  box.className = 'player-stat-box';

  const title = document.createElement('div');
  title.className = 'player-stat-label';
  title.textContent = label;

  const number = document.createElement('div');
  number.className = 'player-stat-value';
  number.textContent = value;

  box.append(title, number);
  return box;
}

function renderPlayerStatistics(stats) {
  const root = $('ranking-content');
  root.innerHTML = '';

  const back = document.createElement('button');
  back.type = 'button';
  back.className = 'secondary wide player-detail-back';
  back.textContent = 'ランキングに戻る';
  back.addEventListener('click', renderRanking);
  root.appendChild(back);

  const header = document.createElement('div');
  header.className = 'player-detail-header';

  const name = document.createElement('div');
  name.className = 'player-detail-name';
  name.textContent = `${stats.jerseyNumber}　${stats.name}`;

  const meta = document.createElement('div');
  meta.className = 'player-detail-meta';
  meta.textContent = `${stats.position} ／ 個人成績`;

  header.append(name, meta);
  root.appendChild(header);

  const summary = document.createElement('div');
  summary.className = 'ranking-section';

  const summaryHeading = document.createElement('h3');
  summaryHeading.textContent = '通算成績';
  summary.appendChild(summaryHeading);

  const grid = document.createElement('div');
  grid.className = 'player-stat-grid';

  grid.append(
    createStatBox('出場試合', `${stats.appearances}試合`),
    createStatBox('平均評価', formatAverage(averageRating(stats))),
    createStatBox('評価あり', `${stats.ratingCount}試合`),
    createStatBox('評価なし', `${stats.ratingNoneCount}試合`),
    createStatBox('得点', `${stats.goals}点`),
    createStatBox('アシスト', `${stats.assists}回`),
    createStatBox('攻撃ポイント', `${stats.attack}`),
    createStatBox('守備ポイント', `${stats.defense}`),
    createStatBox('ミスポイント', `${stats.mistakes}`)
  );

  summary.appendChild(grid);
  root.appendChild(summary);

  const competitionSection = document.createElement('div');
  competitionSection.className = 'ranking-section';

  const competitionHeading = document.createElement('h3');
  competitionHeading.textContent = '大会別成績';
  competitionSection.appendChild(competitionHeading);

  const competitionNames = Object.keys(stats.competitions)
    .sort((a, b) => a.localeCompare(b, 'ja'));

  if (!competitionNames.length) {
    const empty = document.createElement('p');
    empty.className = 'ranking-empty';
    empty.textContent = '大会別成績はありません。';
    competitionSection.appendChild(empty);
  }

  competitionNames.forEach(competition => {
    const item = stats.competitions[competition];

    const block = document.createElement('div');
    block.className = 'player-detail-competition';

    const title = document.createElement('strong');
    title.textContent = competition;

    const detail = document.createElement('div');
    detail.className = 'player-detail-match-stats';
    detail.textContent =
      `出場 ${item.appearances}試合 ／ ` +
      `平均評価 ${formatAverage(averageRating(item))}\n` +
      `得点 ${item.goals} ／ アシスト ${item.assists}\n` +
      `攻撃 ${item.attack} ／ 守備 ${item.defense} ／ ミス ${item.mistakes}`;

    block.append(title, detail);
    competitionSection.appendChild(block);
  });

  root.appendChild(competitionSection);

  const matchSection = document.createElement('div');
  matchSection.className = 'ranking-section';

  const matchHeading = document.createElement('h3');
  matchHeading.textContent = '試合別成績';
  matchSection.appendChild(matchHeading);

  if (!stats.matches.length) {
    const empty = document.createElement('p');
    empty.className = 'ranking-empty';
    empty.textContent = '試合記録はありません。';
    matchSection.appendChild(empty);
  }

  stats.matches.forEach(item => {
    const block = document.createElement('div');
    block.className = 'player-detail-match';

    const title = document.createElement('div');
    title.className = 'player-detail-match-title';
    title.textContent =
      `${item.competition} ${item.stage} ／ ${item.opponent}`;

    const score = document.createElement('div');
    score.className = 'player-detail-match-meta';
    score.textContent =
      `${formatDate(item.date)}　${item.score.own ?? 0} - ${item.score.opponent ?? 0}`;

    const detail = document.createElement('div');
    detail.className = 'player-detail-match-stats';

    const ratingText = item.ratingNone
      ? '評価なし'
      : item.rating === null || item.rating === undefined
        ? '評価未登録'
        : `総合評価 ${item.rating.toFixed(1)} / 10`;

    detail.textContent =
      `${ratingText} ／ ${item.status}\n` +
      `得点 ${item.goals} ／ アシスト ${item.assists}\n` +
      `攻撃 ${item.attack} ／ 守備 ${item.defense} ／ ミス ${item.mistakes}`;

    block.append(title, score, detail);
    matchSection.appendChild(block);
  });

  root.appendChild(matchSection);

  const bottomBack = document.createElement('button');
  bottomBack.type = 'button';
  bottomBack.className = 'secondary wide';
  bottomBack.textContent = 'ランキングに戻る';
  bottomBack.addEventListener('click', renderRanking);
  root.appendChild(bottomBack);
}

function formatDate(value) {
  if (!value) return '日付未設定';

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '日付未設定';

  return `${date.getFullYear()}/${String(date.getMonth() + 1).padStart(2, '0')}/${String(date.getDate()).padStart(2, '0')}`;
}

// ========================================
// バックアップ
// ========================================

function exportBackup() {
  const payload = {
    app: 'player-rating-manager-new',
    backupVersion: 1,
    exportedAt: new Date().toISOString(),
    data: state
  };

  const blob = new Blob(
    [JSON.stringify(payload, null, 2)],
    { type: 'application/json' }
  );

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');

  link.href = url;
  link.download =
    `player-rating-backup-${new Date().toISOString().slice(0, 10)}.json`;

  link.click();
  URL.revokeObjectURL(url);
}

async function importBackup() {
  if (state.liveMatch) {
    alert('試合中はバックアップを復元できません。');
    return;
  }

  const file = $('import-file').files[0];

  if (!file) {
    alert('先にバックアップファイルを選択してください。');
    return;
  }

  if (!confirm(
    '現在の新アプリのデータを、選択したバックアップの内容に置き換えます。よろしいですか？'
  )) return;

  try {
    const parsed = JSON.parse(await file.text());

    if (
      parsed.app !== 'player-rating-manager-new' ||
      parsed.backupVersion !== 1 ||
      !parsed.data ||
      !Array.isArray(parsed.data.players) ||
      !Array.isArray(parsed.data.matches)
    ) {
      throw new Error('このアプリの有効なバックアップではありません。');
    }

    state = {
      ...state,
      ...parsed.data,
      players: parsed.data.players.map(normalizePlayer),
      matches: parsed.data.matches,
      formations: Array.isArray(parsed.data.formations)
        ? parsed.data.formations : [],
      lineupPatterns: Array.isArray(parsed.data.lineupPatterns)
        ? parsed.data.lineupPatterns : [],
      liveMatch: parsed.data.liveMatch || null,
      matchDraft: parsed.data.matchDraft || null,
      settings: {
        season: parsed.data.settings?.season || ''
      },
      schemaVersion: 4
    };

    await saveState();

    $('current-season').value = state.settings.season;
    renderPlayers('在籍中');
    restoreMatchDraft();
    renderSavedMatches();
    renderRanking();

    if (state.liveMatch) renderLiveMatch();

    alert('バックアップを復元しました。');
  } catch (error) {
    alert(`復元できませんでした。\n${error.message}`);
  }
}

// ========================================
// イベント登録
// ========================================

function bindEvents() {
  document.querySelectorAll('.tab').forEach(button => {
    button.addEventListener('click', () => {
      switchTab(button.dataset.tab);
    });
  });

  $('add-player-open').addEventListener('click', () => openPlayerForm());
  $('player-cancel').addEventListener('click', closePlayerForm);
  $('player-editor').addEventListener('submit', savePlayer);
  $('export-backup').addEventListener('click', exportBackup);
  $('import-backup').addEventListener('click', importBackup);
}

// ========================================
// アプリ初期化
// ========================================

async function init() {
  try {
    db = await openDB();

    const saved = await loadState();

    if (saved) {
      state = {
        ...state,
        ...saved,
        players: (saved.players || []).map(normalizePlayer),
        matches: saved.matches || [],
        formations: saved.formations || [],
        lineupPatterns: saved.lineupPatterns || [],
        liveMatch: saved.liveMatch || null,
        matchDraft: saved.matchDraft || null,
        settings: {
          season: saved.settings?.season || ''
        },
        schemaVersion: 4
      };
    }

    injectPlayerManagementUI();
    injectLiveMatchUI();
    injectPostMatchUI();
    injectRankingUI();

    bindEvents();
    renderPlayers('在籍中');
    if (typeof window.initFormationFeature === 'function') {
      window.initFormationFeature();
    }
    initMatchModule();

    renderRanking();

    if (state.liveMatch) {
      renderLiveMatch();
      switchTab('matches');
    } else {
      const pendingMatch = state.matches.find(match =>
        match.status === '試合終了・評価待ち'
      );

      if (pendingMatch) {
        switchTab('matches');
        renderRatingPanel(pendingMatch);
      }
    }

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('./sw.js')
        .catch(error => {
          console.warn('Service Worker registration failed:', error);
        });
    }
  } catch (error) {
    console.error(error);
    alert(
      'アプリの初期化に失敗しました。' +
      'ブラウザのIndexedDB利用設定を確認してください。'
    );
  }
}

document.addEventListener('DOMContentLoaded', init);
