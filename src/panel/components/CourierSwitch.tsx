import { useEffect } from 'react';
import { ToggleRow } from '@/components/library/ToggleRow';
import { toast } from '@/ui/toast';
import {
  COURIER_OFF_TITLE,
  courierOff,
  hasOwnCourier,
  offConsequence,
  untilText,
} from '../delivery/availability';
import { askConfirm } from '../shell/confirm';
import { PANEL_TOAST_MS } from '../shell/openSwitch';
import { useSettings } from '../state/settings';
import s from './CourierSwitch.module.css';

/**
 * Turn the unavailable switch on (confirmed first: it changes how NEW orders are delivered) or off.
 * Returns once the request finished; errors show as a toast.
 */
export function flipCourier() {
  const st = useSettings.getState().settings;
  if (!hasOwnCourier(st)) return;
  const setTo = async (available: boolean) => {
    const err = await useSettings.getState().setCourierAvailable(available);
    if (err) toast(err.message, 'error', PANEL_TOAST_MS);
    else
      toast(
        available ? 'پیک شما دوباره در دسترس است' : 'پیک شما برای امروز غیرفعال شد',
        'info',
        PANEL_TOAST_MS,
      );
    return !err;
  };
  if (courierOff(st)) void setTo(true);
  else
    askConfirm({
      title: 'پیک شما امروز در دسترس نیست؟',
      text: offConsequence(st.fallbackToLoghmechi !== false),
      confirmLabel: 'بله، در دسترس نیست',
      tone: 'ok',
      onConfirm: () => setTo(false),
    });
}

/** Loads the settings once (quietly) so the switch knows the delivery method. */
export function useCourierSettings() {
  const settings = useSettings((st) => st.settings);
  useEffect(() => {
    if (!useSettings.getState().settings) void useSettings.getState().load(undefined, { quiet: true });
  }, []);
  return settings;
}

/** «پیک خودم امروز در دسترس نیست» row (shift screen). Hidden unless the restaurant uses its own courier. */
export function CourierSwitch() {
  const settings = useCourierSettings();
  if (!hasOwnCourier(settings)) return null;
  const off = courierOff(settings);
  return (
    <div className={s.box}>
      <ToggleRow
        title={COURIER_OFF_TITLE}
        sub={
          off ? `${untilText(settings.ownCourierUnavailableUntil)} خاموش است` : 'برای امروز؛ خودکار برمی‌گردد'
        }
        on={off}
        onFlip={flipCourier}
      />
    </div>
  );
}

/** Small pill in the header; same action as the shift-screen row. */
export function CourierChip({ className }: { className?: string }) {
  const settings = useCourierSettings();
  if (!hasOwnCourier(settings)) return null;
  const off = courierOff(settings);
  return (
    <button
      type="button"
      className={[s.chip, off && s.chipOn, className].filter(Boolean).join(' ')}
      role="switch"
      aria-checked={off}
      aria-label={COURIER_OFF_TITLE}
      onClick={flipCourier}
    >
      <i aria-hidden="true" />
      <span aria-hidden="true">
        {off ? `پیک من نیست ${untilText(settings.ownCourierUnavailableUntil)}` : 'پیک من در دسترس است'}
      </span>
    </button>
  );
}
