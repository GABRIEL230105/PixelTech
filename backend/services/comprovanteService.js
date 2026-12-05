// Envia o email de confirmação de compra com o comprovante em PDF anexado,
// quando o pagamento é aprovado.
// Ajustado ao model Order: items[].qty, user (ref), address, paymentId e confirmationEmailSentAt.
//
// Pré-requisito: o model User precisa ter os campos `name` e `email`.
// Se os nomes forem outros (ex.: `nome`, `mail`), ajuste nos lugares marcados com (*).

const Order = require("../models/Order");
const { sendReceipt } = require("./emailService");
const { buildReceiptPdf } = require("./receiptPdf");

async function enviarComprovanteSePago(orderId, payment) {
  // Só segue se o pagamento foi aprovado (confirme esse status consultando a API
  // do Mercado Pago; não confie só no corpo que chegou no webhook)
  if (!payment || payment.status !== "approved") return;

  // Trava atômica: só UMA chamada consegue preencher confirmationEmailSentAt.
  // Se o Mercado Pago avisar 3 vezes, as outras 2 caem no `return` abaixo.
  const order = await Order.findOneAndUpdate(
    { _id: orderId, confirmationEmailSentAt: null },
    { $set: { confirmationEmailSentAt: new Date() } },
    { new: true }
  ).populate("user", "name email"); // (*)

  if (!order) return; // já enviado, ou pedido não existe

  const email = order.user?.email; // (*)
  if (!email) {
    console.error(`Pedido ${orderId} sem email de usuário; comprovante não enviado.`);
    await Order.updateOne({ _id: orderId }, { $set: { confirmationEmailSentAt: null } });
    return;
  }

  const dados = {
    number: String(order._id).slice(-6).toUpperCase(),
    createdAt: order.createdAt,
    customerName: order.user.name, // (*)
    customerEmail: email,
    paymentId: String(payment.id ?? order.paymentId ?? ""),
    paymentMethod: payment.payment_method_id, // ex.: "pix", "visa"
    address: order.address,
    items: order.items.map((i) => ({
      name: i.name,
      quantity: i.qty, // seu model usa `qty`; o PDF e o email esperam `quantity`
      price: i.price,
    })),
    total: order.total,
  };

  try {
    // Se o PDF falhar por qualquer motivo, o email sai mesmo assim (só sem anexo)
    let pdf;
    try {
      pdf = await buildReceiptPdf(dados);
    } catch (err) {
      console.error("Falha ao gerar o PDF do comprovante:", err.message);
    }

    await sendReceipt(email, dados, pdf);
  } catch (err) {
    console.error("Falha ao enviar comprovante:", err.message);
    // Libera a trava para tentar de novo no próximo aviso do webhook
    await Order.updateOne({ _id: orderId }, { $set: { confirmationEmailSentAt: null } });
  }
}

module.exports = { enviarComprovanteSePago };