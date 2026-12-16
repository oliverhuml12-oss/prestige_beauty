// Napojení na Supabase. Hodnoty najdete v Supabase: Project Settings → API (nebo tlačítko Connect).
// Oba údaje jsou veřejné z principu, bezpečnost hlídají pravidla v supabase/schema.sql.
// NIKDY sem nedávejte "service_role" ani "secret" klíč.
window.PRESTIGE_CONFIG = {
  supabaseUrl: 'https://zosubfvyuhejmnoejnrr.supabase.co',
  supabaseKey: 'sb_publishable_PzCoYSGQ1IgFlg6RtxSJBw_nT8jvpJ1', // publishable klíč (veřejný)

  // Admin: když se do pole Uživatel napíše jen jméno (např. "admin"), doplní se tato doména.
  adminEmailDomain: 'prestigebeautysalon.cz',

  // E-mail salonu při nové objednávce poukazu (Web3Forms, zdarma do 250 e-mailů měsíčně).
  // Klíč vygenerujete na https://web3forms.com zadáním e-mailu, kam mají upozornění chodit.
  // Prázdné = upozornění se neposílají. Klíč je veřejný z principu, smí být tady.
  notifyKey: '',

  // Kolik měsíců platí poukaz od vystavení PDF.
  voucherValidMonths: 6
};
