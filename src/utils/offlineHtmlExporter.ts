import { StatementSummaryMetadata, TagRule, TransactionRecord } from '../types/ipcas';
import { SecurityAuthConfig } from './webauthnAuth';

/**
 * Generates a 100% full-featured, mobile, tablet & desktop standalone HTML application ("SAO KÊ")
 * with complete Lucide SVG icons, display animations, hover micro-interactions, and transitions
 * matching the live React preview experience.
 */
export function buildStandaloneIphoneHtml(
  transactions: TransactionRecord[],
  metadata: StatementSummaryMetadata,
  rules: TagRule[],
  securityConfig?: SecurityAuthConfig
): string {
  const sanitizedSecurityConfig = {
    enabled: true,
    credentialId: securityConfig?.credentialId,
    registeredRpId: securityConfig?.registeredRpId,
    registeredDeviceLabel: securityConfig?.registeredDeviceLabel,
    updatedAt: securityConfig?.updatedAt
  };

  const safeDataJson = JSON.stringify({
    metadata,
    rules,
    transactions,
    securityConfig: sanitizedSecurityConfig,
    exportedAt: new Date().toLocaleString('vi-VN')
  }).replace(/<\//g, '<\\/');

  return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=5.0, viewport-fit=cover" />
  <meta name="apple-mobile-web-app-capable" content="yes" />
  <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
  <meta name="apple-mobile-web-app-title" content="SAO KÊ" />
  <meta name="mobile-web-app-capable" content="yes" />
  <meta name="theme-color" content="#9B1B30" />
  <title>SAO KÊ</title>
  <!-- Online SheetJS library for reading multi-sheet Excel (.xlsx/.xls) directly on phone/tablet/PC -->
  <script src="https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js" async></script>
  <style>
    :root {
      --bordeaux: #9B1B30;
      --bordeaux-hover: #7D1526;
      --bordeaux-soft: rgba(155, 27, 48, 0.08);
      --gold: #C5A059;
      --gold-bright: #E5C158;
      --gold-bright-hover: #D8B243;
      --gold-text: #9A742B;
      --green: #1E6B38;
      --green-soft: rgba(30, 107, 56, 0.1);
      --crimson: #E11D48;
      --crimson-soft: rgba(225, 29, 72, 0.08);
      --amber: #D97706;
      --amber-hover: #B45309;
      --amber-bg: #FFFBEB;
      --amber-border: #FCD34D;
      --bg: #F8FAFC;
      --card: #FFFFFF;
      --card-subtle: #F1F5F9;
      --card-hover: #F8FAFC;
      --text: #0F172A;
      --text-secondary: #334155;
      --muted: #64748B;
      --border: #E2E8F0;
      --shadow-sm: 0 1px 3px rgba(15, 23, 42, 0.05);
      --shadow-md: 0 10px 25px -5px rgba(15, 23, 42, 0.08), 0 4px 10px -4px rgba(15, 23, 42, 0.04);
      --shadow-bordeaux: 0 8px 20px -4px rgba(155, 27, 48, 0.28);
      --font-sans: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Plus Jakarta Sans", "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      --font-mono: "SF Mono", "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      --ease-out: cubic-bezier(0.16, 1, 0.3, 1);
    }
    .dark {
      --bordeaux-soft: rgba(240, 101, 123, 0.15);
      --bg: #090D16;
      --card: #0F172A;
      --card-subtle: #1E293B;
      --card-hover: rgba(30, 41, 59, 0.65);
      --text: #F8FAFC;
      --text-secondary: #CBD5E1;
      --muted: #94A3B8;
      --border: #1E293B;
      --gold-text: #E5C158;
      --green: #34D399;
      --crimson: #FB7185;
      --amber: #FBBF24;
      --amber-bg: rgba(120, 53, 15, 0.25);
      --amber-border: rgba(217, 119, 6, 0.5);
      --shadow-sm: 0 1px 3px rgba(0, 0, 0, 0.3);
      --shadow-md: 0 12px 28px -6px rgba(0, 0, 0, 0.45);
    }
    * {
      box-sizing: border-box;
      -webkit-tap-highlight-color: transparent;
    }
    html, body {
      margin: 0;
      padding: 0;
      font-family: var(--font-sans);
      background: var(--bg);
      color: var(--text);
      font-size: 14px;
      line-height: 1.5;
      -webkit-font-smoothing: antialiased;
      transition: background-color 0.25s ease, color 0.25s ease;
    }
    body {
      padding-bottom: calc(82px + env(safe-area-inset-bottom));
    }
    @media (min-width: 960px) {
      body {
        padding-bottom: 48px;
      }
    }
    .mono {
      font-family: var(--font-mono);
      font-variant-numeric: tabular-nums;
    }
    .hidden {
      display: none !important;
    }

    /* DISPLAY ANIMATIONS */
    @keyframes fadeSlideUp {
      from {
        opacity: 0;
        transform: translateY(10px);
      }
      to {
        opacity: 1;
        transform: translateY(0);
      }
    }
    @keyframes scaleFadeIn {
      from {
        opacity: 0;
        transform: scale(0.96);
      }
      to {
        opacity: 1;
        transform: scale(1);
      }
    }
    .animate-section {
      animation: fadeSlideUp 0.32s var(--ease-out) both;
    }
    .animate-modal {
      animation: scaleFadeIn 0.26s var(--ease-out) both;
    }
    .stagger-1 { animation: fadeSlideUp 0.32s var(--ease-out) 0.03s both; }
    .stagger-2 { animation: fadeSlideUp 0.32s var(--ease-out) 0.07s both; }
    .stagger-3 { animation: fadeSlideUp 0.32s var(--ease-out) 0.11s both; }
    .stagger-4 { animation: fadeSlideUp 0.32s var(--ease-out) 0.15s both; }

    /* TOP BAR */
    .top-header {
      background: var(--bordeaux);
      color: #FFFFFF;
      padding: calc(12px + env(safe-area-inset-top)) 16px 12px;
      border-bottom: 2px solid var(--gold);
      position: sticky;
      top: 0;
      z-index: 40;
      box-shadow: 0 2px 10px rgba(0, 0, 0, 0.12);
    }
    @media (min-width: 640px) {
      .top-header {
        padding: 14px 32px;
      }
    }
    .header-inner {
      max-width: 1380px;
      margin: 0 auto;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 24px;
    }
    .brand-wordmark {
      font-size: 18px;
      font-weight: 700;
      letter-spacing: -0.02em;
      color: #FFFFFF;
      text-decoration: none;
      white-space: nowrap;
      cursor: pointer;
      transition: opacity 0.2s ease, transform 0.2s ease;
    }
    .brand-wordmark:hover {
      opacity: 0.9;
      transform: translateY(-1px);
    }
    .desktop-nav {
      display: none;
      align-items: center;
      gap: 24px;
    }
    @media (min-width: 900px) {
      .desktop-nav {
        display: flex;
      }
    }
    .desktop-nav-link {
      background: transparent;
      border: none;
      color: rgba(255, 255, 255, 0.88);
      font-size: 14px;
      font-weight: 500;
      padding: 6px 2px;
      cursor: pointer;
      white-space: nowrap;
      position: relative;
      transition: color 0.2s ease, transform 0.2s ease;
    }
    .desktop-nav-link::after {
      content: '';
      position: absolute;
      left: 0;
      right: 0;
      bottom: -2px;
      height: 2px;
      background: var(--gold);
      transform: scaleX(0);
      transform-origin: center;
      transition: transform 0.22s var(--ease-out);
    }
    .desktop-nav-link:hover {
      color: #FFFFFF;
      transform: translateY(-1px);
    }
    .desktop-nav-link:hover::after {
      transform: scaleX(0.6);
    }
    .desktop-nav-link.active {
      color: #FFFFFF;
      font-weight: 600;
    }
    .desktop-nav-link.active::after {
      transform: scaleX(1);
    }

    .header-actions {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-shrink: 0;
    }
    .dropdown-wrap {
      position: relative;
    }
    .header-cta {
      background: var(--gold-bright);
      color: #0F172A;
      border: none;
      border-radius: 10px;
      padding: 8px 13px;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
      white-space: nowrap;
      min-height: 38px;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      box-shadow: 0 2px 6px rgba(0, 0, 0, 0.14);
      transition: background-color 0.2s ease, transform 0.2s var(--ease-out), box-shadow 0.2s ease;
    }
    .header-cta:hover {
      background: var(--gold-bright-hover);
      transform: translateY(-1.5px);
      box-shadow: 0 6px 14px rgba(0, 0, 0, 0.22);
    }
    .header-cta:active {
      transform: translateY(0) scale(0.98);
    }
    .header-icon-btn {
      background: rgba(255, 255, 255, 0.12);
      color: #FFFFFF;
      border: none;
      border-radius: 10px;
      width: 38px;
      height: 38px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      transition: background-color 0.2s ease, transform 0.2s ease;
    }
    .header-icon-btn:hover {
      background: rgba(255, 255, 255, 0.22);
      transform: translateY(-1px);
    }
    .dropdown-menu {
      position: absolute;
      right: 0;
      top: calc(100% + 8px);
      width: 248px;
      background: var(--card);
      color: var(--text);
      border: 1px solid var(--border);
      border-radius: 14px;
      padding: 6px;
      box-shadow: 0 18px 38px -8px rgba(15, 23, 42, 0.28);
      z-index: 60;
      animation: fadeSlideUp 0.18s var(--ease-out) both;
    }
    .dropdown-item {
      width: 100%;
      background: transparent;
      border: none;
      border-radius: 10px;
      padding: 10px 11px;
      text-align: left;
      color: var(--text);
      cursor: pointer;
      display: flex;
      align-items: flex-start;
      gap: 10px;
      transition: background-color 0.15s ease;
    }
    .dropdown-item:hover {
      background: var(--card-subtle);
    }
    .dropdown-divider {
      height: 1px;
      background: var(--border);
      margin: 4px 6px;
    }

    /* MAIN CONTAINER */
    .main-container {
      max-width: 1380px;
      margin: 0 auto;
      padding: 16px 14px 32px;
      display: flex;
      flex-direction: column;
      gap: 18px;
    }
    @media (min-width: 640px) {
      .main-container {
        padding: 24px 32px 40px;
        gap: 22px;
      }
    }

    /* TOAST */
    .toast-banner {
      background: var(--card);
      border: 1px solid var(--gold);
      border-radius: 14px;
      padding: 14px 18px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      font-size: 13.5px;
      font-weight: 500;
      box-shadow: var(--shadow-md);
      animation: fadeSlideUp 0.25s var(--ease-out) both;
    }

    /* SURFACE CARD */
    .card {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 16px;
      padding: 16px;
      box-shadow: var(--shadow-sm);
      transition: background-color 0.25s ease, border-color 0.25s ease, box-shadow 0.25s ease;
    }
    @media (min-width: 640px) {
      .card {
        padding: 20px 22px;
      }
    }

    /* TOOLBAR */
    .toolbar-grid {
      display: flex;
      flex-direction: column;
      gap: 14px;
    }
    @media (min-width: 960px) {
      .toolbar-grid {
        flex-direction: row;
        align-items: center;
        justify-content: space-between;
      }
    }
    .meta-line {
      font-size: 12.5px;
      color: var(--muted);
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    }
    .toolbar-actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 10px;
    }

    /* BUTTONS WITH HOVER & ACTIVE EFFECTS */
    .btn {
      border: 1px solid transparent;
      background: var(--card-subtle);
      color: var(--text-secondary);
      border-radius: 12px;
      padding: 8px 14px;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
      min-height: 40px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 7px;
      white-space: nowrap;
      transition: all 0.2s var(--ease-out);
    }
    .btn:hover {
      background: #E2E8F0;
      color: var(--text);
      transform: translateY(-1.5px);
      box-shadow: 0 4px 12px rgba(15, 23, 42, 0.08);
    }
    .dark .btn:hover {
      background: #334155;
      color: #FFFFFF;
    }
    .btn:active {
      transform: translateY(0) scale(0.98);
    }
    .btn-primary {
      background: var(--bordeaux);
      border-color: var(--bordeaux);
      color: #FFFFFF;
    }
    .btn-primary:hover {
      background: var(--bordeaux-hover);
      border-color: var(--bordeaux-hover);
      color: #FFFFFF;
      box-shadow: var(--shadow-bordeaux);
    }
    .btn-dark {
      background: var(--text);
      border-color: var(--text);
      color: var(--card);
    }
    .btn-dark:hover {
      opacity: 0.92;
      background: var(--text);
      color: var(--card);
      box-shadow: 0 6px 16px rgba(15, 23, 42, 0.18);
    }
    .btn-amber {
      background: var(--amber);
      border-color: var(--amber);
      color: #FFFFFF;
    }
    .btn-amber:hover {
      background: var(--amber-hover);
      border-color: var(--amber-hover);
      color: #FFFFFF;
      box-shadow: 0 6px 16px rgba(217, 119, 6, 0.28);
    }

    /* KPI GRIDS */
    .kpi-grid-4 {
      display: grid;
      grid-template-columns: 1fr;
      gap: 12px;
    }
    @media (min-width: 540px) {
      .kpi-grid-4 {
        grid-template-columns: repeat(2, 1fr);
      }
    }
    @media (min-width: 1024px) {
      .kpi-grid-4 {
        grid-template-columns: repeat(4, 1fr);
        gap: 16px;
      }
    }
    .kpi-sub-grid-4 {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 12px;
    }
    @media (min-width: 1024px) {
      .kpi-sub-grid-4 {
        grid-template-columns: repeat(4, 1fr);
        gap: 14px;
      }
    }
    .kpi-box {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 16px;
      padding: 18px 20px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      box-shadow: var(--shadow-sm);
      transition: transform 0.22s var(--ease-out), border-color 0.22s ease, box-shadow 0.22s ease;
    }
    .kpi-box:hover {
      transform: translateY(-2px);
      box-shadow: var(--shadow-md);
    }
    .kpi-box.clickable {
      cursor: pointer;
      padding: 15px 16px;
      border-radius: 14px;
    }
    .kpi-box.clickable:hover {
      border-color: var(--bordeaux);
      transform: translateY(-2.5px);
      box-shadow: 0 10px 22px -6px rgba(155, 27, 48, 0.14);
    }
    .kpi-box.clickable:active {
      transform: translateY(0) scale(0.99);
    }
    .kpi-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      margin-bottom: 8px;
    }
    .kpi-label {
      font-size: 12px;
      font-weight: 600;
      color: var(--text-secondary);
    }
    .kpi-num {
      font-size: 20px;
      font-weight: 700;
      line-height: 1.25;
      word-break: break-word;
    }
    @media (min-width: 640px) {
      .kpi-num {
        font-size: 23px;
      }
    }
    .kpi-num-sm {
      font-size: 17px;
      font-weight: 700;
      margin-top: 4px;
    }
    .kpi-foot {
      font-size: 12px;
      color: var(--muted);
      margin-top: 8px;
    }
    .text-green { color: var(--green); }
    .text-crimson { color: var(--crimson); }
    .text-gold { color: var(--gold-text); }
    .text-bordeaux { color: var(--bordeaux); }
    .text-amber { color: var(--amber); }

    /* FILTER CHIPS WITH HOVER */
    .filter-strip {
      display: flex;
      align-items: center;
      gap: 7px;
      overflow-x: auto;
      padding: 2px 2px 6px;
      scrollbar-width: none;
    }
    .filter-strip::-webkit-scrollbar {
      display: none;
    }
    .chip-btn {
      border: 1px solid transparent;
      background: var(--card-subtle);
      color: var(--text-secondary);
      border-radius: 9px;
      padding: 6px 12px;
      font-size: 12px;
      font-weight: 600;
      white-space: nowrap;
      cursor: pointer;
      min-height: 34px;
      display: inline-flex;
      align-items: center;
      gap: 5px;
      transition: all 0.18s var(--ease-out);
    }
    .chip-btn:hover {
      background: #E2E8F0;
      color: var(--text);
      transform: translateY(-1px);
    }
    .dark .chip-btn:hover {
      background: #334155;
      color: #FFFFFF;
    }
    .chip-btn:active {
      transform: translateY(0) scale(0.97);
    }
    .chip-btn.active {
      background: var(--bordeaux);
      border-color: var(--bordeaux);
      color: #FFFFFF;
      box-shadow: 0 3px 10px rgba(155, 27, 48, 0.25);
    }
    .chip-btn.active:hover {
      background: var(--bordeaux-hover);
      color: #FFFFFF;
    }
    .chip-btn.active-dark {
      background: var(--text);
      border-color: var(--text);
      color: var(--card);
      box-shadow: 0 3px 10px rgba(15, 23, 42, 0.18);
    }
    .chip-btn.amber {
      background: var(--amber-bg);
      border-color: var(--amber-border);
      color: var(--amber);
    }
    .chip-btn.amber:hover {
      background: #FEF3C7;
      border-color: var(--amber);
    }
    .chip-btn.amber.active {
      background: var(--amber);
      border-color: var(--amber);
      color: #FFFFFF;
    }

    /* SEARCH INPUT */
    .search-wrap {
      position: relative;
      min-width: 260px;
    }
    .search-icon {
      position: absolute;
      left: 12px;
      top: 50%;
      transform: translateY(-50%);
      color: var(--muted);
      pointer-events: none;
    }
    .search-input {
      width: 100%;
      height: 40px;
      border-radius: 12px;
      border: 1px solid var(--border);
      background: var(--card-subtle);
      color: var(--text);
      padding: 0 13px 0 36px;
      font-size: 13.5px;
      transition: border-color 0.2s ease, box-shadow 0.2s ease, background-color 0.2s ease;
    }
    .search-input.no-icon {
      padding-left: 13px;
    }
    .search-input:hover {
      border-color: #CBD5E1;
    }
    .search-input:focus {
      outline: none;
      background: var(--card);
      border-color: var(--bordeaux);
      box-shadow: 0 0 0 3px rgba(155, 27, 48, 0.12);
    }

    /* TABLES WITH ROW HOVER */
    .table-scroll {
      overflow-x: auto;
      -webkit-overflow-scrolling: touch;
      margin: 0 -16px;
      padding: 0 16px;
    }
    @media (min-width: 640px) {
      .table-scroll {
        margin: 0 -22px;
        padding: 0 22px;
      }
    }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 13px;
    }
    th, td {
      padding: 12px 14px;
      border-bottom: 1px solid var(--border);
      text-align: left;
      white-space: nowrap;
    }
    th {
      background: var(--card-subtle);
      color: var(--muted);
      font-weight: 600;
      font-size: 12px;
    }
    tbody tr {
      transition: background-color 0.16s ease;
    }
    tbody tr:hover {
      background: var(--card-hover);
    }
    tr.clickable-row {
      cursor: pointer;
    }
    tr.clickable-row:hover {
      background: var(--bordeaux-soft);
    }
    .text-right {
      text-align: right;
    }

    /* OVERVIEW SPLIT */
    .overview-split {
      display: grid;
      grid-template-columns: 1fr;
      gap: 18px;
    }
    @media (min-width: 1024px) {
      .overview-split {
        grid-template-columns: 5fr 7fr;
        gap: 22px;
      }
    }

    /* INTERACTIVE LIST ITEMS */
    .list-divide > div {
      padding: 13px 10px;
      border-bottom: 1px solid var(--border);
      border-radius: 10px;
      transition: background-color 0.18s ease, transform 0.18s ease;
    }
    .list-divide > div:last-child {
      border-bottom: none;
    }
    .list-divide.hoverable > div:hover {
      background: var(--card-subtle);
      transform: translateX(2px);
    }

    /* LINKS WITH HOVER */
    .action-link {
      font-size: 12.5px;
      font-weight: 600;
      color: var(--bordeaux);
      cursor: pointer;
      text-decoration: none;
      display: inline-flex;
      align-items: center;
      gap: 4px;
      transition: color 0.18s ease, transform 0.18s ease;
    }
    .dark .action-link {
      color: #FB7185;
    }
    .action-link:hover {
      text-decoration: underline;
      transform: translateX(2px);
    }

    /* SELECT DROPDOWN FOR TAG */
    .tag-select {
      background: var(--card-subtle);
      color: var(--text);
      border: 1px solid var(--border);
      border-radius: 9px;
      padding: 6px 10px;
      font-size: 12px;
      font-weight: 600;
      min-height: 34px;
      cursor: pointer;
      transition: border-color 0.18s ease, background-color 0.18s ease, box-shadow 0.18s ease;
    }
    .tag-select:hover {
      border-color: var(--bordeaux);
      background: var(--card);
    }
    .tag-select:focus {
      outline: none;
      border-color: var(--bordeaux);
      box-shadow: 0 0 0 3px rgba(155, 27, 48, 0.12);
    }

    /* RULES GRID & KEYWORD PILLS */
    .rules-grid {
      display: grid;
      grid-template-columns: 1fr;
      gap: 16px;
    }
    @media (min-width: 768px) {
      .rules-grid {
        grid-template-columns: repeat(2, 1fr);
        gap: 20px;
      }
    }
    .kw-badge {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 5px 10px;
      border-radius: 7px;
      background: var(--card-subtle);
      border: 1px solid var(--border);
      color: var(--text-secondary);
      font-size: 12px;
      cursor: pointer;
      margin: 0 6px 6px 0;
      transition: all 0.18s ease;
    }
    .kw-badge:hover {
      background: var(--crimson-soft);
      border-color: var(--crimson);
      color: var(--crimson);
      transform: translateY(-1px);
    }

    /* MOBILE BOTTOM NAVIGATION (4 TABS) */
    .mobile-bottom-nav {
      position: fixed;
      bottom: 0;
      left: 0;
      right: 0;
      background: rgba(255, 255, 255, 0.95);
      backdrop-filter: blur(12px);
      -webkit-backdrop-filter: blur(12px);
      border-top: 1px solid var(--border);
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      padding-bottom: env(safe-area-inset-bottom);
      z-index: 45;
      box-shadow: 0 -2px 10px rgba(0, 0, 0, 0.05);
    }
    .dark .mobile-bottom-nav {
      background: rgba(15, 23, 42, 0.95);
    }
    @media (min-width: 900px) {
      .mobile-bottom-nav {
        display: none;
      }
    }
    .mob-tab {
      border: none;
      background: transparent;
      color: var(--muted);
      padding: 8px 2px;
      font-size: 10.5px;
      font-weight: 600;
      cursor: pointer;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 3px;
      min-height: 58px;
      transition: color 0.18s ease, transform 0.18s ease;
    }
    .mob-tab:hover {
      color: var(--text);
      transform: translateY(-1px);
    }
    .mob-tab.active {
      color: var(--bordeaux);
      font-weight: 700;
    }
    .dark .mob-tab.active {
      color: #FB7185;
    }
    .mob-tab svg {
      width: 20px;
      height: 20px;
      transition: transform 0.2s var(--ease-out);
    }
    .mob-tab.active svg {
      transform: scale(1.1);
    }

    /* AI FILTER, ADD TAG MODAL & HEADER TOTALS */
    .btn-ai {
      background: var(--card-subtle);
      border: 1px solid var(--border);
      color: var(--text-secondary);
    }
    .btn-ai:hover {
      border-color: var(--bordeaux);
      color: var(--bordeaux);
    }
    .btn-ai.active {
      background: var(--bordeaux);
      border-color: var(--bordeaux);
      color: #FFFFFF;
      box-shadow: var(--shadow-bordeaux);
    }
    .ai-banner {
      padding: 10px 14px;
      border-radius: 12px;
      background: var(--bordeaux-soft);
      border: 1px solid rgba(155, 27, 48, 0.25);
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      font-size: 12px;
    }
    .col-total-out {
      margin-top: 2px;
      font-size: 11px;
      font-weight: 700;
      color: var(--crimson);
      white-space: nowrap;
    }
    .col-total-in {
      margin-top: 2px;
      font-size: 11px;
      font-weight: 700;
      color: var(--green);
      white-space: nowrap;
    }
    .ai-reason {
      margin-top: 4px;
      font-size: 11px;
      font-weight: 600;
      color: var(--bordeaux);
      display: flex;
      align-items: center;
      gap: 4px;
    }
    .dark .ai-reason {
      color: var(--gold-bright);
    }
    .modal-overlay {
      position: fixed;
      inset: 0;
      z-index: 90;
      background: rgba(9, 13, 22, 0.65);
      backdrop-filter: blur(6px);
      -webkit-backdrop-filter: blur(6px);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 16px;
    }
    .modal-box {
      width: 100%;
      max-width: 500px;
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 20px;
      box-shadow: 0 24px 48px -12px rgba(0, 0, 0, 0.35);
      overflow: hidden;
    }
    .modal-head {
      padding: 16px 22px;
      border-bottom: 1px solid var(--border);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
    }
    .modal-body {
      padding: 20px 22px;
      display: flex;
      flex-direction: column;
      gap: 14px;
    }
    .dir-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 8px;
    }
    .dir-btn {
      padding: 9px 10px;
      font-size: 12px;
      font-weight: 600;
      border-radius: 10px;
      border: 1px solid var(--border);
      background: var(--card-subtle);
      color: var(--text-secondary);
      cursor: pointer;
    }
    .dir-btn.active {
      background: var(--bordeaux);
      border-color: var(--bordeaux);
      color: #FFFFFF;
    }

    /* LOCK SCREEN OVERLAY */
    .lock-overlay {
      position: fixed;
      inset: 0;
      z-index: 100;
      background: rgba(9, 13, 22, 0.9);
      backdrop-filter: blur(16px);
      -webkit-backdrop-filter: blur(16px);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 18px;
    }
    .lock-box {
      width: 100%;
      max-width: 420px;
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 22px;
      padding: 28px 24px;
      text-align: center;
      box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.45);
    }
  </style>
</head>
<body>
  <!-- Hidden File Input for Excel (.xlsx/.xls) & CSV directly on mobile/tablet/PC -->
  <input type="file" id="mobile-file-input" multiple accept=".xlsx,.xls,.csv" class="hidden" onchange="handleFilesSelected(event)" />

  <!-- Lock Screen Overlay -->
  <div id="lock-overlay" class="lock-overlay">
    <div class="lock-box animate-modal">
      <div id="lock-error" class="hidden" style="padding:11px;border-radius:11px;background:var(--crimson-soft);color:var(--crimson);font-size:12px;margin-bottom:14px;text-align:left;"></div>
      <div id="lock-pin-section">
        <div style="display:flex;gap:8px;">
          <input type="password" autocomplete="current-password" id="lock-pin-input" class="search-input no-icon mono" style="text-align:center;font-size:15px;" placeholder="Nhập mật khẩu..." onkeydown="if(event.key==='Enter')unlockWithPin()" />
          <button id="lock-submit-btn" class="btn btn-primary" onclick="unlockWithPin()">Mở khóa</button>
        </div>
      </div>
    </div>
  </div>

  <!-- TOP HEADER -->
  <header class="top-header">
    <div class="header-inner">
      <a class="brand-wordmark" onclick="switchSection('overview')">SAO KÊ</a>

      <nav class="desktop-nav">
        <button class="desktop-nav-link active" id="dnav-overview" onclick="switchSection('overview')">Tổng quan</button>
        <button class="desktop-nav-link" id="dnav-ledger" onclick="switchSection('ledger')">Chi tiết</button>
        <button class="desktop-nav-link" id="dnav-rules" onclick="switchSection('rules')">#Tag</button>
      </nav>

      <div class="header-actions">
        <div class="dropdown-wrap" id="load-dropdown-wrap">
          <button class="header-cta" onclick="toggleLoadMenu(event)">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
            <span>Load file</span>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polyline points="6 9 12 15 18 9"/></svg>
          </button>
          <div id="load-dropdown-menu" class="dropdown-menu hidden">
            <button class="dropdown-item" onclick="closeLoadMenu(); triggerFileSelect(false)">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--bordeaux)" stroke-width="2.2" style="margin-top:2px;flex-shrink:0;"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
              <div>
                <div style="font-size:13px;font-weight:700;">Load file</div>
                <div style="font-size:11px;color:var(--muted);">Nạp mới file Excel (.xlsx) hoặc CSV</div>
              </div>
            </button>
            <div class="dropdown-divider"></div>
            <button class="dropdown-item" onclick="closeLoadMenu(); triggerFileSelect(true)">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--bordeaux)" stroke-width="2.2" style="margin-top:2px;flex-shrink:0;"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
              <div>
                <div style="font-size:13px;font-weight:700;">Load nối thêm năm</div>
                <div style="font-size:11px;color:var(--muted);">Ghép thêm file sao kê của năm khác</div>
              </div>
            </button>
          </div>
        </div>

        <div class="dropdown-wrap" id="lock-dropdown-wrap">
          <button class="header-icon-btn" onclick="handleHeaderLockClick(event)" title="Khóa màn hình & đăng ký Face ID / Passkey" aria-label="Khóa màn hình">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
          </button>
          <div id="lock-dropdown-menu" class="dropdown-menu hidden" style="width:235px;">
            <button class="dropdown-item" onclick="closeLockMenu(); lockScreenNow()">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--bordeaux)" stroke-width="2.2" style="flex-shrink:0;"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
              <div style="font-size:13px;font-weight:700;">Khóa màn hình ngay</div>
            </button>
            <div class="dropdown-divider"></div>
            <button class="dropdown-item" onclick="closeLockMenu(); switchSection('security')">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--muted)" stroke-width="2" style="flex-shrink:0;"><path d="M12 10a2 2 0 0 0-2 2c0 1.02-.1 2.51-.26 4"/><path d="M14 13.12c0 2.38 0 6.38-1 8.88"/><path d="M2 12a10 10 0 0 1 18-6"/></svg>
              <div style="font-size:13px;font-weight:600;">Đăng ký Face ID / Passkey</div>
            </button>
          </div>
        </div>

        <button class="header-icon-btn" onclick="toggleTheme()" title="Chuyển đổi giao diện sáng / tối" aria-label="Đổi giao diện sáng tối">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>
        </button>
      </div>
    </div>
  </header>

  <!-- MAIN CONTENT -->
  <main class="main-container">
    <!-- Status Toast -->
    <div id="toast-box" class="toast-banner hidden">
      <div style="display:flex;align-items:center;gap:10px;">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--green)" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg>
        <span id="toast-text"></span>
      </div>
      <button class="btn" style="min-height:32px;padding:4px 12px;font-size:12px;" onclick="hideToast()">Đóng</button>
    </div>

    <!-- PRIMARY 4 KPIs: Tổng thu nhập, Tổng chi tiêu, Số dư đầu năm, Số dư cuối năm -->
    <section class="kpi-grid-4">
      <div class="kpi-box clickable stagger-1" onclick="quickFilterTag('TOTAL_INCOME')" title="Bấm để xem tất cả giao dịch Tổng thu nhập">
        <div class="kpi-head">
          <span class="kpi-label">Tổng thu nhập (lương, phụ cấp, ăn ca, ngoài giờ)</span>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--green)" stroke-width="2.2"><line x1="7" y1="7" x2="17" y2="17"/><polyline points="17 7 17 17 7 17"/></svg>
        </div>
        <div class="kpi-num mono text-green" id="kpi-income">+0 ₫</div>
        <div class="kpi-foot" id="kpi-income-sub">0 khoản thu nhập · Lãi TG: +0 ₫</div>
      </div>

      <div class="kpi-box stagger-2">
        <div class="kpi-head">
          <span class="kpi-label">Tổng chi tiêu (rút tiền, phí, chuyển khoản ra)</span>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--crimson)" stroke-width="2.2"><line x1="7" y1="17" x2="17" y2="7"/><polyline points="7 7 17 7 17 17"/></svg>
        </div>
        <div class="kpi-num mono text-crimson" id="kpi-spending">-0 ₫</div>
        <div class="kpi-foot" id="kpi-spending-sub">Phí DV: -0 ₫ · Lãi TC: -0 ₫</div>
      </div>

      <div class="kpi-box stagger-3">
        <div class="kpi-head">
          <span class="kpi-label">Số dư đầu năm</span>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--muted)" stroke-width="2"><path d="M21 12V7H5a2 2 0 0 1 0-4h14v4"/><path d="M3 5v14a2 2 0 0 0 2 2h16v-5"/><path d="M18 12a2 2 0 0 0 0 4h4v-4Z"/></svg>
        </div>
        <div class="kpi-num mono" id="kpi-opening">0 ₫</div>
        <div class="kpi-foot" id="kpi-opening-sub">Số dư trước GD đầu kỳ</div>
      </div>

      <div class="kpi-box stagger-4">
        <div class="kpi-head">
          <span class="kpi-label">Số dư cuối năm</span>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--bordeaux)" stroke-width="2"><path d="M21 12V7H5a2 2 0 0 1 0-4h14v4"/><path d="M3 5v14a2 2 0 0 0 2 2h16v-5"/><path d="M18 12a2 2 0 0 0 0 4h4v-4Z"/></svg>
        </div>
        <div class="kpi-num mono" id="kpi-closing">0 ₫</div>
        <div class="kpi-foot" id="kpi-closing-sub">Số dư sau GD cuối kỳ</div>
      </div>
    </section>

    <!-- SECONDARY 4 BREAKDOWN KPIs -->
    <section class="kpi-sub-grid-4">
      <div class="kpi-box clickable stagger-1" onclick="quickFilterTag('Lương')">
        <div style="font-size:12px;color:var(--muted);">Lương (kỳ 1, kỳ 2, V2)</div>
        <div class="kpi-num-sm mono text-green" id="sub-salary">+0 ₫</div>
        <div style="font-size:11px;color:var(--muted);margin-top:2px;" class="mono" id="sub-salary-cnt">0 giao dịch</div>
      </div>
      <div class="kpi-box clickable stagger-2" onclick="quickFilterTag('Thưởng & Phụ cấp')">
        <div style="font-size:12px;color:var(--muted);">Thưởng & phụ cấp (BSL, lễ, tết)</div>
        <div class="kpi-num-sm mono text-gold" id="sub-bonus">+0 ₫</div>
        <div style="font-size:11px;color:var(--muted);margin-top:2px;" class="mono" id="sub-bonus-cnt">0 giao dịch</div>
      </div>
      <div class="kpi-box clickable stagger-3" onclick="quickFilterTag('Ăn ca')">
        <div style="font-size:12px;color:var(--muted);">Ăn ca & ngoài giờ</div>
        <div class="kpi-num-sm mono text-gold" id="sub-meal-ot">+0 ₫</div>
        <div style="font-size:11px;color:var(--muted);margin-top:2px;" class="mono" id="sub-meal-ot-cnt">Ăn ca + ngoài giờ</div>
      </div>
      <div class="kpi-box clickable stagger-4" onclick="quickFilterTag('Phí dịch vụ')">
        <div style="font-size:12px;color:var(--muted);">Phí dịch vụ & lãi thấu chi</div>
        <div class="kpi-num-sm mono text-crimson" id="sub-fee">-0 ₫</div>
        <div style="font-size:11px;color:var(--muted);margin-top:2px;" class="mono" id="sub-fee-cnt">0 giao dịch</div>
      </div>
    </section>

    <!-- INTERACTIVE YEAR / MONTH / SEARCH / #TAG BAR -->
    <section class="card" style="display:flex;flex-direction:column;gap:10px;">
      <div class="filter-strip" id="year-strip"></div>
      <div class="filter-strip hidden" id="month-strip" style="padding-top:8px;border-top:1px solid var(--border);"></div>
      <div style="display:flex;flex-direction:column;gap:10px;padding-top:10px;border-top:1px solid var(--border);">
        <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;">
          <div class="search-wrap" style="flex:1;min-width:220px;">
            <svg class="search-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
            <input type="search" id="global-search" class="search-input" placeholder="Tìm nội dung (rem), số tiền, mã giao dịch..." oninput="renderAll()" />
          </div>
          <button type="button" id="ai-filter-toggle-btn" class="btn btn-ai" onclick="toggleAiTagFilter()" title="Tìm các giao dịch có nội dung gần nghĩa hoặc viết tắt phù hợp với #Tag đang chọn">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z"/></svg>
            <span>Bộ lọc AI</span>
          </button>
          <button type="button" class="btn btn-dark" onclick="openAddTagModal()">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
            <span>Thêm tag mới</span>
          </button>
        </div>
        <div class="filter-strip" id="tag-filter-strip"></div>
        <div id="ai-filter-banner" class="ai-banner hidden"></div>
      </div>
    </section>

    <!-- SECTION 1: OVERVIEW (Tổng quan) -->
    <div id="sec-overview" class="animate-section" style="display:flex;flex-direction:column;gap:18px;">

      <!-- Period Financial Matrix -->
      <section class="card">
        <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;margin-bottom:14px;">
          <div>
            <div style="font-size:16.5px;font-weight:700;">Bảng tổng hợp thu nhập, chi tiêu và số dư theo kỳ</div>
            <div style="font-size:12px;color:var(--muted);">Tổng thu nhập bao gồm Lương + Thưởng & phụ cấp + Ăn ca + Ngoài giờ. Bấm vào một dòng để xem chi tiết</div>
          </div>
          <a class="action-link" onclick="switchSection('ledger')">
            <span id="period-view-detail-link">Xem chi tiết →</span>
          </a>
        </div>
        <div class="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Kỳ sao kê</th>
                <th class="text-right">Số dư đầu kỳ</th>
                <th class="text-right">Tổng thu nhập</th>
                <th class="text-right">Lương</th>
                <th class="text-right">Thưởng & phụ cấp</th>
                <th class="text-right">Ăn ca & ngoài giờ</th>
                <th class="text-right">Tổng chi tiêu</th>
                <th class="text-right">Số dư cuối kỳ</th>
              </tr>
            </thead>
            <tbody id="period-matrix-tbody"></tbody>
          </table>
        </div>
      </section>

      <!-- Split: #Tag Breakdown & Recent Transactions -->
      <div class="overview-split">
        <section class="card" style="display:flex;flex-direction:column;justify-content:space-between;">
          <div>
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;">
              <div style="font-size:15.5px;font-weight:700;">Thống kê theo nhóm #Tag</div>
              <a class="action-link" onclick="switchSection('rules')">Chỉnh sửa #Tag →</a>
            </div>
            <div id="overview-tag-list" class="list-divide hoverable"></div>
          </div>
          <div style="margin-top:18px;padding-top:14px;border-top:1px solid var(--border);display:flex;align-items:center;justify-content:space-between;font-size:12px;color:var(--muted);">
            <span>Phân tích trực tiếp từ trường rem, trcd, trcdnm</span>
            <a class="action-link" style="color:var(--text);" onclick="reclassifyAllTransactions()">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/></svg>
              <span>Quét lại #Tag</span>
            </a>
          </div>
        </section>

        <section class="card">
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;">
            <div>
              <div style="font-size:15.5px;font-weight:700;" id="overview-tx-header">Danh sách giao dịch đã phân tích</div>
              <div style="font-size:12px;color:var(--muted);">Dữ liệu thực tế từ file sao kê của bạn</div>
            </div>
            <a class="action-link" onclick="switchSection('ledger')">Mở bảng chi tiết →</a>
          </div>
          <div id="overview-tx-preview" class="list-divide hoverable" style="max-height:500px;overflow-y:auto;padding-right:4px;"></div>
        </section>
      </div>
    </div>

    <!-- SECTION 2: CHI TIẾT (Ledger) -->
    <div id="sec-ledger" class="hidden animate-section">
      <section class="card">
        <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;margin-bottom:16px;">
          <div>
            <div style="font-size:16.5px;font-weight:700;" id="ledger-title">Chi tiết giao dịch sao kê</div>
            <div style="font-size:12px;color:var(--muted);">Các cột chuẩn: Ngày (trdt), Diễn giải (rem), Phân loại #Tag, Tiền ra (-), Tiền vào (+), Số dư trước (bftrbal) & sau giao dịch (aftrbal)</div>
          </div>
          <div style="display:flex;gap:6px;background:var(--card-subtle);padding:4px;border-radius:12px;">
            <button class="chip-btn active" id="dir-ALL" onclick="setDirection('ALL')">Tất cả</button>
            <button class="chip-btn" id="dir-IN" onclick="setDirection('IN')">Tiền vào (+)</button>
            <button class="chip-btn" id="dir-OUT" onclick="setDirection('OUT')">Tiền ra (-)</button>
          </div>
        </div>
        <div class="table-scroll">
          <table>
            <thead>
              <tr>
                <th style="vertical-align:top;">Ngày (trdt)</th>
                <th style="vertical-align:top;">Diễn giải (rem)</th>
                <th style="vertical-align:top;">Phân loại #Tag</th>
                <th class="text-right" style="vertical-align:top;">
                  <div>Tiền ra (-)</div>
                  <div id="ledger-total-out" class="mono col-total-out">0 ₫</div>
                </th>
                <th class="text-right" style="vertical-align:top;">
                  <div>Tiền vào (+)</div>
                  <div id="ledger-total-in" class="mono col-total-in">0 ₫</div>
                </th>
                <th class="text-right" style="vertical-align:top;">Số dư trước (bftrbal)</th>
                <th class="text-right" style="vertical-align:top;">Số dư sau (aftrbal)</th>
              </tr>
            </thead>
            <tbody id="ledger-tbody"></tbody>
          </table>
        </div>
      </section>
    </div>


    <!-- SECTION 4: #TAG RULE ENGINE -->
    <div id="sec-rules" class="hidden animate-section" style="display:flex;flex-direction:column;gap:16px;">
      <section class="card" style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:14px;">
        <div>
          <div style="font-size:16.5px;font-weight:700;">Cấu hình từ khóa tự động gán #Tag</div>
          <div style="font-size:12.5px;color:var(--muted);margin-top:4px;">
            Hệ thống tự động quét cột <code>rem</code>, <code>trcd</code> và <code>trcdnm</code> để phân loại chính xác từng dòng sao kê.
          </div>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;">
          <button class="btn btn-dark" onclick="openAddTagModal()">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
            <span>Thêm tag mới</span>
          </button>
          <button class="btn btn-primary" onclick="reclassifyAllTransactions()">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/></svg>
            <span>Áp dụng & phân loại lại toàn bộ</span>
          </button>
        </div>
      </section>

      <div id="rules-grid-container" class="rules-grid"></div>
    </div>

    <!-- SECTION 5: FACE ID (iOS) / PASSKEY (PC) SECURITY -->
    <div id="sec-security" class="hidden animate-section">
      <section class="card" style="display:flex;flex-direction:column;gap:20px;">
        <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:14px;padding-bottom:16px;border-bottom:1px solid var(--border);">
          <div style="max-width:820px;">
            <div style="display:flex;align-items:center;gap:6px;font-size:12px;font-weight:700;color:var(--bordeaux);">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/></svg>
              <span>Bảo mật chuẩn WebAuthn / FIDO2</span>
            </div>
            <div style="font-size:18px;font-weight:700;margin-top:4px;">Tùy chọn đăng nhập bằng Face ID trên iOS hoặc Passkey trên PC</div>
            <div style="font-size:13px;color:var(--muted);margin-top:4px;">
              Bảo vệ dữ liệu sao kê cá nhân bằng xác thực sinh trắc học có sẵn trên thiết bị (Face ID / Touch ID trên iPhone, iPad, Mac hoặc Windows Hello / Passkey trên máy tính PC).
            </div>
          </div>
          <button class="btn btn-dark" onclick="lockScreenNow()">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
            <span>Khóa màn hình ngay</span>
          </button>
        </div>

        <div id="sec-status-msg" class="hidden" style="padding:13px;border-radius:12px;background:var(--amber-bg);border:1px solid var(--amber-border);color:var(--amber);font-size:13px;"></div>

        <div class="card" style="background:var(--card-subtle);display:flex;flex-direction:column;justify-content:space-between;gap:16px;">
          <div>
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;">
              <span style="font-size:12px;font-weight:600;color:var(--muted);">Sinh trắc học thiết bị</span>
              <span class="mono" style="font-size:12px;font-weight:700;color:var(--green);" id="sec-bio-status">Chưa đăng ký khóa</span>
            </div>
            <div style="font-size:16px;font-weight:700;margin-bottom:8px;" id="sec-device-title">Đăng ký bảo mật thiết bị</div>
            <div style="font-size:13px;color:var(--muted);line-height:1.55;">
              Khi bấm nút đăng ký bên dưới, trình duyệt trên <strong>iPhone / iPad</strong> sẽ kích hoạt <strong>Face ID / Touch ID</strong>, hoặc trên <strong>PC / Laptop</strong> sẽ kích hoạt <strong>Windows Hello / Passkey</strong> để tạo khóa bảo mật lưu trực tiếp trong phần cứng thiết bị.
            </div>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:10px;padding-top:6px;">
            <button class="btn btn-primary" onclick="registerDeviceBiometrics('platform')">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 10a2 2 0 0 0-2 2c0 1.02-.1 2.51-.26 4"/><path d="M14 13.12c0 2.38 0 6.38-1 8.88"/><path d="M2 12a10 10 0 0 1 18-6"/></svg>
              <span>Kích hoạt bảo mật thiết bị</span>
            </button>
            <button class="btn btn-dark" onclick="registerDeviceBiometrics('any')">
              <span>Đăng ký Passkey bằng iPhone / iPad (quét QR)</span>
            </button>
            <button class="btn" onclick="unlockWithBiometrics()">
              <span>Kiểm tra xác thực thử</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  </main>

  <!-- MOBILE & TABLET BOTTOM NAVIGATION BAR (4 TABS) -->
  <nav class="mobile-bottom-nav">
    <button class="mob-tab active" id="mnav-overview" onclick="switchSection('overview')">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>
      <span>Tổng quan</span>
    </button>
    <button class="mob-tab" id="mnav-ledger" onclick="switchSection('ledger')">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/></svg>
      <span>Chi tiết</span>
    </button>
    <button class="mob-tab" id="mnav-rules" onclick="switchSection('rules')">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/></svg>
      <span>#Tag</span>
    </button>
    <button class="mob-tab" id="mnav-security" onclick="switchSection('security')">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 10a2 2 0 0 0-2 2c0 1.02-.1 2.51-.26 4"/><path d="M14 13.12c0 2.38 0 6.38-1 8.88"/><path d="M2 12a10 10 0 0 1 18-6"/></svg>
      <span>Bảo mật</span>
    </button>
  </nav>

  <!-- Modal: Thêm tag mới + AI gợi ý từ khóa -->
  <div id="add-tag-modal" class="modal-overlay hidden" onclick="closeAddTagModal()">
    <div class="modal-box animate-modal" onclick="event.stopPropagation()">
      <div class="modal-head">
        <div style="display:flex;align-items:center;gap:8px;font-size:16px;font-weight:700;">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--bordeaux)" stroke-width="2.4"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
          <span>Thêm #Tag mới</span>
        </div>
        <button class="btn" style="min-height:32px;padding:4px 10px;" onclick="closeAddTagModal()">✕</button>
      </div>
      <form class="modal-body" onsubmit="createCustomTag(event)">
        <div>
          <label style="display:block;font-size:12px;font-weight:700;margin-bottom:6px;">Tên #Tag mới</label>
          <input type="text" id="new-tag-name" class="search-input no-icon" required placeholder="Ví dụ: Điện nước, Học phí, Y tế, Thuế TNCN..." />
        </div>
        <div>
          <label style="display:block;font-size:12px;font-weight:700;margin-bottom:6px;">Chiều dòng tiền áp dụng</label>
          <div class="dir-grid">
            <button type="button" id="nt-dir-OUT" class="dir-btn active" onclick="setNewTagDir('OUT')">Tiền ra (-)</button>
            <button type="button" id="nt-dir-IN" class="dir-btn" onclick="setNewTagDir('IN')">Tiền vào (+)</button>
            <button type="button" id="nt-dir-BOTH" class="dir-btn" onclick="setNewTagDir('BOTH')">Cả 2 chiều</button>
          </div>
        </div>
        <div>
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px;">
            <label style="font-size:12px;font-weight:700;">Từ khóa nhận diện (ngăn cách bởi dấu phẩy)</label>
            <button type="button" class="chip-btn" style="min-height:28px;font-size:11px;color:var(--bordeaux);background:var(--bordeaux-soft);" onclick="runAiKeywordSuggestion()">✨ AI gợi ý từ khóa</button>
          </div>
          <textarea id="new-tag-keywords" rows="3" class="search-input no-icon mono" style="height:auto;padding:10px 12px;font-size:12px;" placeholder="Ví dụ: dien luc, evn, tien dien, hoa don dien..."></textarea>
          <div id="new-tag-ai-hint" class="hidden" style="margin-top:5px;font-size:11px;font-weight:600;color:var(--green);"></div>
        </div>
        <div>
          <label style="display:block;font-size:12px;font-weight:700;margin-bottom:6px;">Mô tả ngắn (tùy chọn)</label>
          <input type="text" id="new-tag-desc" class="search-input no-icon" placeholder="Ghi chú mục đích phân loại cho #Tag này..." />
        </div>
        <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:4px;">
          <button type="button" class="btn" onclick="closeAddTagModal()">Hủy</button>
          <button type="submit" class="btn btn-primary">+ Lưu #Tag & lọc AI</button>
        </div>
      </form>
    </div>
  </div>

  <script id="ipcas-offline-payload" type="application/json">${safeDataJson}</script>
  <script>
    const INCOME_CATEGORIES = ['Lương', 'Thưởng & Phụ cấp', 'Ăn ca', 'Ngoài giờ'];
    const DEFAULT_CATEGORIES = [
      'Lương',
      'Thưởng & Phụ cấp',
      'Ăn ca',
      'Ngoài giờ',
      'Đoàn phí',
      'Ủng hộ',
      'Phí dịch vụ',
      'Lãi tiền gửi',
      'Lãi thấu chi',
      'Chuyển khoản & Thanh toán',
      'Rút tiền mặt',
      'Khác'
    ];

    const BUILTIN_EXTRA_RULES = [
      {
        id: 'rule-union-fee',
        category: 'Đoàn phí',
        keywords: ['doan phi', 'dong doan phi', 'thu doan phi', 'cong doan', 'phi cong doan', 'quy cong doan', 'kpcd', 'cdcs', 'chi doan', 'dang phi', 'hoi phi'],
        direction: 'OUT',
        priority: 95,
        description: 'Nhận diện các khoản đóng đoàn phí, công đoàn, đảng phí, hội phí định kỳ'
      },
      {
        id: 'rule-donation',
        category: 'Ủng hộ',
        keywords: ['ung ho', 'quyen gop', 'dong gop', 'tu thien', 'thien nguyen', 'nhan dao', 'cuu tro', 'bao lu', 'mien trung', 'vi nguoi ngheo', 'den on dap nghia', 'mat tran to quoc', 'mttq', 'chu thap do', 'khuyen hoc'],
        direction: 'OUT',
        priority: 93,
        description: 'Nhận diện các khoản ủng hộ, quyên góp từ thiện, bão lụt, vì người nghèo, đền ơn đáp nghĩa'
      }
    ];

    const AI_SEMANTIC_CONCEPTS = [
      { triggers: ['doan phi', 'cong doan', 'dang phi', 'hoi phi'], synonyms: ['doan phi', 'cong doan', 'cdcs', 'kpcd', 'chi doan', 'doan vien', 'dang phi', 'hoi phi', 'phi cd', 'dp thang', 'dp quy'] },
      { triggers: ['ung ho', 'tu thien', 'quyen gop', 'thien nguyen'], synonyms: ['ung ho', 'quyen gop', 'dong gop', 'tu thien', 'thien nguyen', 'nhan dao', 'cuu tro', 'bao lu', 'mien trung', 'vi nguoi ngheo', 'den on dap nghia', 'mttq', 'mat tran to quoc', 'chu thap do', 'khuyen hoc', 'hoan canh kho khan', 'tai tro'] },
      { triggers: ['dien', 'nuoc', 'internet', 'vien thong', 'hoa don'], synonyms: ['evn', 'tien dien', 'dien luc', 'cap nuoc', 'tien nuoc', 'sawaco', 'vnpt', 'fpt', 'viettel', 'mobifone', 'vinaphone', 'internet', 'wifi', 'cuoc dt', 'dien thoai'] },
      { triggers: ['hoc phi', 'giao duc', 'truong hoc', 'hoc tap'], synonyms: ['hoc phi', 'ban tru', 'sach vo', 'dong phuc', 'truong', 'hoc them', 'anh van', 'khuyen hoc', 'hoc bong'] },
      { triggers: ['y te', 'suc khoe', 'benh vien', 'kham benh'], synonyms: ['benh vien', 'phong kham', 'nha thuoc', 'y te', 'kham benh', 'xet nghiem', 'medlatec', 'pharmacity', 'long chau', 'bhyt', 'vien phi'] },
      { triggers: ['bao hiem', 'bhxh', 'bhyt'], synonyms: ['bao hiem', 'bhxh', 'bhyt', 'bhtn', 'prudential', 'manulife', 'baoviet', 'dai ich', 'aia'] },
      { triggers: ['thue', 'tncn', 'kho bac'], synonyms: ['thue', 'tncn', 'thu nhap ca nhan', 'kho bac', 'nop thue', 'quyet toan thue', 'pit'] },
      { triggers: ['luong', 'thu nhap', 'bsl'], synonyms: ['luong', 'chi luong', 'truy linh', 'tam ung', 'bsl', 'salary', 'payroll', 'luong ky 1', 'luong ky 2', 'luong v2'] },
      { triggers: ['thuong', 'phu cap', 'phuc loi'], synonyms: ['thuong', 'phu cap', 'phuc loi', 'trang phuc', 'bsl', 'happy new year', 'tet', '30/04', '01/05', '2/9', '2.9', 'khen thuong', 'boi duong', 'cong tac phi', 'tro cap', 'ho tro'] },
      { triggers: ['an ca', 'an trua', 'com'], synonyms: ['an ca', 'an trua', 'tien an', 'chi an ca', 'phuc loi an'] },
      { triggers: ['ngoai gio', 'tang ca', 'lam them'], synonyms: ['ngoai gio', 'tang ca', 'lam them gio', 'overtime', 'truc le'] },
      { triggers: ['phi dich vu', 'phi ngan hang', 'sms'], synonyms: ['fee', 'sms', 'annual fee', 'phi ql', 'phi duy tri', 'emobile', 'e-mobile', 'vat phi', 'service charge'] },
      { triggers: ['rut tien', 'atm', 'tien mat'], synonyms: ['atm', 'cdm', 'rut tien', 'rut tm', 'linh tien mat', 'cash'] }
    ];

    function normalizeVn(str) {
      if (!str) return '';
      return String(str)
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\\u0300-\\u036f]/g, '')
        .replace(/đ/g, 'd')
        .replace(/[^a-z0-9\\s/.-]/g, ' ')
        .replace(/\\s+/g, ' ')
        .trim();
    }

    function mergeBuiltInRules(savedRules) {
      const list = Array.isArray(savedRules) ? [...savedRules] : [];
      const seenCats = new Set(list.map(r => normalizeVn(r.category)));
      const mergedFromPayload = [...(initialPayload.rules || []), ...BUILTIN_EXTRA_RULES];
      mergedFromPayload.forEach(def => {
        const nc = normalizeVn(def.category);
        if (nc && !seenCats.has(nc)) {
          seenCats.add(nc);
          list.push(def);
        }
      });
      return list;
    }

    const STORAGE_PREFIX = 'saoke_mobile_packaged_v2_';
    const initialPayload = JSON.parse(document.getElementById('ipcas-offline-payload').textContent);

    let transactions = loadLocal('tx') || initialPayload.transactions || [];
    let rules = mergeBuiltInRules(loadLocal('rules') || initialPayload.rules || []);
    let metadata = loadLocal('meta') || initialPayload.metadata || { statementPeriod: 'Năm 2011', totalSheets: 1 };
    let securityConfig = { enabled: true, ...(loadLocal('sec') || initialPayload.securityConfig || {}) };

    // One-way PBKDF2-SHA256 cryptographic verifier (1,000,000 iterations + 16-byte random salt).
    const MASTER_LOCK_VERIFIER = {
      salt: 'YqmOKBZba8NOHfSRZMUd_w',
      hash: 'wr9Rb9rof8upUKj2Crt6Ygn6gwAw0kaI_SENaV1ZpG0',
      iterations: 1000000
    };

    let activeSection = 'overview';
    let selectedYear = 'ALL';
    let selectedMonth = 'ALL';
    let selectedCategory = 'ALL';
    let aiTagFilter = false;
    let directionFilter = 'ALL';
    let appendUploadMode = false;
    let newTagDirection = 'OUT';

    function loadLocal(key) {
      try {
        const raw = localStorage.getItem(STORAGE_PREFIX + key);
        if (raw) return JSON.parse(raw);
      } catch (e) {}
      return null;
    }

    function saveState() {
      try {
        const sanitizedSec = {
          enabled: true,
          credentialId: securityConfig && securityConfig.credentialId,
          registeredRpId: securityConfig && securityConfig.registeredRpId,
          registeredDeviceLabel: securityConfig && securityConfig.registeredDeviceLabel,
          updatedAt: securityConfig && securityConfig.updatedAt
        };
        localStorage.setItem(STORAGE_PREFIX + 'tx', JSON.stringify(transactions));
        localStorage.setItem(STORAGE_PREFIX + 'rules', JSON.stringify(rules));
        localStorage.setItem(STORAGE_PREFIX + 'meta', JSON.stringify(metadata));
        localStorage.setItem(STORAGE_PREFIX + 'sec', JSON.stringify(sanitizedSec));
      } catch (e) {}
    }

    function b64UrlToBuf(b64) {
      const pad = '='.repeat((4 - (b64.length % 4)) % 4);
      const norm = (b64 + pad).replace(/-/g, '+').replace(/_/g, '/');
      const raw = atob(norm);
      const out = new Uint8Array(raw.length);
      for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
      return out.buffer;
    }

    function ctEqual(a, b) {
      let diff = a.length ^ b.length;
      const len = Math.min(a.length, b.length);
      for (let i = 0; i < len; i++) diff |= a[i] ^ b[i];
      return diff === 0;
    }

    async function verifyMasterPasswordPBKDF2(input) {
      const cleaned = String(input || '').trim();
      if (!cleaned || typeof crypto === 'undefined' || !crypto.subtle) return false;
      try {
        const saltBytes = new Uint8Array(b64UrlToBuf(MASTER_LOCK_VERIFIER.salt));
        const expectedBytes = new Uint8Array(b64UrlToBuf(MASTER_LOCK_VERIFIER.hash));
        const key = await crypto.subtle.importKey(
          'raw',
          new TextEncoder().encode(cleaned),
          'PBKDF2',
          false,
          ['deriveBits']
        );
        const bits = await crypto.subtle.deriveBits(
          { name: 'PBKDF2', salt: saltBytes, iterations: MASTER_LOCK_VERIFIER.iterations, hash: 'SHA-256' },
          key,
          256
        );
        return ctEqual(expectedBytes, new Uint8Array(bits));
      } catch (e) {
        return false;
      }
    }

    let failedPinAttempts = 0;
    let pinLockoutUntil = 0;

    function toggleLoadMenu(e) {
      if (e) e.stopPropagation();
      closeLockMenu();
      const menu = document.getElementById('load-dropdown-menu');
      if (menu) menu.classList.toggle('hidden');
    }

    function closeLoadMenu() {
      const menu = document.getElementById('load-dropdown-menu');
      if (menu) menu.classList.add('hidden');
    }

    function handleHeaderLockClick(e) {
      if (e) e.stopPropagation();
      closeLoadMenu();
      const menu = document.getElementById('lock-dropdown-menu');
      if (menu) menu.classList.toggle('hidden');
    }

    function closeLockMenu() {
      const menu = document.getElementById('lock-dropdown-menu');
      if (menu) menu.classList.add('hidden');
    }

    document.addEventListener('click', function (e) {
      const wrap = document.getElementById('load-dropdown-wrap');
      const menu = document.getElementById('load-dropdown-menu');
      if (wrap && menu && !wrap.contains(e.target)) {
        menu.classList.add('hidden');
      }
      const lWrap = document.getElementById('lock-dropdown-wrap');
      const lMenu = document.getElementById('lock-dropdown-menu');
      if (lWrap && lMenu && !lWrap.contains(e.target)) {
        lMenu.classList.add('hidden');
      }
    });

    function fmtVND(n) {
      return new Intl.NumberFormat('vi-VN').format(Math.round(n || 0)) + ' ₫';
    }

    function escapeHtml(s) {
      return String(s || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    }

    function showToast(msg) {
      const box = document.getElementById('toast-box');
      document.getElementById('toast-text').textContent = msg;
      box.classList.remove('hidden');
      setTimeout(() => box.classList.add('hidden'), 4200);
    }

    function hideToast() {
      document.getElementById('toast-box').classList.add('hidden');
    }

    function detectDeviceName() {
      const ua = navigator.userAgent || '';
      if (/iPhone|iPad|iPod/i.test(ua)) return 'Face ID / Touch ID (iOS)';
      if (/Android/i.test(ua)) return 'Passkey / Vân tay (Android)';
      if (/Mac/i.test(ua)) return 'Passkey / Touch ID (Mac)';
      return 'Passkey / Windows Hello (PC)';
    }

    function switchSection(sec) {
      activeSection = sec;
      ['overview', 'ledger', 'rules', 'security'].forEach(s => {
        const el = document.getElementById('sec-' + s);
        if (!el) return;
        if (s === sec) {
          el.classList.remove('hidden');
          // Re-trigger smooth entrance animation
          el.classList.remove('animate-section');
          void el.offsetWidth;
          el.classList.add('animate-section');
        } else {
          el.classList.add('hidden');
        }
        const dnav = document.getElementById('dnav-' + s);
        if (dnav) dnav.classList.toggle('active', s === sec);
        const mnav = document.getElementById('mnav-' + s);
        if (mnav) mnav.classList.toggle('active', s === sec);
      });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    function toggleTheme() {
      document.documentElement.classList.toggle('dark');
    }

    function setYear(yr) {
      selectedYear = yr;
      selectedMonth = 'ALL';
      renderAll();
    }

    function setMonth(m) {
      selectedMonth = m;
      renderAll();
    }

    function getAllCategories() {
      const list = [...DEFAULT_CATEGORIES];
      const seen = new Set(list.map(c => normalizeVn(c)));
      rules.forEach(r => {
        const n = normalizeVn(r.category);
        if (n && !seen.has(n)) {
          seen.add(n);
          list.push(r.category);
        }
      });
      transactions.forEach(t => {
        const n = normalizeVn(t.category);
        if (n && !seen.has(n)) {
          seen.add(n);
          list.push(t.category);
        }
      });
      return list;
    }

    function setCategory(cat) {
      selectedCategory = cat;
      renderAll();
    }

    function quickFilterTag(cat) {
      selectedCategory = (selectedCategory === cat) ? 'ALL' : cat;
      switchSection('ledger');
      renderAll();
    }

    function toggleAiTagFilter() {
      aiTagFilter = !aiTagFilter;
      renderAll();
    }

    function setDirection(dir) {
      directionFilter = dir;
      ['ALL', 'IN', 'OUT'].forEach(d => {
        document.getElementById('dir-' + d).classList.toggle('active', d === dir);
      });
      renderAll();
    }

    function buildAiConceptTokens(category, rule) {
      const normCat = normalizeVn(category);
      const tokens = new Set();
      if (normCat) tokens.add(normCat);
      const words = normCat.split(/\\s+/).filter(w => w.length >= 2);
      if (words.length >= 2) {
        const acr = words.map(w => w[0]).join('');
        if (acr.length >= 2) tokens.add(acr);
      }
      (rule && rule.keywords ? rule.keywords : []).forEach(kw => {
        const n = normalizeVn(kw);
        if (n) tokens.add(n);
      });
      AI_SEMANTIC_CONCEPTS.forEach(c => {
        const hit = c.triggers.some(t => normCat.includes(t) || t.includes(normCat) || (rule && rule.keywords || []).some(k => normalizeVn(k).includes(t)));
        if (hit) c.synonyms.forEach(s => tokens.add(s));
      });
      return Array.from(tokens);
    }

    function evaluateAiTagMatch(tx, targetCategory, allRules) {
      if (targetCategory === 'ALL') return { matched: true, isDirectCategory: true };
      if (targetCategory === 'TOTAL_INCOME') {
        if (INCOME_CATEGORIES.includes(tx.category)) {
          return { matched: true, isDirectCategory: true, reason: 'Thuộc nhóm thu nhập (' + tx.category + ')' };
        }
        if (tx.credit > 0) {
          const norm = normalizeVn((tx.description || '') + ' ' + (tx.trcdnm || ''));
          if (['luong', 'truy linh', 'bsl', 'thuong', 'phu cap', 'an ca', 'ngoai gio', 'tang ca', 'boi duong', 'trang phuc'].some(k => norm.includes(k))) {
            return { matched: true, isDirectCategory: false, reason: 'AI nhận diện khoản tiền vào có dấu hiệu thu nhập' };
          }
        }
        return { matched: false, isDirectCategory: false };
      }
      if (tx.category === targetCategory) {
        return { matched: true, isDirectCategory: true, reason: 'Đã gắn #Tag "' + targetCategory + '"' };
      }
      const rule = allRules.find(r => normalizeVn(r.category) === normalizeVn(targetCategory));
      if (rule) {
        if (rule.direction === 'IN' && tx.credit <= 0) return { matched: false, isDirectCategory: false };
        if (rule.direction === 'OUT' && tx.debit <= 0) return { matched: false, isDirectCategory: false };
      }
      const normText = normalizeVn((tx.description || '') + ' ' + (tx.trcd || '') + ' ' + (tx.trcdnm || ''));
      const compactText = normText.replace(/[\\s/.-]+/g, '');
      const tokens = buildAiConceptTokens(targetCategory, rule);
      for (const token of tokens) {
        if (token.length < 2) continue;
        if (token.length <= 3) {
          const esc = token.replace(/[.*+?^\${}()|[\\]\\\\]/g, '\\\\$&');
          const re = new RegExp('(?:^|\\\\s)' + esc + '(?:$|\\\\s)');
          if (re.test(normText)) {
            return { matched: true, isDirectCategory: false, reason: 'AI nhận diện mã viết tắt "' + token + '" phù hợp với #Tag "' + targetCategory + '"' };
          }
          continue;
        }
        const compactTok = token.replace(/[\\s/.-]+/g, '');
        if (normText.includes(token) || (compactTok.length >= 5 && compactText.includes(compactTok))) {
          return { matched: true, isDirectCategory: false, reason: 'AI phát hiện ngữ nghĩa "' + token + '" phù hợp với #Tag "' + targetCategory + '"' };
        }
      }
      const words = normalizeVn(targetCategory).split(/\\s+/).filter(w => w.length >= 2 && !['tien', 'khoan', 'cac', 'khac'].includes(w));
      if (words.length >= 2 && words.every(w => normText.includes(w))) {
        return { matched: true, isDirectCategory: false, reason: 'AI khớp đầy đủ từ khóa "' + words.join(' + ') + '" của #Tag "' + targetCategory + '"' };
      }
      return { matched: false, isDirectCategory: false };
    }

    function openAddTagModal() {
      document.getElementById('new-tag-name').value = '';
      document.getElementById('new-tag-keywords').value = '';
      document.getElementById('new-tag-desc').value = '';
      document.getElementById('new-tag-ai-hint').classList.add('hidden');
      setNewTagDir('OUT');
      document.getElementById('add-tag-modal').classList.remove('hidden');
      setTimeout(() => document.getElementById('new-tag-name').focus(), 40);
    }

    function closeAddTagModal() {
      document.getElementById('add-tag-modal').classList.add('hidden');
    }

    function setNewTagDir(dir) {
      newTagDirection = dir;
      ['OUT', 'IN', 'BOTH'].forEach(d => {
        const btn = document.getElementById('nt-dir-' + d);
        if (btn) btn.classList.toggle('active', d === dir);
      });
    }

    function runAiKeywordSuggestion() {
      const nameVal = (document.getElementById('new-tag-name').value || '').trim();
      if (!nameVal) {
        showToast('Hãy nhập tên #Tag trước để AI gợi ý từ khóa.');
        return;
      }
      const normCat = normalizeVn(nameVal);
      const candidates = new Set();
      if (normCat) candidates.add(normCat);
      const words = normCat.split(/\\s+/).filter(w => w.length >= 2);
      if (words.length >= 2) {
        const acr = words.map(w => w[0]).join('');
        if (acr.length >= 2) candidates.add(acr);
      }
      AI_SEMANTIC_CONCEPTS.forEach(c => {
        if (c.triggers.some(t => normCat.includes(t) || t.includes(normCat))) {
          c.synonyms.forEach(s => candidates.add(s));
        }
      });
      const candArr = Array.from(candidates);
      const matchingTxs = transactions.filter(tx => {
        if (newTagDirection === 'IN' && tx.credit <= 0) return false;
        if (newTagDirection === 'OUT' && tx.debit <= 0) return false;
        const n = normalizeVn((tx.description || '') + ' ' + (tx.trcdnm || ''));
        return candArr.some(kw => kw.length >= 3 && n.includes(kw));
      });
      const kwList = candArr.slice(0, 14);
      if (kwList.length > 0) {
        document.getElementById('new-tag-keywords').value = kwList.join(', ');
      }
      const hintEl = document.getElementById('new-tag-ai-hint');
      hintEl.textContent = 'AI đã quét dữ liệu sao kê hiện tại và tìm thấy ' + matchingTxs.length.toLocaleString('vi-VN') + ' giao dịch có thể khớp với bộ từ khóa này.';
      hintEl.classList.remove('hidden');
    }

    function createCustomTag(e) {
      if (e) e.preventDefault();
      const cleanedName = (document.getElementById('new-tag-name').value || '').trim();
      if (!cleanedName) return;
      const rawKws = (document.getElementById('new-tag-keywords').value || '');
      const parsedKws = rawKws.split(/[,;\\n]/).map(k => k.trim().toLowerCase()).filter(Boolean);
      const fallbackKw = normalizeVn(cleanedName);
      const finalKeywords = Array.from(new Set(parsedKws.length > 0 ? parsedKws : (fallbackKw ? [fallbackKw] : [])));
      const descVal = (document.getElementById('new-tag-desc').value || '').trim();

      const existing = rules.find(r => normalizeVn(r.category) === normalizeVn(cleanedName));
      if (existing) {
        rules = rules.map(r => r.id === existing.id ? {
          ...r,
          direction: newTagDirection,
          keywords: Array.from(new Set([...(r.keywords || []), ...finalKeywords])),
          description: descVal || r.description
        } : r);
      } else {
        rules = [{
          id: 'rule-custom-' + Date.now(),
          category: cleanedName,
          keywords: finalKeywords,
          direction: newTagDirection,
          priority: 97,
          description: descVal || ('Nhận diện các giao dịch thuộc nhóm "' + cleanedName + '"'),
          isCustom: true
        }, ...rules];
      }

      selectedCategory = existing ? existing.category : cleanedName;
      aiTagFilter = true;
      closeAddTagModal();
      reclassifyAllTransactions();
      showToast('Đã thêm #Tag "' + cleanedName + '" và bật bộ lọc AI phù hợp theo tag.');
    }

    function deleteCustomTag(ruleId) {
      const target = rules.find(r => r.id === ruleId);
      if (!target || !target.isCustom) return;
      rules = rules.filter(r => r.id !== ruleId);
      if (selectedCategory === target.category) selectedCategory = 'ALL';
      reclassifyAllTransactions();
    }

    function applyAiTagMatches(extraIds) {
      if (!selectedCategory || selectedCategory === 'ALL' || selectedCategory === 'TOTAL_INCOME' || !extraIds || extraIds.length === 0) return;
      const idSet = new Set(extraIds);
      transactions = transactions.map(t => idSet.has(t.id) ? { ...t, category: selectedCategory, isUnclear: false, manualOverride: true } : t);
      saveState();
      renderAll();
      showToast('Đã gán #Tag "' + selectedCategory + '" cho ' + extraIds.length + ' giao dịch AI gợi ý.');
    }

    function evaluateTx(rem, trcd, trcdnm, debit, credit, currentRules) {
      const norm = normalizeVn(rem + ' ' + trcd + ' ' + trcdnm);
      const sorted = [...currentRules].filter(r => r.enabled !== false).sort((a, b) => (b.priority || 0) - (a.priority || 0));

      for (const r of sorted) {
        if (r.direction === 'IN' && credit <= 0) continue;
        if (r.direction === 'OUT' && debit <= 0) continue;
        for (const kw of (r.keywords || [])) {
          const nKw = normalizeVn(kw);
          if (nKw && norm.includes(nKw)) {
            const isBsl = /bsl\\s*(c\\/v|theo\\s*cv)/i.test(rem);
            const isTruyLinh = /truy\\s*linh\\s*v2/i.test(rem);
            if (isBsl) {
              return {
                category: r.category,
                isUnclear: true,
                unclearReason: 'Mã viết tắt nội bộ "BSL c/v" (Bổ sung lương theo công văn)',
                suggestion: {
                  suggestedCategory: 'Thưởng & Phụ cấp',
                  confidence: 'Cao',
                  reason: 'BSL theo công văn là khoản bổ sung lương / phụ cấp theo đợt',
                  extractedKeyword: 'bsl'
                }
              };
            }
            if (isTruyLinh) {
              return {
                category: r.category,
                isUnclear: true,
                unclearReason: 'Mã viết tắt "TRUY LINH V2:DG..."',
                suggestion: {
                  suggestedCategory: 'Lương',
                  confidence: 'Cao',
                  reason: 'Truy lĩnh lương kỳ 2 (V2) theo đơn giá hệ số',
                  extractedKeyword: 'truy linh v2'
                }
              };
            }
            return { category: r.category, isUnclear: false };
          }
        }
      }

      if (credit > 0) {
        return {
          category: 'Chuyển khoản & Thanh toán',
          isUnclear: true,
          unclearReason: 'Chỉ ghi tên người chuyển hoặc mã tham chiếu ngắn, không nêu rõ mục đích',
          suggestion: {
            suggestedCategory: 'Chuyển khoản & Thanh toán',
            confidence: 'Trung bình',
            reason: 'Giao dịch chuyển khoản cá nhân hoặc thanh toán nội bộ',
            extractedKeyword: String(rem || '').split(/[,:-]/)[0].trim().toLowerCase()
          }
        };
      }
      return {
        category: 'Khác',
        isUnclear: true,
        unclearReason: 'Chưa khớp từ khóa trong bộ quy tắc #Tag',
        suggestion: {
          suggestedCategory: debit > 0 ? 'Phí dịch vụ' : 'Khác',
          confidence: 'Trung bình',
          reason: 'Khoản ghi nợ chưa rõ danh mục'
        }
      };
    }

    function changeTxCategory(txId, newCat) {
      transactions = transactions.map(t => {
        if (t.id !== txId) return t;
        return { ...t, category: newCat, isUnclear: false, manualOverride: true };
      });
      saveState();
      renderAll();
      showToast('Đã đổi #Tag thành "' + newCat + '".');
    }

    function addRuleKeyword(ruleId) {
      const inp = document.getElementById('kw-input-' + ruleId);
      if (!inp) return;
      const kw = (inp.value || '').trim().toLowerCase();
      if (!kw) return;
      rules = rules.map(r => {
        if (r.id !== ruleId) return r;
        if (r.keywords.includes(kw)) return r;
        return { ...r, keywords: [...r.keywords, kw] };
      });
      inp.value = '';
      reclassifyAllTransactions();
    }

    function removeRuleKeyword(ruleId, kw) {
      rules = rules.map(r => {
        if (r.id !== ruleId) return r;
        return { ...r, keywords: r.keywords.filter(k => k !== kw) };
      });
      reclassifyAllTransactions();
    }

    function reclassifyAllTransactions() {
      transactions = transactions.map(t => {
        if (t.manualOverride) return t;
        const ev = evaluateTx(t.description, t.trcd || '', t.trcdnm || '', t.debit, t.credit, rules);
        return {
          ...t,
          category: ev.category,
          isUnclear: ev.isUnclear,
          unclearReason: ev.unclearReason,
          suggestion: ev.suggestion
        };
      });
      saveState();
      renderAll();
      showToast('Đã cập nhật và tự động gán lại #Tag cho toàn bộ giao dịch sao kê.');
    }

    // FILE LOADER (CSV & EXCEL MULTI-SHEET 2011-2025)
    function triggerFileSelect(append) {
      appendUploadMode = Boolean(append);
      document.getElementById('mobile-file-input').click();
    }

    function parseIpcasDateStr(raw) {
      const s = String(raw || '').trim();
      if (/^\\d{8}$/.test(s)) {
        const y = Number(s.slice(0, 4));
        const m = Number(s.slice(4, 6));
        const d = Number(s.slice(6, 8));
        return {
          date: y + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0'),
          displayDate: String(d).padStart(2, '0') + '/' + String(m).padStart(2, '0') + '/' + y,
          year: y,
          month: m
        };
      }
      const m1 = s.match(/^(\\d{1,2})[\\/\\-](\\d{1,2})[\\/\\-](\\d{4})/);
      if (m1) {
        const d = Number(m1[1]), m = Number(m1[2]), y = Number(m1[3]);
        return {
          date: y + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0'),
          displayDate: String(d).padStart(2, '0') + '/' + String(m).padStart(2, '0') + '/' + y,
          year: y,
          month: m
        };
      }
      const m2 = s.match(/^(\\d{4})[\\/\\-](\\d{1,2})[\\/\\-](\\d{1,2})/);
      if (m2) {
        const y = Number(m2[1]), m = Number(m2[2]), d = Number(m2[3]);
        return {
          date: y + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0'),
          displayDate: String(d).padStart(2, '0') + '/' + String(m).padStart(2, '0') + '/' + y,
          year: y,
          month: m
        };
      }
      return null;
    }

    function parseNum(v) {
      if (typeof v === 'number') return v;
      const cleaned = String(v || '').replace(/[^0-9.-]/g, '');
      const n = Number(cleaned);
      return Number.isFinite(n) ? n : 0;
    }

    function extractRowsFrom2DArray(rows, sheetName) {
      if (!rows || rows.length < 2) return [];
      let headerIdx = -1;
      let colMap = {};

      for (let i = 0; i < Math.min(rows.length, 25); i++) {
        const r = (rows[i] || []).map(c => String(c || '').trim().toLowerCase());
        if (r.includes('trdt') && (r.includes('rem') || r.includes('acctccyamt'))) {
          headerIdx = i;
          r.forEach((col, idx) => { colMap[col] = idx; });
          break;
        }
      }

      if (headerIdx === -1) return [];
      const out = [];
      for (let i = headerIdx + 1; i < rows.length; i++) {
        const r = rows[i];
        if (!r || r.length === 0) continue;
        const trdtRaw = r[colMap['trdt']];
        const parsedDate = parseIpcasDateStr(trdtRaw);
        if (!parsedDate) continue;

        const trcd = String(r[colMap['trcd']] || '').trim();
        const trcdnm = String(r[colMap['trcdnm']] || '').trim();
        const rem = String(r[colMap['rem']] || trcdnm || 'Giao dịch sao kê').trim();
        const amt = parseNum(r[colMap['acctccyamt']] !== undefined ? r[colMap['acctccyamt']] : r[colMap['trccyamt']]);
        const aftrbal = parseNum(r[colMap['aftrbal']]);
        const bftrbal = parseNum(r[colMap['bftrbal']]);
        const refNo = String(r[colMap['tomgntno']] || '').trim();
        const trtmRaw = String(r[colMap['trtm']] || '').trim().padStart(6, '0');
        const trTime = trtmRaw.length === 6 ? (trtmRaw.slice(0,2)+':'+trtmRaw.slice(2,4)+':'+trtmRaw.slice(4,6)) : '';

        let credit = 0, debit = 0;
        if (aftrbal > bftrbal) {
          credit = Math.abs(amt);
        } else if (aftrbal < bftrbal) {
          debit = Math.abs(amt);
        } else if (/deposit|credit|thu|lương/i.test(trcdnm)) {
          credit = Math.abs(amt);
        } else {
          debit = Math.abs(amt);
        }

        const ev = evaluateTx(rem, trcd, trcdnm, debit, credit, rules);
        out.push({
          id: sheetName + '-' + i + '-' + parsedDate.date + '-' + Math.random().toString(36).slice(2,6),
          date: parsedDate.date,
          displayDate: parsedDate.displayDate,
          year: parsedDate.year,
          month: parsedDate.month,
          trTime,
          trcd,
          trcdnm,
          refNo,
          description: rem,
          debit,
          credit,
          beforeBalance: bftrbal,
          balance: aftrbal,
          sheetName,
          category: ev.category,
          isUnclear: ev.isUnclear,
          unclearReason: ev.unclearReason,
          suggestion: ev.suggestion
        });
      }
      return out;
    }

    function parseCsvTextTo2D(text) {
      const lines = text.replace(/\\r\\n/g, '\\n').replace(/\\r/g, '\\n').split('\\n');
      return lines.map(line => {
        const res = [];
        let cur = '', inQuotes = false;
        for (let i = 0; i < line.length; i++) {
          const ch = line[i];
          if (ch === '"') {
            inQuotes = !inQuotes;
          } else if (ch === ',' && !inQuotes) {
            res.push(cur);
            cur = '';
          } else {
            cur += ch;
          }
        }
        res.push(cur);
        return res;
      });
    }

    async function handleFilesSelected(event) {
      const files = event.target.files;
      if (!files || files.length === 0) return;
      let loadedTx = appendUploadMode ? [...transactions] : [];

      for (const file of files) {
        const lowerName = file.name.toLowerCase();
        if (lowerName.endsWith('.csv')) {
          const text = await file.text();
          const rows2d = parseCsvTextTo2D(text);
          const extracted = extractRowsFrom2DArray(rows2d, file.name);
          loadedTx.push(...extracted);
        } else if (window.XLSX) {
          const buf = await file.arrayBuffer();
          const wb = window.XLSX.read(buf, { type: 'array' });
          wb.SheetNames.forEach(sName => {
            const sheet = wb.Sheets[sName];
            const rows2d = window.XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
            const extracted = extractRowsFrom2DArray(rows2d, sName);
            loadedTx.push(...extracted);
          });
        } else {
          showToast('Để đọc file Excel .xlsx trực tiếp trên di động, thiết bị cần có kết nối mạng hoặc dùng file .csv.');
        }
      }

      event.target.value = '';
      if (loadedTx.length > 0) {
        transactions = loadedTx;
        const years = Array.from(new Set(transactions.map(t => t.year))).sort((a, b) => a - b);
        metadata = {
          ...metadata,
          statementPeriod: years.length > 1 ? ('Năm ' + years[0] + ' - ' + years[years.length - 1]) : ('Năm ' + (years[0] || '')),
          totalSheets: years.length
        };
        selectedYear = 'ALL';
        selectedMonth = 'ALL';
        selectedCategory = 'ALL';
        aiTagFilter = false;
        saveState();
        renderAll();
        showToast('Đã nạp thành công ' + transactions.length.toLocaleString('vi-VN') + ' giao dịch (' + metadata.statementPeriod + ').');
      } else {
        showToast('Không tìm thấy dòng giao dịch hợp lệ trong file. Hãy kiểm tra lại định dạng cột trdt / rem / acctccyamt.');
      }
    }

    // SECURITY & BIOMETRICS (WebAuthn + fixed PBKDF2-SHA256 master password verifier)
    function lockScreenNow() {
      const errEl = document.getElementById('lock-error');
      errEl.classList.add('hidden');
      document.getElementById('lock-pin-input').value = '';
      document.getElementById('lock-overlay').classList.remove('hidden');
    }

    async function registerDeviceBiometrics(mode) {
      const msgEl = document.getElementById('sec-status-msg');
      msgEl.classList.add('hidden');
      const authMode = mode || 'platform';
      const devLabel = authMode === 'any' ? 'Passkey đa thiết bị (iPhone / iPad / QR)' : detectDeviceName();
      const host = window.location.hostname || '';
      try {
        if (!window.PublicKeyCredential || !navigator.credentials) {
          msgEl.textContent = 'Trình duyệt hiện tại không hỗ trợ gọi WebAuthn trực tiếp. Bạn có thể mở khóa trực tiếp bằng mật khẩu.';
          msgEl.classList.remove('hidden');
          return;
        }
        const challenge = new Uint8Array(32);
        crypto.getRandomValues(challenge);
        const userId = new Uint8Array(16);
        crypto.getRandomValues(userId);
        const authSelection = authMode === 'platform'
          ? { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'required', requireResidentKey: true }
          : { userVerification: 'required', residentKey: 'required', requireResidentKey: true };
        const cred = await navigator.credentials.create({
          publicKey: {
            challenge,
            rp: { name: 'SAO KÊ', id: host || undefined },
            user: { id: userId, name: 'saoke-' + (host || 'mobile'), displayName: 'SAO KÊ (' + (host || 'Tài khoản') + ')' },
            pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
            authenticatorSelection: authSelection,
            timeout: 90000
          }
        });
        if (cred) {
          securityConfig.enabled = true;
          securityConfig.registeredRpId = host || undefined;
          securityConfig.registeredDeviceLabel = devLabel;
          securityConfig.updatedAt = new Date().toLocaleString('vi-VN');
          saveState();
          renderSecurityPanel();
          showToast('Đã lưu Passkey thành công cho "' + (host || 'thiết bị này') + '" (' + devLabel + ').');
        }
      } catch (e) {
        msgEl.textContent = 'Trình duyệt hiện tại chặn hộp thoại Passkey trong khung nhúng hoặc đường dẫn cục bộ. Bạn vẫn có thể mở khóa bằng mật khẩu.';
        msgEl.classList.remove('hidden');
      }
    }

    async function unlockWithBiometrics() {
      const errEl = document.getElementById('lock-error');
      errEl.classList.add('hidden');
      const host = window.location.hostname || '';
      try {
        if (!window.PublicKeyCredential || !navigator.credentials) {
          throw new Error('WebAuthn unavailable');
        }
        const challenge = new Uint8Array(32);
        crypto.getRandomValues(challenge);
        const assertion = await navigator.credentials.get({
          publicKey: { challenge, rpId: host || undefined, userVerification: 'required', timeout: 90000 }
        });
        if (assertion) {
          failedPinAttempts = 0;
          pinLockoutUntil = 0;
          document.getElementById('lock-overlay').classList.add('hidden');
          showToast('Đã xác thực sinh trắc học thành công.');
        }
      } catch (e) {
        errEl.textContent = 'Chưa tìm thấy Passkey đã lưu cho "' + (host || 'trang này') + '" trên thiết bị vừa chọn. Hãy nhập mật khẩu bên dưới để mở khóa hoặc kiểm tra lại Passkey.';
        errEl.classList.remove('hidden');
      }
    }

    async function unlockWithPin() {
      const errEl = document.getElementById('lock-error');
      const submitBtn = document.getElementById('lock-submit-btn');
      const now = Date.now();
      if (pinLockoutUntil > now) {
        const waitSec = Math.ceil((pinLockoutUntil - now) / 1000);
        errEl.textContent = 'Nhập sai quá nhiều lần. Vui lòng thử lại sau ' + waitSec + ' giây.';
        errEl.classList.remove('hidden');
        return;
      }

      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = 'Đang kiểm tra...';
      }
      const val = (document.getElementById('lock-pin-input').value || '').trim();
      const ok = await verifyMasterPasswordPBKDF2(val);
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Mở khóa';
      }
      if (ok) {
        failedPinAttempts = 0;
        pinLockoutUntil = 0;
        document.getElementById('lock-pin-input').value = '';
        errEl.classList.add('hidden');
        document.getElementById('lock-overlay').classList.add('hidden');
      } else {
        failedPinAttempts += 1;
        if (failedPinAttempts >= 5) {
          pinLockoutUntil = Date.now() + 30000;
          failedPinAttempts = 0;
          errEl.textContent = 'Đã nhập sai 5 lần liên tiếp. Tạm khóa thử mật khẩu trong 30 giây.';
        } else {
          errEl.textContent = 'Mật khẩu không chính xác (' + failedPinAttempts + '/5 lần thử).';
        }
        errEl.classList.remove('hidden');
      }
    }

    function renderSecurityPanel() {
      const devLabel = securityConfig.registeredDeviceLabel || detectDeviceName();
      const titleEl = document.getElementById('sec-device-title');
      if (titleEl) titleEl.textContent = 'Đăng ký ' + devLabel;
      const statusEl = document.getElementById('sec-bio-status');
      if (statusEl) statusEl.textContent = securityConfig.registeredDeviceLabel ? 'Đã liên kết thiết bị' : 'Chưa đăng ký khóa';
    }

    // SELF-EXPORT UPDATED HTML
    function exportSelfUpdatedHtml() {
      const sanitizedSec = {
        enabled: true,
        credentialId: securityConfig && securityConfig.credentialId,
        registeredRpId: securityConfig && securityConfig.registeredRpId,
        registeredDeviceLabel: securityConfig && securityConfig.registeredDeviceLabel,
        updatedAt: securityConfig && securityConfig.updatedAt
      };
      const updatedPayload = JSON.stringify({
        metadata,
        rules,
        transactions,
        securityConfig: sanitizedSec,
        exportedAt: new Date().toLocaleString('vi-VN')
      }).replace(/<\\//g, '<\\\\/');

      const currentDoc = document.documentElement.outerHTML;
      const replaced = currentDoc.replace(
        /<script id="ipcas-offline-payload" type="application\\/json">[\\s\\S]*?<\\/script>/,
        '<script id="ipcas-offline-payload" type="application/json">' + updatedPayload + '<\\/script>'
      );
      const blob = new Blob(['<!DOCTYPE html>\\n' + replaced], { type: 'text/html;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'SAO_KE_DI_DONG.html';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    }

    // MAIN RENDER PIPELINE
    function renderAll() {
      const years = Array.from(new Set(transactions.map(t => t.year))).sort((a, b) => b - a);
      const months = Array.from(new Set(
        transactions.filter(t => selectedYear === 'ALL' || Number(t.year) === Number(selectedYear)).map(t => t.month)
      )).sort((a, b) => a - b);

      // Render Year strip
      let yearHtml = '<span style="font-size:12px;font-weight:700;color:var(--muted);margin-right:4px;">Năm:</span>';
      yearHtml += '<button class="chip-btn ' + (selectedYear === 'ALL' ? 'active' : '') + '" onclick="setYear(\\'ALL\\')">Tất cả (' + years.length + ' năm)</button>';
      years.forEach(y => {
        yearHtml += '<button class="chip-btn mono ' + (String(selectedYear) === String(y) ? 'active' : '') + '" onclick="setYear(' + y + ')">' + y + '</button>';
      });
      document.getElementById('year-strip').innerHTML = yearHtml;

      // Render Month strip below Year strip
      const monthStrip = document.getElementById('month-strip');
      if (months.length > 1) {
        let monthHtml = '<span style="font-size:12px;font-weight:700;color:var(--muted);margin-right:4px;">Tháng:</span>';
        monthHtml += '<button class="chip-btn ' + (selectedMonth === 'ALL' ? 'active-dark' : '') + '" onclick="setMonth(\\'ALL\\')">Cả năm</button>';
        months.forEach(m => {
          monthHtml += '<button class="chip-btn mono ' + (String(selectedMonth) === String(m) ? 'active-dark' : '') + '" onclick="setMonth(' + m + ')">T' + String(m).padStart(2, '0') + '</button>';
        });
        monthStrip.innerHTML = monthHtml;
        monthStrip.classList.remove('hidden');
      } else {
        monthStrip.innerHTML = '';
        monthStrip.classList.add('hidden');
      }

      const allCats = getAllCategories();

      // Update Bộ lọc AI toggle state
      const aiBtn = document.getElementById('ai-filter-toggle-btn');
      if (aiBtn) aiBtn.classList.toggle('active', aiTagFilter);

      // Render #Tag strip
      let tagHtml = '<span style="font-size:12px;font-weight:700;color:var(--muted);margin-right:4px;">#Tag:</span>';
      tagHtml += '<button class="chip-btn ' + (selectedCategory === 'ALL' ? 'active-dark' : '') + '" onclick="setCategory(\\'ALL\\')">Tất cả (' + transactions.length + ')</button>';
      tagHtml += '<button class="chip-btn ' + (selectedCategory === 'TOTAL_INCOME' ? 'active-dark' : '') + '" onclick="setCategory(\\'TOTAL_INCOME\\')">Tổng thu nhập</button>';
      allCats.forEach(cat => {
        tagHtml += '<button class="chip-btn ' + (selectedCategory === cat ? 'active-dark' : '') + '" onclick="setCategory(\\'' + escapeHtml(cat) + '\\')">' + escapeHtml(cat) + '</button>';
      });
      document.getElementById('tag-filter-strip').innerHTML = tagHtml;

      // Compute AI matches if AI Filter is enabled
      const aiMatchMap = new Map();
      if (aiTagFilter) {
        if (selectedCategory !== 'ALL') {
          transactions.forEach(t => {
            const res = evaluateAiTagMatch(t, selectedCategory, rules);
            if (res.matched) aiMatchMap.set(t.id, res);
          });
        } else {
          const candidateRules = rules.filter(r => r.category !== 'Khác' && r.category !== 'Chuyển khoản & Thanh toán');
          transactions.forEach(t => {
            for (const r of candidateRules) {
              const res = evaluateAiTagMatch(t, r.category, rules);
              if (res.matched) {
                aiMatchMap.set(t.id, { ...res, reason: res.isDirectCategory ? undefined : res.reason });
                break;
              }
            }
          });
        }
      }

      // Filter transactions
      const q = (document.getElementById('global-search').value || '').toLowerCase().trim();
      const filtered = transactions.filter(t => {
        if (selectedYear !== 'ALL' && Number(t.year) !== Number(selectedYear)) return false;
        if (selectedMonth !== 'ALL' && Number(t.month) !== Number(selectedMonth)) return false;
        if (aiTagFilter) {
          if (!aiMatchMap.has(t.id)) return false;
        } else if (selectedCategory === 'TOTAL_INCOME') {
          if (!INCOME_CATEGORIES.includes(t.category)) return false;
        } else if (selectedCategory !== 'ALL' && t.category !== selectedCategory) {
          return false;
        }
        if (directionFilter === 'IN' && t.credit <= 0) return false;
        if (directionFilter === 'OUT' && t.debit <= 0) return false;
        if (q) {
          const hay = (t.description + ' ' + t.displayDate + ' ' + (t.refNo || '') + ' ' + (t.trcd || '') + ' ' + (t.trcdnm || '') + ' ' + t.category + ' ' + t.credit + ' ' + t.debit).toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });

      // Render AI filter info/action banner
      const extraAiIds = (aiTagFilter && selectedCategory !== 'ALL' && selectedCategory !== 'TOTAL_INCOME')
        ? filtered.filter(t => { const info = aiMatchMap.get(t.id); return info && !info.isDirectCategory; }).map(t => t.id)
        : [];
      const aiBannerEl = document.getElementById('ai-filter-banner');
      if (aiBannerEl) {
        if (aiTagFilter) {
          const labelDesc = selectedCategory === 'ALL'
            ? 'đang quét các giao dịch có nội dung ngữ nghĩa/viết tắt khớp với bộ #Tag hiện có'
            : (selectedCategory === 'TOTAL_INCOME'
              ? 'đang lọc các khoản thuộc nhóm Tổng thu nhập (bao gồm gợi ý AI)'
              : 'đang mở rộng tìm các giao dịch phù hợp với #Tag "' + escapeHtml(selectedCategory) + '"');
          let applyBtnHtml = '';
          if (extraAiIds.length > 0) {
            const idsJson = JSON.stringify(extraAiIds).replace(/"/g, '&quot;');
            applyBtnHtml = '<button type="button" class="btn btn-primary" style="min-height:30px;padding:4px 10px;font-size:11px;" onclick="applyAiTagMatches(' + idsJson + ')">Gán #' + escapeHtml(selectedCategory) + ' cho ' + extraAiIds.length + ' dòng AI gợi ý</button>';
          }
          aiBannerEl.innerHTML = '<div><strong>Bộ lọc AI đang bật:</strong> ' + labelDesc + '.</div>' + applyBtnHtml;
          aiBannerEl.classList.remove('hidden');
        } else {
          aiBannerEl.innerHTML = '';
          aiBannerEl.classList.add('hidden');
        }
      }

      // Chronological sort for accurate balances & KPIs
      const chrono = [...filtered].sort((a, b) => (a.date > b.date ? 1 : a.date < b.date ? -1 : 0));
      let totalCredit = 0, totalDebit = 0;
      let salaryTotal = 0, salaryCount = 0;
      let bonusTotal = 0, bonusCount = 0;
      let mealTotal = 0, mealCount = 0;
      let otTotal = 0, otCount = 0;
      let feeTotal = 0, feeCount = 0;
      let overdraftTotal = 0, interestTotal = 0;

      chrono.forEach(t => {
        totalCredit += t.credit;
        totalDebit += t.debit;
        if (t.category === 'Lương') { salaryTotal += t.credit; salaryCount++; }
        else if (t.category === 'Thưởng & Phụ cấp') { bonusTotal += t.credit; bonusCount++; }
        else if (t.category === 'Ăn ca') { mealTotal += t.credit; mealCount++; }
        else if (t.category === 'Ngoài giờ') { otTotal += t.credit; otCount++; }
        else if (t.category === 'Phí dịch vụ') { feeTotal += t.debit; feeCount++; }
        else if (t.category === 'Lãi thấu chi') { overdraftTotal += t.debit; feeCount++; }
        else if (t.category === 'Lãi tiền gửi') { interestTotal += t.credit; }
      });

      const totalIncome = salaryTotal + bonusTotal + mealTotal + otTotal;
      const totalIncomeCount = salaryCount + bonusCount + mealCount + otCount;
      const openingBalance = chrono.length > 0 ? chrono[0].beforeBalance : 0;
      const openingDate = chrono.length > 0 ? chrono[0].displayDate : '—';
      const closingBalance = chrono.length > 0 ? chrono[chrono.length - 1].balance : 0;
      const closingDate = chrono.length > 0 ? chrono[chrono.length - 1].displayDate : '—';

      const impliedOutflow = Math.max(totalDebit, openingBalance + totalCredit - closingBalance);
      const totalSpending = (selectedCategory === 'ALL' && !aiTagFilter && !q && directionFilter === 'ALL') ? impliedOutflow : totalDebit;

      // Update 4 Primary KPIs
      document.getElementById('kpi-income').textContent = '+' + fmtVND(totalIncome);
      document.getElementById('kpi-income-sub').textContent = totalIncomeCount + ' khoản thu nhập · Lãi TG: +' + fmtVND(interestTotal);
      document.getElementById('kpi-spending').textContent = '-' + fmtVND(totalSpending);
      document.getElementById('kpi-spending-sub').textContent = 'Phí DV: -' + fmtVND(feeTotal) + ' · Lãi TC: -' + fmtVND(overdraftTotal);
      document.getElementById('kpi-opening').textContent = fmtVND(openingBalance);
      document.getElementById('kpi-opening-sub').textContent = 'Số dư trước GD đầu kỳ (' + openingDate + ')';
      document.getElementById('kpi-closing').textContent = fmtVND(closingBalance);
      document.getElementById('kpi-closing-sub').textContent = 'Số dư sau GD cuối kỳ (' + closingDate + ')';

      // Update 4 Secondary KPIs
      document.getElementById('sub-salary').textContent = '+' + fmtVND(salaryTotal);
      document.getElementById('sub-salary-cnt').textContent = salaryCount + ' giao dịch';
      document.getElementById('sub-bonus').textContent = '+' + fmtVND(bonusTotal);
      document.getElementById('sub-bonus-cnt').textContent = bonusCount + ' giao dịch';
      document.getElementById('sub-meal-ot').textContent = '+' + fmtVND(mealTotal + otTotal);
      document.getElementById('sub-meal-ot-cnt').textContent = 'Ăn ca: +' + fmtVND(mealTotal) + ' · NG: +' + fmtVND(otTotal);
      document.getElementById('sub-fee').textContent = '-' + fmtVND(feeTotal + overdraftTotal);
      document.getElementById('sub-fee-cnt').textContent = feeCount + ' giao dịch';

      document.getElementById('period-view-detail-link').textContent =
        'Xem chi tiết (' + filtered.length + ') →';

      // Period Matrix Table
      const isSingleYear = years.length === 1 || selectedYear !== 'ALL';
      const chronoAll = [...transactions].sort((a, b) => (a.date > b.date ? 1 : a.date < b.date ? -1 : 0));
      const periodMap = new Map();

      chronoAll.forEach(t => {
        if (selectedYear !== 'ALL' && Number(t.year) !== Number(selectedYear)) return;
        const key = isSingleYear ? (t.year + '-' + String(t.month).padStart(2, '0')) : String(t.year);
        const label = isSingleYear ? ('Tháng ' + String(t.month).padStart(2, '0') + '/' + t.year) : ('Năm ' + t.year);
        const sortOrder = isSingleYear ? (t.year * 100 + t.month) : t.year;
        const cur = periodMap.get(key) || {
          key, label, sortOrder, year: t.year, month: isSingleYear ? t.month : null,
          openBal: t.beforeBalance, closeBal: t.balance,
          income: 0, salary: 0, bonus: 0, mealOt: 0, totalIn: 0, totalOut: 0, spending: 0
        };
        cur.totalIn += t.credit;
        cur.totalOut += t.debit;
        cur.closeBal = t.balance;
        if (t.category === 'Lương') { cur.salary += t.credit; cur.income += t.credit; }
        if (t.category === 'Thưởng & Phụ cấp') { cur.bonus += t.credit; cur.income += t.credit; }
        if (t.category === 'Ăn ca' || t.category === 'Ngoài giờ') { cur.mealOt += t.credit; cur.income += t.credit; }
        cur.spending = Math.max(cur.totalOut, cur.openBal + cur.totalIn - cur.closeBal);
        periodMap.set(key, cur);
      });

      const periodRows = Array.from(periodMap.values()).sort((a, b) => a.sortOrder - b.sortOrder);
      document.getElementById('period-matrix-tbody').innerHTML = periodRows.map(r => {
        const clickHandler = r.month
          ? ('setMonth(' + r.month + ');switchSection(\\'ledger\\')')
          : ('setYear(' + r.year + ');switchSection(\\'ledger\\')');
        return '<tr class="clickable-row" onclick="' + clickHandler + '">' +
          '<td class="mono" style="font-weight:700;">' + escapeHtml(r.label) + '</td>' +
          '<td class="mono text-right">' + fmtVND(r.openBal) + '</td>' +
          '<td class="mono text-right text-green" style="font-weight:700;">' + (r.income > 0 ? ('+' + fmtVND(r.income)) : '—') + '</td>' +
          '<td class="mono text-right text-green">' + (r.salary > 0 ? ('+' + fmtVND(r.salary)) : '—') + '</td>' +
          '<td class="mono text-right text-gold">' + (r.bonus > 0 ? ('+' + fmtVND(r.bonus)) : '—') + '</td>' +
          '<td class="mono text-right text-gold">' + (r.mealOt > 0 ? ('+' + fmtVND(r.mealOt)) : '—') + '</td>' +
          '<td class="mono text-right text-crimson" style="font-weight:600;">' + (r.spending > 0 ? ('-' + fmtVND(r.spending)) : '—') + '</td>' +
          '<td class="mono text-right" style="font-weight:700;">' + fmtVND(r.closeBal) + '</td>' +
        '</tr>';
      }).join('');

      // Overview #Tag Summary (includes Tổng thu nhập at top + pinned Đoàn phí, Ủng hộ & custom tags)
      const tagMap = new Map();
      allCats.forEach(c => tagMap.set(c, { category: c, count: 0, credit: 0, debit: 0 }));
      filtered.forEach(t => {
        const item = tagMap.get(t.category) || { category: t.category, count: 0, credit: 0, debit: 0 };
        item.count++;
        item.credit += t.credit;
        item.debit += t.debit;
        tagMap.set(t.category, item);
      });
      const pinnedCats = new Set(['Đoàn phí', 'Ủng hộ', ...rules.filter(r => r.isCustom).map(r => r.category)]);
      const activeTags = Array.from(tagMap.values()).filter(x => x.count > 0 || pinnedCats.has(x.category));

      const totalIncomeSummaryHtml =
        '<div style="display:flex;align-items:center;justify-content:space-between;cursor:pointer;background:rgba(30,107,56,0.06);border-radius:10px;padding:10px 10px;margin-bottom:4px;" onclick="quickFilterTag(\\'TOTAL_INCOME\\')">' +
          '<div>' +
            '<div style="font-weight:700;font-size:14px;color:var(--green);">Tổng thu nhập</div>' +
            '<div style="font-size:12px;color:var(--muted);"><span class="mono">' + totalIncomeCount + ' giao dịch</span> · Lương, thưởng, ăn ca, ngoài giờ</div>' +
          '</div>' +
          '<div class="mono text-green" style="font-weight:700;font-size:14px;">+' + fmtVND(totalIncome) + '</div>' +
        '</div>';

      document.getElementById('overview-tag-list').innerHTML = totalIncomeSummaryHtml + activeTags.map(item => {
        const ruleForCat = rules.find(r => r.category === item.category);
        const isOutRule = ruleForCat && ruleForCat.direction === 'OUT';
        const isPos = item.count === 0 ? !isOutRule : (item.credit >= item.debit);
        const val = isPos ? item.credit : item.debit;
        const valStr = val === 0 ? '0 ₫' : ((isPos ? '+' : '-') + fmtVND(val));
        const valCls = val === 0 ? '' : (isPos ? 'text-green' : 'text-crimson');
        return '<div style="display:flex;align-items:center;justify-content:space-between;cursor:pointer;" onclick="quickFilterTag(\\'' + escapeHtml(item.category) + '\\')">' +
          '<div>' +
            '<div style="font-weight:600;font-size:14px;">' + escapeHtml(item.category) + '</div>' +
            '<div style="font-size:12px;color:var(--muted);"><span class="mono">' + item.count + ' giao dịch</span> · Bấm để lọc</div>' +
          '</div>' +
          '<div class="mono ' + valCls + '" style="font-weight:700;font-size:14px;">' + valStr + '</div>' +
        '</div>';
      }).join('');

      // Overview Transactions Preview
      document.getElementById('overview-tx-header').textContent = 'Danh sách giao dịch đã phân tích (' + filtered.length + ')';
      document.getElementById('overview-tx-preview').innerHTML = filtered.slice(0, 200).map(tx => {
        const isCredit = tx.credit > 0;
        return '<div style="display:flex;align-items:flex-start;justify-content:space-between;gap:12px;">' +
          '<div>' +
            '<div style="font-weight:600;font-size:14px;">' + escapeHtml(tx.description) + '</div>' +
            '<div style="font-size:12px;color:var(--muted);margin-top:3px;">' +
              '<span class="mono">' + tx.displayDate + '</span>' +
              (tx.trTime ? (' · <span class="mono">' + tx.trTime + '</span>') : '') +
              ' · <strong style="color:var(--bordeaux);">' + escapeHtml(tx.category) + '</strong> · ' +
              '<span class="mono">' + escapeHtml(tx.trcd || '') + '</span>' +
            '</div>' +
          '</div>' +
          '<div style="text-align:right;flex-shrink:0;">' +
            '<div class="mono ' + (isCredit ? 'text-green' : 'text-crimson') + '" style="font-weight:700;font-size:14px;">' +
              (isCredit ? ('+' + fmtVND(tx.credit)) : ('-' + fmtVND(tx.debit))) +
            '</div>' +
            '<div class="mono" style="font-size:11.5px;color:var(--muted);">Số dư: ' + fmtVND(tx.balance) + '</div>' +
          '</div>' +
        '</div>';
      }).join('');

      // Section 2: Ledger Table totals under headers + interactive #Tag select (without Mã giao dịch column)
      document.getElementById('ledger-title').textContent = 'Chi tiết giao dịch sao kê (' + filtered.length.toLocaleString('vi-VN') + ' dòng)';
      const totOutEl = document.getElementById('ledger-total-out');
      if (totOutEl) totOutEl.textContent = totalDebit > 0 ? ('-' + fmtVND(totalDebit)) : '0 ₫';
      const totInEl = document.getElementById('ledger-total-in');
      if (totInEl) totInEl.textContent = totalCredit > 0 ? ('+' + fmtVND(totalCredit)) : '0 ₫';

      document.getElementById('ledger-tbody').innerHTML = filtered.slice(0, 600).map(tx => {
        const aiInfo = aiMatchMap.get(tx.id);
        const optionsHtml = allCats.map(c =>
          '<option value="' + escapeHtml(c) + '" ' + (tx.category === c ? 'selected' : '') + '>' + escapeHtml(c) + '</option>'
        ).join('');
        const aiReasonHtml = (aiInfo && !aiInfo.isDirectCategory && aiInfo.reason)
          ? '<div class="ai-reason">✨ ' + escapeHtml(aiInfo.reason) + '</div>'
          : '';
        return '<tr>' +
          '<td class="mono">' + tx.displayDate + (tx.trTime ? ('<div style="font-size:11px;color:var(--muted);">' + tx.trTime + '</div>') : '') + '</td>' +
          '<td style="white-space:normal;min-width:240px;max-width:440px;font-weight:500;">' +
            '<div>' + escapeHtml(tx.description) + '</div>' +
            aiReasonHtml +
          '</td>' +
          '<td><select class="tag-select" onchange="changeTxCategory(\\'' + tx.id + '\\', this.value)">' + optionsHtml + '</select></td>' +
          '<td class="mono text-right text-crimson">' + (tx.debit > 0 ? ('-' + fmtVND(tx.debit)) : '—') + '</td>' +
          '<td class="mono text-right text-green" style="font-weight:700;">' + (tx.credit > 0 ? ('+' + fmtVND(tx.credit)) : '—') + '</td>' +
          '<td class="mono text-right" style="color:var(--muted);">' + fmtVND(tx.beforeBalance) + '</td>' +
          '<td class="mono text-right" style="font-weight:700;">' + fmtVND(tx.balance) + '</td>' +
        '</tr>';
      }).join('');

      // Section 4: #Tag Rules Grid
      document.getElementById('rules-grid-container').innerHTML = rules.map(r => {
        const dirText = r.direction === 'IN' ? 'Tiền vào (+)' : r.direction === 'OUT' ? 'Tiền ra (-)' : 'Cả 2 chiều';
        const kwHtml = (r.keywords || []).map(kw =>
          '<span class="kw-badge mono" onclick="removeRuleKeyword(\\'' + r.id + '\\', \\'' + escapeHtml(kw) + '\\')" title="Bấm để xóa từ khóa này">' +
            escapeHtml(kw) + ' <strong style="opacity:0.65;">×</strong>' +
          '</span>'
        ).join('');
        const delBtnHtml = r.isCustom
          ? '<button type="button" class="btn" style="min-height:28px;padding:3px 8px;font-size:11px;color:var(--crimson);" onclick="deleteCustomTag(\\'' + r.id + '\\')">Xóa</button>'
          : '';
        return '<div class="card" style="display:flex;flex-direction:column;justify-content:space-between;gap:14px;">' +
          '<div>' +
            '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">' +
              '<div style="font-size:15.5px;font-weight:700;">#Tag: ' + escapeHtml(r.category) + '</div>' +
              '<div style="display:flex;align-items:center;gap:6px;">' +
                '<span class="mono" style="font-size:12px;color:var(--muted);">' + dirText + ' · Ưu tiên ' + r.priority + '</span>' +
                delBtnHtml +
              '</div>' +
            '</div>' +
            '<div style="font-size:12px;color:var(--muted);margin-top:4px;">' + escapeHtml(r.description || '') + '</div>' +
            '<div style="margin-top:12px;">' + kwHtml + '</div>' +
          '</div>' +
          '<div style="display:flex;flex-direction:column;gap:8px;padding-top:12px;border-top:1px solid var(--border);">' +
            '<div style="display:flex;gap:8px;">' +
              '<input type="text" id="kw-input-' + r.id + '" class="search-input no-icon" style="height:38px;font-size:12.5px;" placeholder="Thêm từ khóa cho \\"' + escapeHtml(r.category) + '\\"..." onkeydown="if(event.key===\\'Enter\\')addRuleKeyword(\\'' + r.id + '\\')" />' +
              '<button class="btn btn-dark" style="min-height:38px;padding:6px 13px;" onclick="addRuleKeyword(\\'' + r.id + '\\')">+ Thêm</button>' +
            '</div>' +
            '<button type="button" class="chip-btn" style="width:100%;justify-content:center;color:var(--bordeaux);background:var(--bordeaux-soft);" onclick="selectedCategory=\\'' + escapeHtml(r.category) + '\\';aiTagFilter=true;switchSection(\\'ledger\\');renderAll();">✨ Lọc AI các giao dịch phù hợp với #' + escapeHtml(r.category) + '</button>' +
          '</div>' +
        '</div>';
      }).join('');

      renderSecurityPanel();
    }

    // Boot application
    (function bootApp() {
      saveState();
      lockScreenNow();
      renderAll();
    })();
  </script>
</body>
</html>`;
}

export function triggerStandaloneHtmlDownload(
  transactions: TransactionRecord[],
  metadata: StatementSummaryMetadata,
  rules: TagRule[],
  securityConfig?: SecurityAuthConfig
): void {
  const htmlContent = buildStandaloneIphoneHtml(transactions, metadata, rules, securityConfig);
  const blob = new Blob([htmlContent], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.href = url;
  link.download = `SAO_KE_DI_DONG.html`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export function openStandaloneHtmlInNewTab(
  transactions: TransactionRecord[],
  metadata: StatementSummaryMetadata,
  rules: TagRule[],
  securityConfig?: SecurityAuthConfig
): void {
  const htmlContent = buildStandaloneIphoneHtml(transactions, metadata, rules, securityConfig);
  const blob = new Blob([htmlContent], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(linkCleanup(a, url));
}

function linkCleanup(el: HTMLAnchorElement, url: string): HTMLAnchorElement {
  setTimeout(() => URL.revokeObjectURL(url), 30000);
  return el;
}
