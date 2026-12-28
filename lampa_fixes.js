/*
 * lampa_fixes.js — мелкие исправления Lampa. Версия 1.3.0
 *
 * 1. Сезон из названия раздачи.
 *    Lampa ищет номер сезона только в имени файла и папки, а если не нашла — ставит сезон 1.
 *    Из-за этого у раздач вида «... (ТВ-2) / Di Er Ji - 01.mkv» описания, прогресс и пропуск
 *    заставок берутся от первого сезона. Здесь номер дополнительно ищется в путях файлов
 *    (ТВ-2, 2nd Season, Di Er Ji, 第二季) и в названии раздачи.
 *
 * 2. Строка «Torrent ● Сезон ● Серия» над списком раздач.
 *    В Lampa это просто надпись. Здесь по нажатию открывается та же раздача на нужной серии:
 *    на последней, а если она досмотрена — на следующей. Серии, включённые в плеере кнопкой
 *    «далее» или автоматически, тоже запоминаются.
 *
 * 3. Начало серии.
 *    Если в раздаче перед каждой серией вклеены заставки сайтов, можно указать, на какой секунде
 *    серия начинается на самом деле: долгое нажатие на серию в списке файлов → «Начало серии».
 *    Вклейка будет пропускаться, а время из баз плагина «Пропуск заставок» сдвинется на неё же.
 *
 * 4. Названия дорожек на LG (вместо плагина Tracks.js).
 *    Телевизор ставит дорожку по умолчанию первой, а Lampa и Tracks.js подписывают дорожки в порядке
 *    файла, поэтому названия не совпадают со звуком. Здесь дорожки сверяются по языку, каналам и
 *    кодеку, а если телевизор их не сообщил — с учётом того, что дорожка по умолчанию идёт первой.
 *
 *    Там же, если включить: оригинальная озвучка по умолчанию, пока для фильма или сериала
 *    не выбрана другая дорожка (выбор запоминает плагин Track Remember).
 *
 * Каждое исправление включается отдельно: Настройки → Исправления Lampa.
 */
(function () {
    'use strict';

    if (window.lampa_fixes_plugin) return;
    window.lampa_fixes_plugin = '1.3.0';

    var COMPONENT = 'lampa_fixes';

    function log() {
        try { console.log.apply(console, ['LampaFixes'].concat([].slice.call(arguments))); } catch (e) {}
    }

    function enabled(name) {
        var v = Lampa.Storage.get(COMPONENT + '_' + name, true);
        return !(v === false || v === 'false');
    }

    /* ------------------------------ Определение сезона по строке ------------------------------ */

    var L = 'a-zа-яёіїєґ';                       // буквы; \b в JS не понимает кириллицу
    var CN = { yi: 1, er: 2, san: 3, si: 4, wu: 5, liu: 6, qi: 7, ba: 8, jiu: 9, shi: 10,
               '一': 1, '二': 2, '三': 3, '四': 4, '五': 5, '六': 6, '七': 7, '八': 8, '九': 9, '十': 10 };
    var EN = { first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9, tenth: 10 };
    var RU = { 'перв': 1, 'втор': 2, 'трет': 3, 'четверт': 4, 'четвёрт': 4, 'пят': 5, 'шест': 6, 'седьм': 7, 'восьм': 8, 'девят': 9, 'десят': 10 };
    var DASH = '[-\\u2010-\\u2015]';
    var SEASON = '(?:сезон|season|сезони)';

    function rx(s) { return new RegExp(s, 'i'); }

    // Несколько сезонов в одной раздаче — по названию нельзя понять, какой именно файл открыт
    var MULTI = [
        rx('(?:^|\\D)\\d{1,2}\\s*(?:' + DASH + '|,|\\+|&|и)\\s*\\d{1,2}\\s*(?:-?(?:й|ый|ой|ий|th|nd|rd))?\\s*' + SEASON),
        rx('(?:сезоны|сезони|seasons)\\s*:?\\s*\\d{1,2}\\s*(?:' + DASH + '|,|\\+|&|и)\\s*\\d'),
        // «сезон 1-2», но не «2 сезон: 1-12 серии» — там перед словом уже стоит номер
        rx('(?:^|[^\\d\\s])\\s*' + SEASON + '\\s*:?\\s*\\d{1,2}' + DASH + '\\d{1,2}(?!\\d)'),
        rx('(?:^|[^' + L + '0-9])s\\d{1,2}\\s*' + DASH + '\\s*s\\d{1,2}(?!\\d)'),
        rx('(?:^|[^' + L + '0-9])s\\d{1,2}' + DASH + '\\d{1,2}(?!\\d)'),
        rx('(?:^|[^' + L + '0-9])(?:тв|tv)-?\\d{1,2}\\s*(?:' + DASH + '|,|\\+|&|и)\\s*(?:тв|tv)?-?\\d{1,2}(?!\\d)')
    ];

    // Порядок важен: явное слово «сезон» надёжнее, чем «ТВ-2»
    var SINGLE = [
        [rx('(?:^|\\D)(\\d{1,2})\\s*(?:-?(?:й|ый|ой|ий|st|nd|rd|th))?\\s*' + SEASON + '(?![а-яё])')],
        [rx('(?:^|[^' + L + '])' + SEASON + '\\s*:?\\s*(\\d{1,2})(?!\\d)')],
        [rx('(?:^|[^' + L + '])(first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth)\\s+season'), EN],
        [rx('(?:^|[^' + L + '])(перв|втор|трет|четв[её]рт|пят|шест|седьм|восьм|девят|десят)[а-яё]*\\s+сезон'), RU],
        [rx('(?:^|[^' + L + '0-9])s(\\d{1,2})(?:\\s?e\\d|(?![' + L + '0-9]))')],
        [rx('(?:^|[^' + L + '0-9])(?:тв|tv)-(\\d{1,2})(?!\\d)')],
        [rx('(?:^|[^' + L + '])di[\\s._-]?(yi|er|san|si|wu|liu|qi|ba|jiu|shi)[\\s._-]?ji(?![' + L + '])'), CN],
        [/第\s*([一二三四五六七八九十]|\d{1,2})\s*[季期]/, CN]
    ];

    // Номер сезона из строки; null — не найден или в строке их несколько
    function seasonFrom(text) {
        var i, m, n;

        text = String(text || '').toLowerCase().replace(/^\[lampa\]\s*/, '').replace(/_/g, ' ');

        if (!text) return null;

        for (i = 0; i < MULTI.length; i++) if (MULTI[i].test(text)) return null;

        for (i = 0; i < SINGLE.length; i++) {
            m = text.match(SINGLE[i][0]);

            if (m) {
                n = SINGLE[i][1] && SINGLE[i][1][m[1]] || parseInt(m[1], 10);

                if (n > 0) return n;
            }
        }

        return null;
    }

    /* ------------------------------ Исправление сезона ------------------------------ */

    var EXTRA = rx('(?:^|[^' + L + '])(?:specials?|sp\\d+|ova|oad|ona \\d+|ncop|nced|creditless|extras?|bonus|menu|pv|trailers?|спешлы?|спэшлы?|бонусы?|трейлеры?)(?![' + L + '])');

    function fixSeason() {
        var T = Lampa.Torserver;

        if (!T || !T.parse || !T.files || !T.hash) return log('season: Lampa.Torserver не найден');

        var parse  = T.parse;
        var files  = T.files;
        var hash   = T.hash;
        var titles = {};       // хеш раздачи → название, под которым её открыли
        var opened = null;     // раздача, список файлов которой сейчас показывается

        T.hash = function (object, success) {
            var args = [].slice.call(arguments);

            args[1] = function (json) {
                try { if (json && json.hash && object && object.title) titles[json.hash] = object.title; } catch (e) {}

                return success && success.apply(this, arguments);
            };

            return hash.apply(this, args);
        };

        T.files = function (id, success) {
            var args = [].slice.call(arguments);

            args[1] = function (json) {
                try {
                    if (json && json.file_stats) {
                        opened = { titles: [titles[id], json.title, json.name], paths: {} };

                        json.file_stats.forEach(function (f) { opened.paths[f.path] = true; });
                    }
                } catch (e) { opened = null; }

                return success && success.apply(this, arguments);
            };

            return files.apply(this, args);
        };

        T.parse = function (data) {
            var result = parse.apply(this, arguments);

            try {
                if (enabled('season')) correct(data, result);
            } catch (e) { log('season', e && e.message); }

            return result;
        };

        // Lampa сама нашла номер в имени файла или папки? Без числа сезонов в карточке она ставит 0 вместо 1
        function guessed(data) {
            var copy = {}, movie = {}, k;

            for (k in data) copy[k] = data[k];
            for (k in data.movie) movie[k] = data.movie[k];

            movie.number_of_seasons = 0;
            copy.movie = movie;

            return parse.call(T, copy).season === 0;
        }

        function find(data) {
            var parts = data.path.split('/'), i, n;

            for (i = parts.length - 1; i >= 0; i--) {
                n = seasonFrom(i == parts.length - 1 ? parts[i].replace(/\.[^.]*$/, '') : parts[i]);

                if (n) return n;
            }

            if (opened && opened.paths[data.path]) {
                for (i = 0; i < opened.titles.length; i++) {
                    n = seasonFrom(opened.titles[i]);

                    if (n) return n;
                }
            }

            return null;
        }

        function correct(data, result) {
            var total = data && data.movie && parseInt(data.movie.number_of_seasons, 10);

            if (!total || total < 2 || !data.path || result.season !== 1) return;
            if (EXTRA.test(data.path.replace(/_/g, ' '))) return;
            if (!guessed(data)) return;

            var season = find(data);

            if (!season || season === 1 || season > total) return;

            // Хеш прогресса считает сама Lampa: подставляем папку, из которой она прочтёт нужный сезон
            var copy = {}, k, right;

            for (k in data) copy[k] = data[k];

            copy.path = 'Season ' + season + '/' + data.path.split('/').pop();

            right = parse.call(T, copy);

            if (right.season !== season || right.episode !== result.episode) return;

            result.season = season;

            // У vob/m2ts хеш строится из пути файла и от сезона не зависит
            if (!data.is_file) {
                result.hash        = right.hash;
                result.hash_string = right.hash_string;
            }
        }
    }

    /* ------------------------------ Строка «Torrent» ------------------------------ */

    function fixButton() {
        var T       = Lampa.Torserver;
        var MEMORY  = COMPONENT + '_last';  // какую раздачу смотрели: { ключ сериала: { hash, link, title, poster, time } }
        var HISTORY = 'online_watched_last'; // история самой Lampa, из неё нарисована строка
        var LIMIT   = 100;
        var links   = {};    // хеш раздачи → чем её открывали
        var shown   = [];    // раздачи, показанные в списке
        var resume  = null;  // серия, на которую надо встать, когда загрузится список файлов

        if (!T || !T.hash || !T.files || !Lampa.Torrent) return log('button: Lampa.Torrent не найден');

        function mode() { return Lampa.Storage.get(COMPONENT + '_button', 'list') + ''; }

        // Тот же ключ, что в Lampa (interaction/watched_history.js)
        function key(movie) {
            var name = movie && (movie.number_of_seasons ? movie.original_name : movie.original_title);

            return name ? Lampa.Utils.hash(name) : null;
        }

        function read(name) {
            var data = Lampa.Storage.get(name, '{}');

            return data && typeof data == 'object' ? data : {};
        }

        function remember(movie, hash, season, episode) {
            var id = key(movie), all, keys, info = links[hash] || {};

            if (!id || !hash) return;

            all = read(MEMORY);

            all[id] = {
                hash: hash,
                link: info.link || (all[id] && all[id].hash == hash ? all[id].link : ''),
                title: info.title || '',
                poster: movie.img || info.poster || '',
                time: Date.now()
            };

            keys = Object.keys(all).sort(function (a, b) { return (all[b].time || 0) - (all[a].time || 0); });
            keys.slice(LIMIT).forEach(function (k) { delete all[k]; });

            Lampa.Storage.set(MEMORY, all);

            // Lampa пишет в историю только серию, запущенную из списка файлов, но не следующие за ней
            var history = read(HISTORY), last = history[id] || {};

            if (last.balanser_name != 'Torrent' || last.season != season || last.episode != episode) {
                last.balanser_name = 'Torrent';

                delete last.voice_name;

                if (movie.number_of_seasons) {
                    last.season  = season;
                    last.episode = episode;
                }

                history[id] = last;

                Lampa.Storage.set(HISTORY, history);
            }

            paint(movie, last);
        }

        function current() {
            var active = Lampa.Activity.active();

            return active && active.component == 'torrents' && active.movie ? active : null;
        }

        function paint(movie, last) {
            var active = current();

            if (!active || key(active.movie) != key(movie)) return;

            var line = ['Torrent'];

            if (last.season)  line.push(Lampa.Lang.translate('torrent_serial_season') + ' ' + last.season);
            if (last.episode) line.push(Lampa.Lang.translate('torrent_serial_episode') + ' ' + last.episode);

            [].forEach.call(document.querySelectorAll('.watched-history__body'), function (body) {
                body.innerHTML = '';

                line.forEach(function (text) {
                    var span = document.createElement('span');

                    span.textContent = text;
                    body.appendChild(span);
                });
            });
        }

        /* Чем открывали раздачу */

        var hash = T.hash, files = T.files;

        T.hash = function (object, success) {
            var args = [].slice.call(arguments);

            args[1] = function (json) {
                try {
                    if (json && json.hash && object) links[json.hash] = { link: object.link || '', title: object.title || '', poster: object.poster || '' };
                } catch (e) {}

                return success && success.apply(this, arguments);
            };

            return hash.apply(this, args);
        };

        T.files = function (id, success) {
            var args = [].slice.call(arguments);

            args[1] = function (json) {
                try {
                    // «Мои торренты»: раздача открыта по хешу, ссылки нет
                    if (json && !links[id]) links[id] = { link: '', title: String(json.title || '').replace(/^\[LAMPA\]\s*/, ''), poster: json.poster || '' };
                } catch (e) {}

                return success && success.apply(this, arguments);
            };

            return files.apply(this, args);
        };

        Lampa.Player.listener.follow('start', function (data) {
            try {
                if (data && data.torrent_hash && data.card) remember(data.card, data.torrent_hash, data.season, data.episode);
            } catch (e) { log('button', e && e.message); }
        });

        Lampa.Listener.follow('torrent', function (e) {
            if (e.type != 'render') return;

            shown = shown.filter(function (a) { return document.body.contains(a.item[0]); });

            // Элемент попадёт на страницу сразу после события
            setTimeout(function () { shown.push({ element: e.element, item: e.item }); }, 0);
        });

        /* Список файлов: встать на нужную серию */

        Lampa.Listener.follow('torrent_file', function (e) {
            if (!resume) return;

            if (e.type == 'list_close') resume = null;
            else if (e.type == 'list_open') resume.items = [];
            else if (e.type == 'render' && resume.items) {
                resume.items.push({ element: e.element, item: e.item });

                if (resume.items.length == e.items.length) {
                    var ready = resume;

                    resume = null;

                    setTimeout(function () {
                        try { land(ready); } catch (err) { log('button', err && err.message); }
                    }, 10);
                }
            }
        });

        function land(ready) {
            var list = ready.items, i, index = -1, now;

            if (list.length == 1 && !ready.episode) index = 0;

            for (i = 0; i < list.length && index < 0; i++) {
                if (ready.episode && list[i].element.season == ready.season && list[i].element.episode == ready.episode) index = i;
            }

            if (index < 0) return;

            now = list[index].element;

            // Досмотрена — предлагаем следующую
            if (now.timeline && now.timeline.percent >= 90) {
                for (i = 0; i < list.length; i++) {
                    if (list[i].element.season == now.season && list[i].element.episode == now.episode + 1) break;
                }

                if (i == list.length) {
                    for (i = 0; i < list.length; i++) {
                        if (list[i].element.season == now.season + 1 && list[i].element.episode == 1) break;
                    }
                }

                if (i < list.length) index = i;
                else ready.mode = 'list';   // дальше серий нет: сразу запускать досмотренную не надо
            }

            var item = list[index].item;

            if (!document.body.contains(item[0])) return;

            Lampa.Controller.collectionFocus(item[0], Lampa.Modal.scroll().render());

            if (ready.mode == 'play') Lampa.Utils.trigger(item[0], 'hover:enter');
        }

        /* Нажатие на строку */

        function infohash(element) {
            var m = String(element.MagnetUri || element.Link || '').match(/btih:([a-z0-9]+)/i);

            return m ? m[1].toLowerCase() : '';
        }

        function say(text) { Lampa.Noty.show(text); }

        function press() {
            var active = current(), id = active && key(active.movie);

            if (!id) return;

            var last   = read(HISTORY)[id];
            var saved  = read(MEMORY)[id];
            var alive  = shown.filter(function (a) { return document.body.contains(a.item[0]); });
            var found;

            if (!last) return say('Этот фильм или сериал ещё не запускали');

            if (saved) {
                found = alive.filter(function (a) {
                    return infohash(a.element) == String(saved.hash).toLowerCase() || saved.link && (a.element.MagnetUri || a.element.Link) == saved.link;
                })[0];
            }
            else if (last.balanser_name == 'Torrent') {
                // Смотрели до установки плагина: выбираем среди отмеченных, если вариант один
                found = alive.filter(function (a) {
                    var seasons = a.element.general && a.element.general.seasons || [];

                    return a.element.viewed && (!last.season || seasons.indexOf(last.season) >= 0);
                });

                if (found.length != 1) return say('Откройте раздачу один раз из списка, дальше эта кнопка её запомнит');

                found = found[0];
            }
            else return say('В последний раз смотрели не через торрент');

            resume = { season: last.season, episode: last.episode, mode: mode() };

            // Раздача есть в списке — открываем её как обычно, иначе по сохранённой ссылке
            if (found) Lampa.Utils.trigger(found.item[0], 'hover:enter');
            else Lampa.Torrent.start({
                title: saved.title,
                Title: saved.title,
                MagnetUri: saved.link || 'magnet:?xt=urn:btih:' + saved.hash,
                poster: saved.poster
            }, active.movie);
        }

        // hover:enter не всплывает, но на фазе перехвата виден на документе
        document.addEventListener('hover:enter', function (e) {
            try {
                if (e.target && e.target.classList && e.target.classList.contains('watched-history') && mode() != 'off') press();
            } catch (err) { log('button', err && err.message); }
        }, true);
    }

    /* ------------------------------ Начало серии ------------------------------ */

    function fixStart() {
        var MEMORY  = COMPONENT + '_starts';      // { хеш раздачи: { start: секунды, time } }
        var SERIES  = 'skip_intro_series';        // «Пропуск заставок»: сдвиг таймкодов по сериалам
        var TAIL    = 'skip_intro_autoshift';     // «Пропуск заставок»: подгонка титров под длину файла
        var LIMIT   = 300;
        var STEPS   = [5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 75, 90, 120];
        var playing = null;                       // { id, start } — идёт видео с заданным началом
        var jump    = 0;                          // куда перейти после запуска; 0 — уже не нужно
        var S       = Lampa.Storage;

        function read() {
            var data = S.get(MEMORY, '{}');

            return data && typeof data == 'object' ? data : {};
        }

        function startOf(hash) {
            var item = hash && read()[hash];

            return item && item.start > 0 ? item.start : 0;
        }

        function save(hash, start) {
            var all = read(), keys;

            start = Math.max(0, Math.min(300, Math.round(start)));

            if (start) all[hash] = { start: start, time: Date.now() };
            else delete all[hash];

            keys = Object.keys(all).sort(function (a, b) { return (all[b].time || 0) - (all[a].time || 0); });
            keys.slice(LIMIT).forEach(function (k) { delete all[k]; });

            S.set(MEMORY, all);
        }

        function clock(sec) {
            sec = Math.round(sec);

            return Math.floor(sec / 60) + ':' + ('0' + sec % 60).slice(-2);
        }

        /* Меню серии */

        Lampa.Listener.follow('torrent_file', function (e) {
            if (e.type != 'onlong' || !e.menu || !e.element || !e.element.torrent_hash || !enabled('start')) return;

            var movie  = e.params && e.params.movie || {};
            var name   = movie.number_of_seasons ? 'Начало серии' : 'Начало фильма';
            var start  = startOf(e.element.torrent_hash);
            var parent = Lampa.Controller.enabled().name;

            e.menu.push({
                title: name + ': ' + (start ? clock(start) : 'не задано'),
                subtitle: 'Пропускать вклеенные заставки во всей раздаче',
                onSelect: function () { choose(e.element, name, parent); }
            });
        });

        function choose(element, name, parent) {
            var hash  = element.torrent_hash;
            var start = startOf(hash);
            var time  = Math.round(element.timeline && element.timeline.time || 0);
            var items = [];

            function add(title, value, again) {
                items.push({
                    title: title,
                    selected: !again && value == start,
                    onSelect: function () {
                        save(hash, value);

                        if (again) choose(element, name, parent);
                        else {
                            Lampa.Controller.toggle(parent);
                            Lampa.Noty.show(value ? name + ': ' + clock(value) + ', для всей раздачи' : name + ': не задано');
                        }
                    }
                });
            }

            if (time >= 3 && time <= 300) add('Где остановились: ' + clock(time), time);

            if (start) {
                add('Раньше на 1 секунду', start - 1, true);
                add('Позже на 1 секунду', start + 1, true);
            }

            add('Не задано', 0);

            STEPS.concat(start && STEPS.indexOf(start) < 0 ? start : []).sort(function (a, b) { return a - b; })
                .forEach(function (v) { add(clock(v), v); });

            Lampa.Select.show({
                title: name + (start ? ': ' + clock(start) : ''),
                items: items,
                onBack: function () { Lampa.Controller.toggle(parent); }
            });
        }

        /* Переход к началу */

        function begin(data) {
            var card  = data && data.card;
            var start = data && enabled('start') ? startOf(data.torrent_hash) : 0;

            jump    = start;
            playing = start && card && card.id ? { id: seriesId(card), start: start } : null;
        }

        // «create» приходит раньше «start»: к моменту, когда «Пропуск заставок» читает сдвиг, он уже известен
        Lampa.Player.listener.follow('create', function (e) { guard(function () { begin(e && e.data); }); });
        Lampa.Player.listener.follow('start', function (data) { guard(function () { begin(data); }); });
        Lampa.Player.listener.follow('destroy', function () { playing = null; jump = 0; });

        Lampa.PlayerVideo.listener.follow('timeupdate', function (e) {
            if (!jump) return;

            guard(function () {
                var video = Lampa.PlayerVideo.video();
                var data  = Lampa.Player.playdata ? Lampa.Player.playdata() : null;
                var line  = data && data.timeline;
                var to    = jump;

                // Lampa ещё спрашивает, продолжить ли просмотр
                if (!video || line && line.waiting_for_user || !(e.duration > 0)) return;

                jump = 0;

                // Продолжили с сохранённого места или файл слишком короткий
                if (video.currentTime >= to - 0.5 || e.duration < to + 60) return;

                Lampa.PlayerVideo.to(to);
            });
        });

        /* Сдвиг для «Пропуска заставок»: пока идёт такое видео, плагин видит сдвиг сериала, увеличенный
           на начало серии. В хранилище ничего не меняется, поэтому на другие раздачи это не влияет */

        // Ключ как в «Пропуске заставок» (Logic.seriesId)
        function seriesId(card) {
            if (!card.source || card.source == 'tmdb' || card.source == 'cub') return String(card.id);

            return String(card.source).replace(/[^A-Za-z0-9]/g, '') + '-' + String(card.id).replace(/[^A-Za-z0-9]/g, '');
        }

        function shifted(all, delta) {
            var copy = {}, k, item, shift;

            if (all && typeof all == 'object') for (k in all) copy[k] = all[k];

            item  = copy[playing.id] || {};
            shift = Math.round(((parseFloat(item.shift) || 0) + delta) * 10) / 10;

            if (!shift && (!item.mode || item.mode == 'default')) delete copy[playing.id];
            else copy[playing.id] = { mode: item.mode || 'default', shift: shift, t: item.t || Date.now() };

            return copy;
        }

        var get = S.get, field = S.field, set = S.set;

        S.get = function (name) {
            var value = get.apply(this, arguments);

            if (playing && name === SERIES) return shifted(value, playing.start);
            if (playing && name === TAIL)   return false;   // иначе титры сдвинутся дважды

            return value;
        };

        S.field = function (name) {
            if (playing && name === TAIL) return false;

            return field.apply(this, arguments);
        };

        S.set = function (name, value) {
            var args = [].slice.call(arguments);

            // Сдвиг поменяли в меню плеера: сохраняем без нашей прибавки
            if (playing && name === SERIES) args[1] = shifted(value, -playing.start);

            return set.apply(this, args);
        };
    }

    /* ------------------------------ Названия дорожек ------------------------------ */

    function fixTracks() {
        var work = null;   // идёт торрент на webOS: { data, audio, subs, tv, tvsubs }

        var LANG = { ru: 'rus', en: 'eng', ja: 'jpn', jp: 'jpn', zh: 'chi', zho: 'chi', cn: 'chi', cmn: 'chi', yue: 'chi', ko: 'kor', uk: 'ukr', ua: 'ukr',
                     es: 'spa', fr: 'fre', fra: 'fre', de: 'ger', deu: 'ger', it: 'ita', pt: 'por', pl: 'pol', cs: 'cze', ces: 'cze', nl: 'dut', nld: 'dut',
                     be: 'bel', kk: 'kaz', tr: 'tur', sv: 'swe', no: 'nor', da: 'dan', fi: 'fin', hu: 'hun', he: 'heb', hi: 'hin', ar: 'ara' };

        function isWebos() { return Lampa.Platform && Lampa.Platform.is && Lampa.Platform.is('webos'); }

        function lang(value) {
            value = String(value || '').toLowerCase().split(/[-_]/)[0];

            if (value == 'und' || value == '(null)' || value == 'null' || value == 'mul') return '';

            return LANG[value] || value;
        }

        function codec(value) {
            value = String(value || '').toLowerCase().replace(/^audio\/(x-)?/, '').replace(/[^a-z0-9]/g, '');

            if (/^(eac3|ec3|ac3plus|ddp|ddplus|dolbydigitalplus)/.test(value)) return 'eac3';
            if (/^(ac3|dolbydigital|dd)/.test(value)) return 'ac3';
            if (/^(dts|dca)/.test(value))             return 'dts';
            if (/^(truehd|mlp)/.test(value))          return 'truehd';
            if (/^(aac|mp4a|heaac)/.test(value))      return 'aac';
            if (/^(pcm|lpcm)/.test(value))            return 'pcm';

            return value;
        }

        function tag(stream, name) {
            var tags = stream.tags || {};

            return tags[name] || tags[name.toUpperCase()] || '';
        }

        function title(stream) {
            var text = String(tag(stream, 'title') || tag(stream, 'handler_name')).trim();

            return /^(sound|audio|subtitle)\s*handler$/i.test(text) ? '' : text;
        }

        function only(streams, type) {
            return (Array.isArray(streams) ? streams : []).filter(function (a) { return a && a.codec_type == type; });
        }

        function defaultFirst(streams) {
            var first = streams.filter(function (a) { return a.disposition && a.disposition['default']; })[0];

            return first ? [first].concat(streams.filter(function (a) { return a !== first; })) : streams.slice();
        }

        // Телевизор не показывает дорожки, которые не умеет играть: убираем их, пока количество не сойдётся
        function playable(streams, count, drops) {
            var i, list = streams;

            for (i = 0; i <= drops.length; i++) {
                if (list.length == count) return list;
                if (i < drops.length) list = streams.filter(function (a) { return drops[i].indexOf(a.codec_name) < 0; });
            }

            return null;
        }

        // Признак годится для сверки, если набор значений у телевизора и в файле одинаковый и в нём есть различия
        function useful(a, b) {
            var x = a.slice().sort().join('|'), distinct = {};

            a.forEach(function (v) { distinct[v] = 1; });

            return x === b.slice().sort().join('|') && Object.keys(distinct).length > 1;
        }

        function match(pool, facts) {
            var keys = [
                { weight: 4, tv: function (t) { return t.lang; },     file: function (a) { return lang(tag(a, 'language')); } },
                { weight: 2, tv: function (t) { return t.channels; }, file: function (a) { return a.channels ? String(a.channels) : ''; } },
                { weight: 1, tv: function (t) { return t.codec; },    file: function (a) { return codec(a.codec_name); } }
            ].filter(function (k) { return useful(facts.map(k.tv), pool.map(k.file)); });

            pool = pool.slice();

            return facts.map(function (t) {
                var best = 0, top = -1;

                pool.forEach(function (a, i) {
                    var score = 0;

                    keys.forEach(function (k) { if (k.tv(t) === k.file(a)) score += k.weight; });

                    if (score > top) { top = score; best = i; }
                });

                return pool.splice(best, 1)[0];
            });
        }

        // Что сообщил сам телевизор. Запоминаем до того, как подпишем дорожку
        function fact(track) {
            if (!track.__lampa_fixes_tv) {
                Object.defineProperty(track, '__lampa_fixes_tv', {
                    value: { lang: lang(track.language), channels: track.channels ? String(track.channels) : '', codec: codec(track.codec) }
                });
            }

            return track.__lampa_fixes_tv;
        }

        // Tracks.js, если его не удалили, через мгновение перепишет подписи по-своему, поэтому запись не пропускаем
        function sign(track, name, value) {
            var hidden = '__lampa_fixes_' + name;

            if (!Object.prototype.hasOwnProperty.call(track, hidden)) {
                Object.defineProperty(track, hidden, { value: value, writable: true });
                Object.defineProperty(track, name, { get: function () { return track[hidden]; }, set: function () {}, enumerable: true, configurable: true });
            }
            else track[hidden] = value;
        }

        function describe(stream) {
            return {
                language: tag(stream, 'language'),
                label: title(stream),
                extra: { channels: String(stream.channel_layout || stream.channels || '').replace(/\s*\(side\)/i, '').replace(/^stereo$/i, '2.0').replace(/^mono$/i, '1.0'), fourCC: stream.codec_name || '' }
            };
        }

        // Список подписей меняем на месте: на него уже ссылаются панель плеера и другие плагины
        function translate(streams) {
            var data = work.data, list;

            if (!data.translate || typeof data.translate != 'object') data.translate = {};
            if (!Array.isArray(data.translate.tracks)) data.translate.tracks = [];

            list = data.translate.tracks;
            list.length = 0;

            streams.forEach(function (a) { list.push(describe(a)); });
        }

        function applyAudio() {
            var list = work.audio, ready;

            if (!work.tv) return list.length && translate(defaultFirst(list));
            if (!list.length) return;

            ready = playable(list, work.tv.length, [['truehd', 'mlp'], ['truehd', 'mlp', 'dts'], ['dts']]);

            // Не сошлось: лучше показать то, что знает телевизор, чем чужие названия
            if (!ready) return translate([]);

            ready = match(defaultFirst(ready), work.tv.map(fact));

            ready.forEach(function (stream, i) {
                sign(work.tv[i], 'language', tag(stream, 'language'));
                sign(work.tv[i], 'label', title(stream));
            });

            translate(ready);
        }

        // Оригинальная озвучка, если дорожку не выбрал ни пользователь, ни Track Remember
        function original() {
            var mine = work;

            if (!mine || !mine.tv || Lampa.Storage.get(COMPONENT + '_original', false) + '' !== 'true') return;

            setTimeout(function () {
                guard(function () {
                    var card = mine.data.card || {}, need = lang(card.original_language), now, target;

                    if (work !== mine || !need) return;

                    now = mine.tv.filter(function (t) { return t.selected; })[0];

                    if (now && now !== mine.chosen) return;

                    target = mine.tv.filter(function (t) { return lang(t.language) == need && !/коммент|comment/i.test(t.label || ''); })[0];

                    // Первая дорожка и так играет
                    if (!target || !now && target === mine.tv[0]) return;

                    mine.tv.forEach(function (t) { t.selected = false; });

                    target.enabled  = true;
                    target.selected = true;
                    mine.chosen     = target;
                });
            }, 300);
        }

        function applySubs() {
            var tv = work.tvsubs, list = work.subs, ready;

            if (!tv || !list.length) return;

            tv = tv.filter(function (a) { return a.index !== -1; });

            ready = playable(list, tv.length, [['hdmv_pgs_subtitle'], ['hdmv_pgs_subtitle', 'dvd_subtitle', 'dvb_subtitle']]);

            if (!ready) return;

            match(ready, tv.map(fact)).forEach(function (stream, i) {
                sign(tv[i], 'language', tag(stream, 'language'));
                sign(tv[i], 'label', title(stream));
            });
        }

        /* Данные о дорожках: от парсера сразу, от TorrServer — точнее, но позже */

        function probe(url, hash, call) {
            var base  = String(url || '').match(/^(https?:\/\/[^\/?#]+(?:\/[^?#]*?)?)\/(?:stream|play)(?:\/|\?|$)/);
            var index = String(url || '').match(/[?&]index=(\d+)/);
            var auth  = null, xhr;

            if (!base || !index || !hash) return;

            if (Lampa.Storage.field('torrserver_auth')) {
                auth = 'Basic ' + btoa(unescape(encodeURIComponent(Lampa.Storage.get('torrserver_login', '') + ':' + (Lampa.Storage.value ? Lampa.Storage.value('torrserver_password', '') : Lampa.Storage.get('torrserver_password', '')))));
            }

            function done(json) { if (json && Array.isArray(json.streams)) guard(function () { call(json.streams); }); }

            // «Пропуск заставок» спрашивает то же самое — берём из его кэша, чтобы не запускать ffprobe дважды
            if (window.__lampa_ffp__ && typeof window.__lampa_ffp__.get == 'function') {
                window.__lampa_ffp__.get(base[1], hash.toLowerCase(), parseInt(index[1], 10), auth, 30000).then(function (r) { if (r && r.status == 200) done(r.json); }, function () {});

                return;
            }

            xhr = new XMLHttpRequest();
            xhr.open('GET', base[1] + '/ffp/' + hash + '/' + index[1], true);
            xhr.timeout = 30000;

            if (auth) xhr.setRequestHeader('Authorization', auth);

            xhr.onload = function () {
                var json = null;

                try { json = JSON.parse(xhr.responseText); } catch (e) {}

                if (xhr.status == 200) done(json);
            };

            xhr.send();
        }

        function begin(data) {
            work = null;

            if (!data || !data.torrent_hash || data.voiceovers || !enabled('tracks') || !isWebos()) return;
            if (!/\/(stream|play)(\/|\?)/.test(String(data.url))) return;

            var mine = work = { data: data, audio: only(data.ffprobe, 'audio'), subs: only(data.ffprobe, 'subtitle'), tv: null, tvsubs: null };

            applyAudio();

            // Парсер описывает один файл раздачи, у остальных серий дорожки могут быть другими
            if (mine.audio.length && !data.episode) return;

            probe(data.url, data.torrent_hash, function (streams) {
                if (work !== mine || !only(streams, 'audio').length) return;

                mine.audio = only(streams, 'audio');
                mine.subs  = only(streams, 'subtitle');

                applyAudio();
                applySubs();

                // Сообщаем панели и Track Remember, что подписи уточнились
                if (Lampa.PlayerPanel && Lampa.PlayerPanel.updateTranslate && data.translate) Lampa.PlayerPanel.updateTranslate('tracks', data.translate.tracks);

                original();
            });
        }

        Lampa.Player.listener.follow('create', function (e) { guard(function () { begin(e && e.data); }); });
        Lampa.Player.listener.follow('destroy', function () { work = null; });

        // Подписываем дорожки раньше, чем их получат остальные плагины
        var bus = Lampa.PlayerVideo.listener, send = bus.send;

        bus.send = function (type, e) {
            if (work && e) {
                guard(function () {
                    if (type == 'webos_tracks' && e.tracks) { work.tv = [].slice.call(e.tracks); applyAudio(); }
                    if (type == 'webos_subs' && e.subs)     { work.tvsubs = [].slice.call(e.subs); applySubs(); }
                });
            }

            var result = send.apply(this, arguments);

            if (work && type == 'webos_tracks') guard(original);

            return result;
        };

        /* Сведения о дорожках под единственным файлом раздачи */

        var opened = false;

        Lampa.Listener.follow('torrent_file', function (e) {
            if (e.type == 'list_open')  opened = true;
            if (e.type == 'list_close') opened = false;

            if (e.type != 'render' || !opened || !e.items || e.items.length != 1 || !enabled('tracks')) return;

            setTimeout(function () {
                // Tracks.js ещё установлен и уже показывает то же самое
                if (e.item.next('.tracks-loading,.tracks-metainfo').length) return;

                guard(function () {
                    var ready = only(e.element.ffprobe, 'audio').length ? e.element.ffprobe : null;

                    if (ready) info(e, ready);
                    else probe(e.element.url, e.element.torrent_hash, function (streams) { info(e, streams); });
                });
            }, 300);
        });

        function rate(stream, big) {
            var bits = parseInt(stream.bit_rate || tag(stream, 'BPS') || tag(stream, 'BPS-eng'), 10);

            if (!bits) return '';

            return big ? Math.round(bits / 1000000) + ' ' + Lampa.Lang.translate('speed_mb') : Math.round(bits / 1000) + ' ' + Lampa.Lang.translate('speed_kb');
        }

        function info(e, streams) {
            if (!opened || !document.body.contains(e.item[0])) return;

            var html = document.createElement('div');

            html.className = 'lampa-fixes-info';

            function block(name, rows) {
                if (!rows.length) return;

                var head = document.createElement('div');

                head.className = 'lampa-fixes-info__title';
                head.textContent = Lampa.Lang.translate(name);
                html.appendChild(head);

                rows.forEach(function (cells) {
                    var row = document.createElement('div');

                    row.className = 'lampa-fixes-info__row selector';

                    cells.forEach(function (text, i) {
                        var cell = document.createElement('div');

                        if (i == 1) cell.className = 'wide';

                        cell.textContent = text;
                        row.appendChild(cell);
                    });

                    $(row).on('hover:focus', function () { Lampa.Modal.scroll().update($(row)); });
                    html.appendChild(row);
                });
            }

            function names(s) {
                return { subrip: 'SRT', hdmv_pgs_subtitle: 'PGS', mov_text: 'MOV TEXT' }[s.codec_name] || String(s.codec_name || '').toUpperCase();
            }

            block('extensions_hpu_video', only(streams, 'video').slice(0, 1).map(function (s) { return [s.width && s.height ? s.width + '×' + s.height : '', '', names(s), rate(s, true)]; }));
            block('player_tracks', only(streams, 'audio').map(function (s, i) { return [(i + 1) + '  ' + tag(s, 'language').toUpperCase(), title(s), names(s), describe(s).extra.channels, rate(s)]; }));
            block('player_subs', only(streams, 'subtitle').map(function (s, i) { return [(i + 1) + '  ' + tag(s, 'language').toUpperCase(), title(s), names(s)]; }));

            if (!html.children.length) return;

            e.item.after(html);

            if (Lampa.Controller.enabled().name == 'modal') Lampa.Controller.toggle('modal');
        }

        $('body').append('<style>.lampa-fixes-info__title{margin:1.2em 0 .6em;opacity:.5;font-weight:600}.lampa-fixes-info__row{display:flex;background:rgba(0,0,0,.22);border-radius:.3em;padding:.9em 1em;margin-bottom:.6em;line-height:1.2}.lampa-fixes-info__row.focus{background:rgba(255,255,255,.1)}.lampa-fixes-info__row>div{flex-shrink:0;margin-right:1.4em}.lampa-fixes-info__row>div:last-child{margin-right:0}.lampa-fixes-info__row>.wide{flex:1 1 0;min-width:0;overflow:hidden;text-overflow:ellipsis}</style>');
    }

    function guard(run) {
        try { run(); } catch (e) { log(e && e.message); }
    }

    /* ------------------------------ Настройки и запуск ------------------------------ */

    function settings() {
        Lampa.SettingsApi.addComponent({
            component: COMPONENT,
            name: 'Исправления Lampa',
            icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" xmlns="http://www.w3.org/2000/svg"><path d="M14.7 6.3a4 4 0 0 0-5.4 5.2L3 17.8V21h3.2l6.3-6.3a4 4 0 0 0 5.2-5.4l-2.5 2.5-2.4-.6-.6-2.4z"/></svg>'
        });

        Lampa.SettingsApi.addParam({
            component: COMPONENT,
            param: { name: COMPONENT + '_season', type: 'trigger', default: true },
            field: {
                name: 'Сезон из названия раздачи',
                description: 'Если в именах файлов нет номера сезона, брать его из названия раздачи, а не ставить первый'
            }
        });

        Lampa.SettingsApi.addParam({
            component: COMPONENT,
            param: {
                name: COMPONENT + '_button',
                type: 'select',
                values: { list: 'Открыть раздачу на нужной серии', play: 'Сразу запустить серию', off: 'Ничего не делать' },
                default: 'list'
            },
            field: {
                name: 'Нажатие на строку «Torrent»',
                description: 'Строка над списком раздач с последней серией. Если серия досмотрена, выбирается следующая'
            }
        });

        Lampa.SettingsApi.addParam({
            component: COMPONENT,
            param: { name: COMPONENT + '_start', type: 'trigger', default: true },
            field: {
                name: 'Начало серии',
                description: 'Пропускать заставки, вклеенные перед серией. Задаётся для раздачи: долгое нажатие на серию в списке файлов → «Начало серии»'
            }
        });

        Lampa.SettingsApi.addParam({
            component: COMPONENT,
            param: { name: COMPONENT + '_tracks', type: 'trigger', default: true },
            field: {
                name: 'Названия дорожек на LG',
                description: 'Подписывать звуковые дорожки в том порядке, в котором их даёт телевизор. Заменяет плагин Tracks.js'
            }
        });

        Lampa.SettingsApi.addParam({
            component: COMPONENT,
            param: { name: COMPONENT + '_original', type: 'trigger', default: false },
            field: {
                name: 'Оригинальная озвучка по умолчанию',
                description: 'На LG включать дорожку на языке оригинала, пока вы не выбрали другую. Версия плагина ' + window.lampa_fixes_plugin
            }
        });
    }

    [settings, fixSeason, fixButton, fixStart, fixTracks].forEach(function (run) {
        try { run(); } catch (e) { log(run.name, e && e.message); }
    });

    window.lampa_fixes_test = { seasonFrom: seasonFrom };
})();
