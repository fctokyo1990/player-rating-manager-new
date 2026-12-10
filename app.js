'use strict';

const DB_NAME = 'player-rating-manager-new-v1';
const DB_VERSION = 1;
const STORE = 'appState';
const KEY = 'main';
const POSITIONS = ['FW', 'MF', 'DF', 'GK'];

let db;

let state = {
  schemaVersion: 3,
  players: [],
  matches: [],
  formations: [],
  lineupPatterns: [],
  liveMatch: null,
  settings: {
    season: ''
  }
};

const $ = id => document.getElementById(id);

function normalizePlayer(player, index) {
  return {
    ...player,
    status: ['在籍中', '退団・引退', '削除済み'].includes(player.status)
      ? player.status
      : '在籍中',
    departureSeason: player.departureSeason || '',
    deletedAt: player.deletedAt || null,
    sortOrder: Number.isFinite(player.sortOrder) ? player.sortOrder : index,
    statsStartAt: player.statsStartAt || null
  };
}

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
  $('save-status').textContent = '保存中…';

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(state, KEY);

    tx.oncomplete = () => {
      $('save-status').textContent = '保存済み';
      resolve();
    };

    tx.onerror = () => {
      $('save-status').textContent = '保存エラー';
      reject(tx.error);
    };

    tx.onabort = () => {
      $('save-status').textContent = '保存エラー';
      reject(tx.error);
    };
  });
}

function switchTab(tab) {
  document.querySelectorAll('.tab').forEach(button => {
    button.classList.toggle('active', button.dataset.tab === tab);
  });

  document.querySelectorAll('.view').forEach(view => {
    view.classList.toggle('active', view.id === `view-${tab}`);
  });
}

function injectPlayerManagementUI() {
  const root = $('player-groups');

  if (!$('player-season-setting')) {
    const setting = document.createElement('div');
    setting.id = 'player-season-setting';
    setting.className = 'player-season-setting';

    setting.innerHTML = `
      <label for="current-season">現在のシーズン</label>
      <div class="season-input-row">
        <input id="current-season" type="text"
          maxlength="30" placeholder="例：1年目">
        <button id="save-season" type="button" class="secondary">
          保存
        </button>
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
      <button type="button" data-status="在籍中" class="active">
        在籍中
      </button>
      <button type="button" data-status="退団・引退">
        退団・引退
      </button>
      <button type="button" data-status="削除済み">
        削除済み
      </button>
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
        background: white;
        border: 1px solid #e0e8e1;
        border-radius: 12px;
        padding: 12px;
        margin: 12px 0;
      }

      .player-season-setting label {
        margin: 0 0 6px;
        font-size: 13px;
      }

      .season-input-row {
        display: flex;
        align-items: center;
        gap: 8px;
      }

      .season-input-row input {
        flex: 1;
        min-width: 0;
        margin: 0;
      }

      .season-help {
        font-size: 11px;
        margin-top: 7px;
      }

      .player-status-tabs {
        display: grid;
        grid-template-columns: repeat(3, 1fr);
        gap: 5px;
        margin: 14px 0;
        background: #e3eae4;
        padding: 5px;
        border-radius: 11px;
      }

      .player-status-tabs button {
        padding: 10px 3px;
        background: transparent;
        color: #496052;
        font-size: 12px;
      }

      .player-status-tabs button.active {
        background: white;
        color: #14532d;
        box-shadow: 0 1px 4px #00000012;
      }

      .player-row .row-actions {
        display: flex;
        flex-wrap: wrap;
        gap: 5px;
      }

      .season-heading {
        padding: 12px 14px;
        background: #eaf1eb;
        color: #1d4d2b;
        font-weight: 700;
        margin-top: 12px;
        border-radius: 10px;
      }

      .player-empty {
        text-align: center;
        padding: 24px 10px;
        color: #718076;
        background: white;
        border-radius: 12px;
        margin: 12px 0;
        font-size: 13px;
      }

      @media (max-width: 430px) {
        .player-row {
          flex-wrap: wrap;
        }

        .player-row .player-main {
          min-width: 90px;
        }

        .player-row .row-actions {
          width: 100%;
          padding-left: 40px;
        }

        .player-row .row-actions button {
          flex: 1;
          min-width: 0;
          padding: 8px 5px;
          font-size: 11px;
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

    message.textContent =
      status === '在籍中'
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
        `<span>${position}</span>` +
        `<span>${groupPlayers.length}人　⌄</span>`;

      const list = document.createElement('div');

      heading.addEventListener('click', () => {
        list.classList.toggle('hidden');
      });

      groupPlayers.forEach(player => {
        list.appendChild(createPlayerRow(player, status));
      });

      group.append(heading, list);
      root.appendChild(group);
    });
  } else if (status === '退団・引退') {
    const seasons = [
      ...new Set(
        players.map(player => player.departureSeason || 'シーズン未設定')
      )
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
        .forEach(player => {
          root.appendChild(createPlayerRow(player, status));
        });
    });
  } else {
    players
      .sort((a, b) =>
        new Date(b.deletedAt || 0) - new Date(a.deletedAt || 0)
      )
      .forEach(player => {
        root.appendChild(createPlayerRow(player, status));
      });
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

function makeButton(label, type, callback) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = `small ${type}`;
  button.textContent = label;
  button.addEventListener('click', callback);
  return button;
}

function openPlayerForm(player = null) {
  $('player-form').classList.remove('hidden');
  $('player-form-title').textContent =
    player ? '選手を編集' : '選手を追加';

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

  if (
    !Number.isInteger(jerseyNumber) ||
    jerseyNumber < 1 ||
    jerseyNumber > 99
  ) {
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

async function retirePlayer(id) {
  const player = state.players.find(item => item.id === id);
  if (!player) return;

  let season = state.settings.season || '';

  if (!season) {
    season = prompt(
      '退団・引退したシーズンを入力してください。\n例：1年目'
    );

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
    `退団シーズン：${season}\n` +
    '過去の試合記録と成績は保持されます。'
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
      item.status === '在籍中' &&
      item.jerseyNumber === newNumber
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

/*
 * 完全削除時の履歴整理。
 * 試合データ内の選手ID参照を再帰的に確認し、
 * 対象選手が関係するイベントを取り除く。
 * 試合そのものの記録・スコアは削除しない。
 */
function removePlayerReferences(value, playerId) {
  const referenceKeys = [
    'playerId',
    'scorerId',
    'assisterId',
    'playerOutId',
    'playerInId',
    'outgoingPlayerId',
    'incomingPlayerId'
  ];

  if (Array.isArray(value)) {
    return value
      .filter(item => {
        if (!item || typeof item !== 'object') return true;

        if (item.id === playerId &&
            ('name' in item || 'jerseyNumber' in item)) {
          return false;
        }

        return !referenceKeys.some(key => item[key] === playerId);
      })
      .map(item => removePlayerReferences(item, playerId));
  }

  if (value && typeof value === 'object') {
    const result = {};

    Object.entries(value).forEach(([key, item]) => {
      if (referenceKeys.includes(key) && item === playerId) {
        return;
      }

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
      settings: {
        season: parsed.data.settings?.season || ''
      },
      schemaVersion: 3
    };

    await saveState();

    $('current-season').value = state.settings.season;
    renderPlayers('在籍中');

    alert('バックアップを復元しました。');
  } catch (error) {
    alert(`復元できませんでした。\n${error.message}`);
  }
}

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
        settings: {
          season: saved.settings?.season || ''
        },
        schemaVersion: 3
      };
    }

    injectPlayerManagementUI();
    bindEvents();
    renderPlayers('在籍中');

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
