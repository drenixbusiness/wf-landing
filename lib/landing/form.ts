import { COMPANY } from '@/lib/site';
import { sendLead, validPhone } from '@/lib/leads';

// 3-step apply wizard (Lane / Experience / Contact) of the home page, wired to /api/lead.
export function setupApplyForm() {
  const form = document.getElementById('applyForm') as HTMLFormElement | null;
  const status = document.getElementById('formStatus');
  const back = document.getElementById('wizBack') as HTMLButtonElement | null;
  const next = document.getElementById('wizNext') as HTMLButtonElement | null;
  if (!form || !status || !back || !next) return;
  const steps = [...form.querySelectorAll<HTMLFieldSetElement>('.step')];
  const marks = [...form.querySelectorAll('.wizard li')];
  const field = (name: string) => form.elements.namedItem(name) as HTMLInputElement | RadioNodeList | null;
  const value = (name: string) => field(name)?.value ?? '';
  let step = 0;
  let sending = false;

  const show = (n: number) => {
    step = n;
    steps.forEach((s, k) => { s.hidden = k !== n; s.classList.remove('bad'); });
    marks.forEach((m, k) => m.classList.toggle('on', k <= n));
    back.hidden = n === 0;
    next.firstChild!.textContent = n === steps.length - 1 ? 'Send application ' : 'Continue ';
  };
  const valid = (n: number) => {
    if (n === 0) return !!value('role');
    if (n === 1) return !!value('cdl') && !!value('exp');
    return value('name').trim().split(/\s+/).length >= 2 && validPhone(value('phone'));
  };
  const pickRole = (r: string) => {
    const el = form.querySelector<HTMLInputElement>(`input[name=role][value="${r}"]`);
    if (el) { el.checked = true; show(0); }
  };

  back.addEventListener('click', () => show(Math.max(0, step - 1)));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (sending) return;
    status.textContent = '';
    if (!valid(step)) { steps[step].classList.add('bad'); return; }
    if (step < steps.length - 1) { show(step + 1); steps[step].querySelector<HTMLElement>('input, select')?.focus(); return; }
    const [first, ...rest] = value('name').trim().split(/\s+/);
    sending = true; next.disabled = true;
    try {
      await sendLead({
        form: 'application',
        fields: { role: value('role'), cdl_a: value('cdl'), experience: value('exp'), first_name: first, last_name: rest.join(' '), phone: value('phone') },
        sms_consent: false,
        consent_page: location.href,
      });
      status.textContent = 'Thanks! An HR specialist will call you back within 15 minutes during business hours.';
    } catch {
      status.textContent = `Something went wrong sending your application. Please call us at ${COMPANY.phone}.`;
      next.disabled = false;
    } finally {
      sending = false;
    }
  });
  form.addEventListener('change', () => steps[step].classList.remove('bad'));
  document.addEventListener('click', (e) => {
    const a = (e.target as Element | null)?.closest<HTMLElement>('a[data-role]');
    if (a?.dataset.role) pickRole(a.dataset.role);
  });
  const role = new URLSearchParams(location.search).get('role');
  if (role) pickRole(role);
  show(0);
}
