    // ===== Затемнение субтитров в HDR =====
    var hdrKind = null, hdrFrom = "";
    var HDR_NAMES = {
        dv: "Dolby Vision",
        hdr10: "HDR10",
        hlg: "HLG",
        hdr: "HDR",
        sdr: "SDR"
    };
    function hdrOn() {
        return !!hdrKind && hdrKind !== "sdr";
    }
    // Множитель яркости цветов, 1 = не трогать
    function dimLevel() {
        if (!window.Lampa || !Lampa.Storage) return 1;
        var mode = Lampa.Storage.field("libass_dim"), k = parseInt(Lampa.Storage.field("libass_dim_level"), 10);
        if (mode === "off" || mode !== "always" && !hdrOn()) return 1;
        return k >= 10 && k <= 100 ? k / 100 : .6;
    }
    // SRT и упрощённый вид
    function dimBoxes() {
        var k = dimLevel(), f = k < 1 ? "brightness(" + k + ")" : "";
        [ subBox, subBox2 ].forEach(function(box) {
            if (box && box.__dim !== f) {
                box.style.filter = f;
                box.__dim = f;
            }
        });
    }
    function hdrNow() {
        return hdrKind ? " (сейчас " + HDR_NAMES[hdrKind] + ")" : "";
    }
    function hdrSet(kind, from) {
        if (!kind) return false;
        hdrKind = kind;
        hdrFrom = from;
        hud("video: " + HDR_NAMES[kind] + " (" + from + ")");
        return true;
    }
    function dimHex(h, k) {
        // [AA]BBGGRR: прозрачность не трогаем
        h = ("000000" + h).slice(-Math.max(6, Math.min(8, h.length)));
        var a = h.slice(0, -6), c = h.slice(-6), out = "";
        for (var i = 0; i < 6; i += 2) out += ("0" + Math.round(parseInt(c.substr(i, 2), 16) * k).toString(16)).slice(-2);
        return (a + out).toUpperCase();
    }
    function dimText(text, k) {
        return text.replace(/\{[^}]*\}/g, function(block) {
            return block.replace(/\\([1-4]?)c&H([0-9a-f]{1,8})&?/gi, function(all, n, h) {
                return "\\" + n + "c&H" + dimHex(h, k) + "&";
            });
        });
    }
    function dimHeader(head, k) {
        var fmt = null;
        return head.split("\n").map(function(line) {
            var m;
            if (/^\s*\[/.test(line)) fmt = null;
            if (m = /^Format:\s*(.*)$/i.exec(line)) fmt = m[1].split(",").map(function(x) {
                return x.trim().toLowerCase();
            });
            if (!fmt || !(m = /^(Style:\s*)(.*)$/i.exec(line))) return line;
            return m[1] + m[2].split(",").map(function(v, i) {
                if (!/colou?r$/.test(fmt[i] || "")) return v;
                var h = /^\s*&?H([0-9a-f]+)&?\s*$/i.exec(v), n = /^\s*(-?\d+)\s*$/.exec(v);
                if (h) return "&H" + dimHex(h[1], k);
                return n ? "&H" + dimHex((+n[1] >>> 0).toString(16), k) : v;
            }).join(",");
        }).join("\n");
    }
    // Заголовок MKV: Colour/TransferCharacteristics и описание Dolby Vision
    function hdrFromMkv(buf) {
        var res = null;
        function num(p, n) {
            for (var v = 0, i = 0; i < n; i++) v = v * 256 + buf[p + i];
            return v;
        }
        function each(p, end, fn) {
            end = Math.min(end, buf.length);
            while (p < end - 1) {
                var id = readVint(buf, p, true), sz = readVint(buf, p + id.len, false), s = p + id.len + sz.len;
                fn(id.val, s, sz.val);
                if (s + sz.val <= p) break;
                p = s + sz.val;
            }
        }
        try {
            var id = readVint(buf, 0, true), sz = readVint(buf, id.len, false), pos = id.len + sz.len + sz.val;
            id = readVint(buf, pos, true);
            sz = readVint(buf, pos + id.len, false);
            each(pos + id.len + sz.len, buf.length, function(id, s, n) {
                if (id !== 374648427) return;
                each(s, s + n, function(id, s, n) {
                    if (id !== 174 || res) return;
                    var type = 0, codec = "", trc = -1, dv = false;
                    each(s, s + n, function(id, s, n) {
                        if (id === 131) type = num(s, n);
                        if (id === 134) codec = utf8(buf.subarray(s, s + n));
                        if (id === 16868) each(s, s + n, function(id, s, n) {
                            // dvcC, dvvC, dvwC
                            if (id === 16871 && n === 4 && /^dv[cvw]C$/.test(box4(buf, s))) dv = true;
                        });
                        if (id === 224) each(s, s + n, function(id, s, n) {
                            if (id === 21936) each(s, s + n, function(id, s, n) {
                                if (id === 21946) trc = num(s, n);
                            });
                        });
                    });
                    if (type !== 1) return;
                    if (dv) res = "dv"; else if (trc === 16) res = "hdr10"; else if (trc === 18) res = "hlg"; else if (trc >= 0 && trc !== 2 || /AVC|MPEG[12]|VP8/.test(codec)) res = "sdr";
                });
            });
        } catch (e) {
            hud("hdr header err: " + e.message);
        }
        return res;
    }
    function hdrFromProbe(json) {
        var list = json && json.streams || [], v = null;
        for (var i = 0; i < list.length && !v; i++) if (list[i].codec_type === "video" && !(list[i].disposition && list[i].disposition.attached_pic)) v = list[i];
        if (!v) return null;
        if (/^(dvh1|dvhe|dva1|dvav)$/i.test(v.codec_tag_string || "") || (v.side_data_list || []).some(function(x) {
            return x && /dovi|dolby/i.test(x.side_data_type || "");
        })) return "dv";
        var t = String(v.color_transfer || "").toLowerCase();
        if (t === "smpte2084") return "hdr10";
        if (t === "arib-std-b67") return "hlg";
        if (t && !/^(unknown|unspecified|reserved)$/.test(t) || /^(yuvj?420p|nv12)$/.test(v.pix_fmt || "")) return "sdr";
        return null;
    }
    function hdrFromName(text) {
        try {
            text = decodeURIComponent(String(text || "").replace(/\+/g, " "));
        } catch (e) {}
        function has(re) {
            return new RegExp("(^|[^a-z0-9])(" + re + ")(?![a-z0-9])", "i").test(text);
        }
        if (has("dolby[ ._-]?vision|dovi|dv")) return "dv";
        if (has("hdr10(\\+|plus)?")) return "hdr10";
        if (has("hlg")) return "hlg";
        return has("hdr") ? "hdr" : has("sdr") ? "sdr" : null;
    }
    function hdrProbe(url) {
        var m = /^(https?:\/\/[^\/]+)\/.*[?&]link=([0-9a-f]{40})/i.exec(url), i = /[?&]index=(\d+)/.exec(url);
        if (!m || !i) return Promise.resolve(null);
        var auth = "", shared = window.__lampa_ffp__;
        try {
            if (Lampa.Storage.field("torrserver_auth")) auth = "Basic " + btoa(Lampa.Storage.get("torrserver_login", "") + ":" + Lampa.Storage.get("torrserver_password", ""));
        } catch (e) {}
        // Skip Intro и другие плагины уже могли запросить этот файл
        if (shared && typeof shared.get === "function") return shared.get(m[1], m[2], i[1], auth, 3e4).then(function(r) {
            return r && r.json;
        });
        return fetch(m[1] + "/ffp/" + m[2] + "/" + i[1], auth ? {
            headers: {
                Authorization: auth
            }
        } : {}).then(function(r) {
            return r.ok ? r.json() : null;
        });
    }
    function hdrDetect(buf, url) {
        var g = gen;
        // Jellyfin пережимает видео в H.264: на экране уже не HDR, каким бы ни был файл
        if (jf && jf.converted && !jfCopied()) return hdrSet("sdr", "jellyfin");
        if (buf && hdrSet(hdrFromMkv(buf), "mkv")) return;
        var names = [ url ];
        try {
            var d = Lampa.Player.playdata && Lampa.Player.playdata() || {};
            names.push(d.path, d.title);
        } catch (e) {}
        names.some(function(n) {
            return typeof n === "string" && hdrSet(hdrFromName(n), "name");
        });
        hdrProbe(url).then(function(json) {
            if (g === gen) hdrSet(hdrFromProbe(json), "ffprobe");
        }).catch(function(e) {
            hud("hdr ffprobe err: " + (e && e.message));
        });
    }
    // ===== Полное оформление ASS: libass (JASSUB) из комплекта Lampa =====
    // Дорожку извлекает этот плагин, рисует libass в воркере. Пока он не готов или
    // если не запустился - работает прежний упрощённый вывод.
    var ASS_FONTS_MAX = 64 * 1048576;
    var assInst = null, assReady = false, assTd = null, assVideo = null, assUsedMode = "";
    var assFailed = false, assToken = 0, assFed = 0, assStyles = {}, assWanted = {}, assWatch = 0;
    var assLibPromise = null, assLayoutSig = "", assUsedLook = "";
    var assClock = null;
    var attOffset = -1, attFonts = [], attState = 0;
    // Поля вокруг картинки: libass их умеет, но штатный воркер команду не пробрасывает
    var ASS_WORKER_EXT = "\n;self.assMargins=function(m){jassubObj&&jassubObj.setMargin&&jassubObj.setMargin(m.top,m.bottom,m.left,m.right)};";
    function assMode() {
        var m = window.Lampa && Lampa.Storage ? Lampa.Storage.field("libass_ass") : "";
        return m === "off" || m === "noblur" ? m : "full";
    }
    // Масштаб обычных реплик, 1 = как в файле
    function assScale() {
        var k = window.Lampa && Lampa.Storage ? parseInt(Lampa.Storage.field("libass_ass_size"), 10) : 100;
        return k >= 50 && k <= 300 ? k / 100 : 1;
    }
    // Отступ нижних реплик от края в процентах высоты кадра, -1 = как в файле
    function assBottom() {
        var v = window.Lampa && Lampa.Storage ? parseFloat(Lampa.Storage.field("libass_ass_vpos")) : NaN;
        return v >= 0 && v <= 40 ? v : -1;
    }
    // Можно ли репликам заходить на чёрные полосы
    function assOnBars() {
        return !(window.Lampa && Lampa.Storage && Lampa.Storage.field("libass_ass_bars") === "off");
    }
    // Картинка внутри области вывода, координаты относительно элемента video
    function assGeo(v) {
        var w = v.offsetWidth, h = v.offsetHeight, vw = v.videoWidth || 16, vh = v.videoHeight || 9;
        var k = Math.min(w / vw, h / vh), cw = Math.floor(vw * k), ch = Math.floor(vh * k);
        var g = {
            x: (w - cw) / 2,
            y: (h - ch) / 2,
            w: cw,
            h: ch
        };
        g.rx = g.x;
        g.ry = g.y;
        g.rw = cw;
        g.rh = ch;
        if (!assOnBars() || !cw || !ch) return g;
        var x0 = 0, y0 = 0, x1 = w, y1 = h, box = v.parentNode && v.parentNode.getBoundingClientRect ? v.parentNode.getBoundingClientRect() : null;
        if (box && box.width && box.height) {
            var r = v.getBoundingClientRect();
            x0 = Math.min(x0, box.left - r.left);
            y0 = Math.min(y0, box.top - r.top);
            x1 = Math.max(x1, box.right - r.left);
            y1 = Math.max(y1, box.bottom - r.top);
        }
        g.rx = Math.min(x0, g.x);
        g.ry = Math.min(y0, g.y);
        g.rw = Math.max(x1, g.x + cw) - g.rx;
        g.rh = Math.max(y1, g.y + ch) - g.ry;
        return g;
    }
    // Высота полос в единицах сценария
    function assBars(td, v) {
        var g = assGeo(v), k = g.h ? assPlayResY(td) / g.h : 0;
        return {
            top: Math.round((g.y - g.ry) * k),
            bottom: Math.round((g.ry + g.rh - g.y - g.h) * k),
            screen: Math.round(g.rh * k)
        };
    }
    function assLook(td, v) {
        var b = assBars(td, v);
        return [ assScale(), assBottom(), b.top, b.bottom, dimLevel() ].join("|");
    }
    function assLayout(v) {
        var g = assGeo(v), size = assInst._computeCanvasSize(g.rw, g.rh), k = g.rh ? size.height / g.rh : 0;
        assInst.resize();
        assInst.sendMessage("assMargins", {
            top: Math.round((g.y - g.ry) * k),
            bottom: Math.round((g.ry + g.rh - g.y - g.h) * k),
            left: Math.round((g.x - g.rx) * k),
            right: Math.round((g.rx + g.rw - g.x - g.w) * k)
        });
    }
    function assPlayResY(td) {
        var h = td.header || "", y = /^\s*PlayResY:\s*(\d+)/im.exec(h), x = /^\s*PlayResX:\s*(\d+)/im.exec(h);
        if (y && +y[1]) return +y[1];
        return x && +x[1] ? +x[1] === 1280 ? 1024 : Math.round(x[1] * 3 / 4) : 288;
    }
    function assAlign(td, c) {
        var m = /\{[^}]*\\an([1-9])/i.exec(c.text), st = styleInfo(td, c.style);
        return m ? +m[1] : st ? st.an : 2;
    }
    // Реплика - строка у верхнего или нижнего края без явной позиции, рисунков, маски и караоке
    function assIsDialogue(td, c) {
        var tags = (c.text.match(/\{[^}]*\}/g) || []).join("");
        if (/scroll|banner/i.test(c.effect || "")) return false;
        if (/\\(?:pos|move|org|i?clip|p[1-9]|k[fo]?\d|frz?-?[1-9]|fr[xy]-?[1-9])/i.test(tags)) return false;
        var an = assAlign(td, c);
        return an < 4 || an > 6;
    }
    function assResize(td, c, text, k) {
        var st = styleInfo(td, c.style) || {};
        var base = "\\fscx" + Math.round((st.sx || 100) * k) + "\\fscy" + Math.round((st.sy || 100) * k);
        return "{" + base + "}" + text.replace(/\{[^}]*\}/g, function(block) {
            return block.replace(/\\fsc([xy])([\d.]+)/gi, function(all, axis, v) {
                return "\\fsc" + axis + Math.round(v * k);
            }).replace(/\\r([^\\}]*)/g, function(all, style) {
                return "\\r" + style + base;
            });
        });
    }
    function assDirs() {
        var list = [], out = [];
        function add(u) {
            if (!u) return;
            try {
                u = new URL(String(u).replace(/\/+$/, "") + "/", document.baseURI).href;
            } catch (e) {
                return;
            }
            if (/^https?:/i.test(u) && out.indexOf(u) < 0) out.push(u);
        }
        try {
            list.push(Lampa.Storage.get("jassub_path", ""), Lampa.Storage.get("jassub_base", ""));
        } catch (e) {}
        list.push("./vender/jassub/");
        try {
            list.push(String(Lampa.Manifest.github_lampa || "").replace(/\/*$/, "/vender/jassub/"));
        } catch (e) {}
        list.push("https://yumata.github.io/lampa/vender/jassub/", "https://cdn.jsdelivr.net/npm/jassub@1.8.8/dist/");
        list.forEach(add);
        return out;
    }
    function assScript(url) {
        return new Promise(function(ok, bad) {
            var s = document.createElement("script");
            s.src = url;
            s.onload = ok;
            s.onerror = function() {
                bad(new Error("script"));
            };
            document.head.appendChild(s);
        });
    }
    function assTryDir(dir) {
        function cls() {
            var J = window.JASSUB;
            if (J && typeof J !== "function" && typeof J.default === "function") J = J.default;
            return typeof J === "function" ? J : null;
        }
        return fetch(dir + "jassub-worker.js").then(function(r) {
            if (!r.ok) throw new Error("worker " + r.status);
            return r.text();
        }).then(function(code) {
            if (code.indexOf("jassubObj") < 0) throw new Error("not a worker");
            return fetch(dir + "jassub-worker.wasm", {
                method: "HEAD"
            }).then(function(r) {
                if (!r.ok) throw new Error("wasm " + r.status);
                return cls() ? null : assScript(dir + "jassub.umd.js");
            }).then(function() {
                if (!cls()) throw new Error("no JASSUB");
                return {
                    J: cls(),
                    dir: dir,
                    worker: URL.createObjectURL(new Blob([ code, ASS_WORKER_EXT ], {
                        type: "application/javascript"
                    }))
                };
            });
        });
    }
    function assLib() {
        if (assLibPromise) return assLibPromise;
        var dirs = assDirs(), errs = [];
        function next(i) {
            if (i >= dirs.length) return Promise.reject(new Error(errs.join("; ")));
            return assTryDir(dirs[i]).catch(function(e) {
                errs.push(dirs[i] + " " + (e && e.message));
                return next(i + 1);
            });
        }
        assLibPromise = next(0);
        assLibPromise.catch(function() {
            assLibPromise = null;
        });
        return assLibPromise;
    }
    function assFail(why) {
        hud("libass FAIL: " + why);
        diagWhy = String(why);
        assStop();
        assFailed = true;
        if (window.Lampa && Lampa.Noty) Lampa.Noty.show("libass не запустился, субтитры показаны упрощённо");
    }
    function assStop() {
        assToken++;
        clearTimeout(assWatch);
        if (assInst) {
            var box = assInst._canvasParent;
            try {
                assInst.destroy();
            } catch (e) {}
            if (box && box.parentNode) box.parentNode.removeChild(box);
        }
        assInst = null;
        assReady = false;
        assTd = null;
        assVideo = null;
        assFed = 0;
        assWanted = {};
        assStyles = {};
        assLayoutSig = "";
        assClock = null;
        attFonts.forEach(function(f) {
            f.sent = false;
        });
    }
    function assHeader(td) {
        // Матрица цвета требует отдельного холста и мерцает при его замене - не используем
        var h = String(td.header || FALLBACK_HEADER).replace(/\u0000+$/, "").replace(/^YCbCr Matrix:.*$/gim, "");
        if (!/^\[Events\]/im.test(h)) h += "\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n";
        var dim = dimLevel();
        return (dim < 1 ? dimHeader(h, dim) : h) + "\n";
    }
    function assStart(td, v) {
        var my = ++assToken;
        assTd = td;
        assVideo = v;
        assUsedMode = assMode();
        assUsedLook = assLook(td, v);
        hud("libass start: track " + td.num);
        if (typeof WebAssembly !== "object" || typeof Worker === "undefined") return assFail("no wasm/worker");
        assWatch = setTimeout(function() {
            if (my === assToken && !assReady) assFail("timeout");
        }, 45e3);
        assLib().then(function(lib) {
            if (my !== assToken) return;
            hud("libass lib: " + lib.dir);
            var inst = new lib.J({
                video: v,
                subContent: assHeader(td),
                workerUrl: lib.worker,
                wasmUrl: lib.dir + "jassub-worker.wasm",
                legacyWasmUrl: lib.dir + "jassub-worker.wasm.js",
                modernWasmUrl: lib.dir + "jassub-worker-modern.wasm",
                availableFonts: {
                    "liberation sans": lib.dir + "default.woff2"
                },
                // requestVideoFrameCallback на ТВ с аппаратным видео ненадёжен: время задаём сами
                onDemandRender: false,
                useLocalFonts: false,
                targetFps: 24,
                libassMemoryLimit: 64
            });
            assInst = inst;
            inst._removeListeners();
            inst._verifyColorSpace = function() {};
            inst._getVideoPosition = function() {
                var g = assGeo(v);
                return {
                    width: g.rw,
                    height: g.rh,
                    x: g.rx,
                    y: g.ry
                };
            };
            inst.addEventListener("error", function(e) {
                if (my === assToken) assFail("worker: " + (e && e.error && e.error.message || e && e.message || "error"));
            });
            inst.addEventListener("ready", function() {
                if (my !== assToken) return;
                inst.getStyles(function(err, styles) {
                    if (my !== assToken) return;
                    if (err || !styles) return assFail("styles: " + (err && err.message));
                    for (var i = 0; i < styles.length; i++) assStyles[styles[i].Name] = i;
                    assReady = true;
                    clearTimeout(assWatch);
                    hud("libass READY, styles=" + styles.length);
                    assNeedHeaderFonts(td);
                    attLoad();
                });
            });
        }).catch(function(e) {
            if (my === assToken) assFail(e && e.message);
        });
    }
    function assStyleIndex(name) {
        name = String(name || "").trim().replace(/^\*+/, "");
        if (assStyles.hasOwnProperty(name)) return assStyles[name];
        return assStyles.hasOwnProperty("Default") ? assStyles.Default : 0;
    }
    function assInt(v) {
        v = parseInt(v, 10);
        return isNaN(v) ? 0 : v;
    }
    function assFeed(td) {
        var raw = td.raw || [], fed = false, scale = assScale(), bottom = assBottom(), dim = dimLevel();
        var bars = assBars(td, assVideo), onBars = bars.top > 0 || bars.bottom > 0;
        // Отступ реплики: выбранный или из файла, минус полоса (уходит в минус - значит, ниже картинки)
        function margin(c, an) {
            var st = styleInfo(td, c.style), own = assInt(c.marginV) || st && st.mv || 0, m = own;
            if (an < 4 && bottom >= 0) m = Math.round((onBars ? bars.screen : assPlayResY(td)) * bottom / 100);
            m -= an < 4 ? bars.bottom : bars.top;
            // 0 в событии значит "взять из стиля"
            return m || 1;
        }
        while (assFed < raw.length) {
            var c = raw[assFed++], text = c.text, m, re = /\\fn([^\\}]+)/g;
            if (assUsedMode === "noblur") text = text.replace(/\\(blur|be)[\d.]+/g, "");
            while (m = re.exec(text)) assNeedFont(m[1]);
            if (dim < 1) text = dimText(text, dim);
            var talk = (scale !== 1 || bottom >= 0 || onBars) && assIsDialogue(td, c), an = talk ? assAlign(td, c) : 0;
            // libass обрезает всё по картинке, пока маску не задать явно. Пробел перед clip нужен:
            // без него строка считается "позиционированной" и маска снова ограничивается картинкой
            if (talk && onBars) text = "{\\ clip(-20000,-20000,20000,20000)}" + text;
            if (talk && scale !== 1) text = assResize(td, c, text, scale);
            assInst.createEvent({
                Start: Math.round(c.time),
                Duration: Math.round(c.duration),
                ReadOrder: isNaN(c.readOrder) ? assFed : c.readOrder,
                Layer: assInt(c.layer),
                Style: assStyleIndex(c.style),
                Name: String(c.name || ""),
                MarginL: assInt(c.marginL),
                MarginR: assInt(c.marginR),
                MarginV: talk && (onBars || an < 4 && bottom >= 0) ? margin(c, an) : assInt(c.marginV),
                Effect: String(c.effect || ""),
                Text: text
            });
            fed = true;
        }
        return fed;
    }
    // Часы воркера: currentTime на ТВ обновляется ступеньками, поэтому берём верхнюю
    // границу последних замеров, иначе анимация дёргается
    function assSync(v, dirty) {
        var now = Date.now() / 1e3, ct = curTime() + ourCfg.shift, paused = !!(v.paused || v.seeking), k = assClock;
        if (!k) k = assClock = {
            paused: null,
            ct: -1,
            base: 0,
            at: 0,
            list: [],
            again: 0
        };
        if (paused) {
            if (dirty || k.paused !== true || Math.abs(ct - k.ct) > .01) k.again = 2;
            k.paused = true;
            k.ct = ct;
            if (k.again > 0) {
                k.again--;
                assInst.setCurrentTime(true, ct);
            }
            return;
        }
        if (k.paused !== false || Math.abs(ct - (k.base + now)) > .6) {
            k.list = [];
            k.at = 0;
        }
        k.paused = false;
        k.ct = ct;
        k.list.push(ct - now);
        if (k.list.length > 8) k.list.shift();
        var base = Math.max.apply(null, k.list);
        if (!k.at || Math.abs(base - k.base) > .04 || now - k.at > 1) {
            k.base = base;
            k.at = now;
            assInst.setCurrentTime(false, base + now);
        }
    }
    // true - текущую дорожку рисует libass
    function assTick() {
        var td = tracks[curTrack], v = video(), mode = assMode();
        if (assFailed && mode !== assUsedMode) assFailed = false;
        if (!td || !td.isAss || !v || mode === "off" || assFailed) {
            if (assTd) assStop();
            if (mode === "off") assUsedMode = "off";
            return false;
        }
        if (assTd !== td || assVideo !== v || assUsedMode !== mode) {
            assStop();
            assStart(td, v);
        }
        if (!assReady) return false;
        var sig = [ v.videoWidth, v.videoHeight, v.offsetWidth, v.offsetHeight, v.offsetLeft, v.offsetTop, JSON.stringify(assGeo(v)) ].join();
        var dirty = sig !== assLayoutSig;
        if (dirty) {
            assLayoutSig = sig;
            assLayout(v);
        }
        if (assUsedLook !== assLook(td, v)) {
            // новый размер или положение: пустая дорожка с теми же стилями и все строки заново
            assUsedLook = assLook(td, v);
            assInst.setTrack(assHeader(td));
            assFed = 0;
            dirty = true;
        }
        if (assFeed(td)) dirty = true;
        assSync(v, dirty);
        return true;
    }
    // ----- шрифты из вложений MKV -----
    function fontKey(n) {
        return String(n || "").trim().replace(/^@/, "").toLowerCase();
    }
    function assNeedFont(name) {
        name = fontKey(name);
        if (!name || assWanted[name]) return;
        assWanted[name] = true;
        attSend();
    }
    function assNeedHeaderFonts(td) {
        styleInfo(td, "");
        for (var n in td.__styles) assNeedFont(td.__styles[n].fontRaw);
    }
    function attSend() {
        if (!assReady || !attFonts.length) return;
        var n = 0;
        attFonts.forEach(function(f) {
            if (f.sent) return;
            // имя не прочиталось - отдаём шрифт на всякий случай
            var need = !f.names.length || f.names.some(function(x) {
                return assWanted[x];
            });
            if (!need) return;
            f.sent = true;
            n++;
            assInst.addFont(f.data.slice());
        });
        if (n) {
            hud("fonts -> libass: " + n);
            if (assClock) assClock.again = 2;
        }
    }
    // Начало элемента Attachments: из SeekHead или обходом элементов первого уровня
    function findAttachments(buf) {
        try {
            var pos = 0, id = readVint(buf, 0, true), sz;
            sz = readVint(buf, id.len, false);
            pos = id.len + sz.len + sz.val;
            id = readVint(buf, pos, true);
            sz = readVint(buf, pos + id.len, false);
            pos += id.len + sz.len;
            var seg = pos;
            while (pos < buf.length - 12) {
                var cid = readVint(buf, pos, true), csz = readVint(buf, pos + cid.len, false);
                var ds = pos + cid.len + csz.len, de = ds + csz.val;
                if (cid.val === 423732329) return pos;
                if (cid.val === 290298740) {
                    for (var sp = ds; sp < de && sp < buf.length; ) {
                        var sid = readVint(buf, sp, true), ssz = readVint(buf, sp + sid.len, false);
                        var ip = sp + sid.len + ssz.len, sde = ip + ssz.val, tId = 0, tPos = -1;
                        while (sid.val === 19899 && ip < sde) {
                            var iid = readVint(buf, ip, true), isz = readVint(buf, ip + iid.len, false), val = 0;
                            ip += iid.len + isz.len;
                            for (var k = 0; k < isz.val; k++) val = val * 256 + buf[ip + k];
                            if (iid.val === 21419) tId = val;
                            if (iid.val === 21420) tPos = val;
                            ip += isz.val;
                        }
                        if (tId === 423732329 && tPos >= 0) return seg + tPos;
                        if (sde <= sp) break;
                        sp = sde;
                    }
                }
                if (cid.val === 524531317 || de <= pos) break;
                pos = de;
            }
        } catch (e) {
            hud("attachments lookup err: " + e.message);
        }
        return -1;
    }
    function attLoad() {
        if (attState || attOffset < 0 || !streamUrl) {
            attSend();
            return;
        }
        attState = 1;
        var g = gen, STEP = 2 * 1048576;
        getRange(attOffset, attOffset + 15).then(function(h) {
            var id = readVint(h, 0, true), sz = readVint(h, id.len, false);
            if (id.val !== 423732329) throw new Error("bad attachments id");
            if (sz.val > ASS_FONTS_MAX) throw new Error("too big: " + (sz.val / 1048576).toFixed(0) + "MB");
            var start = attOffset + id.len + sz.len, all = new Uint8Array(sz.val), got = 0, fails = 0;
            hud("fonts: loading " + (sz.val / 1048576).toFixed(1) + "MB");
            function step() {
                if (g !== gen) throw new Error("stale stream");
                if (got >= sz.val) return all;
                return getRange(start + got, start + Math.min(sz.val, got + STEP) - 1).then(function(b) {
                    all.set(b, got);
                    got += b.length;
                    fails = 0;
                }, function(e) {
                    if (g !== gen || ++fails > 4) throw e;
                    return new Promise(function(r) {
                        setTimeout(r, 2e3 * fails);
                    });
                }).then(step);
            }
            return step();
        }).then(function(b) {
            if (g !== gen) return;
            attFonts = parseAttachments(b);
            attState = 2;
            hud("fonts: " + attFonts.length + " files");
            attSend();
        }).catch(function(e) {
            if (g !== gen) return;
            attState = 3;
            hud("fonts err: " + (e && e.message));
        });
    }
    function parseAttachments(b) {
        var out = [], pos = 0;
        while (pos < b.length - 2) {
            var id = readVint(b, pos, true), sz = readVint(b, pos + id.len, false);
            var ip = pos + id.len + sz.len, end = ip + sz.val, name = "", mime = "", data = null;
            if (id.val === 24999) while (ip < end) {
                var iid = readVint(b, ip, true), isz = readVint(b, ip + iid.len, false);
                ip += iid.len + isz.len;
                var body = b.subarray(ip, ip + isz.val);
                if (iid.val === 18030) name = utf8(body);
                if (iid.val === 18016) mime = utf8(body);
                if (iid.val === 18012) data = body;
                ip += isz.val;
            }
            if (data && data.length > 100 && (/\.(ttf|otf|ttc|otc|woff2?)$/i.test(name) || /font|opentype|truetype/i.test(mime))) out.push({
                file: name,
                names: fontNames(data),
                data: data,
                sent: false
            });
            if (end <= pos) break;
            pos = end;
        }
        return out;
    }
    function utf8(b) {
        try {
            return new TextDecoder("utf-8").decode(b).replace(/\u0000+$/, "");
        } catch (e) {
            return "";
        }
    }
    function fontNames(d) {
        var res = {};
        function u16(p) {
            return d[p] << 8 | d[p + 1];
        }
        function face(o) {
            var n = u16(o + 4);
            for (var i = 0; i < n; i++) {
                var r = o + 12 + i * 16;
                if (box4(d, r) !== "name") continue;
                var t = u32(d, r + 8), cnt = u16(t + 2), so = t + u16(t + 4);
                for (var j = 0; j < cnt; j++) {
                    var q = t + 6 + j * 12, pid = u16(q), nid = u16(q + 6), len = u16(q + 8), p = so + u16(q + 10), s = "";
                    if (nid !== 1 && nid !== 4 && nid !== 6 && nid !== 16) continue;
                    if (p + len > d.length) continue;
                    if (pid === 1) for (var a = 0; a < len; a++) s += String.fromCharCode(d[p + a]); else for (var c = 0; c + 1 < len; c += 2) s += String.fromCharCode(u16(p + c));
                    s = fontKey(s);
                    if (s) res[s] = 1;
                }
            }
        }
        try {
            if (box4(d, 0) === "ttcf") for (var f = 0, c = u32(d, 8); f < c; f++) face(u32(d, 12 + f * 4)); else if (d[0] !== 119) face(0);
        } catch (e) {}
        return Object.keys(res);
    }
    // ----- разбор текста -----
    // Теги, у которых в файле потеряны скобки ("\fs40Текст"), возвращаем на место
    var STRAY_TAG = "[\\\\/](?:fs\\d+(?:\\.\\d+)?|an[1-9](?!\\d)|(?:pos|move|org|fad|fade|i?clip)\\([^)]*\\)|(?:blur|bord|shad|fscx|fscy|fsp|frx|fry|frz)-?\\d+(?:\\.\\d+)?|[1-4]?c&H[0-9a-f]{2,8}&?|[1-4]?a(?:lpha)?&H[0-9a-f]{2}&?)";
    var STRAY_RE = new RegExp("\\{?\\s*((?:" + STRAY_TAG + ")+)\\s*\\}?", "gi");
    function fixTags(text) {
        return String(text).split(/(\{[^{}]*\})/).map(function(part, i) {
            if (i % 2) return part.replace(/^\{\s*\/(?=[a-z\d])/i, "{\\");
            return part.replace(STRAY_RE, function(m, tags, at) {
                // косая черта внутри слова или ссылки - не тег
                if (m.charAt(0) === "/" && at > 0 && /[^\s}]/.test(part.charAt(at - 1))) return m;
                return "{" + tags.replace(/\//g, "\\") + "}";
            });
        }).join("");
    }
    function addRaw(td, s) {
        if (!(s.duration > 0)) return;
        var key = [ s.time, s.duration, s.readOrder, s.layer, s.style, s.text ].join("|");
        td.raw = td.raw || [];
        td.seen = td.seen || {};
        if (td.seen[key]) return;
        td.seen[key] = 1;
        td.raw.push(s);
    }
    function assTime(s) {
        var m = /(\d+):(\d+):(\d+)(?:[.:,](\d+))?/.exec(s || "");
        return m ? (+m[1] * 3600 + +m[2] * 60 + +m[3]) * 1e3 + Math.round(parseFloat("0." + (m[4] || 0)) * 1e3) : NaN;
    }
    // Внешний файл .ass целиком
    function parseAssFile(text) {
        text = String(text).replace(/^\uFEFF/, "");
        if (!/^\s*\[Script Info\]/i.test(text) && !/^Dialogue:/m.test(text)) return null;
        var head = [], cues = [], fmt = null, events = false, lines = text.split(/\r?\n/);
        for (var i = 0; i < lines.length; i++) {
            var l = lines[i], m;
            if (/^\s*\[/.test(l)) events = /^\s*\[Events\]/i.test(l);
            if (!events) {
                head.push(l);
                continue;
            }
            if (m = /^Format:\s*(.*)$/i.exec(l)) fmt = m[1].split(",").map(function(x) {
                return x.trim().toLowerCase();
            });
            if (!(m = /^Dialogue:\s*(.*)$/i.exec(l))) continue;
            var f = fmt || [ "layer", "start", "end", "style", "name", "marginl", "marginr", "marginv", "effect", "text" ];
            var p = m[1].split(","), o = {};
            for (var k = 0; k < f.length; k++) o[f[k]] = k === f.length - 1 ? p.slice(k).join(",") : (p[k] || "").trim();
            var st = assTime(o.start), en = assTime(o.end);
            if (!(en > st)) continue;
            cues.push({
                time: st,
                duration: en - st,
                text: o.text || "",
                style: o.style,
                name: o.name || o.actor,
                layer: o.layer,
                marginL: o.marginl,
                marginR: o.marginr,
                marginV: o.marginv,
                effect: o.effect,
                readOrder: cues.length
            });
        }
        return cues.length ? {
            header: head.join("\n"),
            cues: cues
        } : null;
    }
