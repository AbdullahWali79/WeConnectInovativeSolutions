alter table public.simple_certificates drop constraint if exists simple_certificates_template_style_check;
alter table public.simple_certificates add constraint simple_certificates_template_style_check
  check (template_style in ('modern', 'classic', 'executive', 'minimal', 'geometric', 'prestige', 'royal', 'aurora', 'corporate', 'ribbon', 'midnight', 'wave'));
