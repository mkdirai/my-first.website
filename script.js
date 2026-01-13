document.addEventListener('DOMContentLoaded', () => {
    // --- Configuration ---
    const STORAGE_KEY = 'uniCheck_v2_data';
    const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const PERIODS = 6;

    // --- State ---
    let classes = loadClasses();

    // Detail Modal State
    let currentDetailClassId = null;
    let selectedSessionIndex = 0;

    // Temporary Editing State (New)
    let tempEditingState = {
        title: '',
        status: null,
        memo: ''
    };

    // --- DOM Elements ---
    const gridEl = document.getElementById('timetable-grid');

    // Add Modal
    const addModal = document.getElementById('add-modal');
    const addForm = document.getElementById('add-class-form');
    const addInputs = {
        day: document.getElementById('add-day'),
        period: document.getElementById('add-period'),
        name: document.getElementById('class-name'),
        room: document.getElementById('class-room'),
        sessions: document.getElementById('class-sessions'),
        info: document.getElementById('target-slot-info')
    };

    // Settings Modal
    const settingsModal = document.getElementById('settings-modal');

    // Init Theme
    initTheme();

    // Detail Modal
    const detailModal = document.getElementById('detail-modal');
    const detailEls = {
        title: document.getElementById('detail-title'),
        room: document.getElementById('detail-room'),
        presentCount: document.getElementById('detail-present-count'),
        totalCount: document.getElementById('detail-total-count'),
        list: document.getElementById('attendance-list'),
        sessionLabel: document.getElementById('selected-session-label'),
        statusButtons: document.querySelectorAll('.status-btn'),
        memoArea: document.getElementById('memo-area'),
        sessionTitleInput: document.getElementById('session-title'),
        saveBtn: document.getElementById('save-session-btn'), // New
        deleteBtn: document.getElementById('delete-class-btn')
    };

    // --- Initialization ---
    renderTimetable();

    // --- Event Listeners ---

    // Modal Closing (General)
    document.querySelectorAll('.close-modal-btn, .cancel-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const modal = e.target.closest('.modal');
            if (modal) closeModal(modal);
        });
    });


    [addModal, detailModal, settingsModal].forEach(modal => {
        if (!modal) return;
        modal.addEventListener('click', (e) => {
            if (e.target === modal) closeModal(modal);
        });
    });

    // Settings Modal Open
    const settingsBtn = document.getElementById('settings-btn');
    if (settingsBtn) {
        settingsBtn.addEventListener('click', () => openModal(settingsModal));
    }

    // Theme Switching
    const themeRadios = document.querySelectorAll('input[name="app-theme"]');
    themeRadios.forEach(radio => {
        radio.addEventListener('change', (e) => {
            const theme = e.target.value;
            setTheme(theme);
        });
    });

    // Add Class Form
    addForm.addEventListener('submit', handleAddClass);

    // Detail Actions
    detailEls.deleteBtn.addEventListener('click', handleDeleteClass);

    // Status Buttons (Detail) - Updates temp state only
    detailEls.statusButtons.forEach(btn => {
        btn.addEventListener('click', (e) => {
            const status = e.target.dataset.status === 'null' ? null : e.target.dataset.status;
            tempEditingState.status = status;
            updateRightPanelUI(); // Reflect in buttons
        });
    });

    // Memo Input (Detail) - Updates temp state only
    detailEls.memoArea.addEventListener('input', (e) => {
        tempEditingState.memo = e.target.value;
    });

    // Session Title Input (Detail) - Updates temp state only
    detailEls.sessionTitleInput.addEventListener('input', (e) => {
        tempEditingState.title = e.target.value;
    });

    // Save Button (Detail) - Commits changes
    detailEls.saveBtn.addEventListener('click', commitSessionChanges);


    // --- Core Functions ---

    function loadClasses() {
        try {
            const stored = localStorage.getItem(STORAGE_KEY);
            let data = stored ? JSON.parse(stored) : [];
            data.forEach(c => {
                if (!c.sessionTitles) {
                    c.sessionTitles = Array(c.totalSessions).fill('');
                } else if (c.sessionTitles.length < c.totalSessions) {
                    while (c.sessionTitles.length < c.totalSessions) c.sessionTitles.push('');
                }
            });
            return data;
        } catch (e) {
            console.error('Data load error:', e);
            return [];
        }
    }

    function saveClasses() {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(classes));
        renderTimetable();
    }

    // --- Rendering Timetable ---

    function renderTimetable() {
        gridEl.innerHTML = '';

        for (let p = 1; p <= PERIODS; p++) {
            const label = document.createElement('div');
            label.className = 'period-label';
            label.innerHTML = `${p}<span>--:--</span>`;
            gridEl.appendChild(label);

            DAYS.forEach(day => {
                const cell = document.createElement('div');
                cell.className = 'timetable-cell empty';
                cell.dataset.day = day;
                cell.dataset.period = p;

                const classItem = classes.find(c => c.day === day && c.period === p);

                if (classItem) {
                    cell.classList.remove('empty');
                    cell.addEventListener('click', () => openDetailModal(classItem));

                    const present = classItem.attendance.filter(s => s === 'present').length;
                    const progress = (present / classItem.totalSessions) * 100;

                    cell.innerHTML = `
                        <div class="cell-name">${classItem.name}</div>
                        <div class="cell-room">${classItem.room || ''}</div>
                        <div class="cell-attendance-bar">
                            <div class="cell-attendance-value" style="width: ${progress}%"></div>
                        </div>
                    `;
                } else {
                    cell.addEventListener('click', () => openAddModal(day, p));
                }

                gridEl.appendChild(cell);
            });
        }
    }

    // --- Add Class Logic ---

    function openAddModal(day, period) {
        addForm.reset();
        addInputs.day.value = day;
        addInputs.period.value = period;
        addInputs.sessions.value = 15;
        addInputs.info.textContent = `${day} ${period}限`;

        openModal(addModal);
        setTimeout(() => addInputs.name.focus(), 100);
    }

    function handleAddClass(e) {
        e.preventDefault();
        const name = addInputs.name.value.trim();
        const room = addInputs.room.value.trim();
        const total = parseInt(addInputs.sessions.value, 10);
        const day = addInputs.day.value;
        const period = parseInt(addInputs.period.value, 10);

        if (!name || total < 1) return;

        const idx = classes.findIndex(c => c.day === day && c.period === period);
        if (idx !== -1) {
            if (!confirm('この時限には授業があります。上書きしますか？')) return;
            classes.splice(idx, 1);
        }

        const newClass = {
            id: Date.now().toString(),
            name, room, day, period, totalSessions: total,
            attendance: Array(total).fill(null),
            memos: Array(total).fill(''),
            sessionTitles: Array(total).fill('')
        };

        classes.push(newClass);
        saveClasses();
        closeModal(addModal);
    }

    // --- Detail Modal Logic ---

    function openDetailModal(classItem) {
        currentDetailClassId = classItem.id;

        // Header Info
        detailEls.title.textContent = classItem.name;
        detailEls.room.textContent = classItem.room ? `教室: ${classItem.room}` : '教室: --';
        detailEls.totalCount.textContent = classItem.totalSessions;

        // Initialize view with first session
        selectSession(0);
        openModal(detailModal);
    }

    function selectSession(index) {
        selectedSessionIndex = index;
        const classItem = classes.find(c => c.id === currentDetailClassId);

        // Load persistend data into temp state
        tempEditingState = {
            title: classItem.sessionTitles[index] || '',
            status: classItem.attendance[index],
            memo: classItem.memos[index] || ''
        };

        // Render both panels
        updateDetailListInfo(classItem); // Update list selection/content
        updateRightPanelUI();  // Update inputs/buttons with temp state
    }

    function updateDetailListInfo(classItem) {
        // 1. Update Attendance Count
        const presentCount = classItem.attendance.filter(s => s === 'present').length;
        detailEls.presentCount.textContent = presentCount;

        // 2. Render List
        // Note: List shows SAVED data, not temp data (until saved)
        detailEls.list.innerHTML = '';
        classItem.attendance.forEach((status, i) => {
            const li = document.createElement('div');
            li.className = 'list-item';
            if (i === selectedSessionIndex) li.classList.add('selected');

            let statusText = '-';
            let statusClass = 'null';
            if (status === 'present') { statusText = '出席'; statusClass = 'present'; }
            if (status === 'absent') { statusText = '欠席'; statusClass = 'absent'; }
            if (status === 'late') { statusText = '遅刻'; statusClass = 'late'; }

            const title = classItem.sessionTitles && classItem.sessionTitles[i] ? classItem.sessionTitles[i] : 'タイトルなし';
            const titleStyle = classItem.sessionTitles && classItem.sessionTitles[i] ? '' : 'color: var(--text-muted); font-style: italic; opacity: 0.5;';

            li.innerHTML = `
                <div class="item-index">#${i + 1}</div>
                <div class="item-title" style="${titleStyle}">${title}</div>
                <div class="item-status ${statusClass}">${statusText}</div>
            `;

            li.addEventListener('click', () => {
                // Warning? "Unsaved changes will be lost"
                // For now, implicit discard.
                selectSession(i);
            });

            detailEls.list.appendChild(li);
        });

        // Scroll to selected?
        const selected = detailEls.list.children[selectedSessionIndex];
        if (selected) selected.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }

    function updateRightPanelUI() {
        // Label
        detailEls.sessionLabel.textContent = `第${selectedSessionIndex + 1}回`;

        // Buttons State (from Temp State)
        const currentStatus = tempEditingState.status;
        detailEls.statusButtons.forEach(btn => {
            const btnStatus = btn.dataset.status === 'null' ? null : btn.dataset.status;
            if (btnStatus === currentStatus) btn.classList.add('active');
            else btn.classList.remove('active');
        });

        // Inputs (from Temp State)
        detailEls.memoArea.value = tempEditingState.memo;
        detailEls.sessionTitleInput.value = tempEditingState.title;
    }

    // --- Actions ---

    function commitSessionChanges() {
        if (!currentDetailClassId) return;
        const classItem = classes.find(c => c.id === currentDetailClassId);

        // Apply temp state to persistent model
        classItem.attendance[selectedSessionIndex] = tempEditingState.status;
        classItem.memos[selectedSessionIndex] = tempEditingState.memo;
        classItem.sessionTitles[selectedSessionIndex] = tempEditingState.title;

        // Persist
        saveClasses();

        // Refresh List View to show new saved data
        updateDetailListInfo(classItem);

        // Visual Feedback
        const originalText = detailEls.saveBtn.textContent;
        detailEls.saveBtn.textContent = '保存しました！';
        detailEls.saveBtn.style.background = 'linear-gradient(135deg, #27ae60, #27ae60)'; // darker green
        setTimeout(() => {
            detailEls.saveBtn.textContent = originalText;
            detailEls.saveBtn.style.background = ''; // reset to CSS
        }, 1000);
    }

    function handleDeleteClass() {
        if (!confirm('この授業を削除しますか？\n(データは完全に消去されます)')) return;

        classes = classes.filter(c => c.id !== currentDetailClassId);
        saveClasses();
        closeModal(detailModal);
    }

    // --- Helpers ---
    function openModal(el) {
        el.classList.remove('hidden');
        requestAnimationFrame(() => {
            el.classList.add('active');
        });
    }

    function closeModal(el) {
        el.classList.remove('active');
        setTimeout(() => {
            el.classList.add('hidden');
            if (el === detailModal) currentDetailClassId = null;
        }, 200);
    }

    // --- Theme Logic ---

    function initTheme() {
        const savedTheme = localStorage.getItem('uniCheck_theme') || 'dark';
        setTheme(savedTheme, false);
    }

    function setTheme(theme, save = true) {
        // Set attribute on HTML or Body
        // Using document.documentElement (html tag) is standard for variables
        document.documentElement.setAttribute('data-theme', theme);

        // Update Radio Button if needed (for initial load)
        const radio = document.querySelector(`input[name="app-theme"][value="${theme}"]`);
        if (radio) radio.checked = true;

        // Update Subtitle
        const subtitle = document.querySelector('.subtitle');
        if (subtitle) {
            subtitle.textContent = theme === 'light' ? 'Sunny Orange Edition' : 'Space Blue Edition';
        }

        if (save) {
            localStorage.setItem('uniCheck_theme', theme);
        }
    }
});
