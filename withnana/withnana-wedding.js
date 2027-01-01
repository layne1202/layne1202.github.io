/* ==========================================================================
   With Nana (/withnana/) — Wedding Keepsake Suite (Z & N)
   1. Clean Frame Mode (纯净留影模式): 1-click zero-UI 4K screenshot frame
   2. 《我们的故事 · 婚礼剧场》: 5-Act Fullscreen Automated Love-Story Cinema
   3. 3x Retina Wedding Keepsake Poster Studio:
      - 《双城奔赴年鉴》 (Yearbook Monument Poster)
      - 《火漆情书典藏画幅》 (Artisan Cotton Stationery + Embossed Z & N Wax Seal)
      - 《双面明信片装裱图》 (Front Photo + Dual Handwritten Back-Notes Mat)
   ========================================================================== */

(function () {
  "use strict";

  const esc = (s) =>
    String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");

  function daysBetween(a, b) {
    if (!a || !b) return 0;
    const d1 = Date.parse(`${a}T00:00:00Z`);
    const d2 = Date.parse(`${b}T00:00:00Z`);
    if (!Number.isFinite(d1) || !Number.isFinite(d2)) return 0;
    return Math.round((d2 - d1) / 86400000);
  }

  function getBeijingToday() {
    return new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
  }

  function wrapCanvasText(ctx, text, x, y, maxW, lineH, maxLines = 14) {
    const paragraphs = String(text || "").split(/\r?\n/);
    let curY = y;
    let linesUsed = 0;
    for (const para of paragraphs) {
      if (!para.trim()) {
        curY += lineH * 0.65;
        continue;
      }
      let line = "";
      for (const ch of [...para]) {
        const test = line + ch;
        if (ctx.measureText(test).width > maxW && line) {
          ctx.fillText(line, x, curY);
          curY += lineH;
          linesUsed++;
          line = ch;
          if (linesUsed >= maxLines) return curY;
        } else {
          line = test;
        }
      }
      if (line) {
        ctx.fillText(line, x, curY);
        curY += lineH;
        linesUsed++;
        if (linesUsed >= maxLines) return curY;
      }
    }
    return curY;
  }

  function drawEmbossedWaxSeal(ctx, cx, cy, r, monogram = "Z & N", color = "#A94438") {
    ctx.save();
    // Soft drop shadow
    ctx.shadowColor = "rgba(48, 18, 12, 0.32)";
    ctx.shadowBlur = r * 0.45;
    ctx.shadowOffsetY = r * 0.14;

    // Organic slightly-wavy wax rim
    ctx.beginPath();
    for (let i = 0; i <= 36; i++) {
      const a = (i / 36) * Math.PI * 2;
      const wobble = 1 + Math.sin(a * 5) * 0.035 + Math.cos(a * 3) * 0.025;
      const px = cx + Math.cos(a) * r * wobble;
      const py = cy + Math.sin(a) * r * wobble;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    const grad = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.32, r * 0.1, cx, cy, r * 1.1);
    grad.addColorStop(0, "#D66E5E");
    grad.addColorStop(0.55, color);
    grad.addColorStop(1, "#6C261F");
    ctx.fillStyle = grad;
    ctx.fill();

    // Inner debossed ring
    ctx.shadowColor = "transparent";
    ctx.strokeStyle = "rgba(255, 226, 200, 0.48)";
    ctx.lineWidth = Math.max(1.5, r * 0.06);
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.72, 0, Math.PI * 2);
    ctx.stroke();

    // Embossed gold monogram
    ctx.fillStyle = "#FBE9CE";
    ctx.font = `600 ${Math.round(r * 0.48)}px "Cormorant Garamond", Georgia, serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(monogram, cx, cy + 1);
    ctx.restore();
  }

  function loadImg(src) {
    return new Promise((resolve) => {
      if (!src) { resolve(null); return; }
      const im = new Image();
      im.crossOrigin = "anonymous";
      im.onload = () => resolve(im);
      im.onerror = () => resolve(null);
      im.src = src;
    });
  }

  function drawCoverImg(ctx, img, x, y, w, h, radius = 0) {
    if (!img || !img.naturalWidth) return;
    ctx.save();
    if (radius > 0) {
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, radius);
      ctx.clip();
    }
    const dstRatio = w / h;
    const srcRatio = img.naturalWidth / img.naturalHeight;
    let sw = img.naturalWidth, sh = img.naturalHeight, sx = 0, sy = 0;
    if (srcRatio > dstRatio) {
      sw = sh * dstRatio;
      sx = (img.naturalWidth - sw) / 2;
    } else {
      sh = sw / dstRatio;
      sy = (img.naturalHeight - sh) / 2;
    }
    ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
    ctx.restore();
  }

  class WeddingKeepsakeSuite {
    constructor(host) {
      this.host = host;
      this.cleanFrame = false;
      this.storyTimer = 0;
      this.storySlides = [];
      this.storyIndex = 0;
      this.storyPlaying = true;
      this.posterRenderSeq = 0;
      this._bindGlobal();
    }

    _bindGlobal() {
      document.addEventListener("keydown", (ev) => {
        const tag = document.activeElement?.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
        if (ev.key === "Escape") {
          if (this.cleanFrame) this.setCleanFrame(false);
          const ov = document.getElementById("wn-story-cinema");
          if (ov && !ov.hidden) this.closeStoryCinema();
        }
      });
    }

    /* ==================== 1. CLEAN FRAME WEDDING SCREENSHOT MODE ==================== */
    setCleanFrame(on) {
      this.cleanFrame = Boolean(on);
      document.body.classList.toggle("is-clean-frame", this.cleanFrame);
      let bar = document.getElementById("wn-clean-frame-bar");
      if (this.cleanFrame) {
        if (!bar) {
          bar = document.createElement("div");
          bar.id = "wn-clean-frame-bar";
          bar.className = "wn-clean-frame-bar";
          bar.innerHTML = `
            <div class="wn-cf-signature">
              <span class="wn-cf-mono">Z &amp; N</span>
              <span class="wn-cf-line"></span>
              <span id="wn-cf-sub">ZHENGUO &amp; NANA · PRIVATE EDITION</span>
            </div>
            <button type="button" class="wn-cf-exit" id="wn-cf-exit-btn">退出留影</button>
          `;
          document.body.appendChild(bar);
          bar.querySelector("#wn-cf-exit-btn").addEventListener("click", () => this.setCleanFrame(false));
        }
        const st = this.host.getState();
        const sub = bar.querySelector("#wn-cf-sub");
        if (sub && st?.profile) {
          sub.textContent = `${st.profile.him?.name || "振国"} & ${st.profile.her?.name || "娜娜"} · ${st.profile.him?.city || "上海"} ⇄ ${st.profile.her?.city || "太原"}`;
        }
        bar.hidden = false;
        this.host.showToast?.("✦ 已进入婚礼纯净留影模式，随手截屏即成画报（点右下角退出）", 2600);
      } else if (bar) {
        bar.hidden = true;
      }
    }

    toggleCleanFrame() {
      this.setCleanFrame(!this.cleanFrame);
    }

    /* ==================== 2. 《我们的故事》 5-ACT WEDDING STORY CINEMA ==================== */
    openStoryCinema() {
      const st = this.host.getState();
      const p = st.profile || { him: { name: "振国", city: "上海" }, her: { name: "娜娜", city: "太原" }, distanceKm: 1089 };
      const today = getBeijingToday();
      const togetherDays = p.startDate ? Math.max(1, daysBetween(p.startDate, today) + 1) : null;
      const completed = (st.reunions || []).filter((r) => r.status !== "planned");
      const totalKm = completed.reduce((acc, r) => acc + (Number(r.distanceKm) || 0), 0);
      const photos = (st.photos || []).filter((ph) => !ph.isSealed);
      const starred = [...photos.filter((ph) => ph.isStarred), ...photos.filter((ph) => !ph.isStarred)].slice(0, 8);
      const litCities = new Set();
      (st.cottageV2?.footprints || []).filter((f) => f.status !== "want").forEach((f) => litCities.add(f.city));
      completed.forEach((r) => { if (r.city) litCities.add(r.city); if (r.toCity) litCities.add(r.toCity); });
      const letter = (st.letters || []).find((l) => !l.isLocked && (l.body || "").trim()) || null;

      const slides = [];
      // Act I: Overture
      slides.push({
        type: "overture",
        kicker: "OUR STORY · PRIVATE WEDDING EDITION",
        title: `${p.him.name} & ${p.her.name}`,
        subtitle: togetherDays
          ? `相爱第 ${togetherDays} 天 · 从 ${p.him.city} 到 ${p.her.city}`
          : `${p.him.city} ⇄ ${p.her.city} · 千里暖居`,
        meta: `跨越 ${completed.length} 次奔赴 · 累计 ${totalKm.toLocaleString()} 公里 · 点亮 ${Math.max(2, litCities.size)} 座城`
      });

      // Act II: Boarding Passes Milestone
      if (completed.length) {
        slides.push({
          type: "reunions",
          kicker: "ACT I · ACROSS THE MILES",
          title: `为了见你，我们跨越了 ${totalKm.toLocaleString()} 公里`,
          tickets: completed.slice(0, 4)
        });
      }

      // Act III: Curated Photos with Ken Burns + Dual Back-Notes
      for (const ph of starred) {
        slides.push({
          type: "photo",
          kicker: `${ph.takenDate || ""} ${ph.city ? `· ${ph.city}` : ""}`.trim() || "MOMENT",
          photo: ph
        });
      }

      // Act IV: Wax-Seal Letter Excerpt
      if (letter) {
        slides.push({
          type: "letter",
          kicker: "ACT III · SEALED IN WAX",
          title: letter.title || "致亲爱的你",
          body: String(letter.body || "").slice(0, 260),
          author: letter.author === "him" ? p.him.name : p.her.name
        });
      }

      // Act V: Finale
      slides.push({
        type: "finale",
        kicker: "FINALE · FOREVER BEGINS",
        title: "从两座城，走到一个家",
        subtitle: `${p.him.name} & ${p.her.name} · ${p.startDate ? `${p.startDate} — Forever` : "岁岁年年"}`
      });

      this.storySlides = slides;
      this.storyIndex = 0;
      this.storyPlaying = true;
      this._ensureCinemaDom();
      const ov = document.getElementById("wn-story-cinema");
      const playBtn = ov.querySelector("#wn-sc-play");
      if (playBtn) playBtn.textContent = "❚❚ 暂停";
      ov.hidden = false;
      document.body.style.overflow = "hidden";
      this.host.onOverlayToggle?.(true);
      this._renderStorySlide();
      this._restartStoryTimer();
    }

    _ensureCinemaDom() {
      if (document.getElementById("wn-story-cinema")) return;
      const el = document.createElement("div");
      el.id = "wn-story-cinema";
      el.className = "wn-story-cinema";
      el.hidden = true;
      el.innerHTML = `
        <div class="wn-sc-topbar">
          <div class="wn-sc-brand">
            <span class="wn-sc-mono">Z &amp; N</span>
            <span id="wn-sc-counter">1 / 1</span>
          </div>
          <div class="wn-sc-controls">
            <button type="button" class="wn-sc-btn" id="wn-sc-prev">←</button>
            <button type="button" class="wn-sc-btn" id="wn-sc-play">❚❚ 暂停</button>
            <button type="button" class="wn-sc-btn" id="wn-sc-next">→</button>
            <button type="button" class="wn-sc-btn is-close" id="wn-sc-close">退出</button>
          </div>
        </div>
        <div class="wn-sc-stage" id="wn-sc-stage"></div>
        <div class="wn-sc-progress"><div class="wn-sc-progress-fill" id="wn-sc-progress-fill"></div></div>
      `;
      document.body.appendChild(el);
      el.querySelector("#wn-sc-prev").addEventListener("click", () => this._stepStory(-1));
      el.querySelector("#wn-sc-next").addEventListener("click", () => this._stepStory(1));
      el.querySelector("#wn-sc-close").addEventListener("click", () => this.closeStoryCinema());
      el.querySelector("#wn-sc-play").addEventListener("click", () => {
        this.storyPlaying = !this.storyPlaying;
        el.querySelector("#wn-sc-play").textContent = this.storyPlaying ? "❚❚ 暂停" : "▶ 继续";
        this._restartStoryTimer();
      });
    }

    _renderStorySlide() {
      const s = this.storySlides[this.storyIndex];
      const stage = document.getElementById("wn-sc-stage");
      const cnt = document.getElementById("wn-sc-counter");
      const prog = document.getElementById("wn-sc-progress-fill");
      if (!s || !stage) return;
      if (cnt) cnt.textContent = `${this.storyIndex + 1} / ${this.storySlides.length}`;
      if (prog) prog.style.width = `${(((this.storyIndex + 1) / this.storySlides.length) * 100).toFixed(1)}%`;

      if (s.type === "overture" || s.type === "finale") {
        stage.innerHTML = `
          <div class="wn-sc-slate is-enter">
            <div class="wn-sc-crest">Z &amp; N</div>
            <p class="wn-sc-kicker">${esc(s.kicker)}</p>
            <h1 class="wn-sc-title">${esc(s.title)}</h1>
            <p class="wn-sc-sub">${esc(s.subtitle)}</p>
            ${s.meta ? `<div class="wn-sc-meta">${esc(s.meta)}</div>` : ""}
          </div>
        `;
      } else if (s.type === "reunions") {
        const cards = s.tickets
          .map(
            (r) => `
          <div class="wn-sc-ticket">
            <span class="wn-sc-t-route">${esc(r.fromCity || "上海")} ✈ ${esc(r.toCity || r.city || "太原")}</span>
            <strong>${esc(r.title || "奔赴相见")}</strong>
            <small>${esc(r.startDate || "")} · ${Number(r.distanceKm || 0).toLocaleString()} km</small>
          </div>`
          )
          .join("");
        stage.innerHTML = `
          <div class="wn-sc-slate is-enter">
            <p class="wn-sc-kicker">${esc(s.kicker)}</p>
            <h2 class="wn-sc-title is-md">${esc(s.title)}</h2>
            <div class="wn-sc-tickets">${cards}</div>
          </div>
        `;
      } else if (s.type === "photo") {
        const ph = s.photo;
        const note = ph.backNoteHim || ph.backNoteHer || ph.caption || "";
        const initSrc = ph.imageData || this.host.getPhotoThumbSrc?.(ph) || ph.thumbData || "";
        stage.innerHTML = `
          <div class="wn-sc-photo-wrap is-enter">
            <div class="wn-sc-photo-frame">
              <img class="wn-sc-photo-img" src="${esc(initSrc)}" alt="${esc(ph.caption || "回忆")}">
            </div>
            <div class="wn-sc-photo-cap">
              <span class="wn-sc-kicker">${esc(s.kicker)}</span>
              ${ph.caption ? `<h3>${esc(ph.caption)}</h3>` : ""}
              ${note && note !== ph.caption ? `<p>“${esc(note)}”</p>` : ""}
            </div>
          </div>
        `;
        if (!ph.imageData && ph.id && typeof this.host.fetchFullPhoto === "function") {
          const curIdx = this.storyIndex;
          this.host.fetchFullPhoto(ph.id).then((res) => {
            const fullSrc = typeof res === "string" ? res : res?.imageData || "";
            if (!fullSrc) return;
            const ov = document.getElementById("wn-story-cinema");
            if (!ov || ov.hidden || this.storyIndex !== curIdx) return;
            const imgEl = stage.querySelector(".wn-sc-photo-img");
            if (imgEl && imgEl.isConnected) imgEl.src = fullSrc;
          }).catch(() => {});
        }
      } else if (s.type === "letter") {
        stage.innerHTML = `
          <div class="wn-sc-letter is-enter">
            <div class="wn-sc-wax">Z &amp; N</div>
            <p class="wn-sc-kicker">${esc(s.kicker)}</p>
            <h2>${esc(s.title)}</h2>
            <blockquote>${esc(s.body)}${s.body.length >= 260 ? "…" : ""}</blockquote>
            <footer>—— ${esc(s.author)}</footer>
          </div>
        `;
      }
    }

    _stepStory(delta) {
      if (!this.storySlides.length) return;
      this.storyIndex = (this.storyIndex + delta + this.storySlides.length) % this.storySlides.length;
      this._renderStorySlide();
      this._restartStoryTimer();
    }

    _restartStoryTimer() {
      if (this.storyTimer) clearInterval(this.storyTimer);
      this.storyTimer = 0;
      if (this.storyPlaying) {
        this.storyTimer = setInterval(() => this._stepStory(1), 6200);
      }
    }

    closeStoryCinema() {
      if (this.storyTimer) clearInterval(this.storyTimer);
      this.storyTimer = 0;
      const ov = document.getElementById("wn-story-cinema");
      if (ov) ov.hidden = true;
      const anyModalOpen = [...document.querySelectorAll(".wn-modal, .kr-modal")].some((m) => !m.hidden);
      const cinemaOpen = !(document.getElementById("wn-cinema-overlay")?.hidden ?? true);
      if (!anyModalOpen && !cinemaOpen) document.body.style.overflow = "";
      this.host.onOverlayToggle?.(false);
    }

    /* ==================== 3. 3x RETINA WEDDING KEEPSAKE POSTER STUDIO ==================== */
    openKeepsakeStudio() {
      const st = this.host.getState();
      const photos = (st.photos || []).filter((ph) => !ph.isSealed);
      const letters = (st.letters || []).filter((l) => !l.isLocked);
      document.getElementById("wn-simple-title").textContent = "婚礼典藏馆 · Z & N";
      const body = document.getElementById("wn-simple-body");
      body.innerHTML = `
        <div class="wn-keepsake-studio">
          <div class="wn-ks-actions">
            <button type="button" class="wn-ks-card" id="wn-ks-clean-btn">
              <strong>纯净留影模式</strong>
              <small>隐藏全站按钮与导航，随手截出 4K 婚礼大屏图</small>
            </button>
            <button type="button" class="wn-ks-card is-gold" id="wn-ks-cinema-btn">
              <strong>《我们的故事》婚礼剧场</strong>
              <small>5 幕全屏电影式自动放映，暖场投屏即刻封神</small>
            </button>
          </div>
          <div class="wn-ks-divider"><span>导出 3x 超清典藏纪念海报（直存相册）</span></div>
          <div class="wn-ks-posters">
            <button type="button" class="wn-ghost-btn" id="wn-ks-export-yearbook">✦ 双城奔赴年鉴海报</button>
            <button type="button" class="wn-ghost-btn" id="wn-ks-export-letter" ${letters.length ? "" : "disabled"}>✦ 火漆情书典藏长图</button>
            <button type="button" class="wn-ghost-btn" id="wn-ks-export-postcard" ${photos.length ? "" : "disabled"}>✦ 双面明信片装裱图</button>
          </div>
          <div id="wn-ks-preview-wrap" class="wn-ks-preview-wrap" hidden>
            <canvas id="wn-ks-canvas" class="wn-ks-canvas"></canvas>
            <div class="wn-modal-foot">
              <button type="button" class="wn-btn-primary" id="wn-ks-download-btn">下载超清 PNG</button>
            </div>
          </div>
        </div>
      `;
      body.querySelector("#wn-ks-clean-btn").addEventListener("click", () => {
        this.host.closeModal?.("wn-simple-modal");
        this.setCleanFrame(true);
      });
      body.querySelector("#wn-ks-cinema-btn").addEventListener("click", () => {
        this.host.closeModal?.("wn-simple-modal");
        this.openStoryCinema();
      });
      body.querySelector("#wn-ks-export-yearbook").addEventListener("click", () => this.renderPoster("yearbook"));
      body.querySelector("#wn-ks-export-letter").addEventListener("click", () => this.renderPoster("letter"));
      body.querySelector("#wn-ks-export-postcard").addEventListener("click", () => this.renderPoster("postcard"));
      body.querySelector("#wn-ks-download-btn").addEventListener("click", () => {
        const cv = document.getElementById("wn-ks-canvas");
        if (!cv) return;
        const a = document.createElement("a");
        a.href = cv.toDataURL("image/png");
        a.download = `withnana-wedding-${cv.dataset.kind || "keepsake"}-${getBeijingToday()}.png`;
        a.click();
        this.host.showToast?.("✦ 超清婚礼典藏图已保存");
      });
      this.host.openModal?.("wn-simple-modal");
    }

    async _resolvePosterPhotoImg(ph) {
      if (!ph) return null;
      let src = ph.imageData || "";
      if (!src && ph.id && typeof this.host.fetchFullPhoto === "function") {
        try {
          const res = await this.host.fetchFullPhoto(ph.id);
          src = typeof res === "string" ? res : res?.imageData || "";
        } catch {}
      }
      if (!src) src = this.host.getPhotoThumbSrc?.(ph) || ph.thumbData || "";
      return loadImg(src);
    }

    async renderPoster(kind) {
      const seq = ++this.posterRenderSeq;
      const wrap = document.getElementById("wn-ks-preview-wrap");
      const cv = document.getElementById("wn-ks-canvas");
      if (!wrap || !cv) return;
      wrap.hidden = false;

      const st = this.host.getState();
      const p = st.profile || { him: { name: "振国", city: "上海" }, her: { name: "娜娜", city: "太原" }, distanceKm: 1089 };
      const today = getBeijingToday();
      const togetherDays = p.startDate ? Math.max(1, daysBetween(p.startDate, today) + 1) : 1;
      const completed = (st.reunions || []).filter((r) => r.status !== "planned");
      const totalKm = completed.reduce((acc, r) => acc + (Number(r.distanceKm) || 0), 0);
      const photos = (st.photos || []).filter((ph) => !ph.isSealed);
      const heroPhoto = photos.find((ph) => ph.isStarred) || photos[0] || null;

      let heroImg = null;
      if ((kind === "yearbook" || kind === "postcard") && heroPhoto) {
        heroImg = await this._resolvePosterPhotoImg(heroPhoto);
        if (seq !== this.posterRenderSeq) return;
      }

      if (seq !== this.posterRenderSeq) return;
      cv.dataset.kind = kind;

      const W = 1200;
      const H = 1680;
      cv.width = W;
      cv.height = H;
      const ctx = cv.getContext("2d");

      // Warm Ivory Handmade Cotton Paper Background
      const bg = ctx.createLinearGradient(0, 0, W, H);
      bg.addColorStop(0, "#FAF6EE");
      bg.addColorStop(0.5, "#F5EFE4");
      bg.addColorStop(1, "#EFE6D8");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      // Subtle double hairline museum border
      ctx.strokeStyle = "rgba(176, 134, 75, 0.36)";
      ctx.lineWidth = 2;
      ctx.strokeRect(48, 48, W - 96, H - 96);
      ctx.strokeStyle = "rgba(176, 134, 75, 0.18)";
      ctx.lineWidth = 1;
      ctx.strokeRect(62, 62, W - 124, H - 124);

      // Top Header
      ctx.fillStyle = "#9E7740";
      ctx.font = `500 22px "Cormorant Garamond", Georgia, serif`;
      ctx.textAlign = "center";
      ctx.fillText("PRIVATE EDITION · SHANGHAI ⇄ TAIYUAN", W / 2, 128);

      ctx.fillStyle = "#241A13";
      ctx.font = `600 62px "Noto Serif SC", Georgia, serif`;
      ctx.fillText(
        kind === "yearbook" ? `${p.him.name} & ${p.her.name}` : kind === "letter" ? "火 漆 情 书" : "双 城 记 忆",
        W / 2,
        214
      );

      if (kind === "yearbook") {
        // Hero Photo Framed in Acid-Free Museum Mat
        ctx.fillStyle = "#FFFDF9";
        ctx.shadowColor = "rgba(42, 26, 14, 0.14)";
        ctx.shadowBlur = 36;
        ctx.shadowOffsetY = 14;
        ctx.fillRect(140, 278, W - 280, 680);
        ctx.shadowColor = "transparent";
        if (heroImg) {
          drawCoverImg(ctx, heroImg, 174, 312, W - 348, 612, 4);
        } else {
          ctx.fillStyle = "#EDE4D6";
          ctx.fillRect(174, 312, W - 348, 612);
          ctx.fillStyle = "#9E7740";
          ctx.font = `500 32px "Noto Serif SC", serif`;
          ctx.fillText("千里暖居 · 岁岁年年", W / 2, 620);
        }

        // 3 Sculptural Monument Figures
        const stats = [
          { num: `${togetherDays}`, lbl: "相爱天数" },
          { num: `${completed.length}`, lbl: "跨城奔赴" },
          { num: `${totalKm.toLocaleString()}`, lbl: "奔赴公里" }
        ];
        stats.forEach((item, idx) => {
          const cx = 250 + idx * 350;
          ctx.fillStyle = "#241A13";
          ctx.font = `600 72px "Cormorant Garamond", Georgia, serif`;
          ctx.fillText(item.num, cx, 1110);
          ctx.fillStyle = "#7D6A58";
          ctx.font = `400 24px "Noto Serif SC", serif`;
          ctx.fillText(item.lbl, cx, 1156);
        });

        // Horizontal gold hairline + poetic line
        ctx.strokeStyle = "rgba(176, 134, 75, 0.4)";
        ctx.beginPath();
        ctx.moveTo(220, 1228);
        ctx.lineTo(W - 220, 1228);
        ctx.stroke();

        ctx.fillStyle = "#4A3A2D";
        ctx.font = `400 30px "Noto Serif SC", serif`;
        ctx.fillText("“从两座城，走到一个家。”", W / 2, 1308);
      } else if (kind === "letter") {
        const letter = (st.letters || []).find((l) => !l.isLocked && (l.body || "").trim()) || {
          title: "致最亲爱的你",
          body: "隔着一千多公里的晚风，每一程奔赴都是向你靠近的证明。",
          author: "him"
        };
        ctx.fillStyle = "#241A13";
        ctx.font = `600 42px "Noto Serif SC", serif`;
        ctx.fillText(letter.title || "一封信", W / 2, 330);

        // Subtle stationery ruled lines
        ctx.strokeStyle = "rgba(176, 134, 75, 0.16)";
        ctx.lineWidth = 1;
        for (let ly = 440; ly <= 1260; ly += 62) {
          ctx.beginPath();
          ctx.moveTo(150, ly);
          ctx.lineTo(W - 150, ly);
          ctx.stroke();
        }
        ctx.textAlign = "left";
        ctx.fillStyle = "#33261D";
        ctx.font = `400 30px "Noto Serif SC", serif`;
        wrapCanvasText(ctx, letter.body || "", 160, 428, W - 320, 62, 13);

        ctx.textAlign = "right";
        ctx.fillStyle = "#7D6A58";
        ctx.font = `500 28px "Noto Serif SC", serif`;
        const authorName = letter.author === "him" ? p.him.name : p.her.name;
        ctx.fillText(`—— ${authorName} 落笔`, W - 160, 1330);
        ctx.textAlign = "center";
      } else {
        // Dual-sided Postcard Mat Poster
        const ph = heroPhoto;
        ctx.fillStyle = "#FFFDF9";
        ctx.shadowColor = "rgba(42, 26, 14, 0.14)";
        ctx.shadowBlur = 32;
        ctx.fillRect(130, 270, W - 260, 620);
        ctx.shadowColor = "transparent";
        if (heroImg) {
          drawCoverImg(ctx, heroImg, 160, 300, W - 320, 560, 4);
        }
        // Back postcard box
        ctx.fillStyle = "#FFFDF9";
        ctx.fillRect(130, 940, W - 260, 420);
        ctx.strokeStyle = "rgba(176, 134, 75, 0.28)";
        ctx.strokeRect(130, 940, W - 260, 420);
        ctx.beginPath();
        ctx.moveTo(W / 2, 976);
        ctx.lineTo(W / 2, 1324);
        ctx.stroke();

        ctx.textAlign = "left";
        ctx.fillStyle = "#9E7740";
        ctx.font = `500 22px "Noto Serif SC", serif`;
        ctx.fillText(`${p.him.name} · 背面手记`, 170, 1002);
        ctx.fillText(`${p.her.name} · 背面手记`, W / 2 + 40, 1002);

        ctx.fillStyle = "#35281F";
        ctx.font = `400 26px "Noto Serif SC", serif`;
        wrapCanvasText(ctx, ph?.backNoteHim || ph?.caption || "这一帧很想永久珍藏。", 170, 1054, W / 2 - 210, 44, 6);
        wrapCanvasText(ctx, ph?.backNoteHer || "和你在一起的每一天都闪闪发光。", W / 2 + 40, 1054, W / 2 - 210, 44, 6);
        ctx.textAlign = "center";
      }

      // Embossed Z & N Wax Seal at bottom center
      drawEmbossedWaxSeal(ctx, W / 2, 1470, 56, "Z & N");
      ctx.fillStyle = "#8C7865";
      ctx.font = `500 20px "Cormorant Garamond", Georgia, serif`;
      ctx.fillText(`WITH NANA · ${today}`, W / 2, 1582);
    }
  }

  window.WithNanaWeddingSuite = WeddingKeepsakeSuite;
})();
