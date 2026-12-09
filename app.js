'use strict';

const DB_NAME = 'player-rating-manager-new-v1';
const DB_VERSION = 1;
const STORE = 'appState';
const KEY = 'main';
const POSITIONS = ['FW', 'MF', 'DF', 'GK'];

let db;
let state = {
  schemaVersion: 1,
  players: [],
  matches: [],
  formations: [],
  lineupPatterns: [],
  liveMatch: null,
  settings: { season: '' }
};

const $ = (id) => document.getElementById(id);

function openDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(STORE)) database.createObjectStore(STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function loadState() {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readonly');
    const req = tx.objectStore(STORE).get(KEY);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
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
  document.querySelectorAll('.tab').forEach(button => button.classList.toggle('active', button.dataset.tab === tab));
  document.querySelectorAll('.view').forEach(view => view.classList.toggle('active', view.id === `view-${tab}`));
}

function renderPlayers() {
  const root = $('player-groups');
  root.innerHTML = '';
  $('empty-players').classList.toggle('hidden', state.players.length > 0);

  POSITIONS.forEach(position => {
    const players = state.players
      .filter(player => player.position === position && player.status === '在籍中')
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));

    if (!players.length) return;
    const group = document.createElement('section');
    group.className = 'player-group';
    const heading = document.createElement('button');
    heading.className = 'group-title';
    heading.innerHTML = `<span>${position}</span><span>${players.length}人　⌄</span>`;
    const list = document.createElement('div');

    heading.addEventListener('click', () => list.classList.toggle('hidden'));
    players.forEach(player => {
      const row = document.createElement('div');
      row.className = 'player-row';
      row.innerHTML = `
        <span class="number">${player.jerseyNumber}</span>
        <div class="player-main"><div class="player-name"></div><div class="player-meta">${position} ・ 在籍中</div></div>
        <div class="row-actions"><button class="small edit">編集</button><button class="small delete">削除</button></div>`;
      row.querySelector('.player-name').textContent = player.name;
      row.querySelector('.edit').addEventListener('click', () => openPlayerForm(player));
      row.querySelector('.delete').addEventListener('click', () => deletePlayer(player.id));
      list.appendChild(row);
    });
    group.append(heading, list);
    root.appendChild(group);
  });
}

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

async function deletePlayer(id) {
  const player = state.players.find(item => item.id === id);
  if (!player || !confirm(`「${player.name}」を退団・引退扱いにしますか？\n過去の試合記録は保持されます。`)) return;
  player.status = '退団・引退';
  player.departureSeason = state.settings.season || '';
  await saveState();
  renderPlayers();
}

async function savePlayer(event) {
  event.preventDefault();
  const id = $('player-id').value;
  const name = $('player-name').value.trim();
  const jerseyNumber = Number($('player-number').value);
  const position = $('player-position').value;

  if (!name) return alert('選手名を入力してください。');
  if (!Number.isInteger(jerseyNumber) || jerseyNumber < 1 || jerseyNumber > 99) return alert('背番号は1〜99の整数で入力してください。');
  const duplicate = state.players.find(p => p.status === '在籍中' && p.jerseyNumber === jerseyNumber && p.id !== id);
  if (duplicate) return alert(`背番号${jerseyNumber}は「${duplicate.name}」が使用しています。`);

  if (id) {
    const player = state.players.find(p => p.id === id);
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
      sortOrder: state.players.filter(p => p.position === position && p.status === '在籍中').length,
      createdAt: new Date().toISOString(),
      statsStartAt: null
    });
  }

  await saveState();
  closePlayerForm();
  renderPlayers();
}

function exportBackup() {
  const payload = {
    app: 'player-rating-manager-new',
    backupVersion: 1,
    exportedAt: new Date().toISOString(),
    data: state
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `player-rating-backup-${new Date().toISOString().slice(0,10)}.json`;
  link.click();
  URL.revokeObjectURL(url);
}

async function importBackup() {
  const file = $('import-file').files[0];
  if (!file) return alert('先にバックアップファイルを選択してください。');
  if (!confirm('現在の新アプリのデータを、選択したバックアップの内容に置き換えます。よろしいですか？')) return;
  try {
    const parsed = JSON.parse(await file.text());
    if (parsed.app !== 'player-rating-manager-new' || parsed.backupVersion !== 1 || !parsed.data || !Array.isArray(parsed.data.players) || !Array.isArray(parsed.data.matches)) {
      throw new Error('このアプリの有効なバックアップではありません。');
    }
    state = {
      schemaVersion: 1,
      players: parsed.data.players,
      matches: parsed.data.matches,
      formations: Array.isArray(parsed.data.formations) ? parsed.data.formations : [],
      lineupPatterns: Array.isArray(parsed.data.lineupPatterns) ? parsed.data.lineupPatterns : [],
      liveMatch: parsed.data.liveMatch || null,
      settings: parsed.data.settings || {}
    };
    await saveState();
    renderPlayers();
    alert('バックアップを復元しました。');
  } catch (error) {
    alert(`復元できませんでした。\n${error.message}`);
  }
}

function bindEvents() {
  document.querySelectorAll('.tab').forEach(button => button.addEventListener('click', () => switchTab(button.dataset.tab)));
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
    if (saved && saved.schemaVersion === 1) state = saved;
    bindEvents();
    renderPlayers();
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('./sw.js').catch(error => console.warn('Service Worker registration failed:', error));
    }
  } catch (error) {
    console.error(error);
    alert('アプリの初期化に失敗しました。ブラウザのIndexedDB利用設定を確認してください。');
  }
}

document.addEventListener('DOMContentLoaded', init);
