// E-mail zákazníkovi po objednání poukazu: poděkování a platební údaje.
// Schválně v něm není jméno ani věnování: jsou to volné texty z formuláře a kdokoli
// by přes ně mohl cizímu člověku poslat vlastní zprávu jménem salonu.
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const NBSP = '\u00a0';
export const kc = (n) => String(n).replace(/\B(?=(\d{3})+$)/g, NBSP) + NBSP + 'Kč';

function dueDate(days) {
  const d = new Date(Date.now() + days * 86400000);
  return new Intl.DateTimeFormat('cs-CZ', { timeZone: 'Europe/Prague', day: 'numeric', month: 'numeric', year: 'numeric' }).format(d);
}

// order: { no, price, item }, account: { account, iban }, days: splatnost ve dnech (0 = neuvádět), qrUrl: adresa obrázku QR platby
export function voucherEmail({ order, account, days, qrUrl }) {
  const rows = [
    ['Poukaz', order.item],
    ['Částka', kc(order.price)],
    ['Číslo účtu', account.account],
    ['IBAN', account.iban.replace(/(.{4})(?=.)/g, '$1' + NBSP)],
    ['Variabilní symbol', String(order.no)]
  ];
  if (days > 0) rows.push(['Zaplaťte do', dueDate(days)]);

  const intro = `Přijali jsme vaši objednávku č.${NBSP}${order.no}. Jakmile nám dorazí platba, pošleme vám poukaz e-mailem v${NBSP}PDF k${NBSP}vytištění.`;

  const text = [
    'Děkujeme za objednávku poukazu', '', intro, '',
    'PLATEBNÍ ÚDAJE',
    ...rows.map(([k, v]) => `${k}: ${v}`), '',
    'Máte dotaz? Volejte +420 799 022 333 nebo pište na info@prestigebeautysalon.cz.', '',
    'Prestige Beauty Salon', 'Husitská 106/1, Praha 3', 'https://prestigebeautysalon.cz'
  ].join('\n').replaceAll(NBSP, ' ');

  const sans = "font-family:'Helvetica Neue',Helvetica,Arial,sans-serif";
  const serif = "font-family:Didot,'Bodoni MT','Playfair Display',Georgia,serif";
  const tr = ([k, v], i) => {
    const line = i ? 'border-top:1px solid #F1E2D5;' : '';
    const big = k === 'Částka' || k === 'Variabilní symbol' || k === 'Číslo účtu';
    return `<tr><td style="${line}padding:12px 12px 12px 0;${sans};font-size:14px;line-height:20px;color:#7A5C47;vertical-align:top;white-space:nowrap">${k}</td>` +
      `<td align="right" style="${line}padding:12px 0;${sans};font-size:${big ? '16px;font-weight:bold' : '14px'};line-height:20px;color:#2E2723">${esc(v)}</td></tr>`;
  };
  const html = `<!DOCTYPE html>
<html lang="cs"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>Platební údaje</title></head>
<body style="margin:0;padding:0;background:#FFF1E6">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#FFF1E6"><tr><td align="center" style="padding:32px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#FFFFFF" style="max-width:560px;background:#FFFFFF">
<tr><td align="center" style="padding:36px 28px 28px;border-bottom:1px solid #F1E2D5">
<div style="${serif};font-size:26px;line-height:30px;letter-spacing:6px;color:#2E2723;padding-left:6px">PRESTIGE</div>
<div style="${sans};font-size:10px;line-height:18px;letter-spacing:3px;color:#7A5C47;padding-left:3px">BEAUTY SALON</div>
</td></tr>
<tr><td style="padding:32px 28px 8px">
<h1 style="margin:0 0 14px;${serif};font-size:27px;line-height:34px;font-weight:normal;color:#2E2723">Děkujeme za objednávku poukazu</h1>
<p style="margin:0;${sans};font-size:15px;line-height:24px;color:#4D433D">${intro}</p>
</td></tr>
<tr><td style="padding:20px 28px 8px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rows.map(tr).join('')}</table>
</td></tr>
<tr><td align="center" style="padding:20px 28px 32px">
<img src="${esc(qrUrl)}" width="200" height="200" alt="QR platba" style="display:block;border:1px solid #F1E2D5">
<p style="margin:12px 0 0;${sans};font-size:14px;line-height:21px;color:#4D433D">QR platba: naskenujte v${NBSP}aplikaci své banky, údaje se vyplní samy.</p>
</td></tr>
<tr><td align="center" style="padding:22px 28px 28px;border-top:1px solid #F1E2D5;${sans};font-size:13px;line-height:21px;color:#4D433D">
Máte dotaz? Volejte <a href="tel:+420799022333" style="color:#7A5C47;white-space:nowrap">+420 799 022 333</a> nebo pište na <a href="mailto:info@prestigebeautysalon.cz" style="color:#7A5C47">info@prestigebeautysalon.cz</a>.<br>
Prestige Beauty Salon, Husitská 106/1, Praha 3
</td></tr>
</table></td></tr></table></body></html>`;

  return { subject: `Prestige Beauty: platební údaje k poukazu č. ${order.no}`, text, html };
}
