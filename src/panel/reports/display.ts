/**
 * How a host shows report numbers. The restaurant app keeps the defaults; the site's owner panel turns on
 * `sampleNumbers` in its demo builds so the mock settlement figures are labelled «نمونه» (D-157, KAN-168).
 */
export interface ReportDisplay {
  sampleNumbers: boolean;
}

let display: ReportDisplay = { sampleNumbers: false };

export const setReportDisplay = (next: Partial<ReportDisplay>) => {
  display = { ...display, ...next };
};

export const reportDisplay = (): ReportDisplay => display;

/** Shown above sample settlement figures. */
export const SAMPLE_NOTE = 'نمونه: اعداد تسویه در این نسخه نمونه‌اند و از سرور واقعی نیستند.';
