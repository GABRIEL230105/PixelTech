// E-mail enviado ao cliente a cada mudança de status feita pelo admin
// (em separação, rota de entrega, entregue). Envio pela API do Brevo, como os outros.

const { sendEmail } = require("../services/emailService");

// Nome, endereço e produtos vêm do que o usuário digitou, então são "escapados" no HTML
function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const formatBRL = (v) => Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

function formatAddress(a) {
  if (!a) return "";
  const l1 = [a.street, a.number].filter(Boolean).join(", ");
  const l2 = [a.neighborhood, [a.city, a.state].filter(Boolean).join(" - ")].filter(Boolean).join(" · ");
  return [l1, l2, a.zip ? `CEP ${a.zip}` : ""].filter(Boolean).join("\n");
}

const STEPS = [
  { key: "pago", label: "Pago" },
  { key: "separacao", label: "Em separação" },
  { key: "rota_entrega", label: "Rota de entrega" },
  { key: "entregue", label: "Entregue" },
];

const MESSAGES = {
  separacao: {
    subject: (n) => `Seu pedido #${n} está em separação`,
    title: "Estamos separando o seu pedido",
    text: "Seu pagamento foi confirmado e já estamos separando os itens do seu pedido. Avisaremos assim que ele sair para entrega.",
  },
  rota_entrega: {
    subject: (n) => `Seu pedido #${n} saiu para entrega`,
    title: "Seu pedido saiu para entrega",
    text: "Seu pedido já está a caminho do endereço abaixo. Fique atento para receber.",
  },
  entregue: {
    subject: (n) => `Seu pedido #${n} foi entregue`,
    title: "Pedido entregue!",
    text: "Seu pedido foi entregue. Obrigado por comprar na PixelTech! Se algo não estiver certo, é só responder este e-mail.",
  },
};

// Monta assunto, HTML e texto do e-mail. Não envia nada (dá pra testar sozinho).
function buildOrderStatusEmail(order, user) {
  const msg = MESSAGES[order.status === "enviado" ? "rota_entrega" : order.status];
  if (!msg) return null; // só existem e-mails para separação, rota de entrega e entregue

  const status = order.status === "enviado" ? "rota_entrega" : order.status;
  const number = order._id.toString().slice(-6).toUpperCase();
  const firstName = String(user.name || "").trim().split(" ")[0] || "cliente";
  const current = STEPS.findIndex((s) => s.key === status);
  const address = status === "entregue" ? "" : formatAddress(order.address);
  const site = (process.env.FRONTEND_URL || "").trim().replace(/\/$/, "");

  // Linha do tempo compatível com e-mail: uma tabela com 4 colunas
  const timeline = STEPS.map((s, i) => {
    const done = i <= current;
    return `
      <td style="width:25%;padding:0 3px;text-align:center;vertical-align:top;">
        <div style="height:5px;border-radius:3px;background:${done ? "#635BFF" : "#E4E4E7"};"></div>
        <div style="margin-top:8px;font-size:11px;line-height:1.3;color:${done ? "#1C1B22" : "#8B8894"};font-weight:${i === current ? 700 : 500};">${s.label}</div>
      </td>`;
  }).join("");

  const itemsHtml = order.items
    .map(
      (i) => `
      <tr>
        <td style="padding:6px 0;color:#3F3F46;font-size:14px;">${i.qty} × ${escapeHtml(i.name)}</td>
        <td style="padding:6px 0;text-align:right;color:#3F3F46;font-size:14px;white-space:nowrap;">${formatBRL(i.price * i.qty)}</td>
      </tr>`
    )
    .join("");

  const addressHtml = address
    ? `
      <p style="margin:22px 0 4px;font-size:13px;font-weight:600;color:#1C1B22;">Endereço de entrega</p>
      <p style="margin:0;font-size:14px;color:#55525E;line-height:1.5;">${escapeHtml(address).replace(/\n/g, "<br />")}</p>`
    : "";

  const siteHtml = site.startsWith("http")
    ? `<p style="margin:22px 0 0;"><a href="${escapeHtml(site)}" style="display:inline-block;background:#635BFF;color:#fff;text-decoration:none;font-weight:600;font-size:14px;padding:11px 20px;border-radius:999px;">Abrir a loja</a></p>
       <p style="margin:8px 0 0;font-size:12px;color:#8B8894;">Para acompanhar, entre na sua conta e clique no ícone de entrega no topo.</p>`
    : "";

  const html = `
    <div style="font-family:-apple-system,'Segoe UI',Roboto,sans-serif;max-width:520px;margin:0 auto;padding:24px;">
      <h2 style="margin:0 0 8px;color:#1C1B22;">${escapeHtml(msg.title)}</h2>
      <p style="margin:0 0 20px;color:#55525E;line-height:1.5;">Olá, ${escapeHtml(firstName)}. ${escapeHtml(msg.text)}</p>

      <div style="background:#F7F5F1;border-radius:12px;padding:14px 18px;margin-bottom:20px;">
        <span style="color:#8B8894;font-size:12px;">Pedido</span><br />
        <span style="font-size:20px;font-weight:700;letter-spacing:2px;color:#1C1B22;">#${number}</span>
      </div>

      <table style="width:100%;border-collapse:collapse;margin-bottom:22px;"><tr>${timeline}</tr></table>

      <table style="width:100%;border-collapse:collapse;">
        ${itemsHtml}
        <tr>
          <td style="padding:12px 0 0;border-top:1px solid #E9E6DF;font-weight:700;color:#1C1B22;">Total</td>
          <td style="padding:12px 0 0;border-top:1px solid #E9E6DF;text-align:right;font-weight:700;color:#1C1B22;">${formatBRL(order.total)}</td>
        </tr>
      </table>
      ${addressHtml}
      ${siteHtml}

      <p style="margin:26px 0 0;color:#8B8894;font-size:12px;">Dúvidas sobre o pedido? Responda esta mensagem.</p>
    </div>`;

  const text = [
    msg.title,
    `Olá, ${firstName}. ${msg.text}`,
    "",
    `Pedido #${number}`,
    ...order.items.map((i) => `- ${i.qty} x ${i.name}: ${formatBRL(i.price * i.qty)}`),
    `Total: ${formatBRL(order.total)}`,
    ...(address ? ["", "Endereço de entrega:", address] : []),
  ].join("\n");

  return { subject: msg.subject(number), html, text };
}

// Lança erro se o envio falhar (quem chama decide o que fazer: o status já foi salvo)
async function sendOrderStatusEmail(order, user) {
  const email = buildOrderStatusEmail(order, user);
  if (!email) return false;

  await sendEmail({ to: user.email, subject: email.subject, html: email.html, text: email.text });
  return true;
}

module.exports = { sendOrderStatusEmail, buildOrderStatusEmail };