/* =====================================================
   MELODYX — Modern Web Music Player Logic
   Real Online Full-Length Songs (Audius + Archive.org)
   + Local MP3/WAV/M4A Upload + Offline Studio Fallback.
   Covers: Play/Pause/Next/Prev, Metadata & Artwork,
   Interactive Seek Bar, Volume & Mute, Auto Time Sync,
   Responsive Desktop & Mobile Sheet, Playlists, Shuffle,
   Repeat (Off/All/One), Autoplay, Favorites, Visualizer,
   Search & Keyboard Shortcuts.
   ===================================================== */

(() => {
  'use strict';

  const STORAGE_KEY = 'melodyx_state_v4';
  const AUDIUS_API = 'https://api.audius.co/v1';
  const ARCHIVE_SEARCH_API = 'https://archive.org/advancedsearch.php';
  const ARCHIVE_META_API = 'https://archive.org/metadata';
  const MIN_FULL_SONG_SEC = 55; // Strictly skip short 30s clips/previews

  const ACCENT_PALETTE = [
    { accent: '#e8a84b', rgb: '232, 168, 75', accent2: '#d95d39' }, // Champagne Gold
    { accent: '#d95d39', rgb: '217, 93, 57', accent2: '#e8a84b' },  // Burnt Terracotta
    { accent: '#489d91', rgb: '72, 157, 145', accent2: '#2d6a4f' }, // Petrol Teal
    { accent: '#c96754', rgb: '201, 103, 84', accent2: '#9f3348' }, // Garnet Rose
    { accent: '#5e9478', rgb: '94, 148, 120', accent2: '#d4af37' }, // Forest Sage
    { accent: '#c49246', rgb: '196, 146, 70', accent2: '#8c3f0e' }, // Burnished Bronze
  ];

  function hashColor(str) {
    let h = 0;
    for (let i = 0; i < (str || '').length; i++) h = (h * 31 + str.charCodeAt(i)) >>> 0;
    return ACCENT_PALETTE[h % ACCENT_PALETTE.length];
  }

  // Built-in Offline Studio Tunes (fallback when offline)
  const OFFLINE_TRACKS = [
    {
      id: 'neon-horizon',
      title: 'Neon Horizon',
      artist: 'Aether Pulse',
      album: 'Afterglow 88',
      genre: 'Synthwave',
      artwork: 'assets/covers/neon-horizon.jpg',
      accent: '#e8a84b',
      accentRgb: '232, 168, 75',
      accent2: '#d95d39',
      duration: window.MelodyxSynth.getEstimatedDuration('neon-horizon'),
      source: 'studio',
    },
    {
      id: 'midnight-coffee',
      title: 'Midnight Coffee',
      artist: 'Kuro Lo-Fi',
      album: 'Rainy Rooftop',
      genre: 'Lo-Fi Chill',
      artwork: 'assets/covers/midnight-coffee.jpg',
      accent: '#d9822b',
      accentRgb: '217, 130, 43',
      accent2: '#b84233',
      duration: window.MelodyxSynth.getEstimatedDuration('midnight-coffee'),
      source: 'studio',
    },
    {
      id: 'solar-drift',
      title: 'Solar Drift',
      artist: 'Lumen Cove',
      album: 'Prism Hours',
      genre: 'Indie Ambient',
      artwork: 'assets/covers/solar-drift.jpg',
      accent: '#d95d39',
      accentRgb: '217, 93, 57',
      accent2: '#e8a84b',
      duration: window.MelodyxSynth.getEstimatedDuration('solar-drift'),
      source: 'studio',
    },
    {
      id: 'velvet-rain',
      title: 'Velvet Rain',
      artist: 'Sora Takahashi',
      album: 'Still Waters',
      genre: 'Ambient Piano',
      artwork: 'assets/covers/velvet-rain.jpg',
      accent: '#489d91',
      accentRgb: '72, 157, 145',
      accent2: '#2d6a4f',
      duration: window.MelodyxSynth.getEstimatedDuration('velvet-rain'),
      source: 'studio',
    },
    {
      id: 'obsidian-pulse',
      title: 'Obsidian Pulse',
      artist: 'Kairo Nox',
      album: 'Subsurface',
      genre: 'Deep House',
      artwork: 'assets/covers/obsidian-pulse.jpg',
      accent: '#5e9478',
      accentRgb: '94, 148, 120',
      accent2: '#d4af37',
      duration: window.MelodyxSynth.getEstimatedDuration('obsidian-pulse'),
      source: 'studio',
    },
    {
      id: 'amber-boulevard',
      title: 'Amber Boulevard',
      artist: 'Miles & Mercer',
      album: 'Wet Cobblestones',
      genre: 'Midnight Jazz',
      artwork: 'assets/covers/amber-boulevard.jpg',
      accent: '#c9641b',
      accentRgb: '201, 100, 27',
      accent2: '#9f3348',
      duration: window.MelodyxSynth.getEstimatedDuration('amber-boulevard'),
      source: 'studio',
    },
  ];

  const DEFAULT_PLAYLISTS = [
    {
      id: 'pl-chill',
      name: 'Chill Vibes',
      description: 'Soft atmospheric songs for quiet evenings and unwinding.',
      color: '#489d91',
      trackIds: ['midnight-coffee', 'velvet-rain', 'solar-drift'],
      isDefault: true,
    },
    {
      id: 'pl-focus',
      name: 'Late Night Focus',
      description: 'Deep rhythmic grooves built for coding and flow state.',
      color: '#e8a84b',
      trackIds: ['neon-horizon', 'obsidian-pulse', 'midnight-coffee'],
      isDefault: true,
    },
    {
      id: 'pl-energy',
      name: 'Sunset Drive',
      description: 'Warm melodies and open-road energy.',
      color: '#d95d39',
      trackIds: ['amber-boulevard', 'neon-horizon', 'solar-drift', 'obsidian-pulse'],
      isDefault: true,
    },
  ];

  // Track registry (stores offline + uploaded + cached online tracks)
  const trackMap = new Map();
  OFFLINE_TRACKS.forEach((t) => trackMap.set(t.id, t));

  const CATEGORY_META = {
    trending: {
      title: 'Trending',
      badge: 'HOT',
      desc: 'Viral & most played tracks right now.',
      css: 'cat-trending',
      icon: '<svg viewBox="0 0 24 24"><path d="M13 2L3 14h7l-1 8 10-12h-7l1-8z" fill="currentColor"/></svg>',
    },
    telugu: {
      title: 'Telugu',
      badge: 'SOUTH',
      desc: 'Tollywood melodies, vocal covers & beats.',
      css: 'cat-telugu',
      icon: '<svg viewBox="0 0 24 24"><path d="M9 18V5l12-2v13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><circle cx="6" cy="18" r="3" fill="currentColor"/><circle cx="18" cy="16" r="3" fill="currentColor"/></svg>',
    },
    hindi: {
      title: 'Hindi',
      badge: 'DESI',
      desc: 'Bollywood, romantic & indie Hindi vibes.',
      css: 'cat-hindi',
      icon: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="5" fill="currentColor"/><path d="M12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1L7 17M17 7l2.1-2.1" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    },
    pop: {
      title: 'Pop',
      badge: 'GLOBAL',
      desc: 'Upbeat vocals, catchy hooks & pop anthems.',
      css: 'cat-pop',
      icon: '<svg viewBox="0 0 24 24"><path d="M12 2l2.9 6.3L22 9.2l-5 4.8 1.2 7L12 17.6 5.8 21l1.2-7-5-4.8 7.1-.9L12 2z" fill="currentColor"/></svg>',
    },
    lofi: {
      title: 'Lo-Fi & Chill',
      badge: 'CALM',
      desc: 'Warm ambient beats for late nights & focus.',
      css: 'cat-lofi',
      icon: '<svg viewBox="0 0 24 24"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" fill="currentColor"/></svg>',
    },
    electronic: {
      title: 'Electronic',
      badge: 'ENERGY',
      desc: 'Synths, deep house, EDM & dance energy.',
      css: 'cat-electronic',
      icon: '<svg viewBox="0 0 24 24"><path d="M4 14h4l3-8 4 12 2-4h3" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    },
    rock: {
      title: 'Rock & Indie',
      badge: 'LIVE',
      desc: 'Guitars, live drums & indie acoustic vibes.',
      css: 'cat-rock',
      icon: '<svg viewBox="0 0 24 24"><path d="M12 3v18M7 8v8M17 8v8M2 11v2M22 11v2" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
    },
    offline: {
      title: 'Offline / Local',
      badge: 'LOCAL',
      desc: 'Your uploaded MP3 songs & built-in offline tunes.',
      css: 'cat-offline',
      icon: '<svg viewBox="0 0 24 24"><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2M7 11l5 5 5-5M12 4v12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    },
  };

  // Feed & Library State
  let homeFeed = 'trending'; // active category inside view-category
  let homeLayoutMode = 'grid'; // 'grid' | 'list'
  let homeTracks = [...OFFLINE_TRACKS];
  let feedCache = new Map();
  let feedRequestToken = 0;
  let isFeedLoading = false;

  let searchSource = 'audius'; // 'audius' | 'archive' | 'local'
  let searchResults = [];
  let searchRequestToken = 0;
  let isSearchLoading = false;
  let searchQuery = '';
  let localTracks = [];

  let favorites = new Set();
  let playlists = [];
  let activeView = 'home';
  let activePlaylistId = null;

  // Queue & Playback State
  let queueIds = OFFLINE_TRACKS.map((t) => t.id);
  let queueContext = 'Library Queue';
  let currentTrackId = OFFLINE_TRACKS[0].id;
  let isPlaying = false;
  let shuffle = false;
  let shuffleBag = [];
  let repeatMode = 'all'; // 'off' | 'all' | 'one'
  let autoplay = true;
  let volume = 0.85;
  let lastVolume = 0.85;
  let isMuted = false;
  let vinylMode = false;
  let appTheme = 'espresso'; // 'espresso' | 'ivory' | 'forest'
  let lightsMode = 'on'; // 'on' | 'off' — scoped strictly to active playing song
  let beatHue = 32; // Warm amber/gold signature hue
  let beatEnergy = 0;
  let beatMid = 0;

  // Modal & Visualizer State
  let editingPlaylistId = null;
  let targetTrackForPlaylist = null;
  let visRafId = null;
  let isDraggingSeek = false;

  // DOM Cache
  const $ = (id) => document.getElementById(id);
  const audio = $('audioPlayer');

  const els = {
    appShell: $('appShell'),
    sidebar: $('sidebar'),
    sidebarOverlay: $('sidebarOverlay'),
    sidebarFavCount: $('sidebarFavCount'),
    sidebarPlaylists: $('sidebarPlaylists'),
    audioFileInput: $('audioFileInput'),
    dropOverlay: $('dropOverlay'),

    topbarSearchInput: $('topbarSearchInput'),
    searchInput: $('searchInput'),
    searchGoBtn: $('searchGoBtn'),
    searchClearBtn: $('searchClearBtn'),
    searchSourceChips: $('searchSourceChips'),
    searchStatusText: $('searchStatusText'),
    searchGenreChips: $('searchGenreChips'),
    searchResultsList: $('searchResultsList'),
    searchListHeader: $('searchListHeader'),

    heroArtWrap: $('heroArtWrap'),
    heroArt: $('heroArt'),
    heroStatusText: $('heroStatusText'),
    heroGenre: $('heroGenre'),
    heroAlbum: $('heroAlbum'),
    heroDuration: $('heroDuration'),
    heroTitle: $('heroTitle'),
    heroArtist: $('heroArtist'),
    heroPlayBtn: $('heroPlayBtn'),
    heroPlayText: $('heroPlayText'),
    heroFavBtn: $('heroFavBtn'),
    heroAddPlBtn: $('heroAddPlBtn'),
    heroVinylToggle: $('heroVinylToggle'),
    heroAutoplayToggle: $('heroAutoplayToggle'),
    homeGreeting: $('homeGreeting'),
    homeFavSummary: $('homeFavSummary'),
    homeCreatePlTile: $('homeCreatePlTile'),
    categoryBanner: $('categoryBanner'),
    categoryBannerIcon: $('categoryBannerIcon'),
    categoryBannerBadge: $('categoryBannerBadge'),
    categoryTitle: $('categoryTitle'),
    categoryDesc: $('categoryDesc'),
    catPlayAllBtn: $('catPlayAllBtn'),
    catShuffleBtn: $('catShuffleBtn'),
    homeSongsHeading: $('homeSongsHeading'),
    homeListHeader: $('homeListHeader'),
    btnViewGrid: $('btnViewGrid'),
    btnViewList: $('btnViewList'),
    liveFeedStatus: $('liveFeedStatus'),
    homePlaylistsGrid: $('homePlaylistsGrid'),
    homeTrackList: $('homeTrackList'),

    favTrackList: $('favTrackList'),
    favCountText: $('favCountText'),
    favPlayAllBtn: $('favPlayAllBtn'),
    favShuffleBtn: $('favShuffleBtn'),

    allPlaylistsGrid: $('allPlaylistsGrid'),

    plDetailCover: $('plDetailCover'),
    plDetailTitle: $('plDetailTitle'),
    plDetailDesc: $('plDetailDesc'),
    plDetailMeta: $('plDetailMeta'),
    plDetailPlayAll: $('plDetailPlayAll'),
    plDetailShuffle: $('plDetailShuffle'),
    plDetailRename: $('plDetailRename'),
    plDetailDelete: $('plDetailDelete'),
    plDetailAddTrackBtn: $('plDetailAddTrackBtn'),
    plDetailTrackList: $('plDetailTrackList'),

    queueContextLabel: $('queueContextLabel'),
    qNowArt: $('qNowArt'),
    qNowTitle: $('qNowTitle'),
    qNowArtist: $('qNowArtist'),
    queueList: $('queueList'),
    queueAutoplayToggle: $('queueAutoplayToggle'),

    playerArt: $('playerArt'),
    playerTitle: $('playerTitle'),
    playerArtist: $('playerArtist'),
    playerFavBtn: $('playerFavBtn'),
    btnShuffle: $('btnShuffle'),
    btnPrev: $('btnPrev'),
    btnPlayPause: $('btnPlayPause'),
    btnNext: $('btnNext'),
    btnRepeat: $('btnRepeat'),
    btnAutoplay: $('btnAutoplay'),
    currentTime: $('currentTime'),
    totalDuration: $('totalDuration'),
    progressTrack: $('progressTrack'),
    progressFill: $('progressFill'),
    progressThumb: $('progressThumb'),
    progressHoverTime: $('progressHoverTime'),
    mobileMiniProgressFill: $('mobileMiniProgressFill'),
    btnMute: $('btnMute'),
    volumeTrack: $('volumeTrack'),
    volumeFill: $('volumeFill'),
    volumeThumb: $('volumeThumb'),
    volumeTooltip: $('volumeTooltip'),

    mobileSheet: $('mobileSheet'),
    sheetCloseBtn: $('sheetCloseBtn'),
    sheetArt: $('sheetArt'),
    sheetTitle: $('sheetTitle'),
    sheetArtist: $('sheetArtist'),
    sheetAlbum: $('sheetAlbum'),
    sheetFavBtn: $('sheetFavBtn'),
    sheetAddPlBtn: $('sheetAddPlBtn'),
    sheetProgressTrack: $('sheetProgressTrack'),
    sheetProgressFill: $('sheetProgressFill'),
    sheetProgressThumb: $('sheetProgressThumb'),
    sheetCurrentTime: $('sheetCurrentTime'),
    sheetTotalDuration: $('sheetTotalDuration'),
    sheetShuffle: $('sheetShuffle'),
    sheetPrev: $('sheetPrev'),
    sheetPlayPause: $('sheetPlayPause'),
    sheetNext: $('sheetNext'),
    sheetRepeat: $('sheetRepeat'),
    sheetAutoplay: $('sheetAutoplay'),
    sheetMute: $('sheetMute'),
    sheetVolumeTrack: $('sheetVolumeTrack'),
    sheetVolumeFill: $('sheetVolumeFill'),
    sheetVolumeThumb: $('sheetVolumeThumb'),
    btnThemeCycle: $('btnThemeCycle'),
    themeCycleLabel: $('themeCycleLabel'),
    btnBeatLights: $('btnBeatLights'),
    beatLightsLabel: $('beatLightsLabel'),
    dockBeatCanvas: $('dockBeatCanvas'),

    playlistModal: $('playlistModal'),
    playlistModalTitle: $('playlistModalTitle'),
    playlistNameInput: $('playlistNameInput'),
    playlistDescInput: $('playlistDescInput'),
    addToPlaylistModal: $('addToPlaylistModal'),
    addToPlTrackName: $('addToPlTrackName'),
    addToPlList: $('addToPlList'),
    addSongsModal: $('addSongsModal'),
    addSongsList: $('addSongsList'),
    shortcutsModal: $('shortcutsModal'),
    toastContainer: $('toastContainer'),

    canvases: [
      { el: $('heroVisualizerCanvas'), bars: 44, gap: 4 },
      { el: $('sideVisualizerCanvas'), bars: 28, gap: 3 },
      { el: $('sheetVisualizerCanvas'), bars: 34, gap: 3 },
    ],
  };

  /* =========================================
     Helpers
     ========================================= */
  function formatTime(sec) {
    if (!Number.isFinite(sec) || sec < 0) return '0:00';
    const total = Math.floor(sec);
    const m = Math.floor(total / 60);
    const s = total % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  }

  function escapeHtml(str) {
    return String(str || '').replace(/[&<>"']/g, (c) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    }[c]));
  }

  function getTrack(id) {
    return trackMap.get(id) || OFFLINE_TRACKS[0];
  }

  function registerTracks(list) {
    list.forEach((t) => trackMap.set(t.id, t));
  }

  function showToast(msg) {
    const t = document.createElement('div');
    t.className = 'toast';
    t.textContent = msg;
    els.toastContainer.appendChild(t);
    setTimeout(() => {
      t.style.opacity = '0';
      t.style.transform = 'translateY(8px)';
      t.style.transition = 'all 0.25s ease';
      setTimeout(() => t.remove(), 260);
    }, 2600);
  }

  function createFallbackArtwork(title, color = '#e8a84b') {
    const letter = (title || 'M').trim().charAt(0).toUpperCase();
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300">
      <defs>
        <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="${color}"/>
          <stop offset="100%" stop-color="#0f0f1a"/>
        </linearGradient>
      </defs>
      <rect width="300" height="300" fill="url(#bg)"/>
      <circle cx="150" cy="150" r="88" fill="rgba(255,255,255,0.08)" stroke="rgba(255,255,255,0.2)" stroke-width="2"/>
      <text x="150" y="174" text-anchor="middle" fill="white" font-family="Outfit, sans-serif" font-size="92" font-weight="800">${escapeHtml(letter)}</text>
    </svg>`;
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  }

  function sourceBadgeHtml(source) {
    if (source === 'audius' || source === 'archive') return '<span class="src-badge full">Song</span>';
    if (source === 'local') return '<span class="src-badge local">Local</span>';
    return '<span class="src-badge studio">Tune</span>';
  }

  /* =========================================
     Persistence (localStorage)
     ========================================= */
  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        playlists = structuredClone(DEFAULT_PLAYLISTS);
        favorites = new Set();
        return;
      }
      const data = JSON.parse(raw);
      if (Array.isArray(data.savedTracks)) {
        data.savedTracks.forEach((t) => {
          if (t && t.id && t.audioUrl && (t.source === 'audius' || t.source === 'archive')) {
            trackMap.set(t.id, t);
          }
        });
      }
      favorites = new Set(Array.isArray(data.favorites) ? data.favorites : []);
      playlists = Array.isArray(data.playlists) && data.playlists.length
        ? data.playlists
        : structuredClone(DEFAULT_PLAYLISTS);
      if (typeof data.shuffle === 'boolean') shuffle = data.shuffle;
      if (['off', 'all', 'one'].includes(data.repeatMode)) repeatMode = data.repeatMode;
      if (typeof data.autoplay === 'boolean') autoplay = data.autoplay;
      if (typeof data.volume === 'number') {
        volume = Math.max(0, Math.min(1, data.volume));
        lastVolume = volume || 0.85;
      }
      if (typeof data.vinylMode === 'boolean') vinylMode = data.vinylMode;
      if (['espresso', 'ivory', 'forest'].includes(data.appTheme)) appTheme = data.appTheme;
      if (['on', 'off'].includes(data.lightsMode)) lightsMode = data.lightsMode;
    } catch {
      playlists = structuredClone(DEFAULT_PLAYLISTS);
      favorites = new Set();
    }
  }

  function saveState() {
    try {
      const neededIds = new Set([...favorites]);
      playlists.forEach((p) => p.trackIds.forEach((id) => neededIds.add(id)));

      const savedTracks = [];
      neededIds.forEach((id) => {
        const t = trackMap.get(id);
        if (t && (t.source === 'audius' || t.source === 'archive')) {
          savedTracks.push(t);
        }
      });

      const cleanPlaylists = playlists.map((p) => ({
        ...p,
        trackIds: p.trackIds.filter((id) => !id.startsWith('local-')),
      }));
      const cleanFavs = [...favorites].filter((id) => !id.startsWith('local-'));

      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          savedTracks,
          favorites: cleanFavs,
          playlists: cleanPlaylists,
          shuffle,
          repeatMode,
          autoplay,
          volume,
          vinylMode,
          appTheme,
          lightsMode,
        })
      );
    } catch {
      // Ignore storage quota errors
    }
  }

  /* =========================================
     Full-Length Online Music Fetchers
     1. Audius Public API (320kbps full songs)
     2. Internet Archive JSONP (full MP3 songs)
     NO 30-second previews anywhere.
     Zero API key required.
     ========================================= */
  function jsonpRequest(url, timeoutMs = 8000) {
    return new Promise((resolve, reject) => {
      const cbName = `__melodyx_cb_${Date.now()}_${Math.floor(Math.random() * 1e6)}`;
      const script = document.createElement('script');
      let settled = false;

      const cleanup = () => {
        try { delete window[cbName]; } catch { window[cbName] = undefined; }
        script.remove();
      };

      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(new Error('JSONP timeout'));
      }, timeoutMs);

      window[cbName] = (data) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        cleanup();
        resolve(data);
      };

      script.onerror = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        cleanup();
        reject(new Error('JSONP network error'));
      };

      const sep = url.includes('?') ? '&' : '?';
      script.src = `${url}${sep}callback=${cbName}`;
      script.async = true;
      document.head.appendChild(script);
    });
  }

  function fetchWithTimeout(url, timeoutMs = 7000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    return fetch(url, { signal: controller.signal }).finally(() => clearTimeout(timer));
  }

  function mapAudiusTrack(item) {
    const pal = hashColor(item.id);
    const title = item.title || 'Untitled Track';
    // Always pick highest-resolution HD artwork first (1000x1000 -> 480x480 -> artist HD -> crisp SVG)
    let art =
      item.artwork?.['1000x1000'] ||
      item.artwork?.['480x480'] ||
      item.user?.profile_picture?.['1000x1000'] ||
      item.user?.profile_picture?.['480x480'] ||
      item.artwork?.['150x150'] ||
      '';
    if (art && art.includes('/150x150')) {
      // Request HD size variant when available
      art = art.replace('/150x150', '/1000x1000');
    }
    if (!art) {
      art = createFallbackArtwork(title, pal.accent);
    }
    return {
      id: `audius-${item.id}`,
      rawId: item.id,
      title,
      artist: item.user?.name || 'Independent Artist',
      album: item.mood || item.genre || 'Audius Release',
      genre: item.genre || 'Pop',
      artwork: art,
      fallbackArtwork: createFallbackArtwork(title, pal.accent),
      accent: pal.accent,
      accentRgb: pal.rgb,
      accent2: pal.accent2,
      duration: Number(item.duration) || 180,
      source: 'audius',
      audioUrl: `${AUDIUS_API}/tracks/${encodeURIComponent(item.id)}/stream?app_name=MELODYX`,
    };
  }

  async function fetchAudiusTrending(limit = 20, genre = null) {
    const gParam = genre ? `&genre=${encodeURIComponent(genre)}` : '';
    const res = await fetchWithTimeout(`${AUDIUS_API}/tracks/trending?limit=${limit}${gParam}&app_name=MELODYX`);
    if (!res.ok) throw new Error(`Audius HTTP ${res.status}`);
    const json = await res.json();
    const list = (json.data || [])
      .filter((item) => item && item.id && item.is_streamable !== false && (Number(item.duration) || 0) >= MIN_FULL_SONG_SEC)
      .map(mapAudiusTrack);
    if (!list.length) throw new Error('Empty Audius feed');
    return list;
  }

  async function fetchAudiusSearch(query, limit = 20) {
    const res = await fetchWithTimeout(
      `${AUDIUS_API}/tracks/search?query=${encodeURIComponent(query)}&limit=${limit}&app_name=MELODYX`
    );
    if (!res.ok) throw new Error(`Audius HTTP ${res.status}`);
    const json = await res.json();
    const list = (json.data || [])
      .filter((item) => item && item.id && item.is_streamable !== false && (Number(item.duration) || 0) >= MIN_FULL_SONG_SEC)
      .map(mapAudiusTrack);
    if (!list.length) throw new Error('No full songs found');
    return list;
  }

  function parseArchiveDuration(raw) {
    if (!raw) return 0;
    const s = String(raw).trim();
    if (/^\d+(\.\d+)?$/.test(s)) return parseFloat(s);
    const parts = s.split(':').map(Number);
    if (parts.some(Number.isNaN)) return 0;
    if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
    if (parts.length === 2) return parts[0] * 60 + parts[1];
    return 0;
  }

  async function resolveArchiveItemMp3(identifier, fallbackTitle, fallbackArtist, fallbackGenre) {
    const meta = await jsonpRequest(`${ARCHIVE_META_API}/${encodeURIComponent(identifier)}`, 6500);
    const files = Array.isArray(meta?.files) ? meta.files : [];
    const mp3 = files.find((f) => {
      if (!f || !f.name || !/\.mp3$/i.test(f.name)) return false;
      const dur = parseArchiveDuration(f.length);
      return dur === 0 || (dur >= MIN_FULL_SONG_SEC && dur <= 720);
    });
    if (!mp3) return null;

    const pal = hashColor(identifier + mp3.name);
    const cleanTitle = (mp3.title || fallbackTitle || mp3.name.replace(/\.mp3$/i, '').replace(/[_-]+/g, ' ')).trim();
    const artist = (mp3.artist || mp3.creator || fallbackArtist || 'Open Archive Artist').trim();
    const dur = parseArchiveDuration(mp3.length) || 180;
    const audioUrl = `https://archive.org/download/${encodeURIComponent(identifier)}/${mp3.name
      .split('/')
      .map(encodeURIComponent)
      .join('/')}`;
    // Pick sharpest real cover image from Archive metadata (avoid blurry low-res thumbnails)
    const imgFiles = files.filter((f) => f && f.name && /\.(jpe?g|png|webp)$/i.test(f.name) && !/thumb/i.test(f.name));
    const bestImg =
      imgFiles.find((f) => /(cover|front|folder|album|art)/i.test(f.name)) ||
      imgFiles.sort((a, b) => (Number(b.size) || 0) - (Number(a.size) || 0))[0];
    const fallbackArt = createFallbackArtwork(cleanTitle, pal.accent);
    const artwork = bestImg
      ? `https://archive.org/download/${encodeURIComponent(identifier)}/${bestImg.name
          .split('/')
          .map(encodeURIComponent)
          .join('/')}`
      : `https://archive.org/services/img/${encodeURIComponent(identifier)}`;

    return {
      id: `archive-${identifier}-${mp3.name.slice(0, 12)}`.replace(/[^a-zA-Z0-9_-]/g, ''),
      title: cleanTitle,
      artist: Array.isArray(artist) ? artist.join(', ') : String(artist),
      album: meta?.metadata?.album || fallbackTitle || 'Internet Archive',
      genre: fallbackGenre || 'Song',
      artwork,
      fallbackArtwork: fallbackArt,
      accent: pal.accent,
      accentRgb: pal.rgb,
      accent2: pal.accent2,
      duration: dur,
      source: 'archive',
      audioUrl,
    };
  }

  async function fetchArchiveSongs(query, limit = 12, genreLabel = 'Music') {
    const q = `mediatype:audio AND format:MP3 AND (${query})`;
    const searchUrl = `${ARCHIVE_SEARCH_API}?q=${encodeURIComponent(q)}&fl[]=identifier&fl[]=title&fl[]=creator&sort[]=downloads+desc&rows=${limit}&output=json`;
    const json = await jsonpRequest(searchUrl, 8000);
    const docs = Array.isArray(json?.response?.docs) ? json.response.docs : [];
    if (!docs.length) throw new Error('No archive items');

    const resolved = await Promise.all(
      docs.slice(0, 10).map((doc) =>
        resolveArchiveItemMp3(
          doc.identifier,
          Array.isArray(doc.title) ? doc.title[0] : doc.title,
          Array.isArray(doc.creator) ? doc.creator[0] : doc.creator,
          genreLabel
        ).catch(() => null)
      )
    );
    const tracks = resolved.filter(Boolean);
    if (!tracks.length) throw new Error('No playable MP3s found');
    return tracks;
  }

  function updateCategoryBanner(feedKey) {
    const meta = CATEGORY_META[feedKey] || CATEGORY_META.trending;
    if (!els.categoryBanner) return;
    els.categoryBanner.className = `category-hero-banner ${meta.css}`;
    els.categoryBannerIcon.innerHTML = meta.icon;
    els.categoryBannerBadge.textContent = meta.badge;
    els.categoryTitle.textContent = meta.title;
    els.categoryDesc.textContent = meta.desc;
  }

  function openCategory(feedKey, autoPlay = false) {
    activeView = 'category';
    homeFeed = feedKey;
    updateCategoryBanner(feedKey);

    document.querySelectorAll('.view').forEach((v) => {
      v.classList.toggle('active', v.dataset.view === 'category');
    });
    document.querySelectorAll('[data-nav]').forEach((el) => {
      el.classList.toggle('active', el.dataset.nav === 'home');
    });

    closeMobileSidebar();
    loadHomeFeed(feedKey, false, autoPlay);
    document.querySelector('.views-container')?.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function loadHomeFeed(feedKey, autoSelectFirst = false, autoPlayFirst = false) {
    const reqId = ++feedRequestToken;
    homeFeed = feedKey;
    updateCategoryBanner(feedKey);

    if (feedKey === 'offline') {
      homeTracks = [...localTracks, ...OFFLINE_TRACKS];
      els.liveFeedStatus.textContent = `${homeTracks.length} offline & local tracks ready`;
      isFeedLoading = false;
      renderHomeTracks();
      if (autoPlayFirst && homeTracks.length) {
        selectTrack(homeTracks[0].id, true, homeTracks.map((t) => t.id), getFeedTitle(feedKey));
      }
      return;
    }

    if (feedCache.has(feedKey)) {
      const cached = feedCache.get(feedKey);
      homeTracks = cached;
      isFeedLoading = false;
      els.liveFeedStatus.textContent = getFeedLabel(feedKey, cached);
      renderHomeTracks();
      if (autoPlayFirst && cached.length) {
        selectTrack(cached[0].id, true, cached.map((t) => t.id), getFeedTitle(feedKey));
      } else if (autoSelectFirst && !isPlaying && cached.length) {
        selectTrack(cached[0].id, false, cached.map((t) => t.id), getFeedTitle(feedKey));
      }
      return;
    }

    isFeedLoading = true;
    els.liveFeedStatus.textContent = `Loading ${getFeedTitle(feedKey)}...`;
    renderSkeletons(els.homeTrackList, homeLayoutMode === 'grid' ? 8 : 6, homeLayoutMode === 'grid');

    try {
      let list = [];
      if (feedKey === 'trending') {
        try {
          list = await fetchAudiusTrending(20);
        } catch {
          list = await fetchArchiveSongs('pop song OR vocal music', 12, 'Trending');
        }
      } else if (feedKey === 'telugu') {
        try {
          list = await fetchAudiusSearch('telugu', 20);
        } catch {
          list = await fetchArchiveSongs('telugu songs', 12, 'Telugu');
        }
      } else if (feedKey === 'hindi') {
        try {
          list = await fetchAudiusSearch('hindi song', 20);
        } catch {
          list = await fetchArchiveSongs('hindi film songs', 12, 'Hindi');
        }
      } else if (feedKey === 'pop') {
        try {
          list = await fetchAudiusTrending(20, 'Pop');
        } catch {
          list = await fetchArchiveSongs('indie pop song', 12, 'Pop');
        }
      } else if (feedKey === 'lofi') {
        try {
          list = await fetchAudiusSearch('lofi chill', 20);
        } catch {
          list = await fetchArchiveSongs('lofi chill music', 12, 'Lo-Fi');
        }
      } else if (feedKey === 'electronic') {
        try {
          list = await fetchAudiusTrending(20, 'Electronic');
        } catch {
          list = await fetchArchiveSongs('electronic dance music', 12, 'Electronic');
        }
      } else if (feedKey === 'rock') {
        try {
          list = await fetchAudiusSearch('indie rock', 20);
        } catch {
          list = await fetchArchiveSongs('rock indie music', 12, 'Rock');
        }
      }

      if (reqId !== feedRequestToken) return;
      if (!list.length) throw new Error('No tracks returned');

      registerTracks(list);
      feedCache.set(feedKey, list);
      homeTracks = list;
      isFeedLoading = false;
      els.liveFeedStatus.textContent = getFeedLabel(feedKey, list);
      renderHomeTracks();

      if (autoPlayFirst && list.length) {
        selectTrack(list[0].id, true, list.map((t) => t.id), getFeedTitle(feedKey));
      } else if ((autoSelectFirst || !isPlaying) && list.length) {
        selectTrack(list[0].id, false, list.map((t) => t.id), getFeedTitle(feedKey));
      }
    } catch {
      if (reqId !== feedRequestToken) return;
      isFeedLoading = false;
      homeTracks = [];
      els.homeListHeader?.classList.add('hidden');
      els.homeTrackList.className = 'track-list';
      els.liveFeedStatus.textContent = `Could not load ${getFeedTitle(feedKey)} — check internet or upload MP3s`;
      els.homeTrackList.innerHTML = `
        <div class="empty-state">
          <svg viewBox="0 0 24 24"><path d="M12 9v4m0 4h.01M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>
          <h3>Unable to load ${escapeHtml(getFeedTitle(feedKey))}</h3>
          <p>Check your internet connection and retry, or click <strong>Import</strong> to play your own MP3 songs.</p>
        </div>`;
      showToast(`Couldn't load ${getFeedTitle(feedKey)}`);
    }
  }

  function getFeedTitle(key) {
    return (CATEGORY_META[key] && CATEGORY_META[key].title) || 'Songs';
  }

  function getFeedLabel(key, list) {
    const count = Array.isArray(list) ? list.length : 0;
    const isArchive = Array.isArray(list) && list.every((t) => t.source === 'archive');
    const src = isArchive ? 'Archive.org' : 'Audius';
    return `${count} ${getFeedTitle(key)} streaming via ${src}`;
  }

  async function executeSearch(query) {
    const reqId = ++searchRequestToken;
    const q = query.trim();
    searchQuery = q;
    els.searchClearBtn.classList.toggle('hidden', !q);

    if (searchSource === 'local') {
      const allLocal = [...localTracks, ...OFFLINE_TRACKS];
      searchResults = q
        ? allLocal.filter(
            (t) =>
              t.title.toLowerCase().includes(q.toLowerCase()) ||
              t.artist.toLowerCase().includes(q.toLowerCase()) ||
              t.album.toLowerCase().includes(q.toLowerCase()) ||
              t.genre.toLowerCase().includes(q.toLowerCase())
          )
        : allLocal;
      els.searchStatusText.textContent = `${searchResults.length} local/offline tracks`;
      renderSearchResults();
      return;
    }

    if (!q) {
      els.searchStatusText.textContent =
        searchSource === 'archive'
          ? 'Search songs on Internet Archive'
          : 'Search songs on Audius';
      searchResults = [];
      renderSearchResults();
      return;
    }

    isSearchLoading = true;
    els.searchStatusText.textContent = `Searching songs for "${q}"...`;
    renderSkeletons(els.searchResultsList, 5);

    try {
      let list = [];
      if (searchSource === 'archive') {
        list = await fetchArchiveSongs(q, 14, 'Archive');
      } else {
        try {
          list = await fetchAudiusSearch(q, 20);
        } catch {
          list = await fetchArchiveSongs(q, 14, 'Song');
        }
      }
      if (reqId !== searchRequestToken) return;
      registerTracks(list);
      searchResults = list;
      els.searchStatusText.textContent = `${list.length} songs found`;
    } catch {
      if (reqId !== searchRequestToken) return;
      searchResults = [];
      els.searchStatusText.textContent = 'No songs found — try another keyword or Archive.org tab';
      showToast('Search unavailable or no full tracks matched');
    } finally {
      if (reqId === searchRequestToken) {
        isSearchLoading = false;
        renderSearchResults();
      }
    }
  }

  /* =========================================
     Smooth Audio Visualizer (CORS-Safe)
     Never hooks MediaElementSource so external
     MP3/M4A streams never get silenced by CORS.
     ========================================= */
  /* =========================================
     Scoped Song Beat Glow & Mini EQ Visualizer
     Glows ONLY on the currently playing song
     card, row, queue card, and player artwork.
     ========================================= */
  function applyAppThemeUI() {
    document.body.classList.remove('theme-espresso', 'theme-ivory', 'theme-forest');
    if (appTheme !== 'espresso') {
      document.body.classList.add(`theme-${appTheme}`);
    }
    const labels = { espresso: 'Espresso', ivory: 'Ivory', forest: 'Forest' };
    if (els.themeCycleLabel) els.themeCycleLabel.textContent = labels[appTheme] || 'Espresso';
    // Shift base beat glow hue to match the chosen studio theme
    beatHue = appTheme === 'forest' ? 148 : appTheme === 'ivory' ? 16 : 32;
  }

  function applyLightsModeUI() {
    document.body.classList.remove('lights-on', 'lights-off');
    document.body.classList.add(lightsMode === 'on' ? 'lights-on' : 'lights-off');

    if (els.btnBeatLights) {
      els.btnBeatLights.classList.toggle('active', lightsMode === 'on');
      els.btnBeatLights.classList.toggle('mode-off', lightsMode === 'off');
      if (els.beatLightsLabel) {
        els.beatLightsLabel.textContent = lightsMode === 'on' ? 'Beat Glow' : 'Glow: Off';
      }
    }
  }

  function drawDockBeatStrip(t) {
    const canvas = els.dockBeatCanvas;
    if (!canvas || lightsMode === 'off') return;
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    if (!isPlaying) return;

    const bars = 20;
    const gap = 2.5;
    const barW = Math.max(2, (w - gap * (bars - 1)) / bars);

    for (let i = 0; i < bars; i++) {
      const norm = i / (bars - 1);
      const kick = Math.max(0, 1 - Math.abs(norm - 0.5) * 1.4) * beatEnergy;
      const w1 = Math.abs(Math.sin(t * 7.2 + i * 0.55));
      const level = Math.min(1, 0.22 + kick * 0.55 + w1 * 0.45);
      const barH = Math.max(2, level * h);
      const x = i * (barW + gap);
      const y = h - barH;
      const hue = (beatHue + norm * 75) % 360;

      ctx.fillStyle = `hsla(${hue}, 96%, 68%, 0.92)`;
      ctx.beginPath();
      if (ctx.roundRect) {
        ctx.roundRect(x, y, barW, barH, [1.5, 1.5, 0, 0]);
      } else {
        ctx.rect(x, y, barW, barH);
      }
      ctx.fill();
    }
  }

  function drawVisualizers(ts) {
    const t = (ts || performance.now()) / 1000;
    const accentRgb = getTrack(currentTrackId).accentRgb || '232, 168, 75';

    if (isPlaying && lightsMode === 'on') {
      const bpm = 118;
      const phase = ((t * bpm) / 60) % 1;
      const kick = Math.pow(Math.max(0, 1 - phase * 2.5), 2.1);
      const snarePhase = ((t * bpm) / 60 + 0.5) % 1;
      const snare = Math.pow(Math.max(0, 1 - snarePhase * 3.0), 2.2);
      beatEnergy = beatEnergy * 0.65 + kick * 0.35;
      beatMid = beatMid * 0.72 + (snare * 0.8 + kick * 0.3) * 0.28;
      // Gently breathe inside a refined warm/theme hue band (never cheap rainbow)
      const baseHue = appTheme === 'forest' ? 148 : appTheme === 'ivory' ? 16 : 32;
      beatHue = baseHue + Math.sin(t * 0.9) * 18;
    } else {
      beatEnergy = 0;
      beatMid = 0;
    }

    const rootStyle = document.documentElement.style;
    rootStyle.setProperty('--beat', beatEnergy.toFixed(3));
    rootStyle.setProperty('--beat-mid', beatMid.toFixed(3));
    rootStyle.setProperty('--beat-hue', beatHue.toFixed(1));

    drawDockBeatStrip(t);

    els.canvases.forEach(({ el, bars, gap }) => {
      if (!el) return;
      const ctx = el.getContext('2d');
      const w = el.width;
      const h = el.height;
      ctx.clearRect(0, 0, w, h);

      const barW = Math.max(2, (w - gap * (bars - 1)) / bars);

      for (let i = 0; i < bars; i++) {
        let level;
        if (isPlaying) {
          const waveA = Math.abs(Math.sin(t * 4.6 + i * 0.42));
          const waveB = Math.abs(Math.cos(t * 2.8 - i * 0.27));
          const centerWeight = 1 - Math.abs(i / (bars - 1) - 0.5) * 0.72;
          level = Math.max(0.14, (waveA * 0.62 + waveB * 0.38) * centerWeight);
        } else {
          level = 0.09 + 0.055 * Math.sin(t * 1.8 + i * 0.34);
        }

        const barH = Math.max(3, level * (h - 2));
        const x = i * (barW + gap);
        const y = h - barH;

        const grad = ctx.createLinearGradient(0, y, 0, h);
        grad.addColorStop(0, `rgba(255, 255, 255, ${isPlaying ? 0.92 : 0.3})`);
        grad.addColorStop(0.45, `rgba(${accentRgb}, ${isPlaying ? 0.95 : 0.4})`);
        grad.addColorStop(1, `rgba(${accentRgb}, ${isPlaying ? 0.3 : 0.1})`);

        ctx.fillStyle = grad;
        ctx.beginPath();
        if (ctx.roundRect) {
          ctx.roundRect(x, y, barW, barH, [barW / 2, barW / 2, 2, 2]);
        } else {
          ctx.rect(x, y, barW, barH);
        }
        ctx.fill();
      }
    });

    visRafId = requestAnimationFrame(drawVisualizers);
  }

  /* =========================================
     Track Loading & Playback Controls
     ========================================= */
  function applyTrackTheme(track) {
    document.documentElement.style.setProperty('--accent', track.accent || '#e8a84b');
    document.documentElement.style.setProperty('--accent-rgb', track.accentRgb || '232, 168, 75');
    document.documentElement.style.setProperty('--accent-2', track.accent2 || '#d95d39');
  }

  function loadTrackSource(track) {
    if (track.source === 'studio') {
      const synth = window.MelodyxSynth.synthesizeTrack(track.id);
      track.duration = synth.duration;
      audio.src = synth.url;
      return;
    }
    if (track.audioUrl) {
      audio.src = track.audioUrl;
    }
  }

  function updateMediaSession(track) {
    if (!('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: track.title,
        artist: track.artist,
        album: track.album,
        artwork: track.artwork ? [{ src: track.artwork, sizes: '512x512' }] : [],
      });
      navigator.mediaSession.setActionHandler('play', () => playCurrent());
      navigator.mediaSession.setActionHandler('pause', () => pauseCurrent());
      navigator.mediaSession.setActionHandler('previoustrack', () => playPrev());
      navigator.mediaSession.setActionHandler('nexttrack', () => playNext(true));
    } catch {
      // Ignore unsupported MediaSession
    }
  }

  function selectTrack(trackId, autoStart = true, newQueueIds = null, contextName = null) {
    const track = getTrack(trackId);
    if (!track) return;

    if (Array.isArray(newQueueIds) && newQueueIds.length) {
      queueIds = [...newQueueIds];
    } else if (!queueIds.includes(trackId)) {
      queueIds = [trackId, ...queueIds];
    }
    if (contextName) queueContext = contextName;

    const changed = currentTrackId !== track.id || !audio.src;
    currentTrackId = track.id;
    applyTrackTheme(track);

    if (changed) {
      loadTrackSource(track);
      resetProgressUI(track.duration);
    }

    updateMediaSession(track);
    renderTrackMeta();
    renderQueue();
    highlightActiveRows();

    if (autoStart) {
      playCurrent();
    } else {
      syncPlaybackUI();
    }
  }

  function playCurrent() {
    if (!audio.src) {
      loadTrackSource(getTrack(currentTrackId));
    }
    const p = audio.play();
    if (p && typeof p.then === 'function') {
      p.then(() => {
        isPlaying = true;
        syncPlaybackUI();
      }).catch((err) => {
        isPlaying = false;
        syncPlaybackUI();
        if (err && err.name !== 'AbortError') {
          showToast('Tap Play again or try another song');
        }
      });
    } else {
      isPlaying = true;
      syncPlaybackUI();
    }
  }

  function pauseCurrent() {
    audio.pause();
    isPlaying = false;
    syncPlaybackUI();
  }

  function togglePlayPause() {
    if (isPlaying) pauseCurrent();
    else playCurrent();
  }

  function getNextTrackId(isManual = false) {
    if (!queueIds.length) return null;
    if (queueIds.length === 1) return repeatMode === 'off' && !isManual ? null : queueIds[0];

    if (shuffle) {
      shuffleBag = shuffleBag.filter((id) => queueIds.includes(id) && id !== currentTrackId);
      if (!shuffleBag.length) {
        shuffleBag = queueIds.filter((id) => id !== currentTrackId);
        for (let i = shuffleBag.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [shuffleBag[i], shuffleBag[j]] = [shuffleBag[j], shuffleBag[i]];
        }
      }
      return shuffleBag.shift() || queueIds[0];
    }

    const idx = queueIds.indexOf(currentTrackId);
    const nextIdx = idx + 1;
    if (nextIdx < queueIds.length) return queueIds[nextIdx];
    if (repeatMode === 'all' || isManual) return queueIds[0];
    return null;
  }

  function playNext(isManual = false) {
    const nextId = getNextTrackId(isManual);
    if (!nextId) {
      pauseCurrent();
      audio.currentTime = 0;
      updateProgressUI(0, audio.duration || getTrack(currentTrackId).duration);
      return;
    }
    if (nextId === currentTrackId) {
      audio.currentTime = 0;
      playCurrent();
      return;
    }
    selectTrack(nextId, true);
  }

  function playPrev() {
    if (audio.currentTime > 3) {
      audio.currentTime = 0;
      return;
    }
    if (!queueIds.length) return;
    const idx = queueIds.indexOf(currentTrackId);
    const prevIdx = idx <= 0 ? queueIds.length - 1 : idx - 1;
    selectTrack(queueIds[prevIdx], true);
  }

  /* =========================================
     UI Sync Functions
     ========================================= */
  function setArtworkImg(imgEl, track) {
    if (!imgEl || !track) return;
    const fb = track.fallbackArtwork || createFallbackArtwork(track.title, track.accent);
    imgEl.onerror = () => {
      imgEl.onerror = null;
      imgEl.src = fb;
    };
    imgEl.src = track.artwork;
  }

  function renderTrackMeta() {
    const t = getTrack(currentTrackId);
    const isFav = favorites.has(t.id);
    const dur = formatTime(audio.duration || t.duration);

    setArtworkImg(els.heroArt, t);
    els.heroArt.alt = `${t.title} cover art`;
    els.heroTitle.textContent = t.title;
    els.heroArtist.textContent = t.artist;
    els.heroAlbum.textContent = t.album;
    els.heroGenre.textContent =
      t.source === 'audius' || t.source === 'archive' ? 'Song' : t.genre;
    els.heroDuration.textContent = dur;

    setArtworkImg(els.playerArt, t);
    els.playerTitle.textContent = t.title;
    els.playerArtist.textContent = t.artist;
    els.totalDuration.textContent = dur;

    setArtworkImg(els.qNowArt, t);
    els.qNowTitle.textContent = t.title;
    els.qNowArtist.textContent = t.artist;
    els.queueContextLabel.textContent = queueContext;

    setArtworkImg(els.sheetArt, t);
    els.sheetTitle.textContent = t.title;
    els.sheetArtist.textContent = t.artist;
    els.sheetAlbum.textContent = t.album;
    els.sheetTotalDuration.textContent = dur;

    document.title = isPlaying ? `${t.title} • ${t.artist} — MELODYX` : 'MELODYX — Modern Music Player';
    [els.heroFavBtn, els.playerFavBtn, els.sheetFavBtn].forEach((btn) => {
      btn?.classList.toggle('liked', isFav);
    });
  }

  function syncPlaybackUI() {
    document.body.classList.toggle('is-playing', isPlaying);
    els.heroStatusText.textContent = isPlaying ? 'NOW PLAYING' : 'READY';
    els.heroPlayText.textContent = isPlaying ? 'Pause' : 'Play Now';

    [els.heroPlayBtn, els.btnPlayPause, els.sheetPlayPause].forEach((btn) => {
      if (!btn) return;
      btn.querySelector('.icon-play')?.classList.toggle('hidden', isPlaying);
      btn.querySelector('.icon-pause')?.classList.toggle('hidden', !isPlaying);
    });

    [els.btnShuffle, els.sheetShuffle].forEach((btn) => btn?.classList.toggle('active', shuffle));
    [els.btnRepeat, els.sheetRepeat].forEach((btn) => {
      if (!btn) return;
      btn.classList.toggle('active', repeatMode !== 'off');
      btn.classList.toggle('repeat-one', repeatMode === 'one');
      btn.title = repeatMode === 'off' ? 'Repeat Off (R)' : repeatMode === 'all' ? 'Repeat All (R)' : 'Repeat One (R)';
    });

    els.heroAutoplayToggle.checked = autoplay;
    els.queueAutoplayToggle.checked = autoplay;
    els.sheetAutoplay.checked = autoplay;
    els.btnAutoplay.classList.toggle('active', autoplay);

    els.heroArtWrap.classList.toggle('vinyl-mode', vinylMode);
    els.heroVinylToggle.classList.toggle('active', vinylMode);

    const t = getTrack(currentTrackId);
    document.title = isPlaying ? `${t.title} • ${t.artist} — MELODYX` : 'MELODYX — Modern Music Player';
    highlightActiveRows();
  }

  function highlightActiveRows() {
    document.querySelectorAll('.track-row, .song-card').forEach((el) => {
      const isActive = el.dataset.trackId === currentTrackId;
      el.classList.toggle('active', isActive);
      el.classList.toggle('playing', isActive && isPlaying);
    });
    document.querySelectorAll('.queue-item').forEach((item) => {
      item.classList.toggle('active', item.dataset.trackId === currentTrackId);
    });
  }

  function resetProgressUI(duration) {
    updateProgressUI(0, duration || 0);
  }

  function updateProgressUI(current, total) {
    const pct = total > 0 ? Math.max(0, Math.min(100, (current / total) * 100)) : 0;
    const fc = formatTime(current);
    const ft = formatTime(total);

    els.progressFill.style.width = `${pct}%`;
    els.progressThumb.style.left = `${pct}%`;
    els.progressTrack.setAttribute('aria-valuenow', String(Math.round(pct)));
    els.currentTime.textContent = fc;
    els.totalDuration.textContent = ft;

    els.sheetProgressFill.style.width = `${pct}%`;
    els.sheetProgressThumb.style.left = `${pct}%`;
    els.sheetCurrentTime.textContent = fc;
    els.sheetTotalDuration.textContent = ft;

    els.mobileMiniProgressFill.style.width = `${pct}%`;
  }

  function applyVolumeUI() {
    const effective = isMuted ? 0 : volume;
    audio.volume = effective;
    audio.muted = isMuted;
    const pct = Math.round(effective * 100);

    els.volumeFill.style.width = `${pct}%`;
    els.volumeThumb.style.left = `${pct}%`;
    els.volumeTooltip.textContent = `${pct}%`;
    els.volumeTrack.setAttribute('aria-valuenow', String(pct));

    els.sheetVolumeFill.style.width = `${pct}%`;
    els.sheetVolumeThumb.style.left = `${pct}%`;

    [els.btnMute, els.sheetMute].forEach((btn) => {
      if (!btn) return;
      const hi = btn.querySelector('.vol-high');
      const lo = btn.querySelector('.vol-low');
      const mu = btn.querySelector('.vol-mute');
      if (effective === 0) {
        hi?.classList.add('hidden');
        lo?.classList.add('hidden');
        mu?.classList.remove('hidden');
      } else if (effective < 0.5) {
        hi?.classList.add('hidden');
        lo ? lo.classList.remove('hidden') : hi?.classList.remove('hidden');
        mu?.classList.add('hidden');
      } else {
        hi?.classList.remove('hidden');
        lo?.classList.add('hidden');
        mu?.classList.add('hidden');
      }
    });
  }

  /* =========================================
     Rendering
     ========================================= */
  function renderSkeletons(container, count = 5, asGrid = false) {
    if (asGrid) {
      container.className = 'skeleton-card-grid';
      container.innerHTML = '<div class="skeleton-card"></div>'.repeat(count);
      return;
    }
    container.className = 'track-list';
    container.innerHTML = `<div class="loading-shimmer">${'<div class="skeleton-row"></div>'.repeat(count)}</div>`;
  }

  function updateGreeting() {
    if (!els.homeGreeting) return;
    const h = new Date().getHours();
    let msg = 'Good Evening';
    if (h >= 5 && h < 12) msg = 'Good Morning';
    else if (h >= 12 && h < 17) msg = 'Good Afternoon';
    else if (h >= 17 && h < 22) msg = 'Good Evening';
    else msg = 'Late Night Vibes';
    els.homeGreeting.textContent = msg;
  }

  function imgFallbackAttr(track) {
    const fb = track.fallbackArtwork || createFallbackArtwork(track.title, track.accent);
    return `onerror="this.onerror=null;this.src='${fb.replace(/'/g, '%27')}';"`;
  }

  function buildSongCardHtml(track, contextKey) {
    const isActive = track.id === currentTrackId;
    const isFav = favorites.has(track.id);
    return `
      <div class="song-card ${isActive ? 'active' : ''} ${isActive && isPlaying ? 'playing' : ''}" data-track-id="${track.id}" data-context="${escapeHtml(contextKey)}">
        <div class="sc-art-wrap">
          <img src="${track.artwork}" alt="${escapeHtml(track.title)}" loading="lazy" decoding="async" ${imgFallbackAttr(track)} />
          <div class="sc-top-actions">
            <button class="sc-mini-btn ${isFav ? 'liked' : ''}" data-fav-track="${track.id}" title="${isFav ? 'Remove from favorites' : 'Favorite'}" aria-label="Favorite">
              <svg viewBox="0 0 24 24"><path d="M12 21s-7.2-4.6-9.5-9A5.4 5.4 0 0 1 12 6.2 5.4 5.4 0 0 1 21.5 12c-2.3 4.4-9.5 9-9.5 9z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>
            </button>
            <button class="sc-mini-btn" data-add-pl-track="${track.id}" title="Add to playlist" aria-label="Add to playlist">
              <svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>
            </button>
          </div>
          <span class="sc-dur-pill">${formatTime(track.duration)}</span>
          <button class="sc-play-btn" aria-label="Play ${escapeHtml(track.title)}">
            <svg viewBox="0 0 24 24" class="icon-play"><polygon points="6,4 20,12 6,20" fill="currentColor"/></svg>
            <svg viewBox="0 0 24 24" class="icon-pause"><rect x="6" y="4" width="4.5" height="16" rx="1.2" fill="currentColor"/><rect x="13.5" y="4" width="4.5" height="16" rx="1.2" fill="currentColor"/></svg>
          </button>
        </div>
        <div class="sc-meta">
          <div class="sc-title">${escapeHtml(track.title)}</div>
          <div class="sc-artist">${escapeHtml(track.artist)}</div>
        </div>
      </div>`;
  }

  function createPlaylistCoverHtml(pl, cls = 'pl-card-cover') {
    const plTracks = pl.trackIds.map((id) => trackMap.get(id)).filter(Boolean);
    if (!plTracks.length) {
      return `<div class="${cls}"><div class="empty-cover-icon">
        <svg viewBox="0 0 24 24" width="38" height="38"><path d="M9 18V5l12-2v13" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><circle cx="6" cy="18" r="3" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="18" cy="16" r="3" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>
      </div></div>`;
    }
    if (plTracks.length < 4) {
      return `<div class="${cls} single"><img src="${plTracks[0].artwork}" alt="${escapeHtml(pl.name)}" loading="lazy" decoding="async" ${imgFallbackAttr(plTracks[0])}/></div>`;
    }
    const imgs = plTracks.slice(0, 4).map((t) => `<img src="${t.artwork}" alt="" loading="lazy" decoding="async" ${imgFallbackAttr(t)}/>`).join('');
    return `<div class="${cls}">${imgs}</div>`;
  }

  function renderSidebarPlaylists() {
    els.sidebarFavCount.textContent = String(favorites.size);
    if (els.homeFavSummary) {
      els.homeFavSummary.textContent = `${favorites.size} liked ${favorites.size === 1 ? 'song' : 'songs'}`;
    }
    els.sidebarPlaylists.innerHTML = playlists
      .map(
        (pl) => `
      <button class="sidebar-pl-btn ${activeView === 'playlist-detail' && activePlaylistId === pl.id ? 'active' : ''}" data-open-playlist="${pl.id}">
        <span class="pl-dot" style="background:${pl.color || 'var(--accent)'}"></span>
        <span class="pl-name">${escapeHtml(pl.name)}</span>
        <span class="pl-count">${pl.trackIds.length}</span>
      </button>`
      )
      .join('');
  }

  function renderPlaylistsGrid(container, list) {
    container.innerHTML = list
      .map(
        (pl) => `
      <div class="pl-card" data-open-playlist="${pl.id}">
        <div class="pl-cover-wrap">
          ${createPlaylistCoverHtml(pl, 'pl-card-cover')}
          <button class="pl-card-play" data-play-playlist="${pl.id}" title="Play ${escapeHtml(pl.name)}" aria-label="Play ${escapeHtml(pl.name)}">
            <svg viewBox="0 0 24 24"><polygon points="6,4 20,12 6,20" fill="currentColor"/></svg>
          </button>
        </div>
        <div class="pl-card-info">
          <strong>${escapeHtml(pl.name)}</strong>
          <span>${pl.trackIds.length} ${pl.trackIds.length === 1 ? 'song' : 'songs'}</span>
        </div>
      </div>`
      )
      .join('');
  }

  function buildTrackRowHtml(track, index, contextKey, options = {}) {
    const isActive = track.id === currentTrackId;
    const isFav = favorites.has(track.id);
    const removeBtn = options.removableFromPlaylist
      ? `<button class="row-icon-btn remove-btn" data-remove-from-pl="${track.id}" title="Remove from playlist" aria-label="Remove from playlist">
          <svg viewBox="0 0 24 24"><path d="M18 6L6 18M6 6l12 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
        </button>`
      : '';

    return `
      <div class="track-row ${isActive ? 'active' : ''} ${isActive && isPlaying ? 'playing' : ''}" data-track-id="${track.id}" data-context="${escapeHtml(contextKey)}">
        <div class="t-idx">
          <span class="idx-num">${index + 1}</span>
          <svg viewBox="0 0 24 24" class="idx-play-icon"><polygon points="6,4 20,12 6,20" fill="currentColor"/></svg>
          <div class="t-eq"><span></span><span></span><span></span></div>
        </div>
        <div class="t-main">
          <img class="t-art" src="${track.artwork}" alt="${escapeHtml(track.title)}" loading="lazy" decoding="async" ${imgFallbackAttr(track)} />
          <div class="t-meta">
            <div class="t-title">${escapeHtml(track.title)}${sourceBadgeHtml(track.source)}</div>
            <div class="t-artist">${escapeHtml(track.artist)}</div>
          </div>
        </div>
        <div class="t-album">${escapeHtml(track.album)}</div>
        <div class="t-genre-pill">${escapeHtml(track.genre)}</div>
        <div class="t-dur">${formatTime(track.duration)}</div>
        <div class="t-actions">
          <button class="row-icon-btn ${isFav ? 'liked' : ''}" data-fav-track="${track.id}" title="${isFav ? 'Remove from favorites' : 'Add to favorites'}" aria-label="Favorite">
            <svg viewBox="0 0 24 24"><path d="M12 21s-7.2-4.6-9.5-9A5.4 5.4 0 0 1 12 6.2 5.4 5.4 0 0 1 21.5 12c-2.3 4.4-9.5 9-9.5 9z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>
          </button>
          <button class="row-icon-btn" data-add-pl-track="${track.id}" title="Add to playlist" aria-label="Add to playlist">
            <svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
          </button>
          ${removeBtn}
        </div>
      </div>`;
  }

  function renderHomeTracks() {
    if (isFeedLoading) return;
    const isGrid = homeLayoutMode === 'grid';
    els.btnViewGrid?.classList.toggle('active', isGrid);
    els.btnViewList?.classList.toggle('active', !isGrid);
    els.homeListHeader?.classList.toggle('hidden', isGrid);
    if (els.homeSongsHeading) {
      els.homeSongsHeading.textContent =
        {
          trending: 'Trending Picks',
          telugu: 'Telugu Songs',
          hindi: 'Hindi Songs',
          pop: 'Pop Picks',
          lofi: 'Lo-Fi & Chill',
          offline: 'Your Library',
        }[homeFeed] || 'Songs';
    }

    if (isGrid) {
      els.homeTrackList.className = 'songs-card-grid';
      els.homeTrackList.innerHTML = homeTracks
        .map((t) => buildSongCardHtml(t, getFeedTitle(homeFeed)))
        .join('');
    } else {
      els.homeTrackList.className = 'track-list';
      els.homeTrackList.innerHTML = homeTracks
        .map((t, i) => buildTrackRowHtml(t, i, getFeedTitle(homeFeed)))
        .join('');
    }
    bindTrackRowEvents(els.homeTrackList, homeTracks.map((t) => t.id));
  }

  function renderHome() {
    updateGreeting();
    renderPlaylistsGrid(els.homePlaylistsGrid, playlists.slice(0, 4));
  }

  function renderQuickSearchChips() {
    const suggestions =
      searchSource === 'audius'
        ? ['telugu', 'hindi', 'vocals', 'pop', 'lofi', 'acoustic']
        : searchSource === 'archive'
        ? ['telugu songs', 'hindi songs', 'lofi music', 'acoustic guitar', 'indie pop']
        : [];
    els.searchGenreChips.innerHTML = suggestions
      .map((s) => `<button class="chip" data-quick-search="${escapeHtml(s)}">${escapeHtml(s)}</button>`)
      .join('');
  }

  function renderSearchResults() {
    renderQuickSearchChips();
    if (isSearchLoading) return;

    if (!searchResults.length) {
      els.searchListHeader.classList.add('hidden');
      const hint = searchQuery.trim()
        ? 'No songs matched your search. Try another artist or song title.'
        : 'Type any song or artist name above (or tap a suggestion pill) to stream real songs instantly!';
      els.searchResultsList.innerHTML = `
        <div class="empty-state">
          <svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M20 20l-3.5-3.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
          <h3>${searchQuery.trim() ? 'No matches found' : 'Search Any Real Song'}</h3>
          <p>${hint}</p>
        </div>`;
      return;
    }

    els.searchListHeader.classList.remove('hidden');
    els.searchResultsList.innerHTML = searchResults
      .map((t, i) => buildTrackRowHtml(t, i, `Search: ${searchQuery || searchSource}`))
      .join('');
    bindTrackRowEvents(els.searchResultsList, searchResults.map((t) => t.id));
  }

  function renderFavorites() {
    const favTracks = [...favorites].map((id) => trackMap.get(id)).filter(Boolean);
    els.favCountText.textContent = `${favTracks.length} liked ${favTracks.length === 1 ? 'song' : 'songs'}`;
    if (!favTracks.length) {
      els.favTrackList.innerHTML = `
        <div class="empty-state">
          <svg viewBox="0 0 24 24"><path d="M12 21s-7.2-4.6-9.5-9A5.4 5.4 0 0 1 12 6.2 5.4 5.4 0 0 1 21.5 12c-2.3 4.4-9.5 9-9.5 9z" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>
          <h3>No favorites yet</h3>
          <p>Tap the heart icon on any song to build your favorite collection.</p>
        </div>`;
      return;
    }
    els.favTrackList.innerHTML = favTracks
      .map((t, i) => buildTrackRowHtml(t, i, 'Favorites'))
      .join('');
    bindTrackRowEvents(els.favTrackList, favTracks.map((t) => t.id));
  }

  function renderPlaylistsView() {
    renderPlaylistsGrid(els.allPlaylistsGrid, playlists);
  }

  function renderPlaylistDetail() {
    const pl = playlists.find((p) => p.id === activePlaylistId);
    if (!pl) {
      switchView('playlists');
      return;
    }
    const plTracks = pl.trackIds.map((id) => trackMap.get(id)).filter(Boolean);
    const totalSec = plTracks.reduce((sum, t) => sum + (t.duration || 0), 0);

    els.plDetailCover.outerHTML = createPlaylistCoverHtml(pl, 'pl-banner-art').replace(
      '<div class="pl-banner-art',
      '<div id="plDetailCover" class="pl-banner-art'
    );
    els.plDetailCover = $('plDetailCover');
    els.plDetailTitle.textContent = pl.name;
    els.plDetailDesc.textContent = pl.description || 'Custom MELODYX playlist';
    els.plDetailMeta.textContent = `${plTracks.length} ${plTracks.length === 1 ? 'song' : 'songs'} • ${formatTime(totalSec)}`;
    els.plDetailDelete.classList.toggle('hidden', !!pl.isDefault && playlists.length <= 1);

    if (!plTracks.length) {
      els.plDetailTrackList.innerHTML = `
        <div class="empty-state">
          <svg viewBox="0 0 24 24"><path d="M9 18V5l12-2v13" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="6" cy="18" r="3" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="18" cy="16" r="3" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>
          <h3>This playlist is empty</h3>
          <p>Click "Add Songs" above or the + icon next to any song.</p>
        </div>`;
      return;
    }

    els.plDetailTrackList.innerHTML = plTracks
      .map((t, i) => buildTrackRowHtml(t, i, pl.name, { removableFromPlaylist: true }))
      .join('');
    bindTrackRowEvents(els.plDetailTrackList, plTracks.map((t) => t.id), pl.id);
  }

  function renderQueue() {
    els.queueContextLabel.textContent = queueContext;
    const items = queueIds.map((id) => trackMap.get(id)).filter(Boolean);
    els.queueList.innerHTML = items
      .map(
        (t) => `
      <div class="queue-item ${t.id === currentTrackId ? 'active' : ''}" data-track-id="${t.id}">
        <img src="${t.artwork}" alt="" loading="lazy" decoding="async" ${imgFallbackAttr(t)} />
        <div class="queue-item-meta">
          <strong>${escapeHtml(t.title)}</strong>
          <span>${escapeHtml(t.artist)}</span>
        </div>
        <span class="queue-item-dur">${formatTime(t.duration)}</span>
      </div>`
      )
      .join('');

    els.queueList.querySelectorAll('.queue-item').forEach((item) => {
      item.addEventListener('click', () => {
        const id = item.dataset.trackId;
        if (id === currentTrackId) togglePlayPause();
        else selectTrack(id, true);
      });
    });
  }

  function bindTrackRowEvents(container, listIds, playlistIdContext = null) {
    container.querySelectorAll('.track-row, .song-card').forEach((row) => {
      row.addEventListener('click', (e) => {
        if (e.target.closest('[data-fav-track], [data-add-pl-track], [data-remove-from-pl]')) return;
        const id = row.dataset.trackId;
        const ctx = row.dataset.context || 'Queue';
        if (id === currentTrackId) togglePlayPause();
        else selectTrack(id, true, listIds, ctx);
      });
    });

    container.querySelectorAll('[data-fav-track]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        toggleFavorite(btn.dataset.favTrack);
      });
    });

    container.querySelectorAll('[data-add-pl-track]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        openAddToPlaylistModal(btn.dataset.addPlTrack);
      });
    });

    container.querySelectorAll('[data-remove-from-pl]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (!playlistIdContext) return;
        const pl = playlists.find((p) => p.id === playlistIdContext);
        if (!pl) return;
        pl.trackIds = pl.trackIds.filter((id) => id !== btn.dataset.removeFromPl);
        saveState();
        renderAll();
        showToast(`Removed from ${pl.name}`);
      });
    });
  }

  function renderAll() {
    renderSidebarPlaylists();
    renderTrackMeta();
    renderQueue();
    if (activeView === 'home') renderHome();
    if (activeView === 'category') {
      updateCategoryBanner(homeFeed);
      renderHomeTracks();
    }
    if (activeView === 'search') renderSearchResults();
    if (activeView === 'favorites') renderFavorites();
    if (activeView === 'playlists') renderPlaylistsView();
    if (activeView === 'playlist-detail') renderPlaylistDetail();
    syncPlaybackUI();
  }

  /* =========================================
     Navigation
     ========================================= */
  function switchView(viewName, playlistId = null) {
    activeView = viewName;
    if (playlistId) activePlaylistId = playlistId;

    document.querySelectorAll('.view').forEach((v) => {
      v.classList.toggle('active', v.dataset.view === viewName);
    });
    document.querySelectorAll('[data-nav]').forEach((el) => {
      const target = el.dataset.nav;
      el.classList.toggle('active', target === viewName || (viewName === 'playlist-detail' && target === 'playlists'));
    });

    closeMobileSidebar();
    renderAll();
    if (viewName === 'search') setTimeout(() => els.searchInput?.focus(), 120);
  }

  function closeMobileSidebar() {
    els.sidebar.classList.remove('open');
    els.sidebarOverlay.classList.remove('open');
  }

  /* =========================================
     Favorites & Playlists
     ========================================= */
  function toggleFavorite(trackId) {
    const track = getTrack(trackId);
    if (favorites.has(trackId)) {
      favorites.delete(trackId);
      showToast(`Removed "${track.title}" from Favorites`);
    } else {
      favorites.add(trackId);
      showToast(`Added "${track.title}" to Favorites ♥`);
    }
    saveState();
    renderAll();
  }

  function openPlaylistModal(pl = null) {
    editingPlaylistId = pl ? pl.id : null;
    els.playlistModalTitle.textContent = pl ? 'Edit Playlist' : 'Create Playlist';
    els.playlistNameInput.value = pl ? pl.name : '';
    els.playlistDescInput.value = pl ? pl.description || '' : '';
    els.playlistModal.classList.add('open');
    setTimeout(() => els.playlistNameInput.focus(), 80);
  }

  function savePlaylistFromModal() {
    const name = els.playlistNameInput.value.trim();
    const desc = els.playlistDescInput.value.trim();
    if (!name) {
      els.playlistNameInput.focus();
      showToast('Please enter a playlist name');
      return;
    }

    if (editingPlaylistId) {
      const pl = playlists.find((p) => p.id === editingPlaylistId);
      if (pl) {
        pl.name = name;
        pl.description = desc;
        showToast(`Updated "${name}"`);
      }
    } else {
      const palette = ACCENT_PALETTE[playlists.length % ACCENT_PALETTE.length];
      const newPl = {
        id: `pl-${Date.now()}`,
        name,
        description: desc || 'Created in MELODYX',
        color: palette.accent,
        trackIds: targetTrackForPlaylist ? [targetTrackForPlaylist] : [],
        isDefault: false,
      };
      playlists.unshift(newPl);
      activePlaylistId = newPl.id;
      showToast(`Created playlist "${name}"`);
    }

    saveState();
    els.playlistModal.classList.remove('open');
    if (targetTrackForPlaylist && !editingPlaylistId) {
      targetTrackForPlaylist = null;
      els.addToPlaylistModal.classList.remove('open');
    }
    renderAll();
  }

  function openAddToPlaylistModal(trackId) {
    targetTrackForPlaylist = trackId;
    const track = getTrack(trackId);
    els.addToPlTrackName.textContent = `${track.title} — ${track.artist}`;
    renderAddToPlList();
    els.addToPlaylistModal.classList.add('open');
  }

  function renderAddToPlList() {
    els.addToPlList.innerHTML = playlists
      .map((pl) => {
        const has = pl.trackIds.includes(targetTrackForPlaylist);
        return `
        <button class="modal-list-item ${has ? 'checked' : ''}" data-toggle-pl="${pl.id}">
          <div class="mli-left">
            <span class="pl-dot" style="background:${pl.color || 'var(--accent)'};width:12px;height:12px"></span>
            <div>
              <strong>${escapeHtml(pl.name)}</strong>
              <small>${pl.trackIds.length} songs</small>
            </div>
          </div>
          <span class="check-badge">
            <svg viewBox="0 0 24 24" width="13" height="13"><path d="M5 12l5 5 9-10" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>
          </span>
        </button>`;
      })
      .join('');

    els.addToPlList.querySelectorAll('[data-toggle-pl]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pl = playlists.find((p) => p.id === btn.dataset.togglePl);
        if (!pl) return;
        const idx = pl.trackIds.indexOf(targetTrackForPlaylist);
        if (idx >= 0) {
          pl.trackIds.splice(idx, 1);
          showToast(`Removed from "${pl.name}"`);
        } else {
          pl.trackIds.push(targetTrackForPlaylist);
          showToast(`Added to "${pl.name}"`);
        }
        saveState();
        renderAddToPlList();
        renderAll();
      });
    });
  }

  function openAddSongsModal() {
    const pl = playlists.find((p) => p.id === activePlaylistId);
    if (!pl) return;
    const pool = [...homeTracks, ...localTracks, ...OFFLINE_TRACKS];
    const seen = new Set();
    const uniquePool = pool.filter((t) => (seen.has(t.id) ? false : seen.add(t.id)));

    const renderList = () => {
      els.addSongsList.innerHTML = uniquePool
        .map((t) => {
          const has = pl.trackIds.includes(t.id);
          return `
          <button class="modal-list-item ${has ? 'checked' : ''}" data-toggle-song="${t.id}">
            <div class="mli-left">
              <img src="${t.artwork}" alt="" />
              <div>
                <strong>${escapeHtml(t.title)}</strong>
                <small>${escapeHtml(t.artist)}</small>
              </div>
            </div>
            <span class="check-badge">
              <svg viewBox="0 0 24 24" width="13" height="13"><path d="M5 12l5 5 9-10" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>
            </span>
          </button>`;
        })
        .join('');

      els.addSongsList.querySelectorAll('[data-toggle-song]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const tid = btn.dataset.toggleSong;
          const idx = pl.trackIds.indexOf(tid);
          if (idx >= 0) pl.trackIds.splice(idx, 1);
          else pl.trackIds.push(tid);
          saveState();
          renderList();
          renderAll();
        });
      });
    };

    renderList();
    els.addSongsModal.classList.add('open');
  }

  /* =========================================
     Local Audio File Upload / Drag & Drop
     ========================================= */
  function parseFileName(fileName) {
    const clean = fileName.replace(/\.[^/.]+$/, '').replace(/_/g, ' ').trim();
    const parts = clean.split(/\s*-\s*/);
    if (parts.length >= 2) {
      return { artist: parts[0].trim(), title: parts.slice(1).join(' - ').trim() };
    }
    return { artist: 'Local Artist', title: clean };
  }

  function handleAudioFiles(fileList) {
    const files = [...fileList].filter(
      (f) => f.type.startsWith('audio/') || /\.(mp3|wav|ogg|m4a|flac|aac|webm)$/i.test(f.name)
    );
    if (!files.length) {
      showToast('No supported audio files found');
      return;
    }

    let firstAddedId = null;
    files.forEach((file) => {
      const { artist, title } = parseFileName(file.name);
      const pal = hashColor(file.name);
      const id = `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const url = URL.createObjectURL(file);

      const newTrack = {
        id,
        title,
        artist,
        album: 'Local Library',
        genre: 'Uploaded',
        artwork: createFallbackArtwork(title, pal.accent),
        accent: pal.accent,
        accentRgb: pal.rgb,
        accent2: pal.accent2,
        duration: 0,
        source: 'local',
        audioUrl: url,
      };

      const probe = new Audio();
      probe.src = url;
      probe.addEventListener('loadedmetadata', () => {
        if (Number.isFinite(probe.duration)) {
          newTrack.duration = probe.duration;
          renderAll();
        }
      });

      trackMap.set(id, newTrack);
      localTracks.unshift(newTrack);
      queueIds.unshift(id);
      if (!firstAddedId) firstAddedId = id;
    });

    feedCache.delete('offline');
    if (homeFeed === 'offline') homeTracks = [...localTracks, ...OFFLINE_TRACKS];
    showToast(`Added ${files.length} local ${files.length === 1 ? 'song' : 'songs'} to MELODYX`);
    if (firstAddedId) {
      selectTrack(firstAddedId, true, [...localTracks, ...OFFLINE_TRACKS].map((t) => t.id), 'Local Library');
    }
    renderAll();
  }

  /* =========================================
     Custom Sliders (Seek & Volume)
     ========================================= */
  function setupSlider(trackEl, onChange, onDragState, onHover) {
    const getRatio = (clientX) => {
      const rect = trackEl.getBoundingClientRect();
      return Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    };

    trackEl.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      trackEl.setPointerCapture?.(e.pointerId);
      trackEl.classList.add('dragging');
      onDragState?.(true);
      onChange(getRatio(e.clientX));

      const onMove = (ev) => {
        const r = getRatio(ev.clientX);
        onChange(r);
        onHover?.(r);
      };
      const onUp = () => {
        trackEl.classList.remove('dragging');
        onDragState?.(false);
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    });

    if (onHover) {
      trackEl.addEventListener('pointermove', (e) => onHover(getRatio(e.clientX)));
    }
  }

  /* =========================================
     Event Binding
     ========================================= */
  function bindEvents() {
    audio.addEventListener('loadedmetadata', () => {
      const track = getTrack(currentTrackId);
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        track.duration = audio.duration;
      }
      renderTrackMeta();
      updateProgressUI(audio.currentTime, audio.duration || track.duration);
    });

    audio.addEventListener('timeupdate', () => {
      if (isDraggingSeek) return;
      updateProgressUI(audio.currentTime, audio.duration || getTrack(currentTrackId).duration);
    });

    audio.addEventListener('ended', () => {
      if (repeatMode === 'one') {
        audio.currentTime = 0;
        playCurrent();
        return;
      }
      if (autoplay || repeatMode === 'all') {
        playNext(false);
      } else {
        isPlaying = false;
        audio.currentTime = 0;
        updateProgressUI(0, audio.duration || getTrack(currentTrackId).duration);
        syncPlaybackUI();
      }
    });

    audio.addEventListener('play', () => {
      isPlaying = true;
      syncPlaybackUI();
    });

    audio.addEventListener('pause', () => {
      isPlaying = false;
      syncPlaybackUI();
    });

    audio.addEventListener('error', () => {
      const track = getTrack(currentTrackId);
      if (isPlaying && track && (track.source === 'audius' || track.source === 'archive')) {
        showToast(`Stream failed for "${track.title}" — skipping`);
        setTimeout(() => playNext(false), 600);
      }
    });

    // Global delegated clicks
    document.addEventListener('click', (e) => {
      const navEl = e.target.closest('[data-nav]');
      if (navEl) {
        e.preventDefault();
        switchView(navEl.dataset.nav);
        return;
      }

      const openCatEl = e.target.closest('[data-open-category]');
      if (openCatEl) {
        openCategory(openCatEl.dataset.openCategory);
        return;
      }

      const feedChip = e.target.closest('[data-feed]');
      if (feedChip) {
        openCategory(feedChip.dataset.feed);
        return;
      }

      const srcChip = e.target.closest('[data-source]');
      if (srcChip) {
        searchSource = srcChip.dataset.source;
        document.querySelectorAll('[data-source]').forEach((b) =>
          b.classList.toggle('active', b.dataset.source === searchSource)
        );
        executeSearch(els.searchInput.value);
        return;
      }

      const quickChip = e.target.closest('[data-quick-search]');
      if (quickChip) {
        const q = quickChip.dataset.quickSearch;
        els.searchInput.value = q;
        els.topbarSearchInput.value = q;
        executeSearch(q);
        return;
      }

      const playPlBtn = e.target.closest('[data-play-playlist]');
      if (playPlBtn) {
        e.stopPropagation();
        const pl = playlists.find((p) => p.id === playPlBtn.dataset.playPlaylist);
        if (pl && pl.trackIds.length) {
          selectTrack(pl.trackIds[0], true, pl.trackIds, pl.name);
        } else {
          showToast('Add a song to this playlist first');
        }
        return;
      }

      const openPlEl = e.target.closest('[data-open-playlist]');
      if (openPlEl) {
        switchView('playlist-detail', openPlEl.dataset.openPlaylist);
      }
    });

    // Mobile Sidebar
    $('mobileMenuBtn').addEventListener('click', () => {
      els.sidebar.classList.add('open');
      els.sidebarOverlay.classList.add('open');
    });
    $('sidebarCloseBtn').addEventListener('click', closeMobileSidebar);
    els.sidebarOverlay.addEventListener('click', closeMobileSidebar);

    // Search Inputs
    let searchTimer = null;
    els.topbarSearchInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        const q = e.target.value;
        els.searchInput.value = q;
        switchView('search');
        executeSearch(q);
      }
    });
    els.topbarSearchInput.addEventListener('input', (e) => {
      searchQuery = e.target.value;
      els.searchInput.value = searchQuery;
    });

    els.searchInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        clearTimeout(searchTimer);
        executeSearch(els.searchInput.value);
      }
    });
    els.searchInput.addEventListener('input', (e) => {
      const val = e.target.value;
      els.topbarSearchInput.value = val;
      els.searchClearBtn.classList.toggle('hidden', !val.trim());
      if (searchSource === 'local') {
        executeSearch(val);
      } else {
        clearTimeout(searchTimer);
        searchTimer = setTimeout(() => {
          if (val.trim().length >= 3) executeSearch(val);
        }, 550);
      }
    });
    els.searchGoBtn.addEventListener('click', () => executeSearch(els.searchInput.value));
    els.searchClearBtn.addEventListener('click', () => {
      els.searchInput.value = '';
      els.topbarSearchInput.value = '';
      executeSearch('');
      els.searchInput.focus();
    });

    // Transport Controls
    [els.heroPlayBtn, els.btnPlayPause, els.sheetPlayPause].forEach((b) =>
      b.addEventListener('click', togglePlayPause)
    );
    [els.btnNext, els.sheetNext].forEach((b) => b.addEventListener('click', () => playNext(true)));
    [els.btnPrev, els.sheetPrev].forEach((b) => b.addEventListener('click', playPrev));

    const handleShuffle = () => {
      shuffle = !shuffle;
      shuffleBag = [];
      saveState();
      syncPlaybackUI();
      showToast(shuffle ? 'Shuffle On' : 'Shuffle Off');
    };
    els.btnShuffle.addEventListener('click', handleShuffle);
    els.sheetShuffle.addEventListener('click', handleShuffle);

    const handleRepeat = () => {
      repeatMode = repeatMode === 'off' ? 'all' : repeatMode === 'all' ? 'one' : 'off';
      saveState();
      syncPlaybackUI();
      showToast({ off: 'Repeat Off', all: 'Repeat All', one: 'Repeat One' }[repeatMode]);
    };
    els.btnRepeat.addEventListener('click', handleRepeat);
    els.sheetRepeat.addEventListener('click', handleRepeat);

    const setAutoplay = (val) => {
      autoplay = val;
      saveState();
      syncPlaybackUI();
      showToast(autoplay ? 'Autoplay Enabled' : 'Autoplay Paused');
    };
    els.heroAutoplayToggle.addEventListener('change', (e) => setAutoplay(e.target.checked));
    els.queueAutoplayToggle.addEventListener('change', (e) => setAutoplay(e.target.checked));
    els.sheetAutoplay.addEventListener('change', (e) => setAutoplay(e.target.checked));
    els.btnAutoplay.addEventListener('click', () => setAutoplay(!autoplay));

    els.heroVinylToggle.addEventListener('click', () => {
      vinylMode = !vinylMode;
      saveState();
      syncPlaybackUI();
    });

    [els.heroFavBtn, els.playerFavBtn, els.sheetFavBtn].forEach((b) =>
      b.addEventListener('click', () => toggleFavorite(currentTrackId))
    );
    [els.heroAddPlBtn, $('btnAddCurrentToPl'), els.sheetAddPlBtn].forEach((b) =>
      b.addEventListener('click', () => openAddToPlaylistModal(currentTrackId))
    );

    // Seek & Volume Sliders
    const seekToRatio = (ratio) => {
      const total = audio.duration || getTrack(currentTrackId).duration;
      if (total > 0) {
        audio.currentTime = ratio * total;
        updateProgressUI(audio.currentTime, total);
      }
    };
    setupSlider(
      els.progressTrack,
      seekToRatio,
      (d) => (isDraggingSeek = d),
      (r) => {
        const total = audio.duration || getTrack(currentTrackId).duration;
        els.progressHoverTime.style.left = `${r * 100}%`;
        els.progressHoverTime.textContent = formatTime(r * total);
      }
    );
    setupSlider(els.sheetProgressTrack, seekToRatio, (d) => (isDraggingSeek = d));

    const setVolumeRatio = (ratio) => {
      volume = ratio;
      if (ratio > 0) {
        isMuted = false;
        lastVolume = ratio;
      } else {
        isMuted = true;
      }
      applyVolumeUI();
      saveState();
    };
    setupSlider(els.volumeTrack, setVolumeRatio, null, (r) => {
      els.volumeTooltip.style.left = `${r * 100}%`;
      els.volumeTooltip.textContent = `${Math.round(r * 100)}%`;
    });
    setupSlider(els.sheetVolumeTrack, setVolumeRatio);

    const toggleMute = () => {
      if (isMuted || volume === 0) {
        isMuted = false;
        volume = lastVolume > 0 ? lastVolume : 0.85;
      } else {
        lastVolume = volume;
        isMuted = true;
      }
      applyVolumeUI();
      saveState();
    };
    els.btnMute.addEventListener('click', toggleMute);
    els.sheetMute.addEventListener('click', toggleMute);

    // Queue Panel
    const toggleQueue = () => {
      if (window.innerWidth <= 1180) els.appShell.classList.toggle('queue-drawer-open');
      else els.appShell.classList.toggle('queue-hidden');
    };
    $('btnToggleQueue').addEventListener('click', toggleQueue);
    $('btnToggleQueueTop').addEventListener('click', toggleQueue);
    $('btnCloseQueue').addEventListener('click', () => {
      els.appShell.classList.remove('queue-drawer-open');
      if (window.innerWidth > 1180) els.appShell.classList.add('queue-hidden');
    });

    // Mobile Full-Screen Sheet
    $('playerTrackClick').addEventListener('click', () => {
      if (window.innerWidth <= 768) els.mobileSheet.classList.add('open');
    });
    els.sheetCloseBtn.addEventListener('click', () => els.mobileSheet.classList.remove('open'));

    // Magnetic cursor-tracking spotlight glow on Category cards
    document.querySelectorAll('.cat-tile').forEach((tile) => {
      tile.addEventListener('pointermove', (e) => {
        const rect = tile.getBoundingClientRect();
        const x = ((e.clientX - rect.left) / rect.width) * 100;
        const y = ((e.clientY - rect.top) / rect.height) * 100;
        tile.style.setProperty('--mx', `${x.toFixed(1)}%`);
        tile.style.setProperty('--my', `${y.toFixed(1)}%`);
      });
    });

    // Theme Switcher (Espresso Gold -> Warm Ivory -> Deep Forest)
    els.btnThemeCycle?.addEventListener('click', () => {
      appTheme = appTheme === 'espresso' ? 'ivory' : appTheme === 'ivory' ? 'forest' : 'espresso';
      applyAppThemeUI();
      saveState();
      const names = {
        espresso: 'Theme: Espresso Gold',
        ivory: 'Theme: Warm Ivory',
        forest: 'Theme: Deep Forest',
      };
      showToast(names[appTheme]);
    });

    // Beat Glow Toggle (On / Off — strictly scoped to playing song)
    els.btnBeatLights?.addEventListener('click', () => {
      lightsMode = lightsMode === 'on' ? 'off' : 'on';
      applyLightsModeUI();
      saveState();
      showToast(lightsMode === 'on' ? 'Beat Glow: On' : 'Beat Glow: Off');
    });

    // Home & Category Controls
    els.btnViewGrid?.addEventListener('click', () => {
      homeLayoutMode = 'grid';
      renderHomeTracks();
    });
    els.btnViewList?.addEventListener('click', () => {
      homeLayoutMode = 'list';
      renderHomeTracks();
    });
    els.homeCreatePlTile?.addEventListener('click', () => {
      targetTrackForPlaylist = null;
      openPlaylistModal();
    });
    els.catPlayAllBtn?.addEventListener('click', () => {
      if (!homeTracks.length) return showToast('No songs loaded yet');
      selectTrack(homeTracks[0].id, true, homeTracks.map((t) => t.id), getFeedTitle(homeFeed));
    });
    els.catShuffleBtn?.addEventListener('click', () => {
      if (!homeTracks.length) return showToast('No songs loaded yet');
      shuffle = true;
      const pick = homeTracks[Math.floor(Math.random() * homeTracks.length)];
      selectTrack(pick.id, true, homeTracks.map((t) => t.id), getFeedTitle(homeFeed));
    });

    // Upload Local Audio
    [$('btnUploadSidebar'), $('btnUploadTop')].forEach((b) =>
      b.addEventListener('click', () => els.audioFileInput.click())
    );
    els.audioFileInput.addEventListener('change', (e) => {
      if (e.target.files?.length) {
        handleAudioFiles(e.target.files);
        e.target.value = '';
      }
    });

    let dragCounter = 0;
    window.addEventListener('dragenter', (e) => {
      e.preventDefault();
      dragCounter++;
      els.dropOverlay.classList.add('active');
    });
    window.addEventListener('dragleave', (e) => {
      e.preventDefault();
      dragCounter--;
      if (dragCounter <= 0) {
        dragCounter = 0;
        els.dropOverlay.classList.remove('active');
      }
    });
    window.addEventListener('dragover', (e) => e.preventDefault());
    window.addEventListener('drop', (e) => {
      e.preventDefault();
      dragCounter = 0;
      els.dropOverlay.classList.remove('active');
      if (e.dataTransfer?.files?.length) handleAudioFiles(e.dataTransfer.files);
    });

    // Favorites Play / Shuffle
    els.favPlayAllBtn.addEventListener('click', () => {
      const favIds = [...favorites].filter((id) => trackMap.has(id));
      if (!favIds.length) return showToast('Like some songs first!');
      selectTrack(favIds[0], true, favIds, 'Favorites');
    });
    els.favShuffleBtn.addEventListener('click', () => {
      const favIds = [...favorites].filter((id) => trackMap.has(id));
      if (!favIds.length) return showToast('Like some songs first!');
      shuffle = true;
      selectTrack(favIds[Math.floor(Math.random() * favIds.length)], true, favIds, 'Favorites');
    });

    // Playlists
    $('btnCreatePlaylist').addEventListener('click', () => {
      targetTrackForPlaylist = null;
      openPlaylistModal();
    });
    $('btnCreatePlaylistMain').addEventListener('click', () => {
      targetTrackForPlaylist = null;
      openPlaylistModal();
    });
    $('addToPlNewBtn').addEventListener('click', () => openPlaylistModal());

    els.plDetailPlayAll.addEventListener('click', () => {
      const pl = playlists.find((p) => p.id === activePlaylistId);
      if (pl && pl.trackIds.length) selectTrack(pl.trackIds[0], true, pl.trackIds, pl.name);
      else showToast('Add songs to this playlist first');
    });
    els.plDetailShuffle.addEventListener('click', () => {
      const pl = playlists.find((p) => p.id === activePlaylistId);
      if (pl && pl.trackIds.length) {
        shuffle = true;
        selectTrack(pl.trackIds[Math.floor(Math.random() * pl.trackIds.length)], true, pl.trackIds, pl.name);
      } else showToast('Add songs to this playlist first');
    });
    els.plDetailAddTrackBtn.addEventListener('click', openAddSongsModal);
    els.plDetailRename.addEventListener('click', () => {
      const pl = playlists.find((p) => p.id === activePlaylistId);
      if (pl) openPlaylistModal(pl);
    });
    els.plDetailDelete.addEventListener('click', () => {
      const pl = playlists.find((p) => p.id === activePlaylistId);
      if (!pl) return;
      playlists = playlists.filter((p) => p.id !== pl.id);
      saveState();
      showToast(`Deleted playlist "${pl.name}"`);
      switchView('playlists');
    });

    // Modals
    $('playlistModalClose').addEventListener('click', () => els.playlistModal.classList.remove('open'));
    $('playlistModalCancel').addEventListener('click', () => els.playlistModal.classList.remove('open'));
    $('playlistModalSave').addEventListener('click', savePlaylistFromModal);
    els.playlistNameInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') savePlaylistFromModal();
    });
    $('addToPlClose').addEventListener('click', () => els.addToPlaylistModal.classList.remove('open'));
    $('addSongsClose').addEventListener('click', () => els.addSongsModal.classList.remove('open'));
    $('addSongsDone').addEventListener('click', () => els.addSongsModal.classList.remove('open'));
    $('btnShortcuts').addEventListener('click', () => els.shortcutsModal.classList.add('open'));
    $('shortcutsClose').addEventListener('click', () => els.shortcutsModal.classList.remove('open'));
    document.querySelectorAll('.modal-backdrop').forEach((bd) => {
      bd.addEventListener('click', (e) => {
        if (e.target === bd) bd.classList.remove('open');
      });
    });

    // Keyboard Shortcuts
    window.addEventListener('keydown', (e) => {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') {
        if (e.key === 'Escape') document.activeElement.blur();
        return;
      }
      if (e.key === ' ') {
        e.preventDefault();
        togglePlayPause();
      } else if (e.key === 'ArrowRight' && e.shiftKey) playNext(true);
      else if (e.key === 'ArrowLeft' && e.shiftKey) playPrev();
      else if (e.key === 'ArrowRight') audio.currentTime = Math.min(audio.duration || getTrack(currentTrackId).duration, audio.currentTime + 5);
      else if (e.key === 'ArrowLeft') audio.currentTime = Math.max(0, audio.currentTime - 5);
      else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setVolumeRatio(Math.min(1, volume + 0.08));
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setVolumeRatio(Math.max(0, volume - 0.08));
      } else if (e.key.toLowerCase() === 'm') toggleMute();
      else if (e.key.toLowerCase() === 's') handleShuffle();
      else if (e.key.toLowerCase() === 'r') handleRepeat();
      else if (e.key.toLowerCase() === 'l') toggleFavorite(currentTrackId);
      else if (e.key === '/') {
        e.preventDefault();
        switchView('search');
      } else if (e.key === 'Escape') {
        document.querySelectorAll('.modal-backdrop.open').forEach((m) => m.classList.remove('open'));
        els.mobileSheet.classList.remove('open');
      }
    });
  }

  /* =========================================
     Bootstrap MELODYX
     ========================================= */
  function init() {
    loadState();
    applyAppThemeUI();
    applyLightsModeUI();
    applyTrackTheme(getTrack(currentTrackId));
    applyVolumeUI();
    bindEvents();
    renderAll();
    resetProgressUI(getTrack(currentTrackId).duration);

    if (!visRafId) {
      visRafId = requestAnimationFrame(drawVisualizers);
    }

    // Stay on clean Category Dashboard at startup — fetch only when user taps a category
  }

  init();
})();
