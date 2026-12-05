const { getProduct } = require("../data/catalog");
const Product = require("../models/Product");

const MAX_DISTINCT_ITEMS = 50;
const MAX_QTY_PER_ITEM = 99;

// Busca os produtos NO BANCO (é onde o admin edita preço, nome etc.).
// O catálogo estático (data/catalog) só serve de reserva se o banco ainda estiver
// vazio (seed não rodou). Se o banco tem produtos e este id não está lá, o produto
// foi removido pelo admin e não pode mais ser vendido.
async function findProducts(productIds) {
  const dbProducts = await Product.find({ id: { $in: productIds } }).lean();
  const byId = new Map(dbProducts.map((p) => [p.id, p]));

  const missing = productIds.filter((id) => !byId.has(id));
  if (missing.length > 0) {
    const bankHasProducts = await Product.exists({});
    if (!bankHasProducts) {
      for (const id of missing) {
        const fallback = getProduct(id);
        if (fallback) byId.set(id, fallback);
      }
    }
  }

  return byId;
}

async function buildOrderItems(rawItems) {
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    return { error: "O pedido precisa ter pelo menos um item." };
  }

  const quantities = new Map();

  for (const raw of rawItems) {
    const productId = raw && raw.productId;
    const qty = raw && raw.qty;

    if (typeof productId !== "number") {
      return { error: `Produto inválido: ${String(productId).slice(0, 30)}.` };
    }

    if (!Number.isInteger(qty) || qty < 1 || qty > MAX_QTY_PER_ITEM) {
      return { error: `Quantidade inválida para o produto ${productId} (use um número inteiro de 1 a ${MAX_QTY_PER_ITEM}).` };
    }

    quantities.set(productId, (quantities.get(productId) || 0) + qty);
  }

  if (quantities.size > MAX_DISTINCT_ITEMS) {
    return { error: `O pedido pode ter no máximo ${MAX_DISTINCT_ITEMS} produtos diferentes.` };
  }

  const products = await findProducts([...quantities.keys()]);

  const items = [];
  let totalCents = 0;

  for (const [productId, qty] of quantities) {
    if (qty > MAX_QTY_PER_ITEM) {
      return { error: `Quantidade total acima do limite para o produto ${productId} (máximo ${MAX_QTY_PER_ITEM}).` };
    }

    const product = products.get(productId);
    if (!product) {
      return { error: `Produto inexistente: ${productId}.` };
    }

    items.push({ productId, name: product.name, price: product.price, qty });
    totalCents += Math.round(product.price * 100) * qty;
  }

  return { items, total: totalCents / 100 };
}

module.exports = buildOrderItems;