import fs from 'node:fs';

// Values the pages use inside a JS string or an HTML attribute must not
// contain a quote or an apostrophe: they are inserted without escaping.
export const translations = {
  tr: {
    // Document
    html_lang: 'tr',
    locale: 'tr-TR',
    og_locale: 'tr_TR',

    // Frame and navigation
    menu: 'Menü',
    home: 'Ana sayfa',
    logout: 'Çıkış yap',
    logs: 'Loglar',
    panel: 'Panel',
    best_viewed: 'En iyi 800x600 çözünürlükte görünür',
    change_theme: 'Temayı değiştir',
    tick_modem: 'Yanıtlar parça parça gelir, modem sesi dahil değildir',
    tick_model: 'Model değiştirmek için /model yazman yeter',
    tick_bookmark: 'Bu sayfayı sık kullanılanlara ekle, adresini unutursun',
    tick_phone: 'Evden arayan olursa bağlantı kopmaz, merak etme',
    credit: 'Bu site elle kodlandı, tablolar da gerçekten tablo.',

    // Common
    loading: 'Yükleniyor...',
    delete: 'Sil',
    edit: 'Düzenle',
    active: 'Aktif',
    inactive: 'Pasif',
    enable: 'Etkinleştir',
    disable: 'Devre dışı bırak',
    label: 'Etiket',
    status: 'Durum',
    requests: 'İstek',
    errors_col: 'Hata',
    last_used: 'Son kullanım',
    actions: 'İşlem',
    model: 'Model',
    unknown: 'Bilinmeyen',
    no_data: 'Henüz veri yok.',
    api_key: 'API anahtarı',
    access_key: 'Erişim anahtarı',

    // Index page
    meta_desc: 'NVIDIA NIM modellerine Anthropic Messages API ile erişim sağlayan yüksek performanslı proxy sunucu.',
    subtitle: 'NVIDIA NIM modellerini Anthropic Messages API ile kullan',
    access_title: 'Erişim anahtarı al',
    email_label: 'E-posta adresin',
    email_placeholder: 'ornek@mail.com',
    signup: 'Kod gönder',
    code_sent: 'E-postana gelen 6 haneli kod',
    verify: 'Kodu doğrula',
    token_created: 'Anahtarın hazır. Bir daha gösterilmez, şimdi kopyala.',
    copy: 'Anahtarı kopyala',
    copied: 'Kopyalandı',
    copy_failed: 'Kopyalanamadı. Anahtarı seçip elle kopyala.',
    reg_too_many: 'Bağlantından çok fazla istek geldi. Bir süre bekleyip tekrar dene.',
    reg_email_invalid: 'Bu e-posta adresi geçerli değil. Kontrol edip tekrar yaz.',
    reg_already_sent: 'Bu adrese az önce kod gönderildi. 5 dakika sonra tekrar dene.',
    reg_send_failed: 'E-posta gönderilemedi. Tekrar dene, olmazsa yöneticiyle iletişime geç.',
    reg_code_required: 'E-postana gelen 6 haneli kodu yaz.',
    reg_missing: 'Kodun süresi dolmuş. Sayfayı yenileyip yeni kod iste.',
    reg_attempts_exceeded: 'Deneme hakkın bitti. 5 dakika bekle, sonra sayfayı yenileyip yeni kod iste.',
    reg_code_invalid: 'Kod yanlış. Kalan deneme hakkın: {n}.',
    no_brevo: 'Erişim anahtarı almak için yöneticiyle iletişime geç.',
    config_header: 'Kurulum',
    config_single: 'Tek komutla kur:',
    config_start: 'Başlat:',
    config_add_model: 'Başka model ekle:',
    config_details: 'Komutların kaynağı:',
    config_manual: 'Elle kurulum',
    config_manual_hint: '<code>~/.claude/settings.json</code> dosyasına bunu ekle:',
    config_switch: 'Oturum içinde model değiştir:',
    your_key: '&lt;erişim anahtarın&gt;',
    benchmark_header: 'Yanıt süreleri',
    bench_short: 'Kısa istek (sn)',
    bench_long: 'Uzun istek (sn)',
    bench_first: 'İlk yanıt',
    bench_full: 'Tamamı',
    bench_method: 'Nasıl ölçülüyor?',
    bench_method_desc: 'Her modele iki streaming istek gönderilir. Kısa istek tek kelimelik yanıt ister (en fazla 100 token). Uzun istek Python ile binary search tree yazdırır (en fazla 2048 token). Süreler bu proxy üzerinden ölçülür.',
    no_bench: 'Henüz ölçüm yok.',
    models_header: 'Modeller',
    no_models: 'Model bulunamadı.',
    models_load_fail: 'Model listesi yüklenemedi. Sayfayı yenile.',
    stats_header: 'İstatistikler',
    stats_load_fail: 'Veriler yüklenemedi. Sayfayı yenile.',
    total_requests: 'Toplam istek',
    today: 'Bugün',
    active_users: 'Aktif kullanıcı',
    most_used: 'En çok kullanılanlar',
    promo_title: 'Kaynak kodu açık!',
    promo_text: 'İndir, kurcala, kendi sunucunda çalıştır. CD ile gelmiyor.',
    promo_button: 'Kaynak kodunu aç',
    error_occurred: 'Bir hata oluştu. Tekrar dene.',
    connection_error: 'Bağlantı kurulamadı. İnternetini kontrol edip tekrar dene.',

    // Admin page
    admin_title: 'Yönetim paneli',
    admin_meta: 'Anthronim yönetim paneli.',
    hourly_chart: 'Son 24 saatteki istekler',
    model_usage: 'Model kullanımı',
    api_keys: 'API anahtarları',
    access_keys: 'Erişim anahtarları',
    benchmark_models: 'Süresi ölçülen modeller',
    active_keys: 'Aktif API anahtarı',
    active_tokens: 'Aktif erişim anahtarı',
    error_rate: 'Hata oranı',
    generate: 'Rastgele üret',
    add_key: 'API anahtarı ekle',
    add_token: 'Erişim anahtarı ekle',
    add_model: 'Model ekle',
    no_api_keys: 'Henüz API anahtarı yok.',
    no_access_keys: 'Henüz erişim anahtarı yok.',
    no_bench_models: 'Henüz model yok.',
    new_label_prompt: 'Yeni etiket:',
    new_token_prompt: 'Yeni erişim anahtarı:',
    confirm_delete_key: 'Bu API anahtarı kalıcı olarak silinecek. Silinsin mi?',
    confirm_delete_token: 'Bu erişim anahtarı kalıcı olarak silinecek. Silinsin mi?',
    confirm_delete_bench: 'Bu modelin süresi artık ölçülmeyecek. Silinsin mi?',
    api_error: 'İşlem tamamlanamadı. Tekrar dene.',
    refresh_failed: 'Bazı veriler yüklenemedi. Sayfa 30 saniye içinde tekrar dener.',

    // Logs page
    logs_title: 'İstek logları',
    logs_meta: 'Anthronim istek logları.',
    errors_only: 'Sadece hatalar',
    all: 'Tümü',
    limit: 'Sayfa başına',
    date: 'Tarih',
    detail: 'Hata detayı',
    no_records: 'Kayıt bulunamadı.',
    logs_load_fail: 'Loglar yüklenemedi. Sayfa 30 saniye içinde tekrar dener.',
    previous: 'Önceki sayfa',
    next: 'Sonraki sayfa',
    records_suffix: 'kayıt',

    // Login page
    login_title: 'Yönetici girişi',
    username: 'Kullanıcı adı',
    password: 'Şifre',
    login_btn: 'Giriş yap',
    login_invalid: 'Kullanıcı adı veya şifre yanlış. Tekrar dene.',
    login_lockout: 'Çok fazla başarısız deneme oldu. Bir süre bekleyip tekrar dene.',

    // Email
    email_subject: 'Anthronim - Doğrulama Kodu',
    email_body: 'Doğrulama kodunuz: {{CODE}}\n\nBu kod 10 dakika geçerlidir.',
  },

  en: {
    // Document
    html_lang: 'en',
    locale: 'en-US',
    og_locale: 'en_US',

    // Frame and navigation
    menu: 'Menu',
    home: 'Home',
    logout: 'Log out',
    logs: 'Logs',
    panel: 'Panel',
    best_viewed: 'Best viewed at 800x600',
    change_theme: 'Change theme',
    tick_modem: 'Answers arrive piece by piece, modem sound not included',
    tick_model: 'Type /model to switch models',
    tick_bookmark: 'Bookmark this page before you forget the address',
    tick_phone: 'Incoming phone calls no longer cut your connection',
    credit: 'Coded by hand. The tables really are tables.',

    // Common
    loading: 'Loading...',
    delete: 'Delete',
    edit: 'Edit',
    active: 'Active',
    inactive: 'Inactive',
    enable: 'Enable',
    disable: 'Disable',
    label: 'Label',
    status: 'Status',
    requests: 'Requests',
    errors_col: 'Errors',
    last_used: 'Last used',
    actions: 'Actions',
    model: 'Model',
    unknown: 'Unknown',
    no_data: 'No data yet.',
    api_key: 'API key',
    access_key: 'Access key',

    // Index page
    meta_desc: 'High-performance proxy server providing access to NVIDIA NIM models via the Anthropic Messages API.',
    subtitle: 'Use NVIDIA NIM models through the Anthropic Messages API',
    access_title: 'Get an access key',
    email_label: 'Your email address',
    email_placeholder: 'example@mail.com',
    signup: 'Send code',
    code_sent: 'The 6-digit code from your email',
    verify: 'Verify code',
    token_created: 'Your key is ready. It is shown only once, so copy it now.',
    copy: 'Copy key',
    copied: 'Copied',
    copy_failed: 'Copying failed. Select the key and copy it by hand.',
    reg_too_many: 'Too many requests from your connection. Wait a while, then try again.',
    reg_email_invalid: 'This email address is not valid. Check it and try again.',
    reg_already_sent: 'A code was just sent to this address. Try again in 5 minutes.',
    reg_send_failed: 'The email was not sent. Try again, or contact the administrator.',
    reg_code_required: 'Enter the 6-digit code from your email.',
    reg_missing: 'The code has expired. Reload the page and request a new one.',
    reg_attempts_exceeded: 'No attempts left. Wait 5 minutes, then reload the page and request a new code.',
    reg_code_invalid: 'Wrong code. Attempts left: {n}.',
    no_brevo: 'Contact the administrator to get an access key.',
    config_header: 'Setup',
    config_single: 'Set up with one command:',
    config_start: 'Start:',
    config_add_model: 'Add another model:',
    config_details: 'Source of the commands:',
    config_manual: 'Manual setup',
    config_manual_hint: 'Add this to <code>~/.claude/settings.json</code>:',
    config_switch: 'Switch models within a session:',
    your_key: '&lt;your access key&gt;',
    benchmark_header: 'Response times',
    bench_short: 'Short request (s)',
    bench_long: 'Long request (s)',
    bench_first: 'First reply',
    bench_full: 'Full reply',
    bench_method: 'How is this measured?',
    bench_method_desc: 'Each model gets two streaming requests. The short one asks for a single word (100 tokens at most). The long one asks for a binary search tree in Python (2048 tokens at most). The times are measured through this proxy.',
    no_bench: 'No measurements yet.',
    models_header: 'Models',
    no_models: 'No models found.',
    models_load_fail: 'The model list did not load. Reload the page.',
    stats_header: 'Statistics',
    stats_load_fail: 'The data did not load. Reload the page.',
    total_requests: 'Total requests',
    today: 'Today',
    active_users: 'Active users',
    most_used: 'Most used models',
    promo_title: 'Open source!',
    promo_text: 'Download it, take it apart, run it on your own server. CD-ROM not included.',
    promo_button: 'Open the source code',
    error_occurred: 'Something went wrong. Try again.',
    connection_error: 'No connection. Check your internet and try again.',

    // Admin page
    admin_title: 'Admin panel',
    admin_meta: 'Anthronim administration panel.',
    hourly_chart: 'Requests in the last 24 hours',
    model_usage: 'Model usage',
    api_keys: 'API keys',
    access_keys: 'Access keys',
    benchmark_models: 'Timed models',
    active_keys: 'Active API keys',
    active_tokens: 'Active access keys',
    error_rate: 'Error rate',
    generate: 'Generate',
    add_key: 'Add API key',
    add_token: 'Add access key',
    add_model: 'Add model',
    no_api_keys: 'No API keys yet.',
    no_access_keys: 'No access keys yet.',
    no_bench_models: 'No models yet.',
    new_label_prompt: 'New label:',
    new_token_prompt: 'New access key:',
    confirm_delete_key: 'This API key will be deleted permanently. Delete it?',
    confirm_delete_token: 'This access key will be deleted permanently. Delete it?',
    confirm_delete_bench: 'This model will no longer be timed. Delete it?',
    api_error: 'The action failed. Try again.',
    refresh_failed: 'Some data did not load. The page tries again within 30 seconds.',

    // Logs page
    logs_title: 'Request logs',
    logs_meta: 'Anthronim request logs.',
    errors_only: 'Errors only',
    all: 'All',
    limit: 'Per page',
    date: 'Date',
    detail: 'Error detail',
    no_records: 'No records found.',
    logs_load_fail: 'The logs did not load. The page tries again within 30 seconds.',
    previous: 'Previous page',
    next: 'Next page',
    records_suffix: 'records',

    // Login page
    login_title: 'Admin login',
    username: 'Username',
    password: 'Password',
    login_btn: 'Log in',
    login_invalid: 'Wrong username or password. Try again.',
    login_lockout: 'Too many failed attempts. Wait a while, then try again.',

    // Email
    email_subject: 'Anthronim - Verification Code',
    email_body: 'Your verification code: {{CODE}}\n\nThis code is valid for 10 minutes.',
  },
};

// Markup every page shares. It may hold {{keys}} of the dictionary.
const TICKER_ITEMS = '<li>{{tick_modem}}</li><li>{{tick_model}}</li><li>{{tick_bookmark}}</li><li>{{tick_phone}}</li>';
const partials = {
  // The items stand twice, so the loop has no gap.
  ticker: `<div class="ticker on-blue"><div class="ticker-track"><ul>${TICKER_ITEMS}</ul><ul aria-hidden="true" inert>${TICKER_ITEMS}</ul></div></div>`,
  theme_button: `<button type="button" class="btn btn-icon" id="themeButton" aria-label="{{change_theme}}" title="{{change_theme}}"><svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8 2a6 6 0 0 1 0 12z" fill="currentColor"/></svg></button>`,
  // The page follows the device until the visitor chooses. The server keeps the
  // choice in an HttpOnly cookie and writes it into <html data-theme>.
  theme_script: `<script>
    (() => {
      const root = document.documentElement;
      const systemDark = matchMedia('(prefers-color-scheme: dark)');
      const paintBrowserBar = () => {
        document.querySelector('meta[name="theme-color"]').content = getComputedStyle(document.querySelector('.site-header')).backgroundColor;
      };
      document.getElementById('themeButton').addEventListener('click', () => {
        const isDark = root.dataset.theme ? root.dataset.theme === 'dark' : systemDark.matches;
        root.dataset.theme = isDark ? 'light' : 'dark';
        paintBrowserBar();
        fetch('/theme/' + root.dataset.theme, { method: 'POST', keepalive: true });
      });
      systemDark.addEventListener('change', paintBrowserBar);
      paintBrowserBar();
    })();
  </script>`,
};

// Values every page shares in both languages.
const shared = {
  theme_css: fs.readFileSync(new URL('theme.css', import.meta.url), 'utf8'),
  favicon: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' fill='%23FFCC00'/%3E%3Ctext x='16' y='26' text-anchor='middle' font-family='Georgia,serif' font-size='30' font-weight='700' fill='%230000CC'%3EA%3C/text%3E%3C/svg%3E",
};

export const THEMES = ['light', 'dark'];

function renderTemplate(html, lang, theme) {
  const dict = { ...shared, ...translations[lang], theme_attr: theme ? ` data-theme="${theme}"` : '' };
  return html
    .replace(/\{\{(\w+)\}\}/g, (tag, key) => partials[key] ?? tag)
    .replace(/\{\{(\w+)\}\}/g, (_, key) => dict[key] ?? key);
}

// Renders a page once for each language and theme. The theme is empty until the
// visitor chooses one. Read a page with pages[pageKey(req)].
export function renderPages(html) {
  const pages = {};
  for (const lang of Object.keys(translations)) {
    for (const theme of ['', ...THEMES]) pages[lang + theme] = renderTemplate(html, lang, theme);
  }
  return pages;
}

export function pageKey(req) {
  const theme = parseCookie(req, 'theme');
  return getLang(req) + (THEMES.includes(theme) ? theme : '');
}

export function parseCookie(req, name) {
  const header = req.headers.cookie || '';
  const match = header.split(';').map(c => c.trim()).find(c => c.startsWith(name + '='));
  return match ? match.slice(name.length + 1) : null;
}

export function getLang(req) {
  const chosen = parseCookie(req, 'lang');
  if (chosen === 'tr' || chosen === 'en') return chosen;
  const accept = req.headers['accept-language'] || '';
  if (accept.startsWith('tr')) return 'tr';
  return 'en';
}
