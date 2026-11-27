/* ===== Query helpers — ports React src/data/query.ts =====
   Price calculator, product/order/quote filters, dashboard metrics, and the
   generic table search/sort/paginate that back the DataTable. */
(function (global) {
  const Data = global.Data;

  // ---- Price calculator ----
  function computePrice(product, selected) {
    selected = selected || {};
    let price = product.basePrice;
    let flatAdds = 0;
    let units = 1;
    for (const group of product.optionGroups) {
      const value = selected[group.type] != null ? selected[group.type] : group.defaultValue;
      const opt = group.options.find((o) => o.value === value) || group.options[0];
      if (group.type === 'quantidade') {
        units = opt.qty != null ? opt.qty : 1;
        if (opt.priceMultiplier != null) price *= opt.priceMultiplier;
      } else {
        if (opt.priceMultiplier != null) price *= opt.priceMultiplier;
        if (opt.priceAdd != null) flatAdds += opt.priceAdd;
      }
    }
    const finishingScale = Math.max(1, units / 100);
    const total = price + flatAdds * finishingScale;
    return Math.round(total * 100) / 100;
  }

  function defaultSelection(product) {
    const sel = {};
    for (const g of product.optionGroups) sel[g.type] = g.defaultValue;
    return sel;
  }

  function selectedQty(product, selected) {
    selected = selected || {};
    const group = product.optionGroups.find((g) => g.type === 'quantidade');
    if (!group) return 1;
    const value = selected.quantidade != null ? selected.quantidade : group.defaultValue;
    const opt = group.options.find((o) => o.value === value);
    return opt && opt.qty != null ? opt.qty : 1;
  }

  // ---- Product filtering ----
  function filterProducts(list, f) {
    f = f || {};
    let out = [...list];
    if (f.query) {
      const q = f.query.trim().toLowerCase();
      out = out.filter((p) => p.name.toLowerCase().includes(q) || p.description.toLowerCase().includes(q));
    }
    if (f.category) out = out.filter((p) => p.category === f.category);
    if (f.maxLead != null) out = out.filter((p) => p.leadDays <= f.maxLead);
    if (f.maxPrice != null) out = out.filter((p) => p.basePrice <= f.maxPrice);
    switch (f.sort) {
      case 'price-asc': out.sort((a, b) => a.basePrice - b.basePrice); break;
      case 'price-desc': out.sort((a, b) => b.basePrice - a.basePrice); break;
      case 'rating': out.sort((a, b) => b.rating - a.rating); break;
      case 'popular':
      default: out.sort((a, b) => Number(b.popular) - Number(a.popular) || b.reviews - a.reviews);
    }
    return out;
  }

  function productsByCategory(list) {
    const out = {};
    for (const p of list) out[p.category] = (out[p.category] || 0) + 1;
    return out;
  }

  // ---- Order filtering / grouping ----
  function filterOrders(list, f) {
    f = f || {};
    let out = [...list];
    if (f.query) {
      const q = f.query.trim().toLowerCase();
      out = out.filter((o) => o.code.toLowerCase().includes(q) || o.items.some((it) => it.name.toLowerCase().includes(q)));
    }
    if (f.stage) out = out.filter((o) => o.stage === f.stage);
    if (f.category) out = out.filter((o) => o.items.some((it) => it.category === f.category));
    if (f.days != null) {
      const cutoff = Date.now() - f.days * 86400000;
      out = out.filter((o) => +new Date(o.createdAt) >= cutoff);
    }
    return out.sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));
  }

  function ordersByStage(list) {
    const out = {};
    for (const s of Data.PRODUCTION_STAGES) out[s.id] = [];
    for (const o of list) (out[o.stage] = out[o.stage] || []).push(o);
    return out;
  }

  function ordersForClient(list, clientId) {
    return list.filter((o) => o.clientId === clientId).sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));
  }

  // ---- Quote filtering ----
  function filterQuotes(list, f) {
    f = f || {};
    let out = [...list];
    if (f.query) {
      const q = f.query.trim().toLowerCase();
      out = out.filter((qt) => qt.code.toLowerCase().includes(q));
    }
    if (f.status) out = out.filter((qt) => qt.status === f.status);
    return out.sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));
  }

  // ---- Derived dashboard metrics ----
  function computeMetrics(orders) {
    const inProduction = orders.filter((o) => Data.ACTIVE_STAGES.includes(o.stage)).length;
    const delivered = orders.filter((o) => o.stage === 'entregue');
    const revenue = orders.reduce((s, o) => s + o.total, 0);
    const leads = delivered.map((o) => {
      const d = (+new Date(o.deadline) - +new Date(o.createdAt)) / 86400000;
      return Math.max(0, Math.round(d));
    });
    const avgLeadDays = leads.length ? Math.round(leads.reduce((s, n) => s + n, 0) / leads.length) : 0;
    return {
      totalOrders: orders.length,
      revenue: Math.round(revenue),
      inProduction,
      delivered: delivered.length,
      avgLeadDays,
    };
  }

  function ordersByCategory(orders) {
    const out = {};
    for (const o of orders) {
      for (const it of o.items) out[it.category] = (out[it.category] || 0) + 1;
    }
    return out;
  }

  function ordersSeries() {
    return Data.PERIOD_SERIES;
  }

  function isOverdue(order) {
    return order.stage !== 'entregue' && +new Date(order.deadline) < Date.now();
  }

  // ---- Generic table helpers (search / sort / paginate) ----
  function getValue(row, key) {
    return key.split('.').reduce((o, k) => (o == null ? o : o[k]), row);
  }
  function searchRows(list, query, keys) {
    const q = (query || '').trim().toLowerCase();
    if (!q) return list;
    return list.filter((row) => keys.some((k) => {
      const v = getValue(row, k);
      return v != null && String(v).toLowerCase().includes(q);
    }));
  }
  function sortRows(list, key, dir) {
    if (!key) return list;
    const out = [...list];
    out.sort((a, b) => {
      const av = getValue(a, key);
      const bv = getValue(b, key);
      if (av == null) return 1;
      if (bv == null) return -1;
      if (typeof av === 'number' && typeof bv === 'number') return dir === 'desc' ? bv - av : av - bv;
      const cmp = String(av).localeCompare(String(bv));
      return dir === 'desc' ? -cmp : cmp;
    });
    return out;
  }
  function paginate(list, page, perPage) {
    const start = (page - 1) * perPage;
    return list.slice(start, start + perPage);
  }
  function pageCount(total, perPage) {
    return Math.max(1, Math.ceil(total / perPage));
  }

  const STAGES = Data.PRODUCTION_STAGES;

  global.Query = {
    STAGES,
    computePrice,
    defaultSelection,
    selectedQty,
    filterProducts,
    productsByCategory,
    filterOrders,
    ordersByStage,
    ordersForClient,
    filterQuotes,
    computeMetrics,
    ordersByCategory,
    ordersSeries,
    isOverdue,
    searchRows,
    sortRows,
    paginate,
    pageCount,
  };
})(window);
