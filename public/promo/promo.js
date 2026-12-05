(() => {
  'use strict';

  const PROMO_UNIT_PRICE = 5;
  const PROMO_MIN_BEATS = 2;
  const STORAGE_KEY = 'ouro_promo_pack_ids_v1';

  const state = {
    catalog: null,
    beats: [],
    filteredBeats: [],
    selectedIds: [],
    search: '',
    scaleFilter: 'all',
    bpmFilter: 'all',
    onlySelected: false,
    currentBeatId: null,
    isPlaying: false,
    progressRatio: 0,
    playTrackedIds: new Set()
  };

  const dom = {
    toast: document.getElementById('toast'),
    toastText: document.getElementById('toastText'),
    trackList: document.getElementById('trackList'),
    searchInput: document.getElementById('searchInput'),
    clearSearchBtn: document.getElementById('clearSearchBtn'),
    onlySelectedBtn: document.getElementById('onlySelectedBtn'),
    onlySelectedCount: document.getElementById('onlySelectedCount'),

    heroPackStatus: document.getElementById('heroPackStatus'),
    heroLockBadge: document.getElementById('heroLockBadge'),
    heroTotalDisplay: document.getElementById('heroTotalDisplay'),
    heroCountPhrase: document.getElementById('heroCountPhrase'),
    heroProgressFill: document.getElementById('heroProgressFill'),
    heroHintText: document.getElementById('heroHintText'),
    bottomCheckoutBtn: document.getElementById('bottomCheckoutBtn'),

    sidebarCountPill: document.getElementById('sidebarCountPill'),
    sidebarProgressFill: document.getElementById('sidebarProgressFill'),
    sidebarRuleCaption: document.getElementById('sidebarRuleCaption'),
    sidebarSelectedList: document.getElementById('sidebarSelectedList'),
    sidebarQty: document.getElementById('sidebarQty'),
    sidebarTotal: document.getElementById('sidebarTotal'),
    sidebarCheckoutBtn: document.getElementById('sidebarCheckoutBtn'),
    clearPackBtn: document.getElementById('clearPackBtn'),

    mobilePackBar: document.getElementById('mobilePackBar'),
    mobileCountBadge: document.getElementById('mobileCountBadge'),
    mobilePackHeadline: document.getElementById('mobilePackHeadline'),
    mobilePackSub: document.getElementById('mobilePackSub'),
    mobileCheckoutBtn: document.getElementById('mobileCheckoutBtn'),
    openDrawerBtn: document.getElementById('openDrawerBtn'),

    playerCover: document.getElementById('playerCover'),
    playerTitle: document.getElementById('playerTitle'),
    playerSub: document.getElementById('playerSub'),
    playerSelectBtn: document.getElementById('playerSelectBtn'),
    prevBtn: document.getElementById('prevBtn'),
    playPauseBtn: document.getElementById('playPauseBtn'),
    playIcon: document.getElementById('playIcon'),
    pauseIcon: document.getElementById('pauseIcon'),
    nextBtn: document.getElementById('nextBtn'),
    currentTime: document.getElementById('currentTime'),
    totalTime: document.getElementById('totalTime'),
    seekRange: document.getElementById('seekRange'),
    volumeRange: document.getElementById('volumeRange'),
    audio: document.getElementById('audioEngine'),

    packDrawerModal: document.getElementById('packDrawerModal'),
    closeDrawerBtn: document.getElementById('closeDrawerBtn'),
    drawerSelectedList: document.getElementById('drawerSelectedList'),
    drawerQtyLabel: document.getElementById('drawerQtyLabel'),
    drawerTotalLabel: document.getElementById('drawerTotalLabel'),
    drawerCheckoutBtn: document.getElementById('drawerCheckoutBtn'),

    pixModal: document.getElementById('pixModal'),
    closePixModalBtn: document.getElementById('closePixModalBtn'),
    modalTotalValue: document.getElementById('modalTotalValue'),
    modalBeatCount: document.getElementById('modalBeatCount'),
    modalChosenList: document.getElementById('modalChosenList'),
    modalPixHolder: document.getElementById('modalPixHolder'),
    modalPixType: document.getElementById('modalPixType'),
    modalPixKey: document.getElementById('modalPixKey'),
    copyPixKeyBtn: document.getElementById('copyPixKeyBtn'),
    copyPixPayloadBtn: document.getElementById('copyPixPayloadBtn'),
    copyPayloadAmount: document.getElementById('copyPayloadAmount'),
    whatsappSendBtn: document.getElementById('whatsappSendBtn')
  };

  let toastTimer = null;

  function showToast(message) {
    dom.toastText.textContent = message;
    dom.toast.classList.add('show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      dom.toast.classList.remove('show');
    }, 2400);
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatBRL(value) {
    return 'R$ ' + Number(value || 0).toFixed(2).replace('.', ',');
  }

  function formatClock(sec) {
    if (!Number.isFinite(sec) || sec < 0) return '0:00';
    const whole = Math.floor(sec);
    const m = Math.floor(whole / 60);
    const s = whole % 60;
    return m + ':' + String(s).padStart(2, '0');
  }

  function saveSelectedIds() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.selectedIds));
    } catch {
      // ignore storage quota errors
    }
  }

  function restoreSelectedIds() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const validIds = new Set(state.beats.map(b => b.id));
        state.selectedIds = parsed.filter(id => validIds.has(id));
      }
    } catch {
      state.selectedIds = [];
    }
  }

  function getBeatById(id) {
    return state.beats.find(b => b.id === id) || null;
  }

  function getSelectedBeats() {
    return state.selectedIds.map(getBeatById).filter(Boolean);
  }

  function matchesFilters(beat) {
    if (state.onlySelected && !state.selectedIds.includes(beat.id)) {
      return false;
    }

    const q = state.search.trim().toLowerCase();
    if (q) {
      const haystack = [beat.displayTitle, beat.title, beat.key, beat.bpm, beat.artist]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }

    if (state.scaleFilter !== 'all') {
      const keyLower = String(beat.key || '').toLowerCase();
      if (state.scaleFilter === 'min' && !keyLower.includes('min')) return false;
      if (state.scaleFilter === 'maj' && !keyLower.includes('maj')) return false;
    }

    if (state.bpmFilter !== 'all') {
      const bpm = Number(beat.bpm) || 0;
      if (state.bpmFilter === 'slow' && bpm > 129) return false;
      if (state.bpmFilter === 'mid' && (bpm < 130 || bpm > 145)) return false;
      if (state.bpmFilter === 'fast' && bpm < 146) return false;
    }

    return true;
  }

  function applyFilters() {
    state.filteredBeats = state.beats.filter(matchesFilters);
    renderTrackList();
  }

  function buildWaveformBars(beat) {
    const raw = Array.isArray(beat.waveform) && beat.waveform.length ? beat.waveform : [0.28, 0.52, 0.44, 0.72, 0.6];
    const targetCount = 44;
    const bars = [];
    for (let i = 0; i < targetCount; i++) {
      const idx = Math.floor((i / targetCount) * raw.length);
      const amp = Math.max(0.18, Math.min(1, Number(raw[idx]) || 0.35));
      const heightPct = Math.round(amp * 100);
      bars.push(`<span class="wave-bar" data-bar-idx="${i}" style="height:${heightPct}%"></span>`);
    }
    return bars.join('');
  }

  function renderTrackList() {
    if (!state.filteredBeats.length) {
      dom.trackList.innerHTML = `
        <div class="empty-results-state">
          Nenhum beat encontrado com esses filtros.
        </div>
      `;
      return;
    }

    const html = state.filteredBeats.map((beat, idx) => {
      const isSelected = state.selectedIds.includes(beat.id);
      const isCurrent = state.currentBeatId === beat.id;
      const isPlayingThis = isCurrent && state.isPlaying;
      const numLabel = String(idx + 1).padStart(2, '0');

      const playGlyph = isPlayingThis
        ? '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/></svg>'
        : '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>';

      return `
        <article class="track-row ${isCurrent ? 'is-playing' : ''} ${isSelected ? 'is-selected' : ''}" data-beat-id="${escapeHtml(beat.id)}">
          <div class="row-num">${isPlayingThis ? '▶' : numLabel}</div>

          <div class="row-beat-cell">
            <button type="button" class="row-cover-btn" data-action="play" data-beat-id="${escapeHtml(beat.id)}" aria-label="Ouvir ${escapeHtml(beat.displayTitle)}">
              <img src="${escapeHtml(beat.cover)}" alt="${escapeHtml(beat.displayTitle)}" loading="lazy" />
              <span class="row-play-overlay">${playGlyph}</span>
            </button>

            <div class="row-info">
              <div class="row-title">${escapeHtml(beat.displayTitle)}</div>
              <div class="row-meta-chips">
                <span class="meta-pill">${escapeHtml(beat.key)}</span>
                <span class="meta-pill">${escapeHtml(beat.bpm)} BPM</span>
                <span class="meta-pill">${escapeHtml(beat.duration || '0:30')}</span>
                <span class="meta-price-mobile">R$ 5,00</span>
              </div>
            </div>
          </div>

          <div class="row-wave-wrap" data-action="seek-wave" data-beat-id="${escapeHtml(beat.id)}" title="Clique para ouvir ou avançar">
            ${buildWaveformBars(beat)}
          </div>

          <div class="row-price-col">R$ 5,00</div>

          <div class="row-select-wrap">
            <button type="button" class="select-beat-btn ${isSelected ? 'selected' : ''}" data-action="toggle-select" data-beat-id="${escapeHtml(beat.id)}">
              ${isSelected ? '✓ No Pack' : '+ R$ 5,00'}
            </button>
          </div>
        </article>
      `;
    }).join('');

    dom.trackList.innerHTML = html;
    syncActiveWaveProgress();
  }

  function syncActiveWaveProgress() {
    if (!state.currentBeatId) return;
    const activeRow = dom.trackList.querySelector(`.track-row[data-beat-id="${CSS.escape(state.currentBeatId)}"]`);
    if (!activeRow) return;
    const bars = activeRow.querySelectorAll('.wave-bar');
    const cutoff = Math.floor(state.progressRatio * bars.length);
    bars.forEach((bar, i) => {
      bar.classList.toggle('played', i <= cutoff && state.progressRatio > 0);
    });
  }

  function renderSelectedItemList(targetEl) {
    const selected = getSelectedBeats();
    if (!selected.length) {
      targetEl.innerHTML = `
        <div class="empty-pack-state">
          <div class="empty-pack-icon">🎧</div>
          <p>Nenhum beat marcado ainda.</p>
          <span>Clique em <strong>+ R$ 5,00</strong> ao lado dos beats que você quer levar.</span>
        </div>
      `;
      return;
    }

    targetEl.innerHTML = selected.map(beat => `
      <div class="selected-item-pill">
        <div class="selected-item-left">
          <img src="${escapeHtml(beat.cover)}" alt="${escapeHtml(beat.displayTitle)}" />
          <div>
            <div class="selected-item-title">${escapeHtml(beat.displayTitle)}</div>
            <div class="selected-item-sub">R$ 5,00 • ${escapeHtml(beat.bpm)} BPM</div>
          </div>
        </div>
        <button type="button" class="remove-item-btn" data-remove-id="${escapeHtml(beat.id)}" aria-label="Remover ${escapeHtml(beat.displayTitle)}">×</button>
      </div>
    `).join('');
  }

  function setCheckoutButtonState(btn, unlocked, needsOne, unlockedText, lockedText) {
    btn.classList.toggle('is-locked', !unlocked);
    btn.classList.toggle('needs-one', !unlocked && needsOne);
    btn.setAttribute('aria-disabled', String(!unlocked));
    btn.textContent = unlocked ? unlockedText : lockedText;
  }

  function updatePackUI() {
    const count = state.selectedIds.length;
    const total = count * PROMO_UNIT_PRICE;
    const unlocked = count >= PROMO_MIN_BEATS;
    const needsOne = count === 1;
    const pct = Math.min(100, (count / PROMO_MIN_BEATS) * 100);
    const beatCountWord = count === 1 ? '1 beat escolhido' : `${count} beats escolhidos`;

    dom.onlySelectedCount.textContent = String(count);

    // Resumo abaixo da lista (seção persuasiva)
    dom.heroPackStatus.classList.toggle('unlocked', unlocked);
    dom.heroTotalDisplay.textContent = formatBRL(total);
    dom.heroCountPhrase.textContent = beatCountWord;
    dom.heroProgressFill.style.width = pct + '%';

    if (unlocked) {
      dom.heroLockBadge.textContent = 'PIX liberado ✓';
      dom.heroLockBadge.className = 'status-badge ready';
      dom.heroHintText.textContent = `Tudo pronto! Seus ${count} beats saem por ${formatBRL(total)} no PIX com envio pelo WhatsApp.`;
    } else if (needsOne) {
      dom.heroLockBadge.textContent = 'Falta +1 beat';
      dom.heroLockBadge.className = 'status-badge locked';
      dom.heroHintText.textContent = 'Você já marcou 1 beat! Escolha só mais 1 na lista acima para prosseguir com o PIX de R$ 10,00.';
    } else {
      dom.heroLockBadge.textContent = 'Escolha 2 beats';
      dom.heroLockBadge.className = 'status-badge locked';
      dom.heroHintText.textContent = 'Marque os beats na lista acima para montar seu pack de R$ 5,00 cada.';
    }

    const fullCtaUnlocked = `Fechar Pack (${count}) • PIX ${formatBRL(total)}`;
    const fullCtaLocked = needsOne
      ? 'Marque +1 beat para fechar PIX (R$ 10)'
      : 'Marque 2 beats para fechar PIX (R$ 10)';

    setCheckoutButtonState(dom.bottomCheckoutBtn, unlocked, needsOne, fullCtaUnlocked, fullCtaLocked);

    // Sidebar Desktop
    dom.sidebarCountPill.textContent = unlocked ? `${count} beats ✓` : `${count} / ${PROMO_MIN_BEATS}`;
    dom.sidebarCountPill.classList.toggle('unlocked', unlocked);
    dom.sidebarProgressFill.style.width = pct + '%';
    dom.sidebarQty.textContent = String(count);
    dom.sidebarTotal.textContent = formatBRL(total);
    dom.clearPackBtn.hidden = count === 0;

    if (unlocked) {
      dom.sidebarRuleCaption.innerHTML = `Liberado! Pack pronto por <strong>${formatBRL(total)}</strong> no PIX.`;
    } else if (needsOne) {
      dom.sidebarRuleCaption.innerHTML = 'Você marcou <strong>1 beat</strong>. Escolha só <strong>+1 beat</strong> para liberar o PIX de R$ 10,00.';
    } else {
      dom.sidebarRuleCaption.innerHTML = 'Marque <strong>2 beats</strong> (R$ 5,00 cada) para liberar o PIX de R$ 10,00.';
    }

    setCheckoutButtonState(dom.sidebarCheckoutBtn, unlocked, needsOne, fullCtaUnlocked, fullCtaLocked);

    renderSelectedItemList(dom.sidebarSelectedList);
    renderSelectedItemList(dom.drawerSelectedList);

    // Drawer mobile
    dom.drawerQtyLabel.textContent = unlocked
      ? `${count} beats escolhidos`
      : (needsOne ? '1 beat marcado — escolha +1 beat' : 'Nenhum beat marcado (mín. 2)');
    dom.drawerTotalLabel.textContent = formatBRL(total);
    setCheckoutButtonState(
      dom.drawerCheckoutBtn,
      unlocked,
      needsOne,
      `Pagar ${formatBRL(total)} no PIX`,
      needsOne ? 'Escolha +1 beat para liberar' : 'Escolha 2 beats (R$ 10,00)'
    );

    // Barra Mobile Sticky
    dom.mobilePackBar.classList.toggle('needs-one', needsOne);
    dom.mobilePackBar.classList.toggle('is-ready', unlocked);
    dom.mobileCountBadge.textContent = unlocked ? `${count} ✓` : `${count}/2`;
    dom.mobileCountBadge.classList.toggle('unlocked', unlocked);

    if (unlocked) {
      dom.mobilePackHeadline.textContent = `${count} beats • ${formatBRL(total)}`;
      dom.mobilePackSub.textContent = 'Liberado! Clique para fechar no PIX';
      setCheckoutButtonState(dom.mobileCheckoutBtn, true, false, `PIX ${formatBRL(total)} →`, '');
    } else if (needsOne) {
      dom.mobilePackHeadline.textContent = '1 beat marcado • marque +1 beat';
      dom.mobilePackSub.textContent = 'Escolha outro para prosseguir (PIX R$ 10)';
      setCheckoutButtonState(dom.mobileCheckoutBtn, false, true, '', 'Falta +1');
    } else {
      dom.mobilePackHeadline.textContent = 'Escolha seus beats na lista';
      dom.mobilePackSub.textContent = 'R$ 5,00 cada • leve a partir de 2 (R$ 10)';
      setCheckoutButtonState(dom.mobileCheckoutBtn, false, false, '', 'Marque 2');
    }

    syncPlayerSelectBtn();
  }

  function syncPlayerSelectBtn() {
    const beat = getBeatById(state.currentBeatId);
    if (!beat) {
      dom.playerSelectBtn.disabled = true;
      dom.playerSelectBtn.classList.remove('selected');
      dom.playerSelectBtn.textContent = '+ R$ 5';
      return;
    }
    const isSelected = state.selectedIds.includes(beat.id);
    dom.playerSelectBtn.disabled = false;
    dom.playerSelectBtn.classList.toggle('selected', isSelected);
    dom.playerSelectBtn.textContent = isSelected ? '✓ No Pack' : '+ R$ 5';
  }

  function toggleBeatSelection(beatId) {
    const beat = getBeatById(beatId);
    if (!beat) return;

    const index = state.selectedIds.indexOf(beatId);
    if (index >= 0) {
      state.selectedIds.splice(index, 1);
      showToast(`Removido: ${beat.displayTitle}`);
    } else {
      state.selectedIds.push(beatId);
      const count = state.selectedIds.length;
      if (count === 1) {
        showToast(`${beat.displayTitle} marcado! Agora escolha mais 1 beat pra liberar o PIX (R$ 10).`);
      } else {
        showToast(`${beat.displayTitle} adicionado! Pack com ${count} beats (${formatBRL(count * PROMO_UNIT_PRICE)}).`);
      }
    }

    saveSelectedIds();
    updatePackUI();
    applyFilters();
  }

  function updatePlayerIcons() {
    dom.playIcon.hidden = state.isPlaying;
    dom.pauseIcon.hidden = !state.isPlaying;
  }

  function registerPlay(beatId) {
    if (state.playTrackedIds.has(beatId)) return;
    state.playTrackedIds.add(beatId);
    fetch(`/api/beats/${encodeURIComponent(beatId)}/play`, { method: 'POST' }).catch(() => {});
  }

  function playBeat(beatId, seekRatio = null) {
    const beat = getBeatById(beatId);
    if (!beat) return;

    const isSameBeat = state.currentBeatId === beatId;
    if (!isSameBeat) {
      state.currentBeatId = beatId;
      state.progressRatio = 0;
      dom.audio.src = beat.previewUrl || `/previews/${beat.id}.mp3`;
      dom.audio.load();
      dom.playerCover.src = beat.cover;
      dom.playerTitle.textContent = beat.displayTitle;
      dom.playerSub.textContent = `${beat.artist || 'Lunn'} • ${beat.key} • ${beat.bpm} BPM`;
      dom.currentTime.textContent = '0:00';
      dom.totalTime.textContent = '0:30';
      dom.seekRange.value = '0';
      syncPlayerSelectBtn();
      registerPlay(beat.id);
    }

    if (seekRatio !== null && Number.isFinite(seekRatio)) {
      const targetRatio = Math.max(0, Math.min(1, seekRatio));
      const applySeek = () => {
        if (Number.isFinite(dom.audio.duration) && dom.audio.duration > 0) {
          dom.audio.currentTime = dom.audio.duration * targetRatio;
        }
      };
      if (dom.audio.readyState >= 1) {
        applySeek();
      } else {
        dom.audio.addEventListener('loadedmetadata', applySeek, { once: true });
      }
      dom.audio.play().catch(() => {});
      return;
    }

    if (isSameBeat && !dom.audio.paused) {
      dom.audio.pause();
    } else {
      dom.audio.play().catch(() => {
        showToast('Clique novamente para iniciar o áudio.');
      });
    }
  }

  function playStep(delta) {
    const list = state.filteredBeats.length ? state.filteredBeats : state.beats;
    if (!list.length) return;
    const currentIdx = list.findIndex(b => b.id === state.currentBeatId);
    const nextIdx = currentIdx < 0
      ? 0
      : (currentIdx + delta + list.length) % list.length;
    playBeat(list[nextIdx].id);
  }

  // EMVCo BR Code (PIX Copia e Cola)
  function tlv(id, val) {
    const str = String(val);
    const len = String(str.length).padStart(2, '0');
    return id + len + str;
  }

  function crc16(payload) {
    let crc = 0xFFFF;
    for (let i = 0; i < payload.length; i++) {
      crc ^= payload.charCodeAt(i) << 8;
      for (let j = 0; j < 8; j++) {
        crc = (crc & 0x8000) ? ((crc << 1) ^ 0x1021) : (crc << 1);
        crc &= 0xFFFF;
      }
    }
    return crc.toString(16).toUpperCase().padStart(4, '0');
  }

  function cleanAscii(str, maxLen) {
    return String(str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^A-Za-z0-9 ]/g, '')
      .trim()
      .toUpperCase()
      .slice(0, maxLen) || 'OURO BEATS';
  }

  function buildPixBrCode(key, holderName, amount) {
    const merchantAccount = tlv('00', 'br.gov.bcb.pix') + tlv('01', String(key).trim());
    const amountFormatted = Number(amount).toFixed(2);
    const additional = tlv('05', 'OUROPROMO');

    const payloadWithoutCrc =
      tlv('00', '01') +
      tlv('26', merchantAccount) +
      tlv('52', '0000') +
      tlv('53', '986') +
      tlv('54', amountFormatted) +
      tlv('58', 'BR') +
      tlv('59', cleanAscii(holderName, 25)) +
      tlv('60', 'CURITIBA') +
      tlv('62', additional) +
      '6304';

    return payloadWithoutCrc + crc16(payloadWithoutCrc);
  }

  function copyText(text, okMsg) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text)
        .then(() => showToast(okMsg))
        .catch(() => fallbackCopy(text, okMsg));
    } else {
      fallbackCopy(text, okMsg);
    }
  }

  function fallbackCopy(text, okMsg) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
      showToast(okMsg);
    } catch {
      showToast('Não foi possível copiar automaticamente.');
    }
    ta.remove();
  }

  function openPixModal() {
    const selected = getSelectedBeats();
    if (selected.length < PROMO_MIN_BEATS) {
      dom.packDrawerModal.hidden = true;
      dom.trackList.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      showToast(selected.length === 1
        ? 'Você já marcou 1 beat! Escolha só mais 1 na lista pra fechar o PIX de R$ 10,00.'
        : 'Escolha pelo menos 2 beats na lista (R$ 5,00 cada) para prosseguir.');
      return;
    }

    dom.packDrawerModal.hidden = true;

    const total = selected.length * PROMO_UNIT_PRICE;
    const catalog = state.catalog || {};
    const pixKey = catalog.pixKey || '09658990983';
    const pixType = catalog.pixKeyType || 'CPF';
    const pixHolder = catalog.pixHolder || 'Luan Batista';
    const waNumber = catalog.whatsappNumber || '5541987062166';

    dom.modalTotalValue.textContent = formatBRL(total);
    dom.modalBeatCount.textContent = `${selected.length} beats • R$ 5,00/un`;
    dom.copyPayloadAmount.textContent = formatBRL(total);
    dom.modalPixHolder.textContent = pixHolder;
    dom.modalPixType.textContent = pixType;
    dom.modalPixKey.textContent = pixKey;

    dom.modalChosenList.innerHTML = selected
      .map(b => `<span class="chosen-chip">✓ ${escapeHtml(b.displayTitle)}</span>`)
      .join('');

    const brcode = buildPixBrCode(pixKey, pixHolder, total);
    dom.copyPixKeyBtn.onclick = () => copyText(pixKey, `Chave PIX (${pixKey}) copiada!`);
    dom.copyPixPayloadBtn.onclick = () => copyText(brcode, `PIX Copia e Cola de ${formatBRL(total)} copiado!`);

    const lines = [
      `Olá ${pixHolder}! Acabei de fazer o PIX de ${formatBRL(total)} na Biblioteca Promo OURO BEATS.`,
      '',
      `Beats escolhidos (${selected.length}x R$ 5,00):`,
      ...selected.map((b, i) => `${i + 1}. ${b.displayTitle} (${b.key} • ${b.bpm} BPM)`),
      '',
      'Segue o comprovante para liberar meus beats:'
    ];
    dom.whatsappSendBtn.href = `https://wa.me/${waNumber}?text=${encodeURIComponent(lines.join('\n'))}`;

    dom.pixModal.hidden = false;
  }

  function wireEvents() {
    dom.searchInput.addEventListener('input', () => {
      state.search = dom.searchInput.value;
      dom.clearSearchBtn.hidden = !state.search.length;
      applyFilters();
    });

    dom.clearSearchBtn.addEventListener('click', () => {
      state.search = '';
      dom.searchInput.value = '';
      dom.clearSearchBtn.hidden = true;
      applyFilters();
    });

    document.querySelectorAll('[data-scale]').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('[data-scale]').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        state.scaleFilter = btn.dataset.scale;
        applyFilters();
      });
    });

    document.querySelectorAll('[data-bpm]').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('[data-bpm]').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        state.bpmFilter = btn.dataset.bpm;
        applyFilters();
      });
    });

    dom.onlySelectedBtn.addEventListener('click', () => {
      state.onlySelected = !state.onlySelected;
      dom.onlySelectedBtn.classList.toggle('active', state.onlySelected);
      applyFilters();
    });

    dom.trackList.addEventListener('click', (event) => {
      const actionEl = event.target.closest('[data-action]');
      if (!actionEl) return;

      const action = actionEl.dataset.action;
      const beatId = actionEl.dataset.beatId;

      if (action === 'play') {
        playBeat(beatId);
      } else if (action === 'toggle-select') {
        toggleBeatSelection(beatId);
      } else if (action === 'seek-wave') {
        const rect = actionEl.getBoundingClientRect();
        const ratio = rect.width > 0 ? (event.clientX - rect.left) / rect.width : 0;
        playBeat(beatId, ratio);
      }
    });

    function handleRemoveClick(event) {
      const btn = event.target.closest('[data-remove-id]');
      if (!btn) return;
      toggleBeatSelection(btn.dataset.removeId);
    }
    dom.sidebarSelectedList.addEventListener('click', handleRemoveClick);
    dom.drawerSelectedList.addEventListener('click', handleRemoveClick);

    dom.clearPackBtn.addEventListener('click', () => {
      state.selectedIds = [];
      saveSelectedIds();
      updatePackUI();
      applyFilters();
      showToast('Seleção limpa.');
    });

    dom.playerSelectBtn.addEventListener('click', () => {
      if (state.currentBeatId) toggleBeatSelection(state.currentBeatId);
    });

    dom.playPauseBtn.addEventListener('click', () => {
      if (!state.currentBeatId) {
        const first = state.filteredBeats[0] || state.beats[0];
        if (first) playBeat(first.id);
        return;
      }
      playBeat(state.currentBeatId);
    });

    dom.prevBtn.addEventListener('click', () => playStep(-1));
    dom.nextBtn.addEventListener('click', () => playStep(1));

    dom.seekRange.addEventListener('input', () => {
      if (!Number.isFinite(dom.audio.duration) || dom.audio.duration <= 0) return;
      const ratio = Number(dom.seekRange.value) / 100;
      dom.audio.currentTime = ratio * dom.audio.duration;
    });

    dom.volumeRange.addEventListener('input', () => {
      dom.audio.volume = Number(dom.volumeRange.value);
    });
    dom.audio.volume = Number(dom.volumeRange.value || 0.9);

    dom.audio.addEventListener('play', () => {
      state.isPlaying = true;
      updatePlayerIcons();
      renderTrackList();
    });

    dom.audio.addEventListener('pause', () => {
      state.isPlaying = false;
      updatePlayerIcons();
      renderTrackList();
    });

    dom.audio.addEventListener('loadedmetadata', () => {
      dom.totalTime.textContent = formatClock(dom.audio.duration || 30);
    });

    dom.audio.addEventListener('timeupdate', () => {
      const dur = dom.audio.duration || 30;
      const cur = dom.audio.currentTime || 0;
      state.progressRatio = dur > 0 ? Math.min(1, cur / dur) : 0;
      dom.currentTime.textContent = formatClock(cur);
      dom.totalTime.textContent = formatClock(dur);
      dom.seekRange.value = (state.progressRatio * 100).toFixed(1);
      syncActiveWaveProgress();
    });

    dom.audio.addEventListener('ended', () => {
      playStep(1);
    });

    dom.sidebarCheckoutBtn.addEventListener('click', openPixModal);
    dom.bottomCheckoutBtn.addEventListener('click', openPixModal);
    dom.mobileCheckoutBtn.addEventListener('click', openPixModal);
    dom.drawerCheckoutBtn.addEventListener('click', openPixModal);

    dom.openDrawerBtn.addEventListener('click', () => {
      dom.packDrawerModal.hidden = false;
    });
    dom.closeDrawerBtn.addEventListener('click', () => {
      dom.packDrawerModal.hidden = true;
    });
    dom.packDrawerModal.addEventListener('click', (e) => {
      if (e.target === dom.packDrawerModal) dom.packDrawerModal.hidden = true;
    });

    dom.closePixModalBtn.addEventListener('click', () => {
      dom.pixModal.hidden = true;
    });
    dom.pixModal.addEventListener('click', (e) => {
      if (e.target === dom.pixModal) dom.pixModal.hidden = true;
    });

    document.addEventListener('keydown', (e) => {
      const tag = (document.activeElement && document.activeElement.tagName) || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      if (e.key === 'Escape') {
        dom.pixModal.hidden = true;
        dom.packDrawerModal.hidden = true;
      } else if (e.code === 'Space') {
        e.preventDefault();
        dom.playPauseBtn.click();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        playStep(1);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        playStep(-1);
      }
    });
  }

  async function init() {
    wireEvents();
    try {
      const res = await fetch('/api/beats');
      if (!res.ok) throw new Error('Falha ao carregar catálogo');
      const data = await res.json();
      state.catalog = data;
      state.beats = Array.isArray(data.beats) ? data.beats : [];
      restoreSelectedIds();

      if (state.beats.length) {
        const first = state.beats[0];
        state.currentBeatId = first.id;
        dom.audio.src = first.previewUrl || `/previews/${first.id}.mp3`;
        dom.playerCover.src = first.cover;
        dom.playerTitle.textContent = first.displayTitle;
        dom.playerSub.textContent = `${first.artist || 'Lunn'} • ${first.key} • ${first.bpm} BPM`;
      }

      updatePackUI();
      applyFilters();
    } catch (err) {
      dom.trackList.innerHTML = '<div class="empty-results-state">Erro ao carregar os beats. Recarregue a página.</div>';
    }
  }

  init();
})();
