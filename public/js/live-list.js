/* ArcPay24 live lists: change the table, not the whole page.
 *
 *   <div id="x" data-live-region>   the part that is replaced
 *     <a data-live href="?page=2">  page button           → loads that page into the region
 *     <select data-live-limit>      rows per page         → back to page 1
 *     <form data-live-go>           "go to page"
 *     <form data-live-action>       POST, show the answer, refresh the region
 *   <form data-live-form="x">       filters (outside the region) → page 1 with these filters
 *
 * The address bar always has the current filters and page, so reload, Back and sharing work.
 * Without JavaScript everything still works as normal links and forms.
 */
(() => {
    let current = null;

    const region = (id) => (id ? document.getElementById(id) : document.querySelector('[data-live-region]'));
    let hideTimer;
    const message = (text, ok) => {
        const box = document.getElementById('live-message');
        if (!box) return;
        box.textContent = text;
        box.className = 'fixed bottom-5 right-5 z-50 max-w-sm rounded-xl px-4 py-3 text-sm font-semibold shadow-lg ring-1 '
            + (ok ? 'bg-brand-50 text-brand-800 ring-brand-200' : 'bg-red-50 text-red-700 ring-red-200');
        clearTimeout(hideTimer);
        hideTimer = setTimeout(() => box.classList.add('hidden'), ok ? 3000 : 7000);
    };

    async function load(target, url, { push = true, scroll = false } = {}) {
        if (!target) { location.href = url; return; }
        current?.abort();
        const request = current = new AbortController();
        target.style.opacity = '0.5';
        target.setAttribute('aria-busy', 'true');
        try {
            const res = await fetch(url, { headers: { Accept: 'text/html' }, credentials: 'same-origin', signal: request.signal });
            const page = new DOMParser().parseFromString(await res.text(), 'text/html');
            const fresh = res.ok && page.getElementById(target.id);
            if (!fresh) {
                // Signed out, or the list is not on this page any more: open the address normally.
                location.href = url;
                return;
            }
            target.replaceWith(document.adoptNode(fresh));
            if (push) history.pushState({ live: true }, '', url);
            window.initFlowbite?.(); // pop-ups inside the new rows
            if (scroll && fresh.getBoundingClientRect().top < 0) fresh.scrollIntoView({ block: 'start' });
        }
        catch (error) {
            if (error.name === 'AbortError') return;
            target.style.opacity = '';
            target.removeAttribute('aria-busy');
            message('Could not load. Check your connection and try again.', false);
        }
    }
    const withParams = (changes) => {
        const url = new URL(location.href);
        for (const [name, value] of Object.entries(changes)) url.searchParams.set(name, value);
        return url.href;
    };
    const regionOf = (element) => element.closest('[data-live-region]');

    window.liveList = { message, refresh: (id) => load(region(id), location.href, { push: false }) };

    document.addEventListener('click', (event) => {
        const link = event.target.closest?.('a[data-live]');
        if (!link || event.ctrlKey || event.metaKey || event.shiftKey || event.button) return;
        event.preventDefault();
        load(regionOf(link) ?? region(), link.href, { scroll: true });
    });
    document.addEventListener('change', (event) => {
        if (event.target.matches?.('[data-live-limit]')) load(regionOf(event.target), withParams({ limit: event.target.value, page: 1 }), { scroll: true });
    });
    document.addEventListener('submit', async (event) => {
        const form = event.target;
        if (form.matches('[data-live-form]')) {
            event.preventDefault();
            const url = new URL(form.action, location.href);
            url.search = '';
            for (const [name, value] of new FormData(form)) if (String(value).trim()) url.searchParams.set(name, String(value).trim());
            const limit = new URL(location.href).searchParams.get('limit');
            if (limit) url.searchParams.set('limit', limit);
            load(region(form.dataset.liveForm), url.href);
        }
        else if (form.matches('[data-live-go]')) {
            event.preventDefault();
            load(regionOf(form), withParams({ page: form.elements.page.value }), { scroll: true });
        }
        else if (form.matches('[data-live-action]')) {
            event.preventDefault();
            if (form.dataset.confirm && !confirm(form.dataset.confirm)) return;
            const button = event.submitter;
            const body = new URLSearchParams(new FormData(form, button)); // before disabling: a disabled button is left out
            if (button) button.disabled = true;
            let answer;
            try {
                const res = await fetch(form.action, {
                    method: 'POST', credentials: 'same-origin',
                    headers: { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
                    body,
                });
                answer = (res.headers.get('content-type') || '').includes('json')
                    ? await res.json()
                    : { ok: false, message: 'Your session has ended. Reload the page and sign in again.' };
            }
            catch {
                answer = { ok: false, message: 'Could not save. Check your connection and try again.' };
            }
            if (button) button.disabled = false;
            message(answer.message || (answer.ok ? 'Saved.' : 'Something went wrong.'), answer.ok);
            if (answer.ok) {
                form.closest('dialog')?.close();
                window.liveList.refresh(form.dataset.liveAction || regionOf(form)?.id);
            }
        }
    });
    // "Clear": empty the filters and show everything
    document.addEventListener('click', (event) => {
        const button = event.target.closest?.('[data-live-clear]');
        if (!button) return;
        event.preventDefault();
        const form = document.querySelector(`form[data-live-form="${button.dataset.liveClear}"]`);
        fillForm(form, new URLSearchParams());
        form.requestSubmit();
    });
    // Back / Forward: load that page again and show its filters in the form
    function fillForm(form, params) {
        for (const field of form.elements) {
            if (!field.name || ['submit', 'button', 'hidden'].includes(field.type) && !field._flatpickr) continue;
            const value = params.get(field.name) ?? '';
            if (field._flatpickr) field._flatpickr.setDate(value || null);
            else if (field.tagName === 'SELECT' && ![...field.options].some((o) => o.value === value)) field.selectedIndex = 0;
            else field.value = value;
        }
    }
    window.addEventListener('popstate', () => {
        const target = region();
        if (!target) return;
        const form = document.querySelector(`form[data-live-form="${target.id}"]`);
        if (form) fillForm(form, new URL(location.href).searchParams);
        load(target, location.href, { push: false });
    });
})();
