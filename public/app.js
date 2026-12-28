import { renderMarkdown } from './markdown.js';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------
const LS_DATA = 'aihub.v1'; // legacy store, also the fallback when IndexedDB is unavailable
const LS_KEYS = 'aihub.keys.v1';
const DB_NAME = 'aihub';
const DB_KEY = 'data';

const MAX_ATTACHMENTS = 6;
const MAX_IMAGE_DIM = 1280;
const MAX_IMAGE_BYTES = 12 * 1024 * 1024;
const MAX_TEXT_FILE_BYTES = 400 * 1024;
const TEXT_EXT = /\.(txt|md|markdown|json|csv|tsv|log|yaml|yml|js|mjs|cjs|ts|tsx|jsx|py|rb|go|rs|java|c|cc|cpp|h|hpp|html?|css|scss|sh|bash|zsh|sql|toml|ini|conf|xml|env)$/i;

const SUGGESTIONS = [
  "Explain quantum computing like I'm 10",
  'Write a Python script that renames my files by date',
  'Compare two laptops for coding and help me pick',
  'Turn my messy notes into a clean action list',
];

const SVG = {
  send: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  stop: '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2.5" fill="currentColor"/></svg>',
  check: '<svg viewBox="0 0 24 24" width="12" height="12" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  trash: '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M5 7h14M10 7V5h4v2m-6 0 .7 12h6.6L16 7" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  regen: '<svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.3-5.6M20 4v4h-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  file: '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M7 3h7l4 4v14H7z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M14 3v4h4" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>',
  star: '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d="m12 4 2.4 5 5.6.8-4 3.9.9 5.5L12 16.6 7.1 19.2 8 13.7 4 9.8l5.6-.8z" fill="currentColor"/></svg>',
  pin: '<svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true"><path d="M9 3h6v2l-1 5 3 2v2h-5v7l-1 1-1-1v-7H5v-2l3-2-1-5V3z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>',
  pinOn: '<svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true"><path d="M9 3h6v2l-1 5 3 2v2h-5v7l-1 1-1-1v-7H5v-2l3-2-1-5V3z" fill="currentColor" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/></svg>',
  cont: '<svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true"><path d="M5 12h13M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
};

// ---------------------------------------------------------------------------
// DOM helpers
// ---------------------------------------------------------------------------
function h(tag, attrs, ...children) {
  const node = document.createElement(tag);
  if (attrs) {
    for (const [key, value] of Object.entries(attrs)) {
      if (value == null || value === false) continue;
      if (key === 'class') node.className = value;
      else if (key === 'text') node.textContent = value;
      else if (key === 'html') node.innerHTML = value;
      else if (key === 'dataset') Object.assign(node.dataset, value);
      else if (key.startsWith('on') && typeof value === 'function') node.addEventListener(key.slice(2).toLowerCase(), value);
      else if (key in node && key !== 'list' && key !== 'form') node[key] = value;
      else node.setAttribute(key, value === true ? '' : value);
    }
  }
  for (const child of children.flat()) {
    if (child == null || child === false) continue;
    node.append(child.nodeType ? child : document.createTextNode(String(child)));
  }
  return node;
}

const $ = (id) => document.getElementById(id);

const els = {
  main: document.querySelector('.main'),
  sidebar: $('sidebar'),
  scrim: $('scrim'),
  menuBtn: $('menuBtn'),
  convSearch: $('convSearch'),
  conversationList: $('conversationList'),
  newChatBtn: $('newChatBtn'),
  settingsBtn: $('settingsBtn'),
  modelBtn: $('modelBtn'),
  modelBtnLabel: $('modelBtnLabel'),
  modelDot: $('modelDot'),
  modelPanel: $('modelPanel'),
  modelSearch: $('modelSearch'),
  modelList: $('modelList'),
  compareToggle: $('compareToggle'),
  refreshModelsBtn: $('refreshModelsBtn'),
  customProvider: $('customProvider'),
  customModelId: $('customModelId'),
  addModelBtn: $('addModelBtn'),
  modelDoneBtn: $('modelDoneBtn'),
  modelPanelHint: $('modelPanelHint'),
  systemBtn: $('systemBtn'),
  chatMenuBtn: $('chatMenuBtn'),
  chatMenu: $('chatMenu'),
  messages: $('messages'),
  empty: $('empty'),
  emptySub: $('emptySub'),
  suggestions: $('suggestions'),
  emptySetupBtn: $('emptySetupBtn'),
  jumpBtn: $('jumpBtn'),
  composer: $('composer'),
  composerAttachments: $('composerAttachments'),
  attachBtn: $('attachBtn'),
  fileInput: $('fileInput'),
  input: $('input'),
  sendBtn: $('sendBtn'),
  settingsModal: $('settingsModal'),
  settingsCloseBtn: $('settingsCloseBtn'),
  settingsDoneBtn: $('settingsDoneBtn'),
  keyList: $('keyList'),
  temperatureInput: $('temperatureInput'),
  maxTokensInput: $('maxTokensInput'),
  defaultSystemInput: $('defaultSystemInput'),
  themeSegmented: $('themeSegmented'),
  exportAllBtn: $('exportAllBtn'),
  importAllBtn: $('importAllBtn'),
  importInput: $('importInput'),
  systemModal: $('systemModal'),
  systemCloseBtn: $('systemCloseBtn'),
  systemDoneBtn: $('systemDoneBtn'),
  chatSystemInput: $('chatSystemInput'),
  lightbox: $('lightbox'),
  lightboxImg: $('lightboxImg'),
  toast: $('toast'),
  ollamaStatus: $('ollamaStatus'),
  ollamaModels: $('ollamaModels'),
  ollamaPullInput: $('ollamaPullInput'),
  ollamaPullBtn: $('ollamaPullBtn'),
  ollamaSuggestions: $('ollamaSuggestions'),
  ollamaProgress: $('ollamaProgress'),
  ollamaProgressFill: $('ollamaProgressFill'),
  ollamaProgressText: $('ollamaProgressText'),
  ollamaCancelBtn: $('ollamaCancelBtn'),
  downloadSection: $('downloadSection'),
  downloadNote: $('downloadNote'),
  downloadList: $('downloadList'),
  promptsBtn: $('promptsBtn'),
  promptsModal: $('promptsModal'),
  promptsCloseBtn: $('promptsCloseBtn'),
  promptsDoneBtn: $('promptsDoneBtn'),
  promptTitleInput: $('promptTitleInput'),
  promptTextInput: $('promptTextInput'),
  promptSaveBtn: $('promptSaveBtn'),
  promptList: $('promptList'),
  attachMenu: $('attachMenu'),
  takePhotoBtn: $('takePhotoBtn'),
  libraryPhotoBtn: $('libraryPhotoBtn'),
  chooseFilesBtn: $('chooseFilesBtn'),
  photoInput: $('photoInput'),
  attachHint: $('attachHint'),
  cameraModal: $('cameraModal'),
  cameraVideo: $('cameraVideo'),
  cameraShot: $('cameraShot'),
  cameraMessage: $('cameraMessage'),
  cameraCloseBtn: $('cameraCloseBtn'),
  cameraCancelBtn: $('cameraCancelBtn'),
  cameraShutterBtn: $('cameraShutterBtn'),
  cameraUseBtn: $('cameraUseBtn'),
  cameraSwitchBtn: $('cameraSwitchBtn'),
  cameraLibraryBtn: $('cameraLibraryBtn'),
  linkBtn: $('linkBtn'),
  linkModal: $('linkModal'),
  linkCloseBtn: $('linkCloseBtn'),
  linkUrlInput: $('linkUrlInput'),
  linkStatus: $('linkStatus'),
  linkAddBtn: $('linkAddBtn'),
  micBtn: $('micBtn'),
};

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------
const state = {
  providers: [],
  keys: {},
  baseUrls: {},
  extraModels: {},
  liveModels: {},
  localStatus: {},
  lanUrls: [],
  ollamaModels: [],
  prompts: [],
  favorites: [],
  recent: [],
  settings: { temperature: null, maxTokens: null, defaultSystem: '', theme: 'system' },
  conversations: [],
  currentId: null,
  streaming: false,
  abort: null,
  sidebarQuery: '',
};

let pendingAttachments = [];
let editingIndex = -1;
let partViews = new WeakMap();

// ---------------------------------------------------------------------------
// Persistence — IndexedDB first, localStorage as the fallback
// ---------------------------------------------------------------------------
let dbPromise = null;

function openDb() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined') return reject(new Error('IndexedDB unavailable'));
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains('kv')) req.result.createObjectStore('kv');
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('IndexedDB open failed'));
    });
  }
  return dbPromise;
}

async function idbGet(key) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const req = db.transaction('kv', 'readonly').objectStore('kv').get(key);
    req.onsuccess = () => resolve(req.result ?? null);
    req.onerror = () => reject(req.error);
  });
}

async function idbSet(key, value) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('kv', 'readwrite');
    tx.objectStore('kv').put(value, key);
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('IndexedDB write aborted'));
  });
}

function newId() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
  return `c-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function normalizeAttachment(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (raw.kind === 'image' && typeof raw.dataUrl === 'string' && /^data:image\//i.test(raw.dataUrl)) {
    return {
      id: String(raw.id || newId()),
      kind: 'image',
      name: String(raw.name || 'image'),
      mime: String(raw.mime || 'image/png'),
      dataUrl: raw.dataUrl,
      size: Number.isFinite(raw.size) ? raw.size : 0,
    };
  }
  if (raw.kind === 'text' && typeof raw.text === 'string') {
    return {
      id: String(raw.id || newId()),
      kind: 'text',
      name: String(raw.name || 'file'),
      mime: String(raw.mime || 'text/plain'),
      text: raw.text,
      size: Number.isFinite(raw.size) ? raw.size : raw.text.length,
    };
  }
  return null;
}

function normalizeConversation(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.messages)) return null;
  const conv = {
    id: String(raw.id || newId()),
    title: typeof raw.title === 'string' && raw.title ? raw.title : 'New chat',
    createdAt: Number.isFinite(raw.createdAt) ? raw.createdAt : Date.now(),
    updatedAt: Number.isFinite(raw.updatedAt) ? raw.updatedAt : Date.now(),
    system: typeof raw.system === 'string' ? raw.system : '',
    selected: Array.isArray(raw.selected) ? raw.selected.filter((k) => typeof k === 'string') : [],
    compare: !!raw.compare,
    pinned: !!raw.pinned,
    draft: typeof raw.draft === 'string' ? raw.draft.slice(0, 20000) : '',
    messages: [],
  };
  for (const m of raw.messages) {
    if (!m || typeof m !== 'object') continue;
    if (m.role === 'user') {
      conv.messages.push({
        role: 'user',
        content: typeof m.content === 'string' ? m.content : '',
        hidden: !!m.hidden,
        attachments: (Array.isArray(m.attachments) ? m.attachments : []).map(normalizeAttachment).filter(Boolean),
      });
    } else if (m.role === 'assistant') {
      const parts = (Array.isArray(m.parts) ? m.parts : [])
        .filter((p) => p && typeof p === 'object')
        .map((p) => ({
          key: String(p.key || ''),
          provider: String(p.provider || ''),
          providerName: String(p.providerName || ''),
          model: String(p.model || ''),
          content: typeof p.content === 'string' ? p.content : '',
          reasoning: typeof p.reasoning === 'string' ? p.reasoning : '',
          images: (Array.isArray(p.images) ? p.images : [])
            .filter((img) => img && typeof img.dataUrl === 'string' && /^data:image\//i.test(img.dataUrl))
            .map((img) => ({
              dataUrl: img.dataUrl,
              width: Number.isFinite(img.width) ? img.width : 0,
              height: Number.isFinite(img.height) ? img.height : 0,
              model: typeof img.model === 'string' ? img.model : '',
              label: typeof img.label === 'string' ? img.label : '',
              seed: Number.isFinite(img.seed) ? img.seed : null,
              edited: !!img.edited,
              ms: Number.isFinite(img.ms) ? img.ms : 0,
            })),
          error: typeof p.error === 'string' && p.error ? p.error : null,
          ms: Number.isFinite(p.ms) ? p.ms : 0,
          done: true,
          // A generation cut off by closing the page must not look like it is still streaming.
          stopped: !!p.stopped || (!p.content && !p.error && !(Array.isArray(p.images) && p.images.length)),
        }));
      conv.messages.push({ role: 'assistant', parts });
    }
  }
  return conv;
}

function normalizeSettings(raw) {
  return {
    temperature: Number.isFinite(raw?.temperature) ? raw.temperature : null,
    maxTokens: Number.isFinite(raw?.maxTokens) ? raw.maxTokens : null,
    defaultSystem: typeof raw?.defaultSystem === 'string' ? raw.defaultSystem : '',
    theme: raw?.theme === 'light' || raw?.theme === 'dark' ? raw.theme : 'system',
  };
}

let migratedFromLocalStorage = false;

async function load() {
  let data = null;
  try {
    data = await idbGet(DB_KEY);
  } catch {
    data = null;
  }
  if (!data) {
    try {
      const raw = localStorage.getItem(LS_DATA);
      if (raw) {
        data = JSON.parse(raw);
        migratedFromLocalStorage = true;
      }
    } catch {
      data = null;
    }
  }
  if (!data || typeof data !== 'object') data = {};

  state.conversations = (Array.isArray(data.conversations) ? data.conversations : []).map(normalizeConversation).filter(Boolean);
  state.settings = normalizeSettings(data.settings);
  state.baseUrls = data.baseUrls && typeof data.baseUrls === 'object' ? { ...data.baseUrls } : {};
  state.extraModels = data.extraModels && typeof data.extraModels === 'object' ? { ...data.extraModels } : {};
  state.favorites = Array.isArray(data.favorites) ? data.favorites.filter((k) => typeof k === 'string') : [];
  state.recent = Array.isArray(data.recent) ? data.recent.filter((k) => typeof k === 'string').slice(0, 8) : [];
  state.prompts = (Array.isArray(data.prompts) ? data.prompts : [])
    .filter((p) => p && typeof p === 'object' && typeof p.text === 'string' && p.text.trim())
    .map((p) => ({ id: String(p.id || newId()), title: String(p.title || '').slice(0, 60), text: p.text.slice(0, 20000) }));
  state.currentId = typeof data.currentId === 'string' ? data.currentId : null;

  try {
    const keys = JSON.parse(localStorage.getItem(LS_KEYS) || '{}') || {};
    state.keys = keys && typeof keys === 'object' ? keys : {};
  } catch {
    state.keys = {};
  }
}

function snapshot() {
  return {
    version: 2,
    conversations: state.conversations.map((c) => ({
      id: c.id,
      title: c.title,
      createdAt: c.createdAt,
      updatedAt: c.updatedAt,
      system: c.system,
      selected: c.selected,
      compare: c.compare,
      pinned: !!c.pinned,
      draft: c.draft || '',
      messages: c.messages.map((m) =>
        m.role === 'user'
          ? {
              role: 'user',
              content: m.content || '',
              hidden: !!m.hidden,
              attachments: (m.attachments || []).map((a) =>
                a.kind === 'image'
                  ? { id: a.id, kind: 'image', name: a.name, mime: a.mime, size: a.size, dataUrl: a.dataUrl }
                  : { id: a.id, kind: 'text', name: a.name, mime: a.mime, size: a.size, text: a.text },
              ),
            }
          : {
              role: 'assistant',
              parts: (m.parts || []).map((p) => ({
                key: p.key,
                provider: p.provider,
                providerName: p.providerName,
                model: p.model,
                content: p.content || '',
                reasoning: p.reasoning || '',
                images: (Array.isArray(p.images) ? p.images : []).map((img) => ({
                  dataUrl: img.dataUrl,
                  width: img.width || 0,
                  height: img.height || 0,
                  model: img.model || '',
                  label: img.label || '',
                  seed: Number.isFinite(img.seed) ? img.seed : null,
                  edited: !!img.edited,
                  ms: img.ms || 0,
                })),
                error: p.error || null,
                ms: p.ms || 0,
                done: true,
                stopped: !!p.stopped,
              })),
            },
      ),
    })),
    settings: state.settings,
    baseUrls: state.baseUrls,
    extraModels: state.extraModels,
    prompts: state.prompts,
    favorites: state.favorites,
    recent: state.recent,
    currentId: state.currentId,
  };
}

let saveTimer = 0;
let lastSnapshot = null;

function save() {
  lastSnapshot = snapshot();
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    const data = lastSnapshot;
    saveTimer = 0;
    lastSnapshot = null;
    if (data) persist(data);
  }, 200);
}

function saveNow() {
  if (saveTimer) {
    clearTimeout(saveTimer);
    saveTimer = 0;
  }
  if (lastSnapshot) {
    const data = lastSnapshot;
    lastSnapshot = null;
    persist(data);
  }
}

async function persist(data) {
  try {
    await idbSet(DB_KEY, data);
    return;
  } catch {
    /* fall through to localStorage */
  }
  try {
    localStorage.setItem(LS_DATA, JSON.stringify(data));
  } catch {
    /* storage full or unavailable — the chat keeps working in memory */
  }
}

function saveKeys() {
  try {
    localStorage.setItem(LS_KEYS, JSON.stringify(state.keys));
  } catch {
    /* ignore */
  }
}

// ---------------------------------------------------------------------------
// Theme
// ---------------------------------------------------------------------------
function applyTheme() {
  const theme = state.settings.theme;
  if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme;
  else delete document.documentElement.dataset.theme;
}

function syncThemeButtons() {
  for (const btn of els.themeSegmented.querySelectorAll('button')) {
    btn.classList.toggle('active', btn.dataset.theme === state.settings.theme);
  }
}

// ---------------------------------------------------------------------------
// Model catalogue helpers
// ---------------------------------------------------------------------------
function providerById(id) {
  return state.providers.find((p) => p.id === id) || null;
}

function providerHasKey(provider) {
  if (!provider) return false;
  if (!provider.requiresKey) return true;
  return !!state.keys[provider.id] || !!provider.hasEnvKey;
}

function isLocalProvider(provider) {
  return !!provider && !!provider.local;
}

// A local provider (Ollama, LM Studio, a custom endpoint) only counts as usable
// when it actually answered the reachability probe.
function localReady(provider) {
  if (!isLocalProvider(provider)) return false;
  if (provider.id === 'custom' && !state.baseUrls[provider.id]) return false;
  const status = state.localStatus[provider.id];
  return !!status && status.reachable;
}

function allModels() {
  const out = [];
  for (const p of state.providers) {
    const live = state.liveModels[p.id] || [];
    // Local providers list only what their server actually reports — the
    // built-in names for Ollama/LM Studio are guesses and usually wrong.
    const base = p.local ? live : [...(p.models || []), ...live];
    const ids = new Set([...base, ...(state.extraModels[p.id] || [])].filter((id) => typeof id === 'string' && !looksLikeServerUrl(id)));
    for (const id of ids) {
      out.push({
        key: `${p.id}|${id}`,
        providerId: p.id,
        providerName: p.name,
        model: id,
        label: (p.labels && p.labels[id]) || '',
        requiresKey: p.requiresKey,
      });
    }
  }
  return out;
}

function defaultModel(models) {
  // 1. a cloud provider the user has given a key for
  for (const p of state.providers) {
    if (!p.requiresKey) continue;
    if (!state.keys[p.id] && !p.hasEnvKey) continue;
    const found = models.find((m) => m.providerId === p.id);
    if (found) return found;
  }
  // 2. a local server that is actually running
  for (const p of state.providers) {
    if (!localReady(p)) continue;
    const found = models.find((m) => m.providerId === p.id);
    if (found) return found;
  }
  // 3. nothing usable yet — the picker asks the user to choose
  return null;
}

function selectedModels(conv) {
  const models = allModels();
  const byKey = new Map(models.map((m) => [m.key, m]));
  const chosen = (conv?.selected || []).map((k) => byKey.get(k)).filter(Boolean);
  if (chosen.length) return chosen;
  const def = defaultModel(models);
  return def ? [def] : [];
}

// Older versions pinned the default model into each chat, which left chats
// pointing at Ollama on machines that don't have it. Drop pins for local
// providers that are neither installed nor answering, so the default is worked
// out again from what is actually available.
function dropUnavailableLocalSelections() {
  let changed = false;
  for (const conv of state.conversations) {
    if (!conv.selected.length) continue;
    const kept = conv.selected.filter((key) => {
      const id = key.split('|')[0];
      const p = providerById(id);
      if (!p || !p.local) return true;
      if (p.id === 'custom' && !state.baseUrls[id]) return false;
      const status = state.localStatus[id];
      if (status && status.reachable) return true;
      // Installed but not running: keep the user's choice, the send error explains it.
      return p.installed !== false;
    });
    if (kept.length !== conv.selected.length) {
      conv.selected = kept;
      changed = true;
    }
  }
  if (changed) save();
}

// Ask the server which local AI servers are actually up (they can't be reached
// from the page directly because of cross-origin rules).
// True when this page runs on the same computer as the AI Hub server.
// `?remote=1` pretends it does not, to try the browser-direct path locally.
const FORCE_REMOTE = new URLSearchParams(location.search).has('remote');
const LOCAL_PAGE = !FORCE_REMOTE && /^(localhost|127\.0\.0\.1|\[::1\]|0\.0\.0\.0)$/i.test(location.hostname);
// Opened from another device on the same Wi-Fi (e.g. a phone at
// http://10.0.0.151:5173): the server still runs on the computer with Ollama,
// so its local-model probe and proxy are the right path, not the browser's.
const LAN_PAGE =
  !FORCE_REMOTE &&
  /^(10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|.+\.local)$/i.test(location.hostname);
const SERVER_SEES_LOCAL = LOCAL_PAGE || LAN_PAGE;

// A pasted server address ("http://10.0.0.151:11434" or "10.0.0.151:11434/v1")
// typed into the model-id box is a Base URL, not a model name.
function looksLikeServerUrl(text) {
  return /^https?:\/\//i.test(text) || /^[\w.-]+:\d+(\/|$)/.test(text);
}

function normalizeLocalBaseUrl(raw) {
  let url = raw.trim().replace(/\/+$/, '');
  if (!/^https?:\/\//i.test(url)) url = `http://${url}`;
  if (!/\/v\d+$/i.test(url)) url = `${url}/v1`;
  return url;
}

// Where a browser can find a local AI server. Used when this page is served
// from somewhere else (the published site, a LAN address): the server's own
// probe then checks the wrong computer, so the browser asks directly.
function directBase(providerId) {
  if (providerId === 'ollama') return (state.baseUrls.ollama || 'http://localhost:11434/v1').replace(/\/+$/, '');
  if (providerId === 'lmstudio') return (state.baseUrls.lmstudio || 'http://localhost:1234/v1').replace(/\/+$/, '');
  return '';
}

function directOrigin(providerId) {
  const base = directBase(providerId);
  return base ? base.replace(/\/v1$/, '') : '';
}

async function probeDirectProvider(providerId) {
  const base = directBase(providerId);
  if (!base) return false;
  try {
    const res = await fetch(`${base}/models`, { signal: AbortSignal.timeout(1800) });
    if (!res.ok) return false;
    const data = await res.json();
    const ids = (Array.isArray(data?.data) ? data.data : [])
      .map((m) => m?.id)
      .filter((id) => typeof id === 'string')
      .filter((id) => !/embed|whisper|tts|dall-?e|moderation|transcribe|audio|realtime|rerank|guard|similarity|ocr|flux|z-image|sdxl|diffusion/i.test(id))
      .sort((a, b) => a.localeCompare(b));
    state.localStatus[providerId] = { reachable: true, direct: true, error: '' };
    state.liveModels[providerId] = [...new Set(ids)];
    return true;
  } catch {
    return false;
  }
}

async function probeLocalProviders() {
  const providers = state.providers.filter((p) => p.local && (p.id !== 'custom' || state.baseUrls[p.id]));
  if (!providers.length) return;
  if (!FORCE_REMOTE) {
    try {
      const res = await fetch('/api/local-status', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ providers: providers.map((p) => ({ id: p.id, baseUrl: state.baseUrls[p.id] || '' })) }),
      });
      if (res.ok) {
        const data = await res.json();
        for (const [id, status] of Object.entries(data.status || {})) {
          state.localStatus[id] = { reachable: !!status.reachable, error: status.error || '' };
          if (status.reachable && Array.isArray(status.models)) state.liveModels[id] = status.models;
        }
      }
    } catch {
      /* the probe is a nicety — ignore failures */
    }
  }

  // Page served from another computer: let this browser try the local server.
  if (!SERVER_SEES_LOCAL) {
    await Promise.all(
      providers.filter((p) => !state.localStatus[p.id]?.reachable).map((p) => probeDirectProvider(p.id)),
    );
  }
}

function rememberRecent(keys) {
  const fresh = keys.filter(Boolean);
  state.recent = [...fresh, ...state.recent.filter((k) => !fresh.includes(k))].slice(0, 8);
}

// ---------------------------------------------------------------------------
// Conversations
// ---------------------------------------------------------------------------
function currentConversation() {
  return state.conversations.find((c) => c.id === state.currentId) || null;
}

function createConversation() {
  const conv = {
    id: newId(),
    title: 'New chat',
    createdAt: Date.now(),
    updatedAt: Date.now(),
    system: '',
    selected: [],
    compare: false,
    pinned: false,
    draft: '',
    messages: [],
  };
  state.conversations.unshift(conv);
  state.currentId = conv.id;
  editingIndex = -1;
  save();
  return conv;
}

function ensureConversation() {
  return currentConversation() || createConversation();
}

// The composer keeps a per-chat draft, like every good chat app does.
function syncDraftInput() {
  const conv = currentConversation();
  els.input.value = conv?.draft || '';
  autosizeInput();
}

function selectConversation(id) {
  if (state.currentId === id) {
    closeSidebar();
    return;
  }
  stopSpeaking();
  state.currentId = id;
  editingIndex = -1;
  save();
  syncDraftInput();
  renderConversationList();
  updateModelButton();
  renderConversation();
  closeSidebar();
}

function deleteConversation(id) {
  if (state.streaming && state.currentId === id) stopStreaming();
  const idx = state.conversations.findIndex((c) => c.id === id);
  if (idx < 0) return;
  state.conversations.splice(idx, 1);
  if (state.currentId === id) {
    state.currentId = state.conversations[Math.min(idx, state.conversations.length - 1)]?.id || null;
    syncDraftInput();
  }
  editingIndex = -1;
  save();
  renderConversationList();
  updateModelButton();
  renderConversation();
}

function renameConversation(id, title) {
  const conv = state.conversations.find((c) => c.id === id);
  if (!conv) return;
  const clean = title.trim().replace(/\s+/g, ' ').slice(0, 80);
  if (clean) conv.title = clean;
  save();
  renderConversationList();
}

function newChat() {
  if (state.streaming) stopStreaming();
  stopSpeaking();
  const current = currentConversation();
  if (current && current.messages.length === 0) {
    closeSidebar();
    els.input.focus();
    return;
  }
  createConversation();
  syncDraftInput();
  renderConversationList();
  updateModelButton();
  renderConversation();
  closeSidebar();
  els.input.focus();
}

// ---------------------------------------------------------------------------
// Sidebar
// ---------------------------------------------------------------------------
function matchesQuery(conv, query) {
  if (!query) return true;
  if ((conv.title || '').toLowerCase().includes(query)) return true;
  for (const msg of conv.messages) {
    if (msg.role === 'user' && (msg.content || '').toLowerCase().includes(query)) return true;
    if (msg.role === 'assistant') {
      for (const part of msg.parts || []) {
        if ((part.content || '').toLowerCase().includes(query)) return true;
      }
    }
  }
  return false;
}

function startInlineRename(conv) {
  const row = [...els.conversationList.querySelectorAll('.conv')].find((r) => r.dataset.id === conv.id);
  if (!row) return;
  const titleEl = row.querySelector('.conv-title');
  if (!titleEl) return;
  const input = h('input', { class: 'conv-rename', type: 'text', value: conv.title || '' });
  titleEl.replaceWith(input);
  input.focus();
  input.select();
  let done = false;
  const finish = (commit) => {
    if (done) return;
    done = true;
    if (commit) renameConversation(conv.id, input.value);
    else renderConversationList();
  };
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      finish(true);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      finish(false);
    }
  });
  input.addEventListener('blur', () => finish(true));
  input.addEventListener('click', (e) => e.stopPropagation());
}

function togglePin(id) {
  const conv = state.conversations.find((c) => c.id === id);
  if (!conv) return;
  conv.pinned = !conv.pinned;
  save();
  renderConversationList();
  toast(conv.pinned ? 'Chat pinned' : 'Chat unpinned');
}

function renderConversationList() {
  els.conversationList.innerHTML = '';
  const query = state.sidebarQuery.trim().toLowerCase();
  const visible = state.conversations
    .filter((c) => matchesQuery(c, query))
    .sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned) || (b.updatedAt || 0) - (a.updatedAt || 0));

  if (!visible.length) {
    const hint = h('div', {
      class: 'conv-empty',
      text: state.conversations.length ? 'No chats match your search.' : 'No chats yet',
    });
    els.conversationList.appendChild(hint);
    return;
  }

  for (const conv of visible) {
    const row = h('div', {
      class: `conv${conv.id === state.currentId ? ' active' : ''}${conv.pinned ? ' pinned' : ''}`,
      tabIndex: 0,
      role: 'button',
      dataset: { id: conv.id },
    });

    const title = h('span', { class: 'conv-title', text: conv.title || 'New chat', title: conv.title || 'New chat' });
    title.addEventListener('dblclick', (e) => {
      e.stopPropagation();
      startInlineRename(conv);
    });

    const pin = h('button', {
      class: `conv-pin${conv.pinned ? ' active' : ''}`,
      type: 'button',
      title: conv.pinned ? 'Unpin chat' : 'Pin chat',
      'aria-label': conv.pinned ? 'Unpin chat' : 'Pin chat',
      html: conv.pinned ? SVG.pinOn : SVG.pin,
      onclick: (e) => {
        e.stopPropagation();
        togglePin(conv.id);
      },
    });

    const del = h('button', {
      class: 'conv-del',
      type: 'button',
      title: 'Delete chat',
      'aria-label': 'Delete chat',
      html: SVG.trash,
      onclick: (e) => {
        e.stopPropagation();
        deleteConversation(conv.id);
      },
    });

    row.addEventListener('click', () => selectConversation(conv.id));
    row.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        selectConversation(conv.id);
      }
    });

    row.append(title, pin, del);
    els.conversationList.appendChild(row);
  }
}

function openSidebar() {
  els.sidebar.classList.add('open');
  els.scrim.classList.add('show');
}

function closeSidebar() {
  els.sidebar.classList.remove('open');
  els.scrim.classList.remove('show');
}

// ---------------------------------------------------------------------------
// Chat menu & export / import
// ---------------------------------------------------------------------------
function toggleChatMenu(force) {
  const show = typeof force === 'boolean' ? force : els.chatMenu.classList.contains('hidden');
  els.chatMenu.classList.toggle('hidden', !show);
  els.chatMenuBtn.setAttribute('aria-expanded', show ? 'true' : 'false');
}

function downloadFile(filename, text, mime) {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = h('a', { href: url, download: filename });
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function fileStamp() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}`;
}

function conversationToMarkdown(conv) {
  const lines = [`# ${conv.title || 'Chat'}`, '', `_Exported ${new Date().toLocaleString()} · AI Hub_`, ''];
  if (conv.system?.trim()) lines.push(`> **System prompt:** ${conv.system.trim()}`, '');
  for (const msg of conv.messages) {
    if (msg.role === 'user') {
      if (msg.hidden) continue;
      lines.push('## You', '');
      const files = (msg.attachments || []).filter((a) => a.kind === 'text');
      const images = (msg.attachments || []).filter((a) => a.kind === 'image');
      if (files.length) lines.push(`_Attached files: ${files.map((a) => a.name).join(', ')}_`, '');
      if (images.length) lines.push(`_(${images.length} image${images.length === 1 ? '' : 's'} attached)_`, '');
      if (msg.content) lines.push(msg.content, '');
    } else {
      for (const part of msg.parts || []) {
        lines.push(`## ${part.providerName || part.provider} · ${part.model}`, '');
        if (part.content) lines.push(part.content, '');
        for (const img of part.images || []) {
          const size = img.width && img.height ? ` · ${img.width}×${img.height}` : '';
          lines.push(`_Generated picture${img.label ? ` · ${img.label}` : ''}${size}_`, '');
        }
        if (part.error) lines.push(`> Error: ${part.error}`, '');
      }
    }
  }
  return lines.join('\n');
}

function exportConversationMarkdown() {
  const conv = currentConversation();
  if (!conv || !conv.messages.length) {
    toast('Nothing to export in this chat yet');
    return;
  }
  const name = `${(conv.title || 'chat').replace(/[^\w\d-]+/g, '-').replace(/^-+|-+$/g, '').toLowerCase().slice(0, 40) || 'chat'}.md`;
  downloadFile(name, conversationToMarkdown(conv), 'text/markdown;charset=utf-8');
  toast('Chat exported as Markdown');
}

function exportAll() {
  downloadFile(`aihub-backup-${fileStamp()}.json`, JSON.stringify(snapshot(), null, 2), 'application/json');
  toast('Backup downloaded (keys not included)');
}

function importBackup(raw) {
  const data = typeof raw === 'string' ? JSON.parse(raw) : raw;
  if (!data || typeof data !== 'object' || !Array.isArray(data.conversations)) {
    throw new Error('Not an AI Hub backup file');
  }
  const existing = new Set(state.conversations.map((c) => c.id));
  let added = 0;
  for (const entry of data.conversations) {
    const conv = normalizeConversation(entry);
    if (!conv) continue;
    if (existing.has(conv.id)) conv.id = newId();
    existing.add(conv.id);
    state.conversations.push(conv);
    added += 1;
  }
  if (data.settings && typeof data.settings === 'object') {
    state.settings = normalizeSettings({ ...state.settings, ...data.settings });
    applyTheme();
    syncThemeButtons();
    syncSettingsInputs();
  }
  if (data.baseUrls && typeof data.baseUrls === 'object') {
    state.baseUrls = { ...state.baseUrls, ...data.baseUrls };
  }
  if (data.extraModels && typeof data.extraModels === 'object') {
    for (const [provider, list] of Object.entries(data.extraModels)) {
      if (Array.isArray(list)) state.extraModels[provider] = [...new Set([...(state.extraModels[provider] || []), ...list])];
    }
  }
  if (Array.isArray(data.favorites)) state.favorites = [...new Set([...state.favorites, ...data.favorites])];
  if (Array.isArray(data.prompts)) {
    const ids = new Set(state.prompts.map((p) => p.id));
    for (const entry of data.prompts) {
      if (!entry || typeof entry !== 'object' || typeof entry.text !== 'string' || !entry.text.trim()) continue;
      const prompt = { id: ids.has(String(entry.id)) ? newId() : String(entry.id || newId()), title: String(entry.title || '').slice(0, 60), text: entry.text.slice(0, 20000) };
      ids.add(prompt.id);
      state.prompts.push(prompt);
    }
    renderPromptList();
  }
  state.conversations.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  state.currentId = state.conversations[0]?.id || state.currentId;
  save();
  renderConversationList();
  renderConversation();
  updateModelButton();
  updateEmptyState();
  toast(`Imported ${added} chat${added === 1 ? '' : 's'}`);
}

// ---------------------------------------------------------------------------
// Attachments
// ---------------------------------------------------------------------------
function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error || new Error('could not read file'));
    reader.readAsDataURL(file);
  });
}

function resizeImage(dataUrl, maxDim) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const width = img.naturalWidth || 1;
      const height = img.naturalHeight || 1;
      const scale = Math.min(1, maxDim / Math.max(width, height));
      const w = Math.max(1, Math.round(width * scale));
      const hgt = Math.max(1, Math.round(height * scale));
      if (scale === 1 && dataUrl.length < 400 * 1024) {
        resolve(null); // already small enough — keep the original file and its format
        return;
      }
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = hgt;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(null);
        return;
      }
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, hgt);
      ctx.drawImage(img, 0, 0, w, hgt);
      try {
        resolve(canvas.toDataURL('image/jpeg', 0.86));
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => reject(new Error('not a readable image'));
    img.src = dataUrl;
  });
}

async function imageToAttachment(file) {
  if (file.size > MAX_IMAGE_BYTES) throw new Error('image is too large (max 12 MB)');
  const original = await readFileAsDataUrl(file);
  if (/gif|svg/i.test(file.type) && file.size < 1.5 * 1024 * 1024) {
    return {
      id: newId(),
      kind: 'image',
      name: file.name || 'image',
      mime: file.type || 'image/gif',
      dataUrl: original,
      size: file.size,
    };
  }
  const resized = await resizeImage(original, MAX_IMAGE_DIM).catch(() => null);
  return {
    id: newId(),
    kind: 'image',
    name: file.name || 'image',
    mime: resized ? 'image/jpeg' : file.type || 'image/png',
    dataUrl: resized || original,
    size: resized ? Math.round(resized.length * 0.75) : file.size,
  };
}

async function fileToAttachment(file) {
  const isImage = /^image\//i.test(file.type) || /\.(png|jpe?g|gif|webp|bmp|svg)$/i.test(file.name);
  if (isImage) return imageToAttachment(file);
  const isText = /^text\//i.test(file.type) || /json/.test(file.type || '') || TEXT_EXT.test(file.name);
  if (!isText) throw new Error('only images and text-based files are supported');
  if (file.size > MAX_TEXT_FILE_BYTES) throw new Error('file is too large (max 400 KB)');
  const text = await file.text();
  if (text.includes('\u0000')) throw new Error('not a text file');
  return {
    id: newId(),
    kind: 'text',
    name: file.name || 'file',
    mime: file.type || 'text/plain',
    text,
    size: file.size,
  };
}

async function addFiles(fileList) {
  const files = [...(fileList || [])];
  if (!files.length) return;
  let added = 0;
  for (const file of files) {
    if (pendingAttachments.length >= MAX_ATTACHMENTS) {
      toast(`Up to ${MAX_ATTACHMENTS} attachments per message`);
      break;
    }
    try {
      const att = await fileToAttachment(file);
      pendingAttachments.push(att);
      added += 1;
    } catch (err) {
      toast(`${file.name}: ${err?.message || err}`);
    }
  }
  if (added) renderPendingAttachments();
}

function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function renderPendingAttachments() {
  els.composerAttachments.innerHTML = '';
  els.composerAttachments.classList.toggle('hidden', pendingAttachments.length === 0);
  for (const att of pendingAttachments) {
    const chip = h('div', { class: 'attachment-chip', title: `${att.name}${formatBytes(att.size) ? ` · ${formatBytes(att.size)}` : ''}` });
    if (att.kind === 'image') chip.append(h('img', { src: att.dataUrl, alt: att.name }));
    else chip.append(h('div', { class: 'chip-icon', html: SVG.file }));
    chip.append(h('span', { class: 'chip-text', text: att.name }));
    chip.append(
      h('button', {
        class: 'chip-remove',
        type: 'button',
        title: 'Remove attachment',
        'aria-label': `Remove ${att.name}`,
        text: '×',
        onclick: () => {
          pendingAttachments = pendingAttachments.filter((a) => a !== att);
          renderPendingAttachments();
        },
      }),
    );
    els.composerAttachments.appendChild(chip);
  }
  renderAttachmentHint();
}

function openLightbox(dataUrl) {
  els.lightboxImg.src = dataUrl;
  els.lightbox.classList.remove('hidden');
}

function closeLightbox() {
  els.lightbox.classList.add('hidden');
  els.lightboxImg.removeAttribute('src');
}

function renderUserAttachments(attachments) {
  const wrap = h('div', { class: 'user-attachments' });
  for (const att of attachments) {
    if (att.kind === 'image') {
      wrap.append(
        h(
          'button',
          { class: 'user-image', type: 'button', title: att.name, 'aria-label': `Open image ${att.name}`, onclick: () => openLightbox(att.dataUrl) },
          h('img', { src: att.dataUrl, alt: att.name, loading: 'lazy' }),
        ),
      );
    } else {
      const chip = h('span', { class: 'user-file', title: att.name });
      chip.innerHTML = SVG.file;
      chip.append(document.createTextNode(att.name));
      wrap.append(chip);
    }
  }
  return wrap;
}

// ---------------------------------------------------------------------------
// Message rendering
// ---------------------------------------------------------------------------
function renderConversation() {
  stopSpeaking();
  partViews = new WeakMap();
  const conv = currentConversation();
  els.messages.innerHTML = '';
  updateDocumentTitle();
  const hasMessages = !!(conv && conv.messages.length);
  els.empty.classList.toggle('hidden', hasMessages);
  els.messages.classList.toggle('hidden', !hasMessages);
  updateEmptyState();
  if (!hasMessages) {
    editingIndex = -1;
    updateJumpButton();
    return;
  }
  conv.messages.forEach((msg, index) => {
    // Hidden messages (the synthetic "continue" nudge) feed the model but never show.
    if (msg.role === 'user' && msg.hidden && editingIndex !== index) return;
    appendMessageNode(msg, index);
  });
  scrollToBottom(true);
}

function updateDocumentTitle() {
  const conv = currentConversation();
  document.title =
    conv && conv.messages.length && conv.title && conv.title !== 'New chat'
      ? `${conv.title} — AI Hub`
      : 'AI Hub — every model, one chat';
}

function appendMessageNode(msg, index) {
  const conv = currentConversation();

  if (msg.role === 'user') {
    if (editingIndex === index) return appendUserEditor(msg, index);
    const col = h('div', { class: 'user-col' });
    if (msg.attachments?.length) col.append(renderUserAttachments(msg.attachments));
    if (msg.content) col.append(h('div', { class: 'bubble', text: msg.content }));
    const actions = h('div', { class: 'msg-actions user-actions' });
    actions.append(
      h('button', {
        type: 'button',
        text: 'Edit',
        title: 'Edit and resend this message',
        onclick: () => startEditing(index),
      }),
    );
    col.append(actions);
    const wrap = h('div', { class: 'msg user' }, col);
    els.messages.appendChild(wrap);
    return wrap;
  }

  const wrap = h('div', { class: 'msg assistant' });
  const multi = (msg.parts || []).length > 1;
  const parts = h('div', { class: `parts${multi ? ' multi' : ''}` });
  const isLast = !!(conv && conv.messages[conv.messages.length - 1] === msg);
  for (const part of msg.parts || []) {
    parts.appendChild(buildPartView(part, multi, msg, isLast && !state.streaming && multi));
  }
  wrap.appendChild(parts);

  if (isLast && !state.streaming) {
    const actions = h('div', { class: 'msg-actions' });
    actions.append(
      h('button', {
        type: 'button',
        html: `${SVG.regen}Regenerate`,
        onclick: regenerate,
      }),
    );
    const hasContent = (msg.parts || []).some((p) => p.content);
    if (hasContent) {
      actions.append(
        h('button', {
          type: 'button',
          html: `${SVG.cont}Continue`,
          title: 'Ask the model to keep going from where it stopped',
          onclick: continueAnswer,
        }),
      );
    }
    wrap.appendChild(actions);
  }

  els.messages.appendChild(wrap);
  return wrap;
}

function appendUserEditor(msg, index) {
  const col = h('div', { class: 'user-col editor-col' });
  if (msg.attachments?.length) col.append(renderUserAttachments(msg.attachments));

  const ta = h('textarea', { class: 'edit-input', value: msg.content || '', rows: Math.min(10, Math.max(2, (msg.content || '').split('\n').length + 1)) });
  const cancel = h('button', {
    class: 'btn-soft',
    type: 'button',
    text: 'Cancel',
    onclick: () => {
      editingIndex = -1;
      renderConversation();
    },
  });
  const submit = h('button', {
    class: 'btn-primary sm',
    type: 'button',
    text: 'Save & send',
    onclick: () => submitEdit(index, ta.value),
  });
  ta.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      submitEdit(index, ta.value);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      editingIndex = -1;
      renderConversation();
    }
  });
  col.append(ta, h('div', { class: 'edit-actions' }, cancel, submit));
  const wrap = h('div', { class: 'msg user' }, col);
  els.messages.appendChild(wrap);
  requestAnimationFrame(() => {
    ta.focus();
    ta.setSelectionRange(ta.value.length, ta.value.length);
  });
  return wrap;
}

function startEditing(index) {
  if (state.streaming) return;
  const conv = currentConversation();
  if (!conv || !conv.messages[index] || conv.messages[index].role !== 'user') return;
  editingIndex = index;
  renderConversation();
}

// ---------------------------------------------------------------------------
// Read aloud (speech synthesis)
// ---------------------------------------------------------------------------
let speaking = null;

function speechText(markdown) {
  return String(markdown || '')
    .replace(/```[\s\S]*?```/g, ' code block. ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/https?:\/\/\S+/g, 'link')
    .replace(/[*_#>~|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function stopSpeaking() {
  const synth = window.speechSynthesis;
  try {
    synth?.cancel();
  } catch {
    /* ignore */
  }
  if (speaking?.btn) {
    speaking.btn.classList.remove('active');
    speaking.btn.textContent = 'Read';
  }
  speaking = null;
}

function speakPart(part, btn) {
  const synth = window.speechSynthesis;
  if (!synth || typeof SpeechSynthesisUtterance === 'undefined') {
    toast('Read aloud is not available in this browser');
    return;
  }
  if (speaking && speaking.part === part) {
    stopSpeaking();
    return;
  }
  stopSpeaking();
  const text = speechText(part.content);
  if (!text) {
    toast('Nothing to read yet');
    return;
  }
  const utter = new SpeechSynthesisUtterance(text.slice(0, 6000));
  utter.rate = 1.02;
  utter.onend = () => {
    if (speaking?.part === part) stopSpeaking();
  };
  utter.onerror = () => {
    if (speaking?.part === part) stopSpeaking();
  };
  speaking = { part, btn };
  btn.classList.add('active');
  btn.textContent = 'Stop';
  synth.speak(utter);
}

// Each provider gets a stable colour, used for the little dots in front of
// model names so answers are recognisable at a glance.
function providerHue(id) {
  let hash = 0;
  for (const ch of String(id || '')) hash = (hash * 31 + ch.charCodeAt(0)) % 360;
  return hash;
}

function fileSafeName(text) {
  return String(text || 'image').replace(/[^a-z0-9._-]+/gi, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'image';
}

// A picture made by the local image generator: shown in the chat with Save and
// Edit (Edit puts it in the message box so the next prompt can change it, like
// editing a photo in a chat).
function buildGeneratedImage(part, image) {
  const fig = h('figure', { class: 'gen-image' });
  const img = h('img', {
    src: image.dataUrl,
    alt: `Picture generated with ${image.label || part.model}`,
    title: 'Click to view larger',
  });
  img.addEventListener('click', () => openLightbox(image.dataUrl));
  fig.append(img);

  const metaBits = [image.label || part.model];
  if (image.width && image.height) metaBits.push(`${image.width}×${image.height}`);
  if (image.edited) metaBits.push('edited photo');
  if (image.ms) metaBits.push(`${(image.ms / 1000).toFixed(0)}s`);
  const bar = h('figcaption', { class: 'gen-image-bar' });
  bar.append(h('span', { class: 'gen-image-meta', text: metaBits.filter(Boolean).join(' · ') }));

  const fileName = `ai-hub-${fileSafeName(image.model || part.model)}-${image.seed ?? Date.now()}.png`;
  const tools = h('span', { class: 'gen-image-tools' });
  tools.append(
    h('button', {
      type: 'button',
      text: 'Save',
      title: 'Save this picture to your Mac',
      onclick: () => {
        const a = document.createElement('a');
        a.href = image.dataUrl;
        a.download = fileName;
        document.body.append(a);
        a.click();
        a.remove();
      },
    }),
    h('button', {
      type: 'button',
      text: 'Edit',
      title: 'Attach this picture to your next message and describe the change',
      onclick: () => {
        if (pendingAttachments.length >= MAX_ATTACHMENTS) {
          toast(`Up to ${MAX_ATTACHMENTS} attachments per message`);
          return;
        }
        pendingAttachments.push({
          id: newId(),
          kind: 'image',
          name: fileName,
          mime: 'image/png',
          dataUrl: image.dataUrl,
          size: Math.round(image.dataUrl.length * 0.75),
        });
        renderPendingAttachments();
        els.input.focus();
        toast('Picture attached — describe the change you want');
      },
    }),
  );
  bar.append(tools);
  fig.append(bar);
  return fig;
}

function buildPartView(part, framed, assistant, canRetry) {
  const root = h('div', { class: `part${framed ? ' framed' : ''}` });

  const label = part.providerName ? `${part.providerName} · ${part.model}` : part.model || 'model';
  const dot = h('i', { class: 'part-dot' });
  dot.style.background = `hsl(${providerHue(part.provider)} 72% 58%)`;
  const name = h('span', { class: 'part-model', text: label, title: label });
  const status = h('span', { class: 'part-status' });
  const head = h('div', { class: 'part-head' }, h('span', { class: 'part-id' }, dot, name), status);

  const reasoningBody = h('div', { class: 'reasoning-body' });
  const reasoning = h('details', { class: 'reasoning hidden' }, h('summary', { text: 'Reasoning' }), reasoningBody);
  const progress = h('div', { class: 'part-progress hidden' });
  const images = h('div', { class: 'part-images' });
  const body = h('div', { class: 'md' });
  const error = h('div', { class: 'error hidden' });
  const actions = h('div', { class: 'actions' });

  const readBtn = h('button', {
    type: 'button',
    text: 'Read',
    title: 'Read this answer aloud',
    onclick: () => speakPart(part, readBtn),
  });
  actions.append(
    h('button', {
      type: 'button',
      text: 'Copy',
      onclick: () => copyText(part.content || '', 'Copied'),
    }),
    readBtn,
  );
  if (canRetry) {
    actions.append(
      h('button', {
        type: 'button',
        html: `${SVG.regen}Retry`,
        title: 'Ask this model again',
        onclick: () => retryPart(assistant, part),
      }),
    );
  }

  root.append(head, reasoning, progress, images, body, error, actions);
  partViews.set(part, { root, status, reasoning, reasoningBody, progress, images, imagesShown: 0, body, error, part });
  updatePartView(part);
  return root;
}

function updatePartView(part) {
  const view = partViews.get(part);
  if (!view) return;

  view.body.classList.toggle('streaming', !part.done);
  if (part.content) {
    view.body.innerHTML = renderMarkdown(part.content);
  } else if (!part.done && !part.error) {
    view.body.innerHTML = '<span class="typing"><i></i><i></i><i></i></span>';
  } else {
    view.body.innerHTML = '';
  }

  if (part.reasoning) {
    view.reasoning.classList.remove('hidden');
    if (view.reasoningBody.textContent !== part.reasoning) view.reasoningBody.textContent = part.reasoning;
    if (!part.done) view.reasoning.open = false;
  } else {
    view.reasoning.classList.add('hidden');
  }

  if (part.statusText && !part.done) {
    view.progress.textContent = part.statusText;
    view.progress.classList.remove('hidden');
  } else {
    view.progress.classList.add('hidden');
    view.progress.textContent = '';
  }

  const pics = Array.isArray(part.images) ? part.images : [];
  if (pics.length !== view.imagesShown) {
    view.images.innerHTML = '';
    for (const image of pics) view.images.append(buildGeneratedImage(part, image));
    view.imagesShown = pics.length;
  }

  if (part.error) {
    view.error.textContent = part.error;
    view.error.classList.remove('hidden');
  } else {
    view.error.classList.add('hidden');
    view.error.textContent = '';
  }

  if (!part.done) {
    view.status.className = 'part-status streaming';
    view.status.textContent = part.startedAt ? `${((performance.now() - part.startedAt) / 1000).toFixed(1)}s` : '';
  } else {
    view.status.className = 'part-status';
    if (part.stopped) view.status.textContent = 'stopped';
    else if (part.error) view.status.textContent = 'error';
    else if (part.ms) {
      const seconds = (part.ms / 1000).toFixed(1);
      const words = part.content ? part.content.trim().split(/\s+/).length : 0;
      const pics = Array.isArray(part.images) ? part.images.length : 0;
      view.status.textContent = pics
        ? `${seconds}s · ${pics === 1 ? '1 image' : `${pics} images`}`
        : words > 3
          ? `${seconds}s · ${words} words`
          : `${seconds}s`;
    } else view.status.textContent = '';
  }
}

// Keeps the elapsed timer ticking while an answer streams, even if the
// provider is quiet for a few seconds.
const activeParts = new Set();
let streamTicker = 0;

function ensureStreamTicker() {
  if (streamTicker) return;
  streamTicker = setInterval(() => {
    for (const part of activeParts) {
      const view = partViews.get(part);
      if (view && !part.done && part.startedAt) {
        view.status.className = 'part-status streaming';
        view.status.textContent = `${((performance.now() - part.startedAt) / 1000).toFixed(1)}s`;
      }
    }
    if (!activeParts.size) {
      clearInterval(streamTicker);
      streamTicker = 0;
    }
  }, 200);
}

const pendingParts = new Set();
let renderFrame = 0;
let renderTimer = 0;

function flushPartRenders() {
  if (renderFrame) {
    cancelAnimationFrame(renderFrame);
    renderFrame = 0;
  }
  if (renderTimer) {
    clearTimeout(renderTimer);
    renderTimer = 0;
  }
  if (!pendingParts.size) return;
  const parts = [...pendingParts];
  pendingParts.clear();
  for (const p of parts) updatePartView(p);
  scrollToBottom(false);
}

function schedulePartRender(part) {
  pendingParts.add(part);
  if (renderFrame || renderTimer) return;
  renderFrame = requestAnimationFrame(flushPartRenders);
  // Background tabs throttle animation frames; this keeps text flowing anyway.
  renderTimer = setTimeout(flushPartRenders, 50);
}

function scrollToBottom(force) {
  const el = els.messages;
  const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
  if (force || distance < 160) el.scrollTo({ top: el.scrollHeight, behavior: 'instant' });
  updateJumpButton();
}

function updateJumpButton() {
  const el = els.messages;
  const show = !el.classList.contains('hidden') && el.scrollHeight - el.scrollTop - el.clientHeight > 240;
  els.jumpBtn.classList.toggle('hidden', !show);
}

// ---------------------------------------------------------------------------
// Sending & streaming
// ---------------------------------------------------------------------------
function makePart(model) {
  return {
    key: model.key,
    provider: model.providerId,
    providerName: model.providerName,
    model: model.model,
    content: '',
    reasoning: '',
    images: [],
    statusText: '',
    error: null,
    ms: 0,
    done: false,
    stopped: false,
    startedAt: performance.now(),
  };
}

function userMessageForApi(msg) {
  const segments = [];
  if (msg.content) segments.push(msg.content);
  for (const att of msg.attachments || []) {
    if (att.kind === 'text') segments.push(`File: ${att.name}\n\`\`\`\n${att.text}\n\`\`\``);
  }
  return segments.join('\n\n');
}

function historyFor(conv, modelKey, upTo) {
  const out = [];
  for (const msg of conv.messages) {
    if (msg === upTo) break;
    if (msg.role === 'user') {
      const entry = { role: 'user', content: userMessageForApi(msg) };
      const images = (msg.attachments || []).filter((a) => a.kind === 'image').map((a) => a.dataUrl);
      if (images.length) entry.images = images;
      if (entry.content || entry.images) out.push(entry);
    } else if (msg.role === 'assistant') {
      const parts = (msg.parts || []).filter((p) => p.content && !p.error);
      const mine = parts.find((p) => p.key === modelKey) || parts[0];
      if (mine) out.push({ role: 'assistant', content: mine.content });
    }
  }
  return out;
}

async function readError(res) {
  try {
    const data = await res.json();
    if (data?.error) return String(data.error);
  } catch {
    /* ignore */
  }
  return `Request failed (${res.status})`;
}

const SERVER_DOWN_MESSAGE =
  "Can't reach the AI Hub server. Start the app (press Run in FreeMilk, or run `npm start` in the project folder), then hit Regenerate.";

class ServerUnreachableError extends Error {
  constructor(message) {
    super(message || 'Server unreachable');
    this.name = 'ServerUnreachableError';
    this.serverUnreachable = true;
  }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Talks to a local Ollama / LM Studio straight from the browser when this page
// is served from another computer (published site) and the server can't see it.
async function streamDirect(conv, part, assistant, signal) {
  const base = directBase(part.provider);
  const messages = [];
  const system = (conv.system || '').trim() || (state.settings.defaultSystem || '').trim();
  if (system) messages.push({ role: 'system', content: system });
  for (const m of historyFor(conv, part.key, assistant)) {
    if (!m.images?.length) {
      messages.push({ role: m.role, content: m.content });
      continue;
    }
    const blocks = [];
    if (m.content) blocks.push({ type: 'text', text: m.content });
    for (const url of m.images) blocks.push({ type: 'image_url', image_url: { url } });
    messages.push({ role: m.role, content: blocks });
  }
  const payload = { model: part.model, messages, stream: true };
  if (Number.isFinite(state.settings.temperature)) payload.temperature = state.settings.temperature;
  if (Number.isFinite(state.settings.maxTokens) && state.settings.maxTokens > 0) payload.max_tokens = state.settings.maxTokens;

  let res;
  try {
    res = await fetch(`${base}/chat/completions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
      signal,
    });
  } catch (err) {
    if (err?.name === 'AbortError' || signal?.aborted) throw err;
    if (!SERVER_SEES_LOCAL) {
      const example = part.provider === 'lmstudio' ? 'http://10.0.0.151:1234/v1' : 'http://10.0.0.151:11434/v1';
      throw new Error(
        `${part.providerName || 'The local model'} isn't answering at ${directOrigin(part.provider) || base}. ` +
          `On a phone "localhost" is the phone itself — open AI Hub at your computer's Wi-Fi address instead (for example http://10.0.0.151:5173), ` +
          `or set ${part.providerName || 'its'} Base URL in Settings to your computer's address (for example ${example}), then Refresh models.`,
      );
    }
    throw new Error(
      `${part.providerName || 'The local model'} isn't answering at ${directOrigin(part.provider) || base}. Start it on this computer, then try again.`,
    );
  }
  if (!res.ok) {
    let message = `${part.providerName || 'The local model'} answered ${res.status}`;
    try {
      const j = await res.json();
      const raw = typeof j?.error === 'string' ? j.error : j?.error?.message;
      if (raw) message = String(raw);
    } catch {
      /* not JSON */
    }
    if (res.status === 404) {
      message = `${part.providerName || 'It'} doesn't have the model "${part.model}" yet — ${message}. Pull it, or pick another model.`;
    }
    throw new Error(message);
  }
  if (!res.body) throw new Error('Empty response');

  try {
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let nl;
      while ((nl = buffer.indexOf('\n')) >= 0) {
        const line = buffer.slice(0, nl).trim();
        buffer = buffer.slice(nl + 1);
        if (!line.startsWith('data:')) continue;
        const data = line.slice(5).trim();
        if (!data || data === '[DONE]') continue;
        let evt;
        try {
          evt = JSON.parse(data);
        } catch {
          continue;
        }
        const delta = evt?.choices?.[0]?.delta || {};
        const reasoning = delta.reasoning_content ?? delta.reasoning;
        if (typeof reasoning === 'string' && reasoning) {
          part.reasoning += reasoning;
          schedulePartRender(part);
        }
        if (typeof delta.content === 'string' && delta.content) {
          part.content += delta.content;
          schedulePartRender(part);
        }
      }
    }
  } catch (err) {
    if (err?.name === 'AbortError' || signal?.aborted) throw err;
    throw new Error('The local model stopped answering before the reply finished. Try again.');
  }
}

// On the published site the app's server runs in the cloud, so its "Ollama
// isn't answering at http://localhost:11434" is about the cloud machine, not
// the user's own computer. Say what actually works, with a phone in mind.
function remoteLocalError(part, message) {
  if (SERVER_SEES_LOCAL) return '';
  const provider = providerById(part.provider);
  if (!provider?.local) return '';
  if (!/isn't answering|not answering|couldn't connect|could not reach|failed to fetch|fetch failed|networkerror|load failed/i.test(message)) return '';
  const example = part.provider === 'lmstudio' ? 'http://10.0.0.151:1234/v1' : 'http://10.0.0.151:11434/v1';
  const name = provider.name.replace(/\s*\(.*?\)\s*/g, '').trim() || provider.name;
  return (
    `${name} runs on your own computer, and this site's cloud server can't see it. ` +
    `On a phone: join the same Wi-Fi and open AI Hub at your computer's address (for example http://10.0.0.151:5173). ` +
    `Or set ${name}'s Base URL in Settings to your computer's address (for example ${example}), then Refresh models.`
  );
}

async function streamPart(conv, part, assistant, signal) {
  const started = performance.now();
  part.startedAt = started;
  activeParts.add(part);
  ensureStreamTicker();
  const body = JSON.stringify({
    provider: part.provider,
    model: part.model,
    apiKey: state.keys[part.provider] || '',
    baseUrl: state.baseUrls[part.provider] || '',
    system: (conv.system || '').trim() || (state.settings.defaultSystem || '').trim(),
    temperature: Number.isFinite(state.settings.temperature) ? state.settings.temperature : undefined,
    maxTokens: Number.isFinite(state.settings.maxTokens) ? state.settings.maxTokens : undefined,
    messages: historyFor(conv, part.key, assistant),
  });
  const isAbort = (err) => err?.name === 'AbortError' || !!signal?.aborted;
  let gotBytes = false;

  try {
    if (state.localStatus[part.provider]?.direct && directBase(part.provider)) {
      await streamDirect(conv, part, assistant, signal);
    } else {
    const request = () =>
      fetch('/api/chat', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        signal,
        body,
      });

    let res;
    try {
      res = await request();
    } catch (err) {
      if (isAbort(err)) throw err;
      // The connection itself failed before the server answered (usually the local
      // server is restarting). Retrying once is safe: nothing was sent to a provider.
      await sleep(800);
      if (signal?.aborted) {
        const abort = new Error('Aborted');
        abort.name = 'AbortError';
        throw abort;
      }
      try {
        res = await request();
      } catch (err2) {
        if (isAbort(err2)) throw err2;
        throw new ServerUnreachableError(err2?.message || String(err2));
      }
    }

    if (!res.ok) throw new Error(await readError(res));
    if (!res.body) throw new Error('Empty response');

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    for (;;) {
      const { value, done } = await reader.read();
      if (value && value.byteLength) gotBytes = true;
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let nl;
      while ((nl = buffer.indexOf('\n')) >= 0) {
        const line = buffer.slice(0, nl).trim();
        buffer = buffer.slice(nl + 1);
        if (!line) continue;
        let event;
        try {
          event = JSON.parse(line);
        } catch {
          continue;
        }
        if (event.type === 'text') {
          part.content += event.text;
          schedulePartRender(part);
        } else if (event.type === 'reasoning') {
          part.reasoning += event.text;
          schedulePartRender(part);
        } else if (event.type === 'status') {
          part.statusText = event.text || '';
          schedulePartRender(part);
        } else if (event.type === 'image') {
          if (typeof event.dataUrl === 'string' && /^data:image\//i.test(event.dataUrl)) {
            if (!Array.isArray(part.images)) part.images = [];
            part.images.push({
              dataUrl: event.dataUrl,
              width: Number.isFinite(event.width) ? event.width : 0,
              height: Number.isFinite(event.height) ? event.height : 0,
              model: typeof event.model === 'string' ? event.model : part.model,
              label: typeof event.label === 'string' ? event.label : '',
              seed: Number.isFinite(event.seed) ? event.seed : null,
              edited: !!event.edited,
              ms: Number.isFinite(event.ms) ? event.ms : 0,
            });
          }
          part.statusText = '';
          schedulePartRender(part);
        } else if (event.type === 'error') {
          const message = event.message || 'Provider returned an error';
          part.error = remoteLocalError(part, message) || message;
          schedulePartRender(part);
        }
      }
    }
    }
  } catch (err) {
    if (isAbort(err)) {
      part.stopped = true;
    } else if (err?.serverUnreachable) {
      part.error = SERVER_DOWN_MESSAGE;
    } else {
      const message = err?.message || String(err);
      const network = /load failed|failed to fetch|networkerror|network request failed/i.test(message);
      if (network) {
        // Dropped mid-answer: regenerate finishes it. Dropped before anything came
        // back: the server itself is not answering.
        part.error = gotBytes ? 'Connection lost before the answer finished. Regenerate to try again.' : SERVER_DOWN_MESSAGE;
      } else {
        part.error = message;
      }
    }
  } finally {
    activeParts.delete(part);
    part.ms = Math.round(performance.now() - started);
    part.done = true;
    schedulePartRender(part);
  }
}

async function runAssistant(conv, assistant) {
  stopSpeaking();
  const controller = new AbortController();
  state.abort = controller;
  state.streaming = true;
  editingIndex = -1;
  renderConversation();
  renderConversationList();
  updateComposer();
  scrollToBottom(true);

  await Promise.all(assistant.parts.map((part) => streamPart(conv, part, assistant, controller.signal)));

  state.streaming = false;
  state.abort = null;
  conv.updatedAt = Date.now();
  rememberRecent(assistant.parts.map((p) => p.key));
  save();
  updateComposer();
  renderConversation();
  renderConversationList();
}

async function sendMessage() {
  if (state.streaming) return;
  const text = els.input.value.trim();
  const attachments = pendingAttachments.slice();
  if (!text && !attachments.length) return;

  const conv = ensureConversation();
  const targets = selectedModels(conv);
  if (!targets.length) {
    toast('Choose a model first');
    openModelPanel();
    return;
  }

  conv.messages.push({ role: 'user', content: text, attachments });
  if (!conv.title || conv.title === 'New chat') {
    const fromText = text || attachments.map((a) => a.name).join(', ');
    conv.title = fromText.replace(/\s+/g, ' ').slice(0, 56);
  }
  conv.updatedAt = Date.now();

  const assistant = { role: 'assistant', parts: targets.map(makePart) };
  conv.messages.push(assistant);

  els.input.value = '';
  conv.draft = '';
  pendingAttachments = [];
  renderPendingAttachments();
  autosizeInput();
  save();

  await runAssistant(conv, assistant);
}

async function submitEdit(index, rawText) {
  if (state.streaming) return;
  const conv = currentConversation();
  const original = conv?.messages[index];
  if (!original || original.role !== 'user') return;
  const text = rawText.trim();
  const attachments = original.attachments || [];
  if (!text && !attachments.length) return;
  const targets = selectedModels(conv);
  if (!targets.length) {
    toast('Choose a model first');
    return;
  }

  conv.messages.splice(index);
  conv.messages.push({ role: 'user', content: text, attachments });
  if (index === 0) {
    const fromText = text || attachments.map((a) => a.name).join(', ');
    conv.title = fromText.replace(/\s+/g, ' ').slice(0, 56) || conv.title;
  }
  const assistant = { role: 'assistant', parts: targets.map(makePart) };
  conv.messages.push(assistant);
  conv.updatedAt = Date.now();
  editingIndex = -1;
  save();
  await runAssistant(conv, assistant);
}

// Keeps a long answer going when the model stopped early (token limit, "…", etc.).
async function continueAnswer() {
  if (state.streaming) return;
  const conv = currentConversation();
  if (!conv || !conv.messages.length) return;
  const last = conv.messages[conv.messages.length - 1];
  if (last.role !== 'assistant') return;
  const targets = selectedModels(conv);
  if (!targets.length) {
    toast('Choose a model first');
    openModelPanel();
    return;
  }
  // The nudge is a real user turn for the model, but hidden in the transcript.
  conv.messages.push({
    role: 'user',
    content: 'Continue from exactly where you left off. Do not repeat anything you already wrote.',
    hidden: true,
    attachments: [],
  });
  const assistant = { role: 'assistant', parts: targets.map(makePart) };
  conv.messages.push(assistant);
  conv.updatedAt = Date.now();
  save();
  await runAssistant(conv, assistant);
}

async function regenerate() {
  if (state.streaming) return;
  const conv = currentConversation();
  if (!conv || !conv.messages.length) return;
  const last = conv.messages[conv.messages.length - 1];
  if (last.role === 'assistant') conv.messages.pop();
  if (!conv.messages.length || conv.messages[conv.messages.length - 1].role !== 'user') {
    renderConversation();
    return;
  }
  const targets = selectedModels(conv);
  if (!targets.length) {
    toast('Choose a model first');
    openModelPanel();
    return;
  }
  const assistant = { role: 'assistant', parts: targets.map(makePart) };
  conv.messages.push(assistant);
  save();
  await runAssistant(conv, assistant);
}

async function retryPart(assistant, part) {
  if (state.streaming) return;
  const conv = currentConversation();
  if (!conv) return;
  const controller = new AbortController();
  state.abort = controller;
  state.streaming = true;
  Object.assign(part, { content: '', reasoning: '', error: null, ms: 0, done: false, stopped: false, startedAt: performance.now() });
  renderConversation();
  updateComposer();
  await streamPart(conv, part, assistant, controller.signal);
  state.streaming = false;
  state.abort = null;
  conv.updatedAt = Date.now();
  save();
  updateComposer();
  renderConversation();
}

function stopStreaming() {
  if (state.abort) state.abort.abort();
}

function updateComposer() {
  const busy = state.streaming;
  els.sendBtn.classList.toggle('stop', busy);
  els.sendBtn.innerHTML = busy ? SVG.stop : SVG.send;
  els.sendBtn.type = busy ? 'button' : 'submit';
  els.sendBtn.setAttribute('aria-label', busy ? 'Stop generating' : 'Send message');
  els.sendBtn.title = busy ? 'Stop generating' : 'Send';
  els.input.placeholder = busy ? 'Generating…' : 'Message AI Hub…';
}

function autosizeInput() {
  const el = els.input;
  el.style.height = 'auto';
  el.style.height = `${Math.min(el.scrollHeight, 220)}px`;
}

// ---------------------------------------------------------------------------
// Empty state
// ---------------------------------------------------------------------------
function updateEmptyState() {
  const cloudKey = state.providers.some((p) => p.requiresKey && (state.keys[p.id] || p.hasEnvKey));
  const localUp = state.providers.find((p) => localReady(p) && (state.liveModels[p.id] || []).length > 0);
  els.empty.classList.toggle('setup', !cloudKey && !localUp);

  let text;
  if (cloudKey) {
    text = 'Ask anything. Switch between Claude, GPT, Gemini, DeepSeek, Grok, local models and more — without leaving this window.';
  } else if (localUp) {
    text = `${localUp.name} is ready ${LOCAL_PAGE ? 'on this Mac' : 'on this computer'} — ask anything. Add an API key in Settings to also chat with Claude, GPT, Gemini, DeepSeek and more.`;
  } else {
    const ollama = providerById('ollama');
    text =
      ollama && ollama.installed !== false
        ? 'Add an API key in Settings to start — or chat with a local model through Ollama. Keys stay in this browser.'
        : 'Add an API key in Settings to start. Keys stay in this browser and only go to the provider you choose.';
  }
  els.emptySub.textContent = text;
  els.emptySetupBtn.textContent = cloudKey ? 'Manage API keys' : 'Set up API keys';
}

function renderSuggestions() {
  els.suggestions.innerHTML = '';
  for (const text of SUGGESTIONS) {
    els.suggestions.append(
      h('button', {
        type: 'button',
        class: 'suggestion',
        text,
        onclick: () => {
          els.input.value = text;
          autosizeInput();
          els.input.focus();
        },
      }),
    );
  }
}

// ---------------------------------------------------------------------------
// Model picker panel
// ---------------------------------------------------------------------------
function updateModelButton() {
  const conv = currentConversation();
  const targets = selectedModels(conv);
  const comparing = targets.length > 1;
  els.modelDot.classList.toggle('compare', comparing);
  renderAttachmentHint();
  if (!targets.length) {
    els.modelBtnLabel.textContent = 'Choose a model';
    return;
  }
  els.modelBtnLabel.textContent = comparing
    ? `Compare · ${targets.length} models`
    : `${targets[0].providerName} · ${targets[0].label || targets[0].model}`;
}

function openModelPanel() {
  const conv = ensureConversation();
  els.compareToggle.checked = !!conv.compare;
  els.modelSearch.value = '';
  renderModelList();
  updateModelPanelHint();
  els.modelPanel.classList.remove('hidden');
  els.modelBtn.setAttribute('aria-expanded', 'true');
  toggleChatMenu(false);
  els.modelSearch.focus();
}

function closeModelPanel() {
  els.modelPanel.classList.add('hidden');
  els.modelBtn.setAttribute('aria-expanded', 'false');
}

function toggleModelPanel() {
  if (els.modelPanel.classList.contains('hidden')) openModelPanel();
  else closeModelPanel();
}

function updateModelPanelHint() {
  const conv = currentConversation();
  const targets = selectedModels(conv);
  els.modelPanelHint.textContent =
    targets.length > 1 ? `${targets.length} models selected` : targets.length === 1 ? 'One model selected' : 'No model selected';
}

function toggleFavorite(key) {
  if (state.favorites.includes(key)) state.favorites = state.favorites.filter((k) => k !== key);
  else state.favorites = [key, ...state.favorites];
  save();
  renderModelList();
}

function buildModelRow(entry, selected, options = {}) {
  const provider = providerById(entry.providerId);
  const row = h('div', {
    class: `model-row${selected.has(entry.key) ? ' selected' : ''}`,
    role: 'option',
    'aria-selected': selected.has(entry.key) ? 'true' : 'false',
  });
  row.append(h('span', { class: 'model-check', html: SVG.check }));
  const shownName = entry.label || entry.model;
  row.append(
    h('span', {
      class: 'model-id',
      text: shownName,
      title: options.showProvider ? `${entry.providerName} · ${shownName}` : shownName,
    }),
  );

  if (options.showProvider) {
    row.append(h('span', { class: 'model-tag', text: entry.providerName }));
  } else if (provider && !providerHasKey(provider)) {
    row.append(h('span', { class: 'model-tag', text: 'no key' }));
  }

  const fav = state.favorites.includes(entry.key);
  row.append(
    h('button', {
      class: `star-btn${fav ? ' active' : ''}`,
      type: 'button',
      title: fav ? 'Remove from favorites' : 'Add to favorites',
      'aria-label': fav ? 'Remove from favorites' : 'Add to favorites',
      html: SVG.star,
      onclick: (e) => {
        e.stopPropagation();
        toggleFavorite(entry.key);
      },
    }),
  );
  row.addEventListener('click', () => toggleModel(entry.key));
  return row;
}

function renderModelList() {
  const conv = currentConversation();
  const query = els.modelSearch.value.trim().toLowerCase();
  const models = allModels();
  const byKey = new Map(models.map((m) => [m.key, m]));
  const selected = new Set(selectedModels(conv).map((m) => m.key));
  els.modelList.innerHTML = '';
  let shown = 0;

  const matches = (entry) => !query || entry.model.toLowerCase().includes(query) || entry.providerName.toLowerCase().includes(query);

  const addShortcutGroup = (title, keys) => {
    const entries = keys.map((k) => byKey.get(k)).filter((e) => e && matches(e));
    if (!entries.length) return;
    const group = h('div', { class: 'group' }, h('div', { class: 'group-title' }, h('span', { text: title })));
    for (const entry of entries) {
      group.append(buildModelRow(entry, selected, { showProvider: true }));
      shown += 1;
    }
    els.modelList.append(group);
  };

  addShortcutGroup('Favorites', state.favorites);
  addShortcutGroup(
    'Recent',
    state.recent.filter((k) => !state.favorites.includes(k)),
  );

  for (const provider of state.providers) {
    const entries = models.filter((m) => m.providerId === provider.id && matches(m));

    let badge = '';
    if (provider.requiresKey) {
      if (!providerHasKey(provider)) badge = 'needs key';
      else if (!state.keys[provider.id] && provider.hasEnvKey) badge = 'key from .env';
    } else if (provider.local) {
      const status = state.localStatus[provider.id];
      const customUnset = provider.id === 'custom' && !state.baseUrls[provider.id];
      if (!customUnset && (!status || status.reachable === false)) {
        if (provider.id === 'custom') badge = 'not running';
        else if (!SERVER_SEES_LOCAL) badge = 'on your computer';
        else badge = provider.installed === false ? 'not installed' : 'not running';
      }
    }

    const gdot = h('i', { class: 'group-dot' });
    gdot.style.background = `hsl(${providerHue(provider.id)} 72% 58%)`;
    const title = h('div', { class: 'group-title' }, h('span', { class: 'group-name' }, gdot, h('span', { text: provider.name })));
    if (badge) title.append(h('span', { class: 'no-key', text: badge }));

    if (!entries.length) {
      // Local providers with nothing to offer get a one-line hint instead of an
      // empty group; cloud providers without models are simply hidden.
      if (!provider.local) continue;
      if (provider.id === 'custom' && !state.baseUrls[provider.id]) continue;
      if (query && !provider.name.toLowerCase().includes(query)) continue;
      let hint;
      if (state.localStatus[provider.id]?.reachable) hint = 'No models installed yet';
      else if (provider.id === 'custom') hint = 'Set its Base URL in Settings — or paste its address in the box below';
      else if (!SERVER_SEES_LOCAL)
        hint = `Runs on your computer. On a phone, open AI Hub at your computer's Wi-Fi address (e.g. http://10.0.0.151:5173), or set ${provider.name}'s Base URL in Settings to your computer's address, then Refresh models.`;
      else if (provider.installed === false)
        hint = provider.image
          ? 'Not installed on this Mac — run "uv tool install mflux" in Terminal, then Refresh models'
          : 'Not installed on this Mac';
      else hint = 'Not running — start it, then Refresh models';
      els.modelList.append(h('div', { class: 'group' }, title, h('div', { class: 'group-hint', text: hint })));
      shown += 1;
      continue;
    }

    const group = h('div', { class: 'group' }, title);
    for (const entry of entries) {
      group.append(buildModelRow(entry, selected));
      shown += 1;
    }
    els.modelList.append(group);
  }

  if (!shown) {
    els.modelList.append(
      h('div', { class: 'panel-empty', text: query ? 'No models match that search.' : 'No models yet — add one below.' }),
    );
  }
  updateModelPanelHint();
}

function toggleModel(key) {
  const conv = ensureConversation();
  const current = selectedModels(conv).map((m) => m.key);

  if (!conv.compare) {
    conv.selected = [key];
    save();
    updateModelButton();
    renderModelList();
    closeModelPanel();
    // Picking a cloud model without a key would only fail on send — send the
    // user straight to the place where they can paste one.
    const provider = providerById(key.split('|')[0]);
    if (provider && provider.requiresKey && !providerHasKey(provider)) {
      toast(`Add an API key for ${provider.name} in Settings`);
      openSettings();
    }
    return;
  }

  const set = new Set(current);
  if (set.has(key) && set.size > 1) set.delete(key);
  else set.add(key);
  conv.selected = [...set];
  save();
  updateModelButton();
  renderModelList();
}

async function refreshModels() {
  const providers = state.providers.filter(
    (p) =>
      (p.requiresKey ? !!state.keys[p.id] || !!p.hasEnvKey : p.installed !== false || !!state.baseUrls[p.id]) &&
      (p.id !== 'custom' || state.baseUrls[p.id]),
  );
  if (!providers.length) {
    toast(state.providers.some((p) => p.requiresKey) ? 'Add a key for a provider first' : 'Nothing to refresh yet');
    return;
  }
  els.refreshModelsBtn.disabled = true;
  els.refreshModelsBtn.textContent = 'Refreshing…';
  let updated = 0;
  let failed = 0;
  let firstError = '';
  await Promise.all(
    providers.map(async (p) => {
      if (p.local && !SERVER_SEES_LOCAL) {
        const ok = await probeDirectProvider(p.id);
        if (ok) {
          updated += 1;
        } else {
          failed += 1;
          if (!firstError) firstError = `${p.name}: not reachable from this browser`;
        }
        return;
      }
      try {
        const res = await fetch('/api/models', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ provider: p.id, apiKey: state.keys[p.id] || '', baseUrl: state.baseUrls[p.id] || '' }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data?.error || `Failed (${res.status})`);
        if (Array.isArray(data.models)) {
          state.liveModels[p.id] = data.models;
          if (p.local) state.localStatus[p.id] = { reachable: true, error: '' };
          updated += 1;
        }
      } catch (err) {
        failed += 1;
        if (p.local) state.localStatus[p.id] = { reachable: false, error: String(err.message || err) };
        if (!firstError) firstError = `${p.name}: ${err.message || err}`;
      }
    }),
  );
  els.refreshModelsBtn.disabled = false;
  els.refreshModelsBtn.textContent = 'Refresh models';
  updateModelButton();
  updateEmptyState();
  renderModelList();
  if (updated) toast(`Model lists updated for ${updated} provider${updated === 1 ? '' : 's'}`);
  else if (failed) toast(firstError || 'Could not refresh models');
  else toast('No new models found');
}

async function addCustomModel() {
  const provider = providerById(els.customProvider.value);
  const id = els.customModelId.value.trim();
  if (!provider) return;
  if (!id) {
    toast('Type a model id first');
    return;
  }
  // A local provider's Base URL pasted into this box is far more useful as the
  // Base URL (e.g. a phone typing its computer's address) than as a model name.
  if (provider.local && looksLikeServerUrl(id)) {
    const base = normalizeLocalBaseUrl(id);
    state.baseUrls[provider.id] = base;
    const rest = (state.extraModels[provider.id] || []).filter((m) => typeof m === 'string' && !looksLikeServerUrl(m));
    if (rest.length) state.extraModels[provider.id] = rest;
    else delete state.extraModels[provider.id];
    save();
    els.customModelId.value = '';
    await probeLocalProviders();
    updateModelButton();
    updateEmptyState();
    renderModelList();
    const models = state.liveModels[provider.id] || [];
    if (state.localStatus[provider.id]?.reachable && models.length) {
      toast(`${provider.name} is at ${base} — pick one of its models from the list`);
    } else {
      toast(`${provider.name} address saved as ${base}. Check it is running there, then Refresh models`);
    }
    return;
  }
  const list = new Set(state.extraModels[provider.id] || []);
  list.add(id);
  state.extraModels[provider.id] = [...list];
  const key = `${provider.id}|${id}`;
  const conv = ensureConversation();
  if (conv.compare) {
    conv.selected = [...new Set([...selectedModels(conv).map((m) => m.key), key])];
  } else {
    conv.selected = [key];
  }
  save();
  els.customModelId.value = '';
  updateModelButton();
  renderModelList();
  if (!conv.compare) closeModelPanel();
  else toast(`Added ${id}`);
}

function renderCustomProviderOptions() {
  els.customProvider.innerHTML = '';
  for (const p of state.providers) {
    els.customProvider.append(h('option', { value: p.id, text: p.name }));
  }
}

// ---------------------------------------------------------------------------
// Local models (Ollama): list, pull, delete
// ---------------------------------------------------------------------------
const OLLAMA_SUGGESTIONS = ['llama3.2:1b', 'qwen3', 'gemma3', 'mistral', 'deepseek-r1', 'qwen2.5-coder'];
let ollamaPullAbort = null;

function renderOllamaSuggestions() {
  if (!els.ollamaSuggestions) return;
  els.ollamaSuggestions.innerHTML = '';
  for (const name of OLLAMA_SUGGESTIONS) {
    els.ollamaSuggestions.append(
      h('button', {
        class: 'ollama-chip',
        type: 'button',
        text: name,
        title: `Use ${name}`,
        onclick: () => {
          els.ollamaPullInput.value = name;
          els.ollamaPullInput.focus();
        },
      }),
    );
  }
}

async function refreshOllamaPanel() {
  if (!els.ollamaStatus) return;
  els.ollamaStatus.textContent = 'Checking Ollama…';
  els.ollamaModels.innerHTML = '';

  if (!FORCE_REMOTE) {
    try {
      const res = await fetch('/api/ollama/models', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ baseUrl: state.baseUrls.ollama || '' }),
      });
      const data = await res.json();
      if (!res.ok || data.running === false) throw new Error(data?.error || 'Ollama is not available');
      state.ollamaModels = Array.isArray(data.models) ? data.models : [];
      state.localStatus.ollama = { reachable: true, error: '' };
      renderOllamaModelList();
      const lanUrl = (state.lanUrls || [])[0];
      const phoneNote = lanUrl ? ` On your phone or another device on this Wi-Fi, open ${lanUrl}.` : '';
      const imageNote =
        SERVER_SEES_LOCAL && providerById('localimage')?.installed !== false
          ? ' To draw pictures, pick Local image generator → FLUX.2 Klein 4B in the model picker.'
          : '';
      els.ollamaStatus.textContent = state.ollamaModels.length
        ? `Ollama is running — ${state.ollamaModels.length} model${state.ollamaModels.length === 1 ? '' : 's'} installed. They are available in the model picker right away.${imageNote}${phoneNote}`
        : `Ollama is running but has no models yet. Pull one below — no API key needed.${phoneNote}`;
      return;
    } catch {
      /* try from the browser below, or explain */
    }
  }

  // Served from another computer (published site): ask this browser whether it
  // can see Ollama on the computer it is running on.
  if (!SERVER_SEES_LOCAL) {
    try {
      const origin = directOrigin('ollama');
      const res = await fetch(`${origin}/api/tags`, { signal: AbortSignal.timeout(2500) });
      if (!res.ok) throw new Error(String(res.status));
      const data = await res.json();
      state.ollamaModels = (Array.isArray(data?.models) ? data.models : []).map((m) => ({
        name: String(m.name || m.model || ''),
        size: Number(m.size) || 0,
        parameters: String(m.details?.parameter_size || ''),
        quantization: String(m.details?.quantization_level || ''),
      }));
      state.localStatus.ollama = { reachable: true, direct: true, error: '' };
      state.liveModels.ollama = state.ollamaModels.map((m) => m.name);
      renderOllamaModelList();
      els.ollamaStatus.textContent = state.ollamaModels.length
        ? `Ollama is running on this computer — ${state.ollamaModels.length} model${state.ollamaModels.length === 1 ? '' : 's'} installed. They are available in the model picker right away.`
        : 'Ollama is running on this computer but has no models yet. Pull one below — no API key needed.';
      return;
    } catch {
      state.ollamaModels = [];
      renderOllamaModelList();
      els.ollamaStatus.textContent =
        "Ollama runs on your own computer, and this page couldn't reach it. On a phone: join the same Wi-Fi and open AI Hub at your computer's address instead (for example http://10.0.0.151:5173) — that version talks to Ollama for you. Or set Ollama's Base URL below in Settings to your computer's address (for example http://10.0.0.151:11434/v1), then Refresh models.";
      return;
    }
  }

  state.ollamaModels = [];
  const ollama = providerById('ollama');
  els.ollamaStatus.textContent =
    ollama && ollama.installed === false
      ? 'Ollama is not installed on this Mac. Install it from ollama.com and reopen Settings — or add an API key above.'
      : 'Ollama isn\'t answering. Start the Ollama app (or run "ollama serve"), then reopen Settings.';
  renderOllamaModelList();
}

function renderOllamaModelList() {
  els.ollamaModels.innerHTML = '';
  for (const model of state.ollamaModels) {
    const meta = [model.parameters, model.quantization, formatBytes(model.size)].filter(Boolean).join(' · ');
    const info = h('div', { class: 'ollama-info' }, h('span', { class: 'ollama-name', text: model.name }));
    if (meta) info.append(h('span', { class: 'ollama-meta', text: meta }));
    els.ollamaModels.append(
      h(
        'div',
        { class: 'ollama-row' },
        info,
        h('button', {
          class: 'ollama-del',
          type: 'button',
          text: 'Delete',
          title: `Delete ${model.name}`,
          onclick: () => deleteOllamaModel(model.name),
        }),
      ),
    );
  }
}

async function afterOllamaChange() {
  await refreshOllamaPanel();
  await probeLocalProviders();
  dropUnavailableLocalSelections();
  renderModelList();
  updateModelButton();
  updateEmptyState();
}

async function deleteOllamaModel(name) {
  try {
    if (state.localStatus.ollama?.direct && directOrigin('ollama')) {
      const res = await fetch(`${directOrigin('ollama')}/api/delete`, {
        method: 'DELETE',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name }),
      });
      if (!res.ok) {
        let msg = `Delete failed (${res.status})`;
        try {
          const j = await res.json();
          if (j?.error) msg = j.error;
        } catch {
          /* ignore */
        }
        throw new Error(msg);
      }
    } else {
      const res = await fetch('/api/ollama/delete', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name, baseUrl: state.baseUrls.ollama || '' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Delete failed');
    }
    toast(`Deleted ${name}`);
  } catch (err) {
    toast(String(err?.message || err));
  }
  await afterOllamaChange();
}

async function pullOllamaModel(rawName) {
  const name = String(rawName || '').trim();
  if (!name) {
    toast('Type a model name first');
    els.ollamaPullInput.focus();
    return;
  }
  if (ollamaPullAbort) return false;
  const controller = new AbortController();
  ollamaPullAbort = controller;
  els.ollamaPullBtn.disabled = true;
  els.ollamaPullBtn.textContent = 'Pulling…';
  els.ollamaProgress.classList.remove('hidden');
  els.ollamaProgressFill.style.width = '0%';
  els.ollamaProgressFill.classList.add('indeterminate');
  els.ollamaProgressText.textContent = `Starting ${name}…`;

  let failed = '';
  let aborted = false;
  try {
    const direct = !!(state.localStatus.ollama?.direct && directOrigin('ollama'));
    const res = direct
      ? await fetch(`${directOrigin('ollama')}/api/pull`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ name, stream: true }),
          signal: controller.signal,
        })
      : await fetch('/api/ollama/pull', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ name, baseUrl: state.baseUrls.ollama || '' }),
          signal: controller.signal,
        });
    if (!res.ok) {
      let msg = `Pull failed (${res.status})`;
      try {
        const j = await res.json();
        if (j?.error) msg = j.error;
      } catch {
        /* ignore */
      }
      throw new Error(msg);
    }
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let nl;
      while ((nl = buffer.indexOf('\n')) >= 0) {
        const line = buffer.slice(0, nl).trim();
        buffer = buffer.slice(nl + 1);
        if (!line) continue;
        let evt;
        try {
          evt = JSON.parse(line);
        } catch {
          continue;
        }
        // Raw Ollama events (direct mode) have no `type` — normalise them.
        if (direct && !evt.type) {
          evt = {
            type: 'progress',
            status: String(evt.status || ''),
            completed: Number(evt.completed) || 0,
            total: Number(evt.total) || 0,
            error: evt.error ? String(evt.error) : '',
          };
        }
        if (evt.type === 'progress') {
          if (evt.error) failed = evt.error;
          if (evt.total > 0) {
            const pct = Math.min(100, Math.round((evt.completed / evt.total) * 100));
            els.ollamaProgressFill.classList.remove('indeterminate');
            els.ollamaProgressFill.style.width = `${pct}%`;
            els.ollamaProgressText.textContent = `${evt.status || 'downloading'} · ${pct}% · ${formatBytes(evt.completed)} of ${formatBytes(evt.total)}`;
          } else {
            els.ollamaProgressFill.classList.add('indeterminate');
            els.ollamaProgressText.textContent = evt.status || 'Working…';
          }
        } else if (evt.type === 'error') {
          failed = evt.message || 'Pull failed';
        }
      }
    }
  } catch (err) {
    if (err?.name === 'AbortError') aborted = true;
    else failed = err?.message || String(err);
  } finally {
    ollamaPullAbort = null;
    els.ollamaPullBtn.disabled = false;
    els.ollamaPullBtn.textContent = 'Pull model';
    els.ollamaProgress.classList.add('hidden');
  }

  if (aborted) {
    toast('Pull cancelled');
    return false;
  }
  if (failed) {
    toast(failed);
    return false;
  }
  toast(`${name} is ready`);
  els.ollamaPullInput.value = '';
  await afterOllamaChange();
  return true;
}

// ---------------------------------------------------------------------------
// Saved prompts
// ---------------------------------------------------------------------------
function openPrompts() {
  renderPromptList();
  els.promptsModal.classList.remove('hidden');
  closeModelPanel();
  toggleChatMenu(false);
  els.promptTitleInput.focus();
}

function closePrompts() {
  els.promptsModal.classList.add('hidden');
}

function savePrompt() {
  const title = els.promptTitleInput.value.trim();
  const text = els.promptTextInput.value.trim();
  if (!text) {
    toast('Write the prompt text first');
    els.promptTextInput.focus();
    return;
  }
  state.prompts.unshift({
    id: newId(),
    title: (title || text.replace(/\s+/g, ' ').slice(0, 48)).slice(0, 60),
    text: text.slice(0, 20000),
  });
  els.promptTitleInput.value = '';
  els.promptTextInput.value = '';
  save();
  renderPromptList();
  toast('Prompt saved');
}

function renderPromptList() {
  if (!els.promptList) return;
  els.promptList.innerHTML = '';
  if (!state.prompts.length) {
    els.promptList.append(
      h('div', { class: 'prompt-empty', text: 'No saved prompts yet. Save one above to reuse it in any chat.' }),
    );
    return;
  }
  for (const prompt of state.prompts) {
    const info = h(
      'div',
      { class: 'prompt-info' },
      h('span', { class: 'prompt-title', text: prompt.title || 'Prompt' }),
      h('span', { class: 'prompt-preview', text: prompt.text.replace(/\s+/g, ' ').slice(0, 120) }),
    );
    const row = h(
      'div',
      { class: 'prompt-row' },
      info,
      h(
        'div',
        { class: 'prompt-actions' },
        h('button', { class: 'btn-soft', type: 'button', text: 'Use', onclick: () => usePrompt(prompt) }),
        h('button', {
          class: 'prompt-del',
          type: 'button',
          text: 'Delete',
          title: `Delete ${prompt.title || 'prompt'}`,
          onclick: () => {
            state.prompts = state.prompts.filter((p) => p !== prompt);
            save();
            renderPromptList();
          },
        }),
      ),
    );
    els.promptList.append(row);
  }
}

function usePrompt(prompt) {
  const conv = ensureConversation();
  els.input.value = prompt.text;
  conv.draft = prompt.text;
  save();
  autosizeInput();
  closePrompts();
  els.input.focus();
  try {
    els.input.setSelectionRange(prompt.text.length, prompt.text.length);
  } catch {
    /* ignore */
  }
}

// ---------------------------------------------------------------------------
// Add a web page as context
// ---------------------------------------------------------------------------
function openLinkModal() {
  els.linkStatus.classList.add('hidden');
  els.linkStatus.textContent = '';
  els.linkModal.classList.remove('hidden');
  closeModelPanel();
  toggleChatMenu(false);
  els.linkUrlInput.focus();
}

function closeLinkModal() {
  els.linkModal.classList.add('hidden');
}

async function fetchPageAttachment() {
  const raw = els.linkUrlInput.value.trim();
  if (!raw) {
    els.linkUrlInput.focus();
    return;
  }
  const url = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  els.linkStatus.classList.remove('hidden');
  els.linkStatus.textContent = 'Fetching the page…';
  els.linkAddBtn.disabled = true;
  try {
    const res = await fetch('/api/fetch-url', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ url }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error || `Could not fetch the page (${res.status})`);
    if (pendingAttachments.length >= MAX_ATTACHMENTS) throw new Error(`Up to ${MAX_ATTACHMENTS} attachments per message`);
    let host = '';
    try {
      host = new URL(data.url).hostname;
    } catch {
      /* ignore */
    }
    const title = (data.title || host || 'Web page').slice(0, 120);
    const text = `Source: ${data.url}\nTitle: ${title}\n\n${data.text}${data.clipped ? '\n\n[Truncated]' : ''}`;
    pendingAttachments.push({ id: newId(), kind: 'text', name: title, mime: 'text/plain', text, size: text.length });
    renderPendingAttachments();
    closeLinkModal();
    els.linkUrlInput.value = '';
    toast(`Added “${title}”`);
  } catch (err) {
    els.linkStatus.textContent = err?.message || String(err);
  } finally {
    els.linkAddBtn.disabled = false;
  }
}

// ---------------------------------------------------------------------------
// Camera: take a photo and ask about it
// ---------------------------------------------------------------------------
let cameraStream = null;
let cameraDevices = [];
let cameraDeviceIndex = 0;
let cameraShotFile = null;
let cameraInShotMode = false;

function toggleAttachMenu(force) {
  if (!els.attachMenu) return;
  const show = typeof force === 'boolean' ? force : els.attachMenu.classList.contains('hidden');
  els.attachMenu.classList.toggle('hidden', !show);
  els.attachBtn.setAttribute('aria-expanded', show ? 'true' : 'false');
}

function stopCameraStream() {
  if (cameraStream) {
    for (const track of cameraStream.getTracks()) {
      try {
        track.stop();
      } catch {
        /* ignore */
      }
    }
    cameraStream = null;
  }
  if (els.cameraVideo) els.cameraVideo.srcObject = null;
}

function showCameraStage(mode, message) {
  els.cameraShot?.classList.toggle('hidden', mode !== 'shot');
  els.cameraVideo?.classList.toggle('hidden', mode !== 'video');
  els.cameraMessage?.classList.toggle('hidden', mode !== 'message');
  if (mode === 'message' && els.cameraMessage) els.cameraMessage.textContent = message || '';
}

function closeCamera() {
  stopCameraStream();
  cameraShotFile = null;
  cameraInShotMode = false;
  els.cameraModal?.classList.add('hidden');
  els.cameraShot?.classList.add('hidden');
  els.cameraVideo?.classList.remove('hidden');
  els.cameraUseBtn?.classList.add('hidden');
  els.cameraSwitchBtn?.classList.add('hidden');
  if (els.cameraShutterBtn) els.cameraShutterBtn.textContent = 'Take photo';
  els.cameraMessage?.classList.add('hidden');
}

function cameraErrorText(err) {
  const name = err?.name || '';
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    return 'Camera access was denied. Allow the camera for the app or browser in your system settings, then try again — or pick a photo from your library.';
  }
  if (name === 'NotFoundError' || name === 'OverconstrainedError') {
    return 'No camera was found on this computer. You can pick a photo from your library instead.';
  }
  if (name === 'NotReadableError') {
    return 'The camera is busy in another app. Close it there, then try again — or pick a photo from your library.';
  }
  return 'The camera could not be started. You can pick a photo from your library instead.';
}

async function refreshCameraDevices() {
  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    cameraDevices = devices.filter((d) => d.kind === 'videoinput');
    els.cameraSwitchBtn?.classList.toggle('hidden', cameraDevices.length < 2);
  } catch {
    els.cameraSwitchBtn?.classList.add('hidden');
  }
}

async function startCamera(deviceId) {
  if (!navigator.mediaDevices?.getUserMedia) {
    // Phones can still open their camera from a capture input.
    els.cameraModal?.classList.add('hidden');
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.capture = 'environment';
    input.addEventListener('change', () => {
      if (input.files?.length) addFiles([...input.files]);
    });
    input.click();
    return;
  }
  showCameraStage('message', 'Starting the camera…');
  els.cameraUseBtn?.classList.add('hidden');
  els.cameraSwitchBtn?.classList.add('hidden');
  stopCameraStream();
  try {
    const constraints = deviceId
      ? { video: { deviceId: { exact: deviceId } }, audio: false }
      : { video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false };
    const stream = await navigator.mediaDevices.getUserMedia(constraints);
    cameraStream = stream;
    els.cameraVideo.srcObject = stream;
    try {
      await els.cameraVideo.play();
    } catch {
      /* the poster frame still shows */
    }
    showCameraStage('video');
    refreshCameraDevices();
  } catch (err) {
    stopCameraStream();
    showCameraStage('message', cameraErrorText(err));
  }
}

async function openCamera() {
  if (!els.cameraModal) return;
  cameraShotFile = null;
  cameraInShotMode = false;
  cameraDeviceIndex = 0;
  if (els.cameraShutterBtn) els.cameraShutterBtn.textContent = 'Take photo';
  els.cameraUseBtn?.classList.add('hidden');
  els.cameraShot?.classList.add('hidden');
  els.cameraSwitchBtn?.classList.add('hidden');
  els.cameraModal.classList.remove('hidden');
  closeModelPanel();
  toggleChatMenu(false);
  await startCamera();
}

function switchCamera() {
  if (cameraDevices.length < 2) return;
  cameraDeviceIndex = (cameraDeviceIndex + 1) % cameraDevices.length;
  cameraInShotMode = false;
  if (els.cameraShutterBtn) els.cameraShutterBtn.textContent = 'Take photo';
  els.cameraUseBtn?.classList.add('hidden');
  startCamera(cameraDevices[cameraDeviceIndex].deviceId);
}

function retakePhoto() {
  cameraShotFile = null;
  cameraInShotMode = false;
  if (els.cameraShutterBtn) els.cameraShutterBtn.textContent = 'Take photo';
  els.cameraUseBtn?.classList.add('hidden');
  showCameraStage('video');
  refreshCameraDevices();
}

function capturePhoto() {
  const video = els.cameraVideo;
  const width = video?.videoWidth || 0;
  const height = video?.videoHeight || 0;
  if (!width || !height) {
    showCameraStage('message', 'The camera has not started yet. Give it a moment, then try again.');
    return;
  }
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.drawImage(video, 0, 0, width, height);
  canvas.toBlob(
    (blob) => {
      if (!blob) {
        showCameraStage('message', 'The photo could not be captured. Try again.');
        return;
      }
      const now = new Date();
      const pad = (n) => String(n).padStart(2, '0');
      const name = `photo-${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}.jpg`;
      cameraShotFile = new File([blob], name, { type: 'image/jpeg' });
      if (els.cameraShot) els.cameraShot.src = URL.createObjectURL(blob);
      showCameraStage('shot');
      cameraInShotMode = true;
      if (els.cameraShutterBtn) els.cameraShutterBtn.textContent = 'Retake';
      els.cameraUseBtn?.classList.remove('hidden');
      els.cameraSwitchBtn?.classList.add('hidden');
    },
    'image/jpeg',
    0.92,
  );
}

async function useCameraPhoto() {
  const file = cameraShotFile;
  if (!file) return;
  closeCamera();
  await addFiles([file]);
  els.input.focus();
}

// Ollama models that can actually see a picture — used for a gentle hint when
// an image is attached to a text-only local model.
function looksVisionModel(id) {
  return /(llava|vision|moondream|minicpm-v|pixtral|gemma3|llama4|internvl|-vl\b|vl[-:]|qwen.*vl)/i.test(String(id || ''));
}

function renderAttachmentHint() {
  if (!els.attachHint) return;
  els.attachHint.innerHTML = '';
  const hasImage = pendingAttachments.some((a) => a.kind === 'image');
  const targets = hasImage ? selectedModels(currentConversation()) : [];
  const blind = targets.filter((t) => t.providerId === 'ollama' && !looksVisionModel(t.model));
  if (!blind.length || blind.length !== targets.length) {
    els.attachHint.classList.add('hidden');
    return;
  }

  const vision = (state.liveModels.ollama || []).filter((id) => looksVisionModel(id));
  const sentence = vision.length
    ? `${blind[0].model} through Ollama can't see images — switch to ${vision[0]} to ask about this photo.`
    : `${blind[0].model} through Ollama can't see images — pull a vision model to ask about this photo.`;
  els.attachHint.append(h('span', { text: sentence }));

  if (vision.length) {
    els.attachHint.append(
      h('button', {
        class: 'link-btn hint-btn',
        type: 'button',
        text: `Use ${vision[0]}`,
        onclick: () => switchToModel('ollama', vision[0]),
      }),
    );
  } else {
    const btn = h('button', {
      class: 'link-btn hint-btn',
      type: 'button',
      text: 'Pull gemma3:4b',
      onclick: async () => {
        btn.disabled = true;
        btn.textContent = 'Pulling gemma3:4b…';
        const ok = await pullOllamaModel('gemma3:4b');
        if (ok) {
          await probeLocalProviders();
          switchToModel('ollama', 'gemma3:4b');
        } else {
          btn.disabled = false;
          btn.textContent = 'Pull gemma3:4b';
        }
      },
    });
    els.attachHint.append(btn);
  }
  els.attachHint.classList.remove('hidden');
}

function switchToModel(providerId, model) {
  const conv = ensureConversation();
  const key = `${providerId}|${model}`;
  if (conv.compare) {
    conv.selected = [...new Set([...selectedModels(conv).map((m) => m.key), key])];
  } else {
    conv.selected = [key];
  }
  save();
  updateModelButton();
  renderModelList();
  toast(`Now using ${model}`);
}

// ---------------------------------------------------------------------------
// Dictation (voice to text)
// ---------------------------------------------------------------------------
let recognition = null;

function stopDictation() {
  const rec = recognition;
  recognition = null;
  if (rec) {
    rec.onresult = null;
    rec.onend = null;
    rec.onerror = null;
    try {
      rec.stop();
    } catch {
      /* ignore */
    }
  }
  els.micBtn?.classList.remove('recording');
  if (els.micBtn) els.micBtn.title = 'Dictate (voice to text)';
  updateComposer();
}

function toggleDictation() {
  if (recognition) {
    stopDictation();
    return;
  }
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) {
    toast('Dictation is not available in this browser');
    return;
  }
  let rec;
  try {
    rec = new SR();
  } catch {
    toast('Dictation could not start');
    return;
  }
  rec.lang = navigator.language || 'en-US';
  rec.interimResults = true;
  rec.continuous = true;
  const base = els.input.value;
  let finalText = '';
  rec.onresult = (event) => {
    let interim = '';
    for (let i = event.resultIndex; i < event.results.length; i += 1) {
      const result = event.results[i];
      if (result.isFinal) finalText += result[0].transcript;
      else interim += result[0].transcript;
    }
    const spoken = (finalText + interim).trim();
    const sep = base && !/\s$/.test(base) ? ' ' : '';
    els.input.value = `${base}${sep}${spoken}`;
    els.input.dispatchEvent(new Event('input', { bubbles: true }));
  };
  rec.onerror = (e) => {
    if (e.error && e.error !== 'aborted' && e.error !== 'no-speech') toast(`Dictation: ${e.error}`);
  };
  rec.onend = () => {
    if (recognition === rec) stopDictation();
  };
  recognition = rec;
  try {
    rec.start();
  } catch {
    stopDictation();
    return;
  }
  els.micBtn.classList.add('recording');
  els.micBtn.title = 'Stop dictating';
  els.input.placeholder = 'Listening…';
}

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------
function syncSettingsInputs() {
  els.temperatureInput.value = Number.isFinite(state.settings.temperature) ? String(state.settings.temperature) : '';
  els.maxTokensInput.value = Number.isFinite(state.settings.maxTokens) ? String(state.settings.maxTokens) : '';
  els.defaultSystemInput.value = state.settings.defaultSystem || '';
  syncThemeButtons();
}

function openSettings() {
  renderKeyList();
  syncSettingsInputs();
  refreshOllamaPanel();
  refreshDownloads();
  els.settingsModal.classList.remove('hidden');
  closeModelPanel();
  toggleChatMenu(false);
}

// ---------------------------------------------------------------------------
// Desktop app downloads (served from the project's downloads/ folder)
// ---------------------------------------------------------------------------
function downloadLabel(name) {
  const cleaned = String(name)
    .replace(/^AI-Hub(?:-[\d.]+)?-?/i, '')
    .replace(/\.(dmg|zip|tar\.gz|gz)$/i, '');
  const labels = {
    'macOS-arm64': ['Download for Mac', 'Apple Silicon — M1, M2, M3, M4 · .dmg'],
    'macOS-x64': ['Mac with Intel chip', 'Intel processor · .dmg'],
    'Windows-x64': ['Download for Windows', 'Windows 10 / 11 · .zip'],
    'Linux-x64': ['Download for Linux', 'Linux 64-bit · .tar.gz'],
  };
  const pair = labels[cleaned];
  return pair ? { title: pair[0], sub: pair[1] } : { title: cleaned || name, sub: name };
}

// Installers on the published site travel base64-encoded in a .txt (the
// publisher refuses .dmg and .zip files); this turns the payload back into the
// real file in the browser and hands it to the browser's downloader.
async function downloadBase64Item(item, button) {
  const original = button.textContent;
  button.disabled = true;
  button.textContent = 'Preparing…';
  try {
    const res = await fetch(item.url);
    if (!res.ok) throw new Error(`Download failed (${res.status})`);
    const text = (await res.text()).replace(/\s+/g, '');
    const bin = atob(text);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
    const blobUrl = URL.createObjectURL(new Blob([bytes], { type: 'application/octet-stream' }));
    const link = h('a', { href: blobUrl, download: item.name });
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(blobUrl), 60000);
    toast(`${item.name} is downloading`);
  } catch (err) {
    toast(String(err?.message || err));
  } finally {
    button.disabled = false;
    button.textContent = original;
  }
}

async function refreshDownloads() {
  if (!els.downloadList) return;
  els.downloadList.innerHTML = '';
  let data = null;
  try {
    const res = await fetch('/api/downloads');
    if (res.ok) data = await res.json();
  } catch {
    data = null;
  }
  if (!data) {
    els.downloadSection?.classList.add('hidden');
    return;
  }
  els.downloadSection?.classList.remove('hidden');
  const downloads = Array.isArray(data.downloads) ? data.downloads : [];

  if (data.embedded) {
    els.downloadNote.textContent = 'You are using the AI Hub desktop app — nothing to install. Chats and keys stay in the browser on this computer.';
    return;
  }
  if (!downloads.length) {
    els.downloadNote.textContent = 'No installers are bundled with this copy yet. Run "npm run app:build" to create them.';
    return;
  }

  els.downloadNote.textContent =
    'Get AI Hub as an app for your computer — download the installer, drag it to Applications on a Mac, and it runs on its own.';
  for (const file of downloads) {
    const { title, sub } = downloadLabel(file.name);
    const info = h(
      'div',
      { class: 'download-info' },
      h('span', { class: 'download-name', text: title }),
      h('span', { class: 'download-meta', text: `${sub} · ${formatBytes(file.size)}` }),
    );
    if (file.encoding === 'base64') {
      const btn = h('button', {
        class: 'btn-soft download-btn',
        type: 'button',
        text: 'Download',
        onclick: () => downloadBase64Item(file, btn),
      });
      els.downloadList.append(h('div', { class: 'download-row' }, info, btn));
    } else {
      els.downloadList.append(
        h(
          'div',
          { class: 'download-row' },
          info,
          h('a', { class: 'btn-soft download-btn', href: file.url, download: file.name, text: 'Download' }),
        ),
      );
    }
  }
}

function closeSettings() {
  els.settingsModal.classList.add('hidden');
  save();
  updateEmptyState();
  updateModelButton();
}

function renderKeyList() {
  els.keyList.innerHTML = '';
  for (const provider of state.providers) {
    const row = h('div', { class: 'key-row' });

    const status = h('span', { class: 'key-status' });
    const head = h('div', { class: 'key-head' }, h('span', { class: 'key-name', text: provider.name }), status);

    const refreshStatus = () => {
      if (state.keys[provider.id]) {
        status.textContent = 'saved here';
        status.classList.add('ok');
      } else if (provider.hasEnvKey) {
        status.textContent = 'from .env';
        status.classList.add('ok');
      } else if (!provider.requiresKey) {
        status.textContent = 'no key needed';
        status.classList.remove('ok');
      } else {
        status.textContent = 'missing';
        status.classList.remove('ok');
      }
    };
    refreshStatus();

    if (provider.keyUrl) {
      head.append(
        h('a', {
          class: 'key-link',
          href: provider.keyUrl,
          target: '_blank',
          rel: 'noopener noreferrer',
          text: 'Get a key ↗',
        }),
      );
    }
    row.append(head);

    const input = h('input', {
      type: 'password',
      autocomplete: 'off',
      spellcheck: false,
      placeholder: provider.hasEnvKey
        ? `${provider.env} is set in .env — type here to override`
        : provider.requiresKey
          ? 'Paste API key…'
          : 'Optional API key…',
      value: state.keys[provider.id] || '',
    });
    const reveal = h('button', {
      class: 'mini-btn',
      type: 'button',
      text: 'Show',
      onclick: () => {
        const showing = input.type === 'text';
        input.type = showing ? 'password' : 'text';
        reveal.textContent = showing ? 'Show' : 'Hide';
      },
    });
    input.addEventListener('input', () => {
      const value = input.value.trim();
      if (value) state.keys[provider.id] = value;
      else delete state.keys[provider.id];
      saveKeys();
      refreshStatus();
      updateEmptyState();
    });
    row.append(h('div', { class: 'key-input-row' }, input, reveal));

    if (provider.editableBaseUrl) {
      const urlInput = h('input', {
        type: 'text',
        autocomplete: 'off',
        spellcheck: false,
        placeholder: provider.local && provider.id !== 'custom'
          ? `Base URL (default ${provider.baseUrl}) — on Wi-Fi use your computer's address, e.g. http://10.0.0.151:${provider.id === 'lmstudio' ? '1234' : '11434'}/v1`
          : provider.baseUrl ? `Base URL (default ${provider.baseUrl})` : 'Base URL, e.g. http://localhost:8000/v1',
        value: state.baseUrls[provider.id] || '',
      });
      urlInput.addEventListener('input', () => {
        const value = urlInput.value.trim();
        if (value) state.baseUrls[provider.id] = value;
        else delete state.baseUrls[provider.id];
        save();
      });
      row.append(h('div', { class: 'key-input-row' }, urlInput));
    }

    els.keyList.append(row);
  }
}

function openSystemModal() {
  const conv = ensureConversation();
  els.chatSystemInput.value = conv.system || '';
  els.systemModal.classList.remove('hidden');
  closeModelPanel();
  toggleChatMenu(false);
  els.chatSystemInput.focus();
}

function closeSystemModal() {
  els.systemModal.classList.add('hidden');
  save();
}

// ---------------------------------------------------------------------------
// Small utilities
// ---------------------------------------------------------------------------
let toastTimer = 0;
function toast(message) {
  els.toast.textContent = message;
  els.toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => els.toast.classList.remove('show'), 2200);
}

async function copyText(text, okMessage) {
  if (!text) {
    toast('Nothing to copy');
    return;
  }
  try {
    await navigator.clipboard.writeText(text);
    toast(okMessage || 'Copied');
  } catch {
    const ta = h('textarea', { value: text });
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
      toast(okMessage || 'Copied');
    } catch {
      toast('Could not copy');
    }
    ta.remove();
  }
}

// ---------------------------------------------------------------------------
// Events
// ---------------------------------------------------------------------------
function wireEvents() {
  els.newChatBtn.addEventListener('click', newChat);
  els.settingsBtn.addEventListener('click', openSettings);
  els.emptySetupBtn.addEventListener('click', openSettings);
  els.settingsCloseBtn.addEventListener('click', closeSettings);
  els.settingsDoneBtn.addEventListener('click', closeSettings);
  els.settingsModal.addEventListener('click', (e) => {
    if (e.target === els.settingsModal) closeSettings();
  });

  els.systemBtn.addEventListener('click', openSystemModal);
  els.systemCloseBtn.addEventListener('click', closeSystemModal);
  els.systemDoneBtn.addEventListener('click', closeSystemModal);
  els.systemModal.addEventListener('click', (e) => {
    if (e.target === els.systemModal) closeSystemModal();
  });
  els.chatSystemInput.addEventListener('input', () => {
    const conv = ensureConversation();
    conv.system = els.chatSystemInput.value;
    save();
  });

  els.convSearch.addEventListener('input', () => {
    state.sidebarQuery = els.convSearch.value;
    renderConversationList();
  });

  els.menuBtn.addEventListener('click', () => {
    if (els.sidebar.classList.contains('open')) closeSidebar();
    else openSidebar();
  });
  els.scrim.addEventListener('click', closeSidebar);

  els.chatMenuBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const conv = currentConversation();
    const pinItem = els.chatMenu.querySelector('[data-action="pin"]');
    if (pinItem) pinItem.textContent = conv?.pinned ? 'Unpin chat' : 'Pin chat';
    toggleChatMenu();
  });
  els.chatMenu.addEventListener('click', (e) => {
    const item = e.target.closest('[data-action]');
    if (!item) return;
    const action = item.dataset.action;
    toggleChatMenu(false);
    const conv = currentConversation();
    if (action === 'system') openSystemModal();
    else if (action === 'pin') {
      if (conv) togglePin(conv.id);
    } else if (action === 'exportMd') exportConversationMarkdown();
    else if (action === 'rename') {
      if (!conv) return;
      if (window.innerWidth <= 820) openSidebar();
      startInlineRename(conv);
    } else if (action === 'delete') {
      if (conv) deleteConversation(conv.id);
      else toast('No chat to delete');
    } else if (action === 'exportJson') exportAll();
    else if (action === 'importJson') els.importInput.click();
  });

  els.exportAllBtn.addEventListener('click', exportAll);
  els.importAllBtn.addEventListener('click', () => els.importInput.click());
  els.importInput.addEventListener('change', async () => {
    const file = els.importInput.files?.[0];
    els.importInput.value = '';
    if (!file) return;
    try {
      importBackup(await file.text());
    } catch (err) {
      toast(`Import failed: ${err?.message || err}`);
    }
  });

  els.themeSegmented.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-theme]');
    if (!btn) return;
    state.settings.theme = btn.dataset.theme;
    applyTheme();
    syncThemeButtons();
    save();
  });

  els.modelBtn.addEventListener('click', toggleModelPanel);
  els.modelDoneBtn.addEventListener('click', closeModelPanel);
  els.modelSearch.addEventListener('input', renderModelList);
  els.compareToggle.addEventListener('change', () => {
    const conv = ensureConversation();
    conv.compare = els.compareToggle.checked;
    if (!conv.compare) {
      const first = selectedModels(conv)[0];
      conv.selected = first ? [first.key] : [];
    }
    save();
    updateModelButton();
    renderModelList();
  });
  els.refreshModelsBtn.addEventListener('click', refreshModels);
  els.addModelBtn.addEventListener('click', addCustomModel);
  els.customModelId.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      addCustomModel();
    }
  });

  els.composer.addEventListener('submit', (e) => {
    e.preventDefault();
    sendMessage();
  });

  els.sendBtn.addEventListener('click', () => {
    if (state.streaming) stopStreaming();
  });

  els.attachBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleAttachMenu();
  });
  els.takePhotoBtn?.addEventListener('click', () => {
    toggleAttachMenu(false);
    openCamera();
  });
  els.libraryPhotoBtn?.addEventListener('click', () => {
    toggleAttachMenu(false);
    els.photoInput?.click();
  });
  els.chooseFilesBtn?.addEventListener('click', () => {
    toggleAttachMenu(false);
    els.fileInput.click();
  });
  els.fileInput.addEventListener('change', () => {
    const files = [...els.fileInput.files];
    els.fileInput.value = '';
    addFiles(files);
  });
  els.photoInput?.addEventListener('change', () => {
    const files = [...els.photoInput.files];
    els.photoInput.value = '';
    if (files.length) addFiles(files);
  });
  els.cameraCloseBtn?.addEventListener('click', closeCamera);
  els.cameraCancelBtn?.addEventListener('click', closeCamera);
  els.cameraLibraryBtn?.addEventListener('click', () => {
    closeCamera();
    els.photoInput?.click();
  });
  els.cameraSwitchBtn?.addEventListener('click', switchCamera);
  els.cameraShutterBtn?.addEventListener('click', () => {
    if (cameraInShotMode) retakePhoto();
    else capturePhoto();
  });
  els.cameraUseBtn?.addEventListener('click', useCameraPhoto);
  els.cameraModal?.addEventListener('click', (e) => {
    if (e.target === els.cameraModal) closeCamera();
  });

  let draftTimer = 0;
  els.input.addEventListener('input', () => {
    autosizeInput();
    const conv = currentConversation();
    if (!conv) return;
    clearTimeout(draftTimer);
    draftTimer = setTimeout(() => {
      conv.draft = els.input.value.slice(0, 20000);
      save();
    }, 300);
  });

  // Guarded: a page cached with an older index.html must not break just
  // because the newer Settings markup isn't there.
  els.ollamaPullBtn?.addEventListener('click', () => pullOllamaModel(els.ollamaPullInput?.value));
  els.ollamaPullInput?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      pullOllamaModel(els.ollamaPullInput.value);
    }
  });
  els.ollamaCancelBtn?.addEventListener('click', () => ollamaPullAbort?.abort());

  els.promptsBtn?.addEventListener('click', openPrompts);
  els.promptsCloseBtn?.addEventListener('click', closePrompts);
  els.promptsDoneBtn?.addEventListener('click', closePrompts);
  els.promptsModal?.addEventListener('click', (e) => {
    if (e.target === els.promptsModal) closePrompts();
  });
  els.promptSaveBtn?.addEventListener('click', savePrompt);
  els.promptTextInput?.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      savePrompt();
    }
  });

  els.linkBtn?.addEventListener('click', openLinkModal);
  els.linkCloseBtn?.addEventListener('click', closeLinkModal);
  els.linkModal?.addEventListener('click', (e) => {
    if (e.target === els.linkModal) closeLinkModal();
  });
  els.linkAddBtn?.addEventListener('click', fetchPageAttachment);
  els.linkUrlInput?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      fetchPageAttachment();
    }
  });

  els.micBtn?.addEventListener('click', toggleDictation);
  els.input.addEventListener('paste', (e) => {
    const files = [...(e.clipboardData?.files || [])];
    if (!files.length) return;
    const text = e.clipboardData?.getData('text/plain') || '';
    if (!text) e.preventDefault();
    addFiles(files);
  });
  els.input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      sendMessage();
    }
  });

  // Drag and drop files anywhere over the chat
  const dropOverlay = h('div', { class: 'drop-overlay hidden', text: 'Drop files to attach' });
  els.main.appendChild(dropOverlay);
  const hasFiles = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
  let dragDepth = 0;
  els.main.addEventListener('dragenter', (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    dragDepth += 1;
    dropOverlay.classList.remove('hidden');
  });
  els.main.addEventListener('dragover', (e) => {
    if (hasFiles(e)) e.preventDefault();
  });
  els.main.addEventListener('dragleave', (e) => {
    if (!hasFiles(e)) return;
    dragDepth = Math.max(0, dragDepth - 1);
    if (!dragDepth) dropOverlay.classList.add('hidden');
  });
  els.main.addEventListener('drop', (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    dragDepth = 0;
    dropOverlay.classList.add('hidden');
    addFiles(e.dataTransfer.files);
  });

  els.temperatureInput.addEventListener('input', () => {
    const v = parseFloat(els.temperatureInput.value);
    state.settings.temperature = Number.isFinite(v) ? Math.min(2, Math.max(0, v)) : null;
    save();
  });
  els.maxTokensInput.addEventListener('input', () => {
    const v = parseInt(els.maxTokensInput.value, 10);
    state.settings.maxTokens = Number.isFinite(v) && v > 0 ? v : null;
    save();
  });
  els.defaultSystemInput.addEventListener('input', () => {
    state.settings.defaultSystem = els.defaultSystemInput.value;
    save();
  });

  els.messages.addEventListener('click', (e) => {
    const btn = e.target.closest('.code-copy');
    if (!btn) return;
    const code = btn.closest('.code-block')?.querySelector('code');
    if (!code) return;
    copyText(code.textContent || '', 'Code copied');
    const previous = btn.textContent;
    btn.textContent = 'Copied';
    setTimeout(() => {
      btn.textContent = previous;
    }, 1200);
  });
  els.messages.addEventListener('scroll', updateJumpButton, { passive: true });
  els.jumpBtn.addEventListener('click', () => scrollToBottom(true));

  els.lightbox.addEventListener('click', closeLightbox);

  document.addEventListener('pointerdown', (e) => {
    if (!els.modelPanel.classList.contains('hidden')) {
      if (!els.modelPanel.contains(e.target) && !els.modelBtn.contains(e.target)) closeModelPanel();
    }
    if (!els.chatMenu.classList.contains('hidden')) {
      if (!els.chatMenu.contains(e.target) && !els.chatMenuBtn.contains(e.target)) toggleChatMenu(false);
    }
    if (els.attachMenu && !els.attachMenu.classList.contains('hidden')) {
      if (!els.attachMenu.contains(e.target) && !els.attachBtn.contains(e.target)) toggleAttachMenu(false);
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (!els.lightbox.classList.contains('hidden')) closeLightbox();
      else if (els.cameraModal && !els.cameraModal.classList.contains('hidden')) closeCamera();
      else if (els.attachMenu && !els.attachMenu.classList.contains('hidden')) toggleAttachMenu(false);
      else if (els.promptsModal && !els.promptsModal.classList.contains('hidden')) closePrompts();
      else if (els.linkModal && !els.linkModal.classList.contains('hidden')) closeLinkModal();
      else if (!els.settingsModal.classList.contains('hidden')) closeSettings();
      else if (!els.systemModal.classList.contains('hidden')) closeSystemModal();
      else if (!els.chatMenu.classList.contains('hidden')) toggleChatMenu(false);
      else if (!els.modelPanel.classList.contains('hidden')) closeModelPanel();
      else closeSidebar();
    }
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      newChat();
    }
  });

  window.addEventListener('beforeunload', saveNow);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') saveNow();
  });
}

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------
async function init() {
  await load();
  applyTheme();
  renderSuggestions();
  wireEvents();
  syncSettingsInputs();
  renderPendingAttachments();
  renderConversationList();
  updateEmptyState();
  updateComposer();
  updateModelButton();

  try {
    const res = await fetch('/api/providers');
    if (!res.ok) throw new Error(`Server returned ${res.status}`);
    const data = await res.json();
    state.providers = Array.isArray(data.providers) ? data.providers : [];
    state.lanUrls = Array.isArray(data.lanUrls) ? data.lanUrls.filter((u) => typeof u === 'string') : [];
  } catch {
    state.providers = [];
    toast('Could not load providers from the server');
  }

  if (!state.currentId || !currentConversation()) {
    state.currentId = state.conversations[0]?.id || null;
  }
  await probeLocalProviders();
  dropUnavailableLocalSelections();
  renderCustomProviderOptions();
  renderConversationList();
  updateModelButton();
  renderConversation();
  updateEmptyState();
  syncDraftInput();
  renderOllamaSuggestions();
  renderPromptList();
  if ((window.SpeechRecognition || window.webkitSpeechRecognition) && els.micBtn) els.micBtn.classList.remove('hidden');
  if (migratedFromLocalStorage) save();
  els.input.focus();
}

init();
