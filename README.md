# Anthronim

NVIDIA NIM'in OpenAI uyumlu uç noktasını Anthropic Messages API olarak sunan bir Node.js proxy'sidir. Claude Code ve Anthropic formatını konuşan diğer istemciler, herhangi bir kod değişikliği olmadan NVIDIA tarafında barındırılan açık kaynak modelleri (Minimax, GLM, Llama, DeepSeek, Qwen vb.) bu sunucu üzerinden çağırabilir.

Güncel sürüm ve sürüm geçmişi için [`CHANGELOG.md`](CHANGELOG.md) dosyasına bakın.

## Özellikler

- Node.js 20+, tek dış bağımlılık (`better-sqlite3`), framework yok.
- Çift kanallı akıl yürütme desteği: hem yerel `reasoning_content` delta'ları hem de satır içi `<think>...</think>` etiketleri Anthropic `thinking` bloklarına çevrilir.
- Araç kullanım döngüsü uçtan uca. `tool_use` ↔ `tool_calls` dönüşümü, akışta aşamalı `input_json_delta` olayları dahil tam olarak desteklenir.
- Anthropic `image` blokları OpenAI `image_url` data URL biçimine çevrilir.
- API anahtarı havuzu: birden fazla NVIDIA anahtarını yönetim panelinden ekleyin, round-robin ile dağıtın.
- Erişim anahtarı (token) yönetimi: DB'den veya ortam değişkeninden. SHA-256 hash + plaintext olarak saklanır, admin panelinde tam metin gösterilir.
- Yönetim paneli: anahtar/token CRUD, istek istatistikleri, saatlik grafik, upstream log görüntüleyici, model listesi (`/admin`).
- NVIDIA model kataloğu otomatik çekilir ve Anthropic formatında sunulur (`/v1/models`).
- Otomatik anahtar deaktivasyonu: NVIDIA 403 "Authorization failed" döndüğünde ölü anahtarlar havuzdan düşer.
- Brute-force koruması: yönetim panelinde IP bazlı kilitleme, üstel geri çekilme (exponential backoff).
- Public istatistik sayfası: toplam istek, günlük istek, aktif kullanıcı sayısı, saatlik grafik, en çok kullanılan modeller (`/stats`).
- Hata dönüşümü: NVIDIA context/token aşımı → Anthropic `invalid_request_error` (istemci context compression tetikler), multimodal desteklenmeyen model → açıklayıcı hata, model bulunamadı → `not_found`.
- Model benchmark sistemi: seçilen modellerin yanıt sürelerini (TTFB + toplam) saatlik olarak ölçer, sonuçları ana sayfada yayınlar. Admin panelden hangi modeller için aktif olacağı seçilir.
- SSE keepalive: 15 saniyede bir keepalive mesajı gönderir, reverse proxy idle timeout'ları engeller.
- Docker desteği: multi-stage build, SHA256 digest ile sabitlenmiş base image, HEALTHCHECK, dev/prod profilleri.

## Gereksinimler

- Node.js 20 veya üzeri.
- NVIDIA NIM API anahtarı (`build.nvidia.com` üzerinden) veya yönetim panelinden eklenmiş anahtarlar.

## Kurulum

### 1. Depoyu klonlayın

```bash
git clone https://github.com/kilimcininkoroglu/anthronim.git
cd anthronim
```

### 2. Bağımlılıkları kurun

```bash
npm install
```

### 3. Ortam değişkenlerini hazırlayın

```bash
cp .env.example .env
chmod 600 .env
```

`.env` dosyasını açın ve ihtiyacınıza göre doldurun:

```
# NVIDIA anahtarı (yönetim panelinden de eklenebilir)
# NVIDIA_API_KEY=nvapi-...

# Yönetim paneli (opsiyonel)
ADMIN_USER=admin
ADMIN_PASS=degistir-beni

PORT=8787
HOST=0.0.0.0
```

`.env` dosyasını `env.js` yükler; harici bir paket gerekmez. Aynı değişkenleri doğrudan shell ortamına `export` ederek de kullanabilirsiniz.

### 4. Sunucuyu başlatın

```bash
npm start        # node index.js
npm run dev      # node --watch index.js (geliştirme)
```

Başarılı açılışta:

```
Anthronim http://0.0.0.0:8787 adresinde dinliyor.
```

Hızlı sağlık kontrolü:

```bash
curl http://localhost:8787/health
# {"status":"ok"}
```

### Hızlı Deneme

`/v1/messages` uç noktasına örnek istek (akışsız):

```bash
curl -s http://localhost:8787/v1/messages \
  -H "Content-Type: application/json" \
  -H "x-api-key: <erişim anahtarınız>" \
  -H "anthropic-version: 2023-06-01" \
  -d '{
    "model": "minimaxai/minimax-m2.5",
    "max_tokens": 256,
    "messages": [{ "role": "user", "content": "Merhaba, kendini tanıt." }]
  }'
```

Akışlı (SSE) istek için istek gövdesine `"stream": true` ekleyin. Erişim anahtarı tanımlı değilse `x-api-key` başlığını atlayabilirsiniz.

### Docker ile Kurulum

```bash
npm run docker:build   # Image oluştur
npm run docker:up      # Prod container başlat
npm run docker:dev     # Dev mode (watch + source mount)
npm run docker:down    # Durdur
```

DB dosyaları `./docker-data/` dizininde saklanır. İlk çalıştırmada DB boşsa ve `.env`'de `NVIDIA_API_KEY` yoksa `docker compose run -e NVIDIA_API_KEY=dummy` ile başlatıp yönetim panelinden anahtar ekleyin.

Üretim konteyneri şu güvenlik önlemleriyle çalışır:
- Salt okunur dosya sistemi (`read_only: true`)
- Tüm yetenekler düşürülmüş (`cap_drop: ALL`)
- Ayrıcalık yükseltme engellenmiş (`no-new-privileges`)
- Root olmayan kullanıcı (`USER node`)
- HEALTHCHECK (`/health` uç noktası, 30sn aralık)

## Claude Code Yapılandırması

### RunCodingPlan ile (Önerilen)

```bash
npx runcodingplan --add-custom --name "Anthronim" --url "http://localhost:8787" -a <erişim anahtarınız> -m minimaxai/minimax-m2.5
```

Başlatmak için:

```bash
npx runcodingplan -p anthronim
```

Diğer modelleri eklemek için:

```bash
npx runcodingplan -p anthronim --add-model minimaxai/minimax-m2.7
```

Detaylar: [github.com/ersinkoc/RunCodingPlan](https://github.com/ersinkoc/RunCodingPlan)

### Manuel Yapılandırma

`~/.claude/settings.json` dosyasına ekleyin:

```json
{
  "env": {
    "ANTHROPIC_BASE_URL": "http://localhost:8787",
    "ANTHROPIC_API_KEY": "<erişim anahtarınız>",
    "ANTHROPIC_DEFAULT_OPUS_MODEL":   "minimaxai/minimax-m2.7",
    "ANTHROPIC_DEFAULT_SONNET_MODEL": "minimaxai/minimax-m2.5",
    "ANTHROPIC_DEFAULT_HAIKU_MODEL":  "z-ai/glm5"
  }
}
```

Erişim anahtarı yönetim panelinden veya `AUTH_TOKEN` ortam değişkeninden ayarlanır. Erişim anahtarı tanımlı değilse `ANTHROPIC_API_KEY` satırını kaldırabilirsiniz.

Oturum içinde model geçişi `/model opus`, `/model sonnet` veya `/model haiku` komutlarıyla yapılır.

## Yapılandırma Referansı

| Ortam değişkeni           | Zorunlu | Varsayılan                            | Amaç                                                             |
|---------------------------|---------|---------------------------------------|------------------------------------------------------------------|
| `NVIDIA_BASE_URL`         | Hayır   | `https://integrate.api.nvidia.com/v1` | NVIDIA NIM API temel URL'si                                      |
| `NVIDIA_API_KEY`          | Koşullu | —                                     | NVIDIA NIM uç noktasına iletilir. DB'de anahtar varsa opsiyonel  |
| `AUTH_TOKEN`              | Hayır   | —                                     | Erişim anahtarı (yedek). DB'de token varsa opsiyonel             |
| `PORT`                    | Hayır   | `8787`                                | HTTP sunucusunun dinleyeceği port                                |
| `HOST`                    | Hayır   | `0.0.0.0`                             | HTTP sunucusunun bağlanacağı arayüz                              |
| `ADMIN_USER`              | Hayır   | —                                     | Yönetim paneli kullanıcı adı (`ADMIN_PASS` ile birlikte)         |
| `ADMIN_PASS`              | Hayır   | —                                     | Yönetim paneli şifresi (`ADMIN_USER` ile birlikte)               |
| `ADMIN_PATH`              | Hayır   | `/admin`                              | Yönetim paneli URL yolu (tüm admin endpoint'leri bu yol altında) |
| `DB_PATH`                 | Hayır   | `./anthronim.db`                      | SQLite dosya yolu (Docker'da `/app/data/anthronim.db`)           |
| `MODEL_CACHE_TTL`         | Hayır   | `3600000` (1 sa)                      | NVIDIA model listesi önbellek süresi (ms)                        |
| `TRUST_PROXY`             | Hayır   | `false`                               | Reverse proxy arkasındaysa `true` yapın (XFF güven)              |
| `LOG_RETENTION_DAYS`      | Hayır   | `30`                                  | İstek loglarının saklanma süresi (gün)                           |
| `MAX_AUTH_FAILURES`       | Hayır   | `5`                                   | Kilitleme öncesi başarısız deneme sınırı                         |
| `LOCKOUT_MINUTES`         | Hayır   | `15`                                  | İlk kilitleme süresi (dakika). Üstel geri çekilme uygulanır      |
| `ADMIN_MAX_BODY_MB`       | Hayır   | `1`                                   | Yönetim paneli istek gövdesi limiti (MB)                         |
| `PROXY_MAX_BODY_MB`       | Hayır   | `10`                                  | Proxy istek gövdesi limiti (MB)                                  |
| `TZ`                      | Hayır   | `Europe/Istanbul`                     | Saat dilimi (SQLite `localtime`, Docker `tzdata` gerektirir)     |
| `LOCKOUT_CLEANUP_MINUTES` | Hayır   | `5`                                   | Brute-force kayıtları temizleme aralığı (dakika)                 |
| `LOG_CLEANUP_HOURS`       | Hayır   | `6`                                   | Log temizleme aralığı (saat)                                     |
| `BENCH_INTERVAL_MINUTES`  | Hayır   | `60`                                  | Benchmark çalışma aralığı (dakika)                               |

## Uç Noktalar

| Yöntem  | Yol                         | Davranış                                                                                 |
|---------|-----------------------------|------------------------------------------------------------------------------------------|
| GET     | `/`                         | Public landing sayfası (istatistikler, benchmark sonuçları, yapılandırma, model listesi) |
| GET     | `/health`                   | Canlılık kontrolü, `{ "status": "ok" }` döner                                            |
| GET     | `/v1/models`                | NVIDIA model kataloğu, Anthropic formatında (1 saat önbellekli)                          |
| GET     | `/v1/models/:id`            | Tek model detayı                                                                         |
| GET     | `/stats`                    | Public istatistikler (toplam istek, bugün, aktif kullanıcı, saatlik, model)              |
| POST    | `/v1/messages`              | Anthropic Messages API. `stream: true` geldiğinde SSE ile akıtılır                       |
| OPTIONS | `*`                         | CORS ön kontrolü                                                                         |
| GET     | `/admin`                    | Yönetim paneli arayüzü (oturum veya Basic Auth)                                          |
| GET     | `/admin/logs`               | Upstream hata log görüntüleyici (oturum veya Basic Auth)                                 |
| GET     | `/admin/api/stats`          | Toplam istatistikler JSON                                                                |
| GET     | `/admin/api/logs`           | Filtrelenebilir istek logları JSON                                                       |
| GET     | `/admin/api/keys`           | API anahtarı listesi (maskelenmiş)                                                       |
| POST    | `/admin/api/keys`           | Yeni API anahtarı ekle `{ "key": "...", "label": "..." }`                                |
| PATCH   | `/admin/api/keys/:id`       | Anahtarı etkinleştir/devre dışı bırak `{ "isActive": true/false }`                       |
| DELETE  | `/admin/api/keys/:id`       | Anahtarı sil                                                                             |
| GET     | `/admin/api/tokens`         | Erişim anahtarı listesi (tam plaintext)                                                  |
| POST    | `/admin/api/tokens`         | Yeni erişim anahtarı ekle `{ "token": "...", "label": "..." }`                           |
| PATCH   | `/admin/api/tokens/:id`     | Düzenle: `{ "isActive": bool }`, `{ "label": "..." }` veya `{ "token": "..." }`          |
| DELETE  | `/admin/api/tokens/:id`     | Erişim anahtarını sil                                                                    |
| GET     | `/admin/api/models`         | NVIDIA model kataloğu (admin cache)                                                      |
| GET     | `/admin/api/benchmarks`     | Benchmark model listesi                                                                  |
| POST    | `/admin/api/benchmarks`     | Benchmark modeli ekle `{ "model": "..." }`                                               |
| PATCH   | `/admin/api/benchmarks/:id` | Benchmark modelini etkinleştir/devre dışı bırak `{ "isActive": true/false }`             |
| DELETE  | `/admin/api/benchmarks/:id` | Benchmark modelini sil                                                                   |

## API Anahtarı Havuzu

Proxy birden fazla NVIDIA API anahtarını destekler. Anahtarlar SQLite veritabanında (`anthronim.db`) saklanır ve istekler arasında round-robin ile dağıtılır.

- Veritabanında anahtar varsa `NVIDIA_API_KEY` ortam değişkeni opsiyoneldir.
- Hem ortam değişkeni hem veritabanı boşsa sunucu başlangıçta hata verir.
- Ortam değişkeninden gelen anahtar, veritabanında anahtar yoksa yedek olarak kullanılır.
- Devre dışı bırakılan anahtarlar dağıtıma dahil edilmez.
- NVIDIA 403 "Authorization failed" döndüğünde ilgili anahtar otomatik olarak devre dışı bırakılır.

## Güvenlik

- Erişim anahtarları veritabanında SHA-256 hash olarak saklanır (plaintext sütunu admin gösterimi için).
- Yönetim paneli brute-force korumalıdır (IP bazlı kilitleme, üstel geri çekilme).
- `TRUST_PROXY=true` ayarlanmadıkça `X-Forwarded-For` başlığı yok sayılır.
- Upstream NVIDIA hata yanıtları filtrelenir; ham içerik istemciye veya loglara yansıtılmaz.
- İstek logları otomatik temizlenir (`LOG_RETENTION_DAYS` gün sonra silinir).
- Docker konteyneri salt okunur dosya sistemi, düşürülmüş yetenekler ve root olmayan kullanıcıyla çalışır.

## Yedekleme ve Geri Yükleme

Tüm kalıcı veri (API anahtarları, erişim anahtarları, istek logları, benchmark ayarları) tek bir SQLite dosyasında tutulur (`DB_PATH`, Docker'da `./docker-data/anthronim.db`). Bu dosya bind-mount edilen tek bir dizinde durur; dizin silinirse veya disk bozulursa **tüm veri kalıcı olarak kaybolur.** Düzenli yedekleme zorunludur.

WAL modu aktif olduğundan yalnızca `.db` dosyasını kopyalamak eksik yedek üretir; `-wal` ve `-shm` dosyaları da dahil edilmeli veya tutarlı bir anlık görüntü için `.backup` komutu kullanılmalıdır.

Tutarlı yedek (sunucu çalışırken güvenli):

```bash
# Docker ortamında
docker compose exec anthronim node -e 'require("better-sqlite3")("/app/data/anthronim.db").backup("/app/data/backup.db")'
docker compose cp anthronim:/app/data/backup.db ./anthronim-$(date +%F).db

# Doğrudan (sqlite3 CLI kuruluysa)
sqlite3 ./docker-data/anthronim.db ".backup ./anthronim-$(date +%F).db"
```

Örnek günlük otomatik yedek (host cron, 03:15'te, son 14 günü tutar):

```bash
15 3 * * * cd /opt/anthronim && sqlite3 ./docker-data/anthronim.db ".backup ./backups/anthronim-$(date +\%F).db" && find ./backups -name 'anthronim-*.db' -mtime +14 -delete
```

Geri yükleme (önce servisi durdur, sonra dosyayı yerine koy):

```bash
docker compose down
cp ./anthronim-2026-07-26.db ./docker-data/anthronim.db
rm -f ./docker-data/anthronim.db-wal ./docker-data/anthronim.db-shm
docker compose up -d
```

Yedekleri birincil sunucu diskinin dışında (nesne depolama, ayrı disk) saklamanız önerilir. Sunucu taşınırken `docker-data` dizininin de taşındığından emin olun.

## Yönetim Paneli

`ADMIN_USER` ve `ADMIN_PASS` ortam değişkenleri ayarlandığında `/admin` yolu aktif olur. Tarayıcıda giriş sayfası (`/admin/login`) açılır. API istemcileri HTTP Basic Auth kullanabilir.

Panel sunar:
- İstek istatistikleri (toplam, son 24 saat, aktif anahtar/token, hata oranı)
- API anahtarı yönetimi (ekleme, silme, etkinleştirme/devre dışı bırakma)
- Erişim anahtarı (token) yönetimi (ekleme, düzenleme, silme, etkinleştirme/devre dışı bırakma, otomatik üretim)
- Upstream hata log görüntüleyici (`/admin/logs`)
- Saatlik istek grafiği (son 24 saat)
- Model bazlı kullanım dağılımı
- Benchmark model yönetimi (ekleme, silme, etkinleştirme/devre dışı bırakma)
- NVIDIA model kataloğu

Admin kimlik doğrulaması, proxy erişim anahtarından bağımsızdır. HTTP Basic Auth base64 kodlaması kullanır ve oturum cookie'si `Secure` işaretlidir; üretim ortamında TLS (reverse proxy) ardında çalıştırılması önerilir.

## Sürüm Geçmişi

Tüm değişiklikler [`CHANGELOG.md`](CHANGELOG.md) dosyasında tutulmaktadır.

## Lisans

MIT. Tam metin için `LICENSE` dosyasına bakın.
