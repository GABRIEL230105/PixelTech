// Versão do seu sendOrderEmail.js com o MESMO visual de email, mas enviando pela API do
// Brevo (HTTPS) em vez do Nodemailer/Gmail, e com o comprovante em PDF anexado.
// Motivo: o plano grátis do Render bloqueia SMTP (portas 25/465/587), então o
// transporter do Gmail dá timeout em produção.
//
// Exports mantidos: sendOrderConfirmationEmail e buildOrderEmail.

const { sendEmail } = require("../services/emailService");
const { buildReceiptPdf } = require("../services/receiptPdf");

// Nome, endereço e nome dos produtos vêm do que o usuário digitou/enviou,
// então precisam ser "escapados" antes de entrar no HTML do e-mail.
function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatBRL(value) {
  return Number(value).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function formatDate(date) {
  return new Date(date).toLocaleString("pt-BR", {
    timeZone: "America/Manaus",
    dateStyle: "short",
    timeStyle: "short",
  });
}

function formatAddress(address) {
  if (!address) return "";
  const line1 = [address.street, address.number].filter(Boolean).join(", ");
  const line2 = [address.neighborhood, [address.city, address.state].filter(Boolean).join(" - ")]
    .filter(Boolean)
    .join(" · ");
  return [line1, line2, address.zip ? `CEP ${address.zip}` : ""].filter(Boolean).join("\n");
}

// Monta assunto, HTML e texto simples do e-mail. Não envia nada (dá pra testar sozinho).
// hasPdf (opcional): quando true, o email avisa que o comprovante em PDF está anexado.
function buildOrderEmail(order, user, hasPdf = false) {
  const orderNumber = order._id.toString().slice(-6).toUpperCase();
  const firstName = String(user.name || "").trim().split(" ")[0] || "cliente";
  const address = formatAddress(order.address);

  const itemsHtml = order.items
    .map(
      (item) => `
        <tr>
          <td style="padding: 10px 0; border-bottom: 1px solid #E9E6DF; color: #1C1B22;">
            ${escapeHtml(item.name)}<br />
            <span style="color: #8B8894; font-size: 12px;">${item.qty} × ${formatBRL(item.price)}</span>
          </td>
          <td style="padding: 10px 0; border-bottom: 1px solid #E9E6DF; text-align: right; color: #1C1B22; white-space: nowrap;">
            ${formatBRL(item.price * item.qty)}
          </td>
        </tr>`
    )
    .join("");

  const addressHtml = address
    ? `
      <p style="margin: 24px 0 4px; font-size: 13px; font-weight: 600; color: #1C1B22;">Endereço de entrega</p>
      <p style="margin: 0; font-size: 14px; color: #55525E; line-height: 1.5;">${escapeHtml(address).replace(/\n/g, "<br />")}</p>`
    : "";

  const pdfHtml = hasPdf
    ? `
      <div style="margin-top: 24px; padding: 12px 16px; background: #F0EEFF; border-radius: 10px; font-size: 13px; color: #1C1B22;">
        O comprovante da compra em <strong>PDF</strong> está anexado a este e-mail.
      </div>`
    : "";

  const html = `
    <div style="font-family: -apple-system, 'Segoe UI', Roboto, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px;">
      <h2 style="margin: 0 0 8px; color: #1C1B22;">Pagamento confirmado!</h2>
      <p style="margin: 0 0 24px; color: #55525E;">
        Olá, ${escapeHtml(firstName)}. Recebemos o pagamento do seu pedido na PixelTech.
      </p>

      <div style="background: #F7F5F1; border-radius: 12px; padding: 16px 20px; margin-bottom: 24px;">
        <span style="color: #8B8894; font-size: 12px;">Pedido</span><br />
        <span style="font-size: 20px; font-weight: 700; letter-spacing: 2px; color: #1C1B22;">#${orderNumber}</span><br />
        <span style="color: #8B8894; font-size: 12px;">Feito em ${formatDate(order.createdAt)}</span>
      </div>

      <table style="width: 100%; border-collapse: collapse; font-size: 14px;">
        ${itemsHtml}
        <tr>
          <td style="padding: 14px 0 0; font-weight: 700; color: #1C1B22;">Total</td>
          <td style="padding: 14px 0 0; text-align: right; font-weight: 700; color: #1C1B22;">${formatBRL(order.total)}</td>
        </tr>
      </table>
      ${addressHtml}
      ${pdfHtml}

      <p style="margin: 28px 0 0; color: #8B8894; font-size: 12px;">
        Guarde este e-mail como comprovante. Se você não fez essa compra, responda esta mensagem.
      </p>
    </div>
  `;

  const textLines = [
    `Pagamento confirmado! Pedido #${orderNumber}`,
    `Olá, ${firstName}. Recebemos o pagamento do seu pedido na PixelTech.`,
    "",
    ...order.items.map((i) => `- ${i.name}: ${i.qty} x ${formatBRL(i.price)} = ${formatBRL(i.price * i.qty)}`),
    `Total: ${formatBRL(order.total)}`,
    ...(address ? ["", "Endereço de entrega:", address] : []),
    ...(hasPdf ? ["", "O comprovante em PDF está anexado a este e-mail."] : []),
  ];

  return {
    subject: `Pagamento confirmado — pedido #${orderNumber}`,
    html,
    text: textLines.join("\n"),
  };
}

// Se o ENVIO falhar, esta função lança o erro (o sendConfirmationOnce do paymentController
// então libera a trava e tenta de novo no próximo aviso do Mercado Pago).
// Se só o PDF falhar, o email sai normalmente, sem anexo.
async function sendOrderConfirmationEmail(order, user) {
  let pdf;
  try {
    pdf = await buildReceiptPdf({
      number: order._id.toString().slice(-6).toUpperCase(),
      createdAt: order.createdAt,
      customerName: user.name,
      customerEmail: user.email,
      paymentId: order.paymentId ? String(order.paymentId) : "",
      address: order.address,
      items: order.items.map((i) => ({ name: i.name, quantity: i.qty, price: i.price })),
      total: order.total,
    });
  } catch (err) {
    console.error(`Falha ao gerar o PDF do pedido ${order._id}:`, err.message);
  }

  const { subject, html, text } = buildOrderEmail(order, user, Boolean(pdf));
  const number = order._id.toString().slice(-6).toUpperCase();

  await sendEmail({
    to: user.email,
    subject,
    html,
    text,
    attachments: pdf
      ? [{ name: `comprovante-pixeltech-${number}.pdf`, content: pdf.toString("base64") }]
      : undefined,
  });
}

module.exports = { sendOrderConfirmationEmail, buildOrderEmail };