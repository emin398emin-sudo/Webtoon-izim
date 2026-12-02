(function () {
  const state = {
    series: [],
    draftScenario: null,
    activeEpisodeId: null,
    editMode: false,
    modalTarget: null,
    galleryTargetPanelIdx: null,
    wakeLock: null,
    autoScrollId: null
  };

  const $ = (id) => document.getElementById(id);

  function showToast(msg) {
    const t = $("toast");
    t.textContent = msg;
    t.classList.remove("hidden");
    clearTimeout(t._timer);
    t._timer = setTimeout(() => t.classList.add("hidden"), 3200);
  }

  function updateEngineStatusPill() {
    const s = WTDB.getSettings();
    const map = {
      mock: "Test Modu",
      custom: s.customUrl ? "Kendi Motorun" : "URL Bekliyor",
      cloudflare: "Cloudflare AI",
      pollinations: "Pollinations"
    };
    const label = $("engine-status-label");
    if (label) label.textContent = map[s.imageProvider] || "Test Modu";
  }

  function stopAutoScroll() {
    if (state.autoScrollId) {
      cancelAnimationFrame(state.autoScrollId);
      state.autoScrollId = null;
      const btn = $("btn-auto-scroll");
      if (btn) btn.textContent = "▶ Oto";
    }
  }

  function toggleAutoScroll() {
    if (state.autoScrollId) {
      stopAutoScroll();
      return;
    }
    $("btn-auto-scroll").textContent = "⏸ Dur";
    const step = () => {
      window.scrollBy(0, 1.35);
      const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
      if (atBottom) {
        stopAutoScroll();
        return;
      }
      state.autoScrollId = requestAnimationFrame(step);
    };
    state.autoScrollId = requestAnimationFrame(step);
  }

  function switchView(name) {
    stopAutoScroll();
    document.querySelectorAll(".view").forEach((v) => v.classList.remove("active"));
    document.querySelectorAll(".nav-btn").forEach((b) => b.classList.remove("active"));
    $(`view-${name}`).classList.add("active");
    document.querySelector(`.nav-btn[data-view="${name}"]`).classList.add("active");
    $("read-scroll-bar").classList.toggle("hidden", name !== "reader");
    if (name !== "reader") {
      document.body.classList.remove("immersive");
      window.scrollTo({ top: 0, behavior: "instant" });
    }
    if (name === "library") renderLibrary();
  }

  async function acquireWakeLock() {
    try {
      if ("wakeLock" in navigator) {
        state.wakeLock = await navigator.wakeLock.request("screen");
      }
    } catch {}
  }

  async function releaseWakeLock() {
    try {
      if (state.wakeLock) {
        await state.wakeLock.release();
        state.wakeLock = null;
      }
    } catch {}
  }

  function handleUrlMotorParam() {
    const params = new URLSearchParams(window.location.search);
    const motor = params.get("motor");
    const token = params.get("token") || "";
    if (motor) {
      WTDB.saveSettings({ customUrl: motor, customToken: token, imageProvider: "custom" });
      history.replaceState({}, "", window.location.pathname);
      showToast("Kendi görsel motorun otomatik bağlandı!");
    }
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function getSelectedSeries() {
    return state.series.find((s) => s.id === $("series-select").value) || state.series[0];
  }

  function renderCharacterBook() {
    const ser = getSelectedSeries();
    const chars = ser?.characters || {};
    const entries = Object.entries(chars);
    $("charbook-count").textContent = entries.length;
    const list = $("charbook-list");
    if (!entries.length) {
      list.innerHTML = `<div class="muted small">Henüz kayıtlı karakter yok. Aşağıdan ekleyebilir veya senaryo ürettikçe otomatik dolmasını bekleyebilirsin.</div>`;
      return;
    }
    list.innerHTML = "";
    entries.forEach(([name, desc]) => {
      const row = document.createElement("div");
      row.className = "char-item";
      row.innerHTML = `
        <div class="small">
          <strong>${escapeHtml(name)}</strong>
          <div class="muted">${escapeHtml(desc)}</div>
        </div>
        <button class="btn btn-ghost btn-sm" type="button">Sil</button>
      `;
      row.querySelector("button").onclick = async () => {
        delete ser.characters[name];
        await WTDB.saveSeries(ser);
        renderCharacterBook();
      };
      list.appendChild(row);
    });
  }

  async function refreshSeriesSelect(selectedId = null) {
    state.series = await WTDB.getAllSeries();
    if (state.series.length === 0) {
      const def = await WTDB.saveSeries({
        id: "ser_" + Date.now(),
        name: "İlk Serim",
        style: "webtoon",
        characters: {},
        lastSummary: ""
      });
      state.series = [def];
    }
    const sel = $("series-select");
    sel.innerHTML = state.series
      .map((s) => `<option value="${s.id}">${escapeHtml(s.name)}</option>`)
      .join("");
    if (selectedId) sel.value = selectedId;
    renderCharacterBook();
  }

  function normalizeBubbleCoords(d) {
    if (typeof d.x === "number" && typeof d.y === "number") return { x: d.x, y: d.y };
    const map = {
      "top-left": { x: 5, y: 5 },
      "top-right": { x: 35, y: 5 },
      "center": { x: 20, y: 42 },
      "bottom-left": { x: 5, y: 74 },
      "bottom-right": { x: 35, y: 74 }
    };
    const fallback = map[d.pos] || { x: 6, y: 6 };
    d.x = fallback.x;
    d.y = fallback.y;
    return fallback;
  }

  async function createDemoPanelBlob(title, subtitle, c1, c2, height = 960) {
    const canvas = document.createElement("canvas");
    canvas.width = 768;
    canvas.height = height;
    const ctx = canvas.getContext("2d");

    const grad = ctx.createLinearGradient(0, 0, 768, height);
    grad.addColorStop(0, c1);
    grad.addColorStop(1, c2);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 768, height);

    ctx.fillStyle = "rgba(255,255,255,0.06)";
    ctx.beginPath();
    ctx.arc(580, 220, 220, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "rgba(0,0,0,0.32)";
    ctx.fillRect(0, height - 220, 768, 220);

    ctx.fillStyle = "#ffffff";
    ctx.font = "800 38px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(title, 384, height / 2 - 12);

    ctx.fillStyle = "rgba(255,255,255,0.78)";
    ctx.font = "600 24px sans-serif";
    ctx.fillText(subtitle, 384, height / 2 + 34);

    return new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
  }

  async function loadSampleDemoEpisode() {
    showToast("Örnek bölüm hazırlanıyor...");
    const seriesId = state.series[0]?.id || "ser_demo";
    const panels = [
      {
        gorsel_prompt: "rainy neon train station at midnight, lone hero in dark coat",
        anlatici: "Gece yarısı, şehrin unutulmuş son durağı...",
        sfx: "ŞIRRR...",
        boyut: "normal",
        bosluk: "kisa",
        diyaloglar: [{ kim: "Kaan", metin: "Mektupta tam burayı yazmıştı. Kimse yok mu?", tip: "konusma", x: 6, y: 72 }],
        imageBlob: await createDemoPanelBlob("SAHNE 1", "Yağmurlu İstasyon", "#1e1b4b", "#0f172a")
      },
      {
        gorsel_prompt: "glowing golden eyes appearing in the dark tunnel",
        anlatici: "",
        sfx: "TAK!",
        boyut: "normal",
        bosluk: "gerilim",
        diyaloglar: [{ kim: "Kaan", metin: "Bu ses de neydi?!", tip: "dusunce", x: 42, y: 10 }],
        imageBlob: await createDemoPanelBlob("SAHNE 2", "Gölgelerdeki Parıltı", "#31102f", "#09090f")
      },
      {
        gorsel_prompt: "dramatic vertical reveal of a mysterious figure holding a blue blade",
        anlatici: "",
        sfx: "VUUUŞ!",
        boyut: "uzun",
        bosluk: "kisa",
        diyaloglar: [{ kim: "Gölge", metin: "GEÇ KALDIN KAAN!", tip: "bagirma", x: 8, y: 12 }],
        imageBlob: await createDemoPanelBlob("SAHNE 3", "Uzun Dikey Karşılaşma", "#4c1d95", "#be185d", 1152)
      },
      {
        gorsel_prompt: "close up hero smirking confidently under neon light",
        anlatici: "Ve hikâye asıl şimdi başlıyordu.",
        sfx: "",
        boyut: "normal",
        bosluk: "kisa",
        diyaloglar: [{ kim: "Kaan", metin: "Asıl şimdi tam vaktinde geldim.", tip: "konusma", x: 24, y: 74 }],
        imageBlob: await createDemoPanelBlob("SAHNE 4", "Bölüm Sonu", "#0f766e", "#1e1b4b")
      }
    ];

    const demoEp = {
      id: "ep_demo_" + Date.now(),
      seriesId,
      title: "Örnek: Yağmurlu İstasyon",
      style: "webtoon",
      characters: { Kaan: "black hair, dark trench coat" },
      summary: "Kaan gece yarısı gizemli bir figürle karşılaşır.",
      panels,
      status: "done",
      createdAt: Date.now()
    };
    await WTDB.saveEpisode(demoEp);
    $("welcome-demo-card")?.classList.add("hidden");
    await openEpisodeInReader(demoEp.id);
    showToast("İpucu: 'Düzenle'ye basıp balonları parmağınla sürükleyebilirsin!");
  }

  function renderScenarioCards() {
    const sc = state.draftScenario;
    if (!sc) return;
    $("scenario-section").classList.remove("hidden");
    const chars = Object.entries(sc.characters || {})
      .map(([k, v]) => `<strong>${escapeHtml(k)}:</strong> ${escapeHtml(v)}`)
      .join("<br>");
    $("character-summary-box").innerHTML = chars || "Karakter sözlüğü boş (serbest sahne).";

    const list = $("scenario-cards-list");
    list.innerHTML = "";
    sc.panels.forEach((p, idx) => {
      const card = document.createElement("div");
      card.className = "scenario-card";
      const firstDialogue = p.diyaloglar?.[0]?.metin || "";
      card.innerHTML = `
        <div class="scenario-card-head">
          <strong>Panel ${idx + 1}</strong>
          <div class="row-actions">
            <select class="card-size" style="width:auto;padding:5px 9px;font-size:0.78rem;">
              <option value="normal" ${p.boyut !== "uzun" ? "selected" : ""}>Normal</option>
              <option value="uzun" ${p.boyut === "uzun" ? "selected" : ""}>Uzun Dikey</option>
            </select>
            <button class="btn btn-ghost btn-sm card-del" type="button">Sil</button>
          </div>
        </div>
        <label class="field-label">Görsel Tarifi (İngilizce Prompt)</label>
        <textarea class="card-prompt" rows="2">${escapeHtml(p.gorsel_prompt)}</textarea>
        <label class="field-label">Diyalog</label>
        <input class="card-dialogue" type="text" value="${escapeHtml(firstDialogue)}" placeholder="Konuşma metni (isteğe bağlı)" />
        <label class="field-label">Anlatıcı / Ses Efekti (SFX)</label>
        <div class="grid-2">
          <input class="card-narrator" type="text" value="${escapeHtml(p.anlatici || "")}" placeholder="Anlatıcı kutusu" />
          <input class="card-sfx" type="text" value="${escapeHtml(p.sfx || "")}" placeholder="SFX (TAK!)" />
        </div>
      `;

      card.querySelector(".card-size").onchange = (e) => (p.boyut = e.target.value);
      card.querySelector(".card-prompt").oninput = (e) => (p.gorsel_prompt = e.target.value);
      card.querySelector(".card-narrator").oninput = (e) => (p.anlatici = e.target.value);
      card.querySelector(".card-sfx").oninput = (e) => (p.sfx = e.target.value);
      card.querySelector(".card-dialogue").oninput = (e) => {
        if (!p.diyaloglar || !p.diyaloglar.length) {
          p.diyaloglar = [{ kim: "Karakter", metin: e.target.value, tip: "konusma", x: 6, y: 8 }];
        } else {
          p.diyaloglar[0].metin = e.target.value;
        }
      };
      card.querySelector(".card-del").onclick = () => {
        sc.panels.splice(idx, 1);
        renderScenarioCards();
      };
      list.appendChild(card);
    });
  }

  async function drawEpisodeSequentially(episode) {
    const settings = WTDB.getSettings();
    const series = state.series.find((s) => s.id === episode.seriesId) || state.series[0];
    const progressBox = $("draw-progress-box");
    const statusText = $("draw-status-text");
    const percentText = $("draw-percent-text");
    const fill = $("draw-progress-fill");

    progressBox.classList.remove("hidden");
    $("btn-start-drawing").disabled = true;
    await acquireWakeLock();

    try {
      const total = episode.panels.length;
      for (let i = 0; i < total; i++) {
        const p = episode.panels[i];
        if (p.imageBlob instanceof Blob) continue;

        statusText.textContent = `Panel ${i + 1} / ${total} çiziliyor...`;
        percentText.textContent = `${Math.round((i / total) * 100)}%`;
        fill.style.width = `${Math.round((i / total) * 100)}%`;

        const blob = await WTAI.generatePanelImage(p, episode.characters, episode.style, settings);
        p.imageBlob = blob;
        await WTDB.saveEpisode(episode);
      }

      episode.status = "done";
      await WTDB.saveEpisode(episode);

      if (series) {
        series.characters = { ...(series.characters || {}), ...(episode.characters || {}) };
        if (episode.summary) series.lastSummary = episode.summary;
        await WTDB.saveSeries(series);
        renderCharacterBook();
      }

      fill.style.width = "100%";
      percentText.textContent = "100%";
      statusText.textContent = "Tamamlandı!";
      $("resume-banner").classList.add("hidden");
      showToast("Bölüm hazır!");
      await openEpisodeInReader(episode.id);
    } catch (err) {
      showToast(`Çizim durdu: ${err.message}. Kaldığın yerden devam edebilirsin.`);
      await checkIncompleteDraft();
    } finally {
      $("btn-start-drawing").disabled = false;
      await releaseWakeLock();
    }
  }

  async function openEpisodeInReader(episodeId) {
    const ep = await WTDB.getEpisode(episodeId);
    if (!ep) return;
    state.activeEpisodeId = ep.id;
    state.editMode = false;
    $("btn-toggle-edit").textContent = "Düzenle";
    $("edit-hint-bar").classList.add("hidden");
    $("reader-canvas-strip").classList.remove("edit-mode");
    $("reader-empty").classList.add("hidden");
    $("reader-title").textContent = ep.title || "İsimsiz Bölüm";
    renderReaderStrip(ep);
    switchView("reader");

    const savedScroll = Number(localStorage.getItem(`wt_scroll_${ep.id}`) || 0);
    setTimeout(() => window.scrollTo({ top: savedScroll, behavior: "instant" }), 60);
  }

  function attachBubbleDrag(el, wrap, ep, bubble, panelIdx, bubbleIdx) {
    let startX = 0, startY = 0, origLeft = 0, origTop = 0, moved = false;

    el.addEventListener("pointerdown", (e) => {
      if (!state.editMode) return;
      e.stopPropagation();
      el.setPointerCapture(e.pointerId);
      const wrapRect = wrap.getBoundingClientRect();
      const elRect = el.getBoundingClientRect();
      startX = e.clientX;
      startY = e.clientY;
      origLeft = elRect.left - wrapRect.left;
      origTop = elRect.top - wrapRect.top;
      moved = false;
      el.classList.add("dragging");
    });

    el.addEventListener("pointermove", (e) => {
      if (!el.classList.contains("dragging")) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      if (Math.abs(dx) > 4 || Math.abs(dy) > 4) moved = true;
      const wrapRect = wrap.getBoundingClientRect();
      const maxX = Math.max(10, wrapRect.width - el.offsetWidth - 6);
      const maxY = Math.max(10, wrapRect.height - el.offsetHeight - 6);
      const nx = Math.min(Math.max(4, origLeft + dx), maxX);
      const ny = Math.min(Math.max(4, origTop + dy), maxY);
      const pctX = Math.round((nx / wrapRect.width) * 1000) / 10;
      const pctY = Math.round((ny / wrapRect.height) * 1000) / 10;
      el.style.left = `${pctX}%`;
      el.style.top = `${pctY}%`;
      bubble.x = pctX;
      bubble.y = pctY;
    });

    el.addEventListener("pointerup", async (e) => {
      if (!el.classList.contains("dragging")) return;
      el.classList.remove("dragging");
      el.releasePointerCapture(e.pointerId);
      if (moved) {
        await WTDB.saveEpisode(ep);
      } else {
        openBubbleModal(panelIdx, bubbleIdx, bubble);
      }
    });
  }

  function renderReaderStrip(ep) {
    const strip = $("reader-canvas-strip");
    strip.innerHTML = "";

    (ep.panels || []).forEach((p, pIdx) => {
      const wrap = document.createElement("div");
      wrap.className = `panel-wrapper size-${p.boyut || "normal"} gap-${p.bosluk || "kisa"}`;

      if (p.anlatici) {
        const nar = document.createElement("div");
        nar.className = "narrator-box";
        nar.textContent = p.anlatici;
        wrap.appendChild(nar);
      }

      const img = document.createElement("img");
      if (p.imageBlob instanceof Blob) {
        const url = URL.createObjectURL(p.imageBlob);
        img.src = url;
        img.onload = () => URL.revokeObjectURL(url);
      }
      wrap.appendChild(img);

      if (p.sfx) {
        const sfx = document.createElement("div");
        sfx.className = "sfx-badge";
        sfx.textContent = p.sfx;
        wrap.appendChild(sfx);
      }

      // DÜZENLEME ARAÇ ÇUBUĞU (YENİDEN ÇİZ + GALERİDEN YÜKLE + BALON EKLE)
      const tools = document.createElement("div");
      tools.className = "panel-edit-tools";

      const addB = document.createElement("button");
      addB.className = "panel-tool-btn";
      addB.type = "button";
      addB.textContent = "+ Balon";
      addB.onclick = async (e) => {
        e.stopPropagation();
        p.diyaloglar = p.diyaloglar || [];
        p.diyaloglar.push({ kim: "Karakter", metin: "Yeni konuşma...", tip: "konusma", x: 14, y: 18 });
        await WTDB.saveEpisode(ep);
        renderReaderStrip(ep);
      };

      const galBtn = document.createElement("button");
      galBtn.className = "panel-tool-btn";
      galBtn.type = "button";
      galBtn.textContent = "Galeri";
      galBtn.onclick = (e) => {
        e.stopPropagation();
        state.galleryTargetPanelIdx = pIdx;
        $("panel-gallery-input").click();
      };

      const regen = document.createElement("button");
      regen.className = "panel-tool-btn";
      regen.type = "button";
      regen.textContent = "↻ Yenile";
      regen.onclick = async (e) => {
        e.stopPropagation();
        regen.disabled = true;
        regen.textContent = "...";
        try {
          const settings = WTDB.getSettings();
          p.imageBlob = await WTAI.generatePanelImage(p, ep.characters, ep.style, settings);
          await WTDB.saveEpisode(ep);
          renderReaderStrip(ep);
          showToast(`Panel ${pIdx + 1} yenilendi`);
        } catch (err) {
          showToast(err.message);
        } finally {
          regen.disabled = false;
        }
      };

      tools.append(addB, galBtn, regen);
      wrap.appendChild(tools);

      (p.diyaloglar || []).forEach((d, bIdx) => {
        if (!d.metin || !d.metin.trim()) return;
        const coords = normalizeBubbleCoords(d);
        const b = document.createElement("div");
        b.className = `bubble ${d.tip || "konusma"}`;
        b.style.left = `${coords.x}%`;
        b.style.top = `${coords.y}%`;
        b.textContent = d.metin;
        attachBubbleDrag(b, wrap, ep, d, pIdx, bIdx);
        wrap.appendChild(b);
      });

      strip.appendChild(wrap);
    });
  }

  function openBubbleModal(panelIdx, bubbleIdx, bubble) {
    state.modalTarget = { panelIdx, bubbleIdx };
    $("modal-bubble-text").value = bubble.metin || "";
    $("modal-bubble-type").value = bubble.tip || "konusma";
    $("bubble-modal").classList.remove("hidden");
  }

  async function renderLibrary() {
    const list = $("library-list");
    const allSeries = await WTDB.getAllSeries();
    const allEpisodes = await WTDB.getAllEpisodes();

    if (allEpisodes.length === 0) {
      list.innerHTML = `
        <div class="card empty-state">
          <h3>Kütüphanen Henüz Boş</h3>
          <p class="muted small">Oluşturduğun bölümler kapak görselleriyle burada listelenir.</p>
          <button id="btn-lib-demo" class="btn btn-primary btn-sm" type="button">Örnek Bölüm Ekle</button>
        </div>`;
      $("btn-lib-demo").onclick = loadSampleDemoEpisode;
      return;
    }

    list.innerHTML = "";
    allSeries.forEach((s) => {
      const eps = allEpisodes.filter((e) => e.seriesId === s.id);
      if (eps.length === 0) return;

      const card = document.createElement("div");
      card.className = "card";
      card.innerHTML = `
        <div class="row-between" style="margin-bottom:12px;">
          <div>
            <strong>${escapeHtml(s.name)}</strong>
            <div class="muted small">${eps.length} bölüm</div>
          </div>
          <button class="btn btn-ghost btn-sm del-series" type="button">Seriyi Sil</button>
        </div>
        <div class="ep-grid"></div>
      `;
      card.querySelector(".del-series").onclick = async () => {
        if (!confirm(`"${s.name}" serisi ve tüm bölümleri silinsin mi?`)) return;
        await WTDB.deleteSeries(s.id);
        await refreshSeriesSelect();
        await renderLibrary();
        showToast("Seri silindi.");
      };

      const grid = card.querySelector(".ep-grid");
      eps.forEach((ep) => {
        const cover = document.createElement("div");
        cover.className = "ep-cover-card";
        const firstBlob = ep.panels?.find((p) => p.imageBlob instanceof Blob)?.imageBlob;
        const img = document.createElement("img");
        if (firstBlob) {
          const url = URL.createObjectURL(firstBlob);
          img.src = url;
          img.onload = () => URL.revokeObjectURL(url);
        }
        cover.appendChild(img);

        const overlay = document.createElement("div");
        overlay.className = "ep-cover-overlay";
        overlay.innerHTML = `
          <div class="ep-cover-title">${escapeHtml(ep.title)}</div>
          <div class="ep-cover-meta">${ep.panels?.length || 0} kare • ${ep.status === "drawing" ? "Yarım" : "Hazır"}</div>
        `;
        cover.appendChild(overlay);

        const delBtn = document.createElement("button");
        delBtn.className = "ep-del-corner";
        delBtn.type = "button";
        delBtn.textContent = "Sil";
        delBtn.onclick = async (e) => {
          e.stopPropagation();
          if (!confirm(`"${ep.title}" silinsin mi?`)) return;
          localStorage.removeItem(`wt_scroll_${ep.id}`);
          await WTDB.deleteEpisode(ep.id);
          await renderLibrary();
          showToast("Bölüm silindi.");
        };
        cover.appendChild(delBtn);

        cover.onclick = () => openEpisodeInReader(ep.id);
        grid.appendChild(cover);
      });

      list.appendChild(card);
    });
  }

  async function checkIncompleteDraft() {
    const inc = await WTDB.findIncompleteEpisode();
    if (!inc) {
      $("resume-banner").classList.add("hidden");
      return;
    }
    const doneCount = (inc.panels || []).filter((p) => p.imageBlob instanceof Blob).length;
    $("resume-text").textContent = `${inc.title} (${doneCount}/${inc.panels.length} panel tamamlandı)`;
    $("resume-banner").classList.remove("hidden");
    $("btn-resume-draw").onclick = () => drawEpisodeSequentially(inc);
    $("btn-discard-draft").onclick = async () => {
      await WTDB.deleteEpisode(inc.id);
      $("resume-banner").classList.add("hidden");
      showToast("Yarım taslak silindi.");
    };
  }

  async function exportReaderAsLongPNG() {
    const ep = await WTDB.getEpisode(state.activeEpisodeId);
    if (!ep || !ep.panels?.length) return;
    showToast("Uzun PNG hazırlanıyor...");

    const loaded = [];
    let totalHeight = 0;
    const targetWidth = 768;

    for (const p of ep.panels) {
      if (!(p.imageBlob instanceof Blob)) continue;
      const img = await new Promise((resolve) => {
        const im = new Image();
        const url = URL.createObjectURL(p.imageBlob);
        im.onload = () => {
          URL.revokeObjectURL(url);
          resolve(im);
        };
        im.src = url;
      });
      const scaledH = Math.round((img.height / img.width) * targetWidth);
      loaded.push({ img, scaledH, panel: p });
      totalHeight += scaledH + (p.bosluk === "gerilim" ? 48 : 8);
    }

    const canvas = document.createElement("canvas");
    canvas.width = targetWidth;
    canvas.height = totalHeight;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, targetWidth, totalHeight);

    let y = 0;
    for (const item of loaded) {
      ctx.drawImage(item.img, 0, y, targetWidth, item.scaledH);
      for (const d of item.panel.diyaloglar || []) {
        if (!d.metin) continue;
        const coords = normalizeBubbleCoords(d);
        const bx = Math.min(targetWidth - 310, Math.max(14, (coords.x / 100) * targetWidth));
        const by = y + Math.min(item.scaledH - 76, Math.max(14, (coords.y / 100) * item.scaledH));
        ctx.fillStyle = d.tip === "bagirma" ? "#fef08a" : "#ffffff";
        ctx.strokeStyle = d.tip === "bagirma" ? "#dc2626" : "#111111";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.roundRect(bx, by, 296, 62, 16);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = "#111";
        ctx.font = "bold 20px sans-serif";
        ctx.fillText(d.metin.slice(0, 28), bx + 14, by + 38);
      }
      y += item.scaledH + (item.panel.bosluk === "gerilim" ? 48 : 8);
    }

    canvas.toBlob((blob) => {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `${(ep.title || "webtoon").replace(/\s+/g, "_")}.png`;
      a.click();
    }, "image/png");
  }

  function loadSettingsToUI() {
    const s = WTDB.getSettings();
    $("set-groq-key").value = s.groqKey || "";
    $("set-openrouter-key").value = s.openrouterKey || "";
    $("set-gemini-key").value = s.geminiKey || "";
    $("set-text-provider").value = s.textProvider || "groq";
    $("set-image-provider").value = s.imageProvider || "mock";
    $("set-custom-url").value = s.customUrl || "";
    $("set-cf-url").value = s.cfUrl || "";
    $("set-pollinations-key").value = s.pollinationsKey || "";
    updateEngineStatusPill();
  }

  function parseManualJSONText(rawText) {
    const cleaned = String(rawText || "").replace(/```json|```/g, "").trim();
    const parsed = JSON.parse(cleaned);
    if (!Array.isArray(parsed.panels)) throw new Error("panels dizisi bulunamadı");
    state.draftScenario = parsed;
    renderScenarioCards();
    showToast("JSON senaryo kartlarına dönüştürüldü!");
  }

  function bindEvents() {
    document.querySelectorAll(".nav-btn").forEach((btn) => {
      btn.onclick = () => switchView(btn.dataset.view);
    });

    $("engine-status-pill").onclick = () => switchView("settings");
    $("btn-load-demo").onclick = loadSampleDemoEpisode;
    $("btn-empty-demo").onclick = loadSampleDemoEpisode;
    $("series-select").onchange = renderCharacterBook;

    $("btn-toggle-charbook").onclick = () => $("charbook-panel").classList.toggle("hidden");
    $("btn-add-char").onclick = async () => {
      const name = $("char-new-name").value.trim();
      const desc = $("char-new-desc").value.trim();
      if (!name || !desc) return showToast("Karakter adı ve görünüşünü yaz.");
      const ser = getSelectedSeries();
      ser.characters = ser.characters || {};
      ser.characters[name] = desc;
      await WTDB.saveSeries(ser);
      $("char-new-name").value = "";
      $("char-new-desc").value = "";
      renderCharacterBook();
      showToast(`${name} karakter defterine eklendi.`);
    };

    window.addEventListener("scroll", () => {
      const bar = $("read-scroll-bar");
      if (bar.classList.contains("hidden")) return;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const pct = max > 0 ? Math.min(100, (window.scrollY / max) * 100) : 0;
      bar.style.width = `${pct}%`;
      if (state.activeEpisodeId) {
        localStorage.setItem(`wt_scroll_${state.activeEpisodeId}`, String(Math.round(window.scrollY)));
      }
    });

    document.querySelectorAll("#style-picker .style-card").forEach((card) => {
      card.onclick = () => {
        document.querySelectorAll("#style-picker .style-card").forEach((c) => c.classList.remove("active"));
        card.classList.add("active");
        $("style-select").value = card.dataset.style;
      };
    });

    $("panel-count").oninput = (e) => ($("panel-count-label").textContent = e.target.value);

    document.querySelectorAll("[data-story-mode]").forEach((btn) => {
      btn.onclick = () => {
        document.querySelectorAll("[data-story-mode]").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        const isAi = btn.dataset.storyMode === "ai";
        $("mode-ai-box").classList.toggle("hidden", !isAi);
        $("mode-manual-box").classList.toggle("hidden", isAi);
      };
    });

    $("btn-new-series").onclick = () => $("new-series-box").classList.toggle("hidden");
    $("btn-save-series").onclick = async () => {
      const name = $("new-series-name").value.trim();
      if (!name) return;
      const s = await WTDB.saveSeries({
        id: "ser_" + Date.now(),
        name,
        style: $("style-select").value,
        characters: {},
        lastSummary: ""
      });
      $("new-series-name").value = "";
      $("new-series-box").classList.add("hidden");
      await refreshSeriesSelect(s.id);
      showToast("Yeni seri eklendi.");
    };

    $("btn-split-story").onclick = async () => {
      const story = $("story-input").value.trim();
      if (!story) return showToast("Önce hikâye metni yaz.");
      const series = getSelectedSeries();
      const btn = $("btn-split-story");
      btn.disabled = true;
      btn.textContent = "Senaryo çıkarılıyor...";
      try {
        const res = await WTAI.splitStoryToPanels(
          story,
          {
            panelCount: Number($("panel-count").value),
            existingCharacters: series?.characters || {},
            lastSummary: series?.lastSummary || ""
          },
          WTDB.getSettings()
        );
        state.draftScenario = res;
        renderScenarioCards();
        showToast("Senaryo kartları hazır! Kontrol edip çizimi başlatabilirsin.");
      } catch (err) {
        showToast(err.message);
      } finally {
        btn.disabled = false;
        btn.textContent = "Senaryo Kartlarını Oluştur";
      }
    };

    $("btn-copy-prompt").onclick = async () => {
      const series = getSelectedSeries();
      const tpl = WTAI.buildManualPromptTemplate(
        $("story-input").value.trim(),
        Number($("panel-count").value),
        series?.characters || {},
        series?.lastSummary || ""
      );
      await navigator.clipboard.writeText(tpl);
      showToast("Şablon kopyalandı! Gemini Pro sohbetine yapıştır.");
    };

    $("btn-paste-clipboard").onclick = async () => {
      try {
        const clip = await navigator.clipboard.readText();
        $("manual-json-input").value = clip;
        parseManualJSONText(clip);
      } catch (err) {
        showToast("Pano okunamadı veya geçersiz JSON: " + err.message);
      }
    };

    $("btn-parse-manual").onclick = () => {
      try {
        parseManualJSONText($("manual-json-input").value);
      } catch (err) {
        showToast("Geçersiz JSON: " + err.message);
      }
    };

    $("btn-add-panel-card").onclick = () => {
      if (!state.draftScenario) return;
      state.draftScenario.panels.push({
        gorsel_prompt: "dramatic close up anime portrait",
        anlatici: "",
        sfx: "",
        boyut: "normal",
        bosluk: "kisa",
        diyaloglar: [{ kim: "Karakter", metin: "", tip: "konusma", x: 8, y: 8 }]
      });
      renderScenarioCards();
    };

    $("btn-start-drawing").onclick = async () => {
      if (!state.draftScenario?.panels?.length) return;
      const episode = {
        id: "ep_" + Date.now(),
        seriesId: $("series-select").value,
        title: $("episode-title").value.trim() || `Bölüm ${new Date().toLocaleDateString("tr-TR")}`,
        style: $("style-select").value,
        characters: state.draftScenario.characters || {},
        summary: state.draftScenario.summary || "",
        panels: state.draftScenario.panels,
        status: "drawing",
        createdAt: Date.now()
      };
      await WTDB.saveEpisode(episode);
      await drawEpisodeSequentially(episode);
    };

    $("btn-reader-back").onclick = () => switchView("library");
    $("btn-auto-scroll").onclick = toggleAutoScroll;
    $("btn-toggle-edit").onclick = () => {
      stopAutoScroll();
      state.editMode = !state.editMode;
      $("btn-toggle-edit").textContent = state.editMode ? "Kilitle" : "Düzenle";
      $("edit-hint-bar").classList.toggle("hidden", !state.editMode);
      $("reader-canvas-strip").classList.toggle("edit-mode", state.editMode);
      if (state.editMode) document.body.classList.remove("immersive");
    };
    $("reader-canvas-strip").onclick = () => {
      if (state.autoScrollId) return stopAutoScroll();
      if (!state.editMode) document.body.classList.toggle("immersive");
    };
    $("btn-export-png").onclick = exportReaderAsLongPNG;

    $("panel-gallery-input").onchange = async (e) => {
      const file = e.target.files?.[0];
      if (!file || state.galleryTargetPanelIdx === null) return;
      const ep = await WTDB.getEpisode(state.activeEpisodeId);
      if (!ep) return;
      ep.panels[state.galleryTargetPanelIdx].imageBlob = file;
      await WTDB.saveEpisode(ep);
      renderReaderStrip(ep);
      showToast("Galeriden seçilen görsel panele yerleştirildi.");
      e.target.value = "";
    };

    $("btn-modal-cancel").onclick = () => $("bubble-modal").classList.add("hidden");
    $("btn-modal-save").onclick = async () => {
      const ep = await WTDB.getEpisode(state.activeEpisodeId);
      const { panelIdx, bubbleIdx } = state.modalTarget;
      const b = ep.panels[panelIdx].diyaloglar[bubbleIdx];
      b.metin = $("modal-bubble-text").value;
      b.tip = $("modal-bubble-type").value;
      await WTDB.saveEpisode(ep);
      $("bubble-modal").classList.add("hidden");
      renderReaderStrip(ep);
    };
    $("btn-modal-delete-bubble").onclick = async () => {
      const ep = await WTDB.getEpisode(state.activeEpisodeId);
      const { panelIdx, bubbleIdx } = state.modalTarget;
      ep.panels[panelIdx].diyaloglar.splice(bubbleIdx, 1);
      await WTDB.saveEpisode(ep);
      $("bubble-modal").classList.add("hidden");
      renderReaderStrip(ep);
    };

    $("btn-save-settings").onclick = () => {
      WTDB.saveSettings({
        groqKey: $("set-groq-key").value.trim(),
        openrouterKey: $("set-openrouter-key").value.trim(),
        geminiKey: $("set-gemini-key").value.trim(),
        textProvider: $("set-text-provider").value,
        imageProvider: $("set-image-provider").value,
        customUrl: $("set-custom-url").value.trim(),
        cfUrl: $("set-cf-url").value.trim(),
        pollinationsKey: $("set-pollinations-key").value.trim()
      });
      updateEngineStatusPill();
      showToast("Ayarlar bu cihaza kaydedildi.");
    };

    $("btn-clear-keys").onclick = () => {
      if (!confirm("Kayıtlı tüm API anahtarları ve motor URL'leri silinsin mi?")) return;
      WTDB.clearKeysOnly();
      WTDB.saveSettings({ geminiKey: "" });
      loadSettingsToUI();
      showToast("API anahtarları temizlendi.");
    };

    $("btn-wipe-all").onclick = async () => {
      if (!confirm("DİKKAT: Tüm seriler, bölümler, görseller ve API anahtarları telefonundan kalıcı olarak silinecek. Emin misin?")) return;
      await WTDB.wipeEverything();
      loadSettingsToUI();
      await refreshSeriesSelect();
      $("library-list").innerHTML = "";
      $("reader-canvas-strip").innerHTML = "";
      $("reader-empty").classList.remove("hidden");
      $("resume-banner").classList.add("hidden");
      $("welcome-demo-card")?.classList.remove("hidden");
      showToast("Telefon hafızasındaki tüm veriler sıfırlandı.");
    };

    $("btn-export-backup").onclick = async () => {
      const json = await WTDB.exportAllJSON();
      const blob = new Blob([json], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `webtoon-yedek-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
    };

    $("input-import-backup").onchange = async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        await WTDB.importAllJSON(text);
        await refreshSeriesSelect();
        await renderLibrary();
        showToast("Yedek başarıyla geri yüklendi.");
      } catch (err) {
        showToast("Yedek yüklenemedi: " + err.message);
      }
      e.target.value = "";
    };
  }

  async function init() {
    handleUrlMotorParam();
    loadSettingsToUI();
    await refreshSeriesSelect();
    await checkIncompleteDraft();
    const eps = await WTDB.getAllEpisodes();
    if (eps.length > 0) $("welcome-demo-card")?.classList.add("hidden");
    bindEvents();
  }

  init();
})();

// YÖNETMEN ASİSTANI & TÜRKÇE SES ALGILAMA MODÜLÜ
(function () {
  const $ = (id) => document.getElementById(id);
  let activeRec = null;

  function appendAgentMessage(role, text, badgeText = "") {
    const box = $("agent-messages");
    const div = document.createElement("div");
    div.className = `agent-msg ${role}`;
    div.textContent = text;
    if (badgeText) {
      const b = document.createElement("div");
      b.className = "agent-action-badge";
      b.textContent = `✓ ${badgeText}`;
      div.appendChild(b);
    }
    box.appendChild(div);
    box.scrollTop = box.scrollHeight;
  }

  async function applyAgentAction(action) {
    if (!action || !action.type || action.type === "none") return "";
    const data = action.data || {};

    if (action.type === "set_story" && data.story) {
      $("story-input").value = data.story;
      return "Hikâye kutusu güncellendi";
    }

    if (action.type === "add_character" && data.name && data.desc) {
      const seriesList = await WTDB.getAllSeries();
      const selId = $("series-select").value;
      const ser = seriesList.find((s) => s.id === selId) || seriesList[0];
      if (ser) {
        ser.characters = ser.characters || {};
        ser.characters[data.name] = data.desc;
        await WTDB.saveSeries(ser);
        $("series-select").dispatchEvent(new Event("change"));
        return `${data.name} karakter defterine eklendi`;
      }
    }

    if (action.type === "create_scenario" && Array.isArray(data.panels)) {
      $("manual-json-input").value = JSON.stringify(data);
      $("btn-parse-manual").click();
      return `${data.panels.length} karelik yeni senaryo hazırlandı`;
    }

    if (action.type === "update_panel" && typeof data.index === "number" && data.panel) {
      const cards = document.querySelectorAll("#scenario-cards-list .scenario-card");
      const target = cards[data.index];
      if (target) {
        if (data.panel.gorsel_prompt) {
          const el = target.querySelector(".card-prompt");
          el.value = data.panel.gorsel_prompt;
          el.dispatchEvent(new Event("input"));
        }
        if (data.panel.diyaloglar?.[0]?.metin !== undefined) {
          const el = target.querySelector(".card-dialogue");
          el.value = data.panel.diyaloglar[0].metin;
          el.dispatchEvent(new Event("input"));
        }
        if (data.panel.anlatici !== undefined) {
          const el = target.querySelector(".card-narrator");
          el.value = data.panel.anlatici;
          el.dispatchEvent(new Event("input"));
        }
        if (data.panel.sfx !== undefined) {
          const el = target.querySelector(".card-sfx");
          el.value = data.panel.sfx;
          el.dispatchEvent(new Event("input"));
        }
        return `${data.index + 1}. kare güncellendi`;
      }
    }

    if (action.type === "update_all_panels" && Array.isArray(data.panels)) {
      const currentRaw = { characters: {}, summary: "", panels: data.panels };
      $("manual-json-input").value = JSON.stringify(currentRaw);
      $("btn-parse-manual").click();
      return `Tüm kareler (${data.panels.length}) güncellendi`;
    }

    return "";
  }

  function collectContext() {
    const cards = Array.from(document.querySelectorAll("#scenario-cards-list .scenario-card"));
    const panels = cards.map((c) => ({
      gorsel_prompt: c.querySelector(".card-prompt")?.value || "",
      anlatici: c.querySelector(".card-narrator")?.value || "",
      sfx: c.querySelector(".card-sfx")?.value || "",
      diyaloglar: [{ metin: c.querySelector(".card-dialogue")?.value || "" }]
    }));
    const sel = $("series-select");
    const seriesName = sel?.options?.[sel.selectedIndex]?.text || "İlk Serim";
    return {
      seriesName,
      storyText: $("story-input")?.value || "",
      panels
    };
  }

  async function sendAgentMessage(text) {
    const clean = (text || "").trim();
    if (!clean) return;
    $("agent-input").value = "";
    appendAgentMessage("user", clean);

    const sendBtn = $("btn-agent-send");
    sendBtn.disabled = true;
    sendBtn.textContent = "...";
    try {
      const ctx = collectContext();
      const seriesList = await WTDB.getAllSeries();
      const ser = seriesList.find((s) => s.id === $("series-select").value);
      ctx.characters = ser?.characters || {};

      const res = await WTAgent.ask(clean, ctx, WTDB.getSettings());
      const badge = await applyAgentAction(res.action);
      appendAgentMessage("bot", res.reply || "Tamamdır, hallettim!", badge);
    } catch (err) {
      appendAgentMessage("bot", err.message);
    } finally {
      sendBtn.disabled = false;
      sendBtn.textContent = "Gönder";
    }
  }

  function startVoiceInput(buttonEl, targetInputEl, autoSend = false) {
    if (activeRec) {
      activeRec.stop();
      return;
    }
    const baseText = targetInputEl.value ? targetInputEl.value + " " : "";
    const rec = WTAgent.createVoiceRecognizer({
      onStart: () => {
        activeRec = rec;
        buttonEl.classList.add("listening");
      },
      onResult: (transcript, isFinal) => {
        targetInputEl.value = autoSend ? transcript : baseText + transcript;
        if (isFinal && autoSend && transcript) {
          sendAgentMessage(transcript);
        }
      },
      onError: () => {
        buttonEl.classList.remove("listening");
        activeRec = null;
      },
      onEnd: () => {
        buttonEl.classList.remove("listening");
        activeRec = null;
      }
    });

    if (!rec) {
      alert("Bu tarayıcı sesli algılamayı desteklemiyor. Chrome veya Safari ile açmayı dene.");
      return;
    }
    rec.start();
  }

  $("agent-fab").onclick = () => $("agent-drawer").classList.remove("hidden");
  $("btn-close-agent").onclick = () => $("agent-drawer").classList.add("hidden");
  $("agent-drawer").onclick = (e) => {
    if (e.target.id === "agent-drawer") $("agent-drawer").classList.add("hidden");
  };

  $("btn-agent-send").onclick = () => sendAgentMessage($("agent-input").value);
  $("agent-input").addEventListener("keydown", (e) => {
    if (e.key === "Enter") sendAgentMessage($("agent-input").value);
  });

  document.querySelectorAll("[data-agent-cmd]").forEach((btn) => {
    btn.onclick = () => sendAgentMessage(btn.dataset.agentCmd);
  });

  $("btn-agent-mic").onclick = () => startVoiceInput($("btn-agent-mic"), $("agent-input"), true);
  $("btn-story-mic").onclick = () => startVoiceInput($("btn-story-mic"), $("story-input"), false);
})();

// KADIN ASİSTAN KİŞİLİK SEÇİCİ & SESLİ YANIT (TTS)
(function () {
  const $ = (id) => document.getElementById(id);
  let ttsEnabled = false;

  function applyPersonaUI(personaId, announce = false) {
    const p = WTAgent.getPersona(personaId);
    WTDB.saveSettings({ agentPersona: p.id });
    if ($("agent-fab-name")) $("agent-fab-name").textContent = p.name;
    if ($("agent-name-label")) $("agent-name-label").textContent = p.name;
    if ($("agent-role-label")) $("agent-role-label").textContent = p.title;
    if ($("agent-avatar")) {
      $("agent-avatar").textContent = p.badge;
      $("agent-avatar").style.background = p.gradient;
    }
    if ($("agent-fab")) $("agent-fab").style.background = p.gradient;

    document.querySelectorAll(".persona-pill").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.persona === p.id);
    });

    const box = $("agent-messages");
    if (box) {
      if (announce) {
        WTAgent.history = [];
        box.innerHTML = "";
      }
      if (box.children.length === 0 || announce) {
        const div = document.createElement("div");
        div.className = "agent-msg bot";
        div.textContent = p.greeting;
        box.appendChild(div);
      } else if (box.children.length === 1 && box.firstElementChild.classList.contains("bot")) {
        box.firstElementChild.textContent = p.greeting;
      }
    }
  }

  document.querySelectorAll(".persona-pill").forEach((btn) => {
    btn.onclick = () => applyPersonaUI(btn.dataset.persona, true);
  });

  const ttsBtn = $("btn-agent-tts");
  if (ttsBtn) {
    ttsBtn.onclick = () => {
      ttsEnabled = !ttsEnabled;
      ttsBtn.textContent = ttsEnabled ? "🔊" : "🔇";
      if (!ttsEnabled && "speechSynthesis" in window) window.speechSynthesis.cancel();
    };
  }

  const msgBox = $("agent-messages");
  if (msgBox) {
    const obs = new MutationObserver((muts) => {
      if (!ttsEnabled) return;
      for (const m of muts) {
        for (const node of m.addedNodes) {
          if (node.nodeType === 1 && node.classList.contains("bot")) {
            WTAgent.speakTurkish(node.childNodes[0]?.textContent || node.textContent);
          }
        }
      }
    });
    obs.observe(msgBox, { childList: true });
  }

  const saved = WTDB.getSettings().agentPersona || "mira";
  applyPersonaUI(saved, false);
})();
