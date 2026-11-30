// ═════════════════════════════════════════════════════════════════════════
// OURO BEATS — INTERFACE EM PORTUGUÊS & PLAYER DE ÁUDIO (LUNN, R$ 50,00)
// ═════════════════════════════════════════════════════════════════════════

let CATALOG_META = {
  pixKey: '09658990983',
  pixHolder: 'Luan Batista',
  whatsappNumber: '5541987062166',
  whatsappDisplay: '(41) 8706-2166'
};
let BEATS = [];
let currentBeatId = null;
let currentStreamFormat = 'mp3'; // 'mp3' (stream leve) ou 'wav' (lossless)
let currentView = 'discover';
let isPlaying = false;
let searchTerm = '';

const audio = document.getElementById('audioEngine');

// Formata tempo mm:ss
function formatTime(sec) {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

function showToast(msg) {
  const t = document.getElementById('toast');
  const txt = document.getElementById('toastText');
  if (!t || !txt) return;
  txt.textContent = msg;
  t.classList.add('show');
  clearTimeout(window.__toastTimer);
  window.__toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
}

// Carrega catálogo via /api/beats
async function initApp() {
  try {
    const res = await fetch('/api/beats');
    const data = await res.json();
    if (data.pixKey) CATALOG_META.pixKey = data.pixKey;
    if (data.pixHolder) CATALOG_META.pixHolder = data.pixHolder;
    if (data.whatsappNumber) CATALOG_META.whatsappNumber = data.whatsappNumber;
    if (data.whatsappDisplay) CATALOG_META.whatsappDisplay = data.whatsappDisplay;

    BEATS = Array.isArray(data.beats) ? data.beats : [];
    if (BEATS.length > 0) {
      currentBeatId = BEATS[0].id;
      renderDiscoverCarousel();
      renderTrackList();
      renderCollectionGrid();
      loadBeatIntoPlayer(currentBeatId, false);
    }
  } catch (err) {
    console.error('Erro ao carregar beats:', err);
    showToast('Erro ao carregar catálogo.');
  }
}

function getBeatById(id) {
  return BEATS.find(b => b.id === id) || BEATS[0];
}

// 1. Renderiza Carrossel Amarelo no Topo (Catálogo / Playlist)
function renderDiscoverCarousel() {
  const el = document.getElementById('discoverCarousel');
  if (!el) return;

  el.innerHTML = BEATS.map(beat => {
    const active = beat.id === currentBeatId;
    return `
      <div class="featured-beat-card" onclick="selectBeatAndPlay('${beat.id}', true)">
        <img src="${beat.cover}" alt="${beat.title}" class="featured-beat-img" />
        <div class="featured-card-grad"></div>
        <span class="featured-top-pill">${beat.key} • ${beat.bpm} BPM</span>
        <div class="featured-card-footer">
          <div>
            <div class="featured-genre-title">${beat.key}</div>
            <div class="featured-artist-meta">${beat.bpm} BPM • ${beat.artist} • ${beat.priceFormatted}</div>
          </div>
          <button class="featured-white-play" onclick="event.stopPropagation(); selectBeatAndPlay('${beat.id}', false)" aria-label="Tocar ${beat.title}">
            ${active && isPlaying
              ? '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>'
              : '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><polygon points="7,4 20,12 7,20"/></svg>'}
          </button>
        </div>
      </div>
    `;
  }).join('');
}

// 2. Renderiza Lista de Beats abaixo do Catálogo
function renderTrackList() {
  const el = document.getElementById('discoverTrackList');
  if (!el) return;

  el.innerHTML = BEATS.map(beat => {
    const isActive = beat.id === currentBeatId;
    const isThisPlaying = isActive && isPlaying;
    return `
      <div class="track-row ${isActive ? 'is-active' : ''} ${isThisPlaying ? 'is-playing' : ''}" onclick="selectBeatAndPlay('${beat.id}', false)">
        <div class="track-thumb-wrap">
          <img src="${beat.cover}" alt="${beat.title}" class="track-thumb" />
          <div class="track-eq-overlay">
            <span class="eq-bar"></span><span class="eq-bar"></span><span class="eq-bar"></span>
          </div>
        </div>

        <div class="track-info">
          <div class="track-name">${beat.title}</div>
          <div class="track-artist">${beat.artist} • ${beat.duration}</div>
          <div class="track-pills">
            <span class="pill-price pill-price-paid">${beat.priceFormatted}</span>
            <span class="pill-fmt">WAV + MP3</span>
          </div>
        </div>

        <div class="track-right-actions">
          <span class="track-duration">${beat.duration}</span>
          <button class="track-dl-icon-btn" onclick="event.stopPropagation(); openDownloadModal('${beat.id}')" title="Comprar Beat (${beat.priceFormatted})">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><line x1="3" y1="6" x2="21" y2="6"/><path d="M16 10a4 4 0 0 1-8 0"/></svg>
          </button>
        </div>
      </div>
    `;
  }).join('');
}

// 3. Renderiza Grid Nova Coleção (Exatamente 1 arte escolhida para cada beat)
function renderCollectionGrid() {
  const el = document.getElementById('collectionGrid');
  if (!el) return;

  const q = searchTerm.trim().toLowerCase();
  const filtered = BEATS.filter(beat => {
    if (!q) return true;
    const hay = `${beat.title} ${beat.displayTitle} ${beat.artist} ${beat.genre} ${beat.key} ${beat.bpm}`.toLowerCase();
    return hay.includes(q);
  });

  if (filtered.length === 0) {
    el.innerHTML = `<div style="grid-column: 1 / -1; text-align:center; padding: 30px; color: #9e9ea9; font-size: 13px;">Nenhum beat encontrado para "${searchTerm}".</div>`;
    return;
  }

  el.innerHTML = filtered.map(beat => `
    <div class="col-art-card" onclick="selectBeatAndPlay('${beat.id}', true)">
      <div class="col-art-img-box">
        <img src="${beat.cover}" alt="${beat.title}" class="col-art-img" />
        <span class="col-art-badge">${beat.bpm} BPM</span>
      </div>
      <div class="col-art-title">${beat.title}</div>
      <div class="col-art-artist">${beat.artist} • ${beat.duration}</div>
      <div class="col-art-footer">
        <span class="col-price col-price-yellow">${beat.priceFormatted}</span>
        <button class="col-dl-mini" onclick="event.stopPropagation(); openDownloadModal('${beat.id}')">Comprar</button>
      </div>
    </div>
  `).join('');
}

// Carrega beat no Player
function loadBeatIntoPlayer(beatId, autoPlay = true) {
  const beat = getBeatById(beatId);
  if (!beat) return;

  const isSameBeat = currentBeatId === beat.id;
  currentBeatId = beat.id;

  const activeArt = beat.cover;
  const fmtObj = (beat.formats && beat.formats[currentStreamFormat]) || beat.formats.mp3;

  document.getElementById('playerFullArt').src = activeArt;
  document.getElementById('playerTitle').textContent = beat.title;
  document.getElementById('playerArtist').textContent = `${beat.artist} • ${beat.producer}`;
  document.getElementById('playerPriceTag').textContent = beat.priceFormatted;
  document.getElementById('playerMetaLine').textContent = `${beat.artist} · ${beat.bpm} BPM · ${beat.key}`;
  document.getElementById('playerTimeTotal').textContent = beat.duration;

  document.getElementById('miniArt').src = activeArt;
  document.getElementById('miniTitle').textContent = beat.title;
  document.getElementById('miniSub').textContent = `${beat.artist} • ${currentStreamFormat.toUpperCase()} • ${beat.priceFormatted}`;
  document.getElementById('mobileMiniPlayer').classList.remove('hidden');

  renderWaveformBars(beat.waveform || []);

  const targetUrl = new URL(fmtObj.url, window.location.origin).href;
  if (audio.src !== targetUrl) {
    const prevTime = isSameBeat ? audio.currentTime : 0;
    audio.src = fmtObj.url;
    audio.load();
    if (isSameBeat && prevTime > 0) {
      audio.addEventListener('loadedmetadata', () => {
        audio.currentTime = Math.min(prevTime, audio.duration || prevTime);
      }, { once: true });
    }
  }

  if (autoPlay) {
    audio.play().then(() => {
      isPlaying = true;
      updatePlayButtonsUI();
      if (!isSameBeat) incrementPlayCount(beat.id);
    }).catch(e => {
      console.warn('Autoplay aguardando interação:', e);
    });
  } else {
    updatePlayButtonsUI();
  }
}

function renderWaveformBars(peaks) {
  const wrap = document.getElementById('waveformContainer');
  if (!wrap) return;
  const bars = peaks.length ? peaks : Array.from({ length: 52 }, () => 0.4);
  wrap.innerHTML = bars.map((val, idx) => {
    const pct = Math.round(Math.max(16, Math.min(100, val * 100)));
    return `<span class="wave-bar" data-idx="${idx}" style="height: ${pct}%;"></span>`;
  }).join('');
}

function updateWaveformProgress() {
  const wrap = document.getElementById('waveformContainer');
  if (!wrap) return;
  const bars = wrap.querySelectorAll('.wave-bar');
  const duration = audio.duration || getBeatById(currentBeatId)?.durationSec || 1;
  const ratio = Math.max(0, Math.min(1, audio.currentTime / duration));
  const activeCount = Math.floor(ratio * bars.length);
  bars.forEach((bar, i) => {
    if (i <= activeCount) bar.classList.add('played');
    else bar.classList.remove('played');
  });
  document.getElementById('playerTimeCurrent').textContent = formatTime(audio.currentTime);
}

// Clique ou arraste nas ondas sonoras
(function bindWaveformSeek() {
  const wrap = document.getElementById('waveformContainer');
  if (!wrap) return;
  let dragging = false;
  const seekAt = (clientX) => {
    const rect = wrap.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const duration = audio.duration || getBeatById(currentBeatId)?.durationSec || 0;
    if (duration > 0) {
      audio.currentTime = ratio * duration;
      updateWaveformProgress();
    }
  };
  wrap.addEventListener('pointerdown', (e) => {
    dragging = true;
    seekAt(e.clientX);
  });
  window.addEventListener('pointermove', (e) => {
    if (dragging) seekAt(e.clientX);
  });
  window.addEventListener('pointerup', () => { dragging = false; });
})();

function selectBeatAndPlay(beatId, openPlayerOnMobile = false) {
  if (currentBeatId === beatId) {
    togglePlayPause();
  } else {
    loadBeatIntoPlayer(beatId, true);
  }
  if (openPlayerOnMobile && window.innerWidth < 960) {
    openMobilePlayer();
  }
}

function togglePlayPause() {
  if (!currentBeatId && BEATS.length > 0) {
    loadBeatIntoPlayer(BEATS[0].id, true);
    return;
  }
  if (audio.paused) {
    audio.play().then(() => {
      isPlaying = true;
      updatePlayButtonsUI();
    }).catch(() => {});
  } else {
    audio.pause();
    isPlaying = false;
    updatePlayButtonsUI();
  }
}

function prevBeat() {
  const idx = BEATS.findIndex(b => b.id === currentBeatId);
  const prevIdx = (idx - 1 + BEATS.length) % BEATS.length;
  loadBeatIntoPlayer(BEATS[prevIdx].id, true);
}

function nextBeat() {
  const idx = BEATS.findIndex(b => b.id === currentBeatId);
  const nextIdx = (idx + 1) % BEATS.length;
  loadBeatIntoPlayer(BEATS[nextIdx].id, true);
}

function setStreamFormat(fmt) {
  if (fmt !== 'mp3' && fmt !== 'wav') return;
  currentStreamFormat = fmt;
  document.getElementById('btnStreamMp3').classList.toggle('active', fmt === 'mp3');
  document.getElementById('btnStreamWav').classList.toggle('active', fmt === 'wav');
  const wasPlaying = !audio.paused;
  loadBeatIntoPlayer(currentBeatId, wasPlaying);
  showToast(`Player alternado para ${fmt.toUpperCase()}`);
}

function updatePlayButtonsUI() {
  const playSvg = '<svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><polygon points="7,4 20,12 7,20"/></svg>';
  const pauseSvg = '<svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>';

  const mainBtn = document.getElementById('playerMainPlayBtn');
  if (mainBtn) mainBtn.innerHTML = isPlaying ? pauseSvg : playSvg;

  const miniBtn = document.getElementById('miniPlayBtn');
  if (miniBtn) miniBtn.textContent = isPlaying ? '❚❚' : '▶';

  const dockPlay = document.getElementById('dockBtnPlay');
  if (dockPlay) {
    dockPlay.classList.toggle('playing', isPlaying);
    dockPlay.innerHTML = isPlaying
      ? '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="5" width="4" height="14"/><rect x="14" y="5" width="4" height="14"/></svg>'
      : '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><polygon points="7,5 19,12 7,19"/></svg>';
  }

  renderDiscoverCarousel();
  renderTrackList();
}

// Troca de Telas
function switchView(viewName) {
  currentView = viewName;
  document.getElementById('viewDiscover').classList.toggle('active', viewName === 'discover');
  document.getElementById('viewCollection').classList.toggle('active', viewName === 'collection');

  document.getElementById('dockBtnDiscover')?.classList.toggle('active', viewName === 'discover');
  document.getElementById('dockBtnCollection')?.classList.toggle('active', viewName === 'collection');

  document.querySelectorAll('.side-nav-btn[data-nav]').forEach(btn => {
    btn.classList.toggle('active', btn.getAttribute('data-nav') === viewName);
  });

  closeMobilePlayer();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function openMobilePlayer() {
  document.getElementById('playerPanel').classList.add('open');
}

function closeMobilePlayer() {
  document.getElementById('playerPanel').classList.remove('open');
}

function openMobilePlayerOrToggle() {
  const panel = document.getElementById('playerPanel');
  if (panel.classList.contains('open')) {
    togglePlayPause();
  } else {
    openMobilePlayer();
    if (audio.paused) togglePlayPause();
  }
}

// Modal de Compra via PIX CPF (R$ 50,00 — WAV + MP3)
function openDownloadModal(beatId) {
  const beat = getBeatById(beatId || currentBeatId);
  if (!beat) return;

  document.getElementById('dlModalCover').src = beat.cover;
  document.getElementById('dlModalTitle').textContent = beat.title;
  document.getElementById('dlModalSpecs').textContent = `${beat.key} • ${beat.bpm} BPM • Artista: ${beat.artist}`;
  document.getElementById('dlModalPriceVal').textContent = beat.priceFormatted || 'R$ 50,00';

  const mp3 = beat.formats.mp3;
  const wav = beat.formats.wav;
  document.getElementById('dlMp3Meta').textContent = `${mp3.sizeMB} • 320kbps`;
  document.getElementById('dlWavMeta').textContent = `${wav.sizeMB} • 24-bit Master`;

  document.getElementById('dlPixKeyVal').textContent = CATALOG_META.pixKey;
  document.getElementById('dlPixHolder').textContent = CATALOG_META.pixHolder;

  const wppNum = (CATALOG_META.whatsappNumber || '5541987062166').replace(/\D/g, '');
  const wppText = `Olá! Acabei de fazer o PIX de *${beat.priceFormatted}* (Chave CPF ${CATALOG_META.pixKey}) para comprar o beat *${beat.title}* (Artista: ${beat.artist} • WAV + MP3 + Licença Premium) no Ouro Beats. Segue meu comprovante:`;
  document.getElementById('dlBtnWhatsAppConfirm').href = `https://wa.me/${wppNum}?text=${encodeURIComponent(wppText)}`;

  document.getElementById('downloadModal').classList.add('open');
}

function closeDownloadModal() {
  document.getElementById('downloadModal').classList.remove('open');
}

function copyBeatPixKey(btn) {
  const key = CATALOG_META.pixKey || '09658990983';
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(key).then(() => {
      showToast('Chave PIX (CPF) copiada: ' + key);
      if (btn) {
        const prev = btn.innerHTML;
        btn.innerHTML = '✅ Copiado!';
        setTimeout(() => { btn.innerHTML = prev; }, 2200);
      }
    }).catch(() => {
      prompt('Copie a Chave PIX (CPF):', key);
    });
  } else {
    prompt('Copie a Chave PIX (CPF):', key);
  }
}

function openInfoModal() {
  document.getElementById('infoModal').classList.add('open');
}
function closeInfoModal() {
  document.getElementById('infoModal').classList.remove('open');
}

function resetSearch() {
  searchTerm = '';
  const inp = document.getElementById('beatSearchInput');
  if (inp) inp.value = '';
  renderCollectionGrid();
}

async function incrementPlayCount(beatId) {
  try {
    const res = await fetch(`/api/beats/${beatId}/play`, { method: 'POST' });
    const data = await res.json();
    if (data.ok && beatId === 'b-min-160') {
      const sp = document.getElementById('spotlightPlays');
      if (sp) sp.textContent = Number(data.plays).toLocaleString('pt-BR').replace(/\./g, ' ');
    }
  } catch (_) {}
}

// Eventos de Áudio
audio.addEventListener('timeupdate', updateWaveformProgress);
audio.addEventListener('ended', nextBeat);
audio.addEventListener('play', () => { isPlaying = true; updatePlayButtonsUI(); });
audio.addEventListener('pause', () => { isPlaying = false; updatePlayButtonsUI(); });
audio.addEventListener('error', () => {
  if (currentStreamFormat === 'wav') {
    currentStreamFormat = 'mp3';
    document.getElementById('btnStreamMp3')?.classList.add('active');
    document.getElementById('btnStreamWav')?.classList.remove('active');
    loadBeatIntoPlayer(currentBeatId, true);
  }
});

document.getElementById('beatSearchInput')?.addEventListener('input', (e) => {
  searchTerm = e.target.value || '';
  renderCollectionGrid();
});

initApp();
