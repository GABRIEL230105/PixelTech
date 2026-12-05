// Busca de endereço pelo CEP usando o ViaCEP (gratuito, sem chave).
// Endpoint: https://viacep.com.br/ws/{cep}/json/

// Só dígitos, no máximo 8
export const onlyCepDigits = (value) => String(value ?? "").replace(/\D/g, "").slice(0, 8);

// 69151000 -> 69151-000 (enquanto digita: 69151 -> 69151)
export const formatCep = (digits) => (digits.length > 5 ? `${digits.slice(0, 5)}-${digits.slice(5)}` : digits);

// Devolve { street, neighborhood, city, state } ou null se o CEP não existir.
// Lança erro se não conseguir consultar (sem internet, serviço fora do ar, demora demais).
export async function fetchAddressByCep(digits, signal) {
  const res = await fetch(`https://viacep.com.br/ws/${digits}/json/`, { signal });
  if (!res.ok) throw new Error(`ViaCEP respondeu ${res.status}`);

  const data = await res.json();
  if (data.erro) return null; // formato válido, mas CEP inexistente

  return {
    street: data.logradouro || "",
    neighborhood: data.bairro || "", // alguns CEPs (cidades pequenas) vêm sem rua/bairro
    city: data.localidade || "",
    state: data.uf || "",
  };
}