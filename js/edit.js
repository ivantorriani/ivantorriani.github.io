// Lets the owner add work entries and posts from the website itself.
// Publishing needs a GitHub key that may change this repo. It is kept in the owner's browser only, locked with a
// password. Neither is ever in this code, which anyone can read.
const API = "https://api.github.com/repos/ivantorriani/ivantorriani.github.io";
const LOCKED = "website-key";
const NEW_KEY = "https://github.com/settings/personal-access-tokens/new?name=website&description=Adds+to+my+website&target_name=ivantorriani&expires_in=365&contents=write";

const wait = (ms) => new Promise((done) => setTimeout(done, ms));

// --- The pages, in the same form as the ones written by hand ---

const escape = (text) => text.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const oneLine = (text) => text.trim().replace(/\s+/g, " ");
const up = (path) => "../".repeat(path.split("/").length - 1);

// An empty line starts a new paragraph.
const paragraphs = (text) => text.trim().split(/\n\s*\n/)
  .map((p) => `      <p>${escape(p.trim()).replace(/\n/g, "<br />\n")}</p>`).join("\n");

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
      <p class="section-label">Posts</p>
      <ul class="post-list">
      </ul>
    </div>

  </main>

  <script type="module" src="js/edit.js"></script>
</body>
</html>
`;

const workItem = (path, { title, text }, photo) => `
      <a class="work-item" href="${path}">
        <div class="work-text">
          <h3>${escape(title)}</h3>
          <p class="hook">${escape(oneLine(text))}</p>
        </div>${photo ? `
        <div class="work-thumb">
          <img src="${photo}" alt="${escape(title)}" loading="lazy" />
        </div>` : ""}
      </a>
`;

const postPage = (path, { title, text }, photo, page, previous) => `${head(path, title)}  <script src="https://cdn.jsdelivr.net/npm/mathjax@3/es5/tex-mml-chtml.js" async></script>
</head>
<body>
  <header class="page-header">
    <h1>${escape(title)}</h1>
    <a class="back" href="${up(path)}${page.path}">← ${page.title}</a>
  </header>

  <main>
    <article>
      <p class="post-meta">${new Date().toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}</p>
${photo ? `      <figure class="post-photo">
        <img src="${up(path)}${photo}" alt="${escape(title)}" />
      </figure>
` : ""}${paragraphs(text)}
    </article>
    <nav class="post-nav">
${previous ? `      <a href="${up(path)}${previous.path}">← ${previous.title}</a>\n` : ""}      <span class="spacer"></span>
    </nav>
  </main>

</body>
</html>
`;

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

// The newest work goes first.
async function addWork(repo, entry) {
  const name = freeName(entry.title, (n) => repo.paths.some((p) => p === `${n}.html` || p.startsWith(`posts/${n}/`)));
  const path = `${name}.html`;
  const photo = entry.photo && `assets/thumbs/${name}.jpg`;
  return {
    link: path,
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
  const list = html.match(/<ul class="post-list">[\s\S]*?(?=[ \t]*<\/ul>)/)?.[0] ?? "";
  const [, last, lastTitle] = [...list.matchAll(/<a href="([^"]+)">(.*?)<\/a>/g)].at(-1) ?? [];
  const page = { path: pagePath, title: html.match(/<h1>(.*?)<\/h1>/)[1] };
  const files = {
    [path]: postPage(path, entry, photo, page, last && { path: last, title: lastTitle }),
    [pagePath]: insert(html, /<ul class="post-list">[\s\S]*?(?=[ \t]*<\/ul>)/, `        <li><a href="${path}">${escape(entry.title)}</a></li>\n`),
    ...(photo && { [photo]: entry.photo }),
  };
  if (repo.paths.includes(last)) {
    const before = await repo.read(last);
    const end = /<span class="spacer"><\/span>(?=\s*<\/nav>)/;
    if (end.test(before)) files[last] = insert(before, end, `\n      <a href="${up(last)}${path}">${escape(entry.title)} →</a>`);
  }
  return { link: path, files };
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
    throw new Error("GitHub refused the key. Press Publish again to enter a new one. What you wrote is still here.");
  }
  if (!response.ok) throw Object.assign(new Error(`GitHub answered with an error (${response.status}). Press Publish to try again.`), { status: response.status });
  return accept.includes("raw") ? response.text() : response.json();
}

// Everything goes into one commit, so the site is never left with half of an entry.
async function publish(message, change) {
  const { object: { sha } } = await github("/git/ref/heads/main");
  const { tree: { sha: base } } = await github(`/git/commits/${sha}`);
  const { tree: existing } = await github(`/git/trees/${base}?recursive=1`);
  const { link, files } = await change({
    paths: existing.map((file) => file.path),
    read: (path) => github(`/contents/${path}?ref=${sha}`, undefined, "GET", "application/vnd.github.raw+json"),
  });
  const tree = await Promise.all(Object.entries(files).map(async ([path, content]) => ({
    path, mode: "100644", type: "blob",
    ...(typeof content === "string" ? { content } : { sha: (await github("/git/blobs", { content: await base64(content), encoding: "base64" })).sha }),
  })));
  const { sha: newTree } = await github("/git/trees", { base_tree: base, tree });
  const { sha: commit } = await github("/git/commits", { message, tree: newTree, parents: [sha] });
  await github("/git/refs/heads/main", { sha: commit }, "PATCH");
  return link;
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

// --- The plus buttons and their windows ---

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

function addButton(label, { name, textLabel, rows, longest, square, add }) {
  const box = dialog(`
    <form>
      <h2>${name}</h2>
      <label>Title <input name="title" autocomplete="off" required /></label>
      <label>${textLabel} <textarea name="text" rows="${rows}" required></textarea></label>
      <label class="edit-photo${square ? " square" : ""}">
        <input name="photo" type="file" accept="image/*" />
        <img alt="" hidden />
        <span>Drop a photo here, or click to choose one (optional)</span>
      </label>
      <p class="edit-status" role="status"></p>
      <div class="edit-buttons"><button type="button" data-cancel>Cancel</button><button>Publish</button></div>
    </form>`);
  const form = box.querySelector("form");
  const preview = box.querySelector("img");
  const drop = box.querySelector(".edit-photo");
  const say = (text) => { box.querySelector(".edit-status").textContent = text; };
  const { title, text, photo } = form.elements;
  let busy = false;

  photo.onchange = () => {
    URL.revokeObjectURL(preview.src);
    preview.hidden = !photo.files.length;
    if (photo.files.length) preview.src = URL.createObjectURL(photo.files[0]);
  };
  box.ondragover = (event) => { event.preventDefault(); drop.classList.add("over"); };
  box.ondragleave = () => drop.classList.remove("over");
  box.ondrop = (event) => {
    event.preventDefault();
    drop.classList.remove("over");
    if (busy || !event.dataTransfer.files.length) return;
    photo.files = event.dataTransfer.files;
    photo.onchange();
  };

  // Closing the window keeps what was written. Leaving the page asks first.
  box.querySelector("[data-cancel]").onclick = () => box.close();
  box.oncancel = (event) => { if (busy) event.preventDefault(); };
  addEventListener("beforeunload", (event) => { if (title.value || text.value) event.preventDefault(); });

  form.onsubmit = async (event) => {
    event.preventDefault();
    if (busy || !(await unlock())) return;
    busy = true;
    const controls = [...form.elements];
    controls.forEach((c) => { c.disabled = true; });
    try {
      say("Publishing…");
      const entry = { title: oneLine(title.value), text: text.value, photo: photo.files.length ? await shrink(photo.files[0], longest) : null };
      const link = await publish(`Add "${entry.title}"`, (repo) => add(repo, entry));
      form.reset();
      photo.onchange();
      say("Published. The website takes about a minute to update, and this page will refresh when it has.");
      await updated(link);
      location.reload();
    } catch (error) {
      say(error instanceof TypeError ? "Could not reach GitHub. Check your connection and press Publish again." : error.message);
    } finally {
      busy = false;
      controls.forEach((c) => { c.disabled = false; });
    }
  };

  const plus = document.createElement("button");
  plus.className = "edit-plus";
  plus.textContent = "+";
  plus.title = name;
  plus.setAttribute("aria-label", name);
  plus.onclick = async () => {
    if (!(await unlock())) return;
    if (!busy) say("");
    box.showModal();
  };
  label.append(plus);
}

// Wait until this page, as the website serves it, has the new link.
async function updated(link) {
  for (let tries = 0; tries < 60; tries++) {
    await wait(5000);
    try {
      const page = await fetch(location.pathname, { cache: "reload" });
      if ((await page.text()).includes(`href="${link}"`)) return;
    } catch { /* offline for a moment */ }
  }
  throw new Error("Published, but the website is slow to update. Refresh the page in a few minutes.");
}

const style = document.createElement("link");
style.rel = "stylesheet";
style.href = new URL("../css/edit.css", import.meta.url);
style.onload = () => {
  const pagePath = `${(location.pathname.split("/").pop() || "index").replace(/\.html$/, "")}.html`;
  for (const label of document.querySelectorAll(".section-label")) {
    const section = label.textContent.trim();
    if (section === "Selected Work") addButton(label, { name: "New entry", textLabel: "Description", rows: 5, longest: 800, add: addWork });
    if (section === "Posts") addButton(label, { name: "New post", textLabel: "Writing", rows: 14, longest: 1600, square: true, add: (repo, entry) => addPost(repo, entry, pagePath) });
  }
};
document.head.append(style);
