    /* ---- Файлы с сервера Jellyfin (ass8) ----
     * Плагин Jellyfin отдаёт субтитры переведёнными в SRT, без оформления, и только при включённом
     * преобразовании, когда вместо файла играет HLS. В адресе видео есть всё нужное, чтобы читать исходник:
     * внутренние дорожки и шрифты берём из самого файла, внешние субтитры — в их родном формате. */
    var jf = null, jfGiven = [], jfInfo = {};
    var JF_SUB = /\/Videos\/[^\/?#]+\/[^\/?#]+\/Subtitles\/\d+\/(?:\d+\/)?Stream\.\w+/i;
    // Когда HLS играет через hls.js, у <video> адрес blob:, настоящий знает плеер
    function jfFind(src) {
        if (/^blob:/i.test(src)) try {
            src = (Lampa.Player.playdata() || {}).url || src;
        } catch (e) {}
        return jfParse(src);
    }
    function jfParse(src) {
        var m = /^(https?:\/\/[^?#]*?)\/Videos\/([^\/?#]+)\/(?:stream|master|main|live)(?:\.\w+)?\?([^#]*)/i.exec(src || ""), q = {}, own;
        if (!m) return null;
        m[3].split("&").forEach(function(p) {
            var i = p.indexOf("=");
            if (i > 0) q[p.slice(0, i).toLowerCase()] = p.slice(i + 1);
        });
        own = q.apikey || q.api_key;
        if (!own) return null;
        return {
            base: m[1],
            id: m[2],
            ms: q.mediasourceid || m[2],
            key: own,
            user: q.userid || "",
            converted: !/^true$/i.test(q.static || ""),
            file: m[1] + "/Videos/" + m[2] + "/stream?Static=true&MediaSourceId=" + (q.mediasourceid || m[2]) + "&ApiKey=" + own
        };
    }
    // lampa_fixes.js попросил сервер не пережимать видео: преобразуется только звук
    function jfCopied() {
        var s = window.lampa_jf_stream;
        return !!(jf && s && s.how === "copy" && s.id === jf.id);
    }
    // Из списка плеера забираем переведённые в SRT копии: вместо них будут исходники
    function jfTake(files) {
        var other = files.filter(function(s) {
            return !JF_SUB.test(s.url);
        });
        if (other.length !== files.length) jfGiven = files.filter(function(s) {
            return JF_SUB.test(s.url);
        });
        return other;
    }
    function jfPush(url, info) {
        for (var i = 0; i < lampaSubs.length; i++) if (lampaSubs[i].url === url) return;
        lampaSubs.push({
            url: url,
            label: info.title,
            __info: info
        });
    }
    function jfReset() {
        jfGiven = [];
        jfInfo = {};
    }
    // Подробности от сервера не получены: берём список плеера, но просим ASS там, где он был
    function jfFallback() {
        jfGiven.forEach(function(s) {
            var label = String(s.label || s.title || ""), ass = /(^|[^a-z])(ass|ssa)([^a-z]|$)/i.test(label);
            jfPush(s.url.replace(/\/Stream\.\w+/i, "/Stream." + (ass ? "ass" : "srt")), {
                jf: true,
                title: label,
                lang: "",
                ass: ass
            });
        });
        if (jfGiven.length) extArrived();
    }
    function jfApply(me, item) {
        var list = item && item.MediaSources || [], id = String(me.ms).replace(/-/g, "").toLowerCase();
        var ms = list.filter(function(x) {
            return String(x.Id || "").replace(/-/g, "").toLowerCase() === id;
        })[0] || list[0];
        if (!ms) return jfFallback();
        me.series = item.SeriesId || item.Id || "";
        // из этих контейнеров внутренние дорожки читаем сами
        var inside = /mkv|matroska|webm|mp4|mov/i.test(ms.Container || ""), n = 0;
        (ms.MediaStreams || []).forEach(function(t) {
            var codec = String(t.Codec || "").toLowerCase(), ass = codec === "ass" || codec === "ssa", title;
            if (t.Type !== "Subtitle" || !(ass || /^(subrip|srt|webvtt|vtt|text|mov_text)$/.test(codec))) return;
            if (!t.IsExternal && inside) return;
            title = String(t.Title || "");
            if (t.IsForced && !/forc|форс|надпис/i.test(title)) title += " forced";
            if (t.IsHearingImpaired && !/sdh|глух/i.test(title)) title += " SDH";
            jfPush(me.base + "/Videos/" + me.id + "/" + me.ms + "/Subtitles/" + t.Index + "/Stream." + (ass ? "ass" : "srt") + "?ApiKey=" + me.key, {
                jf: true,
                title: title.trim(),
                lang: t.Language && t.Language !== "und" ? t.Language : "",
                ass: ass
            });
            n++;
        });
        hud("jellyfin: external subs " + n + (me.converted ? ", converted stream" : ""));
        extArrived();
    }
    function jfLoad() {
        var me = jf;
        if (!me) return;
        if (jfInfo[me.id]) return jfApply(me, jfInfo[me.id]);
        fetch(me.base + "/Items/" + me.id + "?ApiKey=" + me.key + (me.user ? "&UserId=" + me.user : "")).then(function(r) {
            if (!r.ok) throw new Error("http " + r.status);
            return r.json();
        }).then(function(item) {
            jfInfo[me.id] = item;
            if (jf === me) jfApply(me, item);
        }).catch(function(e) {
            hud("jellyfin err: " + (e && e.message));
            if (jf === me) jfFallback();
        });
    }
