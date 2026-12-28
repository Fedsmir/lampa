/*
 * lampa_fixes.js — мелкие исправления Lampa. Версия 1.1.0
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
 * Каждое исправление включается отдельно: Настройки → Исправления Lampa.
 */
(function () {
    'use strict';

    if (window.lampa_fixes_plugin) return;
    window.lampa_fixes_plugin = '1.1.0';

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
                description: 'Строка над списком раздач с последней серией. Если серия досмотрена, выбирается следующая. Версия плагина ' + window.lampa_fixes_plugin
            }
        });
    }

    [settings, fixSeason, fixButton].forEach(function (run) {
        try { run(); } catch (e) { log(run.name, e && e.message); }
    });

    window.lampa_fixes_test = { seasonFrom: seasonFrom };
})();
