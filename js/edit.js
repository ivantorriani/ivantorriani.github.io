// Lets the owner add and change work entries and posts from the website itself.
// Publishing needs a GitHub key that may change this repo. It is kept in the owner's browser only, locked with a
// password. Neither is ever in this code, which anyone can read.
const API = "https://api.github.com/repos/ivantorriani/ivantorriani.github.io";
const LOCKED = "website-key";
const NEW_KEY = "https://github.com/settings/personal-access-tokens/new?name=website&description=Adds+to+my+website&target_name=ivantorriani&expires_in=365&contents=write";

const ROOT = new URL("../", import.meta.url);

const wait = (ms) => new Promise((done) => setTimeout(done, ms));

// --- The pages, in the same form as the ones written by hand ---

const escape = (text) => text.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const oneLine = (text) => text.trim().replace(/\s+/g, " ");
const up = (path) => "../".repeat(path.split("/").length - 1);

// An empty line starts a new paragraph.
const paragraphs = (text) => text.trim().split(/\n\s*\n/)
  .map((p) => `      <p>${escape(p.trim()).replace(/\n/g, "<br />\n")}</p>`).join("\n");

// A picture in the writing. While it is being written, "src" is an address in the browser (see placePictures).
const postImage = (src) => `      <figure class="post-image">
        <img src="${src}" alt="" />
      </figure>`;

const head = (path, title, more = "") => `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escape(title)} — Ivan Torriani</title>
${more}  <link rel="stylesheet" href="${up(path)}css/minimal.css" />
  <link rel="icon" href="${up(path)}icon_2.png" type="image/x-icon" />
`;

const workPage = (path, { title, text }) => `${head(path, title, `  <meta name="description" content="${escape(oneLine(text))}" />\n`)}</head>
<body>

  <header class="page-header">
    <h1>${escape(title)}</h1>
    <a class="back" href="index.html">← Ivan Torriani</a>
  </header>

  <main>

    <div class="section">
      <p class="intro-text">${escape(oneLine(text))}</p>
    </div>

    <div class="section">
      <ul class="post-list">
      </ul>
    </div>

  </main>

  <script type="module" src="js/edit.js"></script>
</body>
</html>
`;

const thumb = (photo, title) => `
        <div class="work-thumb">
          <img src="${photo}" alt="${escape(title)}" loading="lazy" />
        </div>`;

const workItem = (path, { title, text }, photo) => `
      <a class="work-item" href="${path}">
        <div class="work-text">
          <h3>${escape(title)}</h3>
          <p class="hook">${escape(oneLine(text))}</p>
        </div>${photo ? thumb(photo, title) : ""}
      </a>
`;

const postPhoto = (path, photo, title) => `
      <figure class="post-photo">
        <img src="${up(path)}${photo}" alt="${escape(title)}" />
      </figure>`;

const MATHJAX = '<script src="https://cdn.jsdelivr.net/npm/mathjax@3/es5/tex-mml-chtml.js" async></script>';

const postPage = (path, { title, html }, photo, page, previous) => `${head(path, title)}  ${MATHJAX}
</head>
<body>
  <header class="page-header">
    <h1>${escape(title)}</h1>
    <a class="back arrow" href="${up(path)}${page.path}" aria-label="Back to ${page.title}">←</a>
  </header>

  <main>
    <article>${photo ? postPhoto(path, photo, title) : ""}
${html}
    </article>
    <nav class="post-nav">
${previous ? `      <a href="${up(path)}${previous.path}">← ${previous.title}</a>\n` : ""}      <span class="spacer"></span>
    </nav>
  </main>

</body>
</html>
`;

// --- Finding and replacing the parts of a page ---

// Each has three groups: what comes before the part, the part, and what comes after it.
const H1 = /(<h1>)([\s\S]*?)(<\/h1>)/;
const TITLE = /(<title>)([\s\S]*?)( — Ivan Torriani<\/title>)/;
const DESCRIPTION = /(<meta name="description" content=")([^"]*)(")/;
const INTRO = /(<p class="intro-text">)([\s\S]*?)(<\/p>)/;
const ARTICLE = /(<article>)([\s\S]*?)(<\/article>)/;
const NAV = /(<nav class="post-nav">)([\s\S]*?)(<\/nav>)/;
const CARD = {
  title: /(<h3>)([\s\S]*?)(<\/h3>)/,
  text: /(<p class="hook">)([\s\S]*?)(<\/p>)/,
};
const THUMB = /\s*<div class="work-thumb">[\s\S]*?<\/div>/;
const POST_PHOTO = /\s*<figure class="post-photo">[\s\S]*?<\/figure>/;
const POST_LIST = /<ul class="post-list">[\s\S]*?(?=[ \t]*<\/ul>)/;

const part = (html, place) => html.match(place)?.[2] ?? "";
const put = (html, place, text) => html.replace(place, (all, before, old, after) => before + text + after);
const swap = (html, old, text) => html.split(old).join(text);
const photoIn = (html) => html.match(/<img src="([^"]*)"/)?.[1];
const posts = (html) => [...(html.match(POST_LIST)?.[0] ?? "").matchAll(/<a href="([^"]+)">(.*?)<\/a>/g)].map(([, path, title]) => ({ path, title }));

function plain(html) {
  const template = document.createElement("template");
  template.innerHTML = html.replace(/<br/g, " <br");
  return oneLine(template.content.textContent);
}

// --- What each plus button changes in the repo ---

function insert(html, place, text) {
  const found = html.match(place);
  if (!found) throw new Error("This page's layout has changed, so there is no place to add it.");
  const at = found.index + found[0].length;
  return html.slice(0, at) + text + html.slice(at);
}

function freeName(title, taken) {
  const plain = title.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const name = plain.replace(/[^a-z0-9]+/g, "-").slice(0, 60).replace(/^-|-$/g, "") || "entry";
  for (let n = 1; ; n++) {
    const next = n === 1 ? name : `${name}-${n}`;
    if (!taken(next)) return next;
  }
}

// Adds the new pictures in the writing to the files, and gives back the writing with their addresses on the website.
function placePictures(repo, files, path, folder, { title, html, pictures }) {
  const name = path.split("/").pop().replace(/\.html$/, "");
  for (const [src, picture] of pictures) {
    if (!html.includes(src)) continue; // removed again before publishing
    const taken = (n) => `${folder}/${n}.jpg` in files || repo.paths.includes(`${folder}/${n}.jpg`);
    const photo = `${folder}/${freeName(`${name}-image`, taken)}.jpg`;
    files[photo] = picture;
    html = swap(html, `src="${src}" alt=""`, `src="${up(path)}${photo}" alt="${escape(title)}"`);
  }
  return html;
}

// The newest work goes first.
async function addWork(repo, entry) {
  const name = freeName(entry.title, (n) => repo.paths.some((p) => p === `${n}.html` || p.startsWith(`posts/${n}/`)));
  const path = `${name}.html`;
  const photo = entry.photo && `assets/thumbs/${name}.jpg`;
  return {
    files: {
      [path]: workPage(path, entry),
      "index.html": insert(await repo.read("index.html"), /<p class="section-label">Selected Work<\/p>\n/, workItem(path, entry, photo)),
      ...(photo && { [photo]: entry.photo }),
    },
  };
}

// The newest post goes last, as in the existing lists, and the post before it links to it.
async function addPost(repo, entry, pagePath) {
  const folder = pagePath.replace(/\.html$/, "");
  const name = freeName(entry.title, (n) => repo.paths.includes(`posts/${folder}/${n}.html`));
  const path = `posts/${folder}/${name}.html`;
  const photo = entry.photo && `photos/${folder}/${name}.jpg`;
  const html = await repo.read(pagePath);
  const last = posts(html).at(-1);
  const page = { path: pagePath, title: html.match(/<h1>(.*?)<\/h1>/)[1] };
  const files = {
    [pagePath]: insert(html, POST_LIST, `        <li><a href="${path}">${escape(entry.title)}</a></li>\n`),
    ...(photo && { [photo]: entry.photo }),
  };
  files[path] = postPage(path, { ...entry, html: placePictures(repo, files, path, `photos/${folder}`, entry) }, photo, page, last);
  if (last && repo.paths.includes(last.path)) {
    const before = await repo.read(last.path);
    const end = /<span class="spacer"><\/span>(?=\s*<\/nav>)/;
    if (end.test(before)) files[last.path] = insert(before, end, `\n      <a href="${up(last.path)}${path}">${escape(entry.title)} →</a>`);
  }
  return { files };
}

// A paper is written on the project's own page, below its description. A page has one at most.
async function addPaper(repo, entry, pagePath) {
  const folder = pagePath.replace(/\.html$/, "");
  const page = await repo.read(pagePath);
  if (ARTICLE.test(page)) throw new Error("This page has a paper already. Copy what you wrote, refresh the page and use the pencil.");
  const files = {};
  const photo = entry.photo && `photos/${folder}/${freeName("paper", (n) => repo.paths.includes(`photos/${folder}/${n}.jpg`))}.jpg`;
  if (photo) files[photo] = entry.photo;
  const paper = `    <div class="section">
    <article>${photo ? postPhoto(pagePath, photo, entry.title) : ""}
${placePictures(repo, files, pagePath, `photos/${folder}`, entry)}
    </article>
    </div>

`;
  const html = insert(page, /(?=[ \t]*<div class="section">\s*<ul class="post-list">)/, paper);
  files[pagePath] = html.includes(MATHJAX) ? html : html.replace("</head>", () => `  ${MATHJAX}\n</head>`);
  return { files };
}

// --- What each pencil button changes in the repo ---

// "open" gets an entry as it is now. "change" writes what the owner made of it, and leaves everything else as it was.
// Addresses stay the same when a title changes, so links to the page keep working.
const CHANGED = "This was changed somewhere else after you opened it. Copy what you wrote, refresh the page and try again.";

async function openWork(read, path) {
  const index = await read("index.html");
  const start = index.indexOf(`<a class="work-item" href="${path}">`);
  if (start < 0) throw new Error("This entry is no longer on the website. Refresh the page.");
  const source = index.slice(start, index.indexOf("</a>", start) + 4);
  const photo = photoIn(source);
  return {
    source,
    title: plain(part(source, CARD.title)),
    text: plain(part(source, CARD.text)),
    photo: photo && new URL(photo, ROOT).href,
  };
}

async function changeWork(repo, path, old, entry) {
  const index = await repo.read("index.html");
  if (!index.includes(old.source)) throw new Error(CHANGED);
  const files = {};
  const title = escape(entry.title);
  const text = escape(oneLine(entry.text));
  const oldTitle = part(old.source, CARD.title);
  const oldText = part(old.source, CARD.text);

  let card = old.source;
  if (entry.title !== old.title) card = swap(put(card, CARD.title, title), `alt="${oldTitle}"`, `alt="${title}"`);
  if (oneLine(entry.text) !== old.text) card = put(card, CARD.text, text);
  if (entry.photo || !entry.keepPhoto) card = card.replace(THUMB, "");
  if (entry.photo) {
    const photo = `assets/thumbs/${freeName(path.replace(/\.html$/, ""), (n) => repo.paths.includes(`assets/thumbs/${n}.jpg`))}.jpg`;
    files[photo] = entry.photo;
    card = insert(card, /<\/div>/, thumb(photo, entry.title));
  }
  files["index.html"] = swap(index, old.source, card);

  // The entry's own page, where it says the same. Pages written by hand have their own title and text.
  if (repo.paths.includes(path)) {
    let page = await repo.read(path);
    if (entry.title !== old.title && part(page, H1) === oldTitle) {
      for (const post of posts(page).filter((p) => repo.paths.includes(p.path))) {
        files[post.path] = swap(await repo.read(post.path), `aria-label="Back to ${oldTitle}"`, `aria-label="Back to ${title}"`);
      }
      page = put(put(page, H1, title), TITLE, title);
    }
    if (oneLine(entry.text) !== old.text && part(page, INTRO) === oldText) page = put(put(page, INTRO, text), DESCRIPTION, text);
    files[path] = page;
  }
  return { files };
}

// Also for a paper, which has the same path as its page.
async function openPost(read, path, pagePath) {
  const [html, page] = await Promise.all([read(path), read(pagePath)]);
  const link = path === pagePath ? { title: part(page, H1) } : posts(page).find((post) => post.path === path);
  if (!link || !ARTICLE.test(html)) throw new Error("This post is no longer on the website, or its layout has changed.");
  const source = part(html, ARTICLE);
  const figure = source.match(POST_PHOTO)?.[0] ?? "";
  const photo = photoIn(figure);
  const base = new URL(path, ROOT);
  return { source, figure, title: plain(link.title), article: source.replace(figure, ""), base, photo: photo && new URL(photo, base).href };
}

async function changePost(repo, path, pagePath, old, entry) {
  let html = await repo.read(path);
  if (part(html, ARTICLE) !== old.source) throw new Error(CHANGED);
  const files = {};
  const title = escape(entry.title);
  const folder = pagePath.replace(/\.html$/, "");
  let figure = entry.keepPhoto ? old.figure : "";
  if (entry.photo) {
    const name = path.split("/").pop().replace(/\.html$/, "");
    const photo = `photos/${folder}/${freeName(name, (n) => repo.paths.includes(`photos/${folder}/${n}.jpg`))}.jpg`;
    files[photo] = entry.photo;
    figure = postPhoto(path, photo, entry.title);
  }

  if (entry.title !== old.title) {
    const page = await repo.read(pagePath);
    const list = posts(page);
    const at = list.findIndex((post) => post.path === path);
    if (at < 0) throw new Error(CHANGED);
    files[pagePath] = swap(page, `<a href="${path}">${list[at].title}</a>`, `<a href="${path}">${title}</a>`);
    figure = swap(figure, `alt="${part(html, H1)}"`, `alt="${title}"`);
    html = put(put(html, H1, title), TITLE, title);
    // The posts before and after it name it in their links.
    for (const near of [list[at - 1], list[at + 1]].filter((post) => post && repo.paths.includes(post.path))) {
      const before = await repo.read(near.path);
      const nav = part(before, NAV).replace(/(<a href="([^"]+)">)(← )?[\s\S]*?( →)?(<\/a>)/g, (all, start, href, left = "", right = "", end) =>
        new URL(href, new URL(near.path, ROOT)).href === new URL(path, ROOT).href ? start + left + title + right + end : all);
      files[near.path] = put(before, NAV, nav);
    }
  }
  files[path] = put(html, ARTICLE, figure + placePictures(repo, files, path, `photos/${folder}`, entry));
  return { files };
}

// --- GitHub ---

async function github(path, body, method = body ? "POST" : "GET", accept = "application/vnd.github+json") {
  const response = await fetch(API + path, {
    method,
    cache: "no-store",
    headers: { Accept: accept, Authorization: `Bearer ${key}` },
    body: body && JSON.stringify(body),
  });
  if (response.status === 401 || response.status === 403) {
    key = null;
    localStorage.removeItem(LOCKED);
    throw new Error("GitHub refused the key. Try again to enter a new one. Anything you wrote is still here.");
  }
  if (!response.ok) throw Object.assign(new Error(`GitHub answered with an error (${response.status}). Try again in a moment.`), { status: response.status });
  return accept.includes("raw") ? response.text() : response.json();
}

const readNow = (path, ref = "main") => github(`/contents/${path}?ref=${ref}`, undefined, "GET", "application/vnd.github.raw+json");

// Everything goes into one commit, so the site is never left with half of an entry.
async function publish(message, change) {
  const { object: { sha } } = await github("/git/ref/heads/main");
  const { tree: { sha: base } } = await github(`/git/commits/${sha}`);
  const { tree: existing } = await github(`/git/trees/${base}?recursive=1`);
  const read = (path) => readNow(path, sha);
  const { files } = await change({ paths: existing.map((file) => file.path), read });
  const tree = await Promise.all(Object.entries(files).map(async ([path, content]) => ({
    path, mode: "100644", type: "blob",
    ...(typeof content === "string" ? { content } : { sha: (await github("/git/blobs", { content: await base64(content), encoding: "base64" })).sha }),
  })));
  const { sha: newTree } = await github("/git/trees", { base_tree: base, tree });
  const { sha: commit } = await github("/git/commits", { message, tree: newTree, parents: [sha] });
  await github("/git/refs/heads/main", { sha: commit }, "PATCH");
  return files;
}

const base64 = (blob) => new Promise((done, fail) => {
  const reader = new FileReader();
  reader.onload = () => done(reader.result.split(",")[1]);
  reader.onerror = () => fail(reader.error);
  reader.readAsDataURL(blob);
});

// A smaller JPEG copy. This also removes the place and camera details that phones store in photos.
async function shrink(file, longest) {
  let picture;
  try {
    picture = await createImageBitmap(file);
  } catch {
    throw new Error("This browser can't open that photo. Try a JPEG or PNG.");
  }
  const scale = Math.min(1, longest / Math.max(picture.width, picture.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(picture.width * scale);
  canvas.height = Math.round(picture.height * scale);
  const context = canvas.getContext("2d");
  context.fillStyle = "#fff"; // behind see-through pictures
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(picture, 0, 0, canvas.width, canvas.height);
  return new Promise((done) => canvas.toBlob(done, "image/jpeg", 0.85));
}

// --- The buttons and their windows ---

function dialog(html) {
  const box = document.createElement("dialog");
  box.className = "edit";
  box.innerHTML = html;
  document.body.append(box);
  return box;
}

let key = null; // unlocked until the page is left

// Asks for the password, and the first time in a browser also for the key it will lock.
function unlock() {
  if (key) return Promise.resolve(true);
  const locked = JSON.parse(localStorage.getItem(LOCKED));
  const box = dialog(`
    <form>
      <h2>${locked ? "Password" : "Set up this browser"}</h2>
      ${locked ? "" : `<p>Only the owner of this website can add to it. You do this once in each browser.</p>
      <p><a target="_blank" rel="noopener" href="${NEW_KEY}">Get a key from GitHub</a>. Choose “Only select repositories”, pick ivantorriani.github.io, and generate it. Then copy it and paste it here.</p>
      <label>GitHub key <input name="key" type="password" autocomplete="off" required /></label>`}
      <label>${locked ? "Password" : "Password to ask for from now on"} <input name="password" type="password" autocomplete="off" required /></label>
      <p class="edit-status" role="status"></p>
      <div class="edit-buttons">
        ${locked ? '<button type="button" data-forgot>Forgot it</button>' : ""}
        <button type="button" data-cancel>Cancel</button><button>${locked ? "Unlock" : "Save"}</button>
      </div>
    </form>`);
  const form = box.querySelector("form");
  return new Promise((done) => {
    form.onsubmit = async (event) => {
      event.preventDefault();
      const password = form.elements.password.value;
      try {
        if (locked) {
          key = await open(locked, password);
        } else {
          const typed = form.elements.key.value.trim();
          localStorage.setItem(LOCKED, JSON.stringify(await lock(typed, password)));
          key = typed;
        }
        box.close();
      } catch {
        box.querySelector(".edit-status").textContent = "Wrong password.";
        form.elements.password.select();
      }
    };
    box.querySelector("[data-cancel]").onclick = () => box.close();
    if (locked) box.querySelector("[data-forgot]").onclick = () => { // the old key can't be opened, so start again
      localStorage.removeItem(LOCKED);
      box.onclose = null;
      box.remove();
      done(unlock());
    };
    box.onclose = () => { box.remove(); done(Boolean(key)); };
    box.showModal();
  });
}

const toText = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes)));
const toBytes = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

async function secret(password, salt) {
  const typed = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt, iterations: 600000 }, typed, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}

async function lock(text, password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await secret(password, salt), new TextEncoder().encode(text));
  return { salt: toText(salt), iv: toText(iv), data: toText(data) };
}

// Fails if the password is wrong.
async function open({ salt, iv, data }, password) {
  const text = await crypto.subtle.decrypt({ name: "AES-GCM", iv: toBytes(iv) }, await secret(password, toBytes(salt)), toBytes(data));
  return new TextDecoder().decode(text);
}

// Puts a button on a picture in the writing that takes it out again. The editor holding it does the removing.
function removable(figure) {
  figure.contentEditable = "false";
  const button = document.createElement("button");
  button.type = "button";
  button.className = "edit-remove";
  button.textContent = "Remove image";
  figure.append(button);
}

function newPicture(src) {
  const template = document.createElement("template");
  template.innerHTML = postImage(src).trim();
  removable(template.content.firstChild);
  return template.content.firstChild;
}

// A text box with a place below it to add pictures. "add" gets the pictures and the block.
function writingBlock(field, add) {
  const block = document.createElement("div");
  block.className = "edit-block";
  block.innerHTML = `
    <label class="edit-photo edit-add">
      <input type="file" accept="image/*" multiple />
      <span>+ Add image</span>
    </label>`;
  block.prepend(field);
  const input = block.querySelector("input");
  input.onchange = () => {
    const files = [...input.files];
    input.value = ""; // so that the same picture can be chosen again
    add(files, block);
  };
  return block;
}

// The text boxes for writing something new hold plain text.
const plainBoxes = ({ textLabel, rows }) => ({
  start: () => [textArea(textLabel, rows)],
  empty: () => textArea(textLabel, 5),
  splitAt: () => [],
  join(above, below) { above.value = [above.value, below.value].filter((text) => text.trim()).join("\n\n"); },
  focus(field) { field.focus(); },
  html: (parts) => parts.map((part) => {
    if (part.matches("figure")) return postImage(part.querySelector("img").src);
    return part.value.trim() && paragraphs(part.value);
  }).filter(Boolean).join("\n"),
});

function textArea(label, rows) {
  const field = document.createElement("textarea");
  field.rows = rows;
  field.setAttribute("aria-label", label);
  return field;
}

// The text boxes for changing something show the writing as on its page, because it can have tables, diagrams and links.
function pageBoxes({ textLabel, article, base }) {
  let cursor = null; // the paragraph it was last in
  const lineOf = (node, field) => {
    while (node && node.parentNode !== field) node = node.parentNode;
    return node;
  };
  document.addEventListener("selectionchange", () => {
    const { anchorNode } = getSelection();
    const field = (anchorNode?.nodeType === Node.TEXT_NODE ? anchorNode.parentElement : anchorNode)?.closest?.(".edit-writing");
    cursor = (field && lineOf(anchorNode, field)) ?? cursor;
  });
  const blank = (node) => !node.textContent.trim() && (node.nodeType === Node.TEXT_NODE || (node.nodeName === "P" && !node.querySelector("img, video, svg")));
  const together = (parts) => {
    const all = document.createElement("article");
    for (const part of parts) all.append(...(part.matches("figure") ? [part.cloneNode(true)] : part.cloneNode(true).childNodes));
    return written(all);
  };
  const boxes = {
    start() {
      const parts = [];
      let field = writingBox("", base, textLabel);
      for (const node of [...writingBox(article, base, textLabel).childNodes]) {
        if (node.nodeName === "FIGURE" && node.matches(".post-image")) {
          if (field.childNodes.length || !parts.length) parts.push(field.childNodes.length ? field : boxes.empty());
          parts.push(node);
          field = writingBox("", base, textLabel);
        } else if (field.childNodes.length || !blank(node)) field.append(node);
      }
      return [...parts, field.childNodes.length ? field : boxes.empty()];
    },
    empty: () => writingBox("<p><br></p>", base, textLabel),
    // What comes after the paragraph that the picture goes below.
    splitAt(field, target) {
      const line = lineOf(target, field) ?? (cursor?.parentNode === field ? cursor : null);
      const rest = [];
      for (let node = line?.nextSibling; node; node = node.nextSibling) rest.push(node);
      return rest.every(blank) ? [] : rest;
    },
    join(above, below) { above.append(...[...below.childNodes].filter((node) => !blank(node))); },
    focus(field) {
      field.focus();
      if (field.firstChild) getSelection().collapse(field.firstChild, 0);
    },
    html(parts) {
      const now = together(parts);
      return now === original ? article : now;
    },
  };
  const original = together(boxes.start());
  return boxes;
}

// One text box without pictures, for the description on the home page.
function plainEditor({ textLabel, rows }, text = "") {
  const element = document.createElement("div");
  element.className = "edit-block";
  const field = textArea(textLabel, rows);
  element.append(field);
  const reset = () => { field.value = text; };
  reset();
  return { element, value: () => field.value, lock() {}, reset };
}

// Text boxes with pictures between them. Each picture brings a new text box below it.
function blockEditor(boxes, add) {
  const element = document.createElement("div");
  const block = (field) => writingBlock(field, add);
  const fieldIn = (child) => child.querySelector("textarea, .edit-writing");
  element.onclick = (event) => {
    if (!event.target.matches(".post-image .edit-remove")) return;
    const figure = event.target.closest("figure");
    const [above, below] = [figure.previousElementSibling, figure.nextElementSibling];
    figure.remove();
    if (!above?.matches(".edit-block") || !below?.matches(".edit-block")) return; // another picture is next to it
    boxes.join(fieldIn(above), fieldIn(below));
    below.remove();
    fieldIn(above).focus();
  };
  const editor = {
    element,
    value: () => boxes.html([...element.children].map((child) => (child.matches("figure") ? child : fieldIn(child)))),
    insert(figures, above, target) {
      const rest = boxes.splitAt(fieldIn(above), target);
      const field = boxes.empty();
      field.append(...rest);
      above.after(...figures, block(field));
      boxes.focus(field);
      field.closest(".edit-block").scrollIntoView({ block: "nearest" });
    },
    lock(locked) { element.querySelectorAll(".edit-writing").forEach((field) => { field.contentEditable = String(!locked); }); },
    reset() { element.replaceChildren(...boxes.start().map((part) => (part.matches("figure") ? part : block(part)))); },
  };
  editor.reset();
  return editor;
}

// The writing of an existing post, shown as on its page, so that its tables, diagrams and photos stay in place.
function writingBox(html, base, label) {
  const box = document.createElement("article");
  box.className = "edit-writing";
  box.contentEditable = "true";
  box.setAttribute("role", "textbox");
  box.setAttribute("aria-multiline", "true");
  box.setAttribute("aria-label", label);
  const template = document.createElement("template");
  template.innerHTML = html;
  for (const media of template.content.querySelectorAll("[src]")) { // addresses in a post start from the post's own folder
    media.dataset.src = media.getAttribute("src");
    media.setAttribute("src", new URL(media.dataset.src, base));
  }
  box.append(template.content);
  box.querySelectorAll("figure.post-image").forEach(removable);
  box.onfocus = () => document.execCommand("defaultParagraphSeparator", false, "p");
  box.onpaste = (event) => { // the words only, not the look of where they came from
    event.preventDefault();
    document.execCommand("insertText", false, event.clipboardData.getData("text/plain").replace(/\r/g, "").replace(/\n\s*\n/g, "\n"));
  };
  return box;
}

// What is in the writing box, without what the browser and writingBox added.
function written(box) {
  const copy = box.cloneNode(true);
  for (const media of copy.querySelectorAll("[data-src]")) {
    media.setAttribute("src", media.dataset.src);
    media.removeAttribute("data-src");
  }
  for (const figure of copy.querySelectorAll("figure.post-image")) {
    figure.removeAttribute("contenteditable");
    figure.querySelector("button")?.remove();
  }
  for (const styled of copy.querySelectorAll("[style]")) styled.removeAttribute("style");
  for (const extra of copy.querySelectorAll("span:not([class]), font")) extra.replaceWith(...extra.childNodes);
  for (const line of copy.querySelectorAll(":scope > div:not([class])")) {
    if (line.querySelector("img, video, svg, div, p, pre, ul, ol, table, figure, blockquote, h2, h3, h4")) continue; // a box from the post itself
    const p = document.createElement("p");
    p.append(...line.childNodes);
    line.replaceWith(p);
  }
  for (const loose of [...copy.childNodes]) {
    if (loose.nodeType !== Node.TEXT_NODE || !loose.data.trim()) continue;
    const p = document.createElement("p");
    loose.replaceWith(p);
    p.append(loose);
  }
  for (const p of copy.querySelectorAll("p")) {
    if (p.lastChild?.nodeName === "BR") p.lastChild.remove();
    if (!p.textContent.trim() && !p.querySelector("img, video, svg")) p.remove();
  }
  copy.normalize();
  return `\n      ${copy.innerHTML.trim().replace(/<\/(p|figure)>(?=<(p|figure)\b)/g, "</$1>\n      ")}\n    `;
}

// The window for writing an entry. "now" is what the entry has already, if it is being changed.
// "send" gets what was written and gives back the name of the commit and the change to make.
// "withPictures" means that the writing is HTML and can have pictures in it. A paper has no title of its own, so it gets "pageTitle".
function entryWindow({ name, textLabel, rows, longest, square, withPictures, pageTitle }, send, now = {}) {
  const box = dialog(`
    <form>
      <h2>${name}</h2>
      ${pageTitle ? "" : '<label class="edit-label">Title <input name="title" autocomplete="off" required /></label>'}
      <div class="edit-label edit-cover-label">Cover photo</div>
      <label class="edit-photo edit-cover${square ? " square" : ""}">
        <input name="photo" type="file" accept="image/*" />
        <img alt="" hidden />
        <span></span>
      </label>
      <button type="button" class="edit-remove edit-cover-remove" hidden>Remove cover photo</button>
      <div class="edit-label">${textLabel}</div>
      <div data-writing></div>
      <p class="edit-status" role="status"></p>
      <div class="edit-buttons"><button type="button" data-cancel>Cancel</button><button>Publish</button></div>
    </form>`);
  const form = box.querySelector("form");
  const drop = box.querySelector(".edit-cover");
  const preview = drop.querySelector("img");
  const remove = box.querySelector(".edit-cover-remove");
  const say = (text) => { box.querySelector(".edit-status").textContent = text; };
  const { photo } = form.elements;
  const title = form.elements.title ?? { value: "" };
  const pictures = new Map(); // those added to the writing: their address in the browser, and the file
  let adding = 0;

  async function addPictures(files, block, target) {
    if (busy || !files.length) return;
    adding++;
    say("Adding the image…");
    try {
      const figures = [];
      for (const file of files) {
        const picture = await shrink(file, 1600);
        const src = URL.createObjectURL(picture);
        pictures.set(src, picture);
        figures.push(newPicture(src));
      }
      editor.insert(figures, block, target);
      say("");
    } catch (error) {
      say(error.message);
    } finally {
      adding--;
    }
  }

  let editor;
  if (withPictures) {
    editor = blockEditor(now.source ? pageBoxes({ textLabel, ...now }) : plainBoxes({ textLabel, rows }), addPictures);
    box.classList.add("wide");
  } else editor = plainEditor({ textLabel, rows }, now.text);
  box.querySelector("[data-writing]").replaceWith(editor.element);
  title.value = now.title ?? pageTitle ?? "";
  let kept = now.photo;
  let busy = false;

  photo.onchange = () => {
    URL.revokeObjectURL(preview.src);
    const shown = photo.files.length ? URL.createObjectURL(photo.files[0]) : kept;
    preview.hidden = remove.hidden = !shown;
    if (shown) preview.src = shown;
    drop.querySelector("span").textContent = shown ? "Change image" : "+ Add image";
  };
  photo.onchange();
  remove.onclick = () => { photo.value = ""; kept = null; photo.onchange(); };

  // A picture dropped on a text box goes into the writing, just like one dropped on the place below it.
  const zoneAt = (target) => {
    const element = target.nodeType === Node.ELEMENT_NODE ? target : target.parentElement;
    return element.closest(".edit-photo") ?? element.closest(".edit-block")?.querySelector(".edit-photo");
  };
  const light = (zone) => box.querySelectorAll(".edit-photo").forEach((each) => each.classList.toggle("over", each === zone));
  box.ondragover = (event) => { event.preventDefault(); light(zoneAt(event.target)); };
  box.ondragleave = () => light(null);
  box.ondrop = (event) => {
    event.preventDefault();
    light(null);
    const { files } = event.dataTransfer;
    if (busy || !files.length) return;
    const zone = zoneAt(event.target) ?? (withPictures ? null : drop);
    if (!zone) return say("Drop it on “Add image” or on “Cover photo”.");
    if (zone !== drop) return addPictures([...files], zone.closest(".edit-block"), event.target);
    photo.files = files;
    photo.onchange();
  };

  // Closing the window keeps what was written. Leaving the page asks first.
  const contents = () => JSON.stringify([title.value, editor.value(), photo.files.length, kept]);
  let published = contents();
  const changed = () => contents() !== published;
  box.querySelector("[data-cancel]").onclick = () => box.close();
  box.oncancel = (event) => { if (busy) event.preventDefault(); };
  addEventListener("beforeunload", (event) => { if (changed()) event.preventDefault(); });

  form.onsubmit = async (event) => {
    event.preventDefault();
    if (busy) return;
    if (adding) return say("The image is still being added. Try again in a moment.");
    if (!changed()) return say("Nothing has changed yet.");
    if (!title.value.trim() || !(withPictures ? plain(editor.value()) : editor.value().trim())) return say(pageTitle ? "It needs some writing." : "It needs a title and some writing.");
    if (!(await unlock())) return;
    busy = true;
    const controls = [...form.elements];
    controls.forEach((c) => { c.disabled = true; });
    editor.lock(true);
    try {
      say("Publishing…");
      const { message, change } = send({
        title: oneLine(title.value),
        [withPictures ? "html" : "text"]: editor.value(),
        pictures,
        photo: photo.files.length ? await shrink(photo.files[0], longest) : null,
        keepPhoto: Boolean(kept),
      });
      const files = await publish(message, change);
      if (!now.source) { form.reset(); editor.reset(); }
      photo.onchange();
      published = contents();
      say("Published. The website takes about a minute to update, and this page will refresh when it has.");
      await updated(files);
      location.reload();
    } catch (error) {
      say(error instanceof TypeError ? "Could not reach GitHub. Check your connection and try again." : error.message);
    } finally {
      busy = false;
      controls.forEach((c) => { c.disabled = false; });
      editor.lock(false);
    }
  };

  return {
    box,
    changed,
    show() {
      if (!busy) say("");
      box.showModal();
    },
  };
}

// Asks which entry to change.
function pick(name, items, open) {
  const box = dialog(`
    <h2>${name}</h2>
    <ul class="edit-list"></ul>
    <p class="edit-status" role="status"></p>
    <div class="edit-buttons"><button type="button" data-cancel>Cancel</button></div>`);
  const say = (text) => { box.querySelector(".edit-status").textContent = text; };
  const buttons = items.map(({ path, title }) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = title;
    button.onclick = async () => {
      if (!(await unlock())) return;
      buttons.forEach((b) => { b.disabled = true; });
      say("Opening…");
      try {
        const next = await open(path);
        if (!box.open) return; // cancelled while it was opening
        box.close();
        next.show();
      } catch (error) {
        say(error instanceof TypeError ? "Could not reach GitHub. Check your connection and try again." : error.message);
      } finally {
        buttons.forEach((b) => { b.disabled = false; });
      }
    };
    const item = document.createElement("li");
    item.append(button);
    box.querySelector(".edit-list").append(item);
    return button;
  });
  box.querySelector("[data-cancel]").onclick = () => box.close();
  box.onclose = () => box.remove();
  box.showModal();
}

// Asks what to make.
function choose(options) {
  const box = dialog(`
    <h2>Add</h2>
    <ul class="edit-list"></ul>
    <div class="edit-buttons"><button type="button" data-cancel>Cancel</button></div>`);
  for (const { label, show } of options) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = label;
    button.onclick = () => { box.close(); show(); };
    const item = document.createElement("li");
    item.append(button);
    box.querySelector(".edit-list").append(item);
  }
  box.querySelector("[data-cancel]").onclick = () => box.close();
  box.onclose = () => box.remove();
  box.showModal();
}

const PENCIL = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l1.2-4.6L16.6 4a2 2 0 0 1 2.8 0l.6.6a2 2 0 0 1 0 2.8L8.6 18.8z M14.4 6.2l3.4 3.4" /></svg>';

// "add" is a list. With more than one thing to add, the plus asks which. "edit" gives the window for a path.
function addButtons(place, { add, edit, editName, items }) {
  const tools = document.createElement("span");
  tools.className = "edit-tools";
  const button = (className, name, html, onclick) => {
    const made = document.createElement("button");
    made.type = "button";
    made.className = className;
    made.innerHTML = html;
    made.title = name;
    made.setAttribute("aria-label", name);
    made.onclick = async () => { if (await unlock()) onclick(); };
    tools.append(made);
  };

  if (items.length) {
    const unfinished = new Map(); // windows closed with changes still in them
    button("edit-pencil", editName, PENCIL, () => pick(editName, items, async (path) => {
      if (unfinished.has(path)) return unfinished.get(path);
      const { open, change, ...form } = edit(path);
      const old = await open(readNow, path);
      const opened = entryWindow(form, (entry) => ({ message: `Edit "${entry.title}"`, change: (repo) => change(repo, path, old, entry) }), old);
      unfinished.set(path, opened);
      opened.box.onclose = () => {
        if (opened.changed()) return;
        unfinished.delete(path);
        opened.box.remove();
      };
      return opened;
    }));
  }
  const fresh = add.map(({ label, change, ...form }) => ({
    label,
    show: entryWindow(form, (entry) => ({ message: form.pageTitle ? `Add the paper to "${entry.title}"` : `Add "${entry.title}"`, change: (repo) => change(repo, entry) })).show,
  }));
  button("edit-plus", fresh.length > 1 ? "Add" : add[0].name, "+", () => (fresh.length > 1 ? choose(fresh) : fresh[0].show()));
  place.append(tools);
}

// Wait until the website serves every page that was changed. This also replaces the browser's own older copies.
async function updated(files) {
  const pages = Object.entries(files).filter(([, content]) => typeof content === "string");
  for (let tries = 0; tries < 60; tries++) {
    await wait(5000);
    try {
      const served = await Promise.all(pages.map(async ([path, content]) => (await (await fetch(new URL(path, ROOT), { cache: "reload" })).text()) === content));
      if (served.every(Boolean)) {
        await fetch(location.pathname, { cache: "reload" }); // the home page has two addresses
        return;
      }
    } catch { /* offline for a moment */ }
  }
  throw new Error("Published, but the website is slow to update. Refresh the page in a few minutes.");
}

const style = document.createElement("link");
style.rel = "stylesheet";
style.href = new URL("../css/edit.css", import.meta.url);
style.onload = () => {
  const pagePath = `${(location.pathname.split("/").pop() || "index").replace(/\.html$/, "")}.html`;
  const links = (place, title) => [...document.querySelectorAll(place)].map((a) => ({ path: a.getAttribute("href"), title: (title ? a.querySelector(title) : a).textContent }));
  const work = [...document.querySelectorAll(".section-label")].find((label) => label.textContent.trim() === "Selected Work");
  if (work) {
    const form = { textLabel: "Description", rows: 5, longest: 800 };
    addButtons(work, {
      items: links("a.work-item", "h3"),
      add: [{ ...form, name: "New entry", change: addWork }],
      editName: "Edit entry",
      edit: () => ({ ...form, name: "Edit entry", open: openWork, change: changeWork }),
    });
  }
  if (document.querySelector(".post-list")) {
    const form = { textLabel: "Description", rows: 10, longest: 1600, square: true, withPictures: true };
    const pageTitle = oneLine(document.querySelector(".page-header h1").textContent);
    const hasPaper = Boolean(document.querySelector("main article"));
    const post = { ...form, label: "Make a post", name: "New post", change: (repo, entry) => addPost(repo, entry, pagePath) };
    const paper = { ...form, label: "Make a paper", name: "New paper", pageTitle, change: (repo, entry) => addPaper(repo, entry, pagePath) };
    addButtons(document.querySelector(".page-header"), {
      items: [...(hasPaper ? [{ path: pagePath, title: "Paper" }] : []), ...links(".post-list a")],
      add: hasPaper ? [post] : [post, paper],
      editName: "Edit",
      edit: (path) => ({
        ...form,
        ...(path === pagePath ? { name: "Edit paper", pageTitle } : { name: "Edit post" }),
        open: (read) => openPost(read, path, pagePath),
        change: (repo, _, old, entry) => changePost(repo, path, pagePath, old, entry),
      }),
    });
  }
};
document.head.append(style);
