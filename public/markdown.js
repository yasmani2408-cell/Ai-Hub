// Minimal, safe Markdown renderer for chat messages, with a dependency-free
// syntax highlighter for fenced code blocks.
// Supports: fenced code (highlighted), headings, bold/italic/strikethrough,
// inline code, links and autolinks, images, lists (nested), blockquotes, tables,
// horizontal rules. All text is escaped before formatting, so model output can
// never inject markup.

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => {
    switch (c) {
      case '&':
        return '&amp;';
      case '<':
        return '&lt;';
      case '>':
        return '&gt;';
      case '"':
        return '&quot;';
      default:
        return '&#39;';
    }
  });
}

const PH = '\u0000';
const INLINE_RE = new RegExp(`${PH}I(\\d+)${PH}`, 'g');
const CODE_RE = new RegExp(`${PH}C(\\d+)${PH}`, 'g');
const CODE_TEST = new RegExp(`${PH}C\\d+${PH}`);
const CODE_SPLIT = new RegExp(`^(.*?)${PH}C(\\d+)${PH}(.*)$`);

// ---------------------------------------------------------------------------
// Syntax highlighting
// ---------------------------------------------------------------------------
const LANG_ALIASES = {
  js: 'js',
  javascript: 'js',
  jsx: 'js',
  ts: 'js',
  typescript: 'js',
  tsx: 'js',
  mjs: 'js',
  cjs: 'js',
  node: 'js',
  json: 'json',
  jsonc: 'json',
  py: 'py',
  python: 'py',
  sh: 'sh',
  bash: 'sh',
  zsh: 'sh',
  shell: 'sh',
  console: 'sh',
  dockerfile: 'sh',
  docker: 'sh',
  makefile: 'sh',
  html: 'html',
  xml: 'html',
  svg: 'html',
  vue: 'html',
  css: 'css',
  scss: 'css',
  less: 'css',
  sql: 'sql',
  go: 'go',
  golang: 'go',
  rs: 'rust',
  rust: 'rust',
  rb: 'rb',
  ruby: 'rb',
  java: 'java',
  kotlin: 'java',
  kt: 'java',
  cs: 'java',
  csharp: 'java',
  swift: 'swift',
  c: 'c',
  h: 'c',
  cpp: 'c',
  'c++': 'c',
  cc: 'c',
  hpp: 'c',
  php: 'php',
  yaml: 'yaml',
  yml: 'yaml',
  toml: 'yaml',
  ini: 'yaml',
  diff: 'patch',
  patch: 'patch',
  markdown: 'md',
  md: 'md',
};

const KEYWORDS = {
  js: 'async await break case catch class const continue debugger default delete do else export extends finally for from function get if import in instanceof let new of return set static super switch this throw try typeof var void while with yield true false null undefined interface type enum implements public private protected readonly declare namespace as satisfies keyof infer abstract'.split(' '),
  py: 'and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield True False None self match case'.split(' '),
  sh: 'if then else elif fi for while do done case esac function in return exit local export readonly echo cd ls cat grep sed awk curl mkdir rm cp mv sudo chmod source set unset'.split(' '),
  sql: 'select from where insert into values update set delete create table drop alter add index primary key foreign references join inner left right outer on group by order having limit offset union all distinct as and or not null is in like between exists case when then else end'.split(' '),
  go: 'break case chan const continue default defer else fallthrough for func go goto if import interface map package range return select struct switch type var nil true false make new len cap append'.split(' '),
  rust: 'as break const continue crate else enum extern false fn for if impl in let loop match mod move mut pub ref return self Self static struct super trait true type unsafe use where while async await dyn'.split(' '),
  rb: 'BEGIN END alias and begin break case class def do else elsif end ensure false for if in module next nil not or redo rescue retry return self super then true undef unless until when while yield require'.split(' '),
  java: 'abstract assert boolean break byte case catch char class const continue default do double else enum extends final finally float for goto if implements import instanceof int interface long native new package private protected public return short static super switch synchronized this throw throws transient try void volatile while var val fun when object override true false null'.split(' '),
  swift: 'associatedtype class deinit enum extension fileprivate func import init inout internal let open operator private protocol public static struct subscript typealias var break case continue default defer do else fallthrough for guard if in repeat return switch where while as catch false is nil rethrows super self Self throw throws true try async await some any'.split(' '),
  c: 'auto break case char const continue default do double else enum extern float for goto if inline int long register return short signed sizeof static struct switch typedef union unsigned void volatile while bool true false nullptr class public private protected virtual override template namespace using new delete try catch throw'.split(' '),
  php: 'abstract and array as break callable case catch class clone const continue declare default do echo else elseif empty enddeclare endfor endforeach endif endswitch endwhile eval exit extends final finally fn for foreach function global goto if implements include include_once instanceof insteadof interface isset list match namespace new or print private protected public readonly require require_once return static switch throw trait try unset use var while xor yield true false null'.split(' '),
  yaml: 'true false null yes no on off'.split(' '),
  json: 'true false null'.split(' '),
};

const BOOL_WORDS = /^(true|false|null|None|True|False|nil|undefined)$/;

function tok(kind, text) {
  return `<span class="tok-${kind}">${escapeHtml(text)}</span>`;
}

function highlightMarkup(raw) {
  let out = '';
  let i = 0;
  const n = raw.length;
  while (i < n) {
    if (raw.startsWith('<!--', i)) {
      let j = raw.indexOf('-->', i + 4);
      j = j < 0 ? n : j + 3;
      out += tok('c', raw.slice(i, j));
      i = j;
      continue;
    }
    if (raw[i] === '<') {
      let j = raw.indexOf('>', i + 1);
      if (j < 0) j = n - 1;
      out += highlightTag(raw.slice(i, j + 1));
      i = j + 1;
      continue;
    }
    out += escapeHtml(raw[i]);
    i += 1;
  }
  return out;
}

function highlightTag(rawTag) {
  const m = /^<(\/?)([A-Za-z][\w:-]*)?([\s\S]*?)(\/?)>$/.exec(rawTag);
  if (!m) return escapeHtml(rawTag);
  const [, slash, name, rest, selfClose] = m;
  let out = tok('p', `<${slash}`);
  if (name) out += tok('k', name);
  const attrRe = /([A-Za-z_:@][\w:.-]*)(\s*=\s*)?("[^"]*"|'[^']*'|[^\s>]+)?|\s+|[^\s]+/g;
  let mm;
  while ((mm = attrRe.exec(rest || ''))) {
    if (mm[1]) {
      out += tok('t', mm[1]);
      if (mm[2]) out += tok('p', '=');
      if (mm[3]) out += tok('s', mm[3]);
    } else {
      out += escapeHtml(mm[0]);
    }
  }
  out += tok('p', `${selfClose}>`);
  return out;
}

function highlightPatch(raw) {
  return raw
    .split('\n')
    .map((line) => {
      if (/^(\+\+\+|---|@@)/.test(line)) return tok('k', line);
      if (line.startsWith('+')) return tok('s', line);
      if (line.startsWith('-')) return tok('t', line);
      return escapeHtml(line);
    })
    .join('\n');
}

function highlightCode(raw, langRaw) {
  const code = String(raw ?? '');
  const lang = LANG_ALIASES[String(langRaw || '').toLowerCase()] || '';
  if (!lang || lang === 'md') return escapeHtml(code);
  if (lang === 'html') return highlightMarkup(code);
  if (lang === 'patch') return highlightPatch(code);

  const kw = new Set(KEYWORDS[lang] || []);
  const hashComment = lang === 'py' || lang === 'sh' || lang === 'rb' || lang === 'yaml';
  const dashComment = lang === 'sql' || lang === 'yaml';
  const slashComment = !hashComment && !dashComment && lang !== 'json' && lang !== 'css';
  const blockComment = slashComment;

  let out = '';
  let i = 0;
  const n = code.length;

  while (i < n) {
    const ch = code[i];

    if (slashComment && ch === '/' && code[i + 1] === '/') {
      let j = code.indexOf('\n', i);
      if (j < 0) j = n;
      out += tok('c', code.slice(i, j));
      i = j;
      continue;
    }
    if (blockComment && ch === '/' && code[i + 1] === '*') {
      let j = code.indexOf('*/', i + 2);
      j = j < 0 ? n : j + 2;
      out += tok('c', code.slice(i, j));
      i = j;
      continue;
    }
    if (hashComment && ch === '#') {
      let j = code.indexOf('\n', i);
      if (j < 0) j = n;
      out += tok('c', code.slice(i, j));
      i = j;
      continue;
    }
    if (dashComment && ch === '-' && code[i + 1] === '-') {
      let j = code.indexOf('\n', i);
      if (j < 0) j = n;
      out += tok('c', code.slice(i, j));
      i = j;
      continue;
    }

    if (ch === '"' || ch === "'" || (ch === '`' && lang === 'js')) {
      let j = i + 1;
      while (j < n && code[j] !== ch) {
        if (code[j] === '\\') j += 1;
        else if (code[j] === '\n' && ch !== '`') break;
        j += 1;
      }
      if (j < n && code[j] === ch) j += 1;
      out += tok('s', code.slice(i, j));
      i = j;
      continue;
    }

    if (ch >= '0' && ch <= '9' && !/[A-Za-z_$]/.test(code[i - 1] || '')) {
      let j = i + 1;
      while (j < n && /[0-9a-fA-FxX._]/.test(code[j])) j += 1;
      if (lang !== 'yaml' && (code[j] === 'e' || code[j] === 'E')) {
        let k = j + 1;
        if (code[k] === '+' || code[k] === '-') k += 1;
        if (/[0-9]/.test(code[k] || '')) {
          j = k;
          while (j < n && /[0-9]/.test(code[j])) j += 1;
        }
      }
      out += tok('n', code.slice(i, j));
      i = j;
      continue;
    }

    if (/[A-Za-z_$@]/.test(ch)) {
      let j = i + 1;
      while (j < n && /[\w$-]/.test(code[j])) j += 1;
      const word = code.slice(i, j);
      let k = j;
      while (k < n && (code[k] === ' ' || code[k] === '\t')) k += 1;
      if (kw.has(word)) {
        out += BOOL_WORDS.test(word) ? tok('b', word) : tok('k', word);
      } else if (code[k] === '(') {
        out += tok('f', word);
      } else if (lang === 'yaml' && code[k] === ':') {
        out += tok('t', word);
      } else if (lang === 'css' && (code[k] === ':' || /^[.#]/.test(code[i - 1] || ''))) {
        out += tok('t', word);
      } else {
        out += escapeHtml(word);
      }
      i = j;
      continue;
    }

    out += escapeHtml(ch);
    i += 1;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Markdown blocks
// ---------------------------------------------------------------------------
function codeBlockHtml(block) {
  const lang = (block.lang || '').trim();
  const label = lang ? escapeHtml(lang) : 'code';
  return (
    '<div class="code-block">' +
    `<div class="code-head"><span class="code-lang"><i class="code-dot"></i>${label}</span>` +
    '<button class="code-copy" type="button">Copy</button></div>' +
    `<pre><code>${highlightCode(block.code || '', lang)}</code></pre>` +
    '</div>'
  );
}

function safeUrl(raw) {
  const url = String(raw || '').trim();
  if (/^https?:\/\//i.test(url) || /^mailto:/i.test(url)) return url;
  return null;
}

function emphasis(text) {
  return text
    .replace(/~~(?=\S)([\s\S]*?\S)~~/g, '<del>$1</del>')
    .replace(/\*\*(?=\S)([\s\S]*?\S)\*\*/g, '<strong>$1</strong>')
    .replace(/__(?=\S)([\s\S]*?\S)__/g, '<strong>$1</strong>')
    .replace(/(^|[\s(])\*(?=\S)([^*\n]*?\S)\*(?=$|[\s).,!?;:])/g, '$1<em>$2</em>')
    .replace(/(^|[\s(])_(?=\S)([^_\n]*?\S)_(?=$|[\s).,!?;:])/g, '$1<em>$2</em>');
}

function inline(text, blocks) {
  const tokens = [];
  const put = (html) => `${PH}I${tokens.push(html) - 1}${PH}`;
  let s = text;

  s = s.replace(CODE_RE, (m, n) => (blocks[+n] ? put(codeBlockHtml(blocks[+n])) : ''));

  // Inline code first so its contents stay literal
  s = s.replace(/`([^`\n]+)`/g, (m, code) => put(`<code>${code}</code>`));

  // Images
  s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+&quot;[^)]*&quot;)?\)/g, (m, alt, url) => {
    const u = safeUrl(url);
    if (!u) return m;
    return put(`<img src="${u}" alt="${alt}" loading="lazy">`);
  });

  // Links
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)(?:\s+&quot;[^)]*&quot;)?\)/g, (m, label, url) => {
    const u = safeUrl(url);
    if (!u) return m;
    return put(`<a href="${u}" target="_blank" rel="noopener noreferrer">${emphasis(label)}</a>`);
  });

  // Bare URLs
  s = s.replace(/\bhttps?:\/\/[^\s<>"')]+[^\s<>"').,;:!?]/g, (m) =>
    put(`<a href="${m}" target="_blank" rel="noopener noreferrer">${m}</a>`),
  );

  s = emphasis(s);
  s = s.replace(INLINE_RE, (m, n) => tokens[+n] ?? '');
  s = s.replace(/\n/g, '<br>');
  return s;
}

function isTableDivider(line) {
  const cells = line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|');
  return cells.length >= 1 && cells.every((c) => /^\s*:?-{3,}:?\s*$/.test(c));
}

function splitRow(line) {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => c.trim());
}

function isBlockStart(line) {
  return (
    /^ {0,3}(#{1,6})\s+/.test(line) ||
    /^ {0,3}([-*_])\s*(?:\1\s*){2,}$/.test(line) ||
    /^ {0,3}&gt;/.test(line) ||
    /^ {0,3}([-*+]|\d+[.)])\s+/.test(line) ||
    new RegExp(`^\\s*${PH}C\\d+${PH}\\s*$`).test(line)
  );
}

function renderList(lines, start, blocks) {
  const first = lines[start].match(/^( *)([-*+]|\d+[.)])\s+(.*)$/);
  const baseIndent = first[1].length;
  const ordered = /\d/.test(first[2]);
  const items = [];
  let i = start;

  while (i < lines.length) {
    const m = lines[i].match(/^( *)([-*+]|\d+[.)])\s+(.*)$/);
    if (!m) {
      const line = lines[i];
      if (items.length && line.trim() && /^\s{2,}/.test(line) && !isBlockStart(line)) {
        items[items.length - 1].text += `\n${line.trim()}`;
        i += 1;
        continue;
      }
      break;
    }
    const indent = m[1].length;
    if (indent < baseIndent) break;
    if (indent > baseIndent) {
      const [nested, next] = renderList(lines, i, blocks);
      if (items.length) items[items.length - 1].children.push(nested);
      i = next;
      continue;
    }
    if (/\d/.test(m[2]) !== ordered) break;
    items.push({ text: m[3], children: [] });
    i += 1;
  }

  const tag = ordered ? 'ol' : 'ul';
  const html =
    `<${tag}>` +
    items.map((it) => `<li>${inline(it.text, blocks)}${it.children.join('')}</li>`).join('') +
    `</${tag}>`;
  return [html, i];
}

function renderBlocks(lines, blocks) {
  const out = [];
  const soloCode = new RegExp(`^${PH}C(\\d+)${PH}$`);
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i += 1;
      continue;
    }

    const solo = line.trim().match(soloCode);
    if (solo) {
      out.push(codeBlockHtml(blocks[+solo[1]] || { lang: '', code: '' }));
      i += 1;
      continue;
    }

    const heading = line.match(/^ {0,3}(#{1,6})\s+(.*?)\s*#*\s*$/);
    if (heading) {
      const level = heading[1].length;
      out.push(`<h${level}>${inline(heading[2], blocks)}</h${level}>`);
      i += 1;
      continue;
    }

    if (/^ {0,3}([-*_])\s*(?:\1\s*){2,}$/.test(line)) {
      out.push('<hr>');
      i += 1;
      continue;
    }

    if (/^ {0,3}&gt;/.test(line)) {
      const inner = [];
      while (i < lines.length && /^ {0,3}&gt;/.test(lines[i])) {
        inner.push(lines[i].replace(/^ {0,3}&gt; ?/, ''));
        i += 1;
      }
      out.push(`<blockquote>${renderBlocks(inner, blocks)}</blockquote>`);
      continue;
    }

    if (line.includes('|') && i + 1 < lines.length && isTableDivider(lines[i + 1])) {
      const header = splitRow(line);
      i += 2;
      const rows = [];
      while (i < lines.length && lines[i].includes('|') && lines[i].trim()) {
        rows.push(splitRow(lines[i]));
        i += 1;
      }
      const head = `<thead><tr>${header.map((c) => `<th>${inline(c, blocks)}</th>`).join('')}</tr></thead>`;
      const body = rows
        .map(
          (row) =>
            `<tr>${header
              .map((_, ci) => `<td>${inline(row[ci] ?? '', blocks)}</td>`)
              .join('')}</tr>`,
        )
        .join('');
      out.push(`<div class="table-wrap"><table>${head}<tbody>${body}</tbody></table></div>`);
      continue;
    }

    if (/^ {0,3}([-*+]|\d+[.)])\s+/.test(line)) {
      const [html, next] = renderList(lines, i, blocks);
      out.push(html);
      i = next;
      continue;
    }

    const paragraph = [];
    while (i < lines.length && lines[i].trim()) {
      const current = lines[i];
      if (CODE_TEST.test(current)) {
        // A fenced block that starts mid-line (no blank line before it):
        // close the paragraph, emit the block, keep going with what follows.
        const m = current.match(CODE_SPLIT);
        if (m && m[1].trim()) paragraph.push(m[1]);
        if (paragraph.length) {
          out.push(`<p>${inline(paragraph.join('\n'), blocks)}</p>`);
          paragraph.length = 0;
        }
        if (m) {
          out.push(codeBlockHtml(blocks[+m[2]] || { lang: '', code: '' }));
          if (m[3].trim()) {
            lines[i] = m[3];
            continue;
          }
        }
        i += 1;
        continue;
      }
      if (paragraph.length && isBlockStart(current)) break;
      paragraph.push(current);
      i += 1;
    }
    if (paragraph.length) out.push(`<p>${inline(paragraph.join('\n'), blocks)}</p>`);
  }

  return out.join('\n');
}

export function renderMarkdown(source) {
  try {
    let text = String(source ?? '').replace(/\r\n?/g, '\n');
    const blocks = [];
    const stash = (lang, code) => {
      blocks.push({ lang: (lang || '').trim(), code });
      return `${PH}C${blocks.length - 1}${PH}`;
    };

    // Fences are taken out of the RAW text so the highlighter sees real
    // characters; everything else is escaped before any formatting.
    text = text.replace(/```([\w+#.-]*)[^\n]*\n([\s\S]*?)```/g, (m, lang, code) => stash(lang, code));
    text = text.replace(/```([\w+#.-]*)[^\n]*(?:\n|$)([\s\S]*)$/, (m, lang, code) => stash(lang, code));
    text = escapeHtml(text);

    return renderBlocks(text.split('\n'), blocks);
  } catch {
    return `<p>${escapeHtml(source)}</p>`;
  }
}
