// Napojení na Supabase. Hodnoty najdete v Supabase: Project Settings → API (nebo tlačítko Connect).
// Oba údaje jsou veřejné z principu, bezpečnost hlídají pravidla v supabase/schema.sql.
// NIKDY sem nedávejte "service_role" ani "secret" klíč.
window.PRESTIGE_CONFIG = {
  supabaseUrl: 'https://zosubfvyuhejmnoejnrr.supabase.co',
  supabaseKey: 'sb_publishable_PzCoYSGQ1IgFlg6RtxSJBw_nT8jvpJ1', // publishable klíč (veřejný)

  // Admin: když se do pole Uživatel napíše jen jméno (např. "admin"), doplní se tato doména.
  adminEmailDomain: 'prestigebeautysalon.cz',

  // E-mail salonu při nové objednávce poukazu (Web3Forms, zdarma do 250 e-mailů měsíčně).
  // Upozornění chodí jen na e-mail, ke kterému je klíč vydaný; zákazníkovi posílá platební údaje Worker (src/order.js).
  // Klíč vygenerujete na https://web3forms.com zadáním e-mailu, kam mají upozornění chodit.
  // Změna adresy = vygenerovat nový klíč pro novou adresu a vyměnit ho tady.
  // Prázdné = upozornění se neposílají. Klíč je veřejný z principu, smí být tady.
  notifyKey: '7c143b7b-5e10-41fa-91a4-8ef391bc9a32',

  // Kolik měsíců platí poukaz od vystavení PDF.
  voucherValidMonths: 6
};
