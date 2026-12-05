// Envio por API HTTP (porta 443). SMTP é bloqueado no plano grátis do Render.
// Requer Node 18+ (fetch nativo).

const BREVO_URL = "https://api.brevo.com/v3/smtp/email";

const escapeHtml = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[c]));

const brl = (n) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(n);

async function sendEmail({ to, subject, html, text, attachments }) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);

  try {
    const res = await fetch(BREVO_URL, {
      method: "POST",
      signal: controller.signal,
      headers: {
        "api-key": process.env.BREVO_API_KEY,
        "content-type": "application/json",
        accept: "application/json",
      },
      body: JSON.stringify({
        sender: { name: "PixelTech", email: process.env.BREVO_SENDER },
        to: [{ email: to }],
        subject,
        htmlContent: html,
        ...(text ? { textContent: text } : {}),
        // attachments: [{ name: "arquivo.pdf", content: "<base64>" }]
        ...(attachments?.length ? { attachment: attachments } : {}),
      }),
    });

    if (!res.ok) {
      const body = await res.text().catch(() => "");
      throw new Error(`Brevo ${res.status}: ${body}`);
    }
  } finally {
    clearTimeout(timer);
  }
}

// ---------- Código de confirmação de email ----------
async function sendVerificationCode(to, code) {
  const html = `
  <div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;padding:24px;color:#1C1B22">
    <h2 style="margin:0 0 8px">Confirme seu email</h2>
    <p style="color:#52525B">Use o código abaixo para confirmar seu email na PixelTech.</p>
    <p style="font-size:32px;font-weight:700;letter-spacing:8px;text-align:center;
              background:#F5F4F0;border-radius:12px;padding:16px;margin:24px 0">${escapeHtml(code)}</p>
    <p style="color:#71717A;font-size:13px">O código expira em 10 minutos.
    Se você não pediu isso, pode ignorar este email.</p>
  </div>`;
  return sendEmail({ to, subject: `${code} é o seu código de confirmação`, html });
}

// ---------- Comprovante de compra ----------
// order: { number, createdAt, customerName, paymentId, paymentMethod,
//          items: [{ name, quantity, price }], total }
async function sendReceipt(to, order, pdfBuffer) {
  const rows = order.items
    .map(
      (i) => `
      <tr>
        <td style="padding:8px 0;border-bottom:1px solid #eee">${escapeHtml(i.name)}</td>
        <td style="padding:8px 0;border-bottom:1px solid #eee;text-align:center">${Number(i.quantity)}</td>
        <td style="padding:8px 0;border-bottom:1px solid #eee;text-align:right">${brl(i.price * i.quantity)}</td>
      </tr>`
    )
    .join("");

  const date = new Date(order.createdAt || Date.now()).toLocaleString("pt-BR", {
    timeZone: "America/Manaus",
  });

  const html = `
  <div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;padding:24px;color:#1C1B22">
    <h2 style="margin:0 0 4px">Compra confirmada ✔</h2>
    <p style="color:#52525B;margin:0 0 20px">Olá, ${escapeHtml(order.customerName || "cliente")}! Recebemos o seu pagamento.</p>

    <table style="width:100%;font-size:14px;margin-bottom:16px">
      <tr><td style="color:#71717A">Pedido</td><td style="text-align:right">#${escapeHtml(order.number)}</td></tr>
      <tr><td style="color:#71717A">Data</td><td style="text-align:right">${escapeHtml(date)}</td></tr>
      ${order.paymentMethod ? `<tr><td style="color:#71717A">Pagamento</td><td style="text-align:right">${escapeHtml(order.paymentMethod)}</td></tr>` : ""}
      ${order.paymentId ? `<tr><td style="color:#71717A">ID do pagamento</td><td style="text-align:right">${escapeHtml(order.paymentId)}</td></tr>` : ""}
    </table>

    <table style="width:100%;font-size:14px;border-collapse:collapse">
      <tr style="color:#71717A;text-align:left">
        <th style="padding-bottom:6px">Produto</th>
        <th style="padding-bottom:6px;text-align:center">Qtd</th>
        <th style="padding-bottom:6px;text-align:right">Valor</th>
      </tr>
      ${rows}
      <tr>
        <td colspan="2" style="padding-top:12px;font-weight:700">Total</td>
        <td style="padding-top:12px;text-align:right;font-weight:700;font-size:16px">${brl(order.total)}</td>
      </tr>
    </table>

    <p style="color:#71717A;font-size:12px;margin-top:24px">
      ${pdfBuffer ? "O comprovante em PDF está anexado a este email. " : ""}Guarde este email como comprovante. Dúvidas? Responda esta mensagem.
    </p>
  </div>`;

  const attachments = pdfBuffer
    ? [{ name: `comprovante-pixeltech-${order.number}.pdf`, content: pdfBuffer.toString("base64") }]
    : undefined;

  return sendEmail({
    to,
    subject: `Compra confirmada - Pedido #${order.number} - PixelTech`,
    html,
    attachments,
  });
}

module.exports = { sendEmail, sendVerificationCode, sendReceipt };