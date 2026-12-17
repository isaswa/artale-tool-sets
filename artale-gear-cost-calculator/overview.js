// ============================================================
// 一覽模式 (full-screen gear overview sheet)
// Shares the worn-gear store with the swap form (see script.js:
// worn, saveWorn, syncPlansFromWorn, normalizeWornRow).
// 純能力值 / 楓葉祝福 / 套服 are the same settings as the main panel.
// ============================================================
(function () {
  const OV_STATS = ['str', 'dex', 'int', 'luk'];

  // Order: 帽子 上衣(/套服) 下衣 鞋子 手套 武器 盾牌 披風 耳環 眼飾 臉飾 項鍊 肩膀 腰帶 勳章 + 祝福技能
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
    { id: 'blessing', name: '祝福技能', icon: '🌟', atkOnly: true },
  ];

  const BUFFS = { snow: 20, inspire: 8 };
  const STAT_MAX = 999;
  const MW_MAX = 30;

  let modal, tbody, statusEl, jobHint, mwEnabledEl, mwLevelEl, mwInfoEl;
  let dirty = false;
  let state = null;

  // ---------- helpers ----------
  function toInt(v) {
    const n = parseInt(v, 10);
    return isNaN(n) || n < 0 ? 0 : n;
  }

  function toPrice(v) {
    const n = parseFloat(v);
    return isNaN(n) || n < 0 ? 0 : n;
  }

  function priceInWan(row) {
    return row.priceUnit === 'yi' ? row.price * 10000 : row.price;
  }

  function formatPrice(wan) {
    if (wan >= 10000) return Number((wan / 10000).toFixed(2)) + ' 億';
    return Number(wan.toFixed(2)) + ' 萬';
  }

  // The row key that holds data for a sheet row (上衣 / 套服 are stored separately)
  function rowKey(id) {
    return id === 'top' && state.overall ? 'overall' : id;
  }

  function isRowActive(id) {
    return !(id === 'bottom' && state.overall);
  }

  // Snapshot the shared stores into an editable draft
  function loadState() {
    const rows = {};
    WORN_SLOTS.forEach(id => { rows[id] = normalizeWornRow(worn.rows[id]); });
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
      WORN_SLOTS.forEach(id => { worn.rows[id] = normalizeWornRow(state.rows[id]); });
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
      saveStats();
    } catch (e) {
      setStatus('儲存失敗（瀏覽器無法寫入）', 'error');
      return;
    }

    updateStatTotals();
    updateWATK();
    updateGridDots();
    updateRanking();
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
  function calcTotals() {
    const equip = { str: 0, dex: 0, int: 0, luk: 0, watk: 0, price: 0 };
    OV_ROWS.forEach(r => {
      if (!isRowActive(r.id)) return;
      const d = state.rows[rowKey(r.id)];
      if (!r.atkOnly) {
        OV_STATS.forEach(k => { equip[k] += d[k]; });
        equip.price += priceInWan(d);
      }
      equip.watk += d.watk;
    });
    const pct = state.mwLevel > 0 ? Math.ceil(state.mwLevel / 2) : 0;
    const mw = {};
    OV_STATS.forEach(k => { mw[k] = state.mwEnabled ? Math.floor(state.base[k] * pct / 100) : 0; });
    const buffAtk = Object.keys(BUFFS).reduce((s, id) => s + (state.buffs[id] ? BUFFS[id] : 0), 0);
    const total = {};
    OV_STATS.forEach(k => { total[k] = equip[k] + state.base[k] + mw[k]; });
    total.watk = equip.watk + buffAtk;
    return { equip, mw, pct, buffAtk, total };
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

  function renderBody() {
    let html = '';
    OV_ROWS.forEach(r => {
      const key = rowKey(r.id);
      const d = state.rows[key];
      const isTop = r.id === 'top';
      const inactive = !isRowActive(r.id);
      const name = isTop && state.overall ? r.overallName : r.name;
      const icon = isTop && state.overall ? r.overallIcon : r.icon;
      const cls = (inactive ? 'ov-row-disabled' : '') + (r.atkOnly ? ' ov-row-blessing' : '');

      html += '<tr data-row="' + key + '" class="' + cls.trim() + '">';
      html += '<th scope="row" class="ov-col-slot"><span class="ov-slot"><span class="slot-icon">' + icon + '</span>' +
        '<span class="ov-slot-name">' + name + '</span></span>';
      if (isTop) {
        html += '<label class="checkbox-row ov-overall-toggle"><input type="checkbox" id="ov-overall-check"' +
          (state.overall ? ' checked' : '') + '><span>套服</span></label>';
      }
      html += '</th>';
      OV_STATS.forEach(k => {
        html += '<td data-stat="' + k + '">' + (r.atkOnly ? '<span class="ov-na">—</span>' : cellInput(k, d[k], { disabled: inactive })) + '</td>';
      });
      html += '<td>' + cellInput('watk', d.watk, { disabled: inactive }) + '</td>';
      html += '<td class="ov-col-note"><div class="swap-stat-cell"><input type="text" class="ov-note" data-field="note" maxlength="40"' +
        ' placeholder="' + (r.atkOnly ? '帳號祝福技能' : '') + '"' + (inactive ? ' disabled' : '') + '></div></td>';
      html += '<td class="ov-col-price">' + (r.atkOnly ? '<span class="ov-na">—</span>' : priceCell(d, inactive)) + '</td>';
      html += '</tr>';
    });
    tbody.innerHTML = html;

    // Note text is user content — assign via .value, never through innerHTML
    tbody.querySelectorAll('tr[data-row]').forEach(tr => {
      tr.querySelector('input[data-field="note"]').value = state.rows[tr.dataset.row].note;
    });
  }

  function renderSummaryInputs() {
    modal.querySelectorAll('[data-base]').forEach(el => { el.value = state.base[el.dataset.base]; });
    mwEnabledEl.checked = state.mwEnabled;
    mwLevelEl.value = state.mwLevel;
    modal.querySelectorAll('[data-buff]').forEach(el => { el.checked = !!state.buffs[el.dataset.buff]; });
  }

  function updateOutputs() {
    const t = calcTotals();
    const set = (key, text) => {
      const el = modal.querySelector('[data-out="' + key + '"]');
      if (el) el.textContent = text;
    };
    OV_STATS.forEach(k => {
      set('equip-' + k, t.equip[k]);
      set('total-' + k, t.total[k]);
      set('detail-' + k, '(' + state.base[k] + ' + 裝備 ' + t.equip[k] + ' + 楓祝 ' + t.mw[k] + ')');
    });
    set('equip-watk', t.equip.watk);
    set('equip-price', formatPrice(t.equip.price));
    set('total-watk', t.total.watk + (t.buffAtk ? ' (含補品 +' + t.buffAtk + ')' : ''));
    set('total-price', formatPrice(t.equip.price));

    // Same wording as the main panel's MW info box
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

  function renderAll() {
    renderBody();
    renderSummaryInputs();
    applyJobHighlight();
    updateOutputs();
  }

  // ---------- events ----------
  function onInput(e) {
    const el = e.target;
    if (!(el instanceof HTMLInputElement)) return;

    const tr = el.closest('tr[data-row]');
    if (tr && el.dataset.field) {
      const row = state.rows[tr.dataset.row];
      const f = el.dataset.field;
      if (f === 'note') row.note = el.value;
      else if (f === 'price') row.price = toPrice(el.value);
      else {
        validateStatInput(el, STAT_MAX);
        row[f] = Math.min(STAT_MAX, toInt(el.value));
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
    if (!(el instanceof HTMLInputElement)) return;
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
    const tr = el.closest('tr[data-row]');
    if (el.id === 'ov-overall-check') {
      state.overall = el.checked;
      renderBody();
      applyJobHighlight();
    } else if (tr && el.dataset.field === 'priceUnit') {
      state.rows[tr.dataset.row].priceUnit = el.value === 'yi' ? 'yi' : 'wan';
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

  function openModal() {
    state = loadState();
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
    WORN_SLOTS.forEach(id => { state.rows[id] = normalizeWornRow(null); });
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

    document.getElementById('overview-open-btn').addEventListener('click', openModal);
    document.getElementById('overview-close-btn').addEventListener('click', closeModal);
    document.getElementById('overview-save-btn').addEventListener('click', saveState);
    document.getElementById('overview-clear-btn').addEventListener('click', clearRows);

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
