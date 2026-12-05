// Gera o PDF do comprovante em memória (Buffer), sem salvar arquivo em disco.
// Usa pdfkit (JavaScript puro, funciona no Render grátis e no Docker).
//   npm i pdfkit

const PDFDocument = require("pdfkit");

const brl = (n) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" })
    .format(n)
    .replace(/\u00a0/g, " ");

const INK = "#1C1B22";
const MUTED = "#71717A";
const ACCENT = "#635BFF";
const LINE = "#E4E4E7";

// order: { number, createdAt, customerName, customerEmail, paymentId, paymentMethod,
//          address?: { street, number, neighborhood, city, state, zip },
//          items: [{ name, quantity, price }], total }
function buildReceiptPdf(order) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", margin: 50 });
    const chunks = [];
    doc.on("data", (c) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const left = 50;
    const right = 545; // largura A4 (595) - margem

    // ---------- Cabeçalho ----------
    doc.rect(left, 50, 6, 38).fill(ACCENT);
    doc.fillColor(INK).font("Helvetica-Bold").fontSize(22).text("PixelTech", left + 16, 50);
    doc.fillColor(MUTED).font("Helvetica").fontSize(10).text("Comprovante de compra", left + 16, 76);

    doc.fillColor(INK).font("Helvetica-Bold").fontSize(12)
      .text(`Pedido #${order.number}`, 300, 56, { width: right - 300, align: "right" });
    const date = new Date(order.createdAt || Date.now()).toLocaleString("pt-BR", {
      timeZone: "America/Manaus",
    });
    doc.fillColor(MUTED).font("Helvetica").fontSize(10)
      .text(date, 300, 74, { width: right - 300, align: "right" });

    let y = 115;
    doc.moveTo(left, y).lineTo(right, y).strokeColor(LINE).lineWidth(1).stroke();
    y += 18;

    // ---------- Dados do cliente e do pagamento ----------
    const info = [];
    if (order.customerName) info.push(["Cliente", order.customerName]);
    if (order.customerEmail) info.push(["Email", order.customerEmail]);
    if (order.paymentMethod) info.push(["Forma de pagamento", String(order.paymentMethod).toUpperCase()]);
    if (order.paymentId) info.push(["ID do pagamento", String(order.paymentId)]);

    const a = order.address;
    if (a && (a.street || a.city)) {
      const linha1 = [a.street, a.number].filter(Boolean).join(", ");
      const linha2 = [a.neighborhood, [a.city, a.state].filter(Boolean).join(" - "), a.zip]
        .filter(Boolean)
        .join(" | ");
      info.push(["Endereço de entrega", [linha1, linha2].filter(Boolean).join("\n")]);
    }

    for (const [label, value] of info) {
      doc.fillColor(MUTED).font("Helvetica").fontSize(9).text(label, left, y, { width: 130 });
      const h = doc.fillColor(INK).font("Helvetica").fontSize(10)
        .text(value, left + 140, y - 1, { width: right - left - 140 }).y - (y - 1);
      y += Math.max(h, 12) + 6;
    }

    y += 8;

    // ---------- Tabela de itens ----------
    const col = { name: left, qty: 320, unit: 380, sub: 465 };
    const drawHead = () => {
      doc.fillColor(MUTED).font("Helvetica-Bold").fontSize(9);
      doc.text("PRODUTO", col.name, y, { width: 260 });
      doc.text("QTD", col.qty, y, { width: 50, align: "center" });
      doc.text("UNITÁRIO", col.unit, y, { width: 75, align: "right" });
      doc.text("SUBTOTAL", col.sub, y, { width: right - col.sub, align: "right" });
      y += 16;
      doc.moveTo(left, y).lineTo(right, y).strokeColor(LINE).stroke();
      y += 8;
    };
    drawHead();

    for (const item of order.items) {
      const nameH = doc.font("Helvetica").fontSize(10).heightOfString(String(item.name), { width: 260 });
      const rowH = Math.max(nameH, 12);

      if (y + rowH > 740) {
        doc.addPage();
        y = 50;
        drawHead();
      }

      doc.fillColor(INK).font("Helvetica").fontSize(10);
      doc.text(String(item.name), col.name, y, { width: 260 });
      doc.text(String(item.quantity), col.qty, y, { width: 50, align: "center" });
      doc.text(brl(item.price), col.unit, y, { width: 75, align: "right" });
      doc.text(brl(item.price * item.quantity), col.sub, y, { width: right - col.sub, align: "right" });
      y += rowH + 8;
      doc.moveTo(left, y - 4).lineTo(right, y - 4).strokeColor(LINE).stroke();
    }

    // ---------- Total ----------
    if (y + 60 > 780) {
      doc.addPage();
      y = 50;
    }
    y += 10;
    doc.fillColor(INK).font("Helvetica-Bold").fontSize(12).text("Total pago", col.unit - 60, y, { width: 135, align: "right" });
    doc.fillColor(ACCENT).font("Helvetica-Bold").fontSize(16)
      .text(brl(order.total), col.sub - 20, y - 2, { width: right - col.sub + 20, align: "right" });

    // ---------- Rodapé ----------
    doc.fillColor(MUTED).font("Helvetica").fontSize(8)
      .text(
        "Documento gerado automaticamente pela PixelTech. Guarde-o como comprovante de compra.",
        left,
        770,
        { width: right - left, align: "center" }
      );

    doc.end();
  });
}

module.exports = { buildReceiptPdf };