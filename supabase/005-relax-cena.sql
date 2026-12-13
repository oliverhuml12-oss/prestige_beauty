-- 13. 12. 2026: Relax head spa 60 minut zdraženo z 1 890 Kč na 2 290 Kč (změna v Restime).
update public.voucher_procedures set price = 2290 where id = 'relax-60';
