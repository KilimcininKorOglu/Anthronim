# Anthronim

Anthronim, NVIDIA NIM'in OpenAI uyumlu API'sini Anthropic Messages API olarak sunan bir Node.js proxy'sidir. Claude Code ve Anthropic formatını konuşan diğer istemciler, kod değişikliği olmadan NVIDIA'nın barındırdığı açık modelleri (MiniMax, GLM, Kimi, Qwen, Nemotron vb.) bu sunucu üzerinden kullanabilir.

Sürüm geçmişi [`CHANGELOG.md`](CHANGELOG.md) dosyasındadır.

## İçindekiler

- [Özellikler](#özellikler)
- [Gereksinimler](#gereksinimler)
- [Kurulum](#kurulum)
- [Docker ile kurulum](#docker-ile-kurulum)
- [Claude Code ayarları](#claude-code-ayarları)
- [Ortam değişkenleri](#ortam-değişkenleri)
- [Endpoint'ler](#endpointler)
- [Hata yanıtları](#hata-yanıtları)
- [NVIDIA API anahtarları](#nvidia-api-anahtarları)
- [Erişim anahtarları ve e-posta ile kayıt](#erişim-anahtarları-ve-e-posta-ile-kayıt)
- [Yönetim paneli](#yönetim-paneli)
- [Güvenlik](#güvenlik)
- [Yedekleme ve geri yükleme](#yedekleme-ve-geri-yükleme)
- [Geliştirme](#geliştirme)
- [Lisans](#lisans)

## Özellikler

**Dönüşüm**

- Akışlı (SSE) ve akışsız mesajlar desteklenir.
- `tool_use` ve `tool_result` blokları OpenAI `tool_calls` formatına çevrilir. Akışta araç girdisi `input_json_delta` olaylarıyla parça parça gelir.
- `reasoning_content` alanı ve `<think>...</think>` etiketleri Anthropic `thinking` bloklarına çevrilir.
- Base64 görseller modele görsel olarak iletilir. Buna araçların döndürdüğü görseller, örneğin Claude Code'un okuduğu ekran görüntüleri de dahildir.
- Model görsel desteklemiyorsa aracın döndürdüğü görselin yerine kısa bir not gider ve oturum devam eder. Kullanıcının doğrudan eklediği görselde ise açıklayıcı bir hata döner.
- Akış sırasında 15 saniyede bir keepalive satırı gönderilir. Böylece reverse proxy bağlantıyı boşta sayıp kapatmaz.

**İşletim**

- Birden fazla NVIDIA API anahtarı sırayla (round-robin) kullanılır. Geçersiz anahtar kendiliğinden devre dışı kalır.
- Yönetim panelinde anahtarlar, erişim anahtarları, istatistikler, loglar ve benchmark modelleri yönetilir.
- Kullanıcılar isteğe bağlı olarak e-posta doğrulamasıyla kendi erişim anahtarını alabilir.
- Seçilen modellerin yanıt süreleri düzenli olarak ölçülür ve ana sayfada yayımlanır.
- Arayüz Türkçe ve İngilizcedir. Açık ve koyu tema cihaz ayarını izler, sayfanın üstündeki düğmeyle değiştirilebilir.
- Tek çalışma zamanı bağımlılığı `better-sqlite3` paketidir. Framework kullanılmaz.

## Gereksinimler

- Node.js 20 veya üzeri ya da Docker
- [build.nvidia.com](https://build.nvidia.com) üzerinden alınmış bir NVIDIA API anahtarı

## Kurulum

1. Depoyu klonlayın ve bağımlılıkları kurun:

   ```bash
   git clone https://github.com/KilimcininKorOglu/Anthronim.git
   cd Anthronim
   npm install
   ```

2. Ayar dosyasını oluşturun:

   ```bash
   cp .env.example .env
   chmod 600 .env
   ```

3. `.env` dosyasını doldurun. İlk açılış için `NVIDIA_API_KEY` gereklidir:

   ```bash
   NVIDIA_API_KEY=nvapi-...
   AUTH_TOKEN=uzun-ve-rastgele-bir-deger
   ADMIN_USER=admin
   ADMIN_PASS=guclu-bir-sifre
   ```

   `AUTH_TOKEN` boşsa ve panelde etkin erişim anahtarı yoksa proxy **herkese açık** çalışır. Kabukta tanımlı değişkenler `.env` dosyasındaki değerlerden önceliklidir.

4. Sunucuyu başlatın:

   ```bash
   npm start
   ```

5. Çalıştığını doğrulayın:

   ```bash
   curl http://localhost:8787/health
   # {"status":"ok"}
   ```

### İlk istek

NVIDIA model kataloğu zamanla değişir. Örneklerdeki bir model kaldırılmışsa güncel adı listeden seçin:

```bash
curl -s http://localhost:8787/v1/models
```

```bash
curl -s http://localhost:8787/v1/messages \
  -H "Content-Type: application/json" \
  -H "x-api-key: <erişim anahtarınız>" \
  -d '{
    "model": "minimaxai/minimax-m3.1-flash",
    "max_tokens": 256,
    "messages": [{ "role": "user", "content": "Merhaba, kendini tanıt." }]
  }'
```

Akışlı yanıt için istek gövdesine `"stream": true` ekleyin.

## Docker ile kurulum

`.env` dosyasını yukarıdaki gibi hazırlayın, ardından image'ı derleyip başlatın:

```bash
npm run docker:build
npm run docker:up
```

| Komut                  | İşlev                                                           |
|------------------------|-----------------------------------------------------------------|
| `npm run docker:build` | Image'ı derler                                                  |
| `npm run docker:up`    | Container'ı arka planda başlatır                                |
| `npm run docker:dev`   | Kaynak dosyaları bağlar, değişiklikte sunucuyu yeniden başlatır |
| `npm run docker:down`  | Container'ları durdurur                                         |

- Veritabanı host üzerinde `./docker-data/` dizininde durur.
- Container `node` kullanıcısıyla (UID 1000) çalışır. Linux'ta dizin bu kullanıcıya ait değilse sunucu veritabanını açamaz. İlk açılıştan önce şu komutu çalıştırın:

  ```bash
  mkdir -p docker-data && sudo chown 1000:1000 docker-data
  ```

- `.env` içindeki `PORT` yalnızca host portunu belirler. Container içinde sunucu her zaman 8787 portunu dinler.
- Image'ı Compose olmadan çalıştırıyorsanız `/app/data` için kalıcı bir volume bağlayın ve `DB_PATH=/app/data/anthronim.db` verin. Aksi halde veritabanı container ile birlikte silinir.

## Claude Code ayarları

### RunCodingPlan ile

[RunCodingPlan](https://github.com/ersinkoc/RunCodingPlan), `~/.claude/settings.json` dosyasını değiştirmeden Claude Code'u farklı sağlayıcılarla başlatır.

```bash
# Anthronim'i sağlayıcı olarak ekleyin
npx runcodingplan --add-custom --name "Anthronim" --url "http://localhost:8787" -a <erişim anahtarınız> -m minimaxai/minimax-m3.1-flash

# Claude Code'u başlatın
npx runcodingplan -p anthronim

# Başka bir model ekleyin
npx runcodingplan -p anthronim --add-model moonshotai/kimi-k3.1-pro
```

### Elle

`~/.claude/settings.json` dosyasına ekleyin:

```json
{
  "env": {
    "ANTHROPIC_BASE_URL": "http://localhost:8787",
    "ANTHROPIC_API_KEY": "<erişim anahtarınız>",
    "ANTHROPIC_DEFAULT_OPUS_MODEL": "moonshotai/kimi-k3.1-pro",
    "ANTHROPIC_DEFAULT_SONNET_MODEL": "minimaxai/minimax-m3.1-flash",
    "ANTHROPIC_DEFAULT_HAIKU_MODEL": "z-ai/glm-5.3-flash"
  }
}
```

Oturum içinde model değiştirmek için `/model opus`, `/model sonnet` veya `/model haiku` yazın.

## Ortam değişkenleri

Hiçbir değişken tek başına zorunlu değildir. Ancak veritabanında NVIDIA anahtarı yoksa sunucu `NVIDIA_API_KEY` olmadan açılmaz.

### Sunucu

| Değişken              | Varsayılan                            | Açıklama                                                         |
|-----------------------|---------------------------------------|------------------------------------------------------------------|
| `NVIDIA_API_KEY`      | yok                                   | Veritabanında etkin anahtar yokken kullanılan NVIDIA anahtarı    |
| `NVIDIA_BASE_URL`     | `https://integrate.api.nvidia.com/v1` | NVIDIA API adresi                                                |
| `AUTH_TOKEN`          | yok                                   | Paneldekilere ek olarak geçerli olan erişim anahtarı             |
| `PORT`                | `8787`                                | Dinlenen port (Compose'da host portu)                            |
| `HOST`                | `0.0.0.0`                             | Dinlenen ağ arayüzü (Compose'da sabit)                           |
| `DB_PATH`             | `./anthronim.db`                      | SQLite dosyası (Compose'da `/app/data/anthronim.db`)             |
| `TRUST_PROXY`         | `false`                               | Reverse proxy arkasında `true` yapın, istemci IP'si doğru okunur |
| `MODEL_CACHE_TTL`     | `3600000`                             | Model listesinin cache süresi (ms)                               |
| `PROXY_MAX_BODY_MB`   | `10`                                  | API istek gövdesi sınırı (MB)                                    |
| `SHUTDOWN_TIMEOUT_MS` | `10000`                               | Kapanışta açık isteklere tanınan süre (ms)                       |
| `TZ`                  | sistem saat dilimi                    | Saat dilimi (Docker image'ında `Europe/Istanbul`)                |

### Yönetim paneli

| Değişken                  | Varsayılan | Açıklama                                                                       |
|---------------------------|------------|--------------------------------------------------------------------------------|
| `ADMIN_USER`              | yok        | Kullanıcı adı. `ADMIN_PASS` ile birlikte verilmezse panel kapalıdır            |
| `ADMIN_PASS`              | yok        | Şifre                                                                          |
| `ADMIN_PATH`              | `/admin`   | Panelin adresi                                                                 |
| `ADMIN_JWT_SECRET`        | rastgele   | Oturum imza anahtarı. Verilmezse her yeniden başlatmada oturumlar kapanır      |
| `ADMIN_JWT_HOURS`         | `168`      | Oturum süresi (saat)                                                           |
| `ADMIN_MAX_BODY_MB`       | `1`        | Panel istek gövdesi sınırı (MB)                                                |
| `MAX_AUTH_FAILURES`       | `5`        | Kilitlenmeden önceki hatalı giriş sayısı                                       |
| `LOCKOUT_MINUTES`         | `15`       | Kilit süresinin temeli (dakika). İlk kilit 2 katı, tekrarlar en çok 16 katıdır |
| `LOCKOUT_CLEANUP_MINUTES` | `5`        | Süresi dolan giriş kayıtlarını silme aralığı (dakika)                          |

### Log ve benchmark

| Değişken                 | Varsayılan | Açıklama                               |
|--------------------------|------------|----------------------------------------|
| `LOG_RETENTION_DAYS`     | `30`       | İstek loglarının saklanma süresi (gün) |
| `LOG_CLEANUP_HOURS`      | `6`        | Eski logları silme aralığı (saat)      |
| `BENCH_INTERVAL_MINUTES` | `60`       | Benchmark aralığı (dakika)             |

Her benchmark turu, etkin her modele NVIDIA anahtarlarınızla iki istek gönderir (en çok 100 ve 2048 token). İlk tur açılıştan 30 saniye sonra başlar.

### E-posta ile kayıt

| Değişken                | Varsayılan  | Açıklama                                                                 |
|-------------------------|-------------|--------------------------------------------------------------------------|
| `BREVO_API_KEY`         | yok         | [Brevo](https://www.brevo.com) API anahtarı                              |
| `BREVO_SENDER_EMAIL`    | yok         | Gönderen adresi. `BREVO_API_KEY` ile birlikte verilmezse kayıt kapalıdır |
| `BREVO_SENDER_NAME`     | `Anthronim` | Gönderen adı                                                             |
| `REG_MAX_PER_IP`        | `10`        | Bir IP adresinin gönderebileceği kayıt ve doğrulama isteği sayısı        |
| `REG_IP_WINDOW_MINUTES` | `60`        | Bu sınırın geçerli olduğu süre (dakika)                                  |

## Endpoint'ler

### Herkese açık

| Yöntem | Yol                                        | İşlev                                                           |
|--------|--------------------------------------------|-----------------------------------------------------------------|
| GET    | `/`                                        | Ana sayfa: kayıt, kurulum, yanıt süreleri, modeller, istatistik |
| GET    | `/health`                                  | Sağlık kontrolü                                                 |
| GET    | `/v1/models`                               | Anthropic formatında model listesi                              |
| GET    | `/v1/models/:id`                           | Tek modelin bilgisi                                             |
| GET    | `/stats`                                   | İstek sayıları, saatlik dağılım, model kullanımı, benchmark     |
| GET    | `/set-lang/tr`, `/set-lang/en`             | Arayüz dilini değiştirir                                        |
| GET    | `/robots.txt`, `/sitemap.xml`, `/llms.txt` | Arama motorları ve yapay zekâ araçları için dosyalar            |
| POST   | `/theme/light`, `/theme/dark`              | Açık veya koyu tema seçimini cookie'ye yazar                    |
| POST   | `/register`                                | Doğrulama kodu gönderir: `{ "email": "..." }`                   |
| POST   | `/verify`                                  | Erişim anahtarı verir: `{ "email": "...", "code": "..." }`      |

### Erişim anahtarı isteyen

| Yöntem | Yol            | İşlev                                                        |
|--------|----------------|--------------------------------------------------------------|
| POST   | `/v1/messages` | Anthropic Messages API, akışlı (`stream: true`) veya akışsız |

Anahtarı `x-api-key: <anahtar>` veya `Authorization: Bearer <anahtar>` başlığıyla gönderin.

NVIDIA'ya iletilen istek alanları: `model`, `messages`, `system`, `max_tokens`, `stream`, `temperature`, `top_p`, `stop_sequences`, `tools` ve `tool_choice`. Diğer alanlar (örneğin `top_k` ve `thinking`) yok sayılır.

Desteklenmeyenler:

- URL ile verilen görseller. Mesaja doğrudan eklenen görseli base64 olarak gönderin, aksi halde istek 400 döner.
- `/v1/messages/count_tokens` ve yukarıdaki tablolarda bulunmayan diğer Anthropic endpoint'leri. Bunlar 404 döner.

### Yönetim

Giriş sayfası dışındaki yollar oturum cookie'si veya HTTP Basic Auth ister. `ADMIN_PATH` değiştirilirse `/admin` yerine o yol geçerlidir.

| Yöntem | Yol                         | İşlev                                                                         |
|--------|-----------------------------|-------------------------------------------------------------------------------|
| GET    | `/admin`                    | Yönetim paneli                                                                |
| GET    | `/admin/logs`               | İstek logları sayfası                                                         |
| GET    | `/admin/login`              | Giriş sayfası                                                                 |
| POST   | `/admin/login`              | Oturum açar                                                                   |
| POST   | `/admin/logout`             | Bütün yönetici oturumlarını kapatır                                           |
| GET    | `/admin/api/stats`          | İstatistikler                                                                 |
| GET    | `/admin/api/logs`           | Loglar. Parametreler: `limit` (en çok 500), `offset`, `status=error`, `model` |
| GET    | `/admin/api/models`         | NVIDIA model listesi (ham)                                                    |
| GET    | `/admin/api/keys`           | NVIDIA anahtarları (maskeli)                                                  |
| POST   | `/admin/api/keys`           | Anahtar ekler: `{ "key": "...", "label": "..." }`                             |
| PATCH  | `/admin/api/keys/:id`       | Açar veya kapatır: `{ "isActive": true }`                                     |
| DELETE | `/admin/api/keys/:id`       | Anahtarı siler                                                                |
| GET    | `/admin/api/tokens`         | Erişim anahtarları (açık metin)                                               |
| POST   | `/admin/api/tokens`         | Erişim anahtarı ekler: `{ "token": "...", "label": "..." }`                   |
| PATCH  | `/admin/api/tokens/:id`     | Günceller: `{ "isActive": true }` veya `{ "label": "...", "token": "..." }`   |
| DELETE | `/admin/api/tokens/:id`     | Erişim anahtarını siler                                                       |
| GET    | `/admin/api/benchmarks`     | Benchmark modelleri                                                           |
| POST   | `/admin/api/benchmarks`     | Model ekler: `{ "model": "..." }`                                             |
| PATCH  | `/admin/api/benchmarks/:id` | Açar veya kapatır: `{ "isActive": true }`                                     |
| DELETE | `/admin/api/benchmarks/:id` | Modeli siler                                                                  |

## Hata yanıtları

Hata mesajının başındaki etiket sorunun kaynağını gösterir: `[Proxy]` Anthronim'i, `[NVIDIA]` NVIDIA tarafını belirtir.

| HTTP kodu | `error.type`            | Anlamı                                                                  |
|-----------|-------------------------|-------------------------------------------------------------------------|
| 400       | `invalid_request_error` | İstek geçersiz, model görsel desteklemiyor veya context sınırı aşıldı   |
| 401       | `authentication_error`  | Erişim anahtarı eksik veya yanlış                                       |
| 404       | `not_found`             | Model veya endpoint bulunamadı                                          |
| 413       | `invalid_request_error` | İstek gövdesi sınırı aştı                                               |
| 502       | `api_error`             | NVIDIA beklenmeyen biçimde yanıt verdi                                  |
| 503       | `service_error`         | Kullanılabilir NVIDIA anahtarı yok                                      |
| 529       | `overloaded_error`      | NVIDIA istek sınırı doldu. Proxy önce başka bir anahtarla bir kez dener |

Diğer NVIDIA hataları aynı HTTP koduyla ve `api_error` türüyle iletilir. Context sınırı aşıldığında mesaj `prompt is too long` ile başlar. Claude Code bunu görünce konuşmayı özetleyip devam eder.

`/register` ve `/verify` hataları ayrıca sabit bir `error.code` alanı taşır, örneğin `email_invalid` veya `code_invalid`. Bu iki endpoint, deneme veya istek sınırı aşıldığında 429 ve `rate_limit_error` döner.

Yönetim API'si farklı bir biçim kullanır: `{ "error": "mesaj" }`.

## NVIDIA API anahtarları

- Paneldeki etkin anahtarlar sırayla kullanılır.
- `NVIDIA_API_KEY` yalnızca panelde etkin anahtar yokken devreye girer.
- NVIDIA bir anahtar için 403 `Authorization failed` döndürürse anahtar kendiliğinden kapanır. Panelden yeniden açabilirsiniz.

## Erişim anahtarları ve e-posta ile kayıt

İstemciler proxy'ye erişim anahtarıyla bağlanır. Bir anahtarı üç yolla tanımlayabilirsiniz:

- `AUTH_TOKEN` ortam değişkeni
- Yönetim paneli (elle veya "Rastgele üret" düğmesiyle)
- Ana sayfadaki kayıt formu (Brevo ayarları verildiyse)

Kayıt formu e-postaya 6 haneli bir kod gönderir. Kod 10 dakika geçerlidir ve 3 kez denenebilir. Her e-posta adresinin tek bir etkin anahtarı olur, yeni kayıt eskisini kapatır.

`AUTH_TOKEN` tanımlı değilse son etkin erişim anahtarı silinemez ve kapatılamaz. Böylece proxy yanlışlıkla herkese açılmaz.

## Yönetim paneli

`ADMIN_USER` ve `ADMIN_PASS` verildiğinde panel `/admin` adresinde açılır. Panelde şunlar bulunur:

- İstek sayıları (toplam ve bugün), hata oranı, saatlik grafik ve model kullanımı
- Erişim anahtarlarını ekleme, düzenleme, kapatma ve silme
- NVIDIA anahtarlarını ekleme, kapatma ve silme
- Benchmark yapılacak modelleri seçme
- NVIDIA model listesi
- Duruma ve modele göre filtrelenen istek logları

Oturum ve tema cookie'leri `Secure` işaretlidir. Bu yüzden siteyi canlı ortamda HTTPS üzerinden açın.

## Güvenlik

- Erişim anahtarları SHA-256 hash ile doğrulanır. Panelde gösterilebilmeleri için açık metinleri de veritabanında durur. NVIDIA anahtarları da açık metin saklanır. Bu yüzden veritabanı dosyasını ve yedeklerini gizli tutun.
- Panele hatalı girişler IP adresine göre kilitlenir ve kilit süresi tekrarlarda uzar.
- `X-Forwarded-For` başlığı yalnızca `TRUST_PROXY=true` iken okunur. Sunucuya doğrudan erişilebiliyorsa bu ayarı açmayın.
- Mesaj içerikleri loglanmaz. Loglarda model, durum kodu, kullanılan anahtar ve NVIDIA'nın hata özeti bulunur.
- Sayfalar başka bir sitenin içinde `iframe` olarak açılamaz.
- Compose ile çalışan container salt okunur dosya sistemi, düşürülmüş yetkiler (`cap_drop: ALL`), `no-new-privileges` ve root olmayan bir kullanıcıyla çalışır.

## Yedekleme ve geri yükleme

Anahtarlar, loglar ve ayarlar tek bir SQLite dosyasındadır. Veritabanı WAL modunda çalıştığı için sunucu açıkken yalnızca `.db` dosyasını kopyalamak **eksik yedek** üretir. Aşağıdaki komutlar sunucu çalışırken de tutarlı yedek alır.

Docker ile:

```bash
docker compose exec anthronim node -e 'require("better-sqlite3")("/app/data/anthronim.db").backup("/app/data/backup.db")'
docker compose cp anthronim:/app/data/backup.db ./anthronim-$(date +%F).db
```

`sqlite3` komutu kuruluysa:

```bash
sqlite3 ./docker-data/anthronim.db ".backup ./anthronim-$(date +%F).db"
```

Her gün 03:15'te yedek alan ve 14 günden eskileri silen cron satırı (önce `backups` dizinini oluşturun):

```bash
15 3 * * * cd /opt/anthronim && sqlite3 ./docker-data/anthronim.db ".backup ./backups/anthronim-$(date +\%F).db" && find ./backups -name 'anthronim-*.db' -mtime +14 -delete
```

Geri yükleme:

```bash
docker compose down
cp ./anthronim-YYYY-AA-GG.db ./docker-data/anthronim.db
rm -f ./docker-data/anthronim.db-wal ./docker-data/anthronim.db-shm
docker compose up -d
```

Yedekleri sunucudan farklı bir diskte veya object storage'da saklayın.

## Geliştirme

```bash
npm run dev               # Değişiklikte sunucuyu yeniden başlatır
node --check index.js     # Sözdizimi kontrolü
npm run licenses          # Üçüncü taraf lisans dosyasını üretir
```

Projede derleme adımı, linter ve otomatik test yoktur.

| Dosya                                   | Görevi                                                      |
|-----------------------------------------|-------------------------------------------------------------|
| `index.js`                              | HTTP sunucusu, format dönüşümü, SSE akışı, kayıt, benchmark |
| `env.js`                                | `.env` dosyasını diğer modüllerden önce yükler              |
| `db.js`                                 | SQLite şeması ve sorguları                                  |
| `admin.js`                              | Yönetici girişi ve yönetim API'si                           |
| `models.js`                             | NVIDIA model listesi ve cache'i                             |
| `lang.js`                               | Türkçe ve İngilizce metinler, sayfa şablonları              |
| `index.html`, `admin.html`, `logs.html` | Sayfalar                                                    |
| `theme.css`                             | Bütün sayfaların stili, açık ve koyu tema renkleri          |
| `scripts/licenses.mjs`                  | Üçüncü taraf lisans dosyasını üretir                        |

Çalışma sırasında okunan yeni bir dosya eklerseniz onu `Dockerfile` içindeki `COPY` satırına ve `docker-compose.yml` içindeki `dev` servisine de ekleyin.

## Lisans

MIT. Tam metin [`LICENSE`](LICENSE) dosyasındadır.

### Üçüncü taraf lisansları

Node.js, SQLite ve npm paketlerinin lisans metinleri `THIRD_PARTY_LICENSES.txt` dosyasında toplanır. Bu dosya depoda tutulmaz, her Docker derlemesinde yeniden üretilir ve image içinde `/app/THIRD_PARTY_LICENSES.txt` yolunda durur. Çalışan container'dan okumak için:

```bash
docker compose exec anthronim cat /app/THIRD_PARTY_LICENSES.txt
```

Dosyayı Docker olmadan proje dizininde üretmek için `npm run licenses` komutunu çalıştırın. Komut internet bağlantısı ister. Lisans metni bulunamayan bir paket varsa komut ve Docker derlemesi hata verir.
