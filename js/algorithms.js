'use strict';

/**
 * Возвращает только товары, у которых заданы все три размера и каждый
 * не превышает соответствующий максимум ниши. Входной массив не изменяется.
 */
function filterByNiche(products, niche) {
    return products.filter(product =>
        ['width', 'height', 'depth'].every(key =>
            typeof product[key] === 'number' && product[key] <= niche[key]
        )
    );
}

/**
 * Объединяет повторные productId в порядке первого появления и рассчитывает
 * скидку 30% на каждую единицу после первой. Входные массивы не изменяются.
 */
function quoteOrder(lines, catalog) {
    const productsById = new Map(catalog.map(product => [product.id, product]));
    const quantities = new Map();

    for (const line of lines) {
        quantities.set(line.productId, (quantities.get(line.productId) || 0) + line.qty);
    }

    const items = [];
    let total = 0;

    for (const [productId, qty] of quantities) {
        const product = productsById.get(productId);
        if (
            !product ||
            !Number.isInteger(qty) || qty < 1 || qty > 99 ||
            qty > product.stock
        ) {
            return null;
        }

        const lineTotal = Math.round(product.price + (qty - 1) * product.price * 0.7);
        items.push({ productId, qty, lineTotal });
        total += lineTotal;
    }

    return { items, total };
}

// Позволяет запускать проверки через Node.js, не мешая подключению в браузере.
if (typeof module !== 'undefined' && module.exports) {
    module.exports = { filterByNiche, quoteOrder };
}
