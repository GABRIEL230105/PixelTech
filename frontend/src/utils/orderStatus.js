// Fluxo do pedido depois de pago (usado na tela do cliente e no painel do admin)
export const STEPS = [
  { key: "pago", label: "Pago" },
  { key: "separacao", label: "Em separação" },
  { key: "rota_entrega", label: "Rota de entrega" },
  { key: "entregue", label: "Entregue" },
];

// "enviado" é o valor antigo do banco; na tela vale como "rota de entrega"
export const normalizeStatus = (status) => (status === "enviado" ? "rota_entrega" : status);

// Posição do pedido na linha do tempo (-1 = ainda não pago ou cancelado)
export const stepIndex = (status) => STEPS.findIndex((s) => s.key === normalizeStatus(status));

export const STATUS_INFO = {
  pendente: { label: "Aguardando pagamento", bg: "#FEF3C7", color: "#92400E" },
  pago: { label: "Pago", bg: "#DCFCE7", color: "#166534" },
  separacao: { label: "Em separação", bg: "#DBEAFE", color: "#1E40AF" },
  rota_entrega: { label: "Rota de entrega", bg: "#EDE9FE", color: "#5B21B6" },
  entregue: { label: "Entregue", bg: "#D1FAE5", color: "#065F46" },
  cancelado: { label: "Cancelado", bg: "#FEE2E2", color: "#991B1B" },
};

export const statusInfo = (status) => STATUS_INFO[normalizeStatus(status)] || STATUS_INFO.pendente;

// Próxima ação do admin para cada status (só pedidos pagos andam)
export const NEXT_ACTION = {
  pago: { to: "separacao", label: "Iniciar separação" },
  separacao: { to: "rota_entrega", label: "Saiu para entrega" },
  rota_entrega: { to: "entregue", label: "Marcar como entregue" },
  enviado: { to: "entregue", label: "Marcar como entregue" },
};

export const formatAddress = (a) => {
  if (!a) return "";
  const l1 = [a.street, a.number].filter(Boolean).join(", ");
  const l2 = [a.neighborhood, [a.city, a.state].filter(Boolean).join(" - ")].filter(Boolean).join(" · ");
  return [l1, l2, a.zip ? `CEP ${a.zip}` : ""].filter(Boolean).join(" | ");
};