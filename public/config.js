// Napojení na Supabase. Hodnoty najdete v Supabase: Project Settings → API (nebo tlačítko Connect).
// Oba údaje jsou veřejné z principu, bezpečnost hlídají pravidla v supabase/schema.sql.
// NIKDY sem nedávejte "service_role" ani "secret" klíč.
window.PRESTIGE_CONFIG = {
  supabaseUrl: '',      // např. 'https://abcdefghijkl.supabase.co'
  supabaseKey: '',      // "anon public" klíč (eyJ…) nebo "publishable" klíč (sb_publishable_…)

  // Admin: když se do pole Uživatel napíše jen jméno (např. "admin"), doplní se tato doména.
  adminEmailDomain: 'prestigebeautysalon.cz',

  // Kolik měsíců platí poukaz od vystavení PDF.
  voucherValidMonths: 6
};
