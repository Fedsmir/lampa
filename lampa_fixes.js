/*
 * lampa_fixes.js — мелкие исправления Lampa. Версия 1.4.1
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
 * 5. Видео с сервера Jellyfin без пережатия.
 *    Плагин Jellyfin либо просит файл целиком, либо всегда требует H.264 и AAC. Здесь, как в приложении
 *    Jellyfin: если телевизор умеет выбранный звук, играет исходный файл, а если нет (DTS, TrueHD),
 *    видео копируется и преобразуется только звук. Если так не пошло — возвращается поток плагина.
 *    Пока видео идёт без пережатия, «Авто» качество не меняет: оно и так исходное, а понижение
 *    включило бы пережатие. Выбор качества в меню работает как раньше.
 *    Там же короткие HLS-сегменты, как в приложении: без них плеер зависает при просмотре не с начала.
 *
 * Каждое исправление включается отдельно: Настройки → Исправления Lampa.
 */
(function () {
    'use strict';

    if (window.lampa_fixes_plugin) return;
    window.lampa_fixes_plugin = '1.4.1';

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

    /* ---------- 5. Jellyfin: видео без пережатия ---------- */

    function fixJellyfin() {
        var video = Lampa.PlayerVideo;
        if (!video || typeof video.url !== 'function') return;

        var original = video.url;
        var MARK = '&LampaFixes=reserve'; // метка запасного адреса: его не трогаем
        var failed = {};            // серии, у которых поток без пережатия не пошёл
        var known = {};             // подробности о файлах: id -> MediaSources
        var now = null;             // что играет: {id, src, height, first, full}
        var session = null;         // преобразование, запущенное нами, а не плагином

        function parse(src) {
            var m = /^(https?:\/\/[^?#]*?)\/Videos\/([^\/?#]+)\/(stream|master\.m3u8|main\.m3u8)\?([^#]*)/i.exec(src || '');
            if (!m) return null;
            var p = { base: m[1], id: m[2], file: !/m3u8/i.test(m[3]), order: [], q: {} };
            m[4].split('&').forEach(function (part) {
                var i = part.indexOf('=');
                if (i < 1) return;
                var name = part.slice(0, i), low = name.toLowerCase();
                if (!(low in p.q)) p.order.push(name);
                p.q[low] = part.slice(i + 1);
            });
            if (!p.q.apikey && !p.q.api_key) return null;
            // /stream без Static=true — преобразование в WebM, его не трогаем
            if (p.file && !/^true$/i.test(p.q['static'] || '')) return null;
            return p;
        }

        function build(p, path) {
            return p.base + '/Videos/' + p.id + '/' + path + '?' + p.order.filter(function (name) {
                return p.q[name.toLowerCase()] !== undefined;
            }).map(function (name) { return name + '=' + p.q[name.toLowerCase()]; }).join('&');
        }

        function put(p, name, value) {
            var low = name.toLowerCase();
            if (!p.order.some(function (n) { return n.toLowerCase() === low; })) p.order.push(name);
            p.q[low] = value === undefined ? undefined : String(value);
        }

        function same(a, b) {
            return String(a || '').replace(/-/g, '').toLowerCase() === String(b || '').replace(/-/g, '').toLowerCase();
        }

        function data() {
            try { return Lampa.Player.playdata() || {}; } catch (e) { return {}; }
        }

        // Что известно о файле: видео, выбранная дорожка и та, которую телевизор включит сам
        function about(p) {
            var movie = data().movie, list = known[p.id];
            if (!list && movie && same(movie.Id, p.id)) list = movie.MediaSources;
            if (!list || !list.length) return null;
            var ms = list.filter(function (x) { return same(x.Id, p.q.mediasourceid); })[0] || list[0];
            var all = ms.MediaStreams || [];
            var audio = all.filter(function (x) { return x.Type === 'Audio'; });
            var picture = all.filter(function (x) { return x.Type === 'Video' && !/^(mjpeg|png|bmp|gif)$/i.test(x.Codec || ''); })[0];
            if (!picture) return null;
            var main = audio.filter(function (x) { return x.IsDefault; })[0] || audio[0] || null;
            var asked = p.q.audiostreamindex;
            var chosen = asked === undefined ? main : audio.filter(function (x) { return String(x.Index) === asked; })[0] || main;
            return { container: ms.Container || '', video: picture, main: main, audio: chosen };
        }

        function can(type) {
            try { return !!String(document.createElement('video').canPlayType(type) || '').replace(/no/, ''); } catch (e) { return false; }
        }

        // Те же форматы, что приложение Jellyfin отдаёт LG без преобразования
        function soundOk(a) {
            var c = String(a && a.Codec || '').toLowerCase();
            if (!a || /^(aac|ac3|eac3|mp3|mp2|pcm_s16le|pcm_s24le)$/.test(c)) return true;
            if (c === 'opus') return can('audio/webm; codecs="opus"');
            if (c === 'flac') return (a.Channels || 2) <= 2 && can('audio/flac');
            return false;
        }

        function fileOk(info) {
            var c = String(info.video.Codec || '').toLowerCase();
            if (!/mkv|matroska|webm|mp4|m4v|mov|ts/i.test(info.container)) return false;
            if (c === 'h264') return (info.video.BitDepth || 8) <= 8;
            return /^(hevc|av1|vp9|mpeg2video|vc1)$/.test(c);
        }

        // Какое видео примет HLS-плеер: остальное сервер переведёт в H.264
        function codecs() {
            var list = ['h264'], test = window.MediaSource && MediaSource.isTypeSupported ? function (t) {
                try { return MediaSource.isTypeSupported(t); } catch (e) { return false; }
            } : can;
            if (test('video/mp4; codecs="hvc1.2.4.L153.B0"')) list.push('hevc');
            if (test('video/mp4; codecs="av01.0.12M.10"')) list.push('av1');
            if (test('video/mp4; codecs="vp09.02.51.10"')) list.push('vp9');
            return list;
        }

        function uid() {
            return 'lampa-fixes-' + Date.now() + '-' + Math.floor(Math.random() * 1e6);
        }

        // Видео копируется, звук — в AAC. Готовый AAC сервер тоже копирует
        function copyUrl(p, info) {
            if (p.file) {
                put(p, 'Static', undefined);
                put(p, 'StartTimeTicks', undefined);
                put(p, 'AudioCodec', 'aac');
                put(p, 'TranscodingProtocol', 'hls');
                put(p, 'MinSegments', 1);
                put(p, 'BreakOnNonKeyFrames', 'false');
                put(p, 'TranscodingMaxAudioChannels', 6);
                put(p, 'PlaySessionId', uid());
                put(p, 'h264-profile', 'high,main,baseline,constrainedbaseline');
                session = { base: p.base, device: p.q.deviceid || '', id: p.q.playsessionid, key: p.q.apikey || p.q.api_key };
            }
            put(p, 'VideoCodec', codecs().join(','));
            put(p, 'TranscodingContainer', 'mp4');
            put(p, 'SegmentContainer', 'mp4');
            put(p, 'MaxStreamingBitrate', 200000000);
            put(p, 'MaxStaticBitrate', 200000000);
            put(p, 'VideoBitrate', 200000000);
            put(p, 'AudioBitrate', 640000);
            put(p, 'MaxWidth', 4096);
            put(p, 'MaxHeight', 2304);
            put(p, 'h264-level', 52);
            put(p, 'hevc-profile', 'main,main10');
            put(p, 'hevc-level', 183);
            // Dolby Vision без совместимого слоя (профиль 5) плеер покажет с неверными цветами, пусть преобразует сервер
            put(p, 'hevc-rangetype', 'SDR,HDR10,HDR10Plus,HLG,DOVIWithSDR,DOVIWithHDR10,DOVIWithHLG,DOVIWithHDR10Plus,DOVIWithEL,DOVIWithELHDR10Plus,DOVIInvalid');
            // без номера сервер берёт первую дорожку, а в меню отмечена дорожка по умолчанию
            if (p.q.audiostreamindex === undefined && info && info.audio) put(p, 'AudioStreamIndex', info.audio.Index);
            return build(p, 'main.m3u8');
        }

        function fileUrl(p) {
            var out = { base: p.base, id: p.id, order: [], q: {} };
            ['DeviceId', 'MediaSourceId', 'ApiKey', 'api_key', 'UserId'].forEach(function (name) {
                if (p.q[name.toLowerCase()] !== undefined) put(out, name, p.q[name.toLowerCase()]);
            });
            put(out, 'Static', 'true');
            return build(out, 'stream');
        }

        // Короткие сегменты: то же, что делает галочка в приложении
        function shorten(src) {
            if (!enabled('jf_short') || !/\.m3u8\?/i.test(src)) return src;
            var p = parse(src);
            if (!p) return src;
            put(p, 'SegmentLength', 1);
            return build(p, /\/master\.m3u8\?/i.test(src) ? 'master.m3u8' : 'main.m3u8');
        }

        function choose(src, change) {
            var p = parse(src), d = data(), info, height, out, how = 'plain';
            if (!p) { now = null; return { src: src }; }
            info = about(p);
            height = parseInt(p.q.maxheight, 10) || 0;

            if (!change || !now || now.id !== p.id) now = { id: p.id, height: height, first: height, full: true };
            else if (height !== now.height) {
                // выбрали другое качество: полное — без пережатия, меньшее — сжимать, как просили
                now.full = height >= (info && info.video.Height || now.first);
                now.height = height;
            }
            now.src = src;

            if (enabled('jf') && now.full && !failed[p.id]) {
                if (info && fileOk(info) && soundOk(info.audio) && (!info.main || !info.audio || info.audio.Index === info.main.Index)) how = 'file';
                else if (!p.file || info && !soundOk(info.audio)) how = 'copy';
            }

            if (how === 'plain') out = src;
            else out = how === 'file' ? fileUrl(p) : copyUrl(p, info);
            log('jellyfin', how, info ? (info.video.Codec + ' + ' + (info.audio && info.audio.Codec)) : 'нет сведений');
            return { src: how === 'file' ? out : shorten(out), how: how, id: p.id, data: d };
        }

        function stopSession() {
            var s = session;
            session = null;
            if (!s) return;
            try {
                fetch(s.base + '/Videos/ActiveEncodings?DeviceId=' + s.device + '&PlaySessionId=' + s.id + '&ApiKey=' + s.key, { method: 'DELETE' }).catch(function () {});
            } catch (e) {}
        }

        video.url = function (src, change) {
            var r = null, d;
            stopSession();
            if (typeof src === 'string' && src.slice(-MARK.length) === MARK) {
                // Lampa перешла на запасной адрес: без пережатия не пошло
                src = src.slice(0, -MARK.length);
                r = parse(src);
                if (r) {
                    failed[r.id] = 1;
                    log('jellyfin: возврат к потоку плагина');
                    if (Lampa.Noty) Lampa.Noty.show('Без пережатия не запустилось, включено преобразование');
                }
                window.lampa_jf_stream = { id: r && r.id, how: 'plain' };
                return original.call(this, shorten(src), change);
            }
            guard(function () { r = choose(src, change); });
            if (!r) return original.call(this, src, change);
            window.lampa_jf_stream = r.how ? { id: r.id, how: r.how } : null;
            if (r.how) {
                d = r.data;
                if (d.lampa_fixes_reserve) { delete d.url_reserve; delete d.lampa_fixes_reserve; }
                if (r.how !== 'plain' && !d.url_reserve) {
                    d.url_reserve = src + MARK;
                    d.lampa_fixes_reserve = true;
                }
                // первый сегмент сервер готовит дольше обычных 10 секунд
                if (/\.m3u8/i.test(r.src) && !d.hls_manifest_timeout) d.hls_manifest_timeout = 60000;
            }
            // Track Remember при запуске включает запомненную дорожку, и поток открывается дважды:
            // первое видео остаётся на странице и продолжает качать. Закрываем его, как сама Lampa при смене качества
            if (r.how && !document.pictureInPictureElement && document.querySelector('.player-video__display video')) {
                guard(function () { video.destroy(true); });
            }
            return original.call(this, r.src, change);
        };

        // Меню пишет выбранное качество на кнопку до события, а «Авто» кнопку не трогает
        function byHand(name) {
            var text = Lampa.PlayerPanel.render().find('.player-panel__quality').text();
            return text === String(name) || text === Lampa.Utils.qualityToText(name);
        }

        // Смена качества, пока видео идёт без пережатия. Вернёт null, если её надо пропустить
        function steady(e) {
            var playing = window.lampa_jf_stream, next = parse(e && e.url), old;
            if (!next || !now || !playing || playing.how === 'plain' || playing.id !== next.id || now.id !== next.id) return e;
            if (byHand(e.name)) return e;
            old = parse(now.src);
            if (!old) return e;
            if (old.q.audiostreamindex === next.q.audiostreamindex) {
                log('jellyfin: «Авто» просит', e.name, '— видео и так без пережатия');
                return null;
            }
            if ((parseInt(next.q.maxheight, 10) || 0) >= now.height) return e;
            // Сменили звук, а плагин думает, что качество уже понижено: берём прежнее с новой дорожкой
            put(old, 'AudioStreamIndex', next.q.audiostreamindex);
            put(old, 'PlaySessionId', next.q.playsessionid);
            return { name: data().quality_switched, url: build(old, /\/master\.m3u8\?/i.test(e.url) ? 'master.m3u8' : 'main.m3u8') };
        }

        // Останавливаем событие здесь: его обработчик в Lampa сразу закрывает видео
        var panel = Lampa.PlayerPanel && Lampa.PlayerPanel.listener;
        if (panel && typeof panel.send === 'function' && Lampa.Utils && Lampa.Utils.qualityToText) {
            var send = panel.send;
            panel.send = function (type, e) {
                var event = e;
                if (type === 'quality') guard(function () { event = steady(e); });
                return event === null ? this : send.call(this, type, event);
            };
        }

        // Заранее узнаём о следующих сериях: плагин передаёт подробности только о той, с которой начали
        function ahead() {
            var p = parse(data().url), list = [], ids;
            if (!p) return;
            try { list = Lampa.PlayerPlaylist.get() || []; } catch (e) {}
            ids = list.map(function (x) { return x && x.jellyfinId; }).filter(function (id) { return id && !known[id]; });
            if (!known[p.id] && ids.indexOf(p.id) < 0) ids.unshift(p.id);
            var from = Math.max(0, ids.indexOf(p.id));
            ids = ids.slice(from, from + 40);
            if (!ids.length) return;
            fetch(p.base + '/Items?Ids=' + ids.join(',') + '&Fields=MediaSources,MediaStreams&ApiKey=' + (p.q.apikey || p.q.api_key) + (p.q.userid ? '&UserId=' + p.q.userid : ''))
                .then(function (r) { return r.ok ? r.json() : null; })
                .then(function (json) {
                    (json && json.Items || []).forEach(function (item) {
                        ids.forEach(function (id) { if (same(id, item.Id) && item.MediaSources) known[id] = item.MediaSources; });
                    });
                }).catch(function (e) { log('jellyfin items', e && e.message); });
        }

        var timer = 0;
        Lampa.Player.listener.follow('start', function () {
            clearTimeout(timer);
            if (enabled('jf')) timer = setTimeout(function () { guard(ahead); }, 3000);
        });
        Lampa.Player.listener.follow('destroy', function () {
            clearTimeout(timer);
            stopSession();
            now = null;
            window.lampa_jf_stream = null;
        });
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
                description: 'На LG включать дорожку на языке оригинала, пока вы не выбрали другую'
            }
        });

        Lampa.SettingsApi.addParam({
            component: COMPONENT,
            param: { name: COMPONENT + '_jf', type: 'trigger', default: true },
            field: {
                name: 'Jellyfin: не пережимать видео',
                description: 'Как в приложении Jellyfin: если звук в DTS или TrueHD, преобразуется только он, а с другим звуком играет исходный файл. «HLS-транскодинг» в плагине Jellyfin оставьте включённым'
            }
        });

        Lampa.SettingsApi.addParam({
            component: COMPONENT,
            param: { name: COMPONENT + '_jf_short', type: 'trigger', default: true },
            field: {
                name: 'Jellyfin: короткие HLS-сегменты',
                description: 'То же, что «Использовать короткие HLS сегменты» в приложении. Без них плеер зависает, если смотреть не с начала. Версия плагина ' + window.lampa_fixes_plugin
            }
        });
    }

    [settings, fixSeason, fixButton, fixStart, fixTracks, fixJellyfin].forEach(function (run) {
        try { run(); } catch (e) { log(run.name, e && e.message); }
    });

    window.lampa_fixes_test = { seasonFrom: seasonFrom };
})();
