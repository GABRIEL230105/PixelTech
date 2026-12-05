import { useCallback, useEffect, useState } from "react";
import { ChevronLeft, RefreshCw, Check, PackageOpen } from "lucide-react";
import Logo from "./Logo";
import { formatBRL } from "../utils/format";
import { STEPS, stepIndex, statusInfo } from "../utils/orderStatus";

const REFRESH_MS = 30000; // atualiza sozinho a cada 30 s

function Timeline({ status }) {
  const current = stepIndex(status);

  return (
    <div style={{ display: "flex", alignItems: "flex-start", margin: "18px 0 4px" }}>
      {STEPS.map((step, i) => {
        const done = i <= current;
        const isCurrent = i === current;
        return (
          <div key={step.key} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", position: "relative" }}>
            {/* linha ligando ao passo anterior */}
            {i > 0 && (
              <div
                style={{
                  position: "absolute",
                  top: 13,
                  right: "50%",
                  width: "100%",
                  height: 3,
                  background: i <= current ? "#635BFF" : "#E4E4E7",
                  zIndex: 0,
                }}
              />
            )}
            <div
              style={{
                width: 28,
                height: 28,
                borderRadius: "50%",
                background: done ? "#635BFF" : "#fff",
                border: `2px solid ${done ? "#635BFF" : "#D4D4D8"}`,
                color: "#fff",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                zIndex: 1,
                boxShadow: isCurrent ? "0 0 0 4px rgba(99,91,255,0.2)" : "none",
              }}
            >
              {done && <Check size={15} strokeWidth={3} />}
            </div>
            <span
              style={{
                marginTop: 8,
                fontSize: 11.5,
                textAlign: "center",
                lineHeight: 1.25,
                fontWeight: isCurrent ? 700 : 500,
                color: done ? "#1C1B22" : "#8B8894",
              }}
            >
              {step.label}
            </span>
          </div>
        );
      })}
    </div>
  );
}

export default function MyOrdersScreen({ apiUrl, onBack, onSessionExpired }) {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(
    async (silent = false) => {
      const token = localStorage.getItem("pixeltech_token");
      if (!token) {
        onSessionExpired && onSessionExpired();
        return;
      }
      if (!silent) setLoading(true);
      try {
        const res = await fetch(`${apiUrl}/orders/my`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await res.json().catch(() => ({}));

        if (res.status === 401) {
          onSessionExpired && onSessionExpired(data.error);
          return;
        }
        if (!res.ok) throw new Error(data.error || "Não foi possível carregar seus pedidos.");

        setOrders(Array.isArray(data) ? data : []);
        setError("");
      } catch (err) {
        if (!silent) setError(err.message || "Não foi possível conectar ao servidor.");
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [apiUrl, onSessionExpired]
  );

  useEffect(() => {
    load(false);
    const t = setInterval(() => load(true), REFRESH_MS);
    return () => clearInterval(t);
  }, [load]);

  const fmtDate = (d) =>
    new Date(d).toLocaleString("pt-BR", { timeZone: "America/Manaus", dateStyle: "short", timeStyle: "short" });

  return (
    <div className="screen">
      <div className="home-header-bar">
        <div className="cart-header content-wrap">
          <button className="icon-btn" onClick={onBack} aria-label="Voltar">
            <ChevronLeft size={20} />
          </button>
          <Logo size={26} />
          <button className="icon-btn" onClick={() => load(false)} aria-label="Atualizar" title="Atualizar" style={{ marginLeft: "auto" }}>
            <RefreshCw size={18} />
          </button>
        </div>
      </div>

      <div className="content-wrap" style={{ maxWidth: 720, margin: "0 auto", paddingTop: 24, paddingBottom: 48 }}>
        <h2 style={{ fontSize: "1.4rem", fontWeight: 700, color: "#1C1B22", margin: "0 0 4px" }}>Meus pedidos</h2>
        <p style={{ color: "#71717A", fontSize: 14, margin: "0 0 20px" }}>
          Acompanhe aqui o andamento das suas compras. A tela atualiza sozinha.
        </p>

        {loading && <p style={{ color: "#52525B" }}>Carregando seus pedidos...</p>}
        {error && (
          <div style={{ background: "#FEE2E2", color: "#991B1B", padding: 14, borderRadius: 12, fontWeight: 500 }}>{error}</div>
        )}

        {!loading && !error && orders.length === 0 && (
          <div style={{ textAlign: "center", padding: "48px 16px", color: "#71717A" }}>
            <PackageOpen size={40} strokeWidth={1.5} />
            <p style={{ marginTop: 12 }}>Você ainda não fez nenhum pedido.</p>
            <button className="primary-btn" onClick={onBack} style={{ marginTop: 8 }}>
              Ir para a loja
            </button>
          </div>
        )}

        <div style={{ display: "grid", gap: 16 }}>
          {orders.map((order) => {
            const info = statusInfo(order.status);
            const idx = stepIndex(order.status);
            return (
              <div
                key={order._id}
                style={{ background: "#fff", borderRadius: 16, padding: 20, boxShadow: "0 4px 20px rgba(0,0,0,0.05)" }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
                  <div>
                    <div style={{ fontFamily: "monospace", fontWeight: 700, fontSize: 16, letterSpacing: 1 }}>
                      #{String(order._id).slice(-6).toUpperCase()}
                    </div>
                    <div style={{ fontSize: 12.5, color: "#8B8894" }}>{fmtDate(order.createdAt)}</div>
                  </div>
                  <span
                    style={{
                      background: info.bg,
                      color: info.color,
                      padding: "4px 12px",
                      borderRadius: 999,
                      fontSize: 12,
                      fontWeight: 700,
                    }}
                  >
                    {info.label}
                  </span>
                </div>

                <div style={{ margin: "14px 0 0", fontSize: 14, color: "#3F3F46" }}>
                  {order.items.map((i, k) => (
                    <div key={k} style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "3px 0" }}>
                      <span>
                        {i.qty}× {i.name}
                      </span>
                      <span style={{ whiteSpace: "nowrap" }}>{formatBRL(i.price * i.qty)}</span>
                    </div>
                  ))}
                  <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 700, borderTop: "1px solid #F0F0F2", marginTop: 8, paddingTop: 8 }}>
                    <span>Total</span>
                    <span>{formatBRL(order.total)}</span>
                  </div>
                </div>

                {idx >= 0 && <Timeline status={order.status} />}
                {order.status === "pendente" && (
                  <p style={{ fontSize: 13, color: "#92400E", margin: "14px 0 0" }}>
                    Este pedido ainda não foi pago. Se você já pagou o Pix, aguarde alguns segundos e atualize.
                  </p>
                )}
                {order.status === "cancelado" && (
                  <p style={{ fontSize: 13, color: "#991B1B", margin: "14px 0 0" }}>
                    Este pedido foi cancelado (Pix expirado ou pagamento não concluído).
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}