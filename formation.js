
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
      '駒をタップしてポジションを変更、ドラッグして位置を調整できます。変更後は「配置を保存」を押してください。';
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

      marker.dataset.position = player.position;
      marker.addEventListener('pointerdown', event => {
        if(dragging)return;
        dragging={marker,index,pointerId:event.pointerId,x:event.clientX,y:event.clientY,moved:false};
        marker.setPointerCapture(event.pointerId);
      });
      marker.addEventListener('pointermove', event => {
        if(!dragging||dragging.marker!==marker||dragging.pointerId!==event.pointerId)return;
        if(Math.hypot(event.clientX-dragging.x,event.clientY-dragging.y)>8)dragging.moved=true;
        if(dragging.moved)moveMarker(event,pitch,marker,formation,index);
      });
      marker.addEventListener('pointerup', event => {
        if(!dragging||dragging.marker!==marker||dragging.pointerId!==event.pointerId)return;
        const moved=dragging.moved||Math.hypot(event.clientX-dragging.x,event.clientY-dragging.y)>8;dragging=null;
        if(moved)return;
        const dlg=document.createElement('dialog');dlg.className='formation-position-dialog';
        const h=document.createElement('h3');h.textContent='ポジションを変更';dlg.append(h);
        for(const p of ['FW','MF','DF','GK']){const b=button(p,()=>{player.position=p;position.textContent=p;marker.dataset.position=p;dlg.close();});dlg.append(b);}
        dlg.append(button('キャンセル',()=>dlg.close()));dlg.addEventListener('close',()=>dlg.remove(),{once:true});document.body.append(dlg);dlg.showModal();
      });
      marker.addEventListener('pointercancel', event => {if(dragging?.pointerId===event.pointerId)dragging=null;});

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


  let matchLayout = null;
  let patternId = '';
  const valid = layout => layout && Array.isArray(layout.positions) && layout.positions.length === 11;
  function layoutOf(template) {
    return { templateId: template.id, name: template.name, positions: clone(template.positions) };
  }
  function defaultLayout() {
    ensureFormations();
    return layoutOf(state.formations[0]);
  }
  function button(label, fn) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'secondary'; b.textContent = label;
    b.addEventListener('click', fn); return b;
  }
  function pitchFor(layout, players, editable, onMove = saveMatchDraft) {
    const pitch = document.createElement('div');
    pitch.className = 'formation-pitch';
    if (!editable) pitch.style.touchAction = 'auto';
    ['formation-center-circle','formation-box-top','formation-box-bottom'].forEach(c => {
      const e = document.createElement('div'); e.className = c; pitch.appendChild(e);
    });
    layout.positions.forEach((slot,i) => {
      const p = players[i];
      const marker = document.createElement('div');
      marker.className = 'formation-player';
      Object.assign(marker.style,{left:`${slot.x}%`,top:`${slot.y}%`,width:'64px',height:'38px',borderRadius:'9px',overflow:'hidden'});
      const name = document.createElement('span');
      name.style.cssText = 'max-width:60px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap';
      name.textContent = p ? `${p.jerseyNumber} ${p.name}` : '未選択';
      const pos = document.createElement('small'); pos.textContent = slot.position;
      marker.append(name,pos); pitch.appendChild(marker);
      if (!editable) return;
      let active = null;
      marker.addEventListener('pointerdown', e => { active=e.pointerId; marker.setPointerCapture(active); });
      marker.addEventListener('pointermove', e => {
        if(active !== e.pointerId) return;
        const r=pitch.getBoundingClientRect();
        const mx= Math.min(49, 34/r.width*100), my=Math.min(49,21/r.height*100);
        slot.x=Math.max(mx,Math.min(100-mx,(e.clientX-r.left)/r.width*100));
        slot.y=Math.max(my,Math.min(100-my,(e.clientY-r.top)/r.height*100));
        marker.style.left=`${slot.x}%`; marker.style.top=`${slot.y}%`;
      });
      const end = e => { if(active !== e.pointerId) return; active=null; onMove(); };
      marker.addEventListener('pointerup',end); marker.addEventListener('pointercancel',end);
    });
    return pitch;
  }
  function applyMembers(starters, bench) {
    const active = new Set(getActivePlayers().map(p=>p.id));
    const used = new Set(); let missing=0;
    const clean = id => { if(!id) return ''; if(!active.has(id)||used.has(id)){missing++;return '';} used.add(id);return id; };
    const ids=Array.from({length:11},(_,i)=>clean(starters[i]));
    const subs=Array.from({length:7},(_,i)=>clean(bench[i]));
    renderStarterSlots();
    [...$('match-starters').querySelectorAll('select')].forEach((s,i)=>s.value=ids[i]);
    renderBenchSlots(subs);
    saveMatchDraft(); refreshMatchFormation();
    if(missing) alert(`${missing}人は在籍中ではないか重複しているため除外しました。`);
  }
  function autoArrange(ids) {
    const remaining=ids.filter(Boolean); const result=Array(11).fill('');
    matchLayout.positions.forEach((slot,i)=>{
      const j=remaining.findIndex(id=>state.players.find(p=>p.id===id)?.position===slot.position);
      if(j>=0) result[i]=remaining.splice(j,1)[0];
    });
    return result.map(id=>id||remaining.shift()||'');
  }
  // 新規保存・上書きで共通の入力検証とスナップショット作成を行う。
  function capturePatternMembers() {
    const {starters,bench:slots} = getMatchSelections();
    const bench = slots.filter(Boolean);
    if (starters.length !== 11 || starters.some(id => !id)) {
      alert('スタメン11人を選択してください。');
      return null;
    }
    const ids = [...starters,...bench];
    const active = new Set(getActivePlayers().map(p => p.id));
    if (bench.length > 7 || new Set(ids).size !== ids.length || ids.some(id => !active.has(id))) {
      alert('在籍中の選手を重複なく選択してください。ベンチは最大7人です。');
      return null;
    }
    if (!valid(matchLayout)) {
      alert('フォーメーションを選択してください。');
      return null;
    }
    return {
      formation: clone(matchLayout),
      starters: starters.map(playerId => ({playerId})),
      bench: bench.map(playerId => ({playerId}))
    };
  }
  let patternSaving = false;
  async function storePattern(overwrite) {
    if (patternSaving || state.liveMatch) return;
    const target = overwrite ? state.lineupPatterns.find(p => p.id === patternId) : null;
    if (overwrite && !target) {
      alert('上書きする登録パターンを選択してください。');
      return;
    }
    const members = capturePatternMembers();
    if (!members) return;
    let name;
    if (overwrite) {
      if (!confirm(`「${target.name}」を現在のフォーメーション・スタメン・ベンチで上書きしますか？\nパターン名と過去の試合記録は変更されません。`)) return;
    } else {
      name = prompt('パターン名を入力してください。')?.trim();
      if (!name) return;
      if (state.lineupPatterns.some(p => p.name === name)) {
        alert('同じ名前のパターンがあります。上書きする場合は対象のパターンを選択してください。');
        return;
      }
    }
    const previousId = patternId;
    const previous = overwrite ? clone(target) : null;
    const saved = overwrite ? target : {id:createId(),name};
    patternSaving = true;
    Object.assign(saved,members);
    if (!overwrite) state.lineupPatterns.push(saved);
    patternId = saved.id;
    try {
      await saveState();
    } catch (error) {
      if (overwrite) Object.assign(target,previous);
      else state.lineupPatterns = state.lineupPatterns.filter(p => p.id !== saved.id);
      patternId = previousId;
      alert('パターンの保存に失敗しました。もう一度お試しください。');
      return;
    } finally {
      patternSaving = false;
      refreshMatchFormation();
    }
    alert(overwrite ? 'パターンを上書きしました。' : 'パターンを保存しました。');
  }
  function refreshMatchFormation() {
    if (!$('match-starters') || !$('match-setup')) return;
    if (!valid(matchLayout)) matchLayout=defaultLayout();
    let root=$('match-formation-editor');
    if(!root){root=document.createElement('div');root.id='match-formation-editor';$('match-starters').before(root);}
    root.replaceChildren();
    const title=document.createElement('h3');title.textContent='フォーメーション・配置';root.appendChild(title);
    const select=document.createElement('select');
    state.formations.forEach(t=>select.add(new Option(t.name,t.id)));
    if(!state.formations.some(t=>t.id===matchLayout.templateId)) select.add(new Option(matchLayout.name+'（保存済み）','saved'));
    select.value=state.formations.some(t=>t.id===matchLayout.templateId)?matchLayout.templateId:'saved';
    select.addEventListener('change',()=>{
      const t=state.formations.find(t=>t.id===select.value);if(!t)return;
      const {starters,bench}=getMatchSelections();matchLayout=layoutOf(t);applyMembers(autoArrange(starters),bench);
    });
    root.appendChild(select);
    const {starters,bench}=getMatchSelections();
    root.appendChild(pitchFor(matchLayout,starters.map(id=>state.players.find(p=>p.id===id)),true));
    root.appendChild(button('ポジションに合わせて自動配置',()=>applyMembers(autoArrange(starters),bench)));
    const note=document.createElement('p');note.textContent='選手を選択するとピッチに反映されます。指で配置を移動できます。';root.appendChild(note);
    [...$('match-starters').querySelectorAll('label')].forEach((row,i)=>{
      if(row.firstChild?.nodeType===3) row.firstChild.textContent=`${matchLayout.positions[i]?.position||''} ${i+1}`;
    });
    const patterns=document.createElement('select');patterns.add(new Option('登録パターンを選択',''));
    (state.lineupPatterns||[]).filter(p=>valid(p.formation)).forEach(p=>patterns.add(new Option(p.name,p.id)));
    patterns.value=patternId;
    patternId=patterns.value;
    const controls=document.createElement('div');controls.className='formation-controls';
    const saveNew=button('パターンを保存',()=>storePattern(false));
    const overwrite=button('選択したパターンを上書き',()=>storePattern(true));
    const load=button('パターンを読み込む',()=>{
      if(patternSaving)return;
      const p=state.lineupPatterns.find(p=>p.id===patternId);if(!p||!valid(p.formation))return;
      if(!confirm('現在のスタメン・ベンチ・配置を置き換えますか？'))return;
      matchLayout=clone(p.formation);
      applyMembers((p.starters||[]).map(x=>x?.playerId),(p.bench||[]).map(x=>x?.playerId));
    });
    const remove=button('パターンを削除',async()=>{
      if(patternSaving)return;
      if(!patternId||!confirm('選択したパターンを削除しますか？'))return;
      state.lineupPatterns=state.lineupPatterns.filter(p=>p.id!==patternId);patternId='';await saveState();refreshMatchFormation();
    });
    const syncButtons=()=>{
      saveNew.disabled=patternSaving;
      overwrite.disabled=load.disabled=remove.disabled=patternSaving||!patternId;
    };
    patterns.addEventListener('change',()=>{patternId=patterns.value;syncButtons();});
    syncButtons();
    root.appendChild(patterns);
    controls.append(saveNew,overwrite,load,remove);
    root.appendChild(controls);
  }
  window.getMatchFormation=()=>valid(matchLayout)?clone(matchLayout):null;
  window.matchSlotPosition=i=>matchLayout?.positions[i]?.position||'';
  window.refreshMatchFormation=()=>{refreshMatchFormation();refreshMatchSelects();};
  window.restoreMatchFormation=()=>{
    matchLayout=valid(state.matchDraft?.formation)?clone(state.matchDraft.formation):defaultLayout();
    refreshMatchFormation();refreshMatchSelects();
  };
  window.appendMatchFormation=(root,match)=>{
    if(!valid(match.formation))return;
    const h=document.createElement('h3');h.textContent=`開始時のフォーメーション：${match.formation.name}`;root.append(h,pitchFor(match.formation,match.formation.positions.map((s,i)=>match.starters.find(p=>p.formationSlot===i)),false));
  };
  window.initFormationFeature = function() {
    ensureFormations();
    render();
    saveState().catch(error => {
      console.error('フォーメーション初期化の保存に失敗しました:', error);
    });
  };

  window.createRecordEditPitch = (layout, players) => pitchFor(layout, players, true, () => {});
  window.renderFormationManager = render;
})();
