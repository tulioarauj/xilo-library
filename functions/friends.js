// Pedido de amizade mútuo: as duas pessoas tocam em Adicionar quase ao mesmo tempo, antes de o pedido de uma chegar
// ao app da outra, e nascem dois pedidos cruzados (requests/A_B e requests/B_A). O servidor vê o segundo e aceita
// pelas duas (ver onRequestCreate em index.js). Função pura, testada em tests/friends.test.js.

/**
 * Amizade a partir de dois pedidos cruzados `r` (de quem acabou de pedir) e `back` (o pedido no sentido contrário).
 * Devolve { [caminho]: dados } das duas amizades, cada uma com acc: 1 (cada pessoa vê "aceitou seu pedido",
 * porque cada uma tinha pedido), ou null se os pedidos não são mesmo um o contrário do outro.
 */
export function mutualFriends(r, back, at = Date.now()) {
  if (!r?.from || !r.to || r.from === r.to || back?.from !== r.to || back.to !== r.from) return null;
  const name = (a, b) => String(a || b || '').slice(0, 100), photo = (a, b) => String(a || b || '');
  return {
    [`users/${r.from}/friends/${r.to}`]: { name: name(back.fromName, r.toName), photo: photo(back.fromPhoto, r.toPhoto), at, acc: 1 },
    [`users/${r.to}/friends/${r.from}`]: { name: name(r.fromName, back.toName), photo: photo(r.fromPhoto, back.toPhoto), at, acc: 1 },
  };
}
