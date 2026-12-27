# Image de l'API pour Vercel (ou tout hébergeur qui accepte Docker).
FROM dunglas/frankenphp:1-php8.4-bookworm

RUN install-php-extensions intl opcache pdo_pgsql zip \
    && cp "$PHP_INI_DIR/php.ini-production" "$PHP_INI_DIR/php.ini"

COPY --from=composer:2 /usr/bin/composer /usr/bin/composer
WORKDIR /app

# Les paquets d'abord : cette étape est réutilisée tant que composer.json ne change pas.
COPY composer.json composer.lock* ./
RUN composer install --no-dev --no-scripts --no-autoloader --no-interaction --prefer-dist

COPY . .
RUN composer dump-autoload --no-dev --optimize \
    && php artisan route:cache \
    && mkdir -p /config/caddy /data/caddy \
    && chown -R www-data:www-data storage bootstrap/cache /config/caddy /data/caddy \
    && setcap CAP_NET_BIND_SERVICE=+eip /usr/local/bin/frankenphp

# Réglages sans secret. Les secrets viennent des variables d'environnement de l'hébergeur.
ENV PORT=80 \
    APP_NAME=Nexus \
    APP_ENV=production \
    APP_DEBUG=false \
    APP_LOCALE=fr \
    LOG_CHANNEL=stderr \
    DB_CONNECTION=pgsql \
    DB_SSLMODE=require \
    FILESYSTEM_DISK=s3 \
    BROADCAST_CONNECTION=pusher \
    CACHE_STORE=database \
    QUEUE_CONNECTION=sync \
    MAIL_MAILER=smtp \
    MAIL_HOST=smtp.gmail.com \
    MAIL_PORT=465 \
    MAIL_SCHEME=smtps \
    SESSION_DRIVER=database \
    SESSION_LIFETIME=10080 \
    SESSION_SECURE_COOKIE=true \
    TRUSTED_PROXIES=*

USER www-data
CMD ["frankenphp", "run", "--config", "/app/Caddyfile"]
