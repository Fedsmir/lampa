#!/usr/bin/env python3
"""Сборка subs_ass.js: основной плагин субтитров + наши модули и правки.

    python3 src/build.py            записать в subs_ass.js в корне репозитория
    python3 src/build.py файл.js    записать в другое место
"""
import os, subprocess, sys, tempfile

UPSTREAM = 'https://github.com/adambenhassen/lampa-improved-subtitles'
BASE = 'e3fc07a6cd05ba33ebf769f89965712527b2fd39'  # версия основы, под которую написаны правки ниже
SRC = os.path.dirname(os.path.abspath(__file__))
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(SRC, '..', 'subs_ass.js')
LIS = os.environ.get('LIS_DIR') or os.path.join(tempfile.gettempdir(), 'lampa-improved-subtitles')

def git(*a):
    return subprocess.run(['git', *a], capture_output=True, text=True, encoding='utf8', timeout=180)

def upstream():
    """Файл основы нужной версии. Заодно проверяет, не вышла ли новая."""
    if not os.path.isdir(os.path.join(LIS, '.git')):
        r = git('clone', '-q', UPSTREAM, LIS)
        if r.returncode: sys.exit('не удалось скачать основу: ' + r.stderr.strip()[:300])
    r = git('-C', LIS, 'fetch', '-q', '--tags', 'origin')
    if r.returncode: print('ОБНОВЛЕНИЯ: не удалось проверить:', r.stderr.strip()[:200])
    else:
        new = git('-C', LIS, 'log', BASE + '..origin/HEAD', '--format=%h %cs %s').stdout.strip()
        print('ОБНОВЛЕНИЯ В ОСНОВНОМ РЕПОЗИТОРИИ, сначала перенести:\n' + new if new else 'основа актуальна: ' + BASE[:7])
    r = git('-C', LIS, 'show', BASE + ':subs.js')
    if r.returncode: sys.exit('нет версии основы ' + BASE[:7] + ': ' + r.stderr.strip()[:200])
    return r.stdout

def read(name):
    return open(os.path.join(SRC, name), encoding='utf8').read()

s = upstream()
mod = read('ass_module.js')
def rep(a,b,n=1):
    global s
    assert s.count(a)==n,(s.count(a),a[:90]); s=s.replace(a,b)
rep('LIBASS_SUBS_VERSION = "1.1.7"','LIBASS_SUBS_VERSION = "1.1.7-ass10"')
# порядок строк из MKV
rep('const e = o.text.split(",");','const e = o.text.split(",");\n                            o.readOrder = parseInt(e[0], 10);')
rep('    function renderDomAt(t) {\n        ensureBox();',mod+'    function renderDomAt(t) {\n        ensureBox();')
rep('        var html = renderInto(subBox, td, t, ourCfg);','''        dimBoxes();
        var full = assTick(), html = "";
        if (full) {
            if (subBox.__last) {
                subBox.innerHTML = "";
                subBox.__last = "";
            }
        } else html = renderInto(subBox, td, t, ourCfg);''')
rep('window.innerHeight * .05;','window.innerHeight * (full ? .16 : .05);')
rep('                shown: !!html\n','                shown: full || !!html\n')
# addCue
rep('''        if (!td) return;
        var st = td.isAss ?''','''        if (!td) return;
        if (td.isAss) {
            s.text = fixTags(String(s.text).replace(/[\\r\\n\\u0000]+$/, ""));
            addRaw(td, s);
        }
        var st = td.isAss ?''')
rep('''                        font: fi >= 0 ? String(p[fi] || "").replace(/[^\\w \\-]/g, "").trim() : "",''','''                        font: fi >= 0 ? String(p[fi] || "").replace(/[^\\w \\-]/g, "").trim() : "",
                        fontRaw: fi >= 0 ? p[fi] : "",
                        mv: parseInt(p[fields.indexOf("marginv")], 10) || 0,
                        sx: parseFloat(p[fields.indexOf("scalex")]) || 100,
                        sy: parseFloat(p[fields.indexOf("scaley")]) || 100,''')
# рисунки в упрощённом режиме
rep('        return esc(t).replace(/[\\x01\\x02]/g, "")','        return esc(String(t == null ? "" : t).replace(/\\{[^}]*\\\\p[1-9][^}]*\\}[\\s\\S]*?(?=\\{[^}]*\\\\p0[^}]*\\}|$)/gi, "")).replace(/[\\x01\\x02]/g, "")')
# внешние ASS
rep('''    function copyCues(num, cues) {
        for (var i = 0; i < cues.length; i++) addCue(num, {
            time: cues[i].time,
            duration: cues[i].duration,
            text: cues[i].text
        });
    }''','''    var extHeaders = {};
    function parseExt(url, text) {
        var a = parseAssFile(text);
        if (a) extHeaders[url] = a.header;
        return a ? a.cues : parseSrt(text);
    }
    function copyCues(num, cues) {
        var td = tracks[num], head = td && extHeaders[td.url];
        if (head) {
            td.isAss = true;
            td.type = "ass";
            td.header = head;
            td.__styles = td.__res = null;
        }
        for (var i = 0; i < cues.length; i++) {
            var c = {};
            for (var k in cues[i]) c[k] = cues[i][k];
            addCue(num, c);
        }
    }''')
rep('var own = parseSrt(td.text);','var own = parseExt(url, td.text);')
rep('            var cues = parseSrt(text);\n            if (!cues.length) throw','            var cues = parseExt(url, text);\n            if (!cues.length) throw')
rep('if (box4(hb, 4) === "ftyp") return mp4Init(hb);','if (box4(hb, 4) === "ftyp") {\n                hdrDetect(null, url);\n                return mp4Init(hb);\n            }')
# вложения
rep('            parseHeaderTracks(headerBytes);\n','            attOffset = findAttachments(hb);\n            hud("attachments @" + attOffset);\n            hdrDetect(headerBytes, url);\n            parseHeaderTracks(headerBytes);\n')
rep('''    function stop() {
        gen++;''','''    function stop() {
        assStop();
        attOffset = -1;
        attFonts = [];
        attState = 0;
        hdrKind = null;
        hdrFrom = "";
        gen++;''')
rep('                    curTrack = -1;\n                    extPicked = null;','                    curTrack = -1;\n                    assStop();\n                    extPicked = null;')
# настройка
rep('            if (p === "libass") {\n','''            if (p === "libass") {
                opt("Оформление ASS", "ass", {
                    full: "Полное (libass)",
                    noblur: "Полное без размытия (быстрее)",
                    off: "Упрощённое"
                }, "Полное (libass)");
                opt("Размер реплик ASS", "ass_size", {
                    70: "70%",
                    80: "80%",
                    90: "90%",
                    100: "100% (как в файле)",
                    110: "110%",
                    120: "120%",
                    130: "130%",
                    140: "140%",
                    150: "150%",
                    175: "175%",
                    200: "200%"
                }, "100% (как в файле)");
                opt("Положение реплик ASS", "ass_vpos", {
                    file: "Как в файле",
                    0: "Самый низ (0%)",
                    1: "1%",
                    2: "2%",
                    3: "3%",
                    4: "4%",
                    5: "5%",
                    7: "7%",
                    10: "10%",
                    15: "15%"
                }, "Как в файле");
                opt("Реплики на чёрных полосах", "ass_bars", {
                    on: "Да",
                    off: "Нет, только на картинке"
                }, "Да");
                var dimModes = {
                    auto: "Только в HDR" + hdrNow(),
                    always: "Всегда",
                    off: "Выключено"
                };
                opt("Затемнение субтитров", "dim", dimModes, dimModes.auto);
                opt("Яркость при затемнении", "dim_level", {
                    90: "90%",
                    80: "80%",
                    70: "70%",
                    60: "60%",
                    50: "50%",
                    40: "40%",
                    30: "30%"
                }, "60%");
''')
# память о выборе
i=s.index('    function autoPick(v) {');j=s.index('    function scheduleUpdate(v) {')
s=s[:i]+read('pick_module.js')+s[j:]
rep('                    lang: t.language,\n','                    lang: t.language,\n                    name: t.name || "",\n                    forced: !!t.forced,\n                    def: !!t.def,\n')
rep('                            i && (n.name = i);\n','                            i && (n.name = i);\n                            n.forced = pr(r, e.Av.FlagForced) === 1;\n                            n.def = pr(r, e.Av.FlagDefault) === 1;\n')
rep('            if (!ts.length) hud("no text sub track','            scheduleUpdate(video());\n            if (!ts.length) hud("no text sub track')
rep('return "Track " + td.num + "  " + esc(td.lang || td.type) + "  ("','return "Track " + td.num + "  " + esc(td.lang || td.type) + (td.name ? " · " + esc(td.name) : "") + (td.forced && subKind(td) !== "signs" ? " · forced" : "") + "  ("')
rep('                    hud("subs OFF");','                    rememberSub(-1);\n                    hud("subs OFF");')
rep('                    extPicked = tracks[a.num].url;\n','                    extPicked = tracks[a.num].url;\n                    rememberSub(a.num);\n')
rep('                    hud("picked track " + a.num);\n','                    hud("picked track " + a.num);\n                    rememberSub(a.num);\n')
rep('                        hud("2nd subs OFF");','                        rememberSub(-1, true);\n                        hud("2nd subs OFF");')
rep('                        hud("2nd track " + a.num);','                        rememberSub(a.num, true);\n                        hud("2nd track " + a.num);')
rep('            if (p === "libass") {\n                opt("Оформление','            if (p === "libass") {\n                opt("Субтитры в новой раздаче", "new", {\n                    on: "Показывать на запомненном языке",\n                    off: "Не показывать, пока не выберу"\n                }, "Показывать на запомненном языке");\n                opt("Оформление')
rep('                hud("player subs: " + lampaSubs.length);\n                installExt();\n','                hud("player subs: " + lampaSubs.length);\n                installExt();\n                scheduleUpdate(video());\n')
# внешние файлы и меню (ass7)
rep('            if (!(manual && curTrack < 0 && curTrack2 < 0)) {','            if (needInner()) {')
rep('''            var sub = lampaSubs[i], num = EXT_BASE + i;
            if (tracks[num]) continue;''','''            var sub = lampaSubs[i], num = EXT_BASE + i;
            if (tracks[num]) {
                if (!tracks[num].slang) tracks[num].slang = sub.__info && sub.__info.lang || "";
                continue;
            }''')
rep('''                ext: true,
                url: sub.url,''','''                ext: true,
                info: sub.__info || {},
                slang: sub.__info && sub.__info.lang || "",
                url: sub.url,''')
rep('            if (extCues[sub.url]) copyCues(num, extCues[sub.url]);','            if (extCues[sub.url]) {\n                copyCues(num, extCues[sub.url]);\n                learnExt(sub.url);\n            }')
rep('''                lampaSubs = files;
''','''                mergeSubs(files);
''')
rep('''                installExt();
                scheduleUpdate(video());
''','''                extArrived();
''')
rep('            hud("ext sub: " + cues.length + " cues");\n','            learnExt(url);\n            hud("ext sub: " + cues.length + " cues");\n')
rep('''                    extPicked = null;
                    extPicked2 = null;
                });''','''                    extPicked = null;
                    extPicked2 = null;
                    extUser = null;
                    extWait = 0;
                    autoPicked = false;
                    jfReset();
                });''')
rep('        if (td.ext) return esc(td.lang) + (td.cues.length ?','        if (td.ext) return extTitle(td) + (td.cues.length ?')
rep('esc(td.lang || td.type) + (td.name','esc(td.lang || subLang(td) || td.type) + (td.name')
# курсор на включённой дорожке; другое название, чтобы Track Remember не принимал меню за своё
rep('''                title: trackLabel(td) + (td.num === curTrack ? "  ✓" : ""),
                num: td.num
''','''                title: trackLabel(td) + (td.num === curTrack ? "  ✓" : ""),
                selected: td.num === curTrack,
                num: td.num
''')
rep('''        items.push({
            title: "Off",
            off: true
        });
        var SIZES''','''        items.push({
            title: "Off" + (manual && curTrack < 0 ? "  ✓" : ""),
            selected: manual && curTrack < 0,
            off: true
        });
        var SIZES''')
rep('            title: "Subtitles",\n            items: items,','            title: "Выбор субтитров",\n            items: items,')
# Jellyfin (ass8)
rep('    function trackKey() {\n        if (!streamUrl) return "libass_track_none";\n',read('jellyfin_module.js')+'    function trackKey() {\n        if (!streamUrl) return "libass_track_none";\n        if (jf) return "libass_track_jf" + jf.id;\n')
rep('                if (!files.length) return;\n','                files = jfTake(files);\n                if (!files.length) return;\n')
rep('if (youtube) hud("skip: youtube"); else if (adaptive','jf = jfFind(src);\n        if (youtube) hud("skip: youtube"); else if (jf) {\n            extract(v, jf.file);\n            jfLoad();\n        } else if (adaptive')
rep('        installExt();\n        restoreExt();\n    }\n    function patch','        installExt();\n        restoreExt();\n        if (!jf && jfGiven.length) jfFallback();\n    }\n    function patch')
rep('        streamUrl = null;\n        haveTracks = false;\n','        streamUrl = null;\n        jf = null;\n        haveTracks = false;\n')
# диагностика (ass9)
rep('        console.log("libass-subs", msg);\n','        console.log("libass-subs", msg);\n        diagNote(msg);\n')
rep('    var hudEl = null, hudLines = [];\n',read('diag_module.js')+'    var hudEl = null, hudLines = [];\n')
rep("""            title: "Settings",
            settings: true
        });
        function back() {""","""            title: "Settings",
            settings: true
        });
        items.push({
            title: "Диагностика" + (diagEl ? ": убрать" : ""),
            diag: true
        });
        function back() {""")
rep("""                if (a.settings) {
                    showSettings();
                    return;
                }""","""                if (a.diag) {
                    diagToggle();
                    back();
                    return;
                }
                if (a.settings) {
                    showSettings();
                    return;
                }""")
# видео на странице может быть несколько: заставка, предпросмотр, брошенный элемент после перезапуска потока (ass10)
rep('        return typeof document === "undefined" ? null : document.querySelector(".player-video video") || document.querySelector("video");\n','''        if (typeof document === "undefined") return null;
        var own = null, list;
        try {
            own = Lampa.PlayerVideo.video();
        } catch (e) {}
        // то, которым управляет плеер; если узнать нельзя - последнее добавленное
        if (own && own.tagName === "VIDEO" && document.documentElement.contains(own)) return own;
        list = document.querySelectorAll(".player-video video");
        return list[list.length - 1] || document.querySelector("video");
''')
# тестовый экспорт
rep('            addCue: addCue,\n','            addCue: addCue,\n            subKind: subKind,\n            subLang: subLang,\n            fixTags: fixTags,\n            hdrFromMkv: hdrFromMkv,\n            hdrFromName: hdrFromName,\n            hdrFromProbe: hdrFromProbe,\n            dimText: dimText,\n            dimHeader: dimHeader,\n            assIsDialogue: assIsDialogue,\n            assResize: assResize,\n            parseAssFile: parseAssFile,\n            findAttachments: findAttachments,\n            parseAttachments: parseAttachments,\n')
s='''/* Lampa Improved Subtitles 1.1.7 (c) 2026 Adam Benhassen, MIT License
 * https://github.com/adambenhassen/lampa-improved-subtitles
 * Доработка ass10: полное оформление ASS через libass (JASSUB) из комплекта Lampa, шрифты из MKV,
 * размер и положение реплик, затемнение в HDR, ремонт тегов с потерянными скобками, внешние файлы .ass,
 * память о субтитрах по языку и названию, файлы с сервера Jellyfin */
'''+s
open(OUT, 'w', encoding='utf8', newline='\n').write(s)
print('готово:', os.path.normpath(OUT))
