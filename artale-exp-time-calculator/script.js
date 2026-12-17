// NOTE: For any new input field with a constrained range (e.g. min/max),
// add validation + tooltip (setCustomValidity + reportValidity) on input.
// Only skip this for inputs that accept any-range numbers (e.g. EXP values).

// DOM elements - declare but don't initialize yet
let form, currentLevelInput, currentExpInput, targetLevelInput, expEfficiencyInput;
let resultsDiv, startLevelSpan, endLevelSpan, totalExpSpan, regularBonusSpan, timeNeededSpan;
let unitManBtn, unitRegularBtn;
let advancedOptions, advancedContent;
let expCouponCheckbox, couponOptions;
let customEventCheckbox, customOptions;
let enableScheduleCheckbox, scheduleContent;
let dailyAuraCheckbox, auraOptions;
let dailyGrindingInput, targetDaysInput;

// Mode is always 'advanced' (simple/advanced toggle removed)
let currentMode = 'advanced';

// Track current unit mode ('man' or 'regular')
let currentUnit = 'man'; // Default to 萬 (10,000)

// Track breakdown display mode ('total' or 'daily')
let currentBreakdownMode = 'total';
// Cache simulation result for day-by-day breakdown re-rendering
let lastSimulationResult = null;
let lastCouponMultiplier = 0;
let lastAuraMultiplier = 0;
let lastCustomMultiplier = 0;
// Cache params for per-level date breakdown modal
let lastLevelBreakdownParams = null;
let todayExpLocked = false;
let todayExpLockedData = null; // { level, exp, percentage, dailyExp, date }

// Helper: get daily grinding minutes from HH/MM inputs (capped at 24:00)
function getDailyGrindingMinutes() {
    const hours = Math.max(0, parseInt(document.getElementById('dailyHours').value) || 0);
    const minutes = Math.max(0, parseInt(document.getElementById('dailyMinutes').value) || 0);
    return Math.min(hours * 60 + minutes, 1440);
}

// Validate and clamp HH/MM inputs so total does not exceed 24:00.
// Shows a native tooltip on the offending input if out of range.
function clampDailyTimeInputs() {
    const hoursEl = document.getElementById('dailyHours');
    const minutesEl = document.getElementById('dailyMinutes');
    let h = parseInt(hoursEl.value) || 0;
    let m = parseInt(minutesEl.value) || 0;

    // Clear previous validation
    hoursEl.setCustomValidity('');
    minutesEl.setCustomValidity('');

    if (h < 0) {
        hoursEl.setCustomValidity('小時不能小於 0');
        hoursEl.reportValidity();
        hoursEl.value = 0;
    } else if (h > 24) {
        hoursEl.setCustomValidity('小時不能超過 24');
        hoursEl.reportValidity();
        hoursEl.value = 24;
        minutesEl.value = 0;
    } else if (h === 24 && m > 0) {
        minutesEl.setCustomValidity('每日練功時間不能超過 24 小時');
        minutesEl.reportValidity();
        minutesEl.value = 0;
    }

    if (m < 0) {
        minutesEl.setCustomValidity('分鐘不能小於 0');
        minutesEl.reportValidity();
        minutesEl.value = 0;
    } else if (m > 59) {
        minutesEl.setCustomValidity('分鐘不能超過 59');
        minutesEl.reportValidity();
        minutesEl.value = 59;
    }
}

// Flag to prevent auto-save during initial page load
let isInitializing = true;

// toggleMode is no longer used (mode is always 'advanced')
function toggleMode() {}

// Toggle event options
function toggleEventOptions(checkbox, optionsDiv) {
    if (checkbox.checked) {
        optionsDiv.classList.remove('hidden');
    } else {
        optionsDiv.classList.add('hidden');
    }
}

// Toggle schedule enable/disable
function toggleScheduleEnabled() {
    if (enableScheduleCheckbox.checked) {
        scheduleContent.classList.remove('hidden');
    } else {
        scheduleContent.classList.add('hidden');
        // Hide schedule result when disabled
        document.getElementById('scheduleResult').classList.add('hidden');
    }
    updateScheduleWarning();
    updateAuraWarning();
}

// Toggle schedule mode inputs
function toggleScheduleMode() {
    const scheduleMode = document.querySelector('input[name="scheduleMode"]:checked');
    const targetDateInput = document.getElementById('targetDateInput');
    dailyGrindingInput.classList.add('hidden');
    targetDaysInput.classList.add('hidden');
    targetDateInput.classList.add('hidden');

    if (scheduleMode) {
        if (scheduleMode.value === 'targetDate') targetDateInput.classList.remove('hidden');
        else if (scheduleMode.value === 'daily') dailyGrindingInput.classList.remove('hidden');
        else if (scheduleMode.value === 'target') targetDaysInput.classList.remove('hidden');
    }
    updateScheduleWarning();
    updateAuraWarning();
}

// Toggle aura days mode (剩餘天數 vs 到期日)
function toggleAuraDaysMode() {
    const mode = document.querySelector('input[name="auraDaysMode"]:checked');
    const daysDiv = document.getElementById('auraDaysInput');
    const dueDateDiv = document.getElementById('auraDueDateInput');
    if (mode && mode.value === 'dueDate') {
        daysDiv.classList.add('hidden');
        dueDateDiv.classList.remove('hidden');
    } else {
        daysDiv.classList.remove('hidden');
        dueDateDiv.classList.add('hidden');
    }
    updateAuraDueDateInfo();
}

// Update due date info text
function updateAuraDueDateInfo() {
    const dueDateInput = document.getElementById('auraDueDate');
    const info = document.getElementById('auraDueDateInfo');
    if (!dueDateInput.value) {
        info.style.display = 'none';
        return;
    }
    const target = new Date(dueDateInput.value + 'T00:00:00');
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const diffDays = Math.ceil((target - today) / (1000 * 60 * 60 * 24));
    const inclusiveDays = diffDays > 0 ? diffDays + 1 : 0;
    if (inclusiveDays > 0) {
        info.textContent = `還剩下 ${inclusiveDays} 天 (含今天)`;
        info.style.display = 'block';
    } else {
        info.textContent = '已過期';
        info.style.display = 'block';
    }
}

// Get effective aura days from current mode
function getEffectiveAuraDays() {
    const mode = document.querySelector('input[name="auraDaysMode"]:checked');
    if (mode && mode.value === 'dueDate') {
        const dueDateInput = document.getElementById('auraDueDate');
        if (!dueDateInput.value) return -1;
        const target = new Date(dueDateInput.value + 'T00:00:00');
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const diffDays = Math.ceil((target - today) / (1000 * 60 * 60 * 24));
        return diffDays > 0 ? diffDays + 1 : 0;
    }
    return parseInt(document.getElementById('auraDays').value) || -1;
}

// Get number of days from today to the selected target date (inclusive of today)
function getTargetDateDays() {
    const dateInput = document.getElementById('targetDate');
    if (!dateInput.value) return 0;
    const target = new Date(dateInput.value + 'T00:00:00');
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const diffMs = target - today;
    const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
    // +1 to include today as a grinding day
    return diffDays > 0 ? diffDays + 1 : 0;
}

// Update schedule input warning
function updateScheduleWarning() {
    const scheduleWarning = document.getElementById('scheduleWarning');
    const targetDaysWarning = document.getElementById('targetDaysWarning');
    const targetDateWarning = document.getElementById('targetDateWarning');
    const targetDateDaysInfo = document.getElementById('targetDateDays');
    if (!enableScheduleCheckbox.checked) {
        scheduleWarning.style.display = 'none';
        targetDaysWarning.style.display = 'none';
        targetDateWarning.style.display = 'none';
        targetDateDaysInfo.style.display = 'none';
        return;
    }
    const scheduleMode = document.querySelector('input[name="scheduleMode"]:checked');
    // Reset all warnings
    scheduleWarning.style.display = 'none';
    targetDaysWarning.style.display = 'none';
    targetDateWarning.style.display = 'none';
    targetDateDaysInfo.style.display = 'none';

    if (scheduleMode && scheduleMode.value === 'targetDate') {
        const dateInput = document.getElementById('targetDate');
        if (dateInput.value) {
            const days = getTargetDateDays();
            if (days <= 0) {
                targetDateWarning.style.display = 'block';
            } else {
                targetDateDaysInfo.textContent = `還剩下 ${days} 天 (含今天)`;
                targetDateDaysInfo.style.display = 'block';
            }
        }
    } else if (scheduleMode && scheduleMode.value === 'daily') {
        const dailyMinutes = getDailyGrindingMinutes();
        scheduleWarning.style.display = dailyMinutes <= 0 ? 'block' : 'none';
    } else if (scheduleMode && scheduleMode.value === 'target') {
        const targetDays = parseInt(document.getElementById('targetDays').value) || 0;
        targetDaysWarning.style.display = targetDays <= 0 ? 'block' : 'none';
    }
}

// Update aura warning (daily time < 1 hour)
function updateAuraWarning() {
    const auraWarning = document.getElementById('auraWarning');
    if (!auraWarning || !dailyAuraCheckbox.checked || !enableScheduleCheckbox.checked) {
        if (auraWarning) auraWarning.style.display = 'none';
        return;
    }
    const scheduleMode = document.querySelector('input[name="scheduleMode"]:checked');
    if (scheduleMode && scheduleMode.value === 'daily') {
        const dailyMinutes = getDailyGrindingMinutes();
        auraWarning.style.display = (dailyMinutes > 0 && dailyMinutes < 60) ? 'block' : 'none';
    } else {
        auraWarning.style.display = 'none';
    }
}

// Calculate regular EXP multiplier (always-on bonuses)
function calculateRegularMultiplier() {
    let multiplier = 0; // Base is 100%, we track additional %

    // Holy Symbol (無/活7/死7)
    const holySymbol = document.querySelector('input[name="holySymbol"]:checked');
    if (holySymbol) {
        if (holySymbol.value === 'alive') {
            multiplier += 50; // 活7 +50%
        } else if (holySymbol.value === 'dead') {
            multiplier += 25; // 死7 +25%
        }
        // 'none' adds 0%
    }

    // Showdown (挑釁)
    const showdown = document.querySelector('input[name="showdown"]:checked');
    if (showdown) {
        if (showdown.value === 'lv20') multiplier += 30;
        else if (showdown.value === 'lv30') multiplier += 40;
    }

    return multiplier;
}

// Calculate event EXP multiplier (coupon + custom only; aura handled separately in schedule)
function calculateEventMultiplier() {
    let multiplier = 0;

    // EXP Coupon
    if (document.getElementById('expCoupon').checked) {
        const couponType = document.querySelector('input[name="couponType"]:checked').value;
        if (couponType === '2x') {
            multiplier += 100;
        } else if (couponType === '3x') {
            multiplier += 200;
        }
    }

    return multiplier;
}

// Calculate total exp needed
function calculateExpNeeded(currentLevel, currentExp, targetLevel) {
    if (currentLevel >= targetLevel) {
        return 0;
    }

    let totalExpNeeded = 0;

    // First, calculate exp needed to complete current level (reach next level)
    // The exp needed to reach (currentLevel + 1) is stored at index currentLevel
    const expToNextLevel = expData[currentLevel].exp;
    totalExpNeeded += Math.max(0, expToNextLevel - currentExp);

    // Then, add exp needed for all levels from (currentLevel + 1) to targetLevel
    for (let level = currentLevel + 1; level < targetLevel; level++) {
        totalExpNeeded += expData[level].exp;
    }

    return totalExpNeeded;
}

// Show invalid state: display message, hide result items via CSS
function resetResultsToZero() {
    resultsDiv.classList.add('invalid');

    // Clear event breakdown and schedule result
    document.getElementById('eventTimeBreakdown').innerHTML = '';
    document.getElementById('eventTimeBreakdown').classList.add('hidden');
    document.getElementById('scheduleResult').classList.add('hidden');
    document.getElementById('levelBreakdownBtn').classList.add('hidden');
    document.getElementById('todayExpTarget').classList.add('hidden');
    lastSimulationResult = null;
    lastLevelBreakdownParams = null;
}

// Format number with commas
function formatNumber(num) {
    return num.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

// Format time (minutes to hours and minutes)
function formatTime(minutes) {
    const hours = Math.floor(minutes / 60);
    const mins = Math.floor(minutes % 60);

    if (hours > 0) {
        return `${hours} 小時 ${mins} 分鐘`;
    } else {
        return `${mins} 分鐘`;
    }
}

// Get coupon label
function getCouponLabel(multiplier) {
    if (multiplier === 100) return '2x加倍券';
    if (multiplier === 200) return '3x加倍券';
    return '加倍券';
}

// Get aura label
function getAuraLabel(multiplier) {
    if (multiplier === 100) return '2x氣場';
    if (multiplier === 200) return '3x氣場';
    return '氣場';
}

// Add breakdown item to event breakdown display
function addBreakdownItem(container, label, multiplier, timeMinutes) {
    const div = document.createElement('div');
    div.className = 'result-item';

    const labelSpan = document.createElement('span');
    labelSpan.className = 'result-label';
    labelSpan.textContent = `└ ${label}${multiplier > 0 ? ` (+${multiplier}%)` : ''}:`;

    const valueSpan = document.createElement('span');
    valueSpan.className = 'result-value-secondary';
    valueSpan.textContent = formatTime(timeMinutes);

    div.appendChild(labelSpan);
    div.appendChild(valueSpan);
    container.appendChild(div);
}

// Get phase display info for breakdown
function getPhaseDisplayInfo(phaseKey, couponMult, auraMult, customMult) {
    if (phaseKey === 'none') {
        return { label: '無加成', multiplier: 0 };
    }
    const parts = phaseKey.split('+');
    let totalMult = 0;
    const labels = [];

    if (parts.includes('coupon')) { labels.push(getCouponLabel(couponMult)); totalMult += couponMult; }
    if (parts.includes('custom')) { labels.push('自定義'); totalMult += customMult; }
    if (parts.includes('aura')) { labels.push(getAuraLabel(auraMult)); totalMult += auraMult; }

    return { label: labels.join('+'), multiplier: totalMult };
}

// Get phase breakdown for a specific day from simulation result
function getDayPhases(simulationResult, dayNumber) {
    const { dayDetails, identicalDayTemplate, identicalDayLastTemplate,
            noAuraDayStart, noAuraDayTemplate, noAuraDayLastTemplate, totalDays } = simulationResult;
    // Pre-optimization days: direct lookup
    if (dayNumber <= dayDetails.length) {
        return dayDetails[dayNumber - 1];
    }
    // No-aura segment (aura exhausted)
    if (noAuraDayStart && dayNumber >= noAuraDayStart) {
        if (dayNumber === totalDays && noAuraDayLastTemplate) {
            return noAuraDayLastTemplate;
        }
        return noAuraDayTemplate;
    }
    // Aura segment
    if (dayNumber === totalDays && identicalDayLastTemplate) {
        return identicalDayLastTemplate;
    }
    return identicalDayTemplate;
}

// Render phases for the currently selected day in day-by-day mode
function renderDayPhases() {
    const input = document.getElementById('breakdownDayInput');
    const container = document.getElementById('breakdownDayPhases');
    if (!input || !container || !lastSimulationResult) return;

    container.innerHTML = '';

    // Clamp value to valid range
    let dayNumber = parseInt(input.value) || 1;
    dayNumber = Math.max(1, Math.min(dayNumber, lastSimulationResult.totalDays));
    input.value = dayNumber;
    const phases = getDayPhases(lastSimulationResult, dayNumber);

    if (!phases || Object.keys(phases).length === 0) {
        const div = document.createElement('div');
        div.className = 'result-item';
        const span = document.createElement('span');
        span.className = 'result-label';
        span.textContent = '此日無練功時間';
        div.appendChild(span);
        container.appendChild(div);
        return;
    }

    const phaseOrder = ['aura+coupon+custom', 'aura+coupon', 'aura+custom',
                       'coupon+custom', 'coupon', 'custom', 'aura', 'none'];
    for (const key of phaseOrder) {
        const minutes = phases[key];
        if (!minutes || minutes < 0.01) continue;
        const info = getPhaseDisplayInfo(key, lastCouponMultiplier, lastAuraMultiplier, lastCustomMultiplier);
        addBreakdownItem(container, info.label, info.multiplier, minutes);
    }
}

// Switch breakdown display mode (total vs daily)
function switchBreakdownMode(mode) {
    currentBreakdownMode = mode;
    localStorage.setItem('artaleBreakdownMode', mode);

    document.querySelectorAll('.breakdown-mode-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.mode === mode);
    });

    const totalContent = document.getElementById('breakdownTotalContent');
    const dailyContent = document.getElementById('breakdownDailyContent');
    if (totalContent) totalContent.classList.toggle('hidden', mode !== 'total');
    if (dailyContent) dailyContent.classList.toggle('hidden', mode !== 'daily');

    if (mode === 'daily') renderDayPhases();
}

// Render event breakdown with total/daily mode toggle
function renderEventBreakdown(eventBreakdown, simulationResult, eventPhases,
                               couponMultiplier, auraMultiplier, customMultiplier) {
    eventBreakdown.innerHTML = '';

    if (simulationResult) {
        // Cache for day selector re-rendering
        lastSimulationResult = simulationResult;
        lastCouponMultiplier = couponMultiplier;
        lastAuraMultiplier = auraMultiplier;
        lastCustomMultiplier = customMultiplier;

        // Mode toggle buttons
        const toggleDiv = document.createElement('div');
        toggleDiv.className = 'breakdown-mode-toggle';

        const totalBtn = document.createElement('button');
        totalBtn.type = 'button';
        totalBtn.className = 'breakdown-mode-btn' + (currentBreakdownMode === 'total' ? ' active' : '');
        totalBtn.textContent = '總計';
        totalBtn.dataset.mode = 'total';
        totalBtn.addEventListener('click', () => switchBreakdownMode('total'));

        const dailyBtn = document.createElement('button');
        dailyBtn.type = 'button';
        dailyBtn.className = 'breakdown-mode-btn' + (currentBreakdownMode === 'daily' ? ' active' : '');
        dailyBtn.textContent = '逐日';
        dailyBtn.dataset.mode = 'daily';
        dailyBtn.addEventListener('click', () => switchBreakdownMode('daily'));

        toggleDiv.appendChild(totalBtn);
        toggleDiv.appendChild(dailyBtn);
        eventBreakdown.appendChild(toggleDiv);

        // === Total mode content ===
        const totalContent = document.createElement('div');
        totalContent.id = 'breakdownTotalContent';
        if (currentBreakdownMode !== 'total') totalContent.classList.add('hidden');

        // Summary line
        const summaryDiv = document.createElement('div');
        summaryDiv.className = 'result-item breakdown-summary';
        const summaryLabel = document.createElement('span');
        summaryLabel.className = 'result-label';
        summaryLabel.textContent = simulationResult.auraDaysCount > 0
            ? `總共 ${simulationResult.totalDays} 天，觸發氣場 ${simulationResult.auraDaysCount} 次`
            : `總共 ${simulationResult.totalDays} 天`;
        summaryDiv.appendChild(summaryLabel);
        totalContent.appendChild(summaryDiv);

        // Aggregated phase items
        const phaseOrder = ['aura+coupon+custom', 'aura+coupon', 'aura+custom',
                           'coupon+custom', 'coupon', 'custom', 'aura', 'none'];
        for (const key of phaseOrder) {
            const minutes = simulationResult.phases[key];
            if (!minutes || minutes < 0.01) continue;
            const info = getPhaseDisplayInfo(key, couponMultiplier, auraMultiplier, customMultiplier);
            addBreakdownItem(totalContent, info.label, info.multiplier, minutes);
        }
        eventBreakdown.appendChild(totalContent);

        // === Day-by-day mode content ===
        const dailyContent = document.createElement('div');
        dailyContent.id = 'breakdownDailyContent';
        if (currentBreakdownMode !== 'daily') dailyContent.classList.add('hidden');

        // Day selector: 第 [input] 天 / 總共 M 天 [確認]
        const selectorDiv = document.createElement('div');
        selectorDiv.className = 'breakdown-day-selector';

        const prefixSpan = document.createElement('span');
        prefixSpan.textContent = '第';

        const input = document.createElement('input');
        input.type = 'number';
        input.id = 'breakdownDayInput';
        input.min = 1;
        input.max = simulationResult.totalDays;
        input.value = 1;
        input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') { e.preventDefault(); renderDayPhases(); }
        });

        const suffixSpan = document.createElement('span');
        suffixSpan.textContent = `天 / 總共 ${simulationResult.totalDays} 天`;

        const confirmBtn = document.createElement('button');
        confirmBtn.type = 'button';
        confirmBtn.className = 'breakdown-confirm-btn';
        confirmBtn.textContent = '確認';
        confirmBtn.addEventListener('click', renderDayPhases);

        selectorDiv.appendChild(prefixSpan);
        selectorDiv.appendChild(input);
        selectorDiv.appendChild(suffixSpan);
        selectorDiv.appendChild(confirmBtn);
        dailyContent.appendChild(selectorDiv);

        // Day phases container
        const dayPhasesDiv = document.createElement('div');
        dayPhasesDiv.id = 'breakdownDayPhases';
        dailyContent.appendChild(dayPhasesDiv);
        eventBreakdown.appendChild(dailyContent);

        // Render initial day if in daily mode
        if (currentBreakdownMode === 'daily') renderDayPhases();

    } else {
        // Continuous mode: no toggle, render phases as before
        lastSimulationResult = null;
        eventPhases.forEach(phase => {
            if (phase.events.length === 0) {
                addBreakdownItem(eventBreakdown, '活動結束後', 0, phase.duration);
            } else {
                const labels = phase.events.map(eventName => {
                    if (eventName === 'coupon') return getCouponLabel(couponMultiplier);
                    if (eventName === 'custom') return '自定義';
                    return eventName;
                });
                const label = labels.join('+');
                addBreakdownItem(eventBreakdown, label, phase.multiplier, phase.duration);
            }
        });
    }
}

// Day-by-day simulation for schedule with daily aura
function simulateDayByDay(totalExpNeeded, baseExpPerMin, regularMultiplier,
                          auraMultiplier, globalEvents, dailyMinutes, auraTotalDays = -1, trackDayDetails = true) {
    const AURA_DAILY_MINUTES = 30;
    let remainingExp = totalExpNeeded;
    let day = 0;
    const phaseAccumulator = {};

    // Per-day tracking (only when trackDayDetails is true)
    const dayDetails = [];               // Per-day phase breakdowns
    let identicalDayStart = null;        // Day number where optimization kicks in
    let identicalDayTemplate = null;     // Phase breakdown for one identical full day
    let identicalDayLastTemplate = null; // Phase breakdown for the partial last day
    let auraDaysCount = 0;              // Number of days where aura was used

    // Deep copy global events to track remaining minutes
    const events = globalEvents.map(e => ({ ...e, remaining: e.remainingMinutes }));

    // Track where no-aura days start (for getDayPhases)
    let noAuraDayStart = null;
    let noAuraDayTemplate = null;
    let noAuraDayLastTemplate = null;

    while (remainingExp > 0.001) {
        day++;
        let dayTimeLeft = dailyMinutes;
        // Aura is available only if we haven't exhausted the finite aura days
        const auraAvailableToday = auraTotalDays === -1 || auraDaysCount < auraTotalDays;
        let dayAuraLeft = auraAvailableToday ? AURA_DAILY_MINUTES : 0;

        // Check optimization: if all global events depleted, remaining days can be fast-tracked
        const allGlobalDepleted = events.every(e => e.remaining <= 0.001);
        if (allGlobalDepleted) {
            const auraExpRate = baseExpPerMin * (100 + regularMultiplier + auraMultiplier) / (100 + regularMultiplier);
            const baseExpRate = baseExpPerMin;
            const auraTimePerDay = Math.min(AURA_DAILY_MINUTES, dailyMinutes);
            const baseTimePerDay = Math.max(0, dailyMinutes - auraTimePerDay);
            const expPerDayWithAura = (auraExpRate * auraTimePerDay) + (baseExpRate * baseTimePerDay);
            const expPerDayNoAura = baseExpRate * dailyMinutes;

            if (expPerDayWithAura <= 0 && expPerDayNoAura <= 0) break;

            // How many aura days remain?
            const auraRemainingDays = auraAvailableToday
                ? (auraTotalDays === -1 ? Infinity : auraTotalDays - auraDaysCount)
                : 0;

            if (trackDayDetails) {
                identicalDayStart = day;
                identicalDayTemplate = {};
                if (auraTimePerDay > 0.001) identicalDayTemplate['aura'] = auraTimePerDay;
                if (baseTimePerDay > 0.001) identicalDayTemplate['none'] = baseTimePerDay;
                noAuraDayTemplate = { 'none': dailyMinutes };
            }

            // === Phase 1: Days with aura ===
            if (auraRemainingDays > 0 && expPerDayWithAura > 0) {
                const fullAuraDays = Math.min(
                    Math.floor(remainingExp / expPerDayWithAura),
                    auraRemainingDays === Infinity ? Infinity : auraRemainingDays
                );
                const leftoverAfterAura = remainingExp - (fullAuraDays * expPerDayWithAura);

                if (fullAuraDays > 0) {
                    phaseAccumulator['aura'] = (phaseAccumulator['aura'] || 0) + (auraTimePerDay * fullAuraDays);
                    if (baseTimePerDay > 0) {
                        phaseAccumulator['none'] = (phaseAccumulator['none'] || 0) + (baseTimePerDay * fullAuraDays);
                    }
                    day += fullAuraDays - 1;
                    remainingExp = leftoverAfterAura;
                    auraDaysCount += fullAuraDays;
                }

                // Partial aura day (if EXP finishes mid-day or aura days run out)
                if (remainingExp > 0.001 && remainingExp < expPerDayWithAura &&
                    (auraTotalDays === -1 || auraDaysCount < auraTotalDays)) {
                    if (fullAuraDays > 0) day++;
                    const timeInAura = Math.min(auraTimePerDay, remainingExp / auraExpRate);
                    phaseAccumulator['aura'] = (phaseAccumulator['aura'] || 0) + timeInAura;
                    remainingExp -= auraExpRate * timeInAura;

                    if (trackDayDetails) {
                        identicalDayLastTemplate = {};
                        if (timeInAura > 0.001) identicalDayLastTemplate['aura'] = timeInAura;
                    }

                    if (remainingExp > 0.001 && baseTimePerDay > 0) {
                        const timeInBase = Math.min(baseTimePerDay, remainingExp / baseExpRate);
                        phaseAccumulator['none'] = (phaseAccumulator['none'] || 0) + timeInBase;
                        if (trackDayDetails && timeInBase > 0.001) {
                            identicalDayLastTemplate['none'] = timeInBase;
                        }
                        remainingExp -= baseExpRate * timeInBase;
                    }
                    auraDaysCount++;
                    if (remainingExp <= 0.001) { remainingExp = 0; break; }
                }
            }

            // === Phase 2: Days without aura (aura exhausted) ===
            if (remainingExp > 0.001 && expPerDayNoAura > 0) {
                if (trackDayDetails) {
                    noAuraDayStart = day + 1;
                }
                const fullNoAuraDays = Math.floor(remainingExp / expPerDayNoAura);
                const leftoverNoAura = remainingExp - (fullNoAuraDays * expPerDayNoAura);

                if (fullNoAuraDays > 0) {
                    phaseAccumulator['none'] = (phaseAccumulator['none'] || 0) + (dailyMinutes * fullNoAuraDays);
                    day += fullNoAuraDays;
                    remainingExp = leftoverNoAura;
                }

                // Partial last day without aura
                if (remainingExp > 0.001) {
                    day++;
                    const timeInBase = Math.min(dailyMinutes, remainingExp / baseExpRate);
                    phaseAccumulator['none'] = (phaseAccumulator['none'] || 0) + timeInBase;

                    if (trackDayDetails) {
                        noAuraDayLastTemplate = { 'none': timeInBase };
                    }
                    remainingExp = 0;
                }
            }
            break;
        }

        // Normal day simulation: grind phases in priority order (highest multiplier first)
        const dayPhases = trackDayDetails ? {} : null;
        while (dayTimeLeft > 0.001 && remainingExp > 0.001) {
            const availableCoupon = events.find(e => e.name === 'coupon' && e.remaining > 0.001);
            const availableCustom = events.find(e => e.name === 'custom' && e.remaining > 0.001);
            const auraAvailable = dayAuraLeft > 0.001;

            // Build all possible combos and pick highest multiplier
            const combos = [];

            if (availableCoupon && availableCustom && auraAvailable) {
                combos.push({
                    events: ['coupon', 'custom', 'aura'],
                    duration: Math.min(dayTimeLeft, availableCoupon.remaining, availableCustom.remaining, dayAuraLeft),
                    multiplier: availableCoupon.multiplier + availableCustom.multiplier + auraMultiplier
                });
            }
            if (availableCoupon && auraAvailable) {
                combos.push({
                    events: ['coupon', 'aura'],
                    duration: Math.min(dayTimeLeft, availableCoupon.remaining, dayAuraLeft),
                    multiplier: availableCoupon.multiplier + auraMultiplier
                });
            }
            if (availableCustom && auraAvailable) {
                combos.push({
                    events: ['custom', 'aura'],
                    duration: Math.min(dayTimeLeft, availableCustom.remaining, dayAuraLeft),
                    multiplier: availableCustom.multiplier + auraMultiplier
                });
            }
            if (availableCoupon && availableCustom) {
                combos.push({
                    events: ['coupon', 'custom'],
                    duration: Math.min(dayTimeLeft, availableCoupon.remaining, availableCustom.remaining),
                    multiplier: availableCoupon.multiplier + availableCustom.multiplier
                });
            }
            if (availableCoupon) {
                combos.push({
                    events: ['coupon'],
                    duration: Math.min(dayTimeLeft, availableCoupon.remaining),
                    multiplier: availableCoupon.multiplier
                });
            }
            if (availableCustom) {
                combos.push({
                    events: ['custom'],
                    duration: Math.min(dayTimeLeft, availableCustom.remaining),
                    multiplier: availableCustom.multiplier
                });
            }
            if (auraAvailable) {
                combos.push({
                    events: ['aura'],
                    duration: Math.min(dayTimeLeft, dayAuraLeft),
                    multiplier: auraMultiplier
                });
            }
            // Base (no bonus)
            combos.push({ events: [], duration: dayTimeLeft, multiplier: 0 });

            // Sort by multiplier descending
            combos.sort((a, b) => b.multiplier - a.multiplier);
            const best = combos[0];

            // Calculate EXP rate for this phase
            const expRate = baseExpPerMin * (100 + regularMultiplier + best.multiplier) / (100 + regularMultiplier);
            const timeToFinish = remainingExp / expRate;
            const actualDuration = Math.min(best.duration, timeToFinish);

            // Build phase key
            const phaseKey = best.events.length > 0 ? best.events.sort().join('+') : 'none';
            phaseAccumulator[phaseKey] = (phaseAccumulator[phaseKey] || 0) + actualDuration;
            if (dayPhases) dayPhases[phaseKey] = (dayPhases[phaseKey] || 0) + actualDuration;

            // Deduct resources
            remainingExp -= expRate * actualDuration;
            dayTimeLeft -= actualDuration;

            if (best.events.includes('aura')) dayAuraLeft -= actualDuration;
            if (best.events.includes('coupon') && availableCoupon) availableCoupon.remaining -= actualDuration;
            if (best.events.includes('custom') && availableCustom) availableCustom.remaining -= actualDuration;
        }

        // Track aura usage for this day
        if ((AURA_DAILY_MINUTES - dayAuraLeft) > 0.001) auraDaysCount++;

        // Track per-day data
        if (dayPhases) {
            dayDetails.push(dayPhases);
        }

        // Safety valve
        if (day > 100000) break;
    }

    const totalGrindingMinutes = Object.values(phaseAccumulator).reduce((s, v) => s + v, 0);
    return {
        totalDays: day, phases: phaseAccumulator, totalGrindingMinutes,
        dayDetails, identicalDayStart, identicalDayTemplate, identicalDayLastTemplate,
        noAuraDayStart, noAuraDayTemplate, noAuraDayLastTemplate, auraDaysCount
    };
}

// Binary search for daily time that completes in target days (with aura)
function findDailyTimeForTargetDays(totalExpNeeded, baseExpPerMin, regularMultiplier,
                                     auraMultiplier, globalEvents, targetDays, auraTotalDays = -1) {
    let lo = 1;
    let hi = 24 * 60;

    for (let i = 0; i < 50; i++) {
        const mid = (lo + hi) / 2;
        const result = simulateDayByDay(
            totalExpNeeded, baseExpPerMin, regularMultiplier,
            auraMultiplier, globalEvents.map(e => ({ ...e })), mid, auraTotalDays, false
        );
        if (result.totalDays <= targetDays) {
            hi = mid;
        } else {
            lo = mid;
        }
    }

    return hi;
}

// Calculate and display results
function calculateResults(e) {
    if (e) e.preventDefault();

    // Clear any previous custom validation messages
    currentLevelInput.setCustomValidity('');
    currentExpInput.setCustomValidity('');
    targetLevelInput.setCustomValidity('');
    expEfficiencyInput.setCustomValidity('');

    const currentLevel = parseInt(currentLevelInput.value);
    const currentExp = parseInt(currentExpInput.value);
    const targetLevel = parseInt(targetLevelInput.value);
    const expEfficiency = parseInt(expEfficiencyInput.value);

    // Validation — on invalid input, show zeros
    const isValid = (
        currentLevel >= 1 && currentLevel <= 200 &&
        targetLevel >= 1 && targetLevel <= 200 &&
        currentLevel < targetLevel &&
        currentExp >= 0 &&
        (currentLevel >= 200 || currentExp < (expData[currentLevel] ? expData[currentLevel].exp : Infinity)) &&
        expEfficiency > 0
    );

    if (!isValid) {
        resetResultsToZero();
        return;
    }

    // Calculate total exp needed
    const totalExpNeeded = calculateExpNeeded(currentLevel, currentExp, targetLevel);

    // Convert exp efficiency based on current unit
    // If unit is 萬, multiply by 10,000
    // Note: This input already includes regular buffs (Holy Symbol, Showdown, etc.)
    const baseExpEfficiency = currentUnit === 'man' ? expEfficiency * 10000 : expEfficiency;

    // Calculate regular multiplier
    const regularMultiplier = calculateRegularMultiplier(); // For display only

    // The input already includes regular buffs, so we use it directly
    const regularExpPerTenMin = baseExpEfficiency;

    // Get event details
    const hasCoupon = document.getElementById('expCoupon').checked;
    const hasCustom = document.getElementById('customEvent').checked;

    let couponMinutes = 0;
    let customMinutes = 0;
    let couponMultiplier = 0;
    let customMultiplier = 0;

    if (hasCoupon) {
        const couponCount = parseInt(document.getElementById('couponCount').value);
        couponMinutes = couponCount === -1 ? Infinity : couponCount * 30;
        const couponType = document.querySelector('input[name="couponType"]:checked').value;
        couponMultiplier = couponType === '2x' ? 100 : 200;
    }

    if (hasCustom) {
        const customDuration = parseInt(document.getElementById('customDuration').value);
        customMinutes = customDuration === -1 ? Infinity : customDuration;
        customMultiplier = parseInt(document.getElementById('customBonus').value);
    }

    // Get aura details (in schedule section)
    const hasAura = dailyAuraCheckbox.checked && enableScheduleCheckbox.checked;
    let auraMultiplier = 0;
    let auraTotalDays = -1; // -1 = unlimited
    if (hasAura) {
        const auraType = document.querySelector('input[name="auraType"]:checked').value;
        auraMultiplier = auraType === '2x' ? 100 : 200;
        auraTotalDays = getEffectiveAuraDays();
    }

    // Determine if schedule is enabled and has valid input
    const isScheduleEnabled = enableScheduleCheckbox.checked;
    const scheduleMode = document.querySelector('input[name="scheduleMode"]:checked');
    let scheduleDailyMinutes = 0;
    let scheduleTargetDays = 0;

    if (isScheduleEnabled && scheduleMode) {
        if (scheduleMode.value === 'daily') {
            scheduleDailyMinutes = getDailyGrindingMinutes();
        } else if (scheduleMode.value === 'target') {
            scheduleTargetDays = parseInt(document.getElementById('targetDays').value) || 0;
        } else if (scheduleMode.value === 'targetDate') {
            scheduleTargetDays = getTargetDateDays();
        }
    }

    // Always run day-by-day simulation when schedule is active (not just when aura is on)
    const useScheduleSimulation = isScheduleEnabled && scheduleMode &&
        (scheduleDailyMinutes > 0 || scheduleTargetDays > 0);

    // When aura is off, pass 0 aura days to disable aura in simulation
    const simAuraMultiplier = hasAura ? auraMultiplier : 0;
    const simAuraTotalDays = hasAura ? auraTotalDays : 0;

    // Build list of active events (coupon + custom only; aura handled in simulation)
    const activeEvents = [];
    if (hasCoupon) activeEvents.push({ name: 'coupon', duration: couponMinutes, multiplier: couponMultiplier });
    if (hasCustom) activeEvents.push({ name: 'custom', duration: customMinutes, multiplier: customMultiplier });

    let eventPhases = [];
    let totalTimeMinutes = 0;
    let simulationResult = null;

    if (useScheduleSimulation) {
        // Day-by-day simulation path (schedule active, with or without aura)
        const globalEvents = [];
        if (hasCoupon) globalEvents.push({ name: 'coupon', remainingMinutes: couponMinutes, multiplier: couponMultiplier });
        if (hasCustom) globalEvents.push({ name: 'custom', remainingMinutes: customMinutes, multiplier: customMultiplier });

        if (scheduleDailyMinutes > 0) {
            simulationResult = simulateDayByDay(
                totalExpNeeded, baseExpEfficiency / 10, regularMultiplier,
                simAuraMultiplier, globalEvents, scheduleDailyMinutes, simAuraTotalDays
            );
            totalTimeMinutes = simulationResult.totalGrindingMinutes;
        } else if (scheduleTargetDays > 0) {
            const optimalDailyMinutes = findDailyTimeForTargetDays(
                totalExpNeeded, baseExpEfficiency / 10, regularMultiplier,
                simAuraMultiplier, globalEvents, scheduleTargetDays, simAuraTotalDays
            );
            simulationResult = simulateDayByDay(
                totalExpNeeded, baseExpEfficiency / 10, regularMultiplier,
                simAuraMultiplier, globalEvents.map(e => ({ ...e })), optimalDailyMinutes, simAuraTotalDays
            );
            simulationResult._computedDailyMinutes = optimalDailyMinutes;
            totalTimeMinutes = simulationResult.totalGrindingMinutes;
        }
    } else {
        // Continuous calculation path (no schedule, existing logic)
        let remainingExp = totalExpNeeded;

        if (activeEvents.length > 0) {
            let currentTime = 0;
            let currentEvents = [...activeEvents];

            while (currentEvents.length > 0 && remainingExp > 0) {
                const totalEventMultiplier = currentEvents.reduce((sum, e) => sum + e.multiplier, 0);
                const expRate = baseExpEfficiency * (100 + regularMultiplier + totalEventMultiplier) / (100 + regularMultiplier);
                const expPerMinute = expRate / 10;

                const nextExpiration = Math.min(...currentEvents.map(e => e.duration));
                const phaseDuration = nextExpiration - currentTime;
                const expInPhase = expPerMinute * phaseDuration;

                if (expInPhase >= remainingExp) {
                    eventPhases.push({
                        events: currentEvents.map(e => e.name),
                        multiplier: totalEventMultiplier,
                        duration: remainingExp / expPerMinute
                    });
                    remainingExp = 0;
                    break;
                } else {
                    eventPhases.push({
                        events: currentEvents.map(e => e.name),
                        multiplier: totalEventMultiplier,
                        duration: phaseDuration
                    });
                    remainingExp -= expInPhase;
                    currentTime = nextExpiration;
                    currentEvents = currentEvents.filter(e => e.duration > currentTime);
                }
            }
        }

        if (remainingExp > 0) {
            const expPerMinute = regularExpPerTenMin / 10;
            eventPhases.push({
                events: [],
                multiplier: 0,
                duration: remainingExp / expPerMinute
            });
        }

        totalTimeMinutes = eventPhases.reduce((sum, phase) => sum + phase.duration, 0);
    }

    const hasEvents = hasCoupon || hasCustom || hasAura;

    // Calculate percentage of current level progress
    let expPercentage = 0;
    if (currentLevel < 200) {
        const expNeededForNextLevel = expData[currentLevel].exp;
        expPercentage = (currentExp / expNeededForNextLevel) * 100;
    }

    // Clear invalid state and display results
    resultsDiv.classList.remove('invalid');
    startLevelSpan.textContent = `${currentLevel} (${formatNumber(currentExp)} [${expPercentage.toFixed(2)}%])`;
    endLevelSpan.textContent = `${targetLevel}`;
    totalExpSpan.textContent = formatNumber(totalExpNeeded);
    timeNeededSpan.textContent = formatTime(totalTimeMinutes);

    // Show next level sub-rows when there's at least 1 level to gain
    const nextLevelExpItem = document.getElementById('nextLevelExpItem');
    const nextLevelTimeItem = document.getElementById('nextLevelTimeItem');
    const totalExpRow = document.getElementById('totalExpRow');
    const timeNeededRow = timeNeededSpan.closest('.result-item');
    if (targetLevel - currentLevel >= 1) {
        const expToNextLevel = expData[currentLevel].exp - currentExp;

        // Calculate time to next level independently (events/coupons front-loaded)
        let nextLevelMinutes;
        if (useScheduleSimulation) {
            // Re-run day-by-day simulation with just the next-level exp
            const nlEvents = [];
            if (hasCoupon) nlEvents.push({ name: 'coupon', remainingMinutes: couponMinutes, multiplier: couponMultiplier });
            if (hasCustom) nlEvents.push({ name: 'custom', remainingMinutes: customMinutes, multiplier: customMultiplier });
            const nlDaily = scheduleDailyMinutes > 0
                ? scheduleDailyMinutes
                : simulationResult._computedDailyMinutes;
            const nlResult = simulateDayByDay(
                expToNextLevel, baseExpEfficiency / 10, regularMultiplier,
                simAuraMultiplier, nlEvents, nlDaily, simAuraTotalDays, false
            );
            nextLevelMinutes = nlResult.totalGrindingMinutes;
        } else {
            // Continuous: front-load events for just the next level
            let nlRemaining = expToNextLevel;
            nextLevelMinutes = 0;
            if (activeEvents.length > 0) {
                let nlTime = 0;
                let nlEvents = [...activeEvents];
                while (nlEvents.length > 0 && nlRemaining > 0) {
                    const totalMult = nlEvents.reduce((sum, e) => sum + e.multiplier, 0);
                    const expRate = baseExpEfficiency * (100 + regularMultiplier + totalMult) / (100 + regularMultiplier);
                    const expPerMin = expRate / 10;
                    const nextExp = Math.min(...nlEvents.map(e => e.duration));
                    const phaseDur = nextExp - nlTime;
                    const expInPhase = expPerMin * phaseDur;
                    if (expInPhase >= nlRemaining) {
                        nextLevelMinutes += nlRemaining / expPerMin;
                        nlRemaining = 0;
                        break;
                    } else {
                        nextLevelMinutes += phaseDur;
                        nlRemaining -= expInPhase;
                        nlTime = nextExp;
                        nlEvents = nlEvents.filter(e => e.duration > nlTime);
                    }
                }
            }
            if (nlRemaining > 0) {
                nextLevelMinutes += nlRemaining / (regularExpPerTenMin / 10);
            }
        }

        const nextLevelLabel = `到下個等級(Lv.${currentLevel + 1}):`;

        nextLevelExpItem.querySelector('.result-label').textContent = nextLevelLabel;
        document.getElementById('nextLevelExp').textContent = formatNumber(expToNextLevel);
        nextLevelExpItem.classList.remove('hidden');
        totalExpRow.classList.add('has-sub');

        nextLevelTimeItem.querySelector('.result-label').textContent = nextLevelLabel;
        document.getElementById('nextLevelTime').textContent = formatTime(nextLevelMinutes);
        nextLevelTimeItem.classList.remove('hidden');
        timeNeededRow.classList.add('has-sub');
    } else {
        nextLevelExpItem.classList.add('hidden');
        totalExpRow.classList.remove('has-sub');
        nextLevelTimeItem.classList.add('hidden');
        timeNeededRow.classList.remove('has-sub');
    }

    // Always show regular bonus
    const regularBonusRow = document.getElementById('regularBonusRow');
    regularBonusRow.classList.remove('hidden');
    document.getElementById('regularBonus').textContent = `+${regularMultiplier}%`;

    // Show/hide event breakdown with detailed phases
    const eventBreakdown = document.getElementById('eventTimeBreakdown');
    if (simulationResult) {
        // Day-by-day simulation: always show breakdown when schedule is active
        renderEventBreakdown(eventBreakdown, simulationResult, eventPhases,
                             couponMultiplier, auraMultiplier, customMultiplier);
        eventBreakdown.classList.remove('hidden');
    } else if (hasEvents) {
        // Continuous mode with events (no schedule)
        renderEventBreakdown(eventBreakdown, null, eventPhases,
                             couponMultiplier, auraMultiplier, customMultiplier);
        eventBreakdown.classList.remove('hidden');
    } else {
        eventBreakdown.innerHTML = '';
        eventBreakdown.classList.add('hidden');
        lastSimulationResult = null;
    }

    // Display schedule result
    const scheduleResultDiv = document.getElementById('scheduleResult');
    const scheduleLabelEl = document.getElementById('scheduleLabel');
    const scheduleValueEl = document.getElementById('scheduleValue');
    const levelBreakdownBtn = document.getElementById('levelBreakdownBtn');
    levelBreakdownBtn.classList.add('hidden');

    if (isScheduleEnabled && scheduleMode) {
        const isTargetMode = scheduleMode.value === 'target' || scheduleMode.value === 'targetDate';
        if (simulationResult) {
            // Simulation path: use simulation result for schedule display
            if (scheduleMode.value === 'daily' && scheduleDailyMinutes > 0) {
                scheduleLabelEl.textContent = '所需天數:';
                scheduleValueEl.textContent = `${simulationResult.totalDays} 天 (每日 ${formatTime(scheduleDailyMinutes)})`;
                scheduleResultDiv.classList.remove('hidden');
            } else if (isTargetMode && scheduleTargetDays > 0) {
                const computedMinutes = Math.ceil(simulationResult._computedDailyMinutes);
                scheduleLabelEl.textContent = '每日所需時間:';
                scheduleValueEl.textContent = `${formatTime(computedMinutes)} (共 ${scheduleTargetDays} 天)`;
                scheduleResultDiv.classList.remove('hidden');
                // Show magnifying glass for per-level breakdown
                levelBreakdownBtn.classList.remove('hidden');
                // Store params for the level breakdown modal
                lastLevelBreakdownParams = {
                    currentLevel, currentExp, targetLevel,
                    baseExpPerMin: baseExpEfficiency / 10, regularMultiplier,
                    simAuraMultiplier, simAuraTotalDays,
                    hasCoupon, couponMinutes, couponMultiplier,
                    hasCustom, customMinutes, customMultiplier,
                    dailyMinutes: simulationResult._computedDailyMinutes
                };
            } else {
                scheduleResultDiv.classList.add('hidden');
            }
        } else if (scheduleMode.value === 'daily') {
            // Non-simulation: simple division
            const dailyMinutes = getDailyGrindingMinutes();
            if (dailyMinutes > 0) {
                const daysRequired = Math.ceil(totalTimeMinutes / dailyMinutes);
                scheduleLabelEl.textContent = '所需天數:';
                scheduleValueEl.textContent = `${daysRequired} 天 (每日 ${formatTime(dailyMinutes)})`;
                scheduleResultDiv.classList.remove('hidden');
            } else {
                scheduleResultDiv.classList.add('hidden');
            }
        } else if (isTargetMode && scheduleTargetDays > 0) {
            const minutesPerDay = Math.ceil(totalTimeMinutes / scheduleTargetDays);
            scheduleLabelEl.textContent = '每日所需時間:';
            scheduleValueEl.textContent = `${formatTime(minutesPerDay)} (共 ${scheduleTargetDays} 天)`;
            scheduleResultDiv.classList.remove('hidden');
        } else {
            scheduleResultDiv.classList.add('hidden');
        }
    } else {
        scheduleResultDiv.classList.add('hidden');
    }

    // Display today's EXP target
    const todayExpTargetDiv = document.getElementById('todayExpTarget');
    const todayExpLevelEl = document.getElementById('todayExpLevel');
    const todayExpAmountEl = document.getElementById('todayExpAmount');
    const todayExpPercentEl = document.getElementById('todayExpPercent');
    const todayExpDateEl = document.getElementById('todayExpDate');
    const todayExpProgressEl = document.getElementById('todayExpProgress');
    if (isScheduleEnabled && scheduleMode && !scheduleResultDiv.classList.contains('hidden')) {
        if (todayExpLocked && todayExpLockedData !== null) {
            // Locked: show cached value and date
            todayExpLevelEl.textContent = `Lv.${todayExpLockedData.level}`;
            todayExpAmountEl.textContent = formatNumber(todayExpLockedData.exp);
            todayExpPercentEl.textContent = `(${todayExpLockedData.percentage.toFixed(2)}%)`;
            todayExpDateEl.textContent = todayExpLockedData.date;
            // Update progress even when locked
            const todayGained = getTodayExpGained();
            const dailyTarget = todayExpLockedData.dailyExp;
            todayExpProgressEl.textContent = `${formatNumber(todayGained)} / ${formatNumber(dailyTarget)}`;
            todayExpProgressEl.classList.toggle('achieved', todayGained >= dailyTarget);
            todayExpTargetDiv.classList.remove('hidden');
        } else {
            let effectiveDays = 0;
            if (simulationResult) {
                effectiveDays = simulationResult.totalDays;
            } else if (scheduleMode.value === 'daily') {
                const dm = getDailyGrindingMinutes();
                effectiveDays = dm > 0 ? Math.ceil(totalTimeMinutes / dm) : 0;
            } else if (scheduleTargetDays > 0) {
                effectiveDays = scheduleTargetDays;
            }
            if (effectiveDays > 0) {
                const dailyExpTarget = Math.ceil(totalExpNeeded / effectiveDays);
                // Calculate absolute EXP position after today's target.
                // Baseline is the final EXP of the last day with a record (the
                // previous day's last record), so the target stays fixed as the
                // day progresses. Fall back to the current input when there is
                // no earlier record yet.
                const baselineTotalExp = getTodayBaselineTotalExp();
                const currentTotalExp = baselineTotalExp !== null
                    ? baselineTotalExp
                    : calculateTotalExp(currentLevel, currentExp);
                const targetTotalExp = currentTotalExp + dailyExpTarget;
                const targetInfo = totalExpToLevelPercent(targetTotalExp);
                todayExpLevelEl.textContent = `Lv.${targetInfo.level}`;
                todayExpAmountEl.textContent = formatNumber(targetInfo.exp);
                todayExpPercentEl.textContent = `(${targetInfo.percentage.toFixed(2)}%)`;
                const today = new Date();
                todayExpDateEl.textContent = today.toLocaleDateString('zh-TW', {
                    year: 'numeric', month: '2-digit', day: '2-digit'
                });
                // Today's progress from history
                const todayGained = getTodayExpGained();
                todayExpProgressEl.textContent = `${formatNumber(todayGained)} / ${formatNumber(dailyExpTarget)}`;
                todayExpProgressEl.classList.toggle('achieved', todayGained >= dailyExpTarget);
                todayExpTargetDiv.classList.remove('hidden');
            } else {
                todayExpTargetDiv.classList.add('hidden');
            }
        }
    } else {
        todayExpTargetDiv.classList.add('hidden');
    }

    resultsDiv.classList.remove('hidden');

    // Save to localStorage
    saveToLocalStorage();
}

// Toggle unit mode
function toggleUnit(unit) {
    currentUnit = unit;

    if (unit === 'man') {
        unitManBtn.classList.add('active');
        unitRegularBtn.classList.remove('active');
        expEfficiencyInput.placeholder = '輸入每10分鐘獲得的經驗值 (萬)';
    } else {
        unitManBtn.classList.remove('active');
        unitRegularBtn.classList.add('active');
        expEfficiencyInput.placeholder = '輸入每10分鐘獲得的經驗值';
    }

    // Save unit preference
    localStorage.setItem('expUnit', unit);
}

// Save form values to localStorage
function saveToLocalStorage() {
    // Don't save during initialization to prevent overwriting saved data with empty values
    if (isInitializing) {
        return;
    }

    // Get Holy Symbol value
    const holySymbol = document.querySelector('input[name="holySymbol"]:checked');

    // Get coupon type value
    const couponType = document.querySelector('input[name="couponType"]:checked');

    // Get aura type value
    const auraType = document.querySelector('input[name="auraType"]:checked');

    // Get schedule mode value
    const scheduleMode = document.querySelector('input[name="scheduleMode"]:checked');

    const formData = {
        mode: currentMode,
        currentLevel: currentLevelInput.value,
        currentExp: currentExpInput.value,
        targetLevel: targetLevelInput.value,
        expEfficiency: expEfficiencyInput.value,
        unit: currentUnit,
        // Advanced options - regular buffs
        holySymbol: holySymbol ? holySymbol.value : 'none',
        showdown: (document.querySelector('input[name="showdown"]:checked') || {}).value || 'none',
        // Advanced options - events
        expCoupon: document.getElementById('expCoupon').checked,
        couponType: couponType ? couponType.value : '2x',
        couponCount: document.getElementById('couponCount').value,
        customEvent: document.getElementById('customEvent').checked,
        customBonus: document.getElementById('customBonus').value,
        customDuration: document.getElementById('customDuration').value,
        // Advanced options - grinding schedule
        enableSchedule: enableScheduleCheckbox.checked,
        scheduleMode: scheduleMode ? scheduleMode.value : 'targetDate',
        targetDate: document.getElementById('targetDate').value,
        dailyHours: document.getElementById('dailyHours').value,
        dailyMinutes: document.getElementById('dailyMinutes').value,
        targetDays: document.getElementById('targetDays').value,
        dailyAura: dailyAuraCheckbox.checked,
        auraType: auraType ? auraType.value : '2x',
        auraDays: document.getElementById('auraDays').value,
        auraDaysMode: (document.querySelector('input[name="auraDaysMode"]:checked') || {}).value || 'days',
        auraDueDate: document.getElementById('auraDueDate').value
    };

    localStorage.setItem('artaleCalcData', JSON.stringify(formData));
    if (typeof syncActiveProfile === 'function') syncActiveProfile();
}

// Load form values from localStorage
function loadFromLocalStorage() {
    const savedData = localStorage.getItem('artaleCalcData');

    if (savedData) {
        try {
            const formData = JSON.parse(savedData);

            // Basic inputs
            if (formData.currentLevel) currentLevelInput.value = formData.currentLevel;
            if (formData.currentExp) currentExpInput.value = formData.currentExp;
            if (formData.targetLevel) targetLevelInput.value = formData.targetLevel;
            if (formData.expEfficiency) expEfficiencyInput.value = formData.expEfficiency;
            if (formData.unit) toggleUnit(formData.unit);

            // Advanced options - regular buffs
            if (formData.holySymbol !== undefined) {
                const holySymbolRadio = document.querySelector(`input[name="holySymbol"][value="${formData.holySymbol}"]`);
                if (holySymbolRadio) holySymbolRadio.checked = true;
            }

            if (formData.showdown) {
                const showdownRadio = document.querySelector(`input[name="showdown"][value="${formData.showdown}"]`);
                if (showdownRadio) showdownRadio.checked = true;
            } else if (formData.tauntBuff !== undefined) {
                // Backward compatibility: old data used tauntBuff boolean
                const val = formData.tauntBuff ? 'lv20' : 'none';
                const showdownRadio = document.querySelector(`input[name="showdown"][value="${val}"]`);
                if (showdownRadio) showdownRadio.checked = true;
            }

            // Advanced options - events
            if (formData.expCoupon !== undefined) {
                const expCouponCheckbox = document.getElementById('expCoupon');
                expCouponCheckbox.checked = formData.expCoupon;
                toggleEventOptions(expCouponCheckbox, couponOptions);
            }

            if (formData.couponType !== undefined) {
                const couponTypeRadio = document.querySelector(`input[name="couponType"][value="${formData.couponType}"]`);
                if (couponTypeRadio) couponTypeRadio.checked = true;
            }

            if (formData.couponCount !== undefined) {
                document.getElementById('couponCount').value = formData.couponCount;
            }

            if (formData.customEvent !== undefined) {
                const customEventCheckbox = document.getElementById('customEvent');
                customEventCheckbox.checked = formData.customEvent;
                toggleEventOptions(customEventCheckbox, customOptions);
            }

            if (formData.customBonus !== undefined) {
                document.getElementById('customBonus').value = formData.customBonus;
            }

            if (formData.customDuration !== undefined) {
                document.getElementById('customDuration').value = formData.customDuration;
            }

            // Advanced options - grinding schedule
            // Backward compatibility: migrate old weatherEvent to dailyAura
            if (formData.weatherEvent !== undefined && formData.dailyAura === undefined) {
                formData.dailyAura = formData.weatherEvent;
                formData.auraType = formData.weatherType || '2x';
            }

            // Load input values FIRST (before toggles that depend on them)
            // Backward compatibility: migrate old dailyTime + timeUnit to dailyHours/dailyMinutes
            if (formData.dailyTime !== undefined && formData.dailyHours === undefined) {
                const oldTime = parseFloat(formData.dailyTime) || 0;
                const oldUnit = formData.timeUnit || 'hour';
                const totalMinutes = oldUnit === 'hour' ? Math.round(oldTime * 60) : Math.round(oldTime);
                formData.dailyHours = String(Math.floor(totalMinutes / 60));
                formData.dailyMinutes = String(totalMinutes % 60);
            }

            if (formData.targetDate !== undefined) {
                document.getElementById('targetDate').value = formData.targetDate;
            }

            if (formData.dailyHours !== undefined) {
                document.getElementById('dailyHours').value = formData.dailyHours;
            }
            if (formData.dailyMinutes !== undefined) {
                document.getElementById('dailyMinutes').value = formData.dailyMinutes;
            }

            if (formData.targetDays !== undefined) {
                document.getElementById('targetDays').value = formData.targetDays;
            }

            // Daily aura
            if (formData.dailyAura !== undefined) {
                dailyAuraCheckbox.checked = formData.dailyAura;
                toggleEventOptions(dailyAuraCheckbox, auraOptions);
            }

            if (formData.auraType !== undefined) {
                const auraTypeRadio = document.querySelector(`input[name="auraType"][value="${formData.auraType}"]`);
                if (auraTypeRadio) auraTypeRadio.checked = true;
            }

            if (formData.auraDays !== undefined) {
                document.getElementById('auraDays').value = formData.auraDays;
            }

            if (formData.auraDaysMode) {
                const auraDaysModeRadio = document.querySelector(`input[name="auraDaysMode"][value="${formData.auraDaysMode}"]`);
                if (auraDaysModeRadio) auraDaysModeRadio.checked = true;
            }

            if (formData.auraDueDate) {
                document.getElementById('auraDueDate').value = formData.auraDueDate;
            }

            toggleAuraDaysMode();

            // Now apply toggles (which depend on loaded values for warning checks)
            if (formData.enableSchedule !== undefined) {
                enableScheduleCheckbox.checked = formData.enableSchedule;
                toggleScheduleEnabled();
            }

            if (formData.scheduleMode !== undefined) {
                const scheduleModeRadio = document.querySelector(`input[name="scheduleMode"][value="${formData.scheduleMode}"]`);
                if (scheduleModeRadio) {
                    scheduleModeRadio.checked = true;
                    toggleScheduleMode();
                }
            }
        } catch (error) {
            console.error('Error loading saved data:', error);
        }
    }
}


// Show per-level date breakdown modal
function showLevelBreakdown() {
    const p = lastLevelBreakdownParams;
    if (!p) return;

    const list = document.getElementById('levelBreakdownList');
    list.innerHTML = '';

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // Simulate cumulative exp to each level to get accurate dates
    let cumulativeExp = 0;
    for (let level = p.currentLevel; level < p.targetLevel; level++) {
        const expForLevel = level === p.currentLevel
            ? expData[level].exp - p.currentExp
            : expData[level].exp;
        cumulativeExp += expForLevel;

        const events = [];
        if (p.hasCoupon) events.push({ name: 'coupon', remainingMinutes: p.couponMinutes, multiplier: p.couponMultiplier });
        if (p.hasCustom) events.push({ name: 'custom', remainingMinutes: p.customMinutes, multiplier: p.customMultiplier });

        const result = simulateDayByDay(
            cumulativeExp, p.baseExpPerMin, p.regularMultiplier,
            p.simAuraMultiplier, events, p.dailyMinutes, p.simAuraTotalDays, false
        );

        const reachDate = new Date(today);
        // Day 1 in simulation = today, so offset by totalDays - 1
        reachDate.setDate(reachDate.getDate() + result.totalDays - 1);
        const dateStr = reachDate.toLocaleDateString('zh-TW', {
            year: 'numeric', month: '2-digit', day: '2-digit'
        });

        const item = document.createElement('div');
        item.className = 'level-breakdown-item';
        item.innerHTML = `<span class="level-label">Lv.${level + 1}</span><span class="level-date">${dateStr}</span>`;
        list.appendChild(item);
    }

    document.getElementById('levelBreakdownModal').classList.remove('hidden');
}

// Toggle today's EXP target lock
function toggleTodayExpLock() {
    const btn = document.getElementById('todayExpLockBtn');
    const levelEl = document.getElementById('todayExpLevel');
    const amountEl = document.getElementById('todayExpAmount');
    const percentEl = document.getElementById('todayExpPercent');
    const dateEl = document.getElementById('todayExpDate');
    const progressEl = document.getElementById('todayExpProgress');

    if (todayExpLocked) {
        // Unlock: clear cached value, recalculate
        todayExpLocked = false;
        todayExpLockedData = null;
        btn.classList.remove('locked');
        btn.setAttribute('aria-label', '鎖定目標');
        btn.setAttribute('title', '鎖定目標');
        btn.innerHTML = `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2">
            <rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect>
            <path d="M7 11V7a5 5 0 0 1 10 0v1"></path>
        </svg>`;
        saveTodayExpLock();
        // Trigger recalculation
        form.dispatchEvent(new Event('submit'));
    } else {
        // Lock: cache current displayed value
        const levelText = levelEl.textContent;
        if (!levelText) return;
        const level = parseInt(levelText.replace('Lv.', '')) || 0;
        const exp = parseInt(amountEl.textContent.replace(/,/g, '')) || 0;
        const percentage = parseFloat(percentEl.textContent.replace(/[()%]/g, '')) || 0;
        const progressParts = progressEl.textContent.split('/');
        const dailyExp = progressParts.length >= 2 ? parseInt(progressParts[1].trim().replace(/,/g, '')) || 0 : 0;
        const date = dateEl.textContent;

        todayExpLocked = true;
        todayExpLockedData = { level, exp, percentage, dailyExp, date };
        btn.classList.add('locked');
        btn.setAttribute('aria-label', '解鎖目標');
        btn.setAttribute('title', '解鎖目標');
        btn.innerHTML = `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2">
            <rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect>
            <path d="M7 11V7a5 5 0 0 1 5-5 5 5 0 0 1 5 5v4"></path>
        </svg>`;
        saveTodayExpLock();
    }
}

function saveTodayExpLock() {
    if (todayExpLocked && todayExpLockedData !== null) {
        localStorage.setItem('artaleExpLock', JSON.stringify({
            locked: true,
            ...todayExpLockedData
        }));
    } else {
        localStorage.removeItem('artaleExpLock');
    }
    if (typeof syncActiveProfile === 'function') syncActiveProfile();
}

function loadTodayExpLock() {
    const saved = localStorage.getItem('artaleExpLock');
    if (!saved) return;
    try {
        const data = JSON.parse(saved);
        // Only restore if locked date is today
        const today = new Date().toLocaleDateString('zh-TW', {
            year: 'numeric', month: '2-digit', day: '2-digit'
        });
        if (data.locked && data.date === today) {
            todayExpLocked = true;
            todayExpLockedData = {
                level: data.level,
                exp: data.exp,
                percentage: data.percentage,
                dailyExp: data.dailyExp,
                date: data.date
            };
            const btn = document.getElementById('todayExpLockBtn');
            btn.classList.add('locked');
            btn.setAttribute('aria-label', '解鎖目標');
            btn.setAttribute('title', '解鎖目標');
            btn.innerHTML = `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2">
                <rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect>
                <path d="M7 11V7a5 5 0 0 1 5-5 5 5 0 0 1 5 5v4"></path>
            </svg>`;
        } else {
            // Expired lock (different day), clear it
            localStorage.removeItem('artaleExpLock');
        }
    } catch (e) {
        localStorage.removeItem('artaleExpLock');
    }
}

// Initialize event listeners
function initEventListeners() {
    // Form submit
    form.addEventListener('submit', calculateResults);
    unitManBtn.addEventListener('click', () => toggleUnit('man'));
    unitRegularBtn.addEventListener('click', () => toggleUnit('regular'));

    // Advanced options collapsible toggle
    document.getElementById('advancedOptionsToggle').addEventListener('click', () => {
        const header = document.getElementById('advancedOptionsToggle');
        const content = document.getElementById('advancedContent');
        const collapsed = !header.classList.contains('collapsed');
        header.classList.toggle('collapsed', collapsed);
        content.classList.toggle('hidden', collapsed);
        localStorage.setItem('artaleAdvancedCollapsed', collapsed ? 'true' : 'false');
    });

    // Advanced options event listeners
    expCouponCheckbox.addEventListener('change', () => {
        toggleEventOptions(expCouponCheckbox, couponOptions);
    });

    customEventCheckbox.addEventListener('change', () => {
        toggleEventOptions(customEventCheckbox, customOptions);
    });

    // Clear custom validation messages when user types
    currentLevelInput.addEventListener('input', () => currentLevelInput.setCustomValidity(''));
    currentExpInput.addEventListener('input', () => currentExpInput.setCustomValidity(''));
    targetLevelInput.addEventListener('input', () => targetLevelInput.setCustomValidity(''));
    expEfficiencyInput.addEventListener('input', () => expEfficiencyInput.setCustomValidity(''));

    // Save to localStorage when advanced options change
    // Holy Symbol radio buttons
    document.querySelectorAll('input[name="holySymbol"]').forEach(radio => {
        radio.addEventListener('change', saveToLocalStorage);
    });

    // Showdown radio buttons
    document.querySelectorAll('input[name="showdown"]').forEach(radio => {
        radio.addEventListener('change', saveToLocalStorage);
    });

    // Coupon related
    expCouponCheckbox.addEventListener('change', saveToLocalStorage);
    document.querySelectorAll('input[name="couponType"]').forEach(radio => {
        radio.addEventListener('change', saveToLocalStorage);
    });
    document.getElementById('couponCount').addEventListener('input', saveToLocalStorage);

    // Custom event related
    customEventCheckbox.addEventListener('change', saveToLocalStorage);
    document.getElementById('customBonus').addEventListener('input', saveToLocalStorage);
    document.getElementById('customDuration').addEventListener('input', saveToLocalStorage);

    // Schedule enable checkbox
    enableScheduleCheckbox.addEventListener('change', () => {
        toggleScheduleEnabled();
        saveToLocalStorage();
    });

    // Grinding schedule related
    document.querySelectorAll('input[name="scheduleMode"]').forEach(radio => {
        radio.addEventListener('change', () => {
            toggleScheduleMode();
            saveToLocalStorage();
        });
    });
    document.getElementById('dailyHours').addEventListener('input', () => {
        clampDailyTimeInputs();
        updateScheduleWarning();
        updateAuraWarning();
        saveToLocalStorage();
    });
    document.getElementById('dailyMinutes').addEventListener('input', () => {
        clampDailyTimeInputs();
        updateScheduleWarning();
        updateAuraWarning();
        saveToLocalStorage();
    });
    document.getElementById('targetDays').addEventListener('input', () => {
        updateScheduleWarning();
        saveToLocalStorage();
    });
    document.getElementById('targetDate').addEventListener('change', () => {
        updateScheduleWarning();
        saveToLocalStorage();
    });

    // Today's EXP lock
    document.getElementById('todayExpLockBtn').addEventListener('click', toggleTodayExpLock);

    // Level breakdown modal
    document.getElementById('levelBreakdownBtn').addEventListener('click', showLevelBreakdown);
    document.getElementById('closeLevelBreakdown').addEventListener('click', () => {
        document.getElementById('levelBreakdownModal').classList.add('hidden');
    });
    document.getElementById('levelBreakdownModal').addEventListener('click', (e) => {
        if (e.target.id === 'levelBreakdownModal') {
            e.target.classList.add('hidden');
        }
    });

    // Daily aura related
    dailyAuraCheckbox.addEventListener('change', () => {
        toggleEventOptions(dailyAuraCheckbox, auraOptions);
        updateAuraWarning();
        saveToLocalStorage();
    });
    document.querySelectorAll('input[name="auraType"]').forEach(radio => {
        radio.addEventListener('change', saveToLocalStorage);
    });
    document.getElementById('auraDays').addEventListener('input', saveToLocalStorage);
    document.getElementById('auraDueDate').addEventListener('change', () => {
        updateAuraDueDateInfo();
        saveToLocalStorage();
    });
    document.querySelectorAll('input[name="auraDaysMode"]').forEach(radio => {
        radio.addEventListener('change', () => {
            toggleAuraDaysMode();
            saveToLocalStorage();
        });
    });

    // Save to localStorage when basic inputs change
    currentLevelInput.addEventListener('input', saveToLocalStorage);
    currentExpInput.addEventListener('input', saveToLocalStorage);
    targetLevelInput.addEventListener('input', saveToLocalStorage);
    expEfficiencyInput.addEventListener('input', saveToLocalStorage);

    // History feature event listeners
    document.getElementById('recordBtn').addEventListener('click', recordLevelExp);
    document.getElementById('historyToggle').addEventListener('click', toggleHistoryPanel);
    document.getElementById('closeHistory').addEventListener('click', closeHistoryPanel);
    document.getElementById('manageHistory').addEventListener('click', showManageModal);
    document.getElementById('exportHistory').addEventListener('click', exportHistory);
    document.getElementById('importHistory').addEventListener('click', showImportModal);

    // Import modal event listeners
    document.getElementById('closeImportModal').addEventListener('click', hideImportModal);
    document.getElementById('cancelImport').addEventListener('click', hideImportModal);
    document.getElementById('confirmImport').addEventListener('click', confirmImport);

    // Manage modal event listeners
    document.getElementById('closeManageModal').addEventListener('click', hideManageModal);
    document.getElementById('clearAllHistory').addEventListener('click', clearAllHistory);
    document.getElementById('manageSortOrder').addEventListener('change', renderManageRecordList);

    // Chart options
    document.getElementById('showExpGain').addEventListener('change', () => {
        localStorage.setItem('artaleShowExpGain', document.getElementById('showExpGain').checked);
        renderHistoryChart();
    });

    // Close modals on background click
    document.getElementById('importModal').addEventListener('click', (e) => {
        if (e.target.id === 'importModal') {
            hideImportModal();
        }
    });
    document.getElementById('manageModal').addEventListener('click', (e) => {
        if (e.target.id === 'manageModal') {
            hideManageModal();
        }
    });

    // Auto-update results on any input change (desktop always-visible results)
    const autoCalc = () => calculateResults();
    currentLevelInput.addEventListener('input', autoCalc);
    currentExpInput.addEventListener('input', autoCalc);
    targetLevelInput.addEventListener('input', autoCalc);
    expEfficiencyInput.addEventListener('input', autoCalc);

    // Advanced options: recalculate on any change
    document.querySelectorAll('input[name="holySymbol"]').forEach(r => r.addEventListener('change', autoCalc));
    document.querySelectorAll('input[name="showdown"]').forEach(r => r.addEventListener('change', autoCalc));
    expCouponCheckbox.addEventListener('change', autoCalc);
    document.querySelectorAll('input[name="couponType"]').forEach(r => r.addEventListener('change', autoCalc));
    document.getElementById('couponCount').addEventListener('input', autoCalc);
    customEventCheckbox.addEventListener('change', autoCalc);
    document.getElementById('customBonus').addEventListener('input', autoCalc);
    document.getElementById('customDuration').addEventListener('input', autoCalc);
    enableScheduleCheckbox.addEventListener('change', autoCalc);
    document.querySelectorAll('input[name="scheduleMode"]').forEach(r => r.addEventListener('change', autoCalc));
    document.getElementById('dailyHours').addEventListener('input', autoCalc);
    document.getElementById('dailyMinutes').addEventListener('input', autoCalc);
    document.getElementById('targetDays').addEventListener('input', autoCalc);
    document.getElementById('targetDate').addEventListener('change', autoCalc);
    dailyAuraCheckbox.addEventListener('change', autoCalc);
    document.querySelectorAll('input[name="auraType"]').forEach(r => r.addEventListener('change', autoCalc));
    document.getElementById('auraDays').addEventListener('input', autoCalc);
    document.getElementById('auraDueDate').addEventListener('change', autoCalc);
    document.querySelectorAll('input[name="auraDaysMode"]').forEach(r => r.addEventListener('change', autoCalc));
}

// Initialize DOM elements
function initDOMElements() {
    // Basic form elements
    form = document.getElementById('calcForm');
    currentLevelInput = document.getElementById('currentLevel');
    currentExpInput = document.getElementById('currentExp');
    targetLevelInput = document.getElementById('targetLevel');
    expEfficiencyInput = document.getElementById('expEfficiency');
    resultsDiv = document.getElementById('results');
    startLevelSpan = document.getElementById('startLevel');
    endLevelSpan = document.getElementById('endLevel');
    totalExpSpan = document.getElementById('totalExp');
    regularBonusSpan = document.getElementById('regularBonus');
    timeNeededSpan = document.getElementById('timeNeeded');
    unitManBtn = document.getElementById('unitMan');
    unitRegularBtn = document.getElementById('unitRegular');

    // Advanced options elements
    advancedOptions = document.getElementById('advancedOptions');
    advancedContent = document.getElementById('advancedContent');
    expCouponCheckbox = document.getElementById('expCoupon');
    couponOptions = document.getElementById('couponOptions');
    customEventCheckbox = document.getElementById('customEvent');
    customOptions = document.getElementById('customOptions');
    enableScheduleCheckbox = document.getElementById('enableSchedule');
    scheduleContent = document.getElementById('scheduleContent');
    dailyAuraCheckbox = document.getElementById('dailyAura');
    auraOptions = document.getElementById('auraOptions');
    dailyGrindingInput = document.getElementById('dailyGrindingInput');
    targetDaysInput = document.getElementById('targetDaysInput');
}

// Initialize
function init() {
    // Initialize DOM elements first
    initDOMElements();

    // Initialize event listeners
    initEventListeners();

    // Load saved data
    loadTodayExpLock();
    loadFromLocalStorage();

    // Load history
    loadHistory();
    updateRecordCount();

    // Restore advanced options collapsed state (default: open)
    if (localStorage.getItem('artaleAdvancedCollapsed') === 'true') {
        document.getElementById('advancedOptionsToggle').classList.add('collapsed');
        advancedContent.classList.add('hidden');
    }

    // Restore breakdown mode preference
    const savedBreakdownMode = localStorage.getItem('artaleBreakdownMode');
    if (savedBreakdownMode === 'daily') currentBreakdownMode = 'daily';

    // Restore chart UI state
    const showExpGain = localStorage.getItem('artaleShowExpGain') === 'true';
    document.getElementById('showExpGain').checked = showExpGain;

    // Desktop: always show history panel + chart; Mobile: restore saved state
    const isDesktop = window.matchMedia('(min-width: 769px)').matches;
    if (isDesktop) {
        document.getElementById('historyPanel').classList.remove('hidden');
        renderHistoryChart();
    } else if (localStorage.getItem('artaleHistoryOpen') === 'true') {
        document.getElementById('historyPanel').classList.remove('hidden');
        renderHistoryChart();
    }

    // Set default placeholder based on current unit
    if (currentUnit === 'man') {
        expEfficiencyInput.placeholder = '輸入每10分鐘獲得的經驗值 (萬)';
    }

    // Enable auto-save after a short delay to ensure everything is loaded
    setTimeout(() => {
        isInitializing = false;
    }, 100);

    // Run initial calculation to populate results with saved values (or zeros)
    calculateResults();
}

// Run initialization when DOM is ready
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
} else {
    init();
}

// Re-render chart when theme changes so colors update
document.addEventListener('themeChanged', function () {
    var panel = document.getElementById('historyPanel');
    if (panel && !panel.classList.contains('hidden') && typeof renderHistoryChart === 'function') {
        renderHistoryChart();
    }
});

// ====================
// Level History Tracking
// ====================

let levelHistory = [];
let historyChart = null;

// Load history from localStorage
function loadHistory() {
    const savedHistory = localStorage.getItem('artaleExpHistory');
    if (savedHistory) {
        try {
            levelHistory = JSON.parse(savedHistory);
        } catch (error) {
            console.error('Error loading history:', error);
            levelHistory = [];
        }
    }
}

// Save history to localStorage
function saveHistory() {
    localStorage.setItem('artaleExpHistory', JSON.stringify(levelHistory));
    if (typeof syncActiveProfile === 'function') syncActiveProfile();
}

// Calculate total EXP from level and current exp
function calculateTotalExp(level, currentExp) {
    // Use pre-calculated accumulated exp data for O(1) lookup
    return accumulatedExpData[level - 1] + currentExp;
}

// Record current level and exp
function recordLevelExp() {
    const currentLevel = parseInt(currentLevelInput.value);
    const currentExp = parseInt(currentExpInput.value);

    // Validate inputs
    if (!currentLevel || !currentExp || currentLevel < 1 || currentLevel > 200 || currentExp < 0) {
        alert('請先輸入有效的等級和經驗值');
        return;
    }

    // Validate current exp is less than exp needed to level up
    if (currentLevel < 200) {
        const expNeededForNextLevel = expData[currentLevel].exp;
        if (currentExp >= expNeededForNextLevel) {
            alert(`現在EXP必須小於 ${formatNumber(expNeededForNextLevel)} (等級 ${currentLevel + 1} 所需經驗值)`);
            return;
        }
    }

    const totalExp = calculateTotalExp(currentLevel, currentExp);

    // Check that progress hasn't gone backwards compared to last record
    if (levelHistory.length > 0) {
        const lastRecord = levelHistory[levelHistory.length - 1];
        if (totalExp < lastRecord.totalExp) {
            alert(`記錄失敗：目前進度 (Lv.${currentLevel}, EXP ${formatNumber(currentExp)}) 低於上一筆紀錄 (Lv.${lastRecord.level}, EXP ${formatNumber(lastRecord.exp)})`);
            return;
        }
    }

    const timestamp = Date.now();

    levelHistory.push({
        timestamp: timestamp,
        level: currentLevel,
        exp: currentExp,
        totalExp: totalExp
    });

    saveHistory();

    // Show confirmation
    const now = new Date(timestamp);
    const timeStr = now.toLocaleString('zh-TW', {
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit'
    });
    alert(`已記錄!\n時間: ${timeStr}\n等級: ${currentLevel}\nEXP: ${formatNumber(currentExp)}`);

    // Update record count
    updateRecordCount();

    // Refresh chart if history panel is open
    const historyPanel = document.getElementById('historyPanel');
    if (historyPanel && !historyPanel.classList.contains('hidden')) {
        renderHistoryChart();
    }

    // Trigger recalculation to update today's progress display
    form.dispatchEvent(new Event('submit'));
}

// Update record count display
function updateRecordCount() {
    const recordCount = document.getElementById('recordCount');
    if (recordCount) {
        const totalRecords = levelHistory.length;

        // Check aggregation status to show appropriate note
        let shouldShowLimitNote = false;
        let noteText = '';

        if (totalRecords > 0) {
            const sortedHistory = [...levelHistory].sort((a, b) => a.timestamp - b.timestamp);

            // Count distinct days with records
            const daysWithRecords = new Set();
            sortedHistory.forEach(record => {
                const date = new Date(record.timestamp);
                const dayKey = `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
                daysWithRecords.add(dayKey);
            });

            // Calculate day span
            const firstDate = new Date(sortedHistory[0].timestamp);
            const lastDate = new Date(sortedHistory[sortedHistory.length - 1].timestamp);
            const daySpan = Math.floor((lastDate - firstDate) / (24 * 60 * 60 * 1000));

            const shouldAggregate = daySpan >= 5 && daysWithRecords.size >= 5;

            if (shouldAggregate && daysWithRecords.size > 10) {
                // In aggregated mode and showing limited days
                shouldShowLimitNote = true;
                noteText = '(僅顯示最後10天)';
            } else if (!shouldAggregate && totalRecords > 10) {
                // Not aggregating and showing limited records
                shouldShowLimitNote = true;
                noteText = '(僅顯示最後10筆)';
            }
        }

        if (shouldShowLimitNote) {
            recordCount.textContent = `${totalRecords} 筆資料 ${noteText}`;
        } else {
            recordCount.textContent = `${totalRecords} 筆資料`;
        }
    }
}

// Toggle history panel
function toggleHistoryPanel() {
    const historyPanel = document.getElementById('historyPanel');
    const isHidden = historyPanel.classList.contains('hidden');

    if (isHidden) {
        historyPanel.classList.remove('hidden');
        localStorage.setItem('artaleHistoryOpen', 'true');
        renderHistoryChart();
    } else {
        historyPanel.classList.add('hidden');
        localStorage.setItem('artaleHistoryOpen', 'false');
    }
}

// Close history panel
function closeHistoryPanel() {
    const historyPanel = document.getElementById('historyPanel');
    historyPanel.classList.add('hidden');
    localStorage.setItem('artaleHistoryOpen', 'false');
}

// Show manage records modal
function showManageModal() {
    document.getElementById('manageModal').classList.remove('hidden');
    renderManageRecordList();
}

// Hide manage records modal
function hideManageModal() {
    document.getElementById('manageModal').classList.add('hidden');
}

// Render the record list in the manage modal
function renderManageRecordList() {
    const listContainer = document.getElementById('manageRecordList');
    const sortOrder = document.getElementById('manageSortOrder').value;

    if (levelHistory.length === 0) {
        listContainer.innerHTML = '<div class="manage-empty">目前沒有任何紀錄</div>';
        return;
    }

    // Create sorted copy with original indices
    const sortedRecords = levelHistory.map((record, index) => ({ ...record, originalIndex: index }));
    sortedRecords.sort((a, b) => sortOrder === 'desc' ? b.timestamp - a.timestamp : a.timestamp - b.timestamp);

    listContainer.innerHTML = sortedRecords.map(record => {
        const date = new Date(record.timestamp);
        const timeStr = date.toLocaleString('zh-TW', {
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit'
        });
        return `<div class="manage-record-item" data-index="${record.originalIndex}">
            <div class="manage-record-info">
                <span class="manage-record-time">${timeStr}</span>
                <div class="manage-record-fields">
                    <label class="manage-field">Lv. <input type="number" class="manage-input manage-input-level" value="${record.level}" readonly></label>
                    <label class="manage-field">EXP <input type="number" class="manage-input manage-input-exp" value="${record.exp}" readonly></label>
                </div>
            </div>
            <div class="manage-record-actions">
                <button class="btn-edit-record" onclick="toggleEditRecord(this, ${record.originalIndex})" aria-label="編輯此紀錄">
                    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2">
                        <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
                        <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
                    </svg>
                </button>
                <button class="btn-delete-record" onclick="deleteSingleRecord(${record.originalIndex})" aria-label="刪除此紀錄">
                    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2">
                        <polyline points="3 6 5 6 21 6"></polyline>
                        <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                    </svg>
                </button>
            </div>
        </div>`;
    }).join('');
}

// Toggle edit mode for a record row
function toggleEditRecord(btn, index) {
    const row = btn.closest('.manage-record-item');
    const levelInput = row.querySelector('.manage-input-level');
    const expInput = row.querySelector('.manage-input-exp');
    const isEditing = !levelInput.readOnly;

    if (isEditing) {
        // Confirm edit
        const newLevel = parseInt(levelInput.value);
        const newExp = parseInt(expInput.value);

        if (!newLevel || newLevel < 1 || newLevel > 200 || isNaN(newExp) || newExp < 0) {
            alert('請輸入有效的等級 (1-200) 和經驗值');
            return;
        }

        if (newLevel < 200) {
            const expNeeded = expData[newLevel].exp;
            if (newExp >= expNeeded) {
                alert(`現在EXP必須小於 ${formatNumber(expNeeded)} (等級 ${newLevel + 1} 所需經驗值)`);
                return;
            }
        }

        levelHistory[index].level = newLevel;
        levelHistory[index].exp = newExp;
        levelHistory[index].totalExp = calculateTotalExp(newLevel, newExp);
        saveHistory();
        updateRecordCount();

        // Refresh chart if history panel is open
        const historyPanel = document.getElementById('historyPanel');
        if (historyPanel && !historyPanel.classList.contains('hidden')) {
            renderHistoryChart();
        }

        // Switch back to readonly
        levelInput.readOnly = true;
        expInput.readOnly = true;
        levelInput.classList.remove('editing');
        expInput.classList.remove('editing');
        btn.innerHTML = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
            <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
        </svg>`;
    } else {
        // Enter edit mode
        levelInput.readOnly = false;
        expInput.readOnly = false;
        levelInput.classList.add('editing');
        expInput.classList.add('editing');
        levelInput.focus();
        btn.innerHTML = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2">
            <polyline points="20 6 9 17 4 12"></polyline>
        </svg>`;
    }
}

// Delete a single record by its original index
function deleteSingleRecord(index) {
    if (!confirm('確定要刪除此紀錄嗎？')) {
        return;
    }

    levelHistory.splice(index, 1);
    saveHistory();
    updateRecordCount();
    renderManageRecordList();

    // Refresh chart if history panel is open
    const historyPanel = document.getElementById('historyPanel');
    if (historyPanel && !historyPanel.classList.contains('hidden')) {
        renderHistoryChart();
    }
}

// Clear all history with confirmation
function clearAllHistory() {
    if (levelHistory.length === 0) {
        alert('目前沒有記錄可以清除');
        return;
    }

    const confirmation = prompt('此操作將清除所有記錄！\n請輸入 "delete" 以確認刪除：');

    if (confirmation === 'delete') {
        levelHistory = [];
        saveHistory();
        updateRecordCount();
        renderManageRecordList();

        // Refresh chart if history panel is open
        const historyPanel = document.getElementById('historyPanel');
        if (historyPanel && !historyPanel.classList.contains('hidden')) {
            renderHistoryChart();
        }
        alert('所有記錄已清除！');
    } else if (confirmation !== null) {
        alert('輸入不正確，取消刪除');
    }
}

// Export history as JSON file
function exportHistory() {
    if (levelHistory.length === 0) {
        alert('目前沒有記錄可以匯出');
        return;
    }

    // Create JSON string
    const jsonString = JSON.stringify(levelHistory, null, 2);

    // Create blob and download link
    const blob = new Blob([jsonString], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');

    // Generate filename with current date
    const date = new Date();
    const filename = `artale-exp-records-${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, '0')}${String(date.getDate()).padStart(2, '0')}.txt`;

    link.href = url;
    link.download = filename;
    link.click();

    // Clean up
    URL.revokeObjectURL(url);
}

// Show import modal
function showImportModal() {
    const modal = document.getElementById('importModal');
    const textarea = document.getElementById('importTextArea');
    const errorDiv = document.getElementById('importError');

    // Clear previous input and errors
    textarea.value = '';
    errorDiv.classList.add('hidden');
    errorDiv.textContent = '';

    // Show modal
    modal.classList.remove('hidden');
}

// Hide import modal
function hideImportModal() {
    const modal = document.getElementById('importModal');
    modal.classList.add('hidden');
}

// Validate and import history
function confirmImport() {
    const textarea = document.getElementById('importTextArea');
    const errorDiv = document.getElementById('importError');
    const jsonString = textarea.value.trim();

    // Clear previous errors
    errorDiv.classList.add('hidden');
    errorDiv.textContent = '';

    // Validate input
    if (!jsonString) {
        errorDiv.textContent = '請貼上 JSON 資料';
        errorDiv.classList.remove('hidden');
        return;
    }

    try {
        // Parse JSON
        const importedData = JSON.parse(jsonString);

        // Validate data structure
        if (!Array.isArray(importedData)) {
            throw new Error('資料格式錯誤：必須是陣列');
        }

        if (importedData.length === 0) {
            throw new Error('資料為空：沒有記錄可以匯入');
        }

        // Validate each record
        for (let i = 0; i < importedData.length; i++) {
            const record = importedData[i];

            if (!record || typeof record !== 'object') {
                throw new Error(`記錄 ${i + 1} 格式錯誤：必須是物件`);
            }

            if (typeof record.timestamp !== 'number' || record.timestamp <= 0) {
                throw new Error(`記錄 ${i + 1} 的 timestamp 無效`);
            }

            if (typeof record.level !== 'number' || record.level < 1 || record.level > 200) {
                throw new Error(`記錄 ${i + 1} 的 level 無效 (必須在 1-200 之間)`);
            }

            if (typeof record.exp !== 'number' || record.exp < 0) {
                throw new Error(`記錄 ${i + 1} 的 exp 無效`);
            }

            if (typeof record.totalExp !== 'number' || record.totalExp < 0) {
                throw new Error(`記錄 ${i + 1} 的 totalExp 無效`);
            }
        }

        // Ask for confirmation if there are existing records
        if (levelHistory.length > 0) {
            const confirmReplace = confirm(
                `目前已有 ${levelHistory.length} 筆記錄。\n` +
                `匯入 ${importedData.length} 筆新記錄後，將會合併所有記錄。\n\n` +
                `是否繼續？`
            );

            if (!confirmReplace) {
                return;
            }
        }

        // Merge imported data with existing data (avoid duplicates by timestamp)
        const mergedData = [...levelHistory];
        const existingTimestamps = new Set(levelHistory.map(r => r.timestamp));

        importedData.forEach(record => {
            if (!existingTimestamps.has(record.timestamp)) {
                mergedData.push(record);
            }
        });

        // Update history
        levelHistory = mergedData;
        saveHistory();
        updateRecordCount();
        renderHistoryChart();

        // Show success message
        alert(`成功匯入 ${importedData.length} 筆記錄！`);

        // Close modal
        hideImportModal();
    } catch (error) {
        // Show error message
        errorDiv.textContent = `匯入失敗：${error.message}`;
        errorDiv.classList.remove('hidden');
    }
}

// Helper function to get total EXP at a specific level
function getTotalExpAtLevel(level) {
    // Use pre-calculated accumulated exp data for O(1) lookup
    return accumulatedExpData[level - 1] || 0;
}

// Helper function to convert total EXP to level + percentage
function totalExpToLevelPercent(totalExp) {
    // Binary search to find the level (O(log n) instead of O(n))
    let left = 0;
    let right = accumulatedExpData.length - 1;
    let level = 1;

    // Find the highest level where accumulated exp <= totalExp
    while (left <= right) {
        const mid = Math.floor((left + right) / 2);
        if (accumulatedExpData[mid] <= totalExp) {
            level = mid + 1;
            left = mid + 1;
        } else {
            right = mid - 1;
        }
    }

    // Calculate remaining exp in current level
    const expAtLevelStart = accumulatedExpData[level - 1];
    const remainingExp = totalExp - expAtLevelStart;

    // Calculate percentage
    const expForCurrentLevel = expData[level] ? expData[level].exp : 1;
    const percentage = (remainingExp / expForCurrentLevel) * 100;

    return { level, exp: remainingExp, percentage };
}

// Get today's EXP gained from history records
// Total EXP of the last record before today (i.e. the final EXP of the most
// recent day that has a record). Returns null when no such record exists.
function getTodayBaselineTotalExp() {
    if (levelHistory.length === 0) return null;

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todayStart = today.getTime();

    for (let i = levelHistory.length - 1; i >= 0; i--) {
        if (levelHistory[i].timestamp < todayStart) {
            return levelHistory[i].totalExp;
        }
    }
    return null;
}

function getTodayExpGained() {
    if (levelHistory.length === 0) return 0;

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todayStart = today.getTime();
    const yesterdayStart = todayStart - 86400000;

    // Find the last record from today and the last record before today
    let lastTodayRecord = null;
    let lastBeforeTodayRecord = null;

    for (let i = levelHistory.length - 1; i >= 0; i--) {
        const record = levelHistory[i];
        if (record.timestamp >= todayStart) {
            if (!lastTodayRecord) lastTodayRecord = record;
        } else {
            if (!lastBeforeTodayRecord) lastBeforeTodayRecord = record;
            break;
        }
    }

    if (!lastTodayRecord) return 0;
    if (!lastBeforeTodayRecord) {
        // No record before today — find earliest today record as baseline
        let earliestToday = null;
        for (let i = 0; i < levelHistory.length; i++) {
            if (levelHistory[i].timestamp >= todayStart) {
                earliestToday = levelHistory[i];
                break;
            }
        }
        if (earliestToday && lastTodayRecord !== earliestToday) {
            return lastTodayRecord.totalExp - earliestToday.totalExp;
        }
        return 0;
    }

    return lastTodayRecord.totalExp - lastBeforeTodayRecord.totalExp;
}

// Render history chart
function renderHistoryChart() {
    const canvas = document.getElementById('historyChart');
    const ctx = canvas.getContext('2d');

    // Destroy existing chart if it exists
    if (historyChart) {
        historyChart.destroy();
    }

    // If no data, show message
    if (levelHistory.length === 0) {
        // Get container dimensions
        const container = canvas.parentElement;
        const containerWidth = container.clientWidth;
        const containerHeight = container.clientHeight;

        // Set canvas size to match container
        canvas.width = containerWidth;
        canvas.height = containerHeight;

        // Clear canvas and show message
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.font = '16px "Microsoft JhengHei", Arial, sans-serif';
        ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--text-color');
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('尚無記錄資料', canvas.width / 2, canvas.height / 2);
        return;
    }

    // Sort by timestamp
    const sortedHistory = [...levelHistory].sort((a, b) => a.timestamp - b.timestamp);

    // Check if we should aggregate by day
    let displayHistory;
    let previousRecord = null;
    let shouldAggregate = false;
    let dateFormat = { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' };

    if (sortedHistory.length > 0) {
        // Calculate day span and number of distinct days
        const firstDate = new Date(sortedHistory[0].timestamp);
        const lastDate = new Date(sortedHistory[sortedHistory.length - 1].timestamp);
        const daySpan = Math.floor((lastDate - firstDate) / (24 * 60 * 60 * 1000));

        // Count distinct days with records
        const daysWithRecords = new Set();
        sortedHistory.forEach(record => {
            const date = new Date(record.timestamp);
            const dayKey = `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
            daysWithRecords.add(dayKey);
        });

        // Aggregate if span >= 5 days AND has records in >= 5 distinct days
        shouldAggregate = daySpan >= 5 && daysWithRecords.size >= 5;

        if (shouldAggregate) {
            // Group by day and keep only the last record of each day
            const dailyRecords = new Map();
            sortedHistory.forEach(record => {
                const date = new Date(record.timestamp);
                const dayKey = `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
                // Always keep the latest record for each day (overwrite previous)
                dailyRecords.set(dayKey, record);
            });

            // Convert map to array and sort by timestamp
            let allDailyRecords = Array.from(dailyRecords.values()).sort((a, b) => a.timestamp - b.timestamp);

            // Keep the record before the displayed slice for EXP gain calculation
            if (allDailyRecords.length > 10) {
                previousRecord = allDailyRecords[allDailyRecords.length - 11];
            } else if (allDailyRecords.length > 0) {
                // All days shown - use the first raw record of the first day as baseline
                // so the first bar shows EXP gained within that day
                const firstDay = allDailyRecords[0];
                const firstDayDate = new Date(firstDay.timestamp);
                const firstDayKey = `${firstDayDate.getFullYear()}-${firstDayDate.getMonth()}-${firstDayDate.getDate()}`;
                const firstRawRecord = sortedHistory.find(r => {
                    const d = new Date(r.timestamp);
                    return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}` === firstDayKey;
                });
                if (firstRawRecord && firstRawRecord.timestamp < firstDay.timestamp) {
                    previousRecord = firstRawRecord;
                }
            }

            // Show only last 10 days
            displayHistory = allDailyRecords.slice(-10);

            // Use date-only format for x-axis
            dateFormat = { year: 'numeric', month: '2-digit', day: '2-digit' };
        } else {
            // Keep the record before the displayed slice for EXP gain calculation
            if (sortedHistory.length > 10) {
                previousRecord = sortedHistory[sortedHistory.length - 11];
            }

            // Show latest 10 records with time
            displayHistory = sortedHistory.slice(-10);
        }
    } else {
        displayHistory = sortedHistory;
    }

    // If only 1 record, duplicate it with a slight time offset to show a flat line
    if (displayHistory.length === 1) {
        const singleRecord = displayHistory[0];
        // Create a synthetic earlier point (1 hour before) with the same exp
        const syntheticRecord = {
            timestamp: singleRecord.timestamp - (60 * 60 * 1000), // 1 hour earlier
            level: singleRecord.level,
            exp: singleRecord.exp,
            totalExp: singleRecord.totalExp
        };
        displayHistory = [syntheticRecord, singleRecord];
    }

    // Build x-axis labels
    const labels = displayHistory.map((record, i) => {
        const date = new Date(record.timestamp);
        if (shouldAggregate) {
            // Aggregated mode: show DD, with month prefix on first item and month boundaries
            const dd = String(date.getDate()).padStart(2, '0');
            const mm = String(date.getMonth() + 1).padStart(2, '0');
            const yyyy = date.getFullYear();

            if (i === 0) {
                // First item: show YYYY-MM on second line
                return [dd, `${yyyy}-${mm}`];
            }

            // Check if this is a new month compared to the previous item
            const prevDate = new Date(displayHistory[i - 1].timestamp);
            if (date.getMonth() !== prevDate.getMonth() || date.getFullYear() !== prevDate.getFullYear()) {
                return [dd, mm];
            }

            return dd;
        } else {
            // Non-aggregated: show MM/DD HH:mm
            return date.toLocaleDateString('zh-TW', dateFormat);
        }
    });
    const data = displayHistory.map(record => record.totalExp);

    // Calculate EXP gain per entry
    const showExpGain = document.getElementById('showExpGain').checked;
    const expGainData = displayHistory.map((record, i) => {
        if (i === 0) {
            return previousRecord ? record.totalExp - previousRecord.totalExp : 0;
        }
        return record.totalExp - displayHistory[i - 1].totalExp;
    });

    // Date formatter helper
    const fmtDate = (ts) => {
        const d = new Date(ts);
        const yy = String(d.getFullYear()).slice(2);
        const mm = String(d.getMonth() + 1).padStart(2, '0');
        const dd = String(d.getDate()).padStart(2, '0');
        return `${yy}-${mm}-${dd}`;
    };

    // Calculate and display recent average EXP (from displayed entries)
    const recentLabelEl = document.getElementById('avgRecentLabel');
    const recentValueEl = document.getElementById('avgRecentValue');
    const recentDateEl = document.getElementById('avgRecentDate');
    const nonZeroIndices = expGainData.map((v, i) => v > 0 ? i : -1).filter(i => i >= 0);
    if (nonZeroIndices.length > 0) {
        const nonZeroGains = nonZeroIndices.map(i => expGainData[i]);
        const recentAvg = Math.round(nonZeroGains.reduce((a, b) => a + b, 0) / nonZeroGains.length);
        const dayLabel = shouldAggregate ? `過去${nonZeroGains.length}天` : `近${nonZeroGains.length}筆`;
        const firstRecentRecord = displayHistory[nonZeroIndices[0]];
        const lastRecentRecord = displayHistory[nonZeroIndices[nonZeroIndices.length - 1]];
        recentLabelEl.textContent = `${dayLabel}平均每日獲得EXP:`;
        recentValueEl.textContent = formatNumber(recentAvg);
        recentDateEl.textContent = `(${fmtDate(firstRecentRecord.timestamp)} ~ ${fmtDate(lastRecentRecord.timestamp)})`;
    } else {
        recentLabelEl.textContent = '';
        recentValueEl.textContent = '';
        recentDateEl.textContent = '';
    }

    // Calculate and display historical average daily EXP (from ALL records)
    const dailyLabelEl = document.getElementById('avgDailyLabel');
    const dailyValueEl = document.getElementById('avgDailyValue');
    const dailyDateEl = document.getElementById('avgDailyDate');
    if (sortedHistory.length >= 2) {
        const firstAll = sortedHistory[0];
        const lastAll = sortedHistory[sortedHistory.length - 1];
        const totalGain = lastAll.totalExp - firstAll.totalExp;
        const daySpanMs = lastAll.timestamp - firstAll.timestamp;
        const dayCount = daySpanMs / (24 * 60 * 60 * 1000);
        if (dayCount >= 1) {
            const avgDaily = Math.round(totalGain / dayCount);
            dailyLabelEl.textContent = '歷史平均每日獲得EXP:';
            dailyValueEl.textContent = formatNumber(avgDaily);
            dailyDateEl.textContent = `(${fmtDate(firstAll.timestamp)} ~ ${fmtDate(lastAll.timestamp)})`;
        } else {
            dailyLabelEl.textContent = '';
            dailyValueEl.textContent = '';
            dailyDateEl.textContent = '';
        }
    } else {
        dailyLabelEl.textContent = '';
        dailyValueEl.textContent = '';
        dailyDateEl.textContent = '';
    }

    // Find min and max levels from displayed history
    const minLevel = Math.min(...displayHistory.map(r => r.level));
    const currentLevel = parseInt(currentLevelInput.value) || displayHistory[displayHistory.length - 1].level;
    const maxLevel = currentLevel + 1;

    // Calculate min and max total EXP for Y-axis
    const minTotalExp = getTotalExpAtLevel(minLevel);
    const maxTotalExp = getTotalExpAtLevel(maxLevel);

    // Generate Y-axis ticks
    const levelRange = maxLevel - minLevel;
    const yAxisTicks = [];

    // Determine percentage markers based on level range
    let percentageMarkers;
    if (levelRange <= 4) {
        percentageMarkers = [0, 50]; // Show 50% markers for small ranges (3-4 levels)
    } else {
        percentageMarkers = [0]; // Show only level boundaries for large ranges (5+ levels)
    }

    // Generate ticks for each level and percentage
    for (let level = minLevel; level <= maxLevel; level++) {
        const levelTotalExp = getTotalExpAtLevel(level);

        percentageMarkers.forEach(pct => {
            if (level === maxLevel && pct > 0) return; // Don't show percentages for max level

            const expForThisLevel = expData[level] ? expData[level].exp : 0;
            const tickValue = levelTotalExp + (expForThisLevel * pct / 100);

            yAxisTicks.push({
                value: tickValue,
                level: level,
                percentage: pct
            });
        });
    }

    // Get theme colors (read from body where light-theme overrides are applied)
    const computedStyle = getComputedStyle(document.body);
    const textColor = computedStyle.getPropertyValue('--text-color').trim();
    const buttonColor = computedStyle.getPropertyValue('--button-bg').trim();
    const inputBorder = computedStyle.getPropertyValue('--input-border').trim();
    const warningColor = '#f59e0b';

    // Weekend color: contrast against chart background
    const isLight = document.body.classList.contains('light-theme');
    const weekendColor = isLight ? '#cc0000' : '#ff6666';
    const xAxisConfig = {
        ticks: {
            color: function (context) {
                if (!shouldAggregate) return textColor;
                const record = displayHistory[context.index];
                if (record) {
                    const day = new Date(record.timestamp).getDay();
                    if (day === 0 || day === 6) return weekendColor;
                }
                return textColor;
            },
            font: {
                family: "'Microsoft JhengHei', Arial, sans-serif",
                size: 10
            },
            maxRotation: shouldAggregate ? 0 : 45,
            minRotation: shouldAggregate ? 0 : 45,
            autoSkip: false
        },
        grid: {
            color: inputBorder
        }
    };

    // Build datasets
    const datasets = [{
        label: '等級進度',
        data: data,
        borderColor: buttonColor,
        backgroundColor: buttonColor + '33',
        borderWidth: 2,
        tension: 0.1,
        pointRadius: 4,
        pointHoverRadius: 6,
        yAxisID: 'y'
    }];

    let avgExpLineValue = null;

    if (showExpGain) {
        datasets.push({
            label: '獲得EXP',
            data: expGainData,
            type: 'bar',
            backgroundColor: warningColor + '66',
            borderColor: warningColor,
            borderWidth: 1,
            yAxisID: 'yGain',
            order: 2
        });

        // Compute average EXP for the horizontal line plugin
        const nonZeroGainsForLine = expGainData.filter(v => v > 0);
        if (nonZeroGainsForLine.length > 0) {
            avgExpLineValue = Math.round(nonZeroGainsForLine.reduce((a, b) => a + b, 0) / nonZeroGainsForLine.length);
        }

        // Move level line chart to front
        datasets[0].order = 0;
    }

    // Build scales
    const scales = {
        x: xAxisConfig,
        y: {
            position: 'left',
            min: minTotalExp,
            max: maxTotalExp,
            ticks: {
                color: textColor,
                font: {
                    family: "'Microsoft JhengHei', Arial, sans-serif",
                    size: 10
                },
                callback: function (value) {
                    const tick = yAxisTicks.find(t => Math.abs(t.value - value) < 1);
                    if (tick) {
                        if (tick.percentage === 0) {
                            return `Lv.${tick.level}`;
                        } else {
                            return `${tick.percentage}%`;
                        }
                    }
                    return '';
                },
                stepSize: undefined,
                autoSkip: false,
                includeBounds: true
            },
            afterBuildTicks: function (axis) {
                axis.ticks = yAxisTicks.map(tick => ({
                    value: tick.value,
                    label: tick.percentage === 0 ? `Lv.${tick.level}` : `${tick.percentage}%`
                }));
            },
            grid: {
                color: function (context) {
                    const tick = yAxisTicks.find(t => Math.abs(t.value - context.tick.value) < 1);
                    if (tick && tick.percentage === 0) {
                        return textColor + '40';
                    }
                    return inputBorder;
                },
                lineWidth: function (context) {
                    const tick = yAxisTicks.find(t => Math.abs(t.value - context.tick.value) < 1);
                    if (tick && tick.percentage === 0) {
                        return 2;
                    }
                    return 1;
                }
            }
        }
    };

    if (showExpGain) {
        const maxGain = Math.max(...expGainData);
        scales.yGain = {
            position: 'right',
            min: 0,
            max: maxGain * 1.2 || 1,
            ticks: {
                color: warningColor,
                font: {
                    family: "'Microsoft JhengHei', Arial, sans-serif",
                    size: 10
                },
                callback: function (value) {
                    if (value >= 1000000) return (value / 1000000).toFixed(1) + 'M';
                    if (value >= 1000) return (value / 1000).toFixed(0) + 'K';
                    return value;
                }
            },
            grid: {
                drawOnChartArea: false
            }
        };
    }

    // Inline plugin: draw average EXP horizontal line across full chart width
    const avgLinePlugin = {
        id: 'avgExpLine',
        afterDraw: function (chart) {
            if (!showExpGain || avgExpLineValue === null) return;
            const yGainScale = chart.scales.yGain;
            if (!yGainScale) return;
            const yPixel = yGainScale.getPixelForValue(avgExpLineValue);
            const chartArea = chart.chartArea;
            const ctx2 = chart.ctx;
            ctx2.save();
            ctx2.beginPath();
            ctx2.setLineDash([6, 3]);
            ctx2.lineWidth = 2;
            ctx2.strokeStyle = '#ff4444';
            ctx2.moveTo(chartArea.left, yPixel);
            ctx2.lineTo(chartArea.right, yPixel);
            ctx2.stroke();
            ctx2.restore();
        }
    };

    // Create chart
    historyChart = new Chart(ctx, {
        type: 'line',
        data: {
            labels: labels,
            datasets: datasets
        },
        plugins: [avgLinePlugin],
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    labels: {
                        color: textColor,
                        font: {
                            family: "'Microsoft JhengHei', Arial, sans-serif",
                            size: 12
                        },
                        generateLabels: function (chart) {
                            const defaultLabels = Chart.defaults.plugins.legend.labels.generateLabels(chart);
                            if (showExpGain && avgExpLineValue !== null) {
                                defaultLabels.push({
                                    text: '平均EXP',
                                    strokeStyle: '#ff4444',
                                    fillStyle: 'transparent',
                                    lineWidth: 2,
                                    lineDash: [6, 3],
                                    hidden: false,
                                    pointStyle: false
                                });
                            }
                            return defaultLabels;
                        }
                    }
                },
                tooltip: {
                    callbacks: {
                        title: function (tooltipItems) {
                            const idx = tooltipItems[0].dataIndex;
                            const record = displayHistory[idx];
                            if (!record) return '';
                            const d = new Date(record.timestamp);
                            const mm = String(d.getMonth() + 1).padStart(2, '0');
                            const dd = String(d.getDate()).padStart(2, '0');
                            if (shouldAggregate) {
                                return `${mm}-${dd}`;
                            }
                            const hh = String(d.getHours()).padStart(2, '0');
                            const min = String(d.getMinutes()).padStart(2, '0');
                            return `${mm}-${dd} ${hh}:${min}`;
                        },
                        label: function (context) {
                            if (context.dataset.yAxisID === 'yGain') {
                                return `獲得EXP: ${formatNumber(context.raw)}`;
                            }
                            const record = displayHistory[context.dataIndex];
                            if (!record) return '';

                            const { percentage } = totalExpToLevelPercent(record.totalExp);
                            return [
                                `等級: ${record.level} (${percentage.toFixed(1)}%)`,
                                `當前EXP: ${formatNumber(record.exp)}`,
                                `總EXP: ${formatNumber(record.totalExp)}`
                            ];
                        }
                    }
                }
            },
            scales: scales
        }
    });
}

