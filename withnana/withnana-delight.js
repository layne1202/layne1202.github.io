/* ==========================================================================
   With Nana (/withnana/) — Delight & Smart Linkage Engine (Zero Dependencies)
   1. Pure Client-Side JPEG EXIF Parser (DateTimeOriginal + GPS Lat/Lon in <1ms)
   2. Automatic "Together Now · 0 km" Mode Detector (Active Reunion / GPS <= 50km)
   3. Upcoming Anniversary / Birthday / 520-1000-Day Milestone & Petal Engine
   4. 15-Second iPhone Voice Whisper Recorder & Dynamic Island Audio Player
   5. iOS Safari Add-to-Home-Screen (PWA) 2-Step Native App Guide
   ========================================================================== */

(function () {
  "use strict";

  /* ==================== 1. PURE CLIENT-SIDE JPEG EXIF PARSER ==================== */
  function readExifString(view, offset, len) {
    let out = "";
    for (let i = 0; i < len && offset + i < view.byteLength; i++) {
      const ch = view.getUint8(offset + i);
      if (ch === 0) break;
      out += String.fromCharCode(ch);
    }
    return out.trim();
  }

  function readRational(view, offset, littleEndian) {
    if (offset + 8 > view.byteLength) return 0;
    const num = view.getUint32(offset, littleEndian);
    const den = view.getUint32(offset + 4, littleEndian);
    return den ? num / den : 0;
  }

  function readDms(view, offset, littleEndian) {
    const deg = readRational(view, offset, littleEndian);
    const min = readRational(view, offset + 8, littleEndian);
    const sec = readRational(view, offset + 16, littleEndian);
    return deg + min / 60 + sec / 3600;
  }

  async function parsePhotoExif(file) {
    const empty = { takenDate: "", lat: null, lon: null };
    if (!file || typeof file.slice !== "function") return empty;
    try {
      // Only read first 128 KB (EXIF APP1 always sits in the first few KB!)
      const buf = await file.slice(0, 131072).arrayBuffer();
      const view = new DataView(buf);
      if (view.byteLength < 12 || view.getUint16(0, false) !== 0xffd8) {
        // Non-JPEG fallback: use file.lastModified if reasonable
        if (file.lastModified && Number.isFinite(file.lastModified)) {
          const d = new Date(file.lastModified + 8 * 3600 * 1000).toISOString().slice(0, 10);
          return { takenDate: d, lat: null, lon: null };
        }
        return empty;
      }

      let offset = 2;
      let tiffStart = -1;
      while (offset + 4 < view.byteLength) {
        const marker = view.getUint16(offset, false);
        offset += 2;
        if (marker === 0xffe1) {
          if (readExifString(view, offset + 2, 4) === "Exif") {
            tiffStart = offset + 8;
            break;
          }
        }
        if ((marker & 0xff00) !== 0xff00) break;
        const size = view.getUint16(offset, false);
        if (size < 2) break;
        offset += size;
      }
      if (tiffStart < 0 || tiffStart + 8 > view.byteLength) return empty;

      const le = view.getUint16(tiffStart, false) === 0x4949;
      const firstIfd = tiffStart + view.getUint32(tiffStart + 4, le);
      let exifIfdOffset = -1;
      let gpsIfdOffset = -1;
      let rawDate = "";

      const scanIfd = (ifdPos, onTag) => {
        if (ifdPos < 0 || ifdPos + 2 > view.byteLength) return;
        const count = view.getUint16(ifdPos, le);
        for (let i = 0; i < count; i++) {
          const entry = ifdPos + 2 + i * 12;
          if (entry + 12 > view.byteLength) break;
          const tag = view.getUint16(entry, le);
          const type = view.getUint16(entry + 2, le);
          const num = view.getUint32(entry + 4, le);
          const valOff = entry + 8;
          onTag(tag, type, num, valOff);
        }
      };

      scanIfd(firstIfd, (tag, _t, num, valOff) => {
        if (tag === 0x8769) exifIfdOffset = tiffStart + view.getUint32(valOff, le);
        else if (tag === 0x8825) gpsIfdOffset = tiffStart + view.getUint32(valOff, le);
        else if (tag === 0x0132 && !rawDate) {
          const ptr = tiffStart + view.getUint32(valOff, le);
          rawDate = readExifString(view, ptr, Math.min(20, num));
        }
      });

      if (exifIfdOffset > 0) {
        scanIfd(exifIfdOffset, (tag, _t, num, valOff) => {
          if (tag === 0x9003 || (tag === 0x9004 && !rawDate)) {
            const ptr = tiffStart + view.getUint32(valOff, le);
            const str = readExifString(view, ptr, Math.min(20, num));
            if (/^\d{4}:\d{2}:\d{2}/.test(str)) rawDate = str;
          }
        });
      }

      let latRef = "N", lonRef = "E", lat = null, lon = null;
      if (gpsIfdOffset > 0) {
        scanIfd(gpsIfdOffset, (tag, _t, _n, valOff) => {
          if (tag === 0x0001) latRef = readExifString(view, valOff, 2) || "N";
          else if (tag === 0x0003) lonRef = readExifString(view, valOff, 2) || "E";
          else if (tag === 0x0002) {
            const ptr = tiffStart + view.getUint32(valOff, le);
            const v = readDms(view, ptr, le);
            if (Number.isFinite(v) && v > 0 && v <= 90) lat = v;
          } else if (tag === 0x0004) {
            const ptr = tiffStart + view.getUint32(valOff, le);
            const v = readDms(view, ptr, le);
            if (Number.isFinite(v) && v > 0 && v <= 180) lon = v;
          }
        });
      }

      if (lat !== null && latRef === "S") lat = -lat;
      if (lon !== null && lonRef === "W") lon = -lon;

      let takenDate = "";
      const dm = rawDate.match(/^(\d{4}):(\d{2}):(\d{2})/);
      if (dm) takenDate = `${dm[1]}-${dm[2]}-${dm[3]}`;
      return {
        takenDate,
        lat: lat !== null ? Math.round(lat * 10000) / 10000 : null,
        lon: lon !== null ? Math.round(lon * 10000) / 10000 : null
      };
    } catch {
      return empty;
    }
  }

  /* ==================== 2. TOGETHER-NOW (0 KM) DETECTOR ==================== */
  const TOGETHER_MANUAL_KEY = "withnana-together-manual-v1";

  function isManualTogetherOn() {
    try {
      const v = localStorage.getItem(TOGETHER_MANUAL_KEY);
      if (!v) return false;
      const obj = JSON.parse(v);
      return Boolean(obj?.active && Date.now() - (obj.ts || 0) < 72 * 3600 * 1000);
    } catch {
      return false;
    }
  }

  function setManualTogether(active, city = "") {
    try {
      if (!active) localStorage.removeItem(TOGETHER_MANUAL_KEY);
      else localStorage.setItem(TOGETHER_MANUAL_KEY, JSON.stringify({ active: true, city, ts: Date.now() }));
    } catch {}
  }

  function detectTogetherMode(state, today) {
    const reunions = Array.isArray(state?.reunions) ? state.reunions : [];
    const activeReu = reunions.find(
      (r) => r && r.startDate && r.startDate <= today && (r.endDate || r.startDate) >= today
    );
    if (activeReu) {
      return {
        active: true,
        source: "reunion",
        city: activeReu.city || activeReu.toCity || state?.profile?.her?.city || "同一座城",
        reunion: activeReu
      };
    }
    const dist = Number(state?.profile?.distanceKm);
    if (Number.isFinite(dist) && dist <= 50) {
      return {
        active: true,
        source: "gps",
        city: state?.profile?.him?.city || state?.profile?.her?.city || "同一座城",
        reunion: null
      };
    }
    if (isManualTogetherOn()) {
      return {
        active: true,
        source: "manual",
        city: state?.viewer?.role === "him" ? (state?.profile?.him?.city || "彼此身边") : (state?.profile?.her?.city || "彼此身边"),
        reunion: null
      };
    }
    return { active: false, source: "", city: "", reunion: null };
  }

  /* ==================== 3. MILESTONE COUNTDOWN & CELEBRATION PETALS ==================== */
  function daysBetween(a, b) {
    if (!a || !b) return null;
    const t1 = Date.parse(`${a}T00:00:00Z`);
    const t2 = Date.parse(`${b}T00:00:00Z`);
    if (!Number.isFinite(t1) || !Number.isFinite(t2)) return null;
    return Math.round((t2 - t1) / 86400000);
  }

  function computeUpcomingMilestones(profile, today) {
    if (!profile || !today) return [];
    const hits = [];
    const curYear = Number(today.slice(0, 4));

    const checkAnnual = (title, mmdd, icon = "✦") => {
      if (!/^\d{2}-\d{2}$/.test(mmdd)) return;
      let target = `${curYear}-${mmdd}`;
      let left = daysBetween(today, target);
      if (left !== null && left < 0) {
        target = `${curYear + 1}-${mmdd}`;
        left = daysBetween(today, target);
      }
      if (left !== null && left >= 0 && left <= 7) {
        hits.push({ title, daysLeft: left, isToday: left === 0, icon, target });
      }
    };

    // 1. Love Anniversary & Special Day Milestones (100, 200, 365, 520, 1000, 1314...)
    if (profile.startDate && /^\d{4}-\d{2}-\d{2}$/.test(profile.startDate)) {
      const startYear = Number(profile.startDate.slice(0, 4));
      const years = Math.max(1, curYear - startYear + (today.slice(5) > profile.startDate.slice(5) ? 1 : 0));
      checkAnnual(`相爱 ${years} 周年纪念日`, profile.startDate.slice(5), "💍");

      const togetherDays = (daysBetween(profile.startDate, today) || 0) + 1;
      const specialDays = [100, 200, 300, 365, 500, 520, 600, 730, 888, 999, 1000, 1095, 1314, 1500, 2000];
      for (const sd of specialDays) {
        const left = sd - togetherDays;
        if (left >= 0 && left <= 7) {
          hits.push({
            title: `在一起第 ${sd} 天`,
            daysLeft: left,
            isToday: left === 0,
            icon: "✦",
            target: `day-${sd}`
          });
        }
      }
    }

    // 2. Custom Milestones (Birthdays, Engagements, etc.)
    const list = Array.isArray(profile.milestones) ? profile.milestones : [];
    for (const m of list) {
      if (!m?.title || !m?.date) continue;
      const icon = /生|诞/.test(m.title) ? "🎂" : "✦";
      if (m.repeatYearly) {
        checkAnnual(m.title, m.date.slice(5), icon);
      } else {
        const left = daysBetween(today, m.date);
        if (left !== null && left >= 0 && left <= 7) {
          hits.push({ title: m.title, daysLeft: left, isToday: left === 0, icon, target: m.date });
        }
      }
    }

    return hits.sort((a, b) => a.daysLeft - b.daysLeft).slice(0, 2);
  }

  let petalsPlayedToday = "";
  function triggerCelebrationPetals(todayKey = "") {
    if (todayKey && petalsPlayedToday === todayKey) return;
    if (todayKey) petalsPlayedToday = todayKey;
    const layer = document.createElement("div");
    layer.className = "wn-petal-shower";
    layer.setAttribute("aria-hidden", "true");
    const icons = ["🌸", "✦", "✨", "💮", "🥂"];
    for (let i = 0; i < 20; i++) {
      const sp = document.createElement("span");
      sp.className = "wn-petal-item";
      sp.textContent = icons[i % icons.length];
      sp.style.left = `${(Math.random() * 94 + 3).toFixed(1)}%`;
      sp.style.animationDelay = `${(Math.random() * 1.4).toFixed(2)}s`;
      sp.style.animationDuration = `${(2.8 + Math.random() * 1.6).toFixed(2)}s`;
      sp.style.fontSize = `${(0.85 + Math.random() * 0.65).toFixed(2)}rem`;
      layer.appendChild(sp);
    }
    document.body.appendChild(layer);
    setTimeout(() => layer.remove(), 4800);
  }

  /* ==================== 4. 15s VOICE WHISPER RECORDER & PLAYER ==================== */
  let activeAudioEl = null;
  let activeAudioBtn = null;

  function playSignalAudio(audioData, btnEl) {
    if (!audioData) return;
    if (activeAudioEl && activeAudioBtn === btnEl && !activeAudioEl.paused) {
      activeAudioEl.pause();
      activeAudioEl.currentTime = 0;
      if (btnEl) btnEl.classList.remove("is-playing");
      activeAudioEl = null;
      activeAudioBtn = null;
      return;
    }
    if (activeAudioEl) {
      try { activeAudioEl.pause(); } catch {}
      activeAudioBtn?.classList.remove("is-playing");
    }
    const audio = new Audio(audioData);
    activeAudioEl = audio;
    activeAudioBtn = btnEl;
    btnEl?.classList.add("is-playing");
    const reset = () => {
      btnEl?.classList.remove("is-playing");
      if (activeAudioEl === audio) {
        activeAudioEl = null;
        activeAudioBtn = null;
      }
    };
    audio.addEventListener("ended", reset);
    audio.addEventListener("error", reset);
    audio.play().catch(reset);
  }

  function openVoiceRecorderModal({ onSend, openModal, closeModal, showToast }) {
    const titleEl = document.getElementById("wn-simple-title");
    const bodyEl = document.getElementById("wn-simple-body");
    if (!titleEl || !bodyEl) return;

    const supported = typeof navigator !== "undefined" && Boolean(navigator.mediaDevices?.getUserMedia) && typeof MediaRecorder !== "undefined";
    titleEl.textContent = "录一条语音悄悄话（≤ 15 秒）";
    if (!supported) {
      bodyEl.innerHTML = `<div class="wn-empty"><p>当前浏览器不支持麦克风录音，请在 iPhone Safari 打开使用。</p></div>`;
      openModal("wn-simple-modal");
      return;
    }

    let recorder = null;
    let stream = null;
    let chunks = [];
    let timer = 0;
    let sec = 0;
    let recordedDataUrl = "";
    let recordedSec = 0;

    bodyEl.innerHTML = `
      <div class="wn-voice-rec-box">
        <div class="wn-vr-timer" id="wn-vr-timer">00:00 / 00:15</div>
        <button type="button" class="wn-vr-circle" id="wn-vr-btn">🎙 开始录音</button>
        <p class="wn-vr-hint" id="wn-vr-hint">点一下开始，说句晚安或想你啦</p>
        <div id="wn-vr-preview" class="wn-vr-preview" hidden>
          <audio id="wn-vr-audio" controls playsinline style="width:100%;height:38px;"></audio>
          <div class="wn-modal-foot" style="width:100%;">
            <button type="button" class="wn-ghost-btn" id="wn-vr-retry">重录</button>
            <button type="button" class="wn-btn-primary" id="wn-vr-send">发送给 TA ✦</button>
          </div>
        </div>
      </div>
    `;

    const timerEl = bodyEl.querySelector("#wn-vr-timer");
    const recBtn = bodyEl.querySelector("#wn-vr-btn");
    const hintEl = bodyEl.querySelector("#wn-vr-hint");
    const previewEl = bodyEl.querySelector("#wn-vr-preview");
    const audioEl = bodyEl.querySelector("#wn-vr-audio");
    const retryBtn = bodyEl.querySelector("#wn-vr-retry");
    const sendBtn = bodyEl.querySelector("#wn-vr-send");

    const stopStream = () => {
      if (timer) { clearInterval(timer); timer = 0; }
      if (stream) {
        stream.getTracks().forEach((t) => { try { t.stop(); } catch {} });
        stream = null;
      }
    };

    const stopRec = () => {
      if (recorder && recorder.state === "recording") {
        try { recorder.stop(); } catch {}
      }
      stopStream();
    };

    recBtn.addEventListener("click", async () => {
      if (recorder && recorder.state === "recording") {
        stopRec();
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      } catch {
        showToast?.("请允许浏览器访问麦克风权限后再试");
        return;
      }
      chunks = [];
      sec = 0;
      recordedDataUrl = "";
      previewEl.hidden = true;

      // Pick iOS Safari friendly MP4/AAC or Chrome WebM/Opus at compact voice bitrate (24kbps)
      const candidates = ["audio/mp4", "audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus"];
      const mimeType = candidates.find((m) => {
        try { return MediaRecorder.isTypeSupported(m); } catch { return false; }
      }) || "";
      try {
        recorder = mimeType
          ? new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 24000 })
          : new MediaRecorder(stream);
      } catch {
        recorder = new MediaRecorder(stream);
      }

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };
      recorder.onstop = () => {
        stopStream();
        recBtn.classList.remove("is-recording");
        recBtn.textContent = "🎙 开始录音";
        const blob = new Blob(chunks, { type: recorder.mimeType || mimeType || "audio/mp4" });
        if (blob.size < 400) {
          hintEl.textContent = "录音时间太短啦，再试一次吧";
          return;
        }
        recordedSec = Math.max(1, Math.min(15, sec || 1));
        const reader = new FileReader();
        reader.onload = () => {
          recordedDataUrl = String(reader.result || "");
          audioEl.src = recordedDataUrl;
          previewEl.hidden = false;
          hintEl.textContent = `已录好 ${recordedSec} 秒，试听满意后点发送`;
        };
        reader.readAsDataURL(blob);
      };

      recorder.start();
      recBtn.classList.add("is-recording");
      recBtn.textContent = "⏹ 点此停止";
      hintEl.textContent = "正在录音… 最多 15 秒";
      timerEl.textContent = "00:00 / 00:15";
      timer = setInterval(() => {
        sec++;
        timerEl.textContent = `00:${String(sec).padStart(2, "0")} / 00:15`;
        if (sec >= 15) stopRec();
      }, 1000);
    });

    retryBtn.addEventListener("click", () => {
      recordedDataUrl = "";
      previewEl.hidden = true;
      timerEl.textContent = "00:00 / 00:15";
      hintEl.textContent = "点一下重新录制";
    });

    sendBtn.addEventListener("click", async () => {
      if (!recordedDataUrl) return;
      sendBtn.disabled = true;
      sendBtn.textContent = "发送中…";
      await onSend?.(recordedDataUrl, recordedSec);
      closeModal("wn-simple-modal");
    });

    // Ensure mic releases if user closes modal mid-recording
    const modal = document.getElementById("wn-simple-modal");
    const cleanupObs = new MutationObserver(() => {
      if (modal?.hidden) {
        stopRec();
        cleanupObs.disconnect();
      }
    });
    if (modal) cleanupObs.observe(modal, { attributes: true, attributeFilter: ["hidden"] });

    openModal("wn-simple-modal");
  }

  /* ==================== 5. iOS PWA ADD-TO-HOME-SCREEN GUIDE ==================== */
  function openPwaInstallGuideModal({ openModal, closeModal }) {
    const titleEl = document.getElementById("wn-simple-title");
    const bodyEl = document.getElementById("wn-simple-body");
    if (!titleEl || !bodyEl) return;
    titleEl.textContent = "添加到 iPhone 桌面 · 像原生 App 一样使用";
    bodyEl.innerHTML = `
      <div class="wn-pwa-guide">
        <div class="wn-pwa-step">
          <span class="wn-pwa-num">1</span>
          <div>
            <strong>点 Safari 底部中央「分享」按钮 ⬆</strong>
            <small>如果当前在微信打开，先点右上角「···」选择在 Safari 中打开</small>
          </div>
        </div>
        <div class="wn-pwa-step">
          <span class="wn-pwa-num">2</span>
          <div>
            <strong>向上滑找到「添加到主屏幕」并点「添加」</strong>
            <small>以后从桌面图标点开，全屏无地址栏 + 面容 ID 秒进 + 30 天免登</small>
          </div>
        </div>
        <div class="wn-modal-foot">
          <button type="button" class="wn-btn-primary" id="wn-pwa-ok-btn">我知道啦 ✦</button>
        </div>
      </div>
    `;
    bodyEl.querySelector("#wn-pwa-ok-btn")?.addEventListener("click", () => closeModal("wn-simple-modal"));
    openModal("wn-simple-modal");
  }

  window.WithNanaDelight = Object.freeze({
    parsePhotoExif,
    detectTogetherMode,
    isManualTogetherOn,
    setManualTogether,
    computeUpcomingMilestones,
    triggerCelebrationPetals,
    playSignalAudio,
    openVoiceRecorderModal,
    openPwaInstallGuideModal
  });
})();
