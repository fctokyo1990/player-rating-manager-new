
'use strict';

// ========================================
// フォーメーション管理
// ========================================

(() => {
  const FORMATIONS = {
    '4-3-3': [
      { position: 'GK', x: 50, y: 91 },
      { position: 'DF', x: 15, y: 72 },
      { position: 'DF', x: 38, y: 76 },
      { position: 'DF', x: 62, y: 76 },
      { position: 'DF', x: 85, y: 72 },
      { position: 'MF', x: 25, y: 51 },
      { position: 'MF', x: 50, y: 57 },
      { position: 'MF', x: 75, y: 51 },
      { position: 'FW', x: 20, y: 22 },
      { position: 'FW', x: 50, y: 15 },
      { position: 'FW', x: 80, y: 22 }
    ],
    '4-4-2': [
      { position: 'GK', x: 50, y: 91 },
      { position: 'DF', x: 15, y: 72 },
      { position: 'DF', x: 38, y: 76 },
      { position: 'DF', x: 62, y: 76 },
      { position: 'DF', x: 85, y: 72 },
      { position: 'MF', x: 15, y: 51 },
      { position: 'MF', x: 38, y: 57 },
      { position: 'MF', x: 62, y: 57 },
      { position: 'MF', x: 85, y: 51 },
      { position: 'FW', x: 35, y: 22 },
      { position: 'FW', x: 65, y: 22 }
    ],
    '4-2-3-1': [
      { position: 'GK', x: 50, y: 91 },
      { position: 'DF', x: 15, y: 72 },
      { position: 'DF', x: 38, y: 76 },
      { position: 'DF', x: 62, y: 76 },
      { position: 'DF', x: 85, y: 72 },
      { position: 'MF', x: 35, y: 61 },
      { position: 'MF', x: 65, y: 61 },
      { position: 'MF', x: 20, y: 39 },
      { position: 'MF', x: 50, y: 34 },
      { position: 'MF', x: 80, y: 39 },
      { position: 'FW', x: 50, y: 15 }
    ]
  };

  let selectedId = null;
  let dragging = null;

  function createId() {
    return crypto.randomUUID();
  }

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function ensureFormations() {
    if (!Array.isArray(state.formations)) {
      state.formations = [];
    }

    if (state.formations.length === 0) {
      Object.entries(FORMATIONS).forEach(([name, positions]) => {
        state.formations.push({
          id: createId(),
          name,
          positions: clone(positions),
          createdAt: new Date().toISOString()
        });
      });
    }

    if (!selectedId && state.formations.length) {
      selectedId = state.formations[0].id;
    }
  }

  function getSelected() {
    return state.formations.find(item => item.id === selectedId);
  }

  function addStyles() {
    if (document.getElementById('formation-style')) return;

    const style = document.createElement('style');
    style.id = 'formation-style';
    style.textContent = `
      #formation-manager {
        padding: 12px 0 30px;
      }

      .formation-section {
        background: white;
        border: 1px solid #e0e8e1;
        border-radius: 12px;
        padding: 12px;
        margin: 12px 0;
      }

      .formation-title {
        font-size: 18px;
        font-weight: 800;
        margin: 6px 0 14px;
      }

      .formation-controls {
        display: flex;
        gap: 7px;
        flex-wrap: wrap;
        margin: 10px 0;
      }

      .formation-controls select {
        flex: 1;
        min-width: 130px;
      }

      .formation-pitch {
        position: relative;
        width: 100%;
        aspect-ratio: 0.72;
        max-height: 620px;
        overflow: hidden;
        border: 3px solid white;
        border-radius: 10px;
        background:
          repeating-linear-gradient(
            0deg,
            #267b43 0%,
            #267b43 10%,
            #2d854b 10%,
            #2d854b 20%
          );
        box-shadow: 0 0 0 1px #d4ddd5;
        touch-action: none;
      }

      .formation-pitch::before {
        content: "";
        position: absolute;
        left: 0;
        right: 0;
        top: 50%;
        border-top: 2px solid rgba(255,255,255,.8);
      }

      .formation-center-circle {
        position: absolute;
        width: 28%;
        aspect-ratio: 1;
        left: 36%;
        top: 36%;
        border: 2px solid rgba(255,255,255,.8);
        border-radius: 50%;
      }

      .formation-box-top,
      .formation-box-bottom {
        position: absolute;
        left: 25%;
        width: 50%;
        height: 14%;
        border: 2px solid rgba(255,255,255,.8);
      }

      .formation-box-top {
        top: 0;
        border-top: 0;
      }

      .formation-box-bottom {
        bottom: 0;
        border-bottom: 0;
      }

      .formation-player {
        position: absolute;
        width: 42px;
        height: 42px;
        border-radius: 50%;
        background: #f8faf8;
        border: 2px solid #173d2a;
        color: #173d2a;
        display: flex;
        align-items: center;
        justify-content: center;
        flex-direction: column;
        transform: translate(-50%, -50%);
        font-size: 10px;
        font-weight: 800;
        z-index: 2;
        user-select: none;
        -webkit-user-select: none;
        touch-action: none;
        cursor: grab;
      }

      .formation-player:active {
        background: #fef3c7;
        z-index: 5;
      }

      .formation-player small {
        font-size: 9px;
        font-weight: 700;
      }

      .formation-note {
        color: #718076;
        font-size: 12px;
        line-height: 1.6;
        margin: 8px 0;
      }

      .formation-empty {
        color: #718076;
        text-align: center;
        padding: 25px 8px;
      }
    `;
    document.head.appendChild(style);
  }

  function render() {
    const root = document.getElementById('formation-manager');
    if (!root) return;

    ensureFormations();
    addStyles();

    root.innerHTML = '';

    const heading = document.createElement('div');
    heading.className = 'formation-title';
    heading.textContent = 'フォーメーション管理';
    root.appendChild(heading);

    const section = document.createElement('div');
    section.className = 'formation-section';

    const select = document.createElement('select');

    state.formations.forEach(item => {
      const option = document.createElement('option');
      option.value = item.id;
      option.textContent = item.name;
      select.appendChild(option);
    });

    select.value = selectedId || '';

    select.addEventListener('change', () => {
      selectedId = select.value;
      render();
    });

    const controls = document.createElement('div');
    controls.className = 'formation-controls';
    controls.appendChild(select);

    const addButton = document.createElement('button');
    addButton.type = 'button';
    addButton.textContent = '新規作成';
    addButton.addEventListener('click', addFormation);

    const renameButton = document.createElement('button');
    renameButton.type = 'button';
    renameButton.className = 'secondary';
    renameButton.textContent = '名前変更';
    renameButton.addEventListener('click', renameFormation);

    const deleteButton = document.createElement('button');
    deleteButton.type = 'button';
    deleteButton.className = 'secondary';
    deleteButton.textContent = '削除';
    deleteButton.addEventListener('click', deleteFormation);

    controls.append(addButton, renameButton, deleteButton);
    section.appendChild(controls);

    const formation = getSelected();

    if (!formation) {
      const empty = document.createElement('div');
      empty.className = 'formation-empty';
      empty.textContent = 'フォーメーションがありません。';
      section.appendChild(empty);
      root.appendChild(section);
      return;
    }

    const note = document.createElement('p');
    note.className = 'formation-note';
    note.textContent =
      '選手の位置を指で動かして調整できます。変更後は「配置を保存」を押してください。';
    section.appendChild(note);

    const pitch = document.createElement('div');
    pitch.className = 'formation-pitch';
    pitch.id = 'formation-pitch';

    const center = document.createElement('div');
    center.className = 'formation-center-circle';

    const topBox = document.createElement('div');
    topBox.className = 'formation-box-top';

    const bottomBox = document.createElement('div');
    bottomBox.className = 'formation-box-bottom';

    pitch.append(center, topBox, bottomBox);

    formation.positions.forEach((player, index) => {
      const marker = document.createElement('div');
      marker.className = 'formation-player';
      marker.dataset.index = index;
      marker.style.left = `${player.x}%`;
      marker.style.top = `${player.y}%`;

      const number = document.createElement('span');
      number.textContent = String(index + 1);

      const position = document.createElement('small');
      position.textContent = player.position;

      marker.append(number, position);

      marker.addEventListener('pointerdown', event => {
        dragging = {
          marker,
          index,
          pointerId: event.pointerId
        };
        marker.setPointerCapture(event.pointerId);
      });

      marker.addEventListener('pointermove', event => {
        if (!dragging || dragging.marker !== marker) return;
        moveMarker(event, pitch, marker, formation, index);
      });

      marker.addEventListener('pointerup', () => {
        dragging = null;
      });

      marker.addEventListener('pointercancel', () => {
        dragging = null;
      });

      pitch.appendChild(marker);
    });

    section.appendChild(pitch);

    const saveButton = document.createElement('button');
    saveButton.type = 'button';
    saveButton.className = 'primary wide';
    saveButton.textContent = '配置を保存';
    saveButton.addEventListener('click', async () => {
      formation.updatedAt = new Date().toISOString();

      try {
        await saveState();
        alert('フォーメーションの配置を保存しました。');
      } catch (error) {
        console.error(error);
        alert('保存に失敗しました。');
      }
    });

    section.appendChild(saveButton);
    root.appendChild(section);
  }

  function moveMarker(event, pitch, marker, formation, index) {
    const rect = pitch.getBoundingClientRect();

    const x = Math.max(
      4,
      Math.min(96, ((event.clientX - rect.left) / rect.width) * 100)
    );

    const y = Math.max(
      3,
      Math.min(97, ((event.clientY - rect.top) / rect.height) * 100)
    );

    formation.positions[index].x = Math.round(x * 10) / 10;
    formation.positions[index].y = Math.round(y * 10) / 10;

    marker.style.left = `${formation.positions[index].x}%`;
    marker.style.top = `${formation.positions[index].y}%`;
  }

  async function addFormation() {
    const name = prompt('フォーメーション名を入力してください。');
    if (name === null) return;

    const trimmed = name.trim();
    if (!trimmed) {
      alert('名前を入力してください。');
      return;
    }

    if (state.formations.some(item => item.name === trimmed)) {
      alert('同じ名前のフォーメーションが存在します。');
      return;
    }

    const base = FORMATIONS['4-3-3'];

    const formation = {
      id: createId(),
      name: trimmed,
      positions: clone(base),
      createdAt: new Date().toISOString()
    };

    state.formations.push(formation);
    selectedId = formation.id;

    await saveState();
    render();
  }

  async function renameFormation() {
    const formation = getSelected();
    if (!formation) return;

    const name = prompt(
      '新しいフォーメーション名を入力してください。',
      formation.name
    );

    if (name === null) return;

    const trimmed = name.trim();
    if (!trimmed) {
      alert('名前を入力してください。');
      return;
    }

    if (state.formations.some(item =>
      item.id !== formation.id && item.name === trimmed
    )) {
      alert('同じ名前のフォーメーションが存在します。');
      return;
    }

    formation.name = trimmed;
    await saveState();
    render();
  }

  async function deleteFormation() {
    const formation = getSelected();
    if (!formation) return;

    if (!confirm(`「${formation.name}」を削除しますか？`)) return;

    state.formations = state.formations.filter(
      item => item.id !== formation.id
    );

    selectedId = state.formations[0]?.id || null;

    await saveState();
    render();
  }

  window.initFormationFeature = function() {
    ensureFormations();
    render();
    saveState().catch(error => {
      console.error('フォーメーション初期化の保存に失敗しました:', error);
    });
  };

  window.renderFormationManager = render;
})();
