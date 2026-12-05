import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, QrCode, Copy, Check } from "lucide-react";
import Logo from "./Logo";
import { formatBRL } from "../utils/format";

const POLL_MS = 10000; // consulta o status a cada 10 s (o backend limita ~150 pedidos/15 min por IP)

const mmss = (totalSeconds) => {
  const m = String(Math.floor(totalSeconds / 60)).padStart(2, "0");
  const s = String(totalSeconds % 60).padStart(2, "0");
  return `${m}:${s}`;
};

export default function PixScreen({ pix, apiUrl, onPaid, onBack, onRetry, error }) {
  const [copied, setCopied] = useState(false);
  const [checking, setChecking] = useState(false);
  const [message, setMessage] = useState("");
  const [cancelled, setCancelled] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(() => {
    const end = pix.expiresAt ? new Date(pix.expiresAt).getTime() : Date.now() + 30 * 60 * 1000;
    return Math.max(0, Math.floor((end - Date.now()) / 1000));
  });

  const doneRef = useRef(false); // evita chamar onPaid duas vezes

  const expired = secondsLeft <= 0 || cancelled;

  // Contagem regressiva
  useEffect(() => {
    if (expired) return;
    const t = setInterval(() => setSecondsLeft((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(t);
  }, [expired]);

  // Pergunta ao backend se o pedido já foi pago
  const checkStatus = useCallback(
    async (manual = false) => {
      if (doneRef.current) return;
      const token = localStorage.getItem("pixeltech_token");
      if (!token) {
        setMessage("Sessão expirada, faça login novamente.");
        return;
      }

      if (manual) setChecking(true);
      try {
        const res = await fetch(`${apiUrl}/payments/pix/${pix.orderId}/status`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await res.json().catch(() => ({}));

        if (res.ok) {
          if (data.status === "pago") {
            doneRef.current = true;
            onPaid();
          } else if (data.status === "cancelado") {
            setCancelled(true);
          } else if (manual) {
            setMessage("Ainda não recebemos o pagamento. Pode levar alguns segundos depois de pagar.");
          }
        } else if (manual) {
          setMessage(data.error || "Não foi possível consultar o pagamento agora.");
        }
      } catch (err) {
        if (manual) setMessage("Não foi possível conectar ao servidor.");
      } finally {
        if (manual) setChecking(false);
      }
    },
    [apiUrl, pix.orderId, onPaid]
  );

  // Consulta automática enquanto o Pix estiver válido
  useEffect(() => {
    if (expired) return;
    const t = setInterval(() => checkStatus(false), POLL_MS);
    return () => clearInterval(t);
  }, [expired, checkStatus]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(pix.qrCode);
    } catch (err) {
      // Fallback para navegadores sem permissão de área de transferência
      const el = document.createElement("textarea");
      el.value = pix.qrCode;
      document.body.appendChild(el);
      el.select();
      document.execCommand("copy");
      document.body.removeChild(el);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  return (
    <div className="screen">
      <div className="home-header-bar">
        <div className="cart-header content-wrap">
          <button className="icon-btn" onClick={onBack} aria-label="Voltar">
            <ChevronLeft size={20} />
          </button>
          <Logo size={26} />
        </div>
      </div>

      <div className="login-wrap narrow-wrap">
        <div className="login-icon">
          <QrCode size={22} color="white" />
        </div>
        <h2 className="login-title">Pague com Pix</h2>
        <p className="login-sub">
          Abra o app do seu banco, escolha pagar com Pix e escaneie o QR Code.
        </p>

        <p style={{ textAlign: "center", fontSize: 22, fontWeight: 700, margin: "4px 0 12px" }}>
          {formatBRL(pix.total)}
        </p>

        {!expired ? (
          <>
            <div
              style={{
                background: "#fff",
                borderRadius: 16,
                padding: 12,
                width: 240,
                height: 240,
                margin: "0 auto 12px",
                boxShadow: "0 2px 12px rgba(0,0,0,0.08)",
              }}
            >
              <img
                src={`data:image/png;base64,${pix.qrCodeBase64}`}
                alt="QR Code do Pix"
                style={{ width: "100%", height: "100%", display: "block" }}
              />
            </div>

            <p style={{ textAlign: "center", fontSize: 13, color: "#71717A", margin: "0 0 16px" }}>
              Este QR Code expira em <strong>{mmss(secondsLeft)}</strong>
            </p>

            <p className="section-label">Ou use o Pix copia e cola</p>
            <div className="field">
              <input type="text" readOnly value={pix.qrCode} onFocus={(e) => e.target.select()} />
            </div>

            <button className="primary-btn login-submit" onClick={handleCopy}>
              {copied ? (
                <>
                  <Check size={16} style={{ verticalAlign: "-3px" }} /> Código copiado!
                </>
              ) : (
                <>
                  <Copy size={16} style={{ verticalAlign: "-3px" }} /> Copiar código Pix
                </>
              )}
            </button>

            {message && <p className="form-feedback error">{message}</p>}

            <p className="login-alt">
              Já pagou?{" "}
              <span className="login-link" onClick={checking ? undefined : () => checkStatus(true)}>
                {checking ? "Verificando..." : "Verificar pagamento"}
              </span>
            </p>
            <p style={{ textAlign: "center", fontSize: 12, color: "#8B8894" }}>
              Vamos confirmar automaticamente assim que o pagamento chegar. Não feche esta tela.
            </p>
          </>
        ) : (
          <>
            <p className="form-feedback error">
              Este Pix expirou ou foi cancelado. Gere um novo para concluir a compra.
            </p>
            {error && <p className="form-feedback error">{error}</p>}
            <button className="primary-btn login-submit" onClick={onRetry}>
              Gerar novo Pix
            </button>
          </>
        )}
      </div>
    </div>
  );
}