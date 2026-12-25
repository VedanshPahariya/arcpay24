/* ArcPay24 BI dashboard: loads the numbers and draws them (SVG, no chart library).
 * All names from the database go in with textContent, never as HTML. */
(() => {
    const root = document.getElementById('bi');
    if (!root) return;
    const admin = Boolean(root.dataset.admin);
    const form = root.querySelector('[data-filters]');
    const custom = root.querySelector('[data-custom]');
    const errorBox = root.querySelector('[data-error]');
    const COLOR = { success: '#0f7f50', pending: '#c98500', failed: '#d03b3b', balance: '#257de0' };
    const GRID = '#e5e7eb';
    let data = null;
    let range = '7days';

    // ── formats ──────────────────────────────────────────────────────────────
    const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2, minimumFractionDigits: 2 });
    const count = new Intl.NumberFormat('en-IN');
    const short = (n) => { // Indian units: 1.2 L, 3.4 Cr
        const size = Math.abs(n);
        const cut = (value) => String(Math.round(value * 100) / 100);
        if (size >= 1e7) return `${cut(n / 1e7)} Cr`;
        if (size >= 1e5) return `${cut(n / 1e5)} L`;
        return count.format(Math.round(n * 100) / 100);
    };
    const tileMoney = (n) => (Math.abs(n) >= 1e5 ? `₹${short(n)}` : inr.format(n));
    const percent = (n) => (n === null ? '—' : `${n}%`);
    const date = (day, options = { day: '2-digit', month: 'short' }) => new Date(`${day}T00:00:00`).toLocaleDateString('en-IN', options);
    const longDate = (day) => date(day, { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' });
    const hour = (h) => `${Number(h) % 12 || 12} ${Number(h) < 12 ? 'AM' : 'PM'}`;
    const slotName = (slot, long) => (data.hourly ? (long ? `${hour(slot)} to ${hour((Number(slot) + 1) % 24)}` : hour(slot)) : (long ? longDate(slot) : date(slot)));

    // ── small DOM helpers ────────────────────────────────────────────────────
    const el = (tag, attrs = {}, ...children) => {
        const node = document.createElement(tag);
        for (const [name, value] of Object.entries(attrs)) if (value !== null) node.setAttribute(name, value);
        node.append(...children);
        return node;
    };
    const svg = (tag, attrs = {}, text) => {
        const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
        for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
        if (text !== undefined) node.textContent = text;
        return node;
    };
    const empty = (box, text) => box.replaceChildren(el('p', { class: 'py-16 text-center text-sm text-gray-500' }, text));

    // 4-5 round steps from 0 (or from below 0) to the top
    const scale = (low, high) => {
        const spread = high - low || Math.abs(high) || 1;
        const rough = spread / 4;
        const power = 10 ** Math.floor(Math.log10(rough));
        const step = [1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => s >= rough);
        const from = Math.floor(low / step) * step;
        const to = Math.max(Math.ceil(high / step) * step, from + step);
        const ticks = [];
        for (let t = from; t <= to + step / 2; t += step) ticks.push(Math.round(t * 100) / 100);
        return { from, to, ticks };
    };

    // ── columns / line over time ─────────────────────────────────────────────
    // series: [{ name, color, values }]; type: 'columns' (stacked) or 'line'
    function timeChart(box, { slots, label, series, type, format, axis, name }) {
        const width = Math.max(box.clientWidth, 260);
        const height = 240;
        const totals = slots.map((_, i) => series.reduce((sum, s) => sum + s.values[i], 0));
        const all = type === 'line' ? series.flatMap((s) => s.values) : totals;
        const y = type === 'line' ? scale(Math.min(...all) === Math.max(...all) ? Math.min(0, ...all) : Math.min(...all), Math.max(...all)) : scale(0, Math.max(...all, axis === count.format ? 4 : 1));
        const left = Math.max(...y.ticks.map((t) => axis(t).length)) * 6.6 + 12;
        const top = 10, bottom = 24, right = 12;
        const plotH = height - top - bottom;
        const band = (width - left - right) / slots.length;
        const x = (i) => left + band * (i + 0.5);
        const yAt = (v) => top + plotH * (1 - (v - y.from) / (y.to - y.from));
        const chart = svg('svg', { viewBox: `0 0 ${width} ${height}`, height, role: 'img', tabindex: 0, 'aria-label': `${name}. Use the arrow keys to read the values. They are also in the tables below.` });
        for (const t of y.ticks) {
            chart.append(svg('line', { x1: left, x2: width - right, y1: yAt(t), y2: yAt(t), stroke: GRID, 'stroke-width': 1 }));
            chart.append(svg('text', { x: left - 8, y: yAt(t) + 4, 'text-anchor': 'end' }, axis(t)));
        }
        const every = Math.ceil(56 / band);
        slots.forEach((slot, i) => {
            if ((slots.length - 1 - i) % every === 0) chart.append(svg('text', { x: Math.min(Math.max(x(i), left + 16), width - right - 14), y: height - 6, 'text-anchor': 'middle' }, label(slot)));
        });
        const cursor = svg(type === 'line' ? 'line' : 'rect', type === 'line'
            ? { y1: top, y2: top + plotH, stroke: '#9ca3af', 'stroke-width': 1, visibility: 'hidden' }
            : { y: top, height: plotH, width: band, fill: '#111827', opacity: 0.05, visibility: 'hidden' });
        chart.append(cursor);
        let dot = null;
        if (type === 'line') {
            const { values, color } = series[0];
            const path = values.map((v, i) => `${i ? 'L' : 'M'}${x(i)},${yAt(v)}`).join('');
            chart.append(svg('path', { d: `${path}L${x(values.length - 1)},${top + plotH}L${x(0)},${top + plotH}Z`, fill: color, opacity: 0.1 }));
            chart.append(svg('path', { d: path, fill: 'none', stroke: color, 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
            dot = svg('circle', { r: 5, fill: color, stroke: '#fff', 'stroke-width': 2, cx: x(values.length - 1), cy: yAt(values.at(-1)) });
            chart.append(dot);
        }
        else {
            const w = Math.min(24, Math.max(band - 2, 1.5), band * 0.7 + 1);
            slots.forEach((_, i) => {
                let base = 0;
                const parts = series.filter((s) => s.values[i] > 0);
                parts.forEach((s, k) => {
                    const y0 = yAt(base);
                    base += s.values[i];
                    const y1 = yAt(base);
                    const last = k === parts.length - 1;
                    const h = Math.max(y0 - y1 - (last ? 0 : 2), 1); // 2px gap between the parts
                    const r = last ? Math.min(4, h, w / 2) : 0;
                    const l = x(i) - w / 2;
                    chart.append(svg('path', { fill: s.color, d: `M${l},${y0}V${y0 - h + r}Q${l},${y0 - h} ${l + r},${y0 - h}H${l + w - r}Q${l + w},${y0 - h} ${l + w},${y0 - h + r}V${y0}Z` }));
                });
            });
        }
        const tip = el('div', { class: 'bi-tip', hidden: '' });
        let active = -1;
        const show = (i) => {
            active = i;
            cursor.setAttribute('visibility', 'visible');
            if (type === 'line') {
                cursor.setAttribute('x1', x(i)); cursor.setAttribute('x2', x(i));
                dot.setAttribute('cx', x(i)); dot.setAttribute('cy', yAt(series[0].values[i]));
            }
            else cursor.setAttribute('x', left + band * i);
            tip.replaceChildren(el('div', {}, label(slots[i], true)), ...series.map((s) => {
                const line = el('div', {}, el('i', { style: `background:${s.color}` }), el('strong', {}, format(s.values[i])));
                if (series.length > 1) line.append(` ${s.name}`);
                return line;
            }));
            tip.hidden = false;
            const ratio = box.clientWidth / width;
            const at = x(i) * ratio;
            tip.style.transform = `translate(${at + 14 + tip.offsetWidth > box.clientWidth ? Math.max(at - tip.offsetWidth - 14, 0) : at + 14}px, ${top}px)`;
        };
        const hide = () => {
            active = -1;
            tip.hidden = true;
            cursor.setAttribute('visibility', 'hidden');
            if (dot) { dot.setAttribute('cx', x(slots.length - 1)); dot.setAttribute('cy', yAt(series[0].values.at(-1))); }
        };
        chart.addEventListener('pointermove', (event) => {
            const at = (event.clientX - chart.getBoundingClientRect().left) * (width / chart.getBoundingClientRect().width);
            show(Math.min(Math.max(Math.floor((at - left) / band), 0), slots.length - 1));
        });
        chart.addEventListener('pointerleave', hide);
        chart.addEventListener('blur', hide);
        chart.addEventListener('keydown', (event) => {
            const move = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
            if (!move) return;
            event.preventDefault();
            show(Math.min(Math.max(active < 0 ? slots.length - 1 : active + move, 0), slots.length - 1));
        });
        box.replaceChildren(chart, tip);
        if (series.length > 1) {
            box.prepend(el('div', { class: 'mb-2 flex flex-wrap gap-4 text-xs text-gray-600' }, ...series.map((s) => el('span', {}, el('span', { style: `display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:6px;background:${s.color}` }), s.name))));
        }
    }

    // ── operators: one row each, longest first ───────────────────────────────
    function barList(box, rows) {
        const top = Math.max(...rows.map((r) => r.amount), 1);
        box.replaceChildren(el('div', { class: 'space-y-3' }, ...rows.map((r) => el('div', { title: `${r.name}: ${count.format(r.success)} successful of ${count.format(r.total)}` },
            el('div', { class: 'mb-1 flex justify-between gap-3 text-sm' }, el('span', { class: 'truncate text-gray-700' }, r.name), el('span', { class: 'font-semibold tabular-nums text-gray-900' }, inr.format(r.amount))),
            el('div', { style: `height:10px;width:${r.amount ? Math.max((r.amount / top) * 100, 0.6) : 0}%;background:${COLOR.success};border-radius:0 4px 4px 0` })))));
    }

    // ── tables ───────────────────────────────────────────────────────────────
    function table(name, columns, rows, none) {
        const box = root.querySelector(`[data-table="${name}"]`);
        if (!box) return;
        if (!rows.length) { box.replaceChildren(el('p', { class: 'py-6 text-center text-sm text-gray-500' }, none)); return; }
        box.replaceChildren(el('table', { class: 'bi-table' },
            el('thead', {}, el('tr', {}, ...columns.map(([title]) => el('th', { scope: 'col' }, title)))),
            el('tbody', {}, ...rows.map((row) => el('tr', {}, ...columns.map(([, value]) => el('td', {}, String(value(row)))))))));
    }

    function draw() {
        const { totals: t, series, operators, balances } = data;
        const one = data.from === data.to;
        root.querySelector('[data-period]').textContent = one ? longDate(data.from) : `${longDate(data.from)} to ${longDate(data.to)}`;
        root.querySelector('[data-days-title]').textContent = data.hourly ? 'Hour by hour' : 'Day by day';

        const tiles = [
            ['Successful amount', tileMoney(t.amount)],
            ['Successful recharges', count.format(t.success), `of ${count.format(t.total)}`],
            ['Success rate', percent(t.rate), 'of finished recharges'],
            ['Pending', count.format(t.pending)],
            [admin ? 'Commission given' : 'Commission earned', tileMoney(t.commission)],
            [admin && !form.elements.user.value ? 'Balance now, all users' : 'Wallet balance now', tileMoney(t.balance)],
        ];
        if (admin) {
            tiles.push(['Money added', tileMoney(t.added)], ['Active users', count.format(t.activeUsers), 'made a recharge'], ['New users', count.format(t.newUsers)],
                ['Callbacks to review', count.format(t.toReview), null, '/admin/callback-logs?tab=in&result=needs_review']);
        }
        root.querySelector('[data-tiles]').replaceChildren(...tiles.map(([label, value, note, link]) => {
            const tile = el(link ? 'a' : 'div', { class: `bi-card${link ? ' hover:bg-brand-50' : ''}`, href: link ?? null },
                el('p', { class: 'text-sm text-gray-600' }, label), el('p', { class: 'mt-1 text-2xl font-semibold text-gray-900' }, value));
            if (note) tile.append(el('p', { class: 'text-xs text-gray-500' }, note));
            return tile;
        }));

        const chart = (name) => root.querySelector(`[data-chart="${name}"]`);
        const slots = series.map((s) => s.slot);
        if (!t.total) {
            empty(chart('amount'), 'No recharges in this period.');
            empty(chart('results'), 'No recharges in this period.');
            empty(chart('operators'), 'No recharges in this period.');
        }
        else {
            timeChart(chart('amount'), { name: 'Successful recharge amount', type: 'columns', slots, label: slotName, format: inr.format, axis: short, series: [{ name: 'Amount', color: COLOR.success, values: series.map((s) => s.amount) }] });
            timeChart(chart('results'), {
                name: 'Recharges by result', type: 'columns', slots, label: slotName, format: count.format, axis: count.format, series: [
                    { name: 'Success', color: COLOR.success, values: series.map((s) => s.success) },
                    { name: 'Pending or disputed', color: COLOR.pending, values: series.map((s) => s.pending + s.disputed) },
                    { name: 'Failed or refunded', color: COLOR.failed, values: series.map((s) => s.failed + s.refunded) },
                ],
            });
            barList(chart('operators'), operators.slice(0, 8));
        }
        if (balances.length > 1) {
            timeChart(chart('balance'), { name: 'Wallet balance at the end of each day', type: 'line', slots: balances.map((b) => b.day), label: (d, long) => (long ? longDate(d) : date(d)), format: inr.format, axis: short, series: [{ name: 'Balance', color: COLOR.balance, values: balances.map((b) => b.closing) }] });
        }
        else {
            const [day] = balances;
            chart('balance').replaceChildren(el('dl', { class: 'grid grid-cols-2 gap-4 py-6 text-sm text-gray-600' }, ...[['Start of day', day.opening], [data.to === form.elements.to.max ? 'Now' : 'End of day', day.closing], ['Added', day.added], ['Spent', day.spent]]
                .map(([label, value]) => el('div', {}, el('dt', {}, label), el('dd', { class: 'text-lg font-semibold text-gray-900' }, inr.format(value))))));
        }

        const counts = [
            ['Total', (r) => count.format(r.total)], ['Success', (r) => count.format(r.success)], ['Pending', (r) => count.format(r.pending)], ['Failed', (r) => count.format(r.failed)],
            ['Disputed', (r) => count.format(r.disputed)], ['Refunded', (r) => count.format(r.refunded)], ['Success rate', (r) => percent(r.rate)],
        ];
        const money = [['Amount', (r) => inr.format(r.amount)], ['Commission', (r) => inr.format(r.commission)]];
        const none = 'No recharges in this period.';
        table('operators', [['Operator', (r) => r.name], ...counts, ...money], operators, none);
        table('days', [[data.hourly ? 'Hour' : 'Day', (r) => slotName(r.slot, true)], ...counts, ...money], t.total ? [...series].reverse() : [], none);
        table('balances', [['Day', (r) => longDate(r.day)], ['Opening', (r) => inr.format(r.opening)], ['Added', (r) => inr.format(r.added)], ['Withdrawn', (r) => inr.format(r.withdrawn)],
            ['Spent', (r) => inr.format(r.spent)], ['Refunded later', (r) => inr.format(r.refunded)], ['Closing', (r) => inr.format(r.closing)]], [...balances].reverse(), '');
        if (admin) {
            table('apis', [['API', (r) => r.name], ...counts, ['Amount', (r) => inr.format(r.amount)], ['Average time', (r) => (r.seconds === null ? '—' : `${r.seconds} s`)]], data.apis, none);
            table('users', [['User', (r) => (r.outlet ? `${r.name} (${r.outlet})` : r.name)], ['Total', counts[0][1]], ['Success', counts[1][1]], ['Success rate', (r) => percent(r.rate)], ...money, ['Balance now', (r) => inr.format(r.balance)]], data.users, none);
        }
    }

    // ── loading ──────────────────────────────────────────────────────────────
    let request = null;
    const showError = (text) => { errorBox.textContent = text; errorBox.hidden = !text; };
    function params() {
        const values = new URLSearchParams({ range });
        if (range === 'custom') { values.set('from', form.elements.from.value); values.set('to', form.elements.to.value); }
        for (const name of ['operator', 'api', 'user']) if (form.elements[name]?.value) values.set(name, form.elements[name].value);
        return values;
    }
    async function load(push = true) {
        request?.abort();
        const mine = request = new AbortController();
        const query = params();
        root.querySelectorAll('[data-range]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.range === range)));
        custom.hidden = range !== 'custom';
        root.setAttribute('aria-busy', 'true');
        try {
            const res = await fetch(`${root.dataset.url}?${query}`, { headers: { Accept: 'application/json' }, credentials: 'same-origin', signal: mine.signal });
            if (!(res.headers.get('content-type') || '').includes('json')) throw new Error('Your session has ended. Reload the page and sign in again.');
            const answer = await res.json();
            if (!res.ok) throw new Error(answer.error || 'The numbers could not be loaded. Please try again.');
            data = answer;
            showError('');
            draw();
            if (push) history.replaceState(null, '', `?${query}`);
        }
        catch (error) {
            if (error.name === 'AbortError') return;
            showError(error instanceof TypeError ? 'Could not connect. Check your connection and try again.' : error.message);
        }
        if (request === mine) root.removeAttribute('aria-busy');
    }

    root.querySelectorAll('[data-range]').forEach((button) => button.addEventListener('click', () => {
        range = button.dataset.range;
        if (range === 'custom') {
            // Start from the period on screen, then wait for "Show"
            if (data && !form.elements.from.value) { form.elements.from.value = data.from; form.elements.to.value = data.to; }
            custom.hidden = false;
            root.querySelectorAll('[data-range]').forEach((b) => b.setAttribute('aria-pressed', String(b === button)));
            form.elements.from.focus();
            return;
        }
        load();
    }));
    form.addEventListener('submit', (event) => { event.preventDefault(); range = 'custom'; load(); });
    form.addEventListener('change', (event) => { if (event.target.tagName === 'SELECT') load(); });

    const start = new URLSearchParams(location.search);
    if (root.querySelector(`[data-range="${CSS.escape(start.get('range') ?? '')}"]`)) range = start.get('range');
    for (const name of ['from', 'to', 'operator', 'api', 'user']) if (start.get(name) && form.elements[name]) form.elements[name].value = start.get(name);
    let lastWidth = root.clientWidth;
    new ResizeObserver(() => { if (data && root.clientWidth !== lastWidth) { lastWidth = root.clientWidth; draw(); } }).observe(root);
    load(false);
})();
