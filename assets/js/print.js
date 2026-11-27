/* ===== Print domain stores — ports React stores/{print,cart}.ts =====
   Print store persists products/orders/quotes/clients under "pr-print".
   Cart store persists configured items under "pr-cart". Mutations:
   addQuote / updateQuoteStatus / convertQuoteToOrder / addOrder /
   advanceProductionStatus / setOrderStage / attachArt / addProduct /
   updateProduct / removeProduct. */
(function (global) {
  const Data = global.Data;
  const Query = global.Query;

  // ---------------------------------------------------------------------------
  // Print store ("pr-print")
  // ---------------------------------------------------------------------------
  const PRINT_KEY = 'pr-print';
  let seq = 9000;
  const nextId = () => ++seq;
  const today = () => new Date().toISOString().slice(0, 10);
  const addDays = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);

  let print = {
    products: Data.PRODUCTS,
    orders: Data.ORDERS,
    quotes: Data.QUOTES,
    clients: Data.CLIENTS,
  };
  const printListeners = new Set();

  function loadPrint() {
    try {
      const raw = localStorage.getItem(PRINT_KEY);
      if (raw) {
        const p = JSON.parse(raw);
        print = {
          products: Array.isArray(p.products) ? p.products : Data.PRODUCTS,
          orders: Array.isArray(p.orders) ? p.orders : Data.ORDERS,
          quotes: Array.isArray(p.quotes) ? p.quotes : Data.QUOTES,
          clients: Array.isArray(p.clients) ? p.clients : Data.CLIENTS,
        };
        // Keep the sequence ahead of any persisted generated ids.
        const maxId = Math.max(9000, ...print.orders.map((o) => o.id), ...print.quotes.map((q) => q.id), ...print.products.map((pr) => pr.id));
        seq = Math.max(seq, maxId);
      }
    } catch (_) {}
  }
  function persistPrint() {
    try {
      localStorage.setItem(PRINT_KEY, JSON.stringify(print));
    } catch (_) {}
  }
  function setPrint(patch) {
    print = { ...print, ...patch };
    persistPrint();
    printListeners.forEach((cb) => cb(print));
  }
  function getPrint() {
    return print;
  }

  // ---- Quotes ----
  function addQuote(input) {
    const product = print.products.find((p) => p.id === input.productId);
    const estimate = product ? Query.computePrice(product, input.specs) : 0;
    const qty = product ? Query.selectedQty(product, input.specs) : 1;
    const id = nextId();
    const quote = {
      id,
      code: `ORC-${id}`,
      clientId: input.clientId,
      productId: input.productId,
      specs: input.specs,
      qty,
      estimate,
      status: 'novo',
      createdAt: today(),
    };
    setPrint({ quotes: [quote, ...print.quotes] });
    return quote;
  }
  function updateQuoteStatus(id, status) {
    setPrint({ quotes: print.quotes.map((q) => (q.id === id ? { ...q, status } : q)) });
  }
  function convertQuoteToOrder(quoteId) {
    const quote = print.quotes.find((q) => q.id === quoteId);
    if (!quote || quote.orderId) return null;
    const product = print.products.find((p) => p.id === quote.productId);
    if (!product) return null;
    const id = nextId();
    const order = {
      id,
      code: `PED-${id}`,
      clientId: quote.clientId,
      items: [{
        productId: product.id,
        name: product.name,
        category: product.category,
        specs: quote.specs,
        qty: quote.qty,
        unitPrice: Math.round((quote.estimate / Math.max(1, quote.qty)) * 100) / 100,
      }],
      total: quote.estimate,
      stage: 'arte',
      createdAt: today(),
      deadline: addDays(product.leadDays),
      art: null,
    };
    setPrint({
      orders: [order, ...print.orders],
      quotes: print.quotes.map((q) => (q.id === quoteId ? { ...q, status: 'aprovado', orderId: id } : q)),
    });
    return order;
  }

  // ---- Orders ----
  function addOrder(input) {
    const id = nextId();
    const items = input.items;
    const total = items.reduce((s, it) => s + it.unitPrice * it.qty, 0);
    const lead = input.deadlineDays != null
      ? input.deadlineDays
      : Math.max(...items.map((it) => { const p = Data.productById(it.productId); return p ? p.leadDays : 3; }));
    const order = {
      id,
      code: `PED-${id}`,
      clientId: input.clientId,
      items,
      total: Math.round(total * 100) / 100,
      stage: 'arte',
      createdAt: today(),
      deadline: addDays(lead),
      art: null,
      notes: input.notes,
    };
    setPrint({ orders: [order, ...print.orders] });
    return order;
  }
  function advanceProductionStatus(id) {
    setPrint({
      orders: print.orders.map((o) => {
        if (o.id !== id) return o;
        const next = Data.nextStage(o.stage);
        return next ? { ...o, stage: next } : o;
      }),
    });
  }
  function setOrderStage(id, stage) {
    setPrint({ orders: print.orders.map((o) => (o.id === id ? { ...o, stage } : o)) });
  }
  function attachArt(id, fileName, kind, sizeKb) {
    setPrint({
      orders: print.orders.map((o) => (o.id === id ? { ...o, art: { name: fileName, kind, sizeKb, uploadedAt: today() } } : o)),
    });
  }

  // ---- Products ----
  function addProduct(p) {
    const id = nextId();
    const product = { ...p, id };
    setPrint({ products: [product, ...print.products] });
    return product;
  }
  function updateProduct(id, patch) {
    setPrint({ products: print.products.map((p) => (p.id === id ? { ...p, ...patch } : p)) });
  }
  function removeProduct(id) {
    setPrint({ products: print.products.filter((p) => p.id !== id) });
  }
  function reset() {
    setPrint({ products: Data.PRODUCTS, orders: Data.ORDERS, quotes: Data.QUOTES, clients: Data.CLIENTS });
  }

  loadPrint();

  // ---------------------------------------------------------------------------
  // Cart store ("pr-cart") — configured items ready for an order draft.
  // ---------------------------------------------------------------------------
  const CART_KEY = 'pr-cart';
  let cartItems = [];
  const cartListeners = new Set();

  function loadCart() {
    try {
      const raw = localStorage.getItem(CART_KEY);
      if (raw) {
        const p = JSON.parse(raw);
        cartItems = Array.isArray(p.items) ? p.items : [];
      }
    } catch (_) {}
  }
  function persistCart() {
    try {
      localStorage.setItem(CART_KEY, JSON.stringify({ items: cartItems }));
    } catch (_) {}
  }
  function notifyCart() {
    persistCart();
    cartListeners.forEach((cb) => cb(cartItems));
  }
  function lineKey(productId, specs) {
    specs = specs || {};
    return [productId, specs.tamanho || '', specs.papel || '', specs.acabamento || '', specs.quantidade || ''].join('|');
  }
  function cartAdd(item) {
    const id = lineKey(item.productId, item.specs);
    const existing = cartItems.find((i) => i.id === id);
    if (existing) cartItems = cartItems.map((i) => (i.id === id ? { ...item, id } : i));
    else cartItems = [...cartItems, { ...item, id }];
    notifyCart();
  }
  function cartRemove(id) {
    cartItems = cartItems.filter((i) => i.id !== id);
    notifyCart();
  }
  function cartClear() {
    cartItems = [];
    notifyCart();
  }
  function cartGet() {
    return cartItems;
  }
  function cartCount() {
    return cartItems.length;
  }
  function cartTotal() {
    return Math.round(cartItems.reduce((s, i) => s + i.price, 0) * 100) / 100;
  }

  loadCart();

  global.Print = {
    get: getPrint,
    subscribe(cb) { printListeners.add(cb); return () => printListeners.delete(cb); },
    addQuote,
    updateQuoteStatus,
    convertQuoteToOrder,
    addOrder,
    advanceProductionStatus,
    setOrderStage,
    attachArt,
    addProduct,
    updateProduct,
    removeProduct,
    reset,
  };

  global.Cart = {
    get: cartGet,
    add: cartAdd,
    remove: cartRemove,
    clear: cartClear,
    count: cartCount,
    total: cartTotal,
    subscribe(cb) { cartListeners.add(cb); return () => cartListeners.delete(cb); },
  };
})(window);
