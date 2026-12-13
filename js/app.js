const API_BASE = (() => {
  if (typeof location !== "undefined" && location.hostname.toLowerCase().endsWith(".github.io")) {
    return "https://kalzz-host.loca.lt";
  }
  return "";
})();

const $ = id => document.getElementById(id);

function int(value) {
  return Number(value || 0).toLocaleString("id-ID");
}

function bytes(value) {
  const size = Number(value || 0);
  if (!size) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const index = Math.min(units.length - 1, Math.floor(Math.log(size) / Math.log(1024)));
  return `${(size / 1024 ** index).toFixed(index ? 1 : 0)} ${units[index]}`;
}

function duration(ms) {
  const seconds = Math.max(0, Math.floor(Number(ms || 0) / 1000));
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  if (days) return `${days}h ${hours}j`;
  if (hours) return `${hours}j ${minutes}m`;
  return `${minutes}m ${seconds}s`;
}

function setText(id, value) {
  const node = $(id);
  if (node) node.textContent = value;
}

function statusTag(status) {
  const span = document.createElement("span");
  const value = String(status || "");
  span.className = value === "active"
    ? "tag tag-active"
    : value === "pairing"
      ? "tag tag-pairing"
      : "tag tag-other";
  span.textContent = value.toUpperCase() || "-";
  return span;
}

function renderBots(bots) {
  const body = $("botRows");
  if (!body) return;

  if (!bots.length) {
    const row = document.createElement("tr");
    const cell = document.createElement("td");
    cell.colSpan = 3;
    cell.className = "empty";
    cell.textContent = "Belum ada bot terdaftar.";
    row.append(cell);
    body.replaceChildren(row);
    setText("botCount", "0 bot");
    return;
  }

  const rows = bots.map(bot => {
    const row = document.createElement("tr");
    const name = document.createElement("td");
    name.textContent = bot.name || "-";
    const number = document.createElement("td");
    number.textContent = bot.number || "-";
    const status = document.createElement("td");
    status.append(statusTag(bot.status));
    row.append(name, number, status);
    return row;
  });

  body.replaceChildren(...rows);
  setText("botCount", `${bots.length} bot`);
}

function renderStats(stats, bots) {
  const bot = stats.bot || {};
  const server = stats.server || {};

  setText("metricUsers", int(bot.totalUsers));
  setText("metricActive", int(bot.activeBots));
  setText("metricCommands", int(bot.commands));
  setText("metricCategories", int(bot.categories));

  setText("consoleUsers", int(bot.totalUsers));
  setText("consoleActive", int(bot.activeBots));
  setText("consoleCommands", int(bot.commands));
  setText("consoleUptime", duration(server.uptime));
  setText("consoleNode", server.node || "--");

  setText("serverTime", stats.at ? new Date(stats.at).toLocaleString("id-ID") : "--");
  setText("serverHost", server.hostname || "--");
  setText("serverDistro", server.distro || "--");
  setText("serverArch", server.arch || "--");
  setText("serverCpu", `${server.cores || "--"} core / load ${server.load ?? "--"}`);
  setText("serverRam", `${bytes(server.memoryTotal - server.memoryFree)} / ${bytes(server.memoryTotal)}`);
  setText("serverDisk", server.disk ? `${server.disk.percent}% terpakai` : "--");
  setText("serverUptime", duration(server.uptime));
  setText("serverNode", server.node || "--");

  setText("publicUrl", stats.publicUrl ? `Alamat publik: ${stats.publicUrl}` : "Alamat publik belum tersedia.");
  renderBots(bots);
}

async function load() {
  try {
    const [statsResponse, botsResponse] = await Promise.all([
      fetch(`${API_BASE}/api/stats`),
      fetch(`${API_BASE}/api/bots`)
    ]);
    if (!statsResponse.ok || !botsResponse.ok) throw new Error("response gagal");

    const stats = await statsResponse.json();
    const bots = await botsResponse.json();
    renderStats(stats, bots.bots || []);

    const chip = $("statusChip");
    chip.classList.remove("is-down");
    chip.classList.add("is-live");
    setText("statusText", "SISTEM AKTIF");
  } catch {
    const chip = $("statusChip");
    chip.classList.remove("is-live");
    chip.classList.add("is-down");
    setText("statusText", "API OFFLINE");
    setText(
      "publicUrl",
      `API tidak terjangkau: ${API_BASE || location.origin}. Halaman tetap terbuka, data akan dimuat ulang otomatis.`
    );
  }
}

async function postJson(url, body) {
  const response = await fetch(`${API_BASE}${url}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body)
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Permintaan gagal.");
  return data;
}

function message(node, text, kind) {
  node.replaceChildren();
  node.className = `form-msg${kind ? ` is-${kind}` : ""}`;
  node.append(document.createTextNode(text));
}

function bindPairForm() {
  const form = $("pairForm");
  if (!form) return;
  const button = form.querySelector("button");

  form.addEventListener("submit", async event => {
    event.preventDefault();
    button.disabled = true;
    message($("pairMsg"), "Meminta kode pairing...", "");

    try {
      const result = await postJson("/api/bots/pair", {
        number: $("pairNumber").value,
        name: $("pairName").value
      });

      if (result.code) {
        const code = String(result.code).match(/.{1,4}/g)?.join("-") || result.code;
        const minutes = Math.max(1, Math.round(Number(result.expiresInMs || 0) / 60000));
        message($("pairMsg"), "", "ok");
        $("pairMsg").append(document.createTextNode("Kode: "));
        const strong = document.createElement("strong");
        strong.textContent = code;
        $("pairMsg").append(strong);
        $("pairMsg").append(document.createTextNode(`. Berlaku ${minutes} menit. Masukkan di WhatsApp > Perangkat Tertaut.`));
      } else {
        message($("pairMsg"), result.message || "Bot sudah terhubung.", "ok");
      }
      form.reset();
      await load();
    } catch (error) {
      message($("pairMsg"), error.message, "error");
    } finally {
      button.disabled = false;
    }
  });
}

function bindSettingsForm() {
  const form = $("settingsForm");
  if (!form) return;
  const button = form.querySelector("button");

  form.addEventListener("submit", async event => {
    event.preventDefault();
    button.disabled = true;
    message($("setMsg"), "Menyimpan pengaturan...", "");

    try {
      const result = await postJson("/api/bots/settings", {
        number: $("setNumber").value,
        name: $("setName").value,
        botNumber: $("setBotNumber").value
      });
      message($("setMsg"), `Tersimpan: ${result.name} (${result.botNumber})`, "ok");
      await load();
    } catch (error) {
      message($("setMsg"), error.message, "error");
    } finally {
      button.disabled = false;
    }
  });
}

bindPairForm();
bindSettingsForm();
load();
setInterval(() => {
  if (!document.hidden) load();
}, 10000);
