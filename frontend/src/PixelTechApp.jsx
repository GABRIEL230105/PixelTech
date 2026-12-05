import { useEffect, useState } from "react";
import "./styles/pixeltech.css";
import HomeScreen from "./components/HomeScreen";
import CartScreen from "./components/CartScreen";
import LoginScreen from "./components/LoginScreen";
import RegisterScreen from "./components/RegisterScreen";
import ConfirmScreen from "./components/ConfirmScreen";
import ConsultaScreen from "./components/ConsultaScreen";
import MyOrdersScreen from "./components/MyOrdersScreen";
import PixScreen from "./components/PixScreen";
import WhatsAppButton from "./components/WhatsAppButton";

const API_URL = import.meta.env.VITE_API_URL || "https://pixeltech-obxa.onrender.com/api";

// Lê o usuário salvo no navegador (só vale se ainda existir o token)
const readStoredUser = () => {
  try {
    if (!localStorage.getItem("pixeltech_token")) return null;
    return JSON.parse(localStorage.getItem("pixeltech_user") || "null");
  } catch {
    return null;
  }
};

const toUser = (data) => ({
  name: data.name,
  email: data.email,
  address: data.address,
  emailVerified: data.emailVerified,
  isAdmin: Boolean(data.isAdmin),
});

export default function PixelTechApp() {
  const [screen, setScreen] = useState("home"); // home | cart | login | register | pix | confirm | consulta | orders
  const [cart, setCart] = useState([]);
  const [paymentError, setPaymentError] = useState("");
  const [pixData, setPixData] = useState(null); // { orderId, paymentId, qrCode, qrCodeBase64, expiresAt, total }
  const [user, setUser] = useState(readStoredUser);
  const [loginOrigin, setLoginOrigin] = useState("checkout"); // de onde veio o login: "checkout" | "header"

  // Ao abrir o site com uma sessão salva, confere no servidor quem é (e se é admin)
  useEffect(() => {
    const token = localStorage.getItem("pixeltech_token");
    if (!token) return;

    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`${API_URL}/auth/me`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (cancelled) return;

        if (res.status === 401) {
          clearSession();
          return;
        }
        if (!res.ok) return; // servidor fora do ar: mantém o que está salvo

        const data = await res.json();
        const fresh = toUser(data);
        localStorage.setItem("pixeltech_user", JSON.stringify(fresh));
        setUser(fresh);
      } catch {
        // sem conexão: mantém o usuário salvo
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  const clearSession = () => {
    localStorage.removeItem("pixeltech_token");
    localStorage.removeItem("pixeltech_user");
    setUser(null);
  };

  const addToCart = (product) => {
    setCart((prev) => {
      const existing = prev.find((i) => i.id === product.id);
      if (existing) {
        return prev.map((i) => (i.id === product.id ? { ...i, qty: i.qty + 1 } : i));
      }
      return [...prev, { ...product, qty: 1 }];
    });
  };

  const removeFromCart = (id) => setCart((prev) => prev.filter((i) => i.id !== id));

  const cartCount = cart.reduce((sum, i) => sum + i.qty, 0);

  const sessionExpired = (message) => {
    clearSession();
    setPaymentError(message || "Sessão expirada, faça login novamente.");
    setLoginOrigin("checkout");
    setScreen("login");
  };

  const handleLogout = () => {
    clearSession();
    setPaymentError("");
    setScreen("home");
  };

  // Cria o pedido e gera o Pix (QR Code) na tela
  const goToPayment = async () => {
    setPaymentError("");
    const token = localStorage.getItem("pixeltech_token");

    if (!token) {
      setPaymentError("Sessão expirada, faça login novamente.");
      setLoginOrigin("checkout");
      setScreen("login");
      return;
    }

    if (cart.length === 0) {
      setPaymentError("Seu carrinho está vazio. Volte à loja e adicione um produto antes de pagar.");
      return;
    }

    try {
      const orderRes = await fetch(`${API_URL}/orders`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          items: cart.map((i) => ({ productId: i.id, qty: i.qty })),
        }),
      });
      const order = await orderRes.json();

      if (orderRes.status === 401) return sessionExpired(order.error);

      if (!orderRes.ok) {
        setPaymentError(order.error || "Não foi possível criar o pedido.");
        return;
      }

      const pixRes = await fetch(`${API_URL}/payments/pix`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ orderId: order._id }),
      });
      const pix = await pixRes.json();

      if (pixRes.status === 401) return sessionExpired(pix.error);

      if (!pixRes.ok) {
        const base = pix.error || "Não foi possível gerar o Pix.";
        setPaymentError(pix.details ? `${base} (${pix.details})` : base);
        return;
      }

      setPixData({ ...pix, orderId: order._id });
      setScreen("pix");
    } catch (err) {
      setPaymentError("Não foi possível conectar ao servidor.");
    }
  };

  // Depois de entrar ou criar a conta: decide pra onde ir
  const handleAuthenticated = (data) => {
    if (data) setUser(toUser(data));

    // Admin que entrou pelo botão do topo vai direto pro painel
    if (data && data.isAdmin && loginOrigin === "header") {
      setScreen("consulta");
      return;
    }
    // Veio do carrinho: segue pro pagamento
    if (loginOrigin === "checkout" && cart.length > 0) {
      goToPayment();
      return;
    }
    setScreen("home");
  };

  // Botão "Finalizar compra" do carrinho: se já está logado, vai direto pro Pix
  const handleCheckout = () => {
    if (user && localStorage.getItem("pixeltech_token")) {
      goToPayment();
    } else {
      setLoginOrigin("checkout");
      setScreen("login");
    }
  };

  return (
    <div className="site">
      {screen === "home" && (
        <HomeScreen
          apiUrl={API_URL}
          cartCount={cartCount}
          user={user}
          onOpenCart={() => {
            setPaymentError("");
            setScreen("cart");
          }}
          onOpenConsulta={() => setScreen("consulta")}
          onOpenLogin={() => {
            setPaymentError("");
            setLoginOrigin("header");
            setScreen("login");
          }}
          onOpenMyOrders={() => setScreen("orders")}
          onLogout={handleLogout}
          onAdd={addToCart}
        />
      )}
      {screen === "consulta" && (
        <ConsultaScreen
          apiUrl={API_URL}
          onBack={() => setScreen("home")}
          onAuthChange={(u) => setUser(u ? toUser(u) : null)}
        />
      )}
      {screen === "orders" && (
        <MyOrdersScreen
          apiUrl={API_URL}
          onBack={() => setScreen("home")}
          onSessionExpired={(message) => sessionExpired(message)}
        />
      )}
      {screen === "cart" && (
        <CartScreen
          items={cart}
          onBack={() => setScreen("home")}
          onRemove={removeFromCart}
          onCheckout={handleCheckout}
        />
      )}
      {screen === "login" && (
        <LoginScreen
          onBack={() => setScreen(loginOrigin === "header" ? "home" : "cart")}
          onLogin={handleAuthenticated}
          onGoToRegister={() => setScreen("register")}
          externalError={paymentError}
        />
      )}
      {screen === "register" && (
        <RegisterScreen
          onBack={() => setScreen("login")}
          onGoToLogin={() => setScreen("login")}
          onRegistered={handleAuthenticated}
        />
      )}
      {screen === "pix" && pixData && (
        <PixScreen
          key={pixData.paymentId} // novo Pix = tela reiniciada (contagem e consulta)
          pix={pixData}
          apiUrl={API_URL}
          error={paymentError}
          onBack={() => setScreen("cart")}
          onRetry={goToPayment}
          onPaid={() => {
            setPixData(null);
            setScreen("confirm");
          }}
        />
      )}
      {screen === "confirm" && (
        <ConfirmScreen
          onBackToHome={() => {
            setCart([]);
            setScreen("home");
          }}
        />
      )}

      {/* Erro ao finalizar a compra estando no carrinho (a tela de login já mostra o dela) */}
      {screen === "cart" && paymentError && (
        <div
          role="alert"
          onClick={() => setPaymentError("")}
          style={{
            position: "fixed",
            left: "50%",
            bottom: 24,
            transform: "translateX(-50%)",
            background: "#FEE2E2",
            color: "#991B1B",
            padding: "0.75rem 1.1rem",
            borderRadius: 12,
            fontWeight: 600,
            zIndex: 2000,
            maxWidth: "90vw",
            cursor: "pointer",
            boxShadow: "0 6px 24px rgba(0,0,0,0.12)",
          }}
        >
          {paymentError}
        </div>
      )}

      <WhatsAppButton />
    </div>
  );
}