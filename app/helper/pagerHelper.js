// Shared page logic for every report list (pages/components/live_pager.edge).
export const PAGE_SIZES = [10, 20, 30, 50, 100];

const wholeNumber = (value, fallback) => (/^\d{1,7}$/.test(String(value ?? '')) && Number(value) > 0 ? Number(value) : fallback);

// ?page= and ?limit= from the address. Anything wrong becomes the default.
export const pageInput = (request, { sizes = PAGE_SIZES, size = sizes[0] } = {}) => {
    const limit = Number(request.input('limit'));
    return { page: wholeNumber(request.input('page'), 1), limit: sizes.includes(limit) ? limit : size };
};

// A page after the last one gives the last page instead of an empty table.
export const paginate = async (query, page, limit) => {
    if (page > 1) {
        // Ask for the number of pages first. (Not on the result: a cloned query loses its preloads.)
        const { lastPage } = await query.clone().paginate(1, 1);
        page = Math.min(page, Math.max(Math.ceil(lastPage / limit), 1));
    }
    return query.paginate(page, limit);
};

// 1 … 4 5 [6] 7 8 … 40  (null = a gap)
const pageNumbers = (current, last) => {
    const wanted = new Set([1, last, current - 1, current, current + 1]);
    if (current <= 3) [2, 3, 4].forEach((n) => wanted.add(n));
    if (current >= last - 2) [last - 3, last - 2, last - 1].forEach((n) => wanted.add(n));
    const numbers = [...wanted].filter((n) => n >= 1 && n <= last).sort((a, b) => a - b);
    return numbers.flatMap((n, i) => {
        const before = numbers[i - 1];
        if (i === 0 || n - before === 1) return [n];
        return n - before === 2 ? [n - 1, n] : [null, n];
    });
};

// Everything the pager component shows. Links keep all the filters in the address.
export const pagerFor = (result, request, { sizes = PAGE_SIZES } = {}) => {
    const { currentPage, perPage, total } = result;
    const last = Math.max(result.lastPage, 1);
    const url = (changes) => {
        const params = new URLSearchParams();
        for (const [name, value] of Object.entries({ ...request.qs(), ...changes })) {
            if (value !== null && value !== undefined && value !== '' && typeof value !== 'object') params.set(name, value);
        }
        return `?${params}`;
    };
    return {
        total, sizes, last,
        page: currentPage,
        limit: perPage,
        from: total ? (currentPage - 1) * perPage + 1 : 0,
        to: Math.min(currentPage * perPage, total),
        first: (currentPage - 1) * perPage, // add index + 1 for the serial number
        previous: currentPage > 1 ? url({ page: currentPage - 1 }) : null,
        next: currentPage < last ? url({ page: currentPage + 1 }) : null,
        numbers: pageNumbers(currentPage, last).map((n) => (n === null ? null : { n, url: url({ page: n }), current: n === currentPage })),
    };
};
