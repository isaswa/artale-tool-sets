// ============================================================
// 一覽模式 (Gear overview sheet)
// Depends on globals from script.js: getSelectedJob, strBase, dexBase,
// intBase, lukBase, mwEnabled, mwLevel, isOverallMode
// ============================================================
(function () {
  const OVERVIEW_KEY = 'gear-cost-overview';

  const OV_STATS = ['str', 'dex', 'int', 'luk'];

  // Row order requested: 帽子 上衣(/套服) 下衣 鞋子 手套 武器 盾牌 披風 耳環 眼飾 臉飾 項鍊 肩膀 腰帶 勳章 + 祝福技能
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

  const BUFFS = [
    { id: 'snow',    name: '雪花', atk: 20 },
    { id: 'inspire', name: '激勵', atk: 8 },
  ];

  const STAT_MAX = 999;
  const MW_MAX = 30;

  let modal, body, foot, statusEl;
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

  function formatPrice(wan) {
    if (wan >= 10000) return Number((wan / 10000).toFixed(2)) + ' 億';
    return Number(wan.toFixed(2)) + ' 萬';
  }

  function emptyRow() {
    return { str: 0, dex: 0, int: 0, luk: 0, watk: 0, note: '', price: 0 };
  }

  function defaultState() {
    const rows = {};
    OV_ROWS.forEach(r => { rows[r.id] = emptyRow(); });
    return {
      rows,
      overall: typeof isOverallMode !== 'undefined' ? !!isOverallMode : false,
      base: {
        str: toInt(strBase.value), dex: toInt(dexBase.value),
        int: toInt(intBase.value), luk: toInt(lukBase.value),
      },
      mwLevel: mwEnabled.checked ? Math.min(MW_MAX, toInt(mwLevel.value)) : 0,
      buffs: { snow: false, inspire: false },
    };
  }

  function loadState() {
    const def = defaultState();
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(OVERVIEW_KEY) || 'null'); } catch (e) { saved = null; }
    if (!saved || typeof saved !== 'object') return def;

    const rows = {};
    OV_ROWS.forEach(r => {
      const s = (saved.rows && saved.rows[r.id]) || {};
      rows[r.id] = {
        str: toInt(s.str), dex: toInt(s.dex), int: toInt(s.int), luk: toInt(s.luk),
        watk: toInt(s.watk), note: typeof s.note === 'string' ? s.note : '', price: toPrice(s.price),
      };
    });
    const base = {};
    OV_STATS.forEach(k => { base[k] = saved.base ? toInt(saved.base[k]) : def.base[k]; });
    return {
      rows,
      overall: !!saved.overall,
      base,
      mwLevel: saved.mwLevel !== undefined ? Math.min(MW_MAX, toInt(saved.mwLevel)) : def.mwLevel,
      buffs: {
        snow: !!(saved.buffs && saved.buffs.snow),
        inspire: !!(saved.buffs && saved.buffs.inspire),
      },
    };
  }

  function saveState() {
    try {
      localStorage.setItem(OVERVIEW_KEY, JSON.stringify(state));
    } catch (e) {
      setStatus('儲存失敗（瀏覽器無法寫入）', 'error');
      return;
    }
    dirty = false;
    const t = new Date();
    const hh = String(t.getHours()).padStart(2, '0');
    const mm = String(t.getMinutes()).padStart(2, '0');
    setStatus('已儲存 ' + hh + ':' + mm, 'saved');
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
  function mwPercent() {
    return state.mwLevel > 0 ? Math.ceil(state.mwLevel / 2) : 0;
  }

  function isRowActive(id) {
    return !(id === 'bottom' && state.overall);
  }

  function calcTotals() {
    const equip = { str: 0, dex: 0, int: 0, luk: 0, watk: 0, price: 0 };
    OV_ROWS.forEach(r => {
      if (!isRowActive(r.id)) return;
      const d = state.rows[r.id];
      if (!r.atkOnly) {
        OV_STATS.forEach(k => { equip[k] += d[k]; });
        equip.price += d.price;
      }
      equip.watk += d.watk;
    });
    const pct = mwPercent();
    const mw = {};
    OV_STATS.forEach(k => { mw[k] = Math.floor(state.base[k] * pct / 100); });
    const buffAtk = BUFFS.reduce((s, b) => s + (state.buffs[b.id] ? b.atk : 0), 0);
    const total = {};
    OV_STATS.forEach(k => { total[k] = equip[k] + state.base[k] + mw[k]; });
    total.watk = equip.watk + buffAtk;
    return { equip, mw, pct, buffAtk, total };
  }

  // ---------- rendering ----------
  function numInput(field, value, opts) {
    const o = opts || {};
    return '<input type="text" class="ov-input" inputmode="' + (o.decimal ? 'decimal' : 'numeric') + '"' +
      ' data-field="' + field + '" value="' + value + '"' + (o.disabled ? ' disabled' : '') + '>';
  }

  function renderBody() {
    let html = '';
    OV_ROWS.forEach(r => {
      const d = state.rows[r.id];
      const isTop = r.id === 'top';
      const inactive = !isRowActive(r.id);
      const name = isTop && state.overall ? r.overallName : r.name;
      const icon = isTop && state.overall ? r.overallIcon : r.icon;

      html += '<tr data-row="' + r.id + '" class="' + (inactive ? 'ov-row-disabled' : '') + (r.atkOnly ? ' ov-row-blessing' : '') + '">';
      html += '<th class="ov-col-slot" scope="row"><span class="ov-slot-name"><span class="ov-slot-icon">' + icon + '</span>' + name + '</span>';
      if (isTop) {
        html += '<label class="ov-overall-toggle"><input type="checkbox" id="ov-overall-check"' + (state.overall ? ' checked' : '') + '>套服</label>';
      }
      html += '</th>';
      OV_STATS.forEach(k => {
        html += '<td data-stat="' + k + '">' + (r.atkOnly ? '<span class="ov-na">—</span>' : numInput(k, d[k], { disabled: inactive })) + '</td>';
      });
      html += '<td class="ov-col-atk">' + numInput('watk', d.watk, { disabled: inactive }) + '</td>';
      html += '<td class="ov-col-note"><input type="text" class="ov-input ov-note" data-field="note" maxlength="40"' +
        (r.atkOnly ? ' placeholder="帳號祝福技能"' : '') + (inactive ? ' disabled' : '') + '></td>';
      html += '<td class="ov-col-price">' + (r.atkOnly ? '<span class="ov-na">—</span>' : numInput('price', d.price, { decimal: true, disabled: inactive })) + '</td>';
      html += '</tr>';
    });
    body.innerHTML = html;

    // Note text is user content — assign via .value, never through innerHTML
    body.querySelectorAll('tr[data-row]').forEach(tr => {
      const note = tr.querySelector('input[data-field="note"]');
      if (note) note.value = state.rows[tr.dataset.row].note;
    });
  }

  function renderFoot() {
    let html = '';
    // 裝備總值
    html += '<tr class="ov-sum-row"><th scope="row">裝備總值</th>';
    OV_STATS.forEach(k => { html += '<td data-stat="' + k + '" data-out="equip-' + k + '"></td>'; });
    html += '<td class="ov-col-atk" data-out="equip-watk"></td>';
    html += '<td class="ov-foot-label">總造價</td><td class="ov-col-price ov-price-total" data-out="equip-price"></td></tr>';

    // 純能力值
    html += '<tr class="ov-base-row"><th scope="row">純能力值</th>';
    OV_STATS.forEach(k => {
      html += '<td data-stat="' + k + '"><input type="text" class="ov-input" inputmode="numeric" data-base="' + k + '" value="' + state.base[k] + '"></td>';
    });
    html += '<td class="ov-col-atk"></td><td colspan="2" class="ov-foot-hint">角色本身配點（不含裝備）</td></tr>';

    // 楓葉祝福
    html += '<tr class="ov-mw-row"><th scope="row"><span class="ov-mw-label">楓葉祝福 Lv.' +
      '<input type="text" class="ov-input ov-mw-input" inputmode="numeric" id="ov-mw-level" value="' + state.mwLevel + '"></span></th>';
    OV_STATS.forEach(k => { html += '<td data-stat="' + k + '" data-out="mw-' + k + '"></td>'; });
    html += '<td class="ov-col-atk"></td><td colspan="2" class="ov-foot-hint" data-out="mw-pct"></td></tr>';

    // 補品 / 技能攻擊
    html += '<tr class="ov-buff-row"><th scope="row">補品/技能攻擊</th><td colspan="4"><div class="ov-buffs">';
    BUFFS.forEach(b => {
      html += '<label class="ov-buff"><input type="checkbox" data-buff="' + b.id + '"' + (state.buffs[b.id] ? ' checked' : '') + '>' +
        b.name + ' <b>+' + b.atk + '</b></label>';
    });
    html += '</div></td><td class="ov-col-atk" data-out="buff-atk"></td><td colspan="2"></td></tr>';

    // 總計
    html += '<tr class="ov-total-row"><th scope="row">總計</th>';
    OV_STATS.forEach(k => { html += '<td data-stat="' + k + '" data-out="total-' + k + '"></td>'; });
    html += '<td class="ov-col-atk" data-out="total-watk"></td><td colspan="2" class="ov-foot-hint">裝備 + 純能力值 + 楓祝 / 總攻</td></tr>';

    foot.innerHTML = html;
  }

  function updateOutputs() {
    const t = calcTotals();
    const set = (key, text) => {
      const el = foot.querySelector('[data-out="' + key + '"]');
      if (el) el.textContent = text;
    };
    OV_STATS.forEach(k => {
      set('equip-' + k, t.equip[k]);
      set('mw-' + k, '+' + t.mw[k]);
      set('total-' + k, t.total[k]);
    });
    set('equip-watk', t.equip.watk);
    set('equip-price', formatPrice(t.equip.price));
    set('mw-pct', t.pct > 0 ? '純能力值 +' + t.pct + '%' : '未套用');
    set('buff-atk', '+' + t.buffAtk);
    set('total-watk', t.total.watk);
  }

  function applyJobHighlight() {
    const table = document.getElementById('overview-table');
    table.querySelectorAll('[data-stat]').forEach(el => el.classList.remove('stat-main', 'stat-sec'));
    const job = typeof getSelectedJob === 'function' ? getSelectedJob() : null;
    if (!job) return;
    const main = job.main_stat.toLowerCase();
    const secs = job.secondary_stat === 'STR+DEX' ? ['str', 'dex'] : [job.secondary_stat.toLowerCase()];
    table.querySelectorAll('[data-stat="' + main + '"]').forEach(el => el.classList.add('stat-main'));
    secs.forEach(s => {
      table.querySelectorAll('[data-stat="' + s + '"]').forEach(el => el.classList.add('stat-sec'));
    });
  }

  function renderAll() {
    renderBody();
    renderFoot();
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
      else row[f] = Math.min(STAT_MAX, toInt(el.value));
    } else if (el.dataset.base) {
      state.base[el.dataset.base] = Math.min(STAT_MAX, toInt(el.value));
    } else if (el.id === 'ov-mw-level') {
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
    if (!(el instanceof HTMLInputElement) || el.type !== 'text') return;
    const tr = el.closest('tr[data-row]');
    if (tr && el.dataset.field && el.dataset.field !== 'note') {
      el.value = state.rows[tr.dataset.row][el.dataset.field];
    } else if (el.dataset.base) {
      el.value = state.base[el.dataset.base];
    } else if (el.id === 'ov-mw-level') {
      el.value = state.mwLevel;
    }
  }

  function onChange(e) {
    const el = e.target;
    if (el.id === 'ov-overall-check') {
      state.overall = el.checked;
      markDirty();
      renderBody();
      applyJobHighlight();
      updateOutputs();
    } else if (el.dataset && el.dataset.buff) {
      state.buffs[el.dataset.buff] = el.checked;
      markDirty();
      updateOutputs();
    }
  }

  function openModal() {
    state = loadState();
    dirty = false;
    setStatus(localStorage.getItem(OVERVIEW_KEY) ? '' : '尚未儲存過', '');
    renderAll();
    modal.style.display = '';
    document.documentElement.classList.add('modal-open');
  }

  function closeModal() {
    if (dirty && !confirm('有未儲存的變更，確定要關閉嗎？')) return;
    modal.style.display = 'none';
    document.documentElement.classList.remove('modal-open');
    dirty = false;
  }

  function clearRows() {
    if (!confirm('確定要清空所有裝備欄位嗎？（純能力值與楓祝等級會保留）')) return;
    OV_ROWS.forEach(r => { state.rows[r.id] = emptyRow(); });
    state.buffs = { snow: false, inspire: false };
    markDirty();
    renderAll();
  }

  function initOverview() {
    modal = document.getElementById('overview-modal');
    body = document.getElementById('overview-body');
    foot = document.getElementById('overview-foot');
    statusEl = document.getElementById('overview-status');

    document.getElementById('overview-open-btn').addEventListener('click', openModal);
    document.getElementById('overview-close-btn').addEventListener('click', closeModal);
    document.getElementById('overview-save-btn').addEventListener('click', saveState);
    document.getElementById('overview-clear-btn').addEventListener('click', clearRows);

    const table = document.getElementById('overview-table');
    table.addEventListener('input', onInput);
    table.addEventListener('change', onChange);
    table.addEventListener('focusout', onBlur);

    modal.addEventListener('mousedown', e => {
      if (e.target === modal) closeModal();
    });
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
