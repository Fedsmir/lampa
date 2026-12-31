    /* ---- Память о выбранных субтитрах (ass6, внешние файлы — ass7) ----
     * Раньше хранился только номер дорожки в раздаче. Теперь — язык, тип (полные, надписи, для глухих) и название:
     * 1) для раздачи, 2) для фильма или сериала, 3) последний выбор вообще, 4) язык интерфейса. */
    var PICK_KEY = "libass_picks", PICK_LIMIT = 300;
    var LANG3 = {
        ru: "rus", en: "eng", uk: "ukr", ua: "ukr", be: "bel", ja: "jpn", jp: "jpn", zh: "chi", zho: "chi", cn: "chi", cmn: "chi", yue: "chi",
        ko: "kor", es: "spa", fr: "fre", fra: "fre", de: "ger", deu: "ger", it: "ita", pt: "por", pl: "pol", cs: "cze", ces: "cze",
        nl: "dut", nld: "dut", tr: "tur", kk: "kaz", he: "heb", ar: "ara", hi: "hin", sv: "swe", no: "nor", nb: "nor", nob: "nor", da: "dan", fi: "fin",
        ro: "rum", ron: "rum", el: "gre", ell: "gre", hu: "hun", bg: "bul", hr: "hrv", sr: "srp", vi: "vie", th: "tha", id: "ind"
    };
    var LANG_NAMES = [ [ "rus", /(^|[^a-zа-яё])(рус|rus(sian)?([^a-z]|$))/i ], [ "ukr", /(^|[^a-zа-яё])(укр|ukr(ainian)?([^a-z]|$))/i ], [ "eng", /(^|[^a-zа-яё])(англ|eng(lish)?([^a-z]|$))/i ], [ "jpn", /(^|[^a-zа-яё])(япон|jap(anese)?([^a-z]|$))/i ], [ "chi", /(^|[^a-zа-яё])(кита|chi(nese)?([^a-z]|$))/i ], [ "spa", /(^|[^a-zа-яё])(испан|spa(nish)?([^a-z]|$))/i ] ];
    function subLang(td) {
        var l = String((td.ext ? td.slang : td.lang) || "").toLowerCase().split(/[-_]/)[0];
        if (l === "und" || l === "mul" || l === "zxx") l = "";
        if (l) return LANG3[l] || l;
        var name = String(td.ext ? extNote(td) : td.name || "");
        for (var i = 0; i < LANG_NAMES.length; i++) if (LANG_NAMES[i][1].test(name)) return LANG_NAMES[i][0];
        // по стандарту Matroska отсутствующий язык означает английский
        return !td.ext && td.lang === undefined ? "eng" : "";
    }
    function subKind(td) {
        var n = String(td.ext ? extNote(td) : td.name || "");
        if (/коммент|comment/i.test(n)) return "comment";
        if (/полн|full|dialog|диалог/i.test(n)) return "full";
        if (/надпис|вывес|песн|форс|частич|signs?([^a-z]|$)|songs?([^a-z]|$)|forced|typeset/i.test(n)) return "signs";
        if (/(^|[^a-z])(sdh|cc)([^a-z]|$)|hearing|глух|слабослыш/i.test(n)) return "sdh";
        return td.forced ? "signs" : "full";
    }
    function subName(td) {
        // у внешних файлов номер серии в имени меняется, поэтому цифры не учитываем
        return String(td.ext ? extNote(td).replace(/\d+/g, "#") : td.name || "").toLowerCase().replace(/ё/g, "е").replace(/[^a-zа-я0-9]+/g, " ").trim();
    }
    function describeSub(td) {
        return {
            num: td.ext ? -1 : td.num,
            lang: subLang(td),
            kind: subKind(td),
            name: subName(td),
            ext: td.ext ? 1 : 0
        };
    }
    function readPicks() {
        var p = null, k;
        try {
            p = JSON.parse(localStorage.getItem(PICK_KEY) || "{}");
        } catch (e) {}
        if (!p || typeof p !== "object") p = {};
        p.t = p.t || {};
        p.m = p.m || {};
        p.last = p.last || null;
        if (p.v !== 7) {
            // ass6 принимала за последний выбор старый номер дорожки, хотя пользователь её мог и не выбирать
            if (p.last && !Object.keys(p.m).some(function(id) {
                return p.m[id].at === p.last.at;
            })) p.last = null;
            [ p.t, p.m ].forEach(function(map) {
                for (k in map) if (map[k].ext && map[k].name === "subtitle") map[k].name = "";
            });
            p.v = 7;
        }
        return p;
    }
    function writePicks(p) {
        [ p.t, p.m ].forEach(function(map) {
            var keys = Object.keys(map);
            if (keys.length <= PICK_LIMIT) return;
            keys.sort(function(a, b) {
                return (map[b].at || 0) - (map[a].at || 0);
            }).slice(PICK_LIMIT).forEach(function(k) {
                delete map[k];
            });
        });
        try {
            localStorage.setItem(PICK_KEY, JSON.stringify(p));
        } catch (e) {}
    }
    function titleKey() {
        try {
            var d = Lampa.Player.playdata && Lampa.Player.playdata(), c = d && (d.card || d.movie);
            if (!c || !c.id) {
                var a = Lampa.Activity.active();
                c = a && (a.movie || a.card);
            }
            if (c && c.id) return (c.source && c.source !== "tmdb" && c.source !== "cub" ? c.source + "_" : "") + (c.number_of_seasons || c.original_name ? "tv" : "movie") + c.id;
        } catch (e) {}
        // открыто не из карточки, а из библиотеки Jellyfin
        return jf && jf.series ? "jf" + jf.series : "";
    }
    // Выбор сделал пользователь: запоминаем для раздачи, для сериала и как последний
    function rememberSub(num, second) {
        var p = readPicks(), key = trackKey(), title = titleKey(), td = tracks[num], d = td ? describeSub(td) : {
            off: 1
        };
        d.at = Date.now();
        if (second) {
            p.t[key] = p.t[key] || {
                at: d.at
            };
            if (td) p.t[key].second = d; else delete p.t[key].second;
            return writePicks(p);
        }
        var old = p.t[key] && p.t[key].second;
        p.t[key] = d;
        if (old) p.t[key].second = old;
        if (title) p.m[title] = copySub(d);
        if (td && (!td.ext || d.lang)) p.last = lastSub(d);
        extUser = td && td.ext ? td.url : null;
        autoPicked = false;
        writePicks(p);
    }
    function lastSub(d) {
        return {
            num: d.ext ? -1 : d.num,
            lang: d.lang,
            kind: d.kind,
            name: d.ext ? "" : d.name,
            ext: 0,
            at: d.at
        };
    }
    function copySub(d) {
        var r = {}, k;
        for (k in d) if (k !== "second") r[k] = d[k];
        return r;
    }
    // Насколько тип подходит под нужный: 4 — тот самый
    function kindScore(want, have) {
        if (want === have) return 4;
        if (have === "comment" || want === "comment") return -4;
        if (have === "signs" || want === "signs") return 0;
        return 3;
    }
    // Лучшая дорожка под описание. same — та же раздача: там важны название и номер
    function findSub(d, same) {
        var best = -1, top = 0;
        if (!d || d.off) return -1;
        Object.keys(tracks).map(Number).sort(function(a, b) {
            return a - b;
        }).forEach(function(n) {
            var td = tracks[n], x = describeSub(td), named = d.name && d.name === x.name, score;
            if (!!d.ext !== !!x.ext) return;
            if (d.lang && x.lang ? d.lang !== x.lang : !(d.ext || named || same && d.num === x.num)) return;
            score = 10 + kindScore(d.kind, x.kind) * 2 + (named ? 6 : 0) + (same && !d.ext && d.num === x.num ? 2 : 0) + (d.lang && d.lang === x.lang ? 3 : 0) + (td.def ? 1 : 0);
            if (score > top) {
                top = score;
                best = n;
            }
        });
        // чужие комментарии сами не включаем
        return best >= 0 && !same && subKind(tracks[best]) === "comment" ? -1 : best;
    }
    function showSub(v, num) {
        var td = tracks[num];
        manual = true;
        if (td.ext) {
            extPicked = td.url;
            if (!extCues[td.url]) loadExt(td);
        }
        renderTrack(v, num);
    }
    var autoPicked = false, extUser = null, extWait = 0;
    function uiLang() {
        return LANG3[Lampa.Storage.get("language", "ru")] || "eng";
    }
    // Внешний файл из раздачи, если внутри видео нужного языка нет: сначала с тем же языком, потом с неизвестным
    function extFor(lang) {
        var found = -1, spare = -1;
        if (!jf && !/link=[a-f0-9]+/i.test(streamUrl || "")) return -1;
        Object.keys(tracks).map(Number).sort(function(a, b) {
            return a - b;
        }).forEach(function(n) {
            var td = tracks[n], l;
            if (!td.ext || subKind(td) === "comment" || subKind(td) === "signs") return;
            l = subLang(td);
            if (l && l === lang) {
                if (found < 0) found = n;
            } else if (!l && spare < 0) spare = n;
        });
        return found >= 0 ? found : spare;
    }
    // Внешний файл был выбран раньше, но список ещё не пришёл: не включаем пока ничего другого
    function waitExt(v) {
        if (!extWait) extWait = Date.now() + 8e3;
        if (Date.now() >= extWait) return false;
        clearTimeout(updTimer);
        updTimer = setTimeout(function() {
            autoPick(v);
        }, 1e3);
        return true;
    }
    // Нужны ли реплики изнутри видео. Если выбран внешний файл, второй поток не качаем
    function needInner() {
        function inner(n) {
            return n >= 0 && !(tracks[n] && tracks[n].ext);
        }
        return !manual || inner(curTrack) || inner(curTrack2);
    }
    // Язык внешнего файла по тексту
    function langOfCues(cues) {
        var text = "", i, ru, uk, cyr, lat, jp, han;
        for (i = 0; i < cues.length && text.length < 6e3; i++) text += " " + String(cues[i].text || "").replace(/\{[^}]*\}|<[^>]*>|\\[Nnh]/g, " ");
        function count(re) {
            return (text.match(re) || []).length;
        }
        cyr = count(/[а-яёіїєґ]/gi);
        lat = count(/[a-z]/gi);
        jp = count(/[\u3040-\u30ff]/g);
        han = count(/[\u4e00-\u9fff]/g);
        if (cyr > 20 && cyr > lat) {
            ru = count(/[ыэъё]/gi);
            uk = count(/[іїєґ]/gi);
            return uk > ru ? "ukr" : "rus";
        }
        if (jp > 20) return "jpn";
        if (han > 20) return "chi";
        return "";
    }
    // Файл загружен: узнали язык, дополняем память
    function learnExt(url) {
        var num = extTrackNum(url), td = tracks[num], l, p, own, title, about;
        if (!td) return;
        if (!subLang(td) && (l = langOfCues(extCues[url] || []))) td.slang = l;
        l = subLang(td);
        if (!l || extUser !== url) return;
        p = readPicks();
        own = p.t[trackKey()];
        title = titleKey();
        about = title && p.m[title];
        if (!own || !own.ext) return;
        own.lang = l;
        if (about && about.at === own.at) about.lang = l;
        p.last = lastSub(own);
        writePicks(p);
    }
    function autoPick(v) {
        if (!manual) {
            try {
                if (pickSaved(v)) return;
            } catch (e) {
                hud("pick err: " + e.message);
            }
        }
        if (manual) {
            if (tracks[curTrack]) renderTrack(v, curTrack);
            return;
        }
        if (tracks[curTrack] && tracks[curTrack].cues.length) return;
        var best = -1, bc = 0, eng = findSub({
            lang: "eng",
            kind: "full",
            name: ""
        }, false);
        if (eng >= 0) return renderTrack(v, eng);
        for (var n in tracks) if (!tracks[n].ext && tracks[n].cues.length > bc) {
            bc = tracks[n].cues.length;
            best = +n;
        }
        if (best < 0) return;
        if (best !== curTrack) hud("auto: track " + best + " (" + bc + " cues)");
        renderTrack(v, best);
    }
    function pickSaved(v) {
        if (!Object.keys(tracks).length) return false;
        var p = readPicks(), own = p.t[trackKey()], num;
        var old = parseInt(localStorage.getItem(trackKey()), 10), old2 = parseInt(localStorage.getItem(trackKey() + "_2"), 10);
        // второй субтитр
        if (curTrack2 < 0) {
            num = own && own.second ? findSub(own.second, true) : old2 >= 0 && tracks[old2] ? old2 : -1;
            if (num >= 0) {
                curTrack2 = num;
                if (tracks[num].ext) {
                    extPicked2 = tracks[num].url;
                    if (!extCues[extPicked2]) loadExt(tracks[num]);
                }
            }
        }
        // эта раздача
        if (own && own.off) return manual = true;
        if (own && own.kind) {
            num = findSub(own, true);
            if (num >= 0) {
                hud("remembered: torrent -> " + num);
                showSub(v, num);
                return true;
            }
            if (own.ext && waitExt(v)) return true;
        } else if (old === -1) {
            return manual = true;
        } else if (old >= 0 && tracks[old] && (subLang(tracks[old]) === uiLang() || extFor(uiLang()) < 0)) {
            // Выбор из прежних версий: был только номер, дополняем языком и типом. Выбор внешнего файла
            // они не сохраняли, поэтому номеру чужого языка при наличии такого файла не верим
            var d = describeSub(tracks[old]);
            d.at = Date.now();
            if (own && own.second) d.second = own.second;
            p.t[trackKey()] = d;
            writePicks(p);
            autoPicked = true;
            showSub(v, old);
            return true;
        }
        // этот фильм или сериал в другой раздаче
        var title = titleKey(), about = title && p.m[title];
        if (about && about.off) return manual = true;
        num = about ? findSub(about, false) : -1;
        if (num < 0 && about && about.ext && waitExt(v)) return true;
        if (num < 0 && !haveTracks) return false;
        var mode = Lampa.Storage.get("libass_new", "on") + "";
        if (num < 0 && mode === "off") return manual = true;
        if (num < 0 && p.last) num = findSub(p.last, false);
        if (num < 0) num = findSub({
            lang: uiLang(),
            kind: "full",
            name: ""
        }, false);
        if (num < 0) num = extFor(p.last && p.last.lang || uiLang());
        if (num < 0) return false;
        autoPicked = true;
        hud("auto pick -> " + num);
        showSub(v, num);
        return true;
    }
    /* ---- Внешние файлы: один список из двух источников ----
     * Lampa сначала даёт список по именам файлов, потом заменяет его ответом TorrServer с другими адресами
     * и подписями. Это одни и те же файлы: оставляем первый адрес и дополняем языком. */
    function baseOf(name) {
        return String(name || "").replace(/^.*\//, "").replace(/\.(ass|ssa|srt|vtt|sub|sup|mkv|mp4|avi|m2ts|ts)$/i, "");
    }
    function fileOf(url) {
        var m = /\/stream\/([^?#]+)/.exec(url || "");
        try {
            return m ? baseOf(decodeURIComponent(m[1])) : "";
        } catch (e) {
            return "";
        }
    }
    function extInfo(sub) {
        var server = /\/subs\/[a-f0-9]+\/\d+/i.test(sub.url), label = String(sub.label || ""), full, m;
        if (server) {
            // «RU · папка - имя файла · ASS»
            full = label.replace(/^[A-Z]{2,3} · /, "").replace(/ · ASS$/, "");
            return {
                server: true,
                title: full,
                lang: sub.lang && sub.lang !== "und" ? sub.lang : "",
                ass: !!sub.ass || /^(ass|ssa)$/i.test(sub.format || "")
            };
        }
        m = fileOf(sub.url);
        return {
            file: m,
            folder: m ? label : "",
            title: m || "",
            lang: sub.lang && sub.lang !== "und" ? sub.lang : "",
            ass: /\.(ass|ssa)(\?|#|$)/i.test(sub.url)
        };
    }
    function mergeSubs(list) {
        list.forEach(function(sub) {
            var info = extInfo(sub), i, near = [], known;
            for (i = 0; i < lampaSubs.length; i++) if (lampaSubs[i].url === sub.url) return;
            if (info.server) {
                if (lampaSubs.some(function(a) {
                    return a.__info.claimed === sub.url;
                })) return;
                near = lampaSubs.filter(function(a) {
                    var t = a.__info;
                    return t.file && !t.claimed && (info.title === t.file || info.title.slice(-t.file.length - 3) === " - " + t.file);
                });
                known = near.filter(function(a) {
                    var dir = info.title.slice(0, -a.__info.file.length - 3).toLowerCase();
                    return dir && a.__info.folder.toLowerCase().indexOf(dir) >= 0;
                })[0] || near[0];
                if (known) {
                    known.__info.claimed = sub.url;
                    known.__info.lang = known.__info.lang || info.lang;
                    return;
                }
            }
            var copy = {
                url: sub.url,
                label: sub.label,
                language: sub.language,
                title: sub.title,
                text: sub.text
            };
            copy.__info = info;
            lampaSubs.push(copy);
        });
    }
    // Список внешних файлов пополнился
    function extArrived() {
        installExt();
        // список пришёл позже, чем мы сами выбрали дорожку: выбираем заново с учётом внешних файлов
        if (autoPicked) {
            autoPicked = manual = false;
            curTrack = -1;
        }
        scheduleUpdate(video());
    }
    // Чем файл отличается от видео: папка и хвост имени («Rus Sub», «.forced»)
    function extNote(td) {
        var info = td.info || {}, own = fileOf(streamUrl), rest;
        if (info.jf) return info.title;
        if (!info.title) return String(td.lang || "") === "Subtitle" ? "" : String(td.lang || "");
        rest = own && info.title.indexOf(own) >= 0 ? info.title.replace(own, " ") : own ? "" : info.title;
        return ((info.folder || "") + " " + rest).replace(/^[\s.\-_]+|[\s.\-_]+$/g, "").replace(/\s+/g, " ");
    }
    function extTitle(td) {
        var note = extNote(td), info = td.info || {};
        if (!info.title && !info.jf) return esc(note || "Внешние субтитры");
        return "Внешние · " + esc([ subLang(td), note, info.ass ? "ASS" : "" ].filter(Boolean).join(" · "));
    }
