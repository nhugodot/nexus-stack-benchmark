FROM php:8.4-cli-alpine
RUN apk add --no-cache $PHPIZE_DEPS icu-dev libpq-dev libzip-dev oniguruma-dev postgresql-client git unzip \
 && docker-php-ext-install -j2 intl pdo_pgsql bcmath pcntl zip
COPY --from=composer:2 /usr/bin/composer /usr/local/bin/composer
ENV COMPOSER_ALLOW_SUPERUSER=1
WORKDIR /app
COPY composer.json composer.lock* ./
RUN composer install --no-interaction --no-scripts --no-autoloader --prefer-dist
COPY . .
RUN composer dump-autoload --optimize --no-interaction \
 && php artisan package:discover --ansi \
 && vendor/bin/pint --test \
 && php -l routes/web.php >/dev/null
RUN mkdir -p storage/framework/cache storage/framework/sessions storage/framework/views bootstrap/cache && chmod -R 777 storage bootstrap/cache
EXPOSE 3000
ENV PHP_CLI_SERVER_WORKERS=4
CMD ["sh","-c","until pg_isready -h db -U app -q; do sleep 1; done; php artisan migrate --force && exec php artisan serve --host=0.0.0.0 --port=3000 --no-reload"]
