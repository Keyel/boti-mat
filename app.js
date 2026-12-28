(() => {
  'use strict';

  const MAX_SCORE = 50;
  const STORAGE_KEY = 'boti-mat-data-v1';
  const DIRTY_KEY = 'boti-mat-dirty-v1';
  const EXPORTED_AT_KEY = 'boti-mat-exported-at-v1';
  const DEFAULT_FILENAME = 'boti-mat-adatok.json';

  const DEFAULT_SETTINGS = {
    targetScore: 35,
    movingWindow: 5,
    showMA: true,
    showTrend: true,
    showTarget: true,
    activeView: 'progress',
  };

  /** @type {{ version: number, settings: typeof DEFAULT_SETTINGS, entries: Array<any> }} */
  let state = loadState();
  let isDirty = loadDirtyFlag();
  let editingId = null;
  let linkedFileHandle = null;
  let toastTimer = null;

  // Check File System Access API availability (works in Chrome/Edge on http://localhost or https://)
  const canUseFilePicker =
    typeof window.showSaveFilePicker === 'function' &&
    typeof window.showOpenFilePicker === 'function' &&
    window.isSecureContext &&
    window.location.protocol !== 'file:';

  // DOM references
  const el = {
    saveStatus: document.getElementById('saveStatus'),
    btnLinkFile: document.getElementById('btnLinkFile'),
    btnSaveFile: document.getElementById('btnSaveFile'),
    btnLoadFile: document.getElementById('btnLoadFile'),
    fileInput: document.getElementById('fileInput'),
    syncBanner: document.getElementById('syncBanner'),
    syncBannerText: document.getElementById('syncBannerText'),
    btnBannerClose: document.getElementById('btnBannerClose'),

    statCount: document.getElementById('statCount'),
    statCountSub: document.getElementById('statCountSub'),
    statAvg: document.getElementById('statAvg'),
    statAvgSub: document.getElementById('statAvgSub'),
    statTrendLabel: document.getElementById('statTrendLabel'),
    statTrend: document.getElementById('statTrend'),
    statTrendSub: document.getElementById('statTrendSub'),
    statBest: document.getElementById('statBest'),
    statBestSub: document.getElementById('statBestSub'),

    formHeading: document.getElementById('formHeading'),
    editNotice: document.getElementById('editNotice'),
    btnCancelEdit: document.getElementById('btnCancelEdit'),
    entryForm: document.getElementById('entryForm'),
    inputYear: document.getElementById('inputYear'),
    inputSet: document.getElementById('inputSet'),
    inputScore: document.getElementById('inputScore'),
    inputDate: document.getElementById('inputDate'),
    inputNote: document.getElementById('inputNote'),
    btnSubmit: document.getElementById('btnSubmit'),

    tabProgress: document.getElementById('tabProgress'),
    tabYears: document.getElementById('tabYears'),
    progressControls: document.getElementById('progressControls'),
    yearsControls: document.getElementById('yearsControls'),
    chkMA: document.getElementById('chkMA'),
    selWindow: document.getElementById('selWindow'),
    chkTrend: document.getElementById('chkTrend'),
    chkTarget: document.getElementById('chkTarget'),
    inputTarget: document.getElementById('inputTarget'),
    chartInfo: document.getElementById('chartInfo'),
    chartWrap: document.getElementById('chartWrap'),
    chartEmpty: document.getElementById('chartEmpty'),
    chartSvg: document.getElementById('chartSvg'),
    chartTooltip: document.getElementById('chartTooltip'),
    btnLoadSample: document.getElementById('btnLoadSample'),

    tableCount: document.getElementById('tableCount'),
    searchInput: document.getElementById('searchInput'),
    sortSelect: document.getElementById('sortSelect'),
    tableBody: document.getElementById('tableBody'),
    tableEmpty: document.getElementById('tableEmpty'),
    btnExportCsv: document.getElementById('btnExportCsv'),
    btnClearAll: document.getElementById('btnClearAll'),

    toast: document.getElementById('toast'),
  };

  // --- Persistence ---
  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return normalizePayload(parsed);
      }
    } catch (err) {
      console.warn('Nem sikerült beolvasni a localStorage adatokat:', err);
    }
    return {
      version: 1,
      settings: { ...DEFAULT_SETTINGS },
      entries: [],
    };
  }

  function loadDirtyFlag() {
    try {
      return localStorage.getItem(DIRTY_KEY) === '1';
    } catch {
      return false;
    }
  }

  function setDirty(dirty) {
    isDirty = dirty;
    try {
      localStorage.setItem(DIRTY_KEY, dirty ? '1' : '0');
    } catch {
      // Ignore storage errors
    }
    renderSaveStatus();
  }

  function getLocalExportedAt() {
    try {
      return localStorage.getItem(EXPORTED_AT_KEY) || '';
    } catch {
      return '';
    }
  }

  function setLocalExportedAt(iso) {
    try {
      if (iso) localStorage.setItem(EXPORTED_AT_KEY, iso);
      else localStorage.removeItem(EXPORTED_AT_KEY);
    } catch {
      // Ignore storage errors
    }
  }

  function persistLocal({ markDirty = true } = {}) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (err) {
      showToast('Hiba: a böngésző nem tudta helyben menteni az adatokat.');
    }
    if (markDirty) {
      setDirty(true);
      if (linkedFileHandle) {
        writeToLinkedFile().catch((err) => {
          console.warn('Automatikus fájlba írás hiba:', err);
          showToast('Automatikus fájlmentés sikertelen – ments kézzel!');
        });
      }
    }
  }

  function normalizePayload(data) {
    const rawEntries = Array.isArray(data) ? data : Array.isArray(data?.entries) ? data.entries : [];
    const entries = rawEntries
      .map((item) => normalizeEntry(item))
      .filter((item) => item !== null);
    const settings = {
      ...DEFAULT_SETTINGS,
      ...(data && typeof data === 'object' && !Array.isArray(data) && data.settings ? data.settings : {}),
    };
    settings.targetScore = clamp(Number(settings.targetScore) || 35, 0, MAX_SCORE);
    settings.movingWindow = [3, 5, 7].includes(Number(settings.movingWindow)) ? Number(settings.movingWindow) : 5;
    settings.showMA = Boolean(settings.showMA);
    settings.showTrend = Boolean(settings.showTrend);
    settings.showTarget = Boolean(settings.showTarget);
    settings.activeView = settings.activeView === 'years' ? 'years' : 'progress';
    return { version: 1, settings, entries };
  }

  function normalizeEntry(item) {
    if (!item || typeof item !== 'object') return null;
    const ev = parseInt(item.ev, 10);
    const feladatsor = parseInt(item.feladatsor, 10);
    const pont = Number(item.pont);
    if (!Number.isFinite(ev) || ev < 2000 || ev > 2040) return null;
    if (!Number.isFinite(feladatsor) || feladatsor < 1 || feladatsor > 5) return null;
    if (!Number.isFinite(pont) || pont < 0 || pont > MAX_SCORE) return null;
    const datum = isValidDateStr(item.datum) ? item.datum : '';
    const megjegyzes = typeof item.megjegyzes === 'string' ? item.megjegyzes.trim().slice(0, 120) : '';
    return {
      id: typeof item.id === 'string' && item.id ? item.id : makeId(),
      ev,
      feladatsor,
      datum,
      pont: Math.round(pont * 2) / 2,
      megjegyzes,
    };
  }

  // --- File Sync / Export / Import ---
  function renderSaveStatus() {
    if (linkedFileHandle && !isDirty) {
      el.saveStatus.textContent = `Összekötve: ${linkedFileHandle.name}`;
      el.saveStatus.className = 'status-badge status-linked';
      return;
    }
    if (state.entries.length === 0) {
      el.saveStatus.textContent = 'Még nincs adat';
      el.saveStatus.className = 'status-badge status-clean';
      return;
    }
    if (isDirty) {
      el.saveStatus.textContent = 'Nincs fájlba mentve';
      el.saveStatus.className = 'status-badge status-dirty';
    } else {
      el.saveStatus.textContent = 'Fájlba mentve';
      el.saveStatus.className = 'status-badge status-clean';
    }
  }

  async function writeToLinkedFile() {
    if (!linkedFileHandle) return;
    const payload = buildExportPayload();
    const writable = await linkedFileHandle.createWritable();
    await writable.write(JSON.stringify(payload, null, 2));
    await writable.close();
    setLocalExportedAt(payload.exportedAt);
    setDirty(false);
  }

  function buildExportPayload() {
    return {
      version: 1,
      exportedAt: new Date().toISOString(),
      maxScore: MAX_SCORE,
      settings: state.settings,
      entries: getOrderedEntries(),
    };
  }

  async function handleSaveFile() {
    if (linkedFileHandle) {
      try {
        await writeToLinkedFile();
        showToast(`Mentve: ${linkedFileHandle.name}`);
        return;
      } catch (err) {
        console.warn(err);
      }
    }

    const payload = buildExportPayload();
    const json = JSON.stringify(payload, null, 2);
    if (canUseFilePicker) {
      try {
        const handle = await window.showSaveFilePicker({
          suggestedName: DEFAULT_FILENAME,
          types: [{ description: 'JSON adatfájl', accept: { 'application/json': ['.json'] } }],
        });
        linkedFileHandle = handle;
        const writable = await handle.createWritable();
        await writable.write(json);
        await writable.close();
        setLocalExportedAt(payload.exportedAt);
        setDirty(false);
        el.btnLinkFile.textContent = 'Fájl cseréje';
        showToast(`Mentve és összekötve: ${handle.name}`);
        return;
      } catch (err) {
        if (err && err.name === 'AbortError') return;
        console.warn('Save picker fallback:', err);
      }
    }

    downloadBlob(json, DEFAULT_FILENAME, 'application/json;charset=utf-8');
    setLocalExportedAt(payload.exportedAt);
    setDirty(false);
    showToast(`Letöltve: ${DEFAULT_FILENAME}`);
  }

  async function handleLinkFile() {
    if (!canUseFilePicker) return;
    try {
      const [handle] = await window.showOpenFilePicker({
        types: [{ description: 'JSON adatfájl', accept: { 'application/json': ['.json'] } }],
      });
      const file = await handle.getFile();
      const text = await file.text();
      if (text.trim()) {
        const parsed = JSON.parse(text);
        const loaded = normalizePayload(parsed);
        if (
          state.entries.length > 0 &&
          !confirm(
            `Betöltöd a(z) "${handle.name}" fájl tartalmát (${loaded.entries.length} bejegyzés)? A jelenlegi lista erre cserélődik, utána minden módosítás automatikusan ebbe a fájlba mentődik.`
          )
        ) {
          return;
        }
        state = loaded;
        setLocalExportedAt(typeof parsed?.exportedAt === 'string' ? parsed.exportedAt : '');
        syncControlsFromState();
      }
      linkedFileHandle = handle;
      persistLocal({ markDirty: false });
      setDirty(false);
      el.btnLinkFile.textContent = 'Fájl cseréje';
      renderAll();
      showToast(`Automatikus mentés aktív: ${handle.name}`);
    } catch (err) {
      if (err && err.name === 'AbortError') return;
      if (err && (err.name === 'SecurityError' || err.name === 'NotAllowedError')) {
        showToast('A böngésző ezen a címen tiltja a közvetlen fájlszinkront – használd a Mentés fájlba gombot.');
        return;
      }
      showToast('Nem sikerült megnyitni a fájlt. Ellenőrizd, hogy érvényes JSON-e.');
    }
  }

  function handleLoadFileClick() {
    el.fileInput.value = '';
    el.fileInput.click();
  }

  async function handleFileInputChange(ev) {
    const file = ev.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const loaded = normalizePayload(parsed);
      if (loaded.entries.length === 0) {
        showToast('A fájl nem tartalmaz érvényes bejegyzéseket.');
        return;
      }
      if (state.entries.length > 0) {
        const replace = confirm(
          `A fájlban ${loaded.entries.length} bejegyzés van.\n\nOK = jelenlegi adatok lecserélése\nMégse = importálás kihagyása`
        );
        if (!replace) return;
      }
      state = loaded;
      setLocalExportedAt(typeof parsed?.exportedAt === 'string' ? parsed.exportedAt : '');
      syncControlsFromState();
      persistLocal({ markDirty: false });
      setDirty(false);
      suggestNextFormValues();
      renderAll();
      showToast(`Sikeresen betöltve: ${loaded.entries.length} eredmény.`);
    } catch (err) {
      showToast('Hiba a fájl olvasásakor. Biztosan JSON mentésfájl?');
    }
  }

  function handleExportCsv() {
    const ordered = getOrderedEntries();
    if (ordered.length === 0) {
      showToast('Nincs exportálható adat.');
      return;
    }
    const header = ['Sorszám', 'Év', 'Feladatsor', 'Dátum', 'Pontszám', 'Max', 'Százalék', 'Megjegyzés'];
    const rows = ordered.map((e, i) => [
      i + 1,
      e.ev,
      e.feladatsor,
      e.datum,
      String(e.pont).replace('.', ','),
      MAX_SCORE,
      `${Math.round((e.pont / MAX_SCORE) * 100)}%`,
      `"${(e.megjegyzes || '').replace(/"/g, '""')}"`,
    ]);
    const csv = '\uFEFF' + [header.join(';'), ...rows.map((r) => r.join(';'))].join('\r\n');
    downloadBlob(csv, 'boti-mat-eredmenyek.csv', 'text/csv;charset=utf-8');
    showToast('CSV exportálva (Excelben megnyitható).');
  }

  async function tryAutoLoadFromRepo() {
    // Only works over http:// or https:// (e.g. GitHub Pages or localhost), not file://
    if (window.location.protocol === 'file:' || typeof fetch !== 'function') return;
    try {
      const resp = await fetch(`./${DEFAULT_FILENAME}?t=${Date.now()}`, { cache: 'no-store' });
      if (!resp.ok) return;
      const parsed = await resp.json();
      const loaded = normalizePayload(parsed);
      if (loaded.entries.length === 0) return;

      const remoteExportedAt = typeof parsed?.exportedAt === 'string' ? parsed.exportedAt : '';
      const localExportedAt = getLocalExportedAt();
      const remoteJson = JSON.stringify(loaded.entries);
      const localJson = JSON.stringify(state.entries);
      const isDifferent = remoteJson !== localJson;

      if (state.entries.length === 0) {
        state = loaded;
        setLocalExportedAt(remoteExportedAt);
        syncControlsFromState();
        persistLocal({ markDirty: false });
        setDirty(false);
        suggestNextFormValues();
        renderAll();
        showToast(`Betöltve (${DEFAULT_FILENAME}): ${loaded.entries.length} eredmény.`);
        return;
      }

      if (!isDifferent) return;

      // Determine whether the remote file is strictly newer than what this browser last saved/loaded
      const remoteIsNewer =
        remoteExportedAt && (!localExportedAt || remoteExportedAt > localExportedAt);
      const localIsOlderOrUnknown = !remoteExportedAt && !localExportedAt;

      if (!isDirty && (remoteIsNewer || localIsOlderOrUnknown)) {
        state = loaded;
        setLocalExportedAt(remoteExportedAt);
        syncControlsFromState();
        persistLocal({ markDirty: false });
        setDirty(false);
        suggestNextFormValues();
        renderAll();
        showToast(`Frissítve a(z) ${DEFAULT_FILENAME} fájlból (${loaded.entries.length} eredmény).`);
      } else if (isDirty && remoteIsNewer) {
        el.syncBannerText.innerHTML =
          `Újabb <strong>${DEFAULT_FILENAME}</strong> fájl érhető el (${loaded.entries.length} eredmény). ` +
          `A helyi módosításaid megmaradtak – ` +
          `<button id="btnApplyRemote" class="link-btn" type="button">betöltés a szerverről</button>`;
        el.syncBanner.hidden = false;
        const applyBtn = document.getElementById('btnApplyRemote');
        if (applyBtn) {
          applyBtn.addEventListener('click', () => {
            if (!confirm('Lecseréled a nem mentett helyi adatokat a szerveren lévő fájlra?')) return;
            state = loaded;
            setLocalExportedAt(remoteExportedAt);
            syncControlsFromState();
            persistLocal({ markDirty: false });
            setDirty(false);
            suggestNextFormValues();
            el.syncBanner.hidden = true;
            renderAll();
            showToast(`Frissítve: ${loaded.entries.length} eredmény.`);
          });
        }
      }
    } catch {
      // Missing or unreadable remote JSON file is silently ignored
    }
  }

  function downloadBlob(content, filename, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  // --- Data Ordering & Math ---
  // Ordered strictly by exam year and set number (2004/1, 2004/2, 2005/1, ...)
  function getOrderedEntries() {
    return [...state.entries].sort((a, b) => {
      if (a.ev !== b.ev) return a.ev - b.ev;
      if (a.feladatsor !== b.feladatsor) return a.feladatsor - b.feladatsor;
      if (a.datum && b.datum && a.datum !== b.datum) return a.datum.localeCompare(b.datum);
      return a.id.localeCompare(b.id);
    });
  }

  function computeMovingAverage(values, win) {
    return values.map((_, i) => {
      const start = Math.max(0, i - win + 1);
      const slice = values.slice(start, i + 1);
      return slice.reduce((acc, v) => acc + v, 0) / slice.length;
    });
  }

  function computeLinearRegression(values) {
    const n = values.length;
    if (n < 2) return null;
    let sumX = 0;
    let sumY = 0;
    let sumXY = 0;
    let sumXX = 0;
    for (let i = 0; i < n; i++) {
      sumX += i;
      sumY += values[i];
      sumXY += i * values[i];
      sumXX += i * i;
    }
    const denom = n * sumXX - sumX * sumX;
    if (denom === 0) return null;
    const slope = (n * sumXY - sumX * sumY) / denom;
    const intercept = (sumY - slope * sumX) / n;
    return {
      slope,
      intercept,
      at: (x) => intercept + slope * x,
    };
  }

  // --- Form handling ---
  function suggestNextFormValues() {
    if (state.entries.length === 0) {
      el.inputYear.value = '2004';
      el.inputSet.value = '1';
      return;
    }
    const byExam = [...state.entries].sort((a, b) => a.ev - b.ev || a.feladatsor - b.feladatsor);
    const latest = byExam[byExam.length - 1];
    if (latest.feladatsor < 2) {
      el.inputYear.value = String(latest.ev);
      el.inputSet.value = String(latest.feladatsor + 1);
    } else {
      el.inputYear.value = String(latest.ev + 1);
      el.inputSet.value = '1';
    }
  }

  function enterEditMode(entry) {
    editingId = entry.id;
    el.inputYear.value = String(entry.ev);
    el.inputSet.value = String(entry.feladatsor);
    el.inputScore.value = String(entry.pont);
    el.inputDate.value = entry.datum || '';
    el.inputNote.value = entry.megjegyzes || '';
    el.formHeading.textContent = `Szerkesztés: ${entry.ev} / ${entry.feladatsor}. feladatsor`;
    el.editNotice.hidden = false;
    el.btnSubmit.textContent = 'Frissítés';
    el.inputScore.focus();
    el.inputScore.select();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function exitEditMode() {
    editingId = null;
    el.formHeading.textContent = 'Új eredmény rögzítése';
    el.editNotice.hidden = true;
    el.btnSubmit.textContent = 'Hozzáadás';
    el.inputScore.value = '';
    el.inputNote.value = '';
  }

  function handleFormSubmit(ev) {
    ev.preventDefault();
    const year = parseInt(el.inputYear.value, 10);
    const setNum = parseInt(el.inputSet.value, 10);
    const scoreRaw = Number(String(el.inputScore.value).replace(',', '.'));
    const datum = el.inputDate.value.trim();
    const note = el.inputNote.value.trim();

    if (!Number.isFinite(year) || year < 2000 || year > 2040) {
      showToast('Adj meg egy érvényes évet (2000–2040).');
      el.inputYear.focus();
      return;
    }
    if (!Number.isFinite(scoreRaw) || scoreRaw < 0 || scoreRaw > MAX_SCORE) {
      showToast(`A pontszám 0 és ${MAX_SCORE} között lehet.`);
      el.inputScore.focus();
      return;
    }
    if (datum && !isValidDateStr(datum)) {
      showToast('Adj meg egy érvényes dátumot, vagy hagyd üresen.');
      el.inputDate.focus();
      return;
    }

    const score = Math.round(scoreRaw * 2) / 2;

    if (editingId) {
      const idx = state.entries.findIndex((x) => x.id === editingId);
      if (idx !== -1) {
        const duplicate = state.entries.find(
          (x) => x.id !== editingId && x.ev === year && x.feladatsor === setNum
        );
        if (
          duplicate &&
          !confirm(`Már létezik ${year} / ${setNum}. feladatsor (${duplicate.pont} pont). Biztosan folytatod?`)
        ) {
          return;
        }
        state.entries[idx] = {
          ...state.entries[idx],
          ev: year,
          feladatsor: setNum,
          datum,
          pont: score,
          megjegyzes: note,
        };
        persistLocal();
        exitEditMode();
        suggestNextFormValues();
        renderAll();
        showToast(`Frissítve: ${year} / ${setNum}. – ${formatNum(score)} pont`);
        return;
      }
      exitEditMode();
    }

    // Check duplicate on new entry
    const existing = state.entries.find((x) => x.ev === year && x.feladatsor === setNum);
    if (existing) {
      const existingDateText = existing.datum ? `, ${existing.datum}` : '';
      const overwrite = confirm(
        `A(z) ${year} / ${setNum}. feladatsor már rögzítve van (${formatNum(existing.pont)} pont${existingDateText}).\n\nOK = felülírás az új adattal\nMégse = nem mentjük (marad a régi)`
      );
      if (overwrite) {
        existing.datum = datum;
        existing.pont = score;
        existing.megjegyzes = note;
        persistLocal();
        el.inputScore.value = '';
        el.inputNote.value = '';
        suggestNextFormValues();
        renderAll();
        el.inputScore.focus();
        showToast(`Felülírva: ${year} / ${setNum}. – ${formatNum(score)} pont`);
      }
      return;
    }

    state.entries.push({
      id: makeId(),
      ev: year,
      feladatsor: setNum,
      datum,
      pont: score,
      megjegyzes: note,
    });
    persistLocal();

    // Fast paper entry: advance year/set and keep focus on score
    if (setNum === 1) {
      el.inputSet.value = '2';
    } else {
      el.inputYear.value = String(year + 1);
      el.inputSet.value = '1';
    }
    el.inputScore.value = '';
    el.inputNote.value = '';
    el.inputScore.focus();

    renderAll();
    showToast(`Hozzáadva: ${year} / ${setNum}. – ${formatNum(score)} pont`);
  }

  // --- Sample Data ---
  function loadSampleData() {
    if (state.entries.length > 0 && !confirm('Lecseréled a jelenlegi adatokat mintaadatokra?')) {
      return;
    }
    const sampleScores = [
      [2004, 1, '', 26, 'első próbálkozás'],
      [2004, 2, '', 29, ''],
      [2005, 1, '', 25, 'számolási hibák'],
      [2005, 2, '', 32, ''],
      [2006, 1, '', 30, ''],
      [2006, 2, '', 35, 'geometria jól ment'],
      [2006, 3, '', 33, 'pótpótfelvételi'],
      [2007, 1, '', 31, 'fáradt volt'],
      [2007, 2, '', 37, ''],
      [2008, 1, '', 36, ''],
      [2008, 2, '', 40, 'eddigi legjobb!'],
      [2009, 1, '', 38, ''],
      [2009, 2, '', 42, 'nagyon sima'],
      [2010, 1, '', 39, ''],
    ];
    state.entries = sampleScores.map(([ev, feladatsor, datum, pont, megjegyzes]) => ({
      id: makeId(),
      ev,
      feladatsor,
      datum,
      pont,
      megjegyzes,
    }));
    persistLocal({ markDirty: false });
    setDirty(false);
    suggestNextFormValues();
    renderAll();
    showToast('14 mintaeredmény betöltve (bármikor törölhető).');
  }

  // --- Rendering ---
  function renderAll() {
    renderSaveStatus();
    renderStats();
    renderChart();
    renderTable();
  }

  function renderStats() {
    const ordered = getOrderedEntries();
    const n = ordered.length;

    if (n === 0) {
      el.statCount.textContent = '0 db';
      el.statCountSub.textContent = 'Még nincs rögzített eredmény';
      el.statAvg.textContent = '–';
      el.statAvgSub.textContent = `Max. ${MAX_SCORE} pontból`;
      el.statTrendLabel.textContent = 'Fejlődés (trend)';
      el.statTrend.textContent = '–';
      el.statTrend.className = 'stat-value';
      el.statTrendSub.textContent = 'Legalább 2 eredmény szükséges';
      el.statBest.textContent = '–';
      el.statBestSub.textContent = '–';
      return;
    }

    const scores = ordered.map((e) => e.pont);
    const years = ordered.map((e) => e.ev);
    const minYear = Math.min(...years);
    const maxYear = Math.max(...years);

    el.statCount.textContent = `${n} db`;
    el.statCountSub.textContent = minYear === maxYear ? `${minYear}. év` : `${minYear}–${maxYear}. évek`;

    const avg = scores.reduce((a, b) => a + b, 0) / n;
    el.statAvg.textContent = `${formatNum(avg)} / ${MAX_SCORE}`;
    el.statAvgSub.textContent = `${Math.round((avg / MAX_SCORE) * 100)}% átlagosan`;

    // Trend comparison: last 5 vs first 5 if n >= 10, else half vs half / linear delta
    const reg = computeLinearRegression(scores);
    if (n >= 10) {
      const first5 = scores.slice(0, 5).reduce((a, b) => a + b, 0) / 5;
      const last5 = scores.slice(-5).reduce((a, b) => a + b, 0) / 5;
      const diff = last5 - first5;
      el.statTrendLabel.textContent = 'Utolsó 5 vs. első 5';
      el.statTrend.textContent = `${diff >= 0 ? '+' : ''}${formatNum(diff)} pont`;
      el.statTrend.className = `stat-value ${diff > 0.2 ? 'pos' : diff < -0.2 ? 'neg' : ''}`;
      el.statTrendSub.textContent = `${formatNum(first5)} → ${formatNum(last5)} pont`;
    } else if (reg) {
      const totalDelta = reg.slope * (n - 1);
      el.statTrendLabel.textContent = 'Becsült változás';
      el.statTrend.textContent = `${totalDelta >= 0 ? '+' : ''}${formatNum(totalDelta)} pont`;
      el.statTrend.className = `stat-value ${totalDelta > 0.2 ? 'pos' : totalDelta < -0.2 ? 'neg' : ''}`;
      el.statTrendSub.textContent = `Trend alapján (${n} sorozat alatt)`;
    } else {
      el.statTrendLabel.textContent = 'Fejlődés (trend)';
      el.statTrend.textContent = '–';
      el.statTrend.className = 'stat-value';
      el.statTrendSub.textContent = 'Legalább 2 eredmény szükséges';
    }

    const best = ordered.reduce((acc, cur) => (cur.pont > acc.pont ? cur : acc), ordered[0]);
    el.statBest.textContent = `${formatNum(best.pont)} / ${MAX_SCORE}`;
    el.statBestSub.textContent = `${best.ev} / ${best.feladatsor}. feladatsor`;
  }

  function renderChart() {
    const view = state.settings.activeView;
    const ordered = getOrderedEntries();

    el.tabProgress.classList.toggle('active', view === 'progress');
    el.tabProgress.setAttribute('aria-selected', String(view === 'progress'));
    el.tabYears.classList.toggle('active', view === 'years');
    el.tabYears.setAttribute('aria-selected', String(view === 'years'));
    el.progressControls.hidden = view !== 'progress';
    el.yearsControls.hidden = view !== 'years';

    hideTooltip();

    if (ordered.length === 0) {
      el.chartEmpty.hidden = false;
      el.chartSvg.setAttribute('hidden', '');
      el.chartSvg.style.display = 'none';
      el.chartInfo.innerHTML = '';
      return;
    }

    el.chartEmpty.hidden = true;
    el.chartSvg.removeAttribute('hidden');
    el.chartSvg.style.display = 'block';

    if (view === 'progress') {
      renderProgressChart(ordered);
    } else {
      renderYearsChart(ordered);
    }
  }

  function renderProgressChart(ordered) {
    const n = ordered.length;
    const scores = ordered.map((e) => e.pont);
    const { movingWindow, showMA, showTrend, showTarget, targetScore } = state.settings;
    const reg = showTrend ? computeLinearRegression(scores) : null;
    const ma = showMA ? computeMovingAverage(scores, movingWindow) : null;

    // Legend + slope info
    const legendParts = ['<span class="legend-item"><span class="swatch-dot"></span> Pontszám</span>'];
    if (showMA) {
      legendParts.push(`<span class="legend-item"><span class="swatch swatch-ma"></span> ${movingWindow} db-os mozgóátlag</span>`);
    }
    if (reg) {
      const slope10 = reg.slope * 10;
      const sign = slope10 >= 0 ? '+' : '';
      legendParts.push(
        `<span class="legend-item"><span class="swatch swatch-trend"></span> Trend (${sign}${formatNum(slope10)} pont / 10 sorozat)</span>`
      );
    }
    if (showTarget) {
      legendParts.push(`<span class="legend-item"><span class="swatch swatch-target"></span> Cél (${formatNum(targetScore)} pont)</span>`);
    }
    el.chartInfo.innerHTML = legendParts.join('');

    const containerW = Math.max(el.chartWrap.clientWidth || 900, 320);
    const width = Math.max(containerW, n * 34 + 90);
    const height = 340;
    const hasAnyDate = ordered.some((e) => Boolean(e.datum));
    const pad = { top: 22, right: 26, bottom: hasAnyDate ? 54 : 38, left: 46 };
    const plotW = width - pad.left - pad.right;
    const plotH = height - pad.top - pad.bottom;

    const xAt = (i) => (n === 1 ? pad.left + plotW / 2 : pad.left + (i / (n - 1)) * plotW);
    const yAt = (v) => pad.top + ((MAX_SCORE - clamp(v, 0, MAX_SCORE)) / MAX_SCORE) * plotH;

    let svg = '';
    el.chartSvg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    el.chartSvg.setAttribute('height', String(height));
    el.chartSvg.style.minWidth = n > 24 ? `${width}px` : '100%';
    el.chartSvg.style.width = n > 24 ? `${width}px` : '100%';

    // Horizontal gridlines (0..50 step 10)
    for (let v = 0; v <= MAX_SCORE; v += 10) {
      const y = yAt(v);
      svg += `<line x1="${pad.left}" y1="${y}" x2="${width - pad.right}" y2="${y}" stroke="#e2e8f0" stroke-width="1" />`;
      svg += `<text x="${pad.left - 10}" y="${y + 4}" text-anchor="end" fill="#64748b" font-size="11">${v}</text>`;
    }

    // Target line
    if (showTarget) {
      const ty = yAt(targetScore);
      svg += `<line x1="${pad.left}" y1="${ty}" x2="${width - pad.right}" y2="${ty}" stroke="#059669" stroke-width="1.6" stroke-dasharray="6 5" />`;
      svg += `<text x="${width - pad.right}" y="${ty - 6}" text-anchor="end" fill="#059669" font-size="11" font-weight="600">Cél: ${formatNum(targetScore)}</text>`;
    }

    // Subtle area fill under score line
    if (n > 1) {
      const pts = ordered.map((e, i) => `${xAt(i).toFixed(1)},${yAt(e.pont).toFixed(1)}`);
      const areaD = `M ${xAt(0).toFixed(1)},${yAt(0).toFixed(1)} L ${pts.join(' L ')} L ${xAt(n - 1).toFixed(1)},${yAt(0).toFixed(1)} Z`;
      svg += `<path d="${areaD}" fill="rgba(37, 99, 235, 0.08)" />`;
      svg += `<polyline points="${pts.join(' ')}" fill="none" stroke="#93c5fd" stroke-width="2" />`;
    }

    // Moving average line
    if (ma && n > 1) {
      const maPts = ma.map((v, i) => `${xAt(i).toFixed(1)},${yAt(v).toFixed(1)}`).join(' ');
      svg += `<polyline points="${maPts}" fill="none" stroke="#0f766e" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round" />`;
    }

    // Linear trend line
    if (reg && n > 1) {
      const y0 = yAt(reg.at(0));
      const y1 = yAt(reg.at(n - 1));
      svg += `<line x1="${xAt(0).toFixed(1)}" y1="${y0.toFixed(1)}" x2="${xAt(n - 1).toFixed(1)}" y2="${y1.toFixed(1)}" stroke="#ea580c" stroke-width="2.2" stroke-dasharray="7 5" />`;
    }

    // X-axis labels (thin out if crowded)
    const labelStep = Math.max(1, Math.ceil(n / 14));
    for (let i = 0; i < n; i++) {
      const e = ordered[i];
      const x = xAt(i);
      if (i % labelStep === 0 || i === n - 1) {
        const yLabel = hasAnyDate ? height - 26 : height - 16;
        svg += `<text x="${x}" y="${yLabel}" text-anchor="middle" fill="#475569" font-size="11">${e.ev}/${e.feladatsor}</text>`;
        if (hasAnyDate && e.datum) {
          svg += `<text x="${x}" y="${height - 11}" text-anchor="middle" fill="#94a3b8" font-size="10">${shortDate(e.datum)}</text>`;
        }
      }
    }

    // Data points + larger hover target
    for (let i = 0; i < n; i++) {
      const e = ordered[i];
      const cx = xAt(i);
      const cy = yAt(e.pont);
      const fill = showTarget && e.pont >= targetScore ? '#059669' : '#2563eb';
      svg += `<circle cx="${cx}" cy="${cy}" r="5" fill="${fill}" stroke="#fff" stroke-width="2" />`;
      svg += `<circle class="hit-point" data-idx="${i}" cx="${cx}" cy="${cy}" r="14" fill="transparent" style="cursor:pointer" />`;
    }

    el.chartSvg.innerHTML = svg;

    // Bind tooltips
    el.chartSvg.querySelectorAll('.hit-point').forEach((node) => {
      node.addEventListener('mouseenter', (ev) => {
        const idx = Number(node.getAttribute('data-idx'));
        const e = ordered[idx];
        const dateHtml = e.datum ? `<br>Dátum: ${e.datum}` : '';
        const maVal = ma ? `<br>Mozgóátlag (${movingWindow}): ${formatNum(ma[idx])} pont` : '';
        const noteHtml = e.megjegyzes ? `<div class="tt-note">„${escapeHtml(e.megjegyzes)}”</div>` : '';
        showTooltip(
          ev,
          `<strong>#${idx + 1} · ${e.ev} / ${e.feladatsor}. feladatsor</strong>` +
            `${formatNum(e.pont)} / ${MAX_SCORE} pont (${Math.round((e.pont / MAX_SCORE) * 100)}%)${dateHtml}${maVal}${noteHtml}`
        );
      });
      node.addEventListener('mousemove', moveTooltip);
      node.addEventListener('mouseleave', hideTooltip);
    });
  }

  function renderYearsChart(ordered) {
    // Group by exam year
    const byYear = new Map();
    for (const e of ordered) {
      if (!byYear.has(e.ev)) byYear.set(e.ev, []);
      byYear.get(e.ev).push(e);
    }
    const years = [...byYear.keys()].sort((a, b) => a - b);
    const maxBarsPerYear = Math.max(2, ...years.map((y) => byYear.get(y).length));

    el.chartInfo.innerHTML = `<span>${years.length} különböző évjárat (${years[0]}–${years[years.length - 1]})</span>`;

    const groupMinW = maxBarsPerYear * 22 + 24;
    const containerW = Math.max(el.chartWrap.clientWidth || 900, 320);
    const width = Math.max(containerW, years.length * groupMinW + 80);
    const height = 340;
    const pad = { top: 22, right: 20, bottom: 44, left: 46 };
    const plotW = width - pad.left - pad.right;
    const plotH = height - pad.top - pad.bottom;

    const yAt = (v) => pad.top + ((MAX_SCORE - clamp(v, 0, MAX_SCORE)) / MAX_SCORE) * plotH;
    const colors = { 1: '#2563eb', 2: '#0d9488', 3: '#d97706' };

    let svg = '';
    el.chartSvg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    el.chartSvg.setAttribute('height', String(height));
    el.chartSvg.style.minWidth = width > containerW ? `${width}px` : '100%';
    el.chartSvg.style.width = width > containerW ? `${width}px` : '100%';

    // Gridlines
    for (let v = 0; v <= MAX_SCORE; v += 10) {
      const y = yAt(v);
      svg += `<line x1="${pad.left}" y1="${y}" x2="${width - pad.right}" y2="${y}" stroke="#e2e8f0" stroke-width="1" />`;
      svg += `<text x="${pad.left - 10}" y="${y + 4}" text-anchor="end" fill="#64748b" font-size="11">${v}</text>`;
    }

    if (state.settings.showTarget) {
      const ty = yAt(state.settings.targetScore);
      svg += `<line x1="${pad.left}" y1="${ty}" x2="${width - pad.right}" y2="${ty}" stroke="#059669" stroke-width="1.4" stroke-dasharray="6 5" />`;
    }

    const groupW = plotW / years.length;
    const barGap = 4;
    const barItems = [];

    years.forEach((yr, yi) => {
      const items = [...byYear.get(yr)].sort((a, b) => a.feladatsor - b.feladatsor);
      const innerW = Math.min(groupW - 14, 72);
      const barW = Math.max(10, (innerW - barGap * (items.length - 1)) / items.length);
      const startX = pad.left + yi * groupW + (groupW - (items.length * barW + (items.length - 1) * barGap)) / 2;

      items.forEach((e, bi) => {
        const x = startX + bi * (barW + barGap);
        const y = yAt(e.pont);
        const h = Math.max(2, yAt(0) - y);
        const fill = colors[e.feladatsor] || '#6366f1';
        const idx = barItems.length;
        barItems.push(e);
        svg += `<rect class="hit-bar" data-idx="${idx}" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" rx="3" fill="${fill}" style="cursor:pointer" />`;
        if (barW >= 20) {
          svg += `<text x="${(x + barW / 2).toFixed(1)}" y="${(y - 5).toFixed(1)}" text-anchor="middle" fill="#334155" font-size="10" font-weight="600">${formatNum(e.pont)}</text>`;
        }
      });

      const cx = pad.left + yi * groupW + groupW / 2;
      svg += `<text x="${cx.toFixed(1)}" y="${height - 16}" text-anchor="middle" fill="#475569" font-size="11">${yr}</text>`;
    });

    el.chartSvg.innerHTML = svg;

    el.chartSvg.querySelectorAll('.hit-bar').forEach((node) => {
      node.addEventListener('mouseenter', (ev) => {
        const e = barItems[Number(node.getAttribute('data-idx'))];
        const dateHtml = e.datum ? `<br>Dátum: ${e.datum}` : '';
        const noteHtml = e.megjegyzes ? `<div class="tt-note">„${escapeHtml(e.megjegyzes)}”</div>` : '';
        showTooltip(
          ev,
          `<strong>${e.ev} / ${e.feladatsor}. feladatsor</strong>` +
            `${formatNum(e.pont)} / ${MAX_SCORE} pont (${Math.round((e.pont / MAX_SCORE) * 100)}%)${dateHtml}${noteHtml}`
        );
      });
      node.addEventListener('mousemove', moveTooltip);
      node.addEventListener('mouseleave', hideTooltip);
    });
  }

  function showTooltip(ev, html) {
    el.chartTooltip.innerHTML = html;
    el.chartTooltip.hidden = false;
    moveTooltip(ev);
  }

  function moveTooltip(ev) {
    const rect = el.chartWrap.getBoundingClientRect();
    const tt = el.chartTooltip;
    let left = ev.clientX - rect.left + el.chartWrap.scrollLeft + 14;
    let top = ev.clientY - rect.top - tt.offsetHeight - 10;
    if (top < 6) top = ev.clientY - rect.top + 16;
    const maxLeft = el.chartWrap.scrollWidth - tt.offsetWidth - 8;
    if (left > maxLeft) left = Math.max(8, ev.clientX - rect.left + el.chartWrap.scrollLeft - tt.offsetWidth - 14);
    tt.style.left = `${left}px`;
    tt.style.top = `${top}px`;
  }

  function hideTooltip() {
    el.chartTooltip.hidden = true;
  }

  function renderTable() {
    const ordered = getOrderedEntries();
    const indexMap = new Map(ordered.map((e, i) => [e.id, i + 1]));

    const query = el.searchInput.value.trim().toLowerCase();
    let rows = ordered.filter((e) => {
      if (!query) return true;
      return (
        String(e.ev).includes(query) ||
        `${e.ev}/${e.feladatsor}`.includes(query) ||
        (e.datum || '').includes(query) ||
        (e.megjegyzes || '').toLowerCase().includes(query)
      );
    });

    const sort = el.sortSelect.value;
    rows.sort((a, b) => {
      switch (sort) {
        case 'order-asc':
          return indexMap.get(a.id) - indexMap.get(b.id);
        case 'order-desc':
          return indexMap.get(b.id) - indexMap.get(a.id);
        case 'year-asc':
          return a.ev - b.ev || a.feladatsor - b.feladatsor;
        case 'year-desc':
          return b.ev - a.ev || b.feladatsor - a.feladatsor;
        case 'score-desc':
          return b.pont - a.pont || b.ev - a.ev;
        case 'score-asc':
          return a.pont - b.pont || a.ev - b.ev;
        default:
          return indexMap.get(b.id) - indexMap.get(a.id);
      }
    });

    el.tableCount.textContent = state.entries.length > 0 ? `(${rows.length} / ${state.entries.length})` : '';
    el.tableEmpty.hidden = rows.length > 0;
    if (rows.length === 0) {
      el.tableEmpty.textContent =
        state.entries.length === 0 ? 'Még nincs rögzített eredmény.' : 'Nincs a keresésnek megfelelő találat.';
    }

    const target = state.settings.targetScore;
    el.tableBody.innerHTML = rows
      .map((e) => {
        const pct = Math.round((e.pont / MAX_SCORE) * 100);
        const pillClass = e.pont >= target ? 'score-good' : e.pont >= target - 10 ? 'score-mid' : 'score-low';
        const setClass = `set-${Math.min(3, Math.max(1, e.feladatsor))}`;
        return `
          <tr>
            <td>${indexMap.get(e.id)}</td>
            <td><strong>${e.ev}</strong><span class="set-badge ${setClass}">${e.feladatsor}. feladatsor</span></td>
            <td>${e.datum || '–'}</td>
            <td><span class="score-pill ${pillClass}">${formatNum(e.pont)} / ${MAX_SCORE}</span></td>
            <td>${pct}%</td>
            <td class="note-cell">${escapeHtml(e.megjegyzes || '–')}</td>
            <td class="col-actions">
              <button class="btn btn-secondary btn-sm" type="button" data-action="edit" data-id="${e.id}">Szerk.</button>
              <button class="btn btn-ghost btn-sm btn-danger-text" type="button" data-action="delete" data-id="${e.id}">Törlés</button>
            </td>
          </tr>
        `;
      })
      .join('');
  }

  function syncControlsFromState() {
    el.chkMA.checked = state.settings.showMA;
    el.selWindow.value = String(state.settings.movingWindow);
    el.chkTrend.checked = state.settings.showTrend;
    el.chkTarget.checked = state.settings.showTarget;
    el.inputTarget.value = String(state.settings.targetScore);
  }

  // --- Helpers ---
  function makeId() {
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  }

  function todayIso() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function isValidDateStr(s) {
    return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
  }

  function shortDate(iso) {
    if (!isValidDateStr(iso)) return '';
    return `${iso.slice(5, 7)}.${iso.slice(8, 10)}.`;
  }

  function formatNum(n) {
    const rounded = Math.round(n * 10) / 10;
    return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1).replace('.', ',');
  }

  function clamp(v, min, max) {
    return Math.min(max, Math.max(min, v));
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function showToast(msg) {
    el.toast.textContent = msg;
    el.toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.toast.hidden = true;
    }, 3200);
  }

  // --- Event wiring ---
  function init() {
    el.inputDate.value = '';
    syncControlsFromState();
    suggestNextFormValues();

    if (canUseFilePicker) {
      el.btnLinkFile.hidden = false;
    }

    el.btnLinkFile.addEventListener('click', handleLinkFile);
    el.btnSaveFile.addEventListener('click', handleSaveFile);
    el.btnLoadFile.addEventListener('click', handleLoadFileClick);
    el.fileInput.addEventListener('change', handleFileInputChange);
    el.btnBannerClose.addEventListener('click', () => {
      el.syncBanner.hidden = true;
    });

    el.entryForm.addEventListener('submit', handleFormSubmit);
    el.btnCancelEdit.addEventListener('click', () => {
      exitEditMode();
      suggestNextFormValues();
    });

    [el.tabProgress, el.tabYears].forEach((btn) => {
      btn.addEventListener('click', () => {
        state.settings.activeView = btn.dataset.view === 'years' ? 'years' : 'progress';
        persistLocal({ markDirty: false });
        renderChart();
      });
    });

    el.chkMA.addEventListener('change', () => {
      state.settings.showMA = el.chkMA.checked;
      persistLocal({ markDirty: false });
      renderChart();
    });
    el.selWindow.addEventListener('change', () => {
      state.settings.movingWindow = Number(el.selWindow.value) || 5;
      persistLocal({ markDirty: false });
      renderChart();
    });
    el.chkTrend.addEventListener('change', () => {
      state.settings.showTrend = el.chkTrend.checked;
      persistLocal({ markDirty: false });
      renderChart();
    });
    el.chkTarget.addEventListener('change', () => {
      state.settings.showTarget = el.chkTarget.checked;
      persistLocal({ markDirty: false });
      renderChart();
    });
    el.inputTarget.addEventListener('input', () => {
      const val = Number(el.inputTarget.value);
      if (Number.isFinite(val)) {
        state.settings.targetScore = clamp(val, 0, MAX_SCORE);
        persistLocal({ markDirty: false });
        renderChart();
        renderTable();
      }
    });

    el.btnLoadSample.addEventListener('click', loadSampleData);
    el.searchInput.addEventListener('input', renderTable);
    el.sortSelect.addEventListener('change', renderTable);
    el.btnExportCsv.addEventListener('click', handleExportCsv);

    el.btnClearAll.addEventListener('click', () => {
      if (state.entries.length === 0) return;
      if (!confirm(`Biztosan törlöd mind a ${state.entries.length} rögzített eredményt?`)) return;
      state.entries = [];
      exitEditMode();
      persistLocal();
      suggestNextFormValues();
      renderAll();
      showToast('Minden eredmény törölve.');
    });

    el.tableBody.addEventListener('click', (ev) => {
      const btn = ev.target.closest('button[data-action]');
      if (!btn) return;
      const id = btn.dataset.id;
      const entry = state.entries.find((x) => x.id === id);
      if (!entry) return;
      if (btn.dataset.action === 'edit') {
        enterEditMode(entry);
      } else if (btn.dataset.action === 'delete') {
        if (!confirm(`Törlöd a(z) ${entry.ev} / ${entry.feladatsor}. feladatsort (${formatNum(entry.pont)} pont)?`)) return;
        state.entries = state.entries.filter((x) => x.id !== id);
        if (editingId === id) exitEditMode();
        persistLocal();
        renderAll();
        showToast('Eredmény törölve.');
      }
    });

    // Warn before closing tab if there are unsaved-to-file edits and no linked file
    window.addEventListener('beforeunload', (ev) => {
      if (isDirty && state.entries.length > 0 && !linkedFileHandle) {
        ev.preventDefault();
        ev.returnValue = '';
      }
    });

    let resizeTimer = null;
    window.addEventListener('resize', () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(renderChart, 120);
    });

    renderAll();
    tryAutoLoadFromRepo();
  }

  init();
})();
