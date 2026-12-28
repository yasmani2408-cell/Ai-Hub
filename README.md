# AI Hub

One chat window for every AI provider — OpenAI (GPT), Anthropic (Claude), Google (Gemini), DeepSeek, xAI (Grok), Groq, Mistral, OpenRouter, Together, Perplexity, local models through Ollama or LM Studio, and any OpenAI-compatible endpoint.

Zero dependencies: a small Node.js server streams answers from each provider, and a static single-page UI does the rest.

## Run

```bash
npm start          # http://localhost:5173
# or, with auto-restart while editing:
npm run dev
```

Requires Node 20 or newer. `PORT=8080 npm start` changes the port.

## Desktop app (Mac, Windows, Linux)

`npm run app:build` produces ready-to-run installers — the other computer needs no Node.js, no terminal and no setup. Everything is written to `build/installers/`:

| File | For |
| --- | --- |
| `AI-Hub-1.0.0-macOS-arm64.dmg` | Apple Silicon Macs (M1/M2/M3/M4) — drag-to-Applications disk image |
| `AI-Hub-1.0.0-macOS-x64.dmg` | Intel Macs — drag-to-Applications disk image |
| `AI-Hub-1.0.0-Windows-x64.zip` | Windows 10 / 11 |
| `AI-Hub-1.0.0-Linux-x64.tar.gz` | Linux x64 |

`downloads/` is what travels with the published site. The publish rules allow only up to 100 MB and refuse `.dmg` and `.zip` files, so it holds the Apple Silicon disk image base64-encoded inside a text file (`AI-Hub-1.0.0-macOS-arm64.b64.txt`); the `/download` page and Settings decode it in the browser and save it as the real `AI-Hub-1.0.0-macOS-arm64.dmg`. The server offers whatever is in `downloads/`:

- **In the app**: Settings → *Desktop app* lists each installer with a Download button.
- **A one-click page**: open **`/download`** on the running server (for example http://localhost:5173/download, or `https://<your-site>/download` once published) and send that link to anyone.

Want other installers offered there too? Encode them the same way (no `.dmg`/`.zip` files in `downloads/`), keeping the folder under ~95 MB for publishing. Raw installers for every platform stay in `build/installers/`.

On a Mac, open the `.dmg` and drag **AI Hub** onto **Applications**. On Windows/Linux, unzip and run `AI Hub.exe` / `aihub`. The app starts on http://localhost:5173 and opens in the default browser; opening it again just brings the page back instead of starting a second server. Keep it running while you chat; quit it to stop.

The builds are unsigned (there is no paid developer certificate), so the first launch of a copy that came from another computer may ask you to confirm:

- **macOS**: right-click the app → **Open** → **Open**, or run `xattr -dr com.apple.quarantine "AI Hub.app"`.
- **Windows**: if SmartScreen appears, click **More info** → **Run anyway**.

Rebuild them any time with `npm run app:build` (run it on macOS; it fetches the official Node binaries for every platform, so it needs internet). Each app embeds Node, the server and the whole UI in a single executable, and the DMGs are written straight into `downloads/`.

In FreeMilk the **Run** button starts the server through `.freemilk/launch.json` (`node server.mjs` on port 5173), so the app stays up as long as the chat's Run keeps it running. If the page ever says it can't reach the AI Hub server, the server was stopped — press Run (or restart `npm start`) and hit Regenerate.

## Add your keys

Two ways — pick either or mix them:

1. **In the app**: click **Settings** (bottom of the sidebar) and paste a key for each provider you use. Keys are stored only in this browser's `localStorage` and are sent only to that provider through the local server.
2. **On the machine**: copy `.env.example` to `.env` and fill in keys. The server reads them at startup and uses them whenever the browser has no key for that provider.

Local providers (Ollama, LM Studio) need no key — they are reached on `http://localhost:11434/v1` and `http://localhost:1234/v1` by default.

"Get a key" links in Settings point straight at each provider's API-key page.

## What it can do

- **Everything the big chat apps do**: multi-turn conversations with streaming answers, Markdown with syntax-highlighted code blocks, copy and read-aloud buttons, reasoning/thinking panels for models that expose them (`deepseek-reasoner`, Gemini thinking, Claude thinking), regenerate, stop generation, per-chat system prompts, temperature and max-token controls, per-chat drafts, live timing on every answer, and a chat history kept in the browser.
- **Attachments**: the paperclip in the message box opens a menu with **Take a photo** (a live camera dialog — on a Mac this also works with a nearby iPhone via Continuity Camera), **Photo library** (the system picker, where macOS shows your Photos library in the sidebar) and **Files…** (any image or text-based file; drop or paste files too). Images are sent to vision-capable models as real image input for OpenAI, Anthropic and Gemini, resized to keep payloads small, and text files are appended to the prompt for any model. Everything is kept with the message — click a thumbnail to view it. If the chosen model can't see images (for example Ollama's llama3.2), the composer says so and offers a one-click switch to an installed vision model (such as `gemma3:4b`), or a one-click pull if none is installed.
- **Local models built in**: when Ollama is running, Settings → *Local models* lists what's installed (with size and quantization) and lets you pull new models by name with a progress bar, or delete ones you no longer need. New pulls appear in the model picker immediately.
- **Local pictures and photo editing**: the *Local image generator* group in the model picker makes pictures on this Mac — no key, no cloud. Pick **FLUX.2 Klein 4B** and ask for what you want ("a red fox in fresh snow, golden hour"); a 1024×1024 picture arrives in the chat in a couple of minutes on an M1, with **Save** and **Edit** buttons. To change a photo, attach it (or press **Edit** on a generated picture) and say what to change — "make it wear a red scarf", "turn it into a watercolor" — and the model edits the photo instead of making a new one. FLUX 3 Image Klein and Z-Image Turbo are also listed for sharper text and photorealism; they download when first used. It runs on [mflux](https://github.com/mflux-community/mflux) (Apple MLX): `uv tool install mflux`, then Refresh models. Add "wide"/"landscape" or "tall" (or a size like `768x768`) to the prompt to change the shape; the default is 1024×1024.
- **Continue long answers**: a Continue button under any answer asks the model to keep going from where it stopped (the nudge is hidden in the transcript).
- **Pinned chats**: pin the conversations you keep coming back to and they stay at the top of the sidebar. Anything older can still be found with the search box.
- **Saved prompts**: keep your recurring instructions in Prompts (sidebar) and drop them into any chat with one click. They travel with your backups.
- **Add a web page**: the link button in the message box fetches a page, keeps its readable text and attaches it as context, so any model can summarize, translate or answer questions about it. Drop files or paste images as before.
- **Dictation**: where the browser supports speech recognition (Safari does), a microphone button turns speech into text in the message box.
- **Switch models mid-conversation** from the model picker at the top — the picker shows every provider in one searchable list, with **Favorites** (star any model) and **Recent** shortcuts. Each provider can be refreshed to pull its *live* model list, or you can type any model id (including brand-new releases) and it is remembered. Local servers (Ollama, LM Studio) are checked automatically: the picker lists their real installed models and marks them "not installed" / "not running" when they aren't available, and a local model is only chosen by default when it is actually reachable. With no key and no local model running, the app asks you to pick a model (picking a cloud model without a key opens Settings for it).
- **Compare models**: turn on *Compare models* in the picker, select two or more, and every prompt is sent to all of them at once, with answers streaming side by side. Each model keeps its own thread of the conversation when you continue, and each answer has its own Copy and **Retry**.
- **Edit & resend** any of your messages: the conversation rewinds to that point, keeps its attachments, and asks again.
- **Chat management**: search the sidebar by title or message content, double-click a chat to rename it (or use the ⋯ menu), export a chat as Markdown, and back up / restore every chat as JSON from the ⋯ menu or Settings.
- **Appearance**: System, Light or Dark theme in Settings.
- **Any endpoint**: the *Custom endpoint* provider takes any base URL and key, so OpenAI-compatible servers (vLLM, llama.cpp, LM Studio, LiteLLM, Azure-style proxies, new providers that copy OpenAI's API) work the same way.

## How it works

| File | Role |
| --- | --- |
| `server.mjs` | Serves the UI and proxies streaming chat requests in each provider's native format (OpenAI chat completions, Anthropic messages, Gemini streamGenerateContent), including image attachments, plus live model listing, local-server detection and Ollama model management (list / pull / delete). |
| `public/app.js` | Chat UI, state, streaming parser, attachment handling, conversation storage, settings, export/import, read aloud. |
| `public/markdown.js` | Safe Markdown renderer (escapes all model output before formatting) with a built-in syntax highlighter. |
| `public/styles.css` | Light and dark theme, driven by the system appearance or the Settings choice. |
| `scripts/build-app.mjs` | Builds the downloadable desktop apps (macOS, Windows, Linux) into `release/`. |

API keys only travel from the browser to this local server and then to the provider they belong to. Chats (including attachments) are stored in the browser's IndexedDB, keys in `localStorage`, and nothing is written to the project's files.

## Notes

- **gemma3:4b and pictures**: gemma3:4b through Ollama is a vision model — it *reads* photos (so you can ask what's in a picture) but it cannot draw one. Ollama 0.40's own image models (`x/flux2-klein`, `x/z-image-turbo`) currently fail with "image generation models are not currently supported", so AI Hub drives [mflux](https://github.com/mflux-community/mflux) directly for *Local image generator* (FLUX.2 Klein 4B runs well on an 8 GB M1, peak around 3.6 GB, with `--low-ram`). mflux needs the Mac's GPU, so pictures work in the desktop app and through `npm start` / Run on this Mac; the published site's cloud server has no GPU and shows the generator as not installed. The first picture downloads the model (a few GB); later ones use the cached copy.

- **Ollama on the published site**: the published app runs on FreeMilk's servers, not on your Mac, so the server there cannot see a local Ollama. The page itself can: on a published (or any remote) page, AI Hub asks the browser to reach `http://localhost:11434` directly, lists your installed Ollama models in the picker, and streams chat from it — the model runs entirely on your computer. For that to work Ollama must be running on the computer where the browser is open, and the site's origin must be allowed by Ollama (`OLLAMA_ORIGINS=https://your-site.freemilk.app` — this Mac's Ollama service is already set up for `https://ai-hub-1f45.freemilk.app`). Browsers that block http://localhost from an https page will show a note in the picker instead; use Chrome or Safari for the published link, or use the desktop app / `http://localhost:5173`, where Ollama is reached through the local server and needs no extra setup.
- **On your phone (same Wi-Fi)**: keep this Mac awake with AI Hub running (the app, or **Run** / `npm start`), then open the address the server prints in Settings → Local models, e.g. `http://10.0.0.151:5173`, in the phone's browser. That page is served by this Mac, so Ollama (local) models appear and answer through it — no keys, no CORS and no mixed-content blocks. On the published site a phone can reach Ollama directly too if you paste the Mac's address (e.g. `http://10.0.0.151:11434`) into the picker's model-id box: a server URL typed there is saved as Ollama's Base URL and its models are listed. For that path Ollama must listen on the network (`OLLAMA_HOST=0.0.0.0:11434`) and allow the site origin (`OLLAMA_ORIGINS`); both are set in this Mac's `sh.brew.ollama` LaunchAgent.
- Model names change over time. If a model in the built-in list has been retired, click **Refresh models** in the picker (or type its current id in *Add a model id — or paste a server URL*).
- The server listens on `0.0.0.0` so it also works when published; for local-only use run `HOST=127.0.0.1 npm start`.
