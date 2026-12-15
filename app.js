const view = document.getElementById("view");
const PER_PAGE = 5;
let tab = "publish", tablePage = 0, previewPage = 0;

// textContent dipakai di semua tempat supaya isi artikel aman dari XSS
function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

async function api(path, method = "GET", body) {
  const res = await fetch(path, {
    method,
    headers: body ? { "Content-Type": "application/json" } : {},
    body: body && JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(Object.values(data.errors || {}).join("\n") || data.error || "Server bermasalah. Coba lagi.");
  }
  return data;
}

function pager(page, hasNext, go) {
  return el("div", { className: "pager" },
    el("button", { textContent: "Sebelumnya", disabled: page === 0, onclick: () => go(page - 1) }),
    el("span", { textContent: `Halaman ${page + 1}` }),
    el("button", { textContent: "Berikutnya", disabled: !hasNext, onclick: () => go(page + 1) }));
}

// Ambil satu data ekstra untuk mengetahui apakah ada halaman berikutnya
const fetchPage = (status, page) => api(`/article/${PER_PAGE + 1}/${page * PER_PAGE}?status=${status}`);

async function trash(post) {
  const permanent = post.status === "thrash";
  if (permanent && !confirm("Hapus artikel ini secara permanen?")) return;
  try {
    if (permanent) await api(`/article/${post.id}`, "DELETE");
    else await api(`/article/${post.id}`, "PUT", { ...post, status: "thrash" });
    render();
  } catch (e) { alert(e.message); }
}

async function showPosts() {
  const rows = await fetchPage(tab, tablePage);
  if (!rows.length && tablePage > 0) { tablePage--; return showPosts(); }
  const tabs = el("div", { className: "tabs" });
  for (const [status, label] of [["publish", "Published"], ["draft", "Drafts"], ["thrash", "Trashed"]]) {
    tabs.append(el("button", { textContent: label, className: status === tab ? "active" : "",
      onclick: () => { tab = status; tablePage = 0; render(); } }));
  }
  const body = el("tbody");
  for (const post of rows.slice(0, PER_PAGE)) {
    body.append(el("tr", {},
      el("td", { textContent: post.title }),
      el("td", { textContent: post.category }),
      el("td", {},
        el("button", { textContent: "✏️", title: "Edit", ariaLabel: "Edit",
          onclick: () => (location.hash = `edit-${post.id}`) }),
        " ",
        el("button", { textContent: "🗑️", ariaLabel: "Trash",
          title: tab === "thrash" ? "Hapus permanen" : "Pindahkan ke Trashed",
          onclick: () => trash(post) }))));
  }
  if (!rows.length) body.append(el("tr", {}, el("td", { colSpan: 3, textContent: "Belum ada artikel di tab ini." })));
  const head = el("thead", {}, el("tr", {}, ...["Title", "Category", "Action"].map((t) => el("th", { textContent: t }))));
  view.replaceChildren(el("h1", { textContent: "All Posts" }), tabs,
    el("div", { className: "scroll" }, el("table", {}, head, body)),
    pager(tablePage, rows.length > PER_PAGE, (p) => { tablePage = p; render(); }));
}

async function showForm(id) {
  const post = id ? await api(`/article/${id}`) : { title: "", content: "", category: "" };
  const title = el("input", { value: post.title, maxLength: 200 });
  const content = el("textarea", { value: post.content, rows: 12 });
  const category = el("input", { value: post.category, maxLength: 100 });
  const error = el("p", { className: "error", role: "alert" });

  async function save(status, button) {
    error.textContent = "";
    button.disabled = true;
    try {
      await api(id ? `/article/${id}` : "/article/", id ? "PUT" : "POST",
        { title: title.value, content: content.value, category: category.value, status });
      tab = status;
      tablePage = 0;
      location.hash = "posts";
    } catch (e) {
      error.textContent = e.message;
      button.disabled = false;
    }
  }
  const action = (text, status, className) =>
    el("button", { textContent: text, className, onclick: (e) => save(status, e.target) });

  view.replaceChildren(el("h1", { textContent: id ? "Edit Article" : "Add New" }),
    el("label", {}, "Title (minimal 20 karakter)", title),
    el("label", {}, "Content (minimal 200 karakter)", content),
    el("label", {}, "Category (minimal 3 karakter)", category),
    error, action("Publish", "publish", ""), " ", action("Draft", "draft", "secondary"));
}

async function showPreview() {
  const rows = await fetchPage("publish", previewPage);
  const posts = rows.slice(0, PER_PAGE).map((p) => el("article", {},
    el("h2", { textContent: p.title }),
    el("small", { textContent: p.category }),
    el("p", { textContent: p.content })));
  if (!posts.length) posts.push(el("p", { textContent: "Belum ada artikel yang dipublikasikan." }));
  view.replaceChildren(el("h1", { textContent: "Preview" }), ...posts,
    pager(previewPage, rows.length > PER_PAGE, (p) => { previewPage = p; render(); }));
}

async function render() {
  const route = location.hash.slice(1) || "posts";
  for (const a of document.querySelectorAll("nav a")) a.classList.toggle("active", a.hash === `#${route}`);
  try {
    if (route === "new") await showForm();
    else if (route.startsWith("edit-")) await showForm(Number(route.slice(5)));
    else if (route === "preview") await showPreview();
    else await showPosts();
  } catch (e) {
    view.replaceChildren(el("p", { className: "error", textContent: e.message }));
  }
}

window.addEventListener("hashchange", render);
render();
