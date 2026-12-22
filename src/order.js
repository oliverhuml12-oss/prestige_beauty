// POST /api/poukaz: uloží objednávku poukazu do Supabase a zákazníkovi pošle platební údaje.
// E-mail odejde jen po skutečně uložené objednávce, číslo a cenu bere z databáze, ne z prohlížeče.
// Když se e-mail nepovede nebo není nastavený, objednávka platí dál a odpověď má emailed: false.
import { parseAccount, qrPng, spayd } from './payment.js';
import { kc, voucherEmail } from './voucher-email.js';

const FIELDS = ['p_kind', 'p_amount', 'p_procedure', 'p_name', 'p_email', 'p_phone', 'p_dedication'];
const EMAIL = /^[a-z0-9._%+'-]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/i;

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

function supabase(env, path, init = {}) {
  return fetch(`${env.SUPABASE_URL}/rest/v1/${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', apikey: env.SUPABASE_KEY }
  });
}

async function itemName(env, order) {
  if (order.p_kind === 'value') return 'Dárkový poukaz v hodnotě ' + kc(order.p_amount);
  try {
    const r = await supabase(env, `voucher_procedures?select=name,variant&id=eq.${encodeURIComponent(order.p_procedure)}`);
    const [p] = await r.json();
    return p.name + (p.variant ? ', ' + p.variant : '');
  } catch {
    return 'Dárkový poukaz';
  }
}

const base64 = (bytes) => btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join(''));

async function emailCustomer(env, order, saved) {
  const account = parseAccount(env.BANK_ACCOUNT);
  const to = order.p_email.trim();
  if (!env.RESEND_API_KEY || !account || !EMAIL.test(to)) return false;
  try {
    const mail = voucherEmail({
      order: { no: saved.order_no, price: saved.price, item: await itemName(env, order) },
      account,
      days: Number(env.PAYMENT_DAYS) || 0
    });
    const qr = await qrPng(spayd({ iban: account.iban, amount: saved.price, vs: saved.order_no }));
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + env.RESEND_API_KEY },
      body: JSON.stringify({
        ...mail,
        from: `Prestige Beauty Salon <${env.MAIL_FROM}>`,
        to: [to],
        reply_to: env.MAIL_REPLY_TO,
        // V HTML je obrázek jako cid:qr-platba.
        attachments: [{ filename: 'qr-platba.png', content: base64(qr), content_id: 'qr-platba' }]
      }),
      signal: AbortSignal.timeout(10000)
    });
    if (!r.ok) throw new Error(`Resend ${r.status}: ${await r.text()}`);
    return true;
  } catch (e) {
    console.error(`Platební e-mail k objednávce ${saved.order_no} neodešel:`, e.message);
    return false;
  }
}

export async function handleOrder(request, env) {
  if (request.method !== 'POST') return json({ message: 'method_not_allowed' }, 405);
  // Jen z formuláře na tomto webu.
  if (request.headers.get('Origin') !== new URL(request.url).origin) return json({ message: 'forbidden' }, 403);
  const { success } = await env.ORDER_LIMIT.limit({ key: request.headers.get('CF-Connecting-IP') || 'local' });
  if (!success) return json({ message: 'too_many_orders' }, 429);

  let order;
  try {
    const body = await request.json();
    order = Object.fromEntries(FIELDS.filter((f) => body[f] != null).map((f) => [f, body[f]]));
  } catch {
    return json({ message: 'invalid_request' }, 400);
  }
  if (typeof order.p_email !== 'string') return json({ message: 'invalid_email' }, 400);

  let res, data;
  try {
    // Funkce v databázi nemá pro tyto parametry výchozí hodnotu, musí přijít vždy.
    res = await supabase(env, 'rpc/order_voucher', {
      method: 'POST',
      body: JSON.stringify({ p_amount: null, p_procedure: null, p_phone: null, ...order })
    });
    data = await res.json();
  } catch {
    return json({ message: 'unavailable' }, 502);
  }
  if (!res.ok) return json({ code: data.code, message: data.message }, res.status);

  const saved = Array.isArray(data) ? data[0] : data;
  return json({ order_no: saved.order_no, price: saved.price, emailed: await emailCustomer(env, order, saved) });
}
