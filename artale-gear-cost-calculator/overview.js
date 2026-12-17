// ============================================================
// 一覽模式 (full-screen gear overview sheet)
// Shares the worn-gear store with the swap form (see script.js:
// worn, saveWorn, syncPlansFromWorn, normalizeWornRow, computeEquipTotals).
// 純能力值 / 楓葉祝福 / 套服 are the same settings as the main panel, and
// 角色數值 totals are derived from this sheet.
// ============================================================
(function () {
  const OV_STATS = ['str', 'dex', 'int', 'luk'];

  // Order: 帽子 上衣(/套服) 下衣 鞋子 手套 武器 盾牌 披風 耳環 眼飾 臉飾 項鍊 肩膀 腰帶 勳章
  //        + 祝福技能 / 三曜淬鍊 (attack only)
  const OV_ROWS = [
    { id: 'hat',      name: '帽子', icon: '🎩' },
    { id: 'top',      name: '上衣', icon: '👕', overallName: '套服', overallIcon: '👔' },
    { id: 'bottom',   name: '下衣', icon: '👖' },
    { id: 'shoe',     name: '鞋子', icon: '👟' },
    { id: 'glove',    name: '手套', icon: '🧤' },
    { id: 'weapon',   name: '武器', icon: '⚔️' },
    { id: 'shield',   name: '盾牌', icon: '🛡️' },
    { id: 'cape',     name: '披風', icon: '🧣' },
    { id: 'earring',  name: '耳環', icon: '✨' },
    { id: 'eye',      name: '眼飾', icon: '👓' },
    { id: 'face',     name: '臉飾', icon: '🎭' },
    { id: 'pendant',  name: '項鍊', icon: '📿' },
    { id: 'shoulder', name: '肩膀', icon: '🦺' },
    { id: 'belt',     name: '腰帶', icon: '⛓️' },
    { id: 'medal',    name: '勳章', icon: '🏅' },
    { id: 'blessing', name: '祝福技能', icon: '🌟', atkOnly: true, hint: '帳號祝福技能 (0~10)' },
    { id: 'refine',   name: '三曜淬鍊', icon: '🔆', atkOnly: true, hint: '0~4' },
  ];

  // Ring slots exist only as swap plans (not tracked by the sheet)
  const RING_ROWS = [
    { id: 'ring1', name: '戒指1', icon: '💍' },
    { id: 'ring2', name: '戒指2', icon: '💍' },
    { id: 'ring3', name: '戒指3', icon: '💍' },
    { id: 'ring4', name: '戒指4', icon: '💍' },
  ];

  const BUFFS = { snow: 20, inspire: 8 };
  const STAT_MAX = 999;
  const MW_MAX = 30;

  let modal, tbody, statusEl, jobHint, mwEnabledEl, mwLevelEl, mwInfoEl;
  let viewBtn, footerEdit, footerPlan;
  let dirty = false;
  let state = null;
  let view = 'current'; // 'current' | 'plan'

  // ---------- helpers ----------
  function toInt(v) {
    const n = parseInt(v, 10);
    return isNaN(n) || n < 0 ? 0 : n;
  }

  function toPrice(v) {
    const n = parseFloat(v);
    return isNaN(n) || n < 0 ? 0 : n;
  }

  function formatPrice(wan) {
    if (wan >= 10000) return Number((wan / 10000).toFixed(2)) + ' 億';
    return Number(wan.toFixed(2)) + ' 萬';
  }

  function signed(n) {
    return (n >= 0 ? '+' : '') + n;
  }

  function planCostInWan(p) {
    const c = parseFloat(p.cost) || 0;
    return p.costUnit === 'yi' ? c * 10000 : c;
  }

  function statMax(id) {
    return ATK_ONLY_CAPS[id] !== undefined ? ATK_ONLY_CAPS[id] : STAT_MAX;
  }

  // The worn-store key behind a sheet row (上衣 / 套服 are stored separately)
  function rowKey(id) {
    return id === 'top' && state.overall ? 'overall' : id;
  }

  function isRowActive(id) {
    return !(id === 'bottom' && state.overall);
  }

  function planFor(key) {
    const p = plans[key];
    return p && p.cur && p.tgt ? p : null;
  }

  // Swap plans that apply with the draft's 套服 setting (rings included)
  function activePlanIds() {
    return Object.keys(plans).filter(id => planFor(id) && isWornSlotCounted(id, state.overall));
  }

  // Snapshot the shared stores into an editable draft
  function loadState() {
    const rows = {};
    WORN_SLOTS.forEach(id => { rows[id] = normalizeWornRow(worn.rows[id], id); });
    return {
      rows,
      overall: !!isOverallMode,
      base: {
        str: toInt(strBase.value), dex: toInt(dexBase.value),
        int: toInt(intBase.value), luk: toInt(lukBase.value),
      },
      mwEnabled: mwEnabled.checked,
      mwLevel: Math.min(MW_MAX, toInt(mwLevel.value)) || MW_MAX,
      buffs: { snow: !!worn.buffs.snow, inspire: !!worn.buffs.inspire },
    };
  }

  // Commit the draft back to the shared stores and refresh the main page
  function saveState() {
    try {
      worn.rows = {};
      WORN_SLOTS.forEach(id => { worn.rows[id] = normalizeWornRow(state.rows[id], id); });
      worn.buffs = { snow: state.buffs.snow, inspire: state.buffs.inspire };
      saveWorn();
      syncPlansFromWorn();

      strBase.value = state.base.str;
      dexBase.value = state.base.dex;
      intBase.value = state.base.int;
      lukBase.value = state.base.luk;
      mwEnabled.checked = state.mwEnabled;
      mwLevel.value = state.mwLevel;

      if (isOverallMode !== state.overall) {
        isOverallMode = state.overall;
        overallCheck.checked = state.overall;
        applyOverallMode();
      }
      refreshFromWorn(); // 角色數值 extras, WATK, grid, ranking
    } catch (e) {
      setStatus('儲存失敗（瀏覽器無法寫入）', 'error');
      return;
    }

    refreshSwapForm();
    dirty = false;
    const t = new Date();
    setStatus('已儲存 ' + String(t.getHours()).padStart(2, '0') + ':' + String(t.getMinutes()).padStart(2, '0'), 'saved');
  }

  // Re-open the swap form so its「目前裝備」shows the saved values
  function refreshSwapForm() {
    if (!activeSlotId) return;
    let slot = activeSlotId;
    if (slot === 'top' && isOverallMode) slot = 'overall';
    else if (slot === 'overall' && !isOverallMode) slot = 'top';
    activeSlotId = null;
    document.querySelectorAll('.equip-slot').forEach(el => el.classList.remove('active'));
    swapForm.style.display = 'none';
    swapPlaceholder.style.display = '';
    if (!(slot === 'bottom' && isOverallMode)) onSlotClick(slot);
  }

  function setStatus(text, kind) {
    statusEl.textContent = text;
    statusEl.dataset.kind = kind || '';
  }

  function markDirty() {
    dirty = true;
    setStatus('有未儲存的變更', 'dirty');
  }

  // ---------- calculations ----------
  function addTotals(equip) {
    const pct = state.mwEnabled && state.mwLevel > 0 ? Math.ceil(state.mwLevel / 2) : 0;
    const mw = {};
    OV_STATS.forEach(k => { mw[k] = Math.floor(state.base[k] * pct / 100); });
    const buffAtk = Object.keys(BUFFS).reduce((s, id) => s + (state.buffs[id] ? BUFFS[id] : 0), 0);
    const total = {};
    OV_STATS.forEach(k => { total[k] = equip[k] + state.base[k] + mw[k]; });
    total.watk = equip.watk + buffAtk;
    return { equip, mw, buffAtk, total };
  }

  function calcCurrent() {
    return addTotals(computeEquipTotals(state.rows, state.overall));
  }

  // After applying every active swap plan to the draft
  function calcAfter() {
    const before = calcCurrent();
    const equip = Object.assign({}, before.equip);
    let cost = 0;
    activePlanIds().forEach(id => {
      const p = plans[id];
      let cur;
      if (WORN_SLOTS.includes(id)) {
        const r = state.rows[id];
        cur = r.unworn ? { str: 0, dex: 0, int: 0, luk: 0, watk: 0 } : r;
      } else {
        cur = effectiveCur(p.cur);
      }
      OV_STATS.forEach(k => { equip[k] += (p.tgt[k] || 0) - (cur[k] || 0); });
      equip.watk += (p.tgt.watk || 0) - (cur.watk || 0);
      cost += planCostInWan(p);
    });
    const after = addTotals(equip);
    after.cost = cost;
    return { before, after };
  }

  // Clean (no-buff) max attack before / after the swaps
  function calcAtkChange(before, after) {
    const job = getSelectedJob();
    const weapon = getSelectedWeapon();
    if (!job || !weapon) return null;
    const pick = t => ({
      main: t[job.main_stat.toLowerCase()] || 0,
      sec: job.secondary_stat === 'STR+DEX' ? t.str + t.dex : (t[job.secondary_stat.toLowerCase()] || 0),
    });
    const b = pick(before.total);
    const a = pick(after.total);
    const mult = weapon.max_multiplier;
    const atkBefore = calcMaxAtk(b.main, b.sec, mult, before.equip.watk);
    const atkAfter = calcMaxAtk(a.main, a.sec, mult, after.equip.watk);
    return {
      atkBefore, atkAfter, delta: atkAfter - atkBefore,
      buffedBefore: calcMaxAtk(b.main, b.sec, mult, before.total.watk),
      buffedAfter: calcMaxAtk(a.main, a.sec, mult, after.total.watk),
    };
  }

  // ---------- rendering ----------
  function cellInput(field, value, opts) {
    const o = opts || {};
    return '<div class="swap-stat-cell"><input type="text" data-field="' + field + '" value="' + value + '"' +
      ' inputmode="' + (o.decimal ? 'decimal' : 'numeric') + '"' + (o.disabled ? ' disabled' : '') + '></div>';
  }

  function priceCell(d, disabled) {
    return '<div class="ov-price">' + cellInput('price', d.price, { decimal: true, disabled }) +
      '<select data-field="priceUnit"' + (disabled ? ' disabled' : '') + '>' +
      '<option value="wan"' + (d.priceUnit === 'yi' ? '' : ' selected') + '>萬</option>' +
      '<option value="yi"' + (d.priceUnit === 'yi' ? ' selected' : '') + '>億</option>' +
      '</select></div>';
  }

  function slotHeader(icon, name, extra) {
    return '<th scope="row" class="ov-col-slot"><span class="ov-slot"><span class="slot-icon">' + icon + '</span>' +
      '<span class="ov-slot-name">' + name + '</span></span>' + (extra || '') + '</th>';
  }

  const NA = '<span class="ov-na">—</span>';

  function renderCurrentBody() {
    let html = '';
    OV_ROWS.forEach(r => {
      const key = rowKey(r.id);
      const d = state.rows[key];
      const isTop = r.id === 'top';
      const inactive = !isRowActive(r.id);
      const name = isTop && state.overall ? r.overallName : r.name;
      const icon = isTop && state.overall ? r.overallIcon : r.icon;
      const cls = [
        inactive ? 'ov-row-disabled' : '',
        r.atkOnly ? 'ov-row-atkonly' : '',
        r.id === 'blessing' ? 'ov-row-first-skill' : '',
        !inactive && planFor(key) ? 'ov-row-plan' : '',
        !inactive && d.unworn ? 'ov-row-unworn' : '',
      ].filter(Boolean).join(' ');

      html += '<tr data-row="' + key + '" class="' + cls + '">';
      html += slotHeader(icon, name, isTop
        ? '<label class="checkbox-row ov-overall-toggle"><input type="checkbox" id="ov-overall-check"' +
          (state.overall ? ' checked' : '') + '><span>套服</span></label>'
        : '');
      OV_STATS.forEach(k => {
        html += '<td data-stat="' + k + '">' + (r.atkOnly ? NA : cellInput(k, d[k], { disabled: inactive })) + '</td>';
      });
      html += '<td>' + cellInput('watk', d.watk, { disabled: inactive }) + '</td>';
      html += '<td class="ov-col-note"><div class="swap-stat-cell"><input type="text" class="ov-note" data-field="note" maxlength="40"' +
        ' placeholder="' + (r.hint || '') + '"' + (inactive ? ' disabled' : '') + '></div></td>';
      html += '<td class="ov-col-unworn">' + (r.atkOnly ? '' :
        '<input type="checkbox" data-field="unworn" title="未穿戴"' + (d.unworn ? ' checked' : '') + (inactive ? ' disabled' : '') + '>') + '</td>';
      html += '<td class="ov-col-price">' + (r.atkOnly ? NA : priceCell(d, inactive)) + '</td>';
      html += '</tr>';
    });
    tbody.innerHTML = html;

    // Note text is user content — assign via .value, never through innerHTML
    tbody.querySelectorAll('tr[data-row]').forEach(tr => {
      tr.querySelector('input[data-field="note"]').value = state.rows[tr.dataset.row].note;
    });
  }

  function valueCell(v, statKey) {
    return '<td' + (statKey ? ' data-stat="' + statKey + '"' : '') + '><span class="ov-val">' + v + '</span></td>';
  }

  function renderPlanBody() {
    let html = '';
    const rows = OV_ROWS.slice(0, OV_ROWS.length - 2)
      .concat(RING_ROWS.filter(r => planFor(r.id) && activePlanIds().includes(r.id)))
      .concat(OV_ROWS.slice(-2));
    const notes = [];

    rows.forEach(r => {
      const key = r.atkOnly || RING_ROWS.includes(r) ? r.id : rowKey(r.id);
      const isTop = r.id === 'top';
      const inactive = !isRowActive(r.id);
      const name = isTop && state.overall ? r.overallName : r.name;
      const icon = isTop && state.overall ? r.overallIcon : r.icon;
      const p = !inactive && activePlanIds().includes(key) ? plans[key] : null;
      const d = p ? p.tgt : (state.rows[key] || {});
      const unworn = !p && !inactive && state.rows[key] && state.rows[key].unworn;
      const cls = [
        inactive ? 'ov-row-disabled' : '',
        r.id === 'blessing' ? 'ov-row-first-skill' : '',
        p ? 'ov-row-plan' : '',
        unworn ? 'ov-row-unworn' : '',
      ].filter(Boolean).join(' ');

      html += '<tr data-row="' + key + '" class="' + cls + '">' + slotHeader(icon, name);
      OV_STATS.forEach(k => { html += r.atkOnly ? '<td data-stat="' + k + '">' + NA + '</td>' : valueCell(d[k] || 0, k); });
      html += valueCell(d.watk || 0);
      html += '<td class="ov-col-note">' + (p ? '<span class="ov-plan-tag">更換目標</span>' : '<span class="ov-val ov-note-text"></span>') + '</td>';
      html += '<td class="ov-col-unworn">' + (unworn ? '<span class="ov-na">未穿戴</span>' : '') + '</td>';
      html += '<td class="ov-col-price">' + (p ? '<span class="ov-val ov-plan-cost">' + formatPrice(planCostInWan(p)) + '</span>' : NA) + '</td>';
      html += '</tr>';
      if (!p && state.rows[key]) notes.push([key, state.rows[key].note]);
    });
    tbody.innerHTML = html;
    notes.forEach(([key, note]) => {
      const el = tbody.querySelector('tr[data-row="' + key + '"] .ov-note-text');
      if (el) el.textContent = note;
    });
  }

  function renderBody() {
    if (view === 'plan') renderPlanBody();
    else renderCurrentBody();
  }

  function renderSummaryInputs() {
    const locked = view === 'plan';
    modal.querySelectorAll('[data-base]').forEach(el => { el.value = state.base[el.dataset.base]; el.disabled = locked; });
    mwEnabledEl.checked = state.mwEnabled;
    mwEnabledEl.disabled = locked;
    mwLevelEl.value = state.mwLevel;
    mwLevelEl.disabled = locked;
    modal.querySelectorAll('[data-buff]').forEach(el => { el.checked = !!state.buffs[el.dataset.buff]; el.disabled = locked; });
  }

  function setOut(key, text) {
    const el = modal.querySelector('[data-out="' + key + '"]');
    if (el) el.textContent = text;
  }

  function updateOutputs() {
    if (view === 'plan') updatePlanOutputs();
    else updateCurrentOutputs();
    updateMwInfo();
  }

  function updateCurrentOutputs() {
    const t = calcCurrent();
    OV_STATS.forEach(k => {
      setOut('equip-' + k, t.equip[k]);
      setOut('total-' + k, t.total[k]);
      setOut('detail-' + k, '(' + state.base[k] + ' + 裝備 ' + t.equip[k] + ' + 楓祝 ' + t.mw[k] + ')');
    });
    setOut('equip-watk', t.equip.watk);
    setOut('equip-price-label', '總造價');
    setOut('equip-price', formatPrice(t.equip.price));
    setOut('total-watk', t.total.watk);
    setOut('total-price-label', '總造價:');
    setOut('total-price', formatPrice(t.equip.price));

    const atk = calcAtkChange(t, t);
    setOut('atk-clean', atk ? atk.atkBefore : '-');
    setOut('atk-buffed', atk ? atk.buffedBefore : '-');
  }

  function updatePlanOutputs() {
    const { before, after } = calcAfter();
    OV_STATS.forEach(k => {
      setOut('equip-' + k, after.equip[k]);
      setOut('total-' + k, after.total[k]);
      setOut('detail-' + k, '(目前 ' + before.total[k] + '，' + signed(after.total[k] - before.total[k]) + ')');
    });
    setOut('equip-watk', after.equip.watk);
    setOut('equip-price-label', '更換成本');
    setOut('equip-price', formatPrice(after.cost));
    setOut('total-watk', after.total.watk + ' (' + signed(after.total.watk - before.total.watk) + ')');
    setOut('total-price-label', '更換成本:');
    setOut('total-price', formatPrice(after.cost));

    const atk = calcAtkChange(before, after);
    setOut('atk-clean', atk ? atk.atkAfter + ' (' + signed(atk.delta) + ')' : '-');
    setOut('atk-buffed', atk ? atk.buffedAfter + ' (' + signed(atk.buffedAfter - atk.buffedBefore) + ')' : '-');
    const atkEl = document.getElementById('ov-plan-atk');
    const gainEl = document.getElementById('ov-plan-gain');
    document.getElementById('ov-plan-cost').textContent = formatPrice(after.cost);
    const perEl = document.getElementById('ov-plan-per');
    if (!atk) {
      atkEl.textContent = '請先選擇職業';
      gainEl.textContent = '-';
      perEl.textContent = '-';
      gainEl.className = 'ov-plan-value';
      return;
    }
    atkEl.textContent = atk.atkBefore + ' → ' + atk.atkAfter;
    const pct = atk.atkBefore > 0 ? (atk.delta / atk.atkBefore * 100).toFixed(2) : '0.00';
    gainEl.textContent = signed(atk.delta) + ' (' + (atk.delta >= 0 ? '+' : '') + pct + '%)';
    gainEl.className = 'ov-plan-value ' + (atk.delta > 0 ? 'rank-delta-positive' : atk.delta < 0 ? 'rank-delta-negative' : '');
    perEl.textContent = atk.delta > 0 ? formatPrice(after.cost / atk.delta) : '---';
  }

  // Same wording as the main panel's MW info box
  function updateMwInfo() {
    const pct = Math.ceil((state.mwLevel || MW_MAX) / 2);
    const b = {};
    OV_STATS.forEach(k => { b[k] = Math.floor(state.base[k] * pct / 100); });
    mwInfoEl.innerHTML =
      '楓葉祝福 +' + pct + '%: ' +
      'STR <b>+' + b.str + '</b> ｜ DEX <b>+' + b.dex + '</b> ｜ ' +
      'INT <b>+' + b.int + '</b> ｜ LUK <b>+' + b.luk + '</b>';
    if (state.mwEnabled) mwInfoEl.removeAttribute('data-disabled');
    else mwInfoEl.setAttribute('data-disabled', '');
  }

  function applyJobHighlight() {
    modal.querySelectorAll('[data-stat]').forEach(el => el.classList.remove('stat-main', 'stat-sec'));
    const job = getSelectedJob();
    modal.querySelectorAll('.stat-label').forEach(el => { el.style.opacity = job ? '0.5' : '1'; });
    if (!job) { jobHint.textContent = ''; return; }
    jobHint.textContent = job.name + '｜主屬 ' + job.main_stat + '・副屬 ' + job.secondary_stat;

    const main = job.main_stat.toLowerCase();
    const secs = job.secondary_stat === 'STR+DEX' ? ['str', 'dex'] : [job.secondary_stat.toLowerCase()];
    const mark = (stat, cls, opacity) => {
      modal.querySelectorAll('[data-stat="' + stat + '"]').forEach(el => el.classList.add(cls));
      modal.querySelectorAll('.stat-label.' + stat).forEach(el => { el.style.opacity = opacity; });
    };
    secs.forEach(s => mark(s, 'stat-sec', '0.8'));
    mark(main, 'stat-main', '1');
  }

  function updateViewChrome() {
    const isPlan = view === 'plan';
    const hasPlans = activePlanIds().length > 0;
    viewBtn.textContent = isPlan ? '返回目前裝備' : '預覽更換後';
    viewBtn.disabled = !isPlan && !hasPlans;
    viewBtn.title = hasPlans ? '' : '尚無替換方案（請先在一般模式點選裝備欄新增）';
    viewBtn.classList.toggle('is-active', isPlan);
    modal.classList.toggle('is-plan-view', isPlan);
    document.getElementById('ov-table-title').textContent = isPlan ? '更換後裝備' : '裝備屬性與成本';
    document.getElementById('ov-summary-title').textContent = isPlan ? '更換後能力值' : '能力值統計';
    footerEdit.style.display = isPlan ? 'none' : '';
    footerPlan.style.display = isPlan ? '' : 'none';
  }

  function renderAll() {
    renderBody();
    renderSummaryInputs();
    applyJobHighlight();
    updateViewChrome();
    updateOutputs();
  }

  // ---------- events ----------
  function onInput(e) {
    const el = e.target;
    if (!(el instanceof HTMLInputElement) || view !== 'current') return;

    const tr = el.closest('tr[data-row]');
    if (tr && el.dataset.field && el.type === 'text') {
      const key = tr.dataset.row;
      const row = state.rows[key];
      const f = el.dataset.field;
      if (f === 'note') row.note = el.value;
      else if (f === 'price') row.price = toPrice(el.value);
      else {
        const max = f === 'watk' ? statMax(key) : STAT_MAX;
        validateStatInput(el, max);
        row[f] = Math.min(max, toInt(el.value));
      }
    } else if (el.dataset.base) {
      validateStatInput(el, STAT_MAX);
      state.base[el.dataset.base] = Math.min(STAT_MAX, toInt(el.value));
    } else if (el === mwLevelEl) {
      state.mwLevel = Math.min(MW_MAX, toInt(el.value));
    } else {
      return;
    }
    markDirty();
    updateOutputs();
  }

  // Normalize what's displayed once the user leaves a field
  function onBlur(e) {
    const el = e.target;
    if (!(el instanceof HTMLInputElement) || el.type !== 'text' && el !== mwLevelEl) return;
    const tr = el.closest('tr[data-row]');
    if (tr && el.dataset.field && el.dataset.field !== 'note') {
      el.value = state.rows[tr.dataset.row][el.dataset.field];
    } else if (el.dataset.base) {
      el.value = state.base[el.dataset.base];
    } else if (el === mwLevelEl) {
      if (!state.mwLevel) { state.mwLevel = MW_MAX; updateOutputs(); }
      el.value = state.mwLevel;
    }
  }

  function onChange(e) {
    const el = e.target;
    if (view !== 'current') return;
    const tr = el.closest('tr[data-row]');
    if (el.id === 'ov-overall-check') {
      state.overall = el.checked;
      renderBody();
      applyJobHighlight();
      updateViewChrome();
    } else if (tr && el.dataset.field === 'priceUnit') {
      state.rows[tr.dataset.row].priceUnit = el.value === 'yi' ? 'yi' : 'wan';
    } else if (tr && el.dataset.field === 'unworn') {
      state.rows[tr.dataset.row].unworn = el.checked;
      tr.classList.toggle('ov-row-unworn', el.checked);
    } else if (el === mwEnabledEl) {
      state.mwEnabled = el.checked;
    } else if (el.dataset && el.dataset.buff) {
      state.buffs[el.dataset.buff] = el.checked;
    } else {
      return;
    }
    markDirty();
    updateOutputs();
  }

  function toggleView() {
    view = view === 'plan' ? 'current' : 'plan';
    renderAll();
    modal.querySelector('.ov-modal-body').scrollTop = 0;
  }

  function openModal() {
    state = loadState();
    view = 'current';
    dirty = false;
    setStatus('', '');
    renderAll();
    modal.style.display = '';
    document.documentElement.classList.add('ov-modal-open');
    modal.querySelector('.ov-modal-body').scrollTop = 0;
  }

  function closeModal() {
    if (dirty && !confirm('有未儲存的變更，確定要關閉嗎？')) return;
    modal.style.display = 'none';
    document.documentElement.classList.remove('ov-modal-open');
    dirty = false;
  }

  function clearRows() {
    if (!confirm('確定要清空所有裝備欄位嗎？（純能力值與楓祝設定會保留）')) return;
    WORN_SLOTS.forEach(id => { state.rows[id] = normalizeWornRow(null, id); });
    state.buffs = { snow: false, inspire: false };
    markDirty();
    renderAll();
  }

  function initOverview() {
    modal = document.getElementById('overview-modal');
    tbody = document.getElementById('overview-body');
    statusEl = document.getElementById('overview-status');
    jobHint = document.getElementById('overview-job-hint');
    mwEnabledEl = document.getElementById('ov-mw-enabled');
    mwLevelEl = document.getElementById('ov-mw-level');
    mwInfoEl = document.getElementById('ov-mw-info');
    viewBtn = document.getElementById('overview-view-btn');
    footerEdit = document.getElementById('overview-footer-edit');
    footerPlan = document.getElementById('overview-footer-plan');

    document.getElementById('overview-open-btn').addEventListener('click', openModal);
    document.getElementById('stats-edit-btn').addEventListener('click', openModal);
    document.getElementById('overview-close-btn').addEventListener('click', closeModal);
    document.getElementById('overview-save-btn').addEventListener('click', saveState);
    document.getElementById('overview-clear-btn').addEventListener('click', clearRows);
    viewBtn.addEventListener('click', toggleView);

    modal.addEventListener('input', onInput);
    modal.addEventListener('change', onChange);
    modal.addEventListener('focusout', onBlur);

    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && modal.style.display !== 'none') closeModal();
    });
    window.addEventListener('beforeunload', e => {
      if (dirty && modal.style.display !== 'none') {
        e.preventDefault();
        e.returnValue = '';
      }
    });
  }

  document.addEventListener('DOMContentLoaded', initOverview);
})();
