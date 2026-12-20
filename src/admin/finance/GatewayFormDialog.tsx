import { useState, type FormEvent } from 'react';
import { Button } from '@/components/base/Button';
import { TextField } from '@/components/base/TextField';
import type { components } from '../api/schema';
import { AdminDialog } from '../components/AdminDialog';
import d from '../components/AdminDialog.module.css';
import {
  parseGateway,
  type GatewayErrors,
  type GatewayForm,
  type GatewayValues,
} from '../validation/gateway';

type Gateway = components['schemas']['Gateway'];
type Provider = { id: string; label: string };

/**
 * New / edit gateway form (KAN-230). Keys are write-only: both secret fields start empty, also on edit, and on
 * edit an empty field means «unchanged». The risky confirm comes next, in the parent.
 */
export function GatewayFormDialog({
  gateway,
  providers,
  onSubmit,
  onClose,
}: {
  gateway: Gateway | null;
  providers: readonly Provider[];
  onSubmit: (values: GatewayValues) => void;
  onClose: () => void;
}) {
  const mode = gateway ? 'edit' : 'create';
  const [form, setForm] = useState<GatewayForm>({
    name: gateway?.name ?? '',
    provider: gateway?.provider ?? providers[0]?.id ?? '',
    merchantId: '',
    secret: '',
    fee: gateway ? String(gateway.feePercent) : '1',
  });
  const [errors, setErrors] = useState<GatewayErrors>({});
  const set = (k: keyof GatewayForm) => (v: string) => {
    setForm((f) => ({ ...f, [k]: v }));
    setErrors((e) => ({ ...e, [k]: undefined }));
  };
  function submit(e: FormEvent) {
    e.preventDefault();
    const r = parseGateway(form, mode);
    if (!r.ok) return setErrors(r.errors);
    onSubmit(r.data);
  }
  return (
    <AdminDialog title={gateway ? `ویرایش ${gateway.name}` : 'درگاه پرداخت جدید'} onClose={onClose}>
      <form className={d.form} onSubmit={submit} noValidate autoComplete="off">
        <TextField label="نام نمایشی" value={form.name} onChange={set('name')} error={errors.name} />
        <label>
          ارائه‌دهنده
          <select
            value={form.provider}
            disabled={mode === 'edit'}
            onChange={(e) => set('provider')(e.target.value)}
          >
            {providers.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </label>
        <TextField
          label="شناسه‌ی پذیرنده (Merchant ID)"
          ltr
          value={form.merchantId}
          onChange={set('merchantId')}
          error={errors.merchantId}
          hint={gateway ? `فعلی: ${gateway.merchantMasked} · برای تغییر وارد کنید` : undefined}
        />
        <TextField
          label="کلید خصوصی"
          type="password"
          ltr
          autoComplete="new-password"
          value={form.secret}
          onChange={set('secret')}
          error={errors.secret}
          hint="بعد از ذخیره فقط در سرور می‌ماند و دوباره نمایش داده نمی‌شود."
        />
        <TextField
          label="کارمزد درگاه"
          suffix="٪"
          inputMode="decimal"
          ltr
          value={form.fee}
          onChange={set('fee')}
          error={errors.fee}
        />
        <div className={d.actions}>
          <Button variant="secondary" onClick={onClose}>
            انصراف
          </Button>
          <Button type="submit">ادامه</Button>
        </div>
      </form>
    </AdminDialog>
  );
}
