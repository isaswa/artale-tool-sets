// ====================
// Multi-character profiles (多角色追蹤)
// ====================
// A profile is a snapshot of everything this page persists for one character:
//   - data:    form parameters      (live key: artaleCalcData)
//   - history: level record history (live key: artaleExpHistory)
//   - expLock: today's EXP lock     (live key: artaleExpLock)
// The live keys always hold the active profile's state. script.js calls
// syncActiveProfile() after every write to them, so the active profile is
// kept up to date automatically; switching profiles swaps the live keys.

const PROFILE_STORAGE_KEY = 'artaleExpProfiles';
const PROFILE_NAME_MAX = 20;

let profileStore = { activeId: null, profiles: [] };

function readStoredJson(key, fallback) {
    try {
        const raw = localStorage.getItem(key);
        return raw ? JSON.parse(raw) : fallback;
    } catch (e) {
        return fallback;
    }
}

function loadProfileStore() {
    const parsed = readStoredJson(PROFILE_STORAGE_KEY, null);
    if (parsed && Array.isArray(parsed.profiles)) {
        profileStore = { activeId: parsed.activeId || null, profiles: parsed.profiles };
    }
    if (profileStore.activeId && !getProfile(profileStore.activeId)) {
        profileStore.activeId = null;
    }
}

function saveProfileStore() {
    localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profileStore));
}

function getProfile(id) {
    return profileStore.profiles.find(p => p.id === id) || null;
}

function captureLiveState() {
    return {
        data: readStoredJson('artaleCalcData', {}),
        history: readStoredJson('artaleExpHistory', []),
        expLock: readStoredJson('artaleExpLock', null)
    };
}

// Mirror the live keys into the active profile (no-op when none is active)
function syncActiveProfile() {
    const profile = getProfile(profileStore.activeId);
    if (!profile) return;
    Object.assign(profile, captureLiveState(), { updatedAt: Date.now() });
    saveProfileStore();
}

function applyProfileToLive(profile) {
    localStorage.setItem('artaleCalcData', JSON.stringify(profile.data || {}));
    localStorage.setItem('artaleExpHistory', JSON.stringify(profile.history || []));
    if (profile.expLock) {
        localStorage.setItem('artaleExpLock', JSON.stringify(profile.expLock));
    } else {
        localStorage.removeItem('artaleExpLock');
    }
}

function resetTodayExpLockState() {
    todayExpLocked = false;
    todayExpLockedData = null;
    const btn = document.getElementById('todayExpLockBtn');
    btn.classList.remove('locked');
    btn.setAttribute('aria-label', '鎖定目標');
    btn.setAttribute('title', '鎖定目標');
    btn.innerHTML = `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2">
        <rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect>
        <path d="M7 11V7a5 5 0 0 1 10 0v1"></path>
    </svg>`;
}

// Re-populate the whole page from the live keys
function reloadCalculatorFromLive() {
    // Block auto-save while the form is half-populated
    isInitializing = true;

    // loadFromLocalStorage() skips empty values, so clear those fields first
    [currentLevelInput, currentExpInput, targetLevelInput, expEfficiencyInput].forEach(input => {
        input.value = '';
        input.setCustomValidity('');
    });
    document.getElementById('auraDueDate').value = '';
    loadFromLocalStorage();

    resetTodayExpLockState();
    loadTodayExpLock();

    levelHistory = [];
    loadHistory();
    updateRecordCount();
    const historyPanel = document.getElementById('historyPanel');
    if (historyPanel && !historyPanel.classList.contains('hidden')) {
        renderHistoryChart();
    }

    isInitializing = false;
    calculateResults();
}

function switchProfile(id) {
    const target = getProfile(id);
    if (!target) return;

    if (id !== profileStore.activeId) {
        syncActiveProfile();
        // Set before reloading so saves triggered by the reload land in the new profile
        profileStore.activeId = id;
        saveProfileStore();
        applyProfileToLive(target);
        reloadCalculatorFromLive();
    }

    renderProfileBar();
    hideProfileModal();
}

function validateProfileName(name, ignoreId) {
    if (!name) return '請輸入角色名稱';
    if (name.length > PROFILE_NAME_MAX) return `角色名稱最多 ${PROFILE_NAME_MAX} 個字`;
    if (profileStore.profiles.some(p => p.name === name && p.id !== ignoreId)) return '已有相同名稱的角色';
    return '';
}

function createProfile() {
    const input = document.getElementById('profileNameInput');
    const name = input.value.trim();
    const error = validateProfileName(name);
    if (error) {
        alert(error);
        input.focus();
        return;
    }

    const now = Date.now();
    const id = now.toString(36) + Math.random().toString(36).slice(2, 7);
    const live = captureLiveState();
    input.value = '';

    if (!getProfile(profileStore.activeId)) {
        // No active character: save the page's current state (incl. history) as this character
        profileStore.profiles.push({ id, name, ...live, createdAt: now, updatedAt: now });
        profileStore.activeId = id;
        saveProfileStore();
        renderProfileBar();
        hideProfileModal();
        return;
    }

    // Another character is active: start fresh on level/EXP/history, keep the other settings
    const data = { ...live.data, currentLevel: '', currentExp: '', targetLevel: '' };
    profileStore.profiles.push({ id, name, data, history: [], expLock: null, createdAt: now, updatedAt: now });
    saveProfileStore();
    switchProfile(id);
    currentLevelInput.focus();
}

function deleteProfile(id) {
    const profile = getProfile(id);
    if (!profile) return;

    const isActive = id === profileStore.activeId;
    const message = isActive
        ? `確定要刪除角色「${profile.name}」嗎？\n頁面上目前的資料會保留，但不再與任何角色連動。`
        : `確定要刪除角色「${profile.name}」嗎？\n該角色的參數與等級記錄將一併刪除。`;
    if (!confirm(message)) return;

    profileStore.profiles = profileStore.profiles.filter(p => p.id !== id);
    if (isActive) profileStore.activeId = null;
    saveProfileStore();
    renderProfileBar();
    renderProfileList();
}

function startRenameProfile(item) {
    const profile = getProfile(item.dataset.id);
    const nameEl = item.querySelector('.profile-item-name');
    if (!profile || !nameEl) return;

    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'profile-rename-input';
    input.maxLength = PROFILE_NAME_MAX;
    input.value = profile.name;
    nameEl.replaceWith(input);
    input.focus();
    input.select();

    let done = false;
    const finish = (commit) => {
        if (done) return;
        done = true;
        if (commit) {
            const name = input.value.trim();
            const error = name === profile.name ? '' : validateProfileName(name, profile.id);
            if (error) {
                alert(error);
            } else if (name !== profile.name) {
                profile.name = name;
                profile.updatedAt = Date.now();
                saveProfileStore();
                renderProfileBar();
            }
        }
        renderProfileList();
    };

    input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); finish(true); }
        else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); finish(false); }
    });
    input.addEventListener('blur', () => finish(true));
}

function escapeProfileHtml(str) {
    return String(str).replace(/[&<>"']/g, c => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
}

function describeProfileLevels(data) {
    const level = parseInt(data.currentLevel);
    const exp = parseInt(data.currentExp) || 0;
    const target = parseInt(data.targetLevel);

    let current = 'Lv.—';
    if (level >= 1 && level <= 200) {
        current = `Lv.${level}`;
        if (level < 200 && expData[level]) {
            current += ` (${(exp / expData[level].exp * 100).toFixed(2)}%)`;
        }
    }
    const goal = target >= 1 && target <= 200 ? `Lv.${target}` : 'Lv.—';
    return `${current} → ${goal}`;
}

function formatProfileTime(ts) {
    if (!ts) return '';
    return new Date(ts).toLocaleString('zh-TW', {
        month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit'
    });
}

function renderProfileBar() {
    const nameEl = document.getElementById('profileActiveName');
    const active = getProfile(profileStore.activeId);
    nameEl.textContent = active
        ? active.name
        : (profileStore.profiles.length ? '未選擇角色' : '未建立角色');
    nameEl.classList.toggle('empty', !active);
}

function renderProfileList() {
    const list = document.getElementById('profileList');
    const hint = document.getElementById('profileHint');
    const hasActive = !!getProfile(profileStore.activeId);

    hint.textContent = hasActive
        ? '新角色會沿用目前的進階設定，等級與記錄從空白開始。使用中角色的所有變更會自動保存。'
        : '新增角色會將目前頁面的所有參數與等級記錄存為該角色，之後的變更會自動保存。';

    if (profileStore.profiles.length === 0) {
        list.innerHTML = '<div class="manage-empty">尚未建立任何角色</div>';
        return;
    }

    list.innerHTML = profileStore.profiles.map(p => {
        const isActive = p.id === profileStore.activeId;
        const recordCount = Array.isArray(p.history) ? p.history.length : 0;
        return `<div class="manage-record-item profile-item${isActive ? ' active' : ''}" data-id="${escapeProfileHtml(p.id)}">
            <div class="profile-item-main" role="button" tabindex="0" data-action="select" title="載入此角色">
                <div class="profile-item-name-row">
                    <span class="profile-item-name">${escapeProfileHtml(p.name)}</span>
                    ${isActive ? '<span class="profile-badge">使用中</span>' : ''}
                </div>
                <div class="profile-item-levels">${describeProfileLevels(p.data || {})}</div>
                <div class="manage-record-time">記錄 ${recordCount} 筆 · 更新於 ${formatProfileTime(p.updatedAt)}</div>
            </div>
            <div class="manage-record-actions">
                <button type="button" class="btn-edit-record" data-action="rename" aria-label="重新命名" title="重新命名">
                    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2">
                        <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
                        <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
                    </svg>
                </button>
                <button type="button" class="btn-delete-record" data-action="delete" aria-label="刪除角色" title="刪除角色">
                    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2">
                        <polyline points="3 6 5 6 21 6"></polyline>
                        <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                    </svg>
                </button>
            </div>
        </div>`;
    }).join('');
}

function showProfileModal() {
    renderProfileList();
    document.getElementById('profileModal').classList.remove('hidden');
}

function hideProfileModal() {
    document.getElementById('profileModal').classList.add('hidden');
}

function handleProfileListAction(e) {
    if (e.target.closest('.profile-rename-input')) return;
    const actionEl = e.target.closest('[data-action]');
    const item = e.target.closest('.profile-item');
    if (!actionEl || !item) return;

    const id = item.dataset.id;
    switch (actionEl.dataset.action) {
        case 'select': switchProfile(id); break;
        case 'rename': startRenameProfile(item); break;
        case 'delete': deleteProfile(id); break;
    }
}

function initProfiles() {
    renderProfileBar();

    document.getElementById('profileBtn').addEventListener('click', showProfileModal);
    document.getElementById('closeProfileModal').addEventListener('click', hideProfileModal);
    document.getElementById('profileModal').addEventListener('click', (e) => {
        if (e.target.id === 'profileModal') hideProfileModal();
    });
    document.getElementById('addProfileBtn').addEventListener('click', createProfile);
    document.getElementById('profileNameInput').addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); createProfile(); }
    });

    const list = document.getElementById('profileList');
    list.addEventListener('click', handleProfileListAction);
    list.addEventListener('keydown', (e) => {
        if ((e.key === 'Enter' || e.key === ' ') && e.target.classList.contains('profile-item-main')) {
            e.preventDefault();
            switchProfile(e.target.closest('.profile-item').dataset.id);
        }
    });

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && !document.getElementById('profileModal').classList.contains('hidden')) {
            hideProfileModal();
        }
    });
}

// Load the store immediately so syncActiveProfile() works for any save during init
loadProfileStore();

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initProfiles);
} else {
    initProfiles();
}
