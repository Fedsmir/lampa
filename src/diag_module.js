    /* ---- Диагностика (ass9) ----
     * Табличка поверх видео: что играет, что должно быть на экране и что с отрисовкой. Адресов и ключей в ней нет. */
    var diagEl = null, diagTimer = null, diagLog = [], diagWhy = "";
    function diagNote(msg) {
        msg = String(msg).replace(/(https?|blob):[^\s]+/gi, "<адрес>").replace(/(api_?key|token)=[^&\s]+/gi, "$1=*").slice(0, 90);
        if (/^t=/.test(msg)) return;
        diagLog.push(msg);
        if (diagLog.length > 6) diagLog.shift();
    }
    // Сколько точек холста libass закрашено (по уменьшенной копии), -1 = прочитать нельзя
    function diagInk() {
        try {
            var c = assInst && assInst._canvas, t = document.createElement("canvas"), x, d, n = 0;
            if (!c || !c.width) return -1;
            t.width = 160;
            t.height = 90;
            x = t.getContext("2d");
            x.drawImage(c, 0, 0, 160, 90);
            d = x.getImageData(0, 0, 160, 90).data;
            for (var i = 3; i < d.length; i += 4) if (d[i] > 20) n++;
            return n;
        } catch (e) {
            return -1;
        }
    }
    function diagText() {
        var v = video(), td = tracks[curTrack], t = curTime(), out = [], now = null, next = Infinity, n, miss = [], c;
        function plain(s) {
            return String(s || "").replace(/\{[^}]*\}/g, "").replace(/\\[Nnh]/g, " ").trim().slice(0, 50);
        }
        out.push("Плагин " + LIBASS_SUBS_VERSION + " · Lampa " + (window.Lampa && Lampa.Manifest && Lampa.Manifest.app_version || "?") + " · Chrome " + ((/Chrome\/(\d+)/.exec(navigator.userAgent) || [])[1] || "?"));
        if (!v) return out.concat("видео нет").join("\n");
        var src = v.src || v.currentSrc || "";
        out.push("Поток: " + (jf ? "Jellyfin, " + (/^blob:|m3u8/.test(src) ? jfCopied() ? "преобразуется только звук" : "преобразованный" : "исходный файл") : "не Jellyfin") + " · " + (/^blob:/.test(src) ? "hls.js" : /m3u8/.test(src) ? "HLS телевизора" : "файл") + " · видео " + v.videoWidth + "x" + v.videoHeight + " в " + v.offsetWidth + "x" + v.offsetHeight);
        out.push("Время: " + v.currentTime.toFixed(1) + " (плеер " + lastTime.toFixed(1) + ", берём " + t.toFixed(1) + ") из " + Math.round(v.duration || 0) + (v.paused ? " · пауза" : "") + (v.seeking ? " · перемотка" : "") + " · готовность " + v.readyState + " · видео на странице " + document.querySelectorAll("video").length);
        if (!td) out.push("Дорожка: не выбрана"); else {
            styleInfo(td, "");
            n = 0;
            for (c in td.__styles || {}) n++;
            out.push("Дорожка: " + (td.ext ? "внешняя" : "внутри файла") + " · " + (td.isAss ? "ASS" : "обычный текст") + " · реплик " + td.cues.length + ", для libass " + (td.raw || []).length + " · стилей " + n + " · кадр " + playRes(td).w + "x" + playRes(td).h);
            td.cues.forEach(function(q) {
                var a = q.time / 1e3, b = a + q.duration / 1e3;
                if (t >= a && t < b) now = now || q;
                if (a > t) next = Math.min(next, a - t);
            });
            out.push("Сейчас: " + (now ? "«" + plain(now.text) + "»" : "реплики нет" + (isFinite(next) ? ", следующая через " + next.toFixed(1) + " с" : "")));
        }
        out.push("libass: " + (assMode() === "off" ? "выключен в настройках" : assFailed ? "СБОЙ: " + diagWhy : !assTd ? "не запущен" : !assReady ? "запускается" : "работает") + " · отдано " + assFed + (assInst && assInst._canvas ? " · холст " + assInst._canvas.width + "x" + assInst._canvas.height + ", закрашено " + diagInk() : ""));
        for (c in assWanted) if (!attFonts.some(function(f) {
            return f.names.indexOf(c) >= 0;
        })) miss.push(c);
        out.push("Шрифты: в файле " + attFonts.length + ([ " (не загружались)", " (грузятся)", "", " (ОШИБКА)" ][attState] || "") + ", отдано " + attFonts.filter(function(f) {
            return f.sent;
        }).length + (miss.length ? " · нет: " + miss.slice(0, 5).join(", ") : ""));
        out.push("Затемнение: " + Math.round(dimLevel() * 100) + "% (" + (hdrKind || "формат неизвестен") + ") · упрощённый вывод: " + (subBox && subBox.textContent.trim() ? "«" + plain(subBox.textContent) + "»" : "пусто"));
        return out.concat("—", diagLog).join("\n");
    }
    function diagOff() {
        clearInterval(diagTimer);
        diagTimer = null;
        if (diagEl && diagEl.parentNode) diagEl.parentNode.removeChild(diagEl);
        diagEl = null;
    }
    function diagToggle() {
        if (diagEl) return diagOff();
        diagEl = document.createElement("div");
        diagEl.className = "libass-diag";
        diagEl.style.cssText = "position:fixed;top:2%;left:2%;z-index:2147483646;background:rgba(0,0,0,.8);color:#fff;font:" + Math.max(13, Math.round(window.innerHeight * .022)) + "px/1.45 monospace;padding:12px 16px;border-radius:8px;max-width:92%;white-space:pre-wrap;pointer-events:none";
        document.body.appendChild(diagEl);
        function draw() {
            if (!video()) return diagOff();
            try {
                diagEl.textContent = diagText();
            } catch (e) {
                diagEl.textContent = "ошибка диагностики: " + (e && e.message);
            }
        }
        draw();
        diagTimer = setInterval(draw, 500);
    }
