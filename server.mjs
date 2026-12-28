#!/usr/bin/env node
// AI Hub — one tiny, dependency-free server that talks to every AI provider
// (OpenAI, Anthropic, Google, DeepSeek, xAI, Groq, Mistral, OpenRouter, Together,
// Perplexity, Ollama, LM Studio and any OpenAI-compatible endpoint) and serves
// the chat UI in ./public.
import http from 'node:http';
import { spawn } from 'node:child_process';
import { closeSync, createReadStream, existsSync, openSync, readdirSync, readSync, statSync } from 'node:fs';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(ROOT, 'public');
const DOWNLOAD_DIR = path.join(ROOT, 'downloads');
const PORT = Number(process.env.PORT) || 5173;
const HOST = process.env.HOST || '0.0.0.0';

// ---------------------------------------------------------------------------
// Optional .env support so keys can live on the machine instead of the browser
// ---------------------------------------------------------------------------
async function loadEnvFile() {
  try {
    const raw = await readFile(path.join(ROOT, '.env'), 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const m = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
      if (!m) continue;
      let val = m[2].trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      if (!(m[1] in process.env)) process.env[m[1]] = val;
    }
  } catch {
    /* no .env file — that's fine */
  }
}

// ---------------------------------------------------------------------------
// Providers
// ---------------------------------------------------------------------------
const PROVIDERS = [
  {
    id: 'openai',
    name: 'OpenAI',
    kind: 'openai',
    baseUrl: 'https://api.openai.com/v1',
    env: 'OPENAI_API_KEY',
    keyUrl: 'https://platform.openai.com/api-keys',
    models: ['gpt-5', 'gpt-5-mini', 'gpt-5-nano', 'gpt-4.1', 'gpt-4.1-mini', 'gpt-4o', 'gpt-4o-mini', 'o3', 'o4-mini'],
  },
  {
    id: 'anthropic',
    name: 'Anthropic Claude',
    kind: 'anthropic',
    baseUrl: 'https://api.anthropic.com/v1',
    env: 'ANTHROPIC_API_KEY',
    keyUrl: 'https://console.anthropic.com/settings/keys',
    models: [
      'claude-sonnet-4-5',
      'claude-opus-4-5',
      'claude-haiku-4-5',
      'claude-opus-4-1',
      'claude-sonnet-4-0',
      'claude-3-5-haiku-latest',
    ],
  },
  {
    id: 'google',
    name: 'Google Gemini',
    kind: 'google',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    env: 'GEMINI_API_KEY',
    keyUrl: 'https://aistudio.google.com/apikey',
    models: ['gemini-2.5-pro', 'gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-2.0-flash'],
  },
  {
    id: 'ollamacloud',
    name: 'Ollama Cloud',
    kind: 'ollamacloud',
    baseUrl: 'https://ollama.com',
    env: 'OLLAMA_API_KEY',
    keyUrl: 'https://ollama.com/settings/keys',
    models: ['glm-5.3-flash'],
  },
  {
    id: 'deepseek',
    name: 'DeepSeek',
    kind: 'openai',
    baseUrl: 'https://api.deepseek.com/v1',
    env: 'DEEPSEEK_API_KEY',
    keyUrl: 'https://platform.deepseek.com/api_keys',
    models: ['deepseek-chat', 'deepseek-reasoner'],
  },
  {
    id: 'xai',
    name: 'xAI Grok',
    kind: 'openai',
    baseUrl: 'https://api.x.ai/v1',
    env: 'XAI_API_KEY',
    keyUrl: 'https://console.x.ai',
    models: ['grok-4', 'grok-4-fast', 'grok-3', 'grok-3-mini'],
  },
  {
    id: 'groq',
    name: 'Groq',
    kind: 'openai',
    baseUrl: 'https://api.groq.com/openai/v1',
    env: 'GROQ_API_KEY',
    keyUrl: 'https://console.groq.com/keys',
    models: [
      'openai/gpt-oss-120b',
      'llama-3.3-70b-versatile',
      'llama-3.1-8b-instant',
      'qwen/qwen3-32b',
      'moonshotai/kimi-k2-instruct',
    ],
  },
  {
    id: 'mistral',
    name: 'Mistral',
    kind: 'openai',
    baseUrl: 'https://api.mistral.ai/v1',
    env: 'MISTRAL_API_KEY',
    keyUrl: 'https://console.mistral.ai/api-keys',
    models: [
      'mistral-large-latest',
      'mistral-medium-latest',
      'mistral-small-latest',
      'codestral-latest',
      'ministral-8b-latest',
    ],
  },
  {
    id: 'openrouter',
    name: 'OpenRouter',
    kind: 'openai',
    baseUrl: 'https://openrouter.ai/api/v1',
    env: 'OPENROUTER_API_KEY',
    keyUrl: 'https://openrouter.ai/keys',
    models: [
      'openai/gpt-5',
      'anthropic/claude-sonnet-4.5',
      'google/gemini-2.5-pro',
      'deepseek/deepseek-chat-v3.1',
      'x-ai/grok-4',
      'meta-llama/llama-3.3-70b-instruct',
      'qwen/qwen3-235b-a22b',
      'mistralai/mistral-large-latest',
    ],
  },
  {
    id: 'together',
    name: 'Together AI',
    kind: 'openai',
    baseUrl: 'https://api.together.xyz/v1',
    env: 'TOGETHER_API_KEY',
    keyUrl: 'https://api.together.xyz/settings/api-keys',
    models: [
      'meta-llama/Llama-3.3-70B-Instruct-Turbo',
      'deepseek-ai/DeepSeek-R1',
      'Qwen/Qwen2.5-72B-Instruct-Turbo',
    ],
  },
  {
    id: 'perplexity',
    name: 'Perplexity',
    kind: 'openai',
    baseUrl: 'https://api.perplexity.ai',
    env: 'PERPLEXITY_API_KEY',
    keyUrl: 'https://www.perplexity.ai/settings/api',
    models: ['sonar', 'sonar-pro', 'sonar-reasoning', 'sonar-reasoning-pro', 'sonar-deep-research'],
  },
  {
    id: 'ollama',
    name: 'Ollama (local)',
    kind: 'openai',
    baseUrl: 'http://localhost:11434/v1',
    optionalKey: true,
    editableBaseUrl: true,
    keyUrl: '',
    models: ['llama3.2', 'llama3.1', 'qwen3', 'mistral', 'gemma3', 'deepseek-r1', 'phi4', 'codellama'],
  },
  {
    id: 'lmstudio',
    name: 'LM Studio (local)',
    kind: 'openai',
    baseUrl: 'http://localhost:1234/v1',
    optionalKey: true,
    editableBaseUrl: true,
    keyUrl: '',
    models: [],
  },
  {
    id: 'custom',
    name: 'Custom endpoint',
    kind: 'openai',
    baseUrl: '',
    optionalKey: true,
    editableBaseUrl: true,
    keyUrl: '',
    models: [],
  },
  {
    // Pictures on this Mac: FLUX.2 Klein through mflux (Apple Silicon MLX).
    // Ollama 0.40 can no longer run its image models, so the app drives mflux
    // directly for text-to-image and photo editing.
    id: 'localimage',
    name: 'Local image generator',
    kind: 'mflux',
    image: true,
    baseUrl: '',
    optionalKey: true,
    keyUrl: '',
    models: ['flux2-klein-4b', 'flux3-image-klein', 'z-image-turbo'],
    labels: {
      'flux2-klein-4b': 'FLUX.2 Klein 4B · pictures & photo edits',
      'flux3-image-klein': 'FLUX 3 Image Klein · pictures, text in images, edits',
      'z-image-turbo': 'Z-Image Turbo · photorealistic pictures',
    },
  },
];

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json',
};

class HttpError extends Error {
  constructor(message, status = 500) {
    super(message);
    this.status = status;
  }
}

function providerById(id) {
  return PROVIDERS.find((p) => p.id === id);
}

const localInstalledCache = new Map();

// Local providers only work if their app is installed on this machine. Used just
// to tell the UI "not installed" apart from "installed but not running".
function isLocalAppInstalled(p) {
  if (!p.optionalKey) return false;
  if (p.id === 'custom') return true;
  if (localInstalledCache.has(p.id)) return localInstalledCache.get(p.id);
  const candidates =
    p.id === 'ollama'
      ? [
          '/Applications/Ollama.app',
          path.join(os.homedir(), 'Applications/Ollama.app'),
          path.join(os.homedir(), '.ollama'),
          '/usr/local/bin/ollama',
          '/opt/homebrew/bin/ollama',
        ]
      : p.id === 'lmstudio'
        ? [
            '/Applications/LM Studio.app',
            path.join(os.homedir(), 'Applications/LM Studio.app'),
            path.join(os.homedir(), '.lmstudio'),
            path.join(os.homedir(), '.cache', 'lm-studio'),
          ]
        : p.id === 'localimage'
          ? [
              path.join(os.homedir(), '.local', 'bin', 'mflux-generate-flux2'),
              '/opt/homebrew/bin/mflux-generate-flux2',
              '/usr/local/bin/mflux-generate-flux2',
            ]
          : [];
  const installed = candidates.some((file) => {
    try {
      return existsSync(file);
    } catch {
      return false;
    }
  });
  localInstalledCache.set(p.id, installed);
  return installed;
}

function publicProvider(p) {
  return {
    id: p.id,
    name: p.name,
    kind: p.kind,
    baseUrl: p.baseUrl || '',
    env: p.env || '',
    keyUrl: p.keyUrl || '',
    requiresKey: !p.optionalKey,
    local: !!p.optionalKey,
    image: !!p.image,
    installed: p.optionalKey ? isLocalAppInstalled(p) : true,
    editableBaseUrl: !!p.editableBaseUrl,
    hasEnvKey: !!(p.env && process.env[p.env]),
    models: p.models,
    labels: p.labels || null,
  };
}

// Addresses other devices on the same Wi-Fi can open this server at (so a phone
// can use the app, and through it the local Ollama, without any setup).
function lanUrls() {
  const host = HOST;
  if (host && host !== '0.0.0.0' && host !== '::' && host !== '127.0.0.1' && host !== 'localhost') {
    return [`http://${host}:${currentPort}`];
  }
  const out = [];
  for (const addrs of Object.values(os.networkInterfaces())) {
    for (const a of addrs || []) {
      if (a && a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.')) {
        out.push(`http://${a.address}:${currentPort}`);
      }
    }
  }
  return out;
}

function resolveBase(provider, override) {
  const candidate = (override ? String(override) : provider.baseUrl || '').trim();
  const base = candidate.replace(/\/+$/, '');
  if (!base) throw new HttpError(`No base URL set for ${provider.name}. Add it in Settings.`, 400);
  if (!/^https?:\/\//i.test(base)) throw new HttpError(`Base URL for ${provider.name} must start with http:// or https://`, 400);
  return base;
}

function resolveKey(provider, provided) {
  const given = typeof provided === 'string' ? provided.trim() : '';
  if (given) return given;
  if (provider.env && process.env[provider.env]) return process.env[provider.env];
  return '';
}

// ---------------------------------------------------------------------------
// Tiny HTTP helpers
// ---------------------------------------------------------------------------
function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(body);
}

const MAX_BODY_BYTES = 64 * 1024 * 1024;

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    let tooLarge = false;
    let settled = false;
    const chunks = [];
    const fail = (err) => {
      if (settled) return;
      settled = true;
      reject(err);
    };

    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        // Keep draining the upload instead of destroying the socket, so the
        // browser receives a proper 413 instead of a dropped connection.
        tooLarge = true;
        chunks.length = 0;
        return;
      }
      if (!tooLarge) chunks.push(chunk);
    });
    req.on('end', () => {
      if (settled) return;
      if (tooLarge) {
        fail(new HttpError('Request is too large. Try fewer or smaller attachments.', 413));
        return;
      }
      try {
        const text = Buffer.concat(chunks).toString('utf8');
        settled = true;
        resolve(text ? JSON.parse(text) : {});
      } catch {
        fail(new HttpError('Invalid JSON body', 400));
      }
    });
    req.on('aborted', () => fail(new HttpError('Request was aborted', 400)));
    req.on('error', (err) => fail(err));
  });
}

function errorCode(err) {
  const cause = err?.cause;
  if (!cause) return '';
  if (typeof cause.code === 'string') return cause.code;
  if (Array.isArray(cause.errors) && cause.errors[0]?.code) return cause.errors[0].code;
  return '';
}

function safeOrigin(url) {
  try {
    return new URL(url).origin;
  } catch {
    return typeof url === 'string' ? url : '';
  }
}

// Turns low-level failures into something a person can act on, at least for the
// cases that actually happen: a local server that isn't running, a cloud
// provider that can't be reached, a model that isn't installed.
function describeProviderError(provider, err, base) {
  const message = err?.message || String(err);
  const code = errorCode(err);
  const connectFailure = !!code || message === 'fetch failed' || err?.name === 'TimeoutError';
  const host = safeOrigin(base || provider.baseUrl);

  if (connectFailure) {
    if (provider.id === 'ollama') {
      return `Ollama isn't answering at ${host || 'http://localhost:11434'}. Open the Ollama app (or run "ollama serve" in Terminal), then try again — or pick another model in the picker.`;
    }
    if (provider.id === 'lmstudio') {
      return `LM Studio isn't answering at ${host || 'http://localhost:1234'}. Start its local server (Developer tab → Start Server), then try again.`;
    }
    if (provider.id === 'custom') {
      return `Couldn't connect to ${host || 'the custom endpoint'}${code ? ` (${code})` : ''}. Check that it is running and that the Base URL in Settings is right.`;
    }
    return `Could not reach ${provider.name}${code ? ` (${code})` : ''}. Check your internet connection and try again.`;
  }

  if (provider.id === 'ollama' && err?.status === 404) {
    return `Ollama doesn't have that model yet — ${message}. Run "ollama pull <model>" in Terminal, or pick one of your installed models in the picker.`;
  }
  return message;
}

function friendlyError(err) {
  if (!err) return 'Unknown error';
  const msg = err.message || String(err);
  const cause = err.cause;
  if (msg === 'fetch failed') {
    return `Could not reach the provider${cause?.code ? ` (${cause.code})` : ''}`;
  }
  if (cause && (cause.code || cause.message)) {
    return `${msg} (${cause.code || cause.message})`;
  }
  return msg;
}

async function providerErrorText(res) {
  let raw = '';
  try {
    raw = await res.text();
  } catch {
    /* ignore */
  }
  try {
    const json = JSON.parse(raw);
    const msg = json?.error?.message || json?.error?.error?.message || (typeof json?.error === 'string' ? json.error : '') || json?.message || '';
    if (msg) return `${res.status} — ${String(msg).slice(0, 600)}`;
  } catch {
    /* not JSON */
  }
  const snippet = raw.trim().slice(0, 300);
  return `${res.status} ${res.statusText || 'Error'}${snippet ? ` — ${snippet}` : ''}`;
}

async function* sseEvents(stream) {
  const decoder = new TextDecoder();
  let buf = '';
  for await (const chunk of stream) {
    buf += decoder.decode(chunk, { stream: true });
    let idx;
    while ((idx = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, idx).replace(/\r$/, '');
      buf = buf.slice(idx + 1);
      if (!line.startsWith('data:')) continue;
      const data = line.slice(5).trim();
      if (!data) continue;
      if (data === '[DONE]') {
        yield { done: true };
        return;
      }
      try {
        yield { json: JSON.parse(data) };
      } catch {
        /* keep-alive or partial line — ignore */
      }
    }
  }
}

// Plain newline-delimited JSON stream (Ollama's native /api/* endpoints).
async function* ndjsonObjects(stream) {
  const decoder = new TextDecoder();
  let buf = '';
  for await (const chunk of stream) {
    buf += decoder.decode(chunk, { stream: true });
    let idx;
    while ((idx = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, idx).trim();
      buf = buf.slice(idx + 1);
      if (!line) continue;
      try {
        yield JSON.parse(line);
      } catch {
        /* partial line — ignore */
      }
    }
  }
  const tail = buf.trim();
  if (tail) {
    try {
      yield JSON.parse(tail);
    } catch {
      /* ignore */
    }
  }
}

function parseDataUrl(url) {
  const match = /^data:([^;,]+);base64,([\s\S]+)$/.exec(url);
  if (!match) return null;
  return { mime: match[1], data: match[2] };
}

function normalizeImages(images) {
  if (!Array.isArray(images)) return [];
  const out = [];
  for (const url of images) {
    if (typeof url !== 'string' || out.length >= 8) continue;
    if (/^data:image\/[a-z0-9.+-]+;base64,/i.test(url)) out.push(url);
  }
  return out;
}

function normalizeMessages(messages, system) {
  const out = [];
  if (typeof system === 'string' && system.trim()) out.push({ role: 'system', content: system.trim(), images: [] });
  for (const m of Array.isArray(messages) ? messages : []) {
    if (!m || typeof m !== 'object') continue;
    const content = typeof m.content === 'string' ? m.content : '';
    const images = m.role === 'assistant' ? [] : normalizeImages(m.images);
    if (!content.trim() && !images.length) continue;
    out.push({ role: m.role === 'assistant' ? 'assistant' : 'user', content, images });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Provider streams — each yields {type:'text'|'reasoning'|'error', ...}
// ---------------------------------------------------------------------------
async function* openaiStream(provider, body, apiKey, signal) {
  const base = resolveBase(provider, body.baseUrl);
  const messages = normalizeMessages(body.messages, body.system).map((m) => {
    if (!m.images.length) return { role: m.role, content: m.content };
    const parts = [];
    if (m.content) parts.push({ type: 'text', text: m.content });
    for (const url of m.images) parts.push({ type: 'image_url', image_url: { url } });
    return { role: m.role, content: parts };
  });
  const payload = { model: body.model, messages, stream: true };
  if (Number.isFinite(body.temperature)) payload.temperature = body.temperature;
  if (Number.isFinite(body.maxTokens) && body.maxTokens > 0) {
    if (provider.id === 'openai') payload.max_completion_tokens = Math.round(body.maxTokens);
    else payload.max_tokens = Math.round(body.maxTokens);
  }
  const headers = { 'content-type': 'application/json', accept: 'text/event-stream' };
  if (apiKey) headers.authorization = `Bearer ${apiKey}`;
  if (provider.id === 'openrouter') {
    headers['http-referer'] = 'http://localhost';
    headers['x-title'] = 'AI Hub';
  }

  const res = await fetch(`${base}/chat/completions`, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
    signal,
  });
  if (!res.ok) throw new HttpError(await providerErrorText(res), res.status);
  if (!res.body) throw new HttpError('Empty response from provider');

  for await (const ev of sseEvents(res.body)) {
    if (ev.done) return;
    const json = ev.json;
    if (json?.error) {
      yield { type: 'error', message: json.error.message || JSON.stringify(json.error) };
      return;
    }
    const choice = json?.choices?.[0];
    const delta = choice?.delta ?? choice?.message ?? {};
    const reasoning = delta.reasoning_content ?? delta.reasoning;
    if (typeof reasoning === 'string' && reasoning) yield { type: 'reasoning', text: reasoning };
    const content = delta.content;
    if (typeof content === 'string' && content) yield { type: 'text', text: content };
    else if (Array.isArray(content)) {
      for (const piece of content) if (piece?.text) yield { type: 'text', text: piece.text };
    }
  }
}

async function* anthropicStream(provider, body, apiKey, signal) {
  const base = resolveBase(provider, body.baseUrl);
  const messages = [];
  for (const m of normalizeMessages(body.messages, '').filter((x) => x.role !== 'system')) {
    const blocks = [];
    for (const url of m.images) {
      const parsed = parseDataUrl(url);
      if (parsed) blocks.push({ type: 'image', source: { type: 'base64', media_type: parsed.mime, data: parsed.data } });
    }
    if (m.content) blocks.push({ type: 'text', text: m.content });
    if (!blocks.length) continue;
    const last = messages[messages.length - 1];
    if (last && last.role === m.role) last.content.push(...blocks);
    else messages.push({ role: m.role, content: blocks });
  }
  if (!messages.length) throw new HttpError('Nothing to send', 400);
  if (messages[0].role !== 'user') messages.unshift({ role: 'user', content: [{ type: 'text', text: 'Continue.' }] });

  const payload = {
    model: body.model,
    max_tokens: Number.isFinite(body.maxTokens) && body.maxTokens > 0 ? Math.round(body.maxTokens) : 8192,
    messages,
    stream: true,
  };
  if (typeof body.system === 'string' && body.system.trim()) payload.system = body.system.trim();
  if (Number.isFinite(body.temperature)) payload.temperature = body.temperature;

  const res = await fetch(`${base}/messages`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      accept: 'text/event-stream',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify(payload),
    signal,
  });
  if (!res.ok) throw new HttpError(await providerErrorText(res), res.status);
  if (!res.body) throw new HttpError('Empty response from provider');

  for await (const ev of sseEvents(res.body)) {
    if (ev.done) return;
    const json = ev.json;
    if (json?.type === 'error') {
      yield { type: 'error', message: json.error?.message || 'Anthropic returned an error' };
      return;
    }
    if (json?.type === 'content_block_delta') {
      const d = json.delta || {};
      if (d.type === 'text_delta' && d.text) yield { type: 'text', text: d.text };
      else if (d.type === 'thinking_delta' && d.thinking) yield { type: 'reasoning', text: d.thinking };
    }
    if (json?.type === 'message_stop') return;
  }
}

async function* googleStream(provider, body, apiKey, signal) {
  const base = resolveBase(provider, body.baseUrl);
  const contents = [];
  for (const m of normalizeMessages(body.messages, '').filter((x) => x.role !== 'system')) {
    const role = m.role === 'assistant' ? 'model' : 'user';
    const parts = [];
    for (const url of m.images) {
      const parsed = parseDataUrl(url);
      if (parsed) parts.push({ inlineData: { mimeType: parsed.mime, data: parsed.data } });
    }
    if (m.content) parts.push({ text: m.content });
    if (!parts.length) continue;
    const last = contents[contents.length - 1];
    if (last && last.role === role) last.parts.push(...parts);
    else contents.push({ role, parts });
  }
  if (!contents.length) throw new HttpError('Nothing to send', 400);

  const payload = { contents };
  if (typeof body.system === 'string' && body.system.trim()) {
    payload.systemInstruction = { parts: [{ text: body.system.trim() }] };
  }
  const generationConfig = {};
  if (Number.isFinite(body.temperature)) generationConfig.temperature = body.temperature;
  if (Number.isFinite(body.maxTokens) && body.maxTokens > 0) generationConfig.maxOutputTokens = Math.round(body.maxTokens);
  if (Object.keys(generationConfig).length) payload.generationConfig = generationConfig;

  const url = `${base}/models/${encodeURIComponent(body.model)}:streamGenerateContent?alt=sse`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      accept: 'text/event-stream',
      'x-goog-api-key': apiKey,
    },
    body: JSON.stringify(payload),
    signal,
  });
  if (!res.ok) throw new HttpError(await providerErrorText(res), res.status);
  if (!res.body) throw new HttpError('Empty response from provider');

  for await (const ev of sseEvents(res.body)) {
    if (ev.done) return;
    const json = ev.json;
    if (json?.error) {
      yield { type: 'error', message: json.error.message || 'Gemini returned an error' };
      return;
    }
    const candidate = json?.candidates?.[0];
    if (!candidate) {
      if (json?.promptFeedback?.blockReason) {
        yield { type: 'error', message: `Gemini blocked the prompt (${json.promptFeedback.blockReason})` };
        return;
      }
      continue;
    }
    for (const part of candidate.content?.parts || []) {
      if (!part.text) continue;
      yield part.thought ? { type: 'reasoning', text: part.text } : { type: 'text', text: part.text };
    }
  }
}

// Ollama's hosted API (https://ollama.com/api/chat) with an OLLAMA_API_KEY
// bearer token; streams newline-delimited JSON events.
async function* ollamaCloudStream(provider, body, apiKey, signal) {
  const base = resolveBase(provider, body.baseUrl);
  const messages = normalizeMessages(body.messages, body.system).map((m) => {
    const message = { role: m.role, content: m.content };
    if (m.images.length) {
      message.images = m.images.map((url) => {
        const parsed = parseDataUrl(url);
        return parsed ? parsed.data : url;
      });
    }
    return message;
  });
  const options = {};
  if (Number.isFinite(body.temperature)) options.temperature = body.temperature;
  if (Number.isFinite(body.maxTokens) && body.maxTokens > 0) options.num_predict = Math.round(body.maxTokens);

  const payload = { model: body.model, messages, stream: true };
  if (Object.keys(options).length) payload.options = options;

  const res = await fetch(`${base}/api/chat`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      accept: 'application/x-ndjson',
      authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify(payload),
    signal,
  });
  if (!res.ok) throw new HttpError(await providerErrorText(res), res.status);
  if (!res.body) throw new HttpError('Empty response from provider');

  for await (const event of ndjsonObjects(res.body)) {
    if (event?.error) {
      yield { type: 'error', message: String(event.error) };
      return;
    }
    const thinking = event?.message?.thinking;
    if (typeof thinking === 'string' && thinking) yield { type: 'reasoning', text: thinking };
    const content = event?.message?.content;
    if (typeof content === 'string' && content) yield { type: 'text', text: content };
    if (event?.done) return;
  }
}

// ---------------------------------------------------------------------------
// Local pictures — mflux (FLUX.2 Klein, FLUX 3 Image Klein, Z-Image Turbo)
// running on Apple MLX. Ollama 0.40's own image models no longer run, so the
// app drives mflux directly: a prompt makes a picture, attached photos are
// handed to the model's edit mode (like editing with a chat message).
// ---------------------------------------------------------------------------
const MFLUX_MODELS = {
  'flux2-klein-4b': {
    bin: 'mflux-generate-flux2',
    editBin: 'mflux-generate-flux2-edit',
    steps: 4,
    quantize: 4,
    label: 'FLUX.2 Klein 4B',
  },
  'flux2-klein-9b': {
    bin: 'mflux-generate-flux2',
    editBin: 'mflux-generate-flux2-edit',
    steps: 4,
    quantize: 4,
    label: 'FLUX.2 Klein 9B',
  },
  'flux3-image-klein': {
    bin: 'mflux-generate-flux3',
    editBin: 'mflux-generate-flux3-edit',
    steps: 16,
    quantize: 4,
    label: 'FLUX 3 Image Klein',
  },
  'z-image-turbo': {
    bin: 'mflux-generate-z-image-turbo',
    steps: 9,
    quantize: 4,
    label: 'Z-Image Turbo',
  },
};

function mfluxBinary(name) {
  const candidates = [
    path.join(os.homedir(), '.local', 'bin', name),
    `/opt/homebrew/bin/${name}`,
    `/usr/local/bin/${name}`,
  ];
  return (
    candidates.find((file) => {
      try {
        return existsSync(file);
      } catch {
        return false;
      }
    }) || ''
  );
}

// 1024x1024 is the models' sweet spot; a prompt that asks for a size or a wide /
// tall picture gets that shape instead of being cropped.
function pickImageSize(prompt) {
  const clamp = (n) => Math.min(1536, Math.max(512, Math.round(n / 16) * 16));
  const explicit = /\b(\d{3,4})\s*[x×]\s*(\d{3,4})\b/i.exec(prompt);
  if (explicit) return { width: clamp(Number(explicit[1])), height: clamp(Number(explicit[2])) };
  if (/\b(wide|landscape|panoram\w*|16:9)\b/i.test(prompt)) return { width: 1280, height: 768 };
  if (/\b(tall|vertical|9:16)\b/i.test(prompt)) return { width: 768, height: 1280 };
  return { width: 1024, height: 1024 };
}

function pngDimensions(buf) {
  if (buf.length >= 24 && buf.toString('ascii', 1, 4) === 'PNG') {
    return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  }
  return { width: 0, height: 0 };
}

function explainMfluxFailure(stderr) {
  const text = String(stderr || '');
  if (/No Metal device available/i.test(text)) {
    return 'The local image generator needs this Mac\'s GPU, which isn\'t available in this session. Start AI Hub from the desktop app or with "npm start" in Terminal, then try again.';
  }
  if (/No module named|ModuleNotFoundError/i.test(text)) {
    return 'The local image generator is missing a piece. Run "uv tool install --upgrade mflux" in Terminal, then try again.';
  }
  if (/out of memory|Insufficient Memory|InsufficientMemory/i.test(text)) {
    return 'Not enough memory for that size on this Mac. Try a smaller size (like 768x768) or quit other heavy apps, then try again.';
  }
  const lines = text
    .replace(/\x1b\[[0-9;]*[A-Za-z]/g, '')
    .split(/\r?\n|\r/)
    .map((l) => l.trim())
    .filter((l) => l && !/^\d{1,3}%\|/.test(l) && !/\|.*it\/s\]/.test(l) && !/^Fetching \d+ files/.test(l));
  const last =
    lines.filter((l) => /error|failed|not found|exception|traceback|killed/i.test(l)).pop() ||
    lines[lines.length - 1] ||
    '';
  return last ? `The image generator stopped: ${last.slice(0, 300)}` : 'The image generator stopped before making the picture. Try again.';
}

async function* mfluxImageStream(provider, body, signal) {
  const model = String(body.model || 'flux2-klein-4b');
  const cfg = MFLUX_MODELS[model];
  if (!cfg) {
    throw new HttpError(`The local image generator doesn't know the model "${model}". Pick one from the list in the model picker.`, 400);
  }

  const messages = normalizeMessages(body.messages, body.system);
  const lastUser = [...messages].reverse().find((m) => m.role === 'user');
  const prompt = (lastUser?.content || '').trim();
  const refs = lastUser?.images || [];
  if (!prompt) throw new HttpError('Tell the image generator what to draw — for example "a red fox in fresh snow, golden hour".', 400);

  let useEdit = refs.length > 0 && !!cfg.editBin;
  let binName = useEdit ? cfg.editBin : cfg.bin;
  let bin = mfluxBinary(binName);
  if (useEdit && !bin) {
    useEdit = false;
    binName = cfg.bin;
    bin = mfluxBinary(binName);
  }
  if (!bin) {
    throw new HttpError(
      'The local image generator (mflux) is not installed on this Mac. Run "uv tool install mflux" in Terminal, then Refresh models.',
      400,
    );
  }

  const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'aihub-image-'));
  const seed = Math.floor(Math.random() * 2147483647);
  const started = Date.now();
  const outPath = path.join(tmpDir, 'image.png');
  let child = null;

  try {
    const args = [
      '--model',
      model,
      '--quantize',
      String(cfg.quantize),
      '--low-ram',
      '--prompt',
      prompt,
      '--steps',
      String(cfg.steps),
      '--seed',
      String(seed),
    ];

    let width = 0;
    let height = 0;
    const refPaths = [];
    for (let i = 0; i < refs.length && i < 8; i++) {
      const parsed = parseDataUrl(refs[i]);
      if (!parsed) continue;
      const ext = /jpe?g/i.test(parsed.mime) ? 'jpg' : /webp/i.test(parsed.mime) ? 'webp' : 'png';
      const refPath = path.join(tmpDir, `reference-${i + 1}.${ext}`);
      await writeFile(refPath, Buffer.from(parsed.data, 'base64'));
      refPaths.push(refPath);
    }
    if (useEdit && refPaths.length) {
      args.push('--image-paths', ...refPaths);
      // No --width/--height for edits: the model keeps the photo's shape.
    } else {
      const size = pickImageSize(prompt);
      width = size.width;
      height = size.height;
      args.push('--width', String(width), '--height', String(height));
    }
    args.push('--output', outPath);

    child = spawn(bin, args, {
      cwd: tmpDir,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, PYTHONUNBUFFERED: '1' },
    });

    const queue = [];
    let notify = null;
    const wake = () => {
      if (notify) {
        const n = notify;
        notify = null;
        n();
      }
    };
    let stderr = '';
    let exit = null;
    let aborted = false;
    let lastPct = -1;

    const handleChunk = (text, isErr) => {
      if (isErr) stderr = (stderr + text).slice(-8000);
      const pcts = [...text.matchAll(/(\d{1,3})%/g)].map((m) => Number(m[1]));
      if (!pcts.length) return;
      const pct = Math.max(...pcts);
      if (pct <= 100 && pct > lastPct) {
        lastPct = pct;
        queue.push({ type: 'status', text: `Creating the image… ${pct}%` });
        wake();
      }
    };
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', (d) => handleChunk(d, false));
    child.stderr.on('data', (d) => handleChunk(d, true));
    child.on('error', (err) => {
      exit = { err };
      wake();
    });
    child.on('close', (code, sig) => {
      exit = { code, sig };
      wake();
    });
    const onAbort = () => {
      aborted = true;
      try {
        child.kill('SIGTERM');
      } catch {
        /* already gone */
      }
    };
    if (signal) signal.addEventListener('abort', onAbort, { once: true });

    yield {
      type: 'status',
      text: useEdit
        ? `Editing your photo with ${cfg.label}… this can take a couple of minutes on this Mac.`
        : `Drawing with ${cfg.label}… this can take a couple of minutes on this Mac.`,
    };

    while (!exit) {
      while (queue.length) yield queue.shift();
      if (exit) break;
      await new Promise((resolve) => {
        notify = resolve;
        setTimeout(resolve, 600);
      });
    }
    while (queue.length) yield queue.shift();
    if (signal) signal.removeEventListener('abort', onAbort);
    if (aborted) return;
    if (exit.err) {
      if (exit.err.code === 'ENOENT') {
        yield {
          type: 'error',
          message: 'The local image generator (mflux) is not installed on this Mac. Run "uv tool install mflux" in Terminal, then try again.',
        };
        return;
      }
      yield { type: 'error', message: `The image generator could not start: ${exit.err.message || exit.err}` };
      return;
    }
    if (exit.code !== 0) {
      yield { type: 'error', message: explainMfluxFailure(stderr) };
      return;
    }

    let data;
    try {
      data = await readFile(outPath);
    } catch {
      yield { type: 'error', message: 'The image generator finished without writing a picture. Try again.' };
      return;
    }
    const dims = pngDimensions(data);
    yield {
      type: 'image',
      dataUrl: `data:image/png;base64,${data.toString('base64')}`,
      width: width || dims.width,
      height: height || dims.height,
      model,
      label: cfg.label,
      seed,
      edited: useEdit,
      ms: Date.now() - started,
    };
  } finally {
    if (child && !child.killed) {
      try {
        child.kill('SIGTERM');
      } catch {
        /* already gone */
      }
    }
    await rm(tmpDir, { recursive: true, force: true }).catch(() => {});
  }
}

function streamChat(provider, body, apiKey, signal) {
  if (provider.kind === 'mflux') return mfluxImageStream(provider, body, signal);
  if (provider.kind === 'anthropic') return anthropicStream(provider, body, apiKey, signal);
  if (provider.kind === 'google') return googleStream(provider, body, apiKey, signal);
  if (provider.kind === 'ollamacloud') return ollamaCloudStream(provider, body, apiKey, signal);
  return openaiStream(provider, body, apiKey, signal);
}

// ---------------------------------------------------------------------------
// Live model lists
// ---------------------------------------------------------------------------
async function fetchModels(provider, apiKey, baseOverride, timeoutMs = 20000) {
  if (provider.kind === 'mflux') {
    if (!isLocalAppInstalled(provider)) {
      throw new HttpError('Not installed on this Mac. Run "uv tool install mflux" in Terminal.', 400);
    }
    return [...(provider.models || [])];
  }
  const base = resolveBase(provider, baseOverride);
  const headers = { accept: 'application/json' };
  let url = `${base}/models`;
  if (provider.kind === 'anthropic') {
    headers['x-api-key'] = apiKey;
    headers['anthropic-version'] = '2023-06-01';
    url = `${base}/models?limit=100`;
  } else if (provider.kind === 'google') {
    headers['x-goog-api-key'] = apiKey;
    url = `${base}/models?pageSize=200`;
  } else if (provider.kind === 'ollamacloud') {
    if (apiKey) headers.authorization = `Bearer ${apiKey}`;
    url = `${base}/api/tags`;
  } else if (apiKey) {
    headers.authorization = `Bearer ${apiKey}`;
  }

  const res = await fetch(url, { headers, signal: AbortSignal.timeout(timeoutMs) });
  if (!res.ok) throw new HttpError(await providerErrorText(res), res.status);
  const json = await res.json();

  let ids = [];
  if (Array.isArray(json?.data)) ids = json.data.map((m) => m?.id).filter(Boolean);
  else if (Array.isArray(json?.models)) ids = json.models.map((m) => m?.name || m?.id).filter(Boolean).map((n) => String(n).replace(/^models\//, ''));
  else if (Array.isArray(json)) ids = json.map((m) => m?.id ?? m?.name ?? m).filter((x) => typeof x === 'string');

  ids = ids
    .filter((id) => typeof id === 'string')
    .filter((id) => !/embed|whisper|tts|dall-?e|moderation|transcribe|audio|realtime|rerank|guard|similarity|search-|ocr|imagen|veo|flux|z-image|sdxl|diffusion/i.test(id))
    .sort((a, b) => a.localeCompare(b));

  return [...new Set(ids)].slice(0, 400);
}

// ---------------------------------------------------------------------------
// Route handlers
// ---------------------------------------------------------------------------
async function handleChat(req, res) {
  const body = await readJsonBody(req);
  const provider = providerById(body.provider);
  if (!provider) return sendJson(res, 400, { error: 'Unknown provider' });
  if (!body.model) return sendJson(res, 400, { error: 'No model selected' });

  const apiKey = resolveKey(provider, body.apiKey);
  if (!apiKey && !provider.optionalKey) {
    return sendJson(res, 400, { error: `No API key for ${provider.name}. Add one in Settings.` });
  }

  res.on('error', () => {
    /* the client went away mid-stream — nothing to do */
  });
  res.writeHead(200, {
    'content-type': 'application/x-ndjson; charset=utf-8',
    'cache-control': 'no-cache, no-transform',
    'x-accel-buffering': 'no',
  });

  const controller = new AbortController();
  res.on('close', () => {
    if (!res.writableEnded) controller.abort();
  });
  const write = (obj) => {
    if (!res.writableEnded) res.write(`${JSON.stringify(obj)}\n`);
  };

  let baseForErrors = '';
  try {
    baseForErrors = resolveBase(provider, body.baseUrl);
  } catch {
    baseForErrors = '';
  }

  try {
    for await (const ev of streamChat(provider, body, apiKey, controller.signal)) {
      if (ev.type === 'error') {
        write({ type: 'error', message: ev.message });
        break;
      }
      write(ev);
    }
  } catch (err) {
    if (err?.name !== 'AbortError') {
      write({ type: 'error', message: describeProviderError(provider, err, baseForErrors) });
    }
  }
  write({ type: 'done' });
  res.end();
}

async function handleModels(req, res) {
  const body = await readJsonBody(req);
  const provider = providerById(body.provider);
  if (!provider) return sendJson(res, 404, { error: 'Unknown provider' });

  const apiKey = resolveKey(provider, body.apiKey);
  if (!apiKey && !provider.optionalKey) {
    return sendJson(res, 400, { error: `Add an API key for ${provider.name} first.` });
  }

  let baseForErrors = '';
  try {
    baseForErrors = resolveBase(provider, body.baseUrl);
  } catch {
    baseForErrors = '';
  }

  try {
    const models = await fetchModels(provider, apiKey, body.baseUrl);
    sendJson(res, 200, { models });
  } catch (err) {
    sendJson(res, 502, { error: describeProviderError(provider, err, baseForErrors) });
  }
}

// Quick reachability check for local providers (Ollama, LM Studio, a custom
// endpoint), done by the server so the browser never has to talk cross-origin.
async function handleLocalStatus(req, res) {
  const body = await readJsonBody(req);
  const entries = Array.isArray(body.providers) ? body.providers.slice(0, 8) : [];
  const status = {};

  await Promise.all(
    entries.map(async (entry) => {
      const provider = providerById(entry?.id);
      if (!provider) return;
      if (provider.kind === 'mflux') {
        try {
          const models = await fetchModels(provider, '', '');
          status[provider.id] = { reachable: true, models };
        } catch (err) {
          status[provider.id] = { reachable: false, models: [], error: describeProviderError(provider, err, '') };
        }
        return;
      }
      let base = '';
      try {
        base = resolveBase(provider, entry.baseUrl);
      } catch {
        status[provider.id] = { reachable: false, models: [], error: 'No base URL set' };
        return;
      }
      try {
        const models = await fetchModels(provider, resolveKey(provider, ''), base, 1500);
        status[provider.id] = { reachable: true, models };
      } catch (err) {
        status[provider.id] = { reachable: false, models: [], error: describeProviderError(provider, err, base) };
      }
    }),
  );

  sendJson(res, 200, { status });
}

async function serveStatic(req, res, pathname) {
  let rel = pathname;
  try {
    rel = decodeURIComponent(pathname);
  } catch {
    /* keep raw */
  }
  if (rel === '/' || rel === '') rel = '/index.html';

  // Desktop builds carry the whole UI inside the executable.
  const embedded = globalThis.__AIHUB_EMBEDDED__;
  if (embedded && embedded.files) {
    const encoded = Object.prototype.hasOwnProperty.call(embedded.files, rel) ? embedded.files[rel] : null;
    if (encoded == null) return sendJson(res, 404, { error: 'Not found' });
    const data = Buffer.from(encoded, 'base64');
    res.writeHead(200, {
      'content-type': MIME[path.extname(rel).toLowerCase()] || 'application/octet-stream',
      'cache-control': 'no-cache',
    });
    res.end(req.method === 'HEAD' ? undefined : data);
    return;
  }

  const filePath = path.normalize(path.join(PUBLIC_DIR, rel));
  if (filePath !== PUBLIC_DIR && !filePath.startsWith(PUBLIC_DIR + path.sep)) {
    return sendJson(res, 403, { error: 'Forbidden' });
  }
  try {
    const data = await readFile(filePath);
    res.writeHead(200, {
      'content-type': MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream',
      'cache-control': 'no-cache',
    });
    res.end(req.method === 'HEAD' ? undefined : data);
  } catch {
    sendJson(res, 404, { error: 'Not found' });
  }
}

// ---------------------------------------------------------------------------
// Ollama model management (list / pull / delete local models)
// ---------------------------------------------------------------------------
function ollamaOrigin(override) {
  const provider = providerById('ollama');
  const base = resolveBase(provider, override);
  return base.replace(/\/v1\/?$/, '');
}

async function handleOllamaModels(req, res) {
  const body = await readJsonBody(req);
  const provider = providerById('ollama');
  let origin;
  try {
    origin = ollamaOrigin(body.baseUrl);
  } catch (err) {
    return sendJson(res, 400, { error: err.message, models: [] });
  }
  try {
    const r = await fetch(`${origin}/api/tags`, { signal: AbortSignal.timeout(5000) });
    if (!r.ok) throw new HttpError(await providerErrorText(r), r.status);
    const data = await r.json();
    const models = (Array.isArray(data?.models) ? data.models : []).map((m) => ({
      name: String(m.name || m.model || ''),
      size: Number(m.size) || 0,
      parameters: String(m.details?.parameter_size || ''),
      quantization: String(m.details?.quantization_level || ''),
      family: String(m.details?.family || ''),
      modifiedAt: String(m.modified_at || ''),
    }));
    sendJson(res, 200, { models, running: true });
  } catch (err) {
    sendJson(res, 502, { error: describeProviderError(provider, err, origin), models: [], running: false });
  }
}

async function handleOllamaPull(req, res) {
  const body = await readJsonBody(req);
  const name = String(body.name || '').trim();
  if (!/^[A-Za-z0-9._:/-]{1,120}$/.test(name)) {
    return sendJson(res, 400, { error: 'Enter a model name like llama3.2 or qwen3:4b' });
  }
  const provider = providerById('ollama');
  let origin;
  try {
    origin = ollamaOrigin(body.baseUrl);
  } catch (err) {
    return sendJson(res, 400, { error: err.message });
  }

  res.on('error', () => {
    /* client went away */
  });
  res.writeHead(200, {
    'content-type': 'application/x-ndjson; charset=utf-8',
    'cache-control': 'no-cache, no-transform',
    'x-accel-buffering': 'no',
  });
  const controller = new AbortController();
  res.on('close', () => {
    if (!res.writableEnded) controller.abort();
  });
  const write = (obj) => {
    if (!res.writableEnded) res.write(`${JSON.stringify(obj)}\n`);
  };

  try {
    const r = await fetch(`${origin}/api/pull`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name, stream: true }),
      signal: controller.signal,
    });
    if (!r.ok) throw new HttpError(await providerErrorText(r), r.status);
    const decoder = new TextDecoder();
    let buf = '';
    for await (const chunk of r.body) {
      buf += decoder.decode(chunk, { stream: true });
      let nl;
      while ((nl = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, nl).trim();
        buf = buf.slice(nl + 1);
        if (!line) continue;
        try {
          const evt = JSON.parse(line);
          write({
            type: 'progress',
            status: String(evt.status || ''),
            completed: Number(evt.completed) || 0,
            total: Number(evt.total) || 0,
            error: evt.error ? String(evt.error) : '',
          });
        } catch {
          /* ignore keep-alives */
        }
      }
    }
  } catch (err) {
    if (err?.name !== 'AbortError') write({ type: 'error', message: describeProviderError(provider, err, origin) });
  }
  write({ type: 'done' });
  res.end();
}

async function handleOllamaDelete(req, res) {
  const body = await readJsonBody(req);
  const name = String(body.name || '').trim();
  if (!name) return sendJson(res, 400, { error: 'No model given' });
  const provider = providerById('ollama');
  let origin;
  try {
    origin = ollamaOrigin(body.baseUrl);
  } catch (err) {
    return sendJson(res, 400, { error: err.message });
  }
  try {
    const r = await fetch(`${origin}/api/delete`, {
      method: 'DELETE',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name }),
      signal: AbortSignal.timeout(10000),
    });
    if (!r.ok) throw new HttpError(await providerErrorText(r), r.status);
    sendJson(res, 200, { ok: true });
  } catch (err) {
    sendJson(res, 502, { error: describeProviderError(provider, err, origin) });
  }
}

// ---------------------------------------------------------------------------
// "Add a web page": fetch a URL and keep its readable text
// ---------------------------------------------------------------------------
const ENTITY_MAP = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ndash: '–',
  mdash: '—',
  hellip: '…',
  rsquo: '’',
  lsquo: '‘',
  ldquo: '“',
  rdquo: '”',
  copy: '©',
  reg: '®',
  trade: '™',
};

function decodeEntities(text) {
  return String(text).replace(/&(#x?[0-9a-f]+|[a-z][a-z0-9]*);/gi, (match, code) => {
    if (code[0] === '#') {
      const num = code[1] === 'x' || code[1] === 'X' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      if (Number.isFinite(num) && num > 0 && num <= 0x10ffff) {
        try {
          return String.fromCodePoint(num);
        } catch {
          return match;
        }
      }
      return match;
    }
    const mapped = ENTITY_MAP[code.toLowerCase()];
    return mapped !== undefined ? mapped : match;
  });
}

function htmlToText(html) {
  let out = String(html);
  out = out.replace(/<script[\s\S]*?<\/script>/gi, ' ');
  out = out.replace(/<style[\s\S]*?<\/style>/gi, ' ');
  out = out.replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ');
  out = out.replace(/<svg[\s\S]*?<\/svg>/gi, ' ');
  out = out.replace(/<!--[\s\S]*?-->/g, ' ');
  out = out.replace(/<(?:br|hr)\s*\/?>/gi, '\n');
  out = out.replace(/<li[^>]*>/gi, '\n• ');
  out = out.replace(/<\/(p|div|section|article|main|aside|header|footer|li|ul|ol|h[1-6]|tr|blockquote|pre|table)>/gi, '\n');
  out = out.replace(/<[^>]+>/g, ' ');
  out = decodeEntities(out);
  return out
    .split('\n')
    .map((line) => line.replace(/[ \t\u00a0]+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

async function readLimitedText(res, maxBytes) {
  if (!res.body) return '';
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let out = '';
  let size = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.byteLength;
    out += decoder.decode(value, { stream: true });
    if (size >= maxBytes) {
      try {
        await reader.cancel();
      } catch {
        /* ignore */
      }
      break;
    }
  }
  return out;
}

async function handleFetchUrl(req, res) {
  const body = await readJsonBody(req);
  let url;
  try {
    url = new URL(String(body.url || '').trim());
  } catch {
    return sendJson(res, 400, { error: 'Enter a valid address, like https://example.com/article' });
  }
  if (!/^https?:$/.test(url.protocol)) {
    return sendJson(res, 400, { error: 'Only http and https links can be added' });
  }

  try {
    const r = await fetch(url, {
      redirect: 'follow',
      signal: AbortSignal.timeout(15000),
      headers: {
        'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X) AppleWebKit/605.1.15 AIHub',
        accept: 'text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.5',
      },
    });
    if (!r.ok) {
      return sendJson(res, 502, { error: `The page answered ${r.status}${r.statusText ? ` ${r.statusText}` : ''}` });
    }
    const type = String(r.headers.get('content-type') || '').toLowerCase();
    const raw = await readLimitedText(r, 1_500_000);

    let title = url.hostname;
    let text;
    if (type.includes('html') || /^\s*<(!doctype|html)/i.test(raw)) {
      const match = raw.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
      if (match) {
        const clean = decodeEntities(match[1].replace(/\s+/g, ' ').trim()).slice(0, 120);
        if (clean) title = clean;
      }
      text = htmlToText(raw);
    } else if (type.startsWith('text/') || type.includes('json') || type.includes('xml')) {
      text = raw;
    } else {
      const kind = type.split(';')[0] || 'a file';
      return sendJson(res, 415, { error: `That link is ${kind} — AI Hub can read web pages and text files.` });
    }

    if (!text.trim()) return sendJson(res, 422, { error: 'No readable text was found on that page' });
    const clipped = text.length > 60000;
    sendJson(res, 200, { title, url: url.href, text: text.slice(0, 60000), clipped });
  } catch (err) {
    const code = errorCode(err);
    const message =
      err?.name === 'TimeoutError'
        ? 'That page took too long to answer'
        : code
          ? `Could not reach that site (${code})`
          : friendlyError(err);
    sendJson(res, 502, { error: message });
  }
}

// ---------------------------------------------------------------------------
// Desktop installers: list, download and a one-click /download page
// ---------------------------------------------------------------------------
function downloadOrder(name) {
  if (/-macOS-arm64\./i.test(name)) return 0;
  if (/-macOS-x64\./i.test(name)) return 1;
  if (/-Windows-/i.test(name)) return 2;
  if (/-Linux-/i.test(name)) return 3;
  return 4;
}

function decodedSize(stat, filePath) {
  let padding = 0;
  try {
    const fd = openSync(filePath, 'r');
    const tail = Buffer.alloc(2);
    readSync(fd, tail, 0, 2, Math.max(0, stat.size - 2));
    closeSync(fd);
    const text = tail.toString('latin1');
    if (text.endsWith('==')) padding = 2;
    else if (text.endsWith('=')) padding = 1;
  } catch {
    /* size guess without the padding is close enough */
  }
  return Math.max(0, Math.floor((stat.size / 4) * 3) - padding);
}

function fileNameFromPayload(base) {
  if (/-macOS-/i.test(base)) return `${base}.dmg`;
  if (/-Windows-/i.test(base)) return `${base}.zip`;
  if (/-Linux-/i.test(base)) return `${base}.tar.gz`;
  return base;
}

// downloads/ may hold plain installers (for local runs) and/or base64 payloads
// (`.b64.txt`, which is what the published site carries — the publisher
// refuses .dmg and .zip files).
function listDownloads() {
  try {
    const found = [];
    for (const name of readdirSync(DOWNLOAD_DIR)) {
      const full = path.join(DOWNLOAD_DIR, name);
      let stat;
      try {
        stat = statSync(full);
        if (!stat.isFile()) continue;
      } catch {
        continue;
      }
      const payload = /^(AI-Hub-.+?)\.b64\.txt$/i.exec(name);
      if (payload) {
        const finalName = fileNameFromPayload(payload[1]);
        found.push({
          name: finalName,
          stored: name,
          size: decodedSize(stat, full),
          updatedAt: stat.mtimeMs,
          url: `/downloads/${encodeURIComponent(name)}`,
          encoding: 'base64',
        });
        continue;
      }
      if (/\.(dmg|zip|tar\.gz|gz)$/i.test(name)) {
        found.push({ name, stored: name, size: stat.size, updatedAt: stat.mtimeMs, url: `/downloads/${encodeURIComponent(name)}`, encoding: 'file' });
      }
    }
    const hasMacDmg = found.some((file) => /-macOS-.+\.dmg$/i.test(file.name));
    return found
      .filter((file) => !(hasMacDmg && /-macOS-.+\.zip$/i.test(file.name))) // the .dmg supersedes the .zip for Mac
      .sort((a, b) => downloadOrder(a.name) - downloadOrder(b.name) || a.name.localeCompare(b.name));
  } catch {
    return [];
  }
}

function handleDownloadsList(req, res) {
  sendJson(res, 200, { downloads: listDownloads(), embedded: !!globalThis.__AIHUB_EMBEDDED__ });
}

function handleDownloadFile(req, res, rawName) {
  let name = rawName;
  try {
    name = decodeURIComponent(rawName);
  } catch {
    /* keep raw */
  }
  if (!/^[A-Za-z0-9._ +-]+$/.test(name) || name.includes('..')) return sendJson(res, 404, { error: 'Not found' });
  const filePath = path.join(DOWNLOAD_DIR, name);
  let stat;
  try {
    stat = statSync(filePath);
    if (!stat.isFile()) throw new Error('not a file');
  } catch {
    return sendJson(res, 404, { error: 'Not found' });
  }
  const ext = name.toLowerCase();
  const type = ext.endsWith('.dmg')
    ? 'application/x-apple-diskimage'
    : ext.endsWith('.zip')
      ? 'application/zip'
      : ext.endsWith('.txt')
        ? 'text/plain; charset=utf-8'
        : 'application/gzip';
  const headers = {
    'content-type': type,
    'content-disposition': `attachment; filename="${name}"`,
    'cache-control': 'no-cache',
  };
  // Cloud Run caps a non-chunked HTTP/1 response at 32 MiB. Leaving the length
  // off a large GET makes Node send it chunked, which has no size limit.
  if (req.method === 'HEAD' || stat.size <= 30 * 1024 * 1024) headers['content-length'] = stat.size;
  res.writeHead(200, headers);
  if (req.method === 'HEAD') return res.end();
  const stream = createReadStream(filePath);
  stream.on('error', () => res.destroy());
  stream.pipe(res);
}

function escapeHtmlText(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

function downloadLabel(name) {
  const cleaned = name.replace(/^AI-Hub(?:-[\d.]+)?-?/i, '').replace(/\.(dmg|zip|tar\.gz|gz)$/i, '');
  const labels = {
    'macOS-arm64': ['Download for Mac', 'Apple Silicon — M1, M2, M3, M4 · .dmg'],
    'macOS-x64': ['Mac with Intel chip', 'Intel processor · .dmg'],
    'Windows-x64': ['Download for Windows', 'Windows 10 / 11 · .zip'],
    'Linux-x64': ['Download for Linux', 'Linux 64-bit · .tar.gz'],
  };
  const [title, sub] = labels[cleaned] || [cleaned || name, name];
  return { title, sub };
}

function formatSize(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '';
  return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.round(bytes / 1024)} KB`;
}

function handleDownloadPage(req, res) {
  const downloads = listDownloads();
  const cards = downloads
    .map((file) => {
      const { title, sub } = downloadLabel(file.name);
      const inner = `<span class="card-title">${escapeHtmlText(title)}</span>
        <span class="card-sub">${escapeHtmlText(sub)}</span>
        <span class="card-meta">${escapeHtmlText(formatSize(file.size))}</span>`;
      if (file.encoding === 'base64') {
        return `<button class="card" type="button" data-url="${escapeHtmlText(file.url)}" data-name="${escapeHtmlText(file.name)}">${inner}</button>`;
      }
      return `<a class="card" href="${escapeHtmlText(file.url)}" download>${inner}</a>`;
    })
    .join('\n');
  const body = downloads.length
    ? `<div class="cards">${cards}</div>
      <ol class="steps">
        <li>Open the download. On a Mac, open the disk image and drag <strong>AI Hub</strong> onto <strong>Applications</strong>; on Windows or Linux, run it straight from the folder.</li>
        <li>Open AI Hub. It starts on your computer and opens in your browser.</li>
        <li>First time on a Mac: if macOS asks, right-click the app → <em>Open</em> → <em>Open</em>.</li>
      </ol>`
    : `<p class="empty">No installers are bundled with this copy of AI Hub yet.</p>`;

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Download AI Hub</title>
<style>
  :root { color-scheme: light dark; --bg:#ffffff; --card:#f6f6f9; --text:#15151c; --muted:#70707f; --accent:#4f46e5; --border:#e6e6ee; }
  @media (prefers-color-scheme: dark) { :root { --bg:#0f0f13; --card:#17171d; --text:#ececf2; --muted:#9292a4; --accent:#8b86ff; --border:#262631; } }
  * { box-sizing: border-box; }
  body { margin:0; min-height:100vh; display:flex; align-items:center; justify-content:center; padding:32px 20px;
    font-family:-apple-system,BlinkMacSystemFont,'SF Pro Text','Segoe UI',Inter,sans-serif; background:var(--bg); color:var(--text); letter-spacing:-0.008em; }
  main { width:100%; max-width:680px; }
  .brand { display:flex; align-items:center; gap:12px; margin-bottom:10px; }
  .brand img { width:46px; height:46px; border-radius:12px; }
  h1 { margin:0; font-size:26px; letter-spacing:-0.03em; }
  p.lead { margin:0 0 22px; color:var(--muted); font-size:15px; line-height:1.55; }
  .cards { display:grid; gap:10px; grid-template-columns:repeat(auto-fit,minmax(260px,1fr)); }
  .card { display:flex; flex-direction:column; gap:3px; padding:16px 18px; border:1px solid var(--border); border-radius:16px;
    background:var(--card); text-decoration:none; color:inherit; transition:border-color .12s ease, transform .12s ease; }
  .card:hover { border-color:var(--accent); transform:translateY(-1px); }
  button.card { font:inherit; color:inherit; text-align:left; cursor:pointer; width:100%; }
  button.card.busy { opacity:.6; pointer-events:none; }
  .card-title { font-weight:650; font-size:15px; }
  .card-sub { color:var(--muted); font-size:13px; }
  .card-meta { margin-top:8px; color:var(--accent); font-weight:600; font-size:12.5px; }
  .steps { margin:24px 0 0; padding-left:20px; color:var(--muted); font-size:13.5px; line-height:1.8; }
  .steps strong, .steps em { color:var(--text); font-style:normal; }
  .empty { color:var(--muted); }
  footer { margin-top:26px; color:var(--muted); font-size:12px; }
  a.back { color:var(--accent); text-decoration:none; }
</style>
</head>
<body>
<main>
  <div class="brand"><img src="/apple-touch-icon.png" alt="" /><h1>AI Hub for your computer</h1></div>
  <p class="lead">One app, every AI model. Download it once — it runs on its own, with no setup, and opens in your browser.</p>
  ${body}
  <footer>Your chats and API keys stay in your browser on the computer where you install it. <a class="back" href="/">Open AI Hub →</a></footer>
</main>
<script>
  async function grab(btn) {
    const url = btn.dataset.url;
    const name = btn.dataset.name;
    const meta = btn.querySelector('.card-meta');
    const original = meta.textContent;
    btn.classList.add('busy');
    meta.textContent = 'Preparing the download…';
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error('Download failed');
      const text = (await res.text()).replace(/\\s+/g, '');
      const bin = atob(text);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
      const blobUrl = URL.createObjectURL(new Blob([bytes], { type: 'application/octet-stream' }));
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = name;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(blobUrl), 60000);
      meta.textContent = 'Saved — check your Downloads';
    } catch (err) {
      meta.textContent = 'Download failed — try again';
    } finally {
      btn.classList.remove('busy');
      setTimeout(() => { meta.textContent = original; }, 7000);
    }
  }
  document.querySelectorAll('button.card[data-url]').forEach((btn) => btn.addEventListener('click', () => grab(btn)));
</script>
</body>
</html>`;
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache' });
  res.end(req.method === 'HEAD' ? undefined : html);
}

const server = http.createServer(async (req, res) => {
  res.on('error', () => {
    /* client disconnected — never let a socket error crash the server */
  });
  let url;
  try {
    url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  } catch {
    return sendJson(res, 400, { error: 'Bad request' });
  }

  try {
    if (req.method === 'GET' && url.pathname === '/api/providers') {
      return sendJson(res, 200, { providers: PROVIDERS.map(publicProvider), lanUrls: lanUrls() });
    }
    if (req.method === 'POST' && url.pathname === '/api/chat') return await handleChat(req, res);
    if (req.method === 'POST' && url.pathname === '/api/models') return await handleModels(req, res);
    if (req.method === 'POST' && url.pathname === '/api/local-status') return await handleLocalStatus(req, res);
    if (req.method === 'POST' && url.pathname === '/api/ollama/models') return await handleOllamaModels(req, res);
    if (req.method === 'POST' && url.pathname === '/api/ollama/pull') return await handleOllamaPull(req, res);
    if (req.method === 'POST' && url.pathname === '/api/ollama/delete') return await handleOllamaDelete(req, res);
    if (req.method === 'POST' && url.pathname === '/api/fetch-url') return await handleFetchUrl(req, res);
    if (req.method === 'GET' && url.pathname === '/api/downloads') return handleDownloadsList(req, res);
    if (req.method === 'GET' && url.pathname === '/download') return handleDownloadPage(req, res);
    if ((req.method === 'GET' || req.method === 'HEAD') && url.pathname.startsWith('/downloads/')) {
      return handleDownloadFile(req, res, url.pathname.slice('/downloads/'.length));
    }
    if (req.method === 'GET' || req.method === 'HEAD') return await serveStatic(req, res, url.pathname);
    return sendJson(res, 405, { error: 'Method not allowed' });
  } catch (err) {
    if (!res.headersSent) sendJson(res, err.status || 500, { error: friendlyError(err) });
    else if (!res.writableEnded) res.end();
  }
});

await loadEnvFile();

// The bundled desktop build has no PORT set by anyone: if 5173 is taken, walk
// up until a free port is found, then open the UI in the default browser.
const EMBEDDED = !!globalThis.__AIHUB_EMBEDDED__;
let currentPort = PORT;
let portRetries = EMBEDDED && !process.env.PORT ? 20 : 0;

function openBrowser(url) {
  try {
    const opts = { stdio: 'ignore', detached: true };
    if (process.platform === 'darwin') spawn('open', [url], opts).unref();
    else if (process.platform === 'win32') spawn('cmd', ['/c', 'start', '', url], { ...opts, windowsHide: true }).unref();
    else spawn('xdg-open', [url], opts).unref();
  } catch {
    /* ignore */
  }
}

// Double-clicking the desktop app again should just bring the UI back up,
// not start a second server.
async function runningInstance(port) {
  try {
    const r = await fetch(`http://127.0.0.1:${port}/api/providers`, { signal: AbortSignal.timeout(700) });
    if (!r.ok) return false;
    const data = await r.json();
    return Array.isArray(data?.providers);
  } catch {
    return false;
  }
}

if (EMBEDDED && !process.env.PORT && (await runningInstance(PORT))) {
  console.log(`AI Hub is already running at http://localhost:${PORT}`);
  if (!process.env.AIHUB_NO_OPEN && !process.argv.includes('--no-open')) openBrowser(`http://localhost:${PORT}`);
  process.exit(0);
}

server.on('error', async (err) => {
  if (err.code === 'EADDRINUSE') {
    if (portRetries > 0) {
      portRetries -= 1;
      currentPort += 1;
      server.listen(currentPort, HOST);
      return;
    }
    if (await runningInstance(currentPort)) {
      console.log(`AI Hub is already running at http://localhost:${currentPort}`);
      process.exit(0);
    }
    console.error(`Port ${currentPort} is already in use — another AI Hub is probably running. Stop it, or start with PORT=5174 npm start.`);
    process.exit(1);
  }
  throw err;
});
server.listen(currentPort, HOST, () => {
  console.log(`AI Hub is running at http://localhost:${currentPort}`);
  if (EMBEDDED && !process.env.AIHUB_NO_OPEN && !process.argv.includes('--no-open')) {
    openBrowser(`http://localhost:${currentPort}`);
  }
});
