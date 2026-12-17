/** The checkout page a person sees when they open a pay link in a browser or wallet. */

const esc = (s: string) => s.replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]!);
/** JSON that is safe to drop inside a <script> tag. */
const jsonForScript = (v: unknown) => JSON.stringify(v).replace(/</g, "\\u003c");

export function checkoutPage(t: {
  amount: string;
  from: string;
  to: string;
  group: string;
  amountCents: number;
  expiresAt: string;
  blocked: string | null;
  chainName: string;
  chainId: number;
}) {
  const first = (n: string) => esc(n.split(" ")[0]!);
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
<meta name="robots" content="noindex" />
<title>Pay ${first(t.to)} ${esc(t.amount)} · Tabline</title>
<style>
  :root { color-scheme: dark; --iris: #7C5CFF; --mint: #5EEAD4; --rose: #FF6B81; --text: #F6F5FB; --dim: rgba(246,245,251,.62); --faint: rgba(246,245,251,.4); }
  * { box-sizing: border-box; }
  body { margin: 0; min-height: 100vh; font: 16px/1.45 -apple-system, BlinkMacSystemFont, "SF Pro Text", Inter, system-ui, sans-serif; color: var(--text);
    background: radial-gradient(60% 45% at 15% 0%, #3A2C8F 0%, transparent 70%), radial-gradient(50% 40% at 100% 30%, #0F3A47 0%, transparent 70%), #0A0B1A;
    display: flex; align-items: center; justify-content: center; padding: 24px; }
  .card { width: 100%; max-width: 400px; padding: 28px 24px; border-radius: 28px; background: linear-gradient(rgba(255,255,255,.1), rgba(255,255,255,.04));
    border: 1px solid rgba(255,255,255,.14); backdrop-filter: blur(24px); -webkit-backdrop-filter: blur(24px); box-shadow: 0 30px 80px rgba(0,0,0,.45); }
  .brand { display: flex; align-items: center; gap: 8px; font-weight: 700; letter-spacing: -.2px; color: var(--dim); font-size: 14px; }
  .dot { width: 10px; height: 10px; border-radius: 50%; background: linear-gradient(135deg, #A897FF, #5EEAD4); }
  h1 { margin: 22px 0 4px; font-size: 15px; font-weight: 500; color: var(--dim); }
  .amount { font-size: 52px; font-weight: 750; letter-spacing: -1.5px; font-variant-numeric: tabular-nums; }
  .rows { margin: 22px 0; border-top: 1px solid rgba(255,255,255,.1); }
  .row { display: flex; justify-content: space-between; gap: 12px; padding: 12px 0; border-bottom: 1px solid rgba(255,255,255,.1); font-size: 15px; }
  .row span:first-child { color: var(--dim); }
  .row span:last-child { font-weight: 600; text-align: right; }
  button { width: 100%; height: 54px; border: 0; border-radius: 27px; font: inherit; font-weight: 700; font-size: 17px; color: #fff; cursor: pointer;
    background: linear-gradient(180deg, #A897FF, #6247EE); box-shadow: 0 10px 30px rgba(124,92,255,.45); }
  button:disabled { opacity: .55; cursor: default; }
  .note { margin-top: 14px; font-size: 13px; color: var(--faint); text-align: center; }
  .msg { margin-top: 14px; padding: 12px 14px; border-radius: 14px; font-size: 14px; display: none; }
  .msg.err { display: block; background: rgba(255,107,129,.14); color: #FFB3BF; }
  .msg.info { display: block; background: rgba(255,255,255,.07); color: var(--dim); }
  .done { text-align: center; display: none; }
  .check { width: 76px; height: 76px; margin: 8px auto 12px; border-radius: 50%; background: var(--mint); color: #062B26; font-size: 40px; font-weight: 800;
    display: flex; align-items: center; justify-content: center; box-shadow: 0 0 40px rgba(94,234,212,.5); }
  a { color: #BBAEFF; }
</style>
</head>
<body>
<main class="card">
  <div class="brand"><span class="dot"></span>Tabline</div>
  <section id="pay">
    <h1>${esc(t.from)} pays ${esc(t.to)}</h1>
    <div class="amount">${esc(t.amount)}</div>
    <div class="rows">
      <div class="row"><span>For</span><span>${esc(t.group)}</span></div>
      <div class="row"><span>Paid in</span><span>USDC on ${esc(t.chainName)}</span></div>
      <div class="row"><span>Network fee</span><span>None for you</span></div>
      <div class="row"><span>Link expires</span><span id="expires">…</span></div>
    </div>
    ${
      t.blocked
        ? `<div class="msg info" style="display:block">${esc(t.blocked)}</div>`
        : `<button id="go">Pay ${esc(t.amount)} with my wallet</button>
    <div id="msg" class="msg"></div>
    <p class="note">You'll sign one approval for exactly ${esc(t.amount)} USDC to ${first(t.to)}. This link works once.</p>`
    }
  </section>
  <section id="done" class="done">
    <div class="check">✓</div>
    <h1 style="margin:0">Paid ${first(t.to)}</h1>
    <div class="amount">${esc(t.amount)}</div>
    <p class="note">Recorded in “${esc(t.group)}” on Tabline. <a id="tx" target="_blank" rel="noopener">View on Basescan</a></p>
  </section>
</main>
<script type="module">
  const T = ${jsonForScript({ amountUsd: t.amountCents / 100, expiresAt: t.expiresAt, chainId: t.chainId, explorer: t.chainId === 8453 ? "https://basescan.org" : "https://sepolia.basescan.org" })};
  const $ = (id) => document.getElementById(id);
  const tick = () => {
    const left = new Date(T.expiresAt).getTime() - Date.now();
    $("expires").textContent = left <= 0 ? "Expired" : left < 3600e3 ? Math.ceil(left / 60e3) + " min" : new Date(T.expiresAt).toLocaleTimeString();
  };
  tick(); setInterval(tick, 15e3);

  const go = $("go");
  const show = (text, kind = "err") => { const m = $("msg"); m.className = "msg " + kind; m.textContent = text; };

  if (go) go.onclick = async () => {
    if (!window.ethereum) {
      show("No wallet found. Open this link inside MetaMask, Coinbase Wallet or another crypto wallet's browser.");
      return;
    }
    go.disabled = true; go.textContent = "Connecting wallet…";
    try {
      const [{ createWalletClient, custom }, { x402Client, wrapFetchWithPayment }, { registerExactEvmScheme }] = await Promise.all([
        import("https://esm.sh/viem@2.58.14"),
        import("https://esm.sh/@x402/fetch@2.34.0"),
        import("https://esm.sh/@x402/evm@2.34.0/exact/client"),
      ]);
      const [address] = await window.ethereum.request({ method: "eth_requestAccounts" });
      const hexId = "0x" + T.chainId.toString(16);
      try {
        await window.ethereum.request({ method: "wallet_switchEthereumChain", params: [{ chainId: hexId }] });
      } catch (e) {
        if (e && e.code === 4902) {
          await window.ethereum.request({ method: "wallet_addEthereumChain", params: [T.chainId === 8453
            ? { chainId: hexId, chainName: "Base", nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 }, rpcUrls: ["https://mainnet.base.org"], blockExplorerUrls: ["https://basescan.org"] }
            : { chainId: hexId, chainName: "Base Sepolia", nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 }, rpcUrls: ["https://sepolia.base.org"], blockExplorerUrls: ["https://sepolia.basescan.org"] }] });
        } else throw e;
      }
      const wallet = createWalletClient({ account: address, transport: custom(window.ethereum) });
      const signer = { address, signTypedData: (m) => wallet.signTypedData({ account: address, ...m }) };
      // x402 clients cap each payment at $1 by default; allow exactly this link's amount.
      const client = new x402Client().setSpendControls({ maxAmountPerPayment: T.amountUsd });
      registerExactEvmScheme(client, { signer });
      const pay = wrapFetchWithPayment(fetch, client);
      go.textContent = "Approve in your wallet…";
      const res = await pay(location.href, { headers: { Accept: "application/json" } });
      const body = await res.json().catch(() => ({}));
      if (!res.ok || !body.paid) throw new Error(body.error || "The payment didn't go through.");
      $("pay").style.display = "none";
      $("done").style.display = "block";
      $("tx").href = T.explorer + "/tx/" + body.txHash;
    } catch (e) {
      const text = e && (e.shortMessage || e.message) || String(e);
      show(/rejected|denied/i.test(text) ? "You cancelled in your wallet. Nothing was paid." : text);
      go.disabled = false; go.textContent = "Try again";
    }
  };
</script>
</body>
</html>`;
}
