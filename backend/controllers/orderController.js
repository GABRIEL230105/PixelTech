const mongoose = require("mongoose");
const Order = require("../models/Order");
const buildOrderItems = require("../utils/buildOrderItems");
const { sendError } = require("../middleware/errorHandler");
const { sendOrderStatusEmail } = require("../utils/sendOrderStatusEmail");

const ADDRESS_FIELDS = ["street", "number", "neighborhood", "city", "state", "zip"];

// De qual status cada status novo pode vir. O admin só avança UM passo por vez:
// pago -> separacao -> rota_entrega -> entregue   ("enviado" é o valor antigo de rota_entrega)
const ALLOWED_FROM = {
  separacao: ["pago"],
  rota_entrega: ["separacao"],
  entregue: ["rota_entrega", "enviado"],
};

// Pega o endereço de entrega salvo na CONTA do usuário (vem do banco, não do navegador).
// Tira espaços, descarta campos vazios e devolve undefined se a conta não tem endereço.
function getAccountAddress(user) {
  const raw = user.address && typeof user.address.toObject === "function" ? user.address.toObject() : user.address;
  if (!raw) return undefined;

  const clean = {};
  for (const field of ADDRESS_FIELDS) {
    const value = raw[field] == null ? "" : String(raw[field]).trim();
    if (value) clean[field] = value;
  }

  return Object.keys(clean).length > 0 ? clean : undefined;
}

module.exports = {
  // POST /api/orders — cria um pedido novo (status inicial: pendente)
  // O navegador manda só { items: [{ productId, qty }] }. Nomes, preços e total são
  // calculados aqui com o catálogo do servidor, e o endereço é o salvo na conta.
  async create(req, res) {
    const built = await buildOrderItems(req.body.items);
    if (built.error) {
      return res.status(400).json({ error: built.error });
    }

    try {
      const order = await Order.create({
        user: req.user._id,
        items: built.items,
        address: getAccountAddress(req.user),
        total: built.total,
        status: "pendente",
      });

      res.status(201).json(order);
    } catch (error) {
      sendError(res, error, "Erro ao criar o pedido.");
    }
  },

  // GET /api/orders/my — lista os pedidos do usuário logado
  async myOrders(req, res) {
    try {
      const orders = await Order.find({ user: req.user._id }).sort({ createdAt: -1 });
      res.json(orders);
    } catch (error) {
      sendError(res, error, "Erro ao buscar os pedidos.");
    }
  },

  // GET /api/orders/:id — detalhe de um pedido, só se ele for do usuário logado
  async getOne(req, res) {
    try {
      const order = await Order.findOne({ _id: req.params.id, user: req.user._id });
      if (!order) {
        return res.status(404).json({ error: "Pedido não encontrado." });
      }
      res.json(order);
    } catch (error) {
      sendError(res, error, "Erro ao buscar o pedido.");
    }
  },

  // PATCH /api/orders/:id/status — SÓ ADMIN. Body: { status: "separacao" | "rota_entrega" | "entregue" }
  async updateStatus(req, res) {
    const { id } = req.params;
    const status = req.body && req.body.status;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ error: "Pedido inválido." });
    }

    if (typeof status !== "string" || !ALLOWED_FROM[status]) {
      return res
        .status(400)
        .json({ error: "Status inválido. Use separacao, rota_entrega ou entregue." });
    }

    try {
      // Atômico: só muda se o pedido estiver no status anterior correto.
      // Dois cliques seguidos (ou dois admins) não conseguem pular etapas.
      const updated = await Order.findOneAndUpdate(
        { _id: id, status: { $in: ALLOWED_FROM[status] } },
        { status },
        { new: true }
      ).populate("user", "name email");

      if (!updated) {
        const current = await Order.findById(id).select("status");
        if (!current) {
          return res.status(404).json({ error: "Pedido não encontrado." });
        }
        return res.status(409).json({
          error: `Este pedido está como "${current.status}" e não pode ir para "${status}". A ordem é: pago, separação, rota de entrega, entregue.`,
          status: current.status,
        });
      }

      // O status já está salvo. Avisa o cliente por e-mail; se o envio falhar, o pedido
      // continua atualizado e o admin é informado (emailSent: false).
      let emailSent = false;
      try {
        if (updated.user && updated.user.email) {
          emailSent = await sendOrderStatusEmail(updated, updated.user);
        }
      } catch (mailError) {
        console.error(`Falha ao enviar e-mail de status (pedido ${updated._id}):`, mailError.message);
      }

      res.json({ ...updated.toObject(), emailSent });
    } catch (error) {
      sendError(res, error, "Erro ao atualizar o status do pedido.");
    }
  },
};