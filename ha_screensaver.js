/*
 * ha_screensaver.js — сообщает Home Assistant, что на экране заставка Lampa. Версия 1.0.0
 *
 * Для телевизора видеозаставка («Aerial») ничем не отличается от фильма: он сообщает «играет»,
 * и автоматизация света решает, что начался просмотр. Плагин отправляет в Home Assistant
 * state=start, когда заставка появилась, и state=stop, когда её убрали.
 *
 * Работает только на телевизорах LG (webOS), чтобы Lampa на телефоне или компьютере
 * не сбивала отметку.
 *
 * Адрес берётся из адреса TorrServer: тот же компьютер, порт 8123. Если Home Assistant стоит
 * в другом месте, адрес задаётся вручную: Настройки → Home Assistant.
 *
 * В Home Assistant нужна автоматизация с вебхуком lampa_screensaver (метод POST, только
 * локальная сеть), значение приходит в trigger.data.state.
 */
(function () {
    'use strict';

    if (window.ha_screensaver_plugin) return;
    window.ha_screensaver_plugin = '1.0.0';

    var COMPONENT = 'ha_screensaver';
    var HOOK = '/api/webhook/lampa_screensaver';
    var TRIES = 12;          // Home Assistant может перезапускаться, поэтому пробуем около минуты
    var PAUSE = 5000;

    var last;
    var timer;
    var request;

    function log() {
        try { console.log.apply(console, ['HaScreensaver'].concat([].slice.call(arguments))); } catch (e) {}
    }

    function address() {
        var own = (Lampa.Storage.get(COMPONENT + '_url', '') + '').trim().replace(/\/+$/, '');

        if (own) return /^https?:\/\//i.test(own) ? own : 'http://' + own;

        var host = (Lampa.Torserver.url() || '').match(/^(?:https?:\/\/)?(?:[^\/@]*@)?([^\/:]+)/i);

        return host ? 'http://' + host[1] + ':8123' : '';
    }

    // Новое состояние отменяет недоставленное старое
    function send(state, attempt) {
        clearTimeout(timer);

        last = state;

        if (request) {
            request.onerror = request.ontimeout = null;
            request.abort();
            request = null;
        }

        var url = address();

        if (!url) return log('address unknown');

        function retry() {
            request = null;

            if (attempt < TRIES) timer = setTimeout(function () { send(state, attempt + 1); }, PAUSE);
            else log('not delivered', state);
        }

        try {
            request = new XMLHttpRequest();
            request.open('POST', url + HOOK, true);
            request.timeout = PAUSE;
            request.onload = function () { request = null; };
            request.onerror = request.ontimeout = retry;
            request.setRequestHeader('Content-Type', 'application/x-www-form-urlencoded');
            request.send('state=' + state);
        } catch (e) {
            log(e && e.message);
            retry();
        }
    }

    function sync() {
        send(Lampa.Screensaver.isWorked() ? 'start' : 'stop', 1);
    }

    function settings() {
        Lampa.SettingsApi.addComponent({
            component: COMPONENT,
            name: 'Home Assistant',
            icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" xmlns="http://www.w3.org/2000/svg"><path d="M3 11.5 12 3l9 8.5V21H3z"/><path d="M12 21v-9M12 17l-3.5-3.5M12 15l3.5-3.5"/></svg>'
        });

        Lampa.SettingsApi.addParam({
            component: COMPONENT,
            param: { name: COMPONENT + '_url', type: 'input', values: '', default: '', placeholder: 'Как у TorrServer' },
            field: {
                name: 'Адрес Home Assistant',
                description: 'Если пусто, берётся адрес TorrServer с портом 8123. Версия плагина ' + window.ha_screensaver_plugin
            },
            onChange: sync
        });
    }

    function start() {
        if (!Lampa.Platform.is('webos')) return;

        settings();

        Lampa.Screensaver.listener.follow('start', function () { send('start', 1); });
        // Lampa присылает stop и при каждом возврате из меню, хотя заставки не было
        Lampa.Screensaver.listener.follow('stop', function () { if (last !== 'stop') send('stop', 1); });

        // На случай, если прошлое сообщение потерялось или Home Assistant снял отметку сам
        Lampa.Player.listener.follow('start', sync);

        document.addEventListener('visibilitychange', function () {
            if (!document.hidden) sync();
        });

        sync();
    }

    try { start(); } catch (e) { log(e && e.message); }
})();
