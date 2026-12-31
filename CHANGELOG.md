# Changelog

## [2.3.1] - 2026-12-31

### Changed
- Describe the third-party license file, the forwarded request fields, the unsupported features and the error formats in README
- Remove an unused variable from the benchmark code
- Update the install-time dependency `semver` to 7.8.6, which fixes a denial of service advisory (GHSA-rfgr-cjwv-66j6)

### Fixed
- Point to `GET /v1/models` when a model takes no images, instead of suggesting models that NVIDIA retired

## [2.3.0] - 2026-12-31

### Added
- Dark theme on every page. The pages follow the device until the visitor uses the theme button in the header, and an `HttpOnly` cookie keeps the choice
- `POST /theme/light` and `POST /theme/dark` endpoints that store the theme

### Changed
- Run the scrolling text on every page and screen width, also under reduced motion, and remove its button
- Link to the access key form from the header of the home page
- Ship the license texts of all third-party software in the container image, in `/app/THIRD_PARTY_LICENSES.txt`
- Keep local databases and hidden files out of the Docker build context
- List the theme endpoint in README

### Fixed
- Vary the cached home page by `Accept-Language`, so a shared cache cannot serve the wrong language

## [2.2.1] - 2026-12-30

### Changed
- Rewrite README against the current code, with registration, error codes and all settings
- Correct the defaults in `.env.example` and add the missing settings

### Fixed
- Send images from tool results, such as screenshots, as images. A model without image input gets a short note instead, so the session continues
- Keep user text and images sent beside a tool result
- Send text beside an image as a typed content part
- End a stream when the client leaves during backpressure, which leaked its handler and keepalive timer
- Load `.env` before the modules that read it, so `ADMIN_USER`, `ADMIN_PASS` and `DB_PATH` work with `npm start`
- Keep the container port and host fixed in Compose, so `PORT` in `.env` sets only the host port
- Replace retired models in the setup examples and `llms.txt`
- Let visitors with reduced motion start the scrolling text

## [2.2.0] - 2026-12-29

### Added
- Redesign all pages as a web portal from about 2000, with one shared stylesheet and no third-party web font
- Show admin errors on the page instead of in alert boxes
- Keep log filters in the URL and keep open error details across the auto-refresh

### Changed
- Split the admin request handler into one function per route
- Move the registration endpoints out of the main request handler
- Delete stale CI artifacts and caches on a daily schedule
- Correct the version, admin login and backup steps in README
- Drop the old hosting platform from the backup note in README

### Fixed
- Point canonical, robots.txt and sitemap.xml at the live domain
- Show registration errors in the language of the page, based on a stable `error.code`
- Report the configured window in the registration limit message
- Answer 400 when a registration field is not a string
- Show the message of structured errors in the admin panel
- Return 409 when a token edit repeats an existing token
- Mount models.js in the dev compose service

## [2.1.1] - 2026-07-26

### Fixed
- Copy models.js into the runtime Docker image (fixes ERR_MODULE_NOT_FOUND crash on deploy)

## [2.1.0] - 2026-07-26

### Added
- Graceful shutdown with WAL checkpoint on SIGTERM/SIGINT

### Changed
- Share NVIDIA model fetch and cache across proxy and admin
- Extract shared non-streaming response builder
- Cache hasKeys/hasTokens/getLogs statements in initDb
- Share safeEqual from db.js instead of duplicating
- Remove unused getBenchmarks export
- Cache /v1/models/:id responses with ETag and 304 support
- Document SQLite backup and restore procedure

### Fixed
- Deliver 413/redirect on oversized body instead of resetting the socket
- Make verification code range inclusive of 999999
- Log NVIDIA model-list fetch failures and avoid caching empty results
- Validate NVIDIA response shape before mapping to Anthropic format
- Report correct body-size limit in 413 responses for admin routes
- Reject protocol-relative paths in safeReferer
- Restrict admin logout to authenticated POST
- Log proxy requests even without DB-backed key or token
- Add server-side revocation for admin JWT sessions
- Guard benchmark runner against overlapping runs and invalid interval
- Return 400 for malformed system and image block shapes
- Clear SSE keepalive timer on all stream exit paths
- Request and capture upstream usage for streaming output_tokens
- Close open thinking block before starting tool_use in stream
- Close TOCTOU race in admin login lockout counter
- Prevent stored XSS via token label in admin token table
- Guard registration DOM listeners when registration is disabled

## [2.0.0] - 2026-05-05

### Added
- SVG favicon with terminal cursor motif across all pages

### Fixed
- Use timingSafeEqual for JWT signature comparison in verifyJwt (timing attack prevention)
- Validate Referer origin before redirect in /set-lang (open redirect prevention)
- Add CSP frame-ancestors header to admin login page (clickjacking defence-in-depth)
- Cap rate-limit Maps (regIpCounter, authFailures) at 10000 entries to prevent unbounded memory growth

## [1.9.0] - 2026-05-02

### Added
- Log authenticated 404 requests to `request_log` for admin visibility (method + path in model column)
- Detailed error messages with context and guidance for all proxy and NVIDIA errors

## [1.8.0] - 2026-05-01

### Added
- Multi-language support (TR/EN) with backend template rendering (`lang.js`, 112 translation keys)
- Language detection: cookie → Accept-Language → EN default, `/set-lang` endpoint
- `robots.txt`, `llms.txt`, `sitemap.xml` as public routes for AI crawler access
- JSON-LD `SoftwareApplication` structured data on landing page
- ETag caching with `If-None-Match` / 304 support for landing page and `/v1/models`

### Changed
- All API error messages translated to English with `[Proxy]` or `[NVIDIA]` prefix
- Cache-Control headers: landing page `max-age=300`, `/stats` `max-age=30`, `/health` `no-store`, admin API `no-store`

## [1.7.0] - 2026-04-27

### Added
- JWT cookie login page for admin panel (HMAC-SHA256 via node:crypto, zero deps)
- Login/logout endpoints (`/admin/login`, `/admin/logout`)
- Basic Auth fallback for API clients (backward compatible)
- `ADMIN_JWT_SECRET` and `ADMIN_JWT_HOURS` environment variables

### Changed
- Update color scheme: all text colors unified to `#00ff41` across all pages

### Fixed
- Filter inactive models from public benchmark results (INNER JOIN with benchmark_config)
- Disable browser caching for all static HTML pages (`Cache-Control: no-store`)
- Change cookie SameSite from Strict to Lax for Firefox POST→redirect compatibility
- Default JWT expiry set to 1 week (168 hours)

## [1.6.5] - 2026-04-26

### Fixed
- Add IP-based rate limiting to `/register` and `/verify` endpoints (`REG_MAX_PER_IP`, `REG_IP_WINDOW_MINUTES`)
- Preserve registration row on verification attempt exhaustion to maintain email rate limit
- Exclude zero-request tokens from active user count in public stats

## [1.6.0] - 2026-04-26

### Added
- Self-service registration with Brevo email verification (`/register`, `/verify` endpoints)
- Landing page registration form with 3-step flow (email, code, token)
- Conditional activation via `BREVO_API_KEY` environment variable
- Server-side auth token generation (`hermes-` prefix + 64 hex chars)

### Fixed
- Use proper Turkish characters in registration form buttons

## [1.5.0] - 2026-04-20

### Added
- NVIDIA 429 rate limit handling with automatic key retry and Anthropic `overloaded_error` mapping
- Model benchmark system with TTFB and response time tracking
- Parallel benchmark runner via `Promise.allSettled`
- Homepage navigation link to admin pages
- RunCodingPlan as recommended setup method on landing page
- Benchmark methodology description to landing page

### Changed
- Benchmark timeout set to 5 minutes as practical upper bound
- Extract `buildContent()` for non-streaming response conversion (deduplication)

### Fixed
- Exclude failed requests from model stats rankings
- Use existing button classes for benchmark UI elements
- Status badge and key/token table pattern consistency for benchmarks
- Model parameter for RunCodingPlan setup command

## [1.4.0] - 2026-04-15

### Added
- Configurable admin panel path via `ADMIN_PATH` environment variable
- Timezone support for stats display (`TZ` env var, default `Europe/Istanbul`)
- Descriptive error when model not found on NVIDIA (404 → model name in message)
- Descriptive error for non-multimodal model image requests (400 → model name)

### Fixed
- SSE keepalive heartbeat prevents reverse proxy idle timeout on long requests
- Server timeout configuration (`timeout=0`) for streaming and non-streaming

## [1.3.2] - 2026-04-14

### Added
- Public stats endpoint (`/stats`) with total requests, today count, active users, hourly chart, and model usage
- Landing page statistics section with bar chart and top model ranking
- Token editing via PATCH endpoint (label and token value)
- Full plaintext token display in admin UI with click-to-edit
- Plaintext column for lazy hash-to-plaintext token migration
- Key and token labels in logs table instead of numeric IDs
- Map upstream context limit errors to Anthropic `invalid_request_error`

### Fixed
- Remove brute-force protection from proxy auth gate to prevent API client lockout

## [1.3.1] - 2026-04-14

### Changed
- Update README with all configurable env vars and new features

### Fixed
- Make NVIDIA base URL configurable via NVIDIA_BASE_URL env var
- Make cleanup intervals configurable via environment variables
- Make hardcoded limits configurable via environment variables

## [1.3.0] - 2026-04-14

### Added
- Auto-deactivate API keys on 403 auth failure from NVIDIA
- Brute-force protection on proxy auth gate (shared lockout with admin)
- Exponential backoff for brute-force lockout (doubles per trigger, max 4h)
- HEALTHCHECK directive in Dockerfile and docker-compose
- Request log retention policy with periodic cleanup (LOG_RETENTION_DAYS)
- TRUST_PROXY env var to control X-Forwarded-For trust
- Open Graph and Twitter Card meta tags to landing page
- Standard meta tags across all HTML pages
- Upstream error logs page and admin logs API endpoint
- Error detail capture in request log

### Changed
- Auth tokens now stored as SHA-256 hashes instead of plaintext
- hasTokens() counts only active tokens to prevent self-lockout
- Upstream error bodies parsed and filtered before storage
- Dev compose service uses runtime stage instead of builder
- Console error logs sanitized (message only, no stack traces or raw data)
- Prepared statements for modelStats and tokenStats cached at init
- Docker base image pinned to SHA256 digest

### Fixed
- X-Forwarded-For spoofing bypass on brute-force lockout
- Dev compose service missing security hardening directives
- Package-lock.json version mismatch with package.json
- Parse think tags in non-streaming responses
- Create data directory in Dockerfile and add logs.html to image

## [1.2.0] - 2026-04-13

### Fixed
- Add clickjacking protection headers to HTML responses
- Check active token count in deletion guard instead of total count
- Add periodic cleanup for expired brute-force tracking entries
- Exclude secret file patterns from Docker build context
- Add security hardening directives to production compose service
- Run dev docker service as non-root user
- Prevent deactivating last active auth token
- Use rightmost X-Forwarded-For value for rate limiter IP
- Return 400 for malformed request bodies
- Prevent deleting last auth token when no env fallback
- Add brute-force protection to admin auth
- Sanitize upstream error responses
- Disable CORS preflight for admin routes
- Handle malformed tool_call arguments gracefully
- Use constant-time comparison for auth credentials
- Add request body size limit to prevent memory exhaustion
- Run container as non-root user
- Match token input width to key input in admin forms
- Add curl to runtime image for health check

## [1.1.0] - 2026-04-13

### Added
- SQLite database layer with API key pool and round-robin distribution
- Admin dashboard with HTTP Basic Auth and key/token CRUD endpoints
- Admin dashboard HTML with dark terminal aesthetic UI
- Auth token management (DB-backed, replaces single AUTH_TOKEN env var)
- Token generation button with `hermes-` prefix in admin UI
- Public landing page with model list and Claude Code configuration guide
- NVIDIA model catalog proxy with 1-hour in-memory cache
- `/v1/models` endpoint converted to Anthropic ModelInfo format
- `/v1/models/:id` endpoint for single model lookup
- Model list with request count column in admin dashboard
- Available models section in admin panel (NVIDIA NIM catalog)
- Docker support with multi-stage Dockerfile and docker-compose
- `MODEL_CACHE_TTL` and `DB_PATH` configurable via environment variables

### Changed
- `NVIDIA_API_KEY` now optional when API keys exist in database
- `AUTH_TOKEN` now serves as env fallback; tokens managed via admin panel
- Route order: public routes (`/`, `/health`, `/v1/models`) moved before auth gate
- CORS methods expanded to include PATCH and DELETE
- Code comments converted to English
- Turkish localization improved with proper characters across all files

### Fixed
- Model provider extracted from ID instead of removed `owned_by` field
- Foreign key ON DELETE SET NULL for request_log to prevent key deletion failures
