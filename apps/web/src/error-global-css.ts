/**
 * Minimal self-contained fallback CSS for `global-error.tsx` when `RootLayout`
 * and `globals.css` are unavailable during a root layout crash.
 */
export const GLOBAL_ERROR_FALLBACK_CSS = `
*,*::before,*::after{box-sizing:border-box}
body{margin:0;padding:0;background:#f8fafc;color:#0f172a;font-family:system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;line-height:1.5}
.sp-error-page{min-height:100dvh;display:flex;flex-direction:column;background:#f8fafc;color:#0f172a}
.sp-error-header{position:sticky;top:0;z-index:30;background:#ffffff;border-bottom:1px solid #e2e8f0;padding-top:env(safe-area-inset-top,0px)}
.sp-error-header-inner{max-width:1100px;margin:0 auto;padding:.625rem 1.25rem;display:flex;align-items:center;justify-content:space-between;gap:.75rem}
.sp-error-brand{display:inline-flex;align-items:center;gap:.55rem;min-height:44px;text-decoration:none;color:#0f172a}
.sp-error-brand-logo{width:30px;height:30px;border-radius:8px;display:block}
.sp-error-brand-name{font-size:1.1875rem;font-weight:800;letter-spacing:-0.025em}
.sp-error-nav{display:flex;align-items:center;gap:.75rem}
.sp-error-nav-link{display:inline-flex;align-items:center;min-height:44px;padding:.375rem .625rem;font-size:.9rem;font-weight:600;color:#475569;text-decoration:none;border-radius:8px}
.sp-error-main{flex:1 1 auto;display:flex;align-items:center;justify-content:center;padding:clamp(1.25rem,4vw,3rem) clamp(.875rem,4vw,1.5rem)}
.sp-error-card{width:100%;max-width:540px;background:#ffffff;border:1px solid #e2e8f0;border-radius:20px;box-shadow:0 10px 25px -5px rgba(15,23,42,.06);padding:clamp(1.5rem,5vw,2.5rem) clamp(1.125rem,4.5vw,2rem);text-align:center}
.sp-error-badge{display:inline-flex;align-items:center;justify-content:center;padding:.3rem .85rem;border-radius:9999px;font-size:.78rem;font-weight:700;letter-spacing:.03em;text-transform:uppercase;margin-bottom:1rem;background:#fee2e2;color:#b91c1c}
.sp-error-illustration{display:flex;align-items:center;justify-content:center;margin:0 auto 1rem}
.sp-error-svg{max-width:100%;height:auto;display:block}
.sp-error-title{font-size:clamp(1.375rem,3.6vw,1.875rem);font-weight:800;color:#0f172a;letter-spacing:-0.025em;line-height:1.25;margin:0 0 .75rem}
.sp-error-desc{font-size:.9625rem;color:#475569;line-height:1.6;margin:0 auto 1rem;max-width:46ch}
.sp-error-context{background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:.75rem .9rem;font-size:.8125rem;color:#475569;line-height:1.5;margin:0 auto 1.25rem;text-align:left}
.sp-error-digest{background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:.55rem .85rem;font-size:.78rem;color:#64748b;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;margin-bottom:1.35rem;word-break:break-all}
.sp-error-actions{display:flex;flex-wrap:wrap;gap:.75rem;justify-content:center;margin-top:.25rem}
.sp-error-btn{display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:.6875rem 1.375rem;border-radius:10px;font-size:.9375rem;font-weight:700;line-height:1.2;text-decoration:none;cursor:pointer;border:1px solid transparent}
.sp-error-btn--primary{background:#0284c7;color:#ffffff}
.sp-error-btn--secondary{background:#ffffff;color:#0f172a;border-color:#cbd5e1;font-weight:600}
:where(.sp-error-btn,.sp-error-nav-link,.sp-error-brand):focus-visible{outline:2px solid #0284c7;outline-offset:2px}
.sp-error-footer{border-top:1px solid #e2e8f0;background:#ffffff;padding:1.125rem 1.25rem max(1.125rem,env(safe-area-inset-bottom,0px))}
.sp-error-footer-inner{max-width:1100px;margin:0 auto;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:.75rem;font-size:.85rem;color:#64748b}
.sp-error-footer-links{display:flex;align-items:center;gap:1.25rem}
.sp-error-footer-credit{color:#0284c7;font-weight:600;text-decoration:none}
@media(max-width:480px){.sp-error-actions{flex-direction:column}.sp-error-btn{width:100%}}
@media(forced-colors:active){.sp-error-card,.sp-error-badge,.sp-error-context,.sp-error-digest,.sp-error-btn{border:1px solid CanvasText}}
`;
