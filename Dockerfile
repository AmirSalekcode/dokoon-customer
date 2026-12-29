# syntax=docker/dockerfile:1
# Dokoon web apps (PWA). Multi-stage: build with Node, serve with unprivileged nginx.
# One Dockerfile, four images (decisions D-91, D-125, KAN-127): APP=customer (default), APP=panel
# (restaurant panel), APP=courier (courier app) or APP=site (public website).
#   docker build -t dokoon-web .                                              # customer, production
#   docker build -t dokoon-web:mock --build-arg BUILD_MODE=mock .             # customer demo with MSW mocks
#   docker build -t dokoon-panel --build-arg APP=panel .                      # restaurant panel
#   docker build -t dokoon-courier --build-arg APP=courier .                  # courier app
#   docker build -t dokoon-site --build-arg APP=site .                        # public website
#   docker build -t dokoon-admin --build-arg APP=admin .                      # admin panel (KAN-207)
# Only PUBLIC VITE_* values may be passed as build args (they end up in the browser bundle).

ARG NODE_VERSION=24
FROM node:${NODE_VERSION}-alpine AS build
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund --ignore-scripts

COPY . .

ARG APP=customer
ARG BUILD_MODE=production
ARG VITE_API_BASE_URL=
ARG VITE_NESHAN_MAP_KEY=
ARG VITE_BALAD_MAP_KEY=
ARG VITE_DEFAULT_MAP=neshan
ARG VITE_PAYMENT_PROVIDER=fake
ARG VITE_WEBPUSH_VAPID_PUBLIC_KEY=
ARG VITE_ADMIN_API_BASE_URL=
# Site SEO (KAN-241): origin of canonical/sitemap URLs, demo noindex, API for the restaurants sitemap, security contact.
ARG VITE_SITE_ORIGIN=
ARG VITE_SITE_NOINDEX=
ARG VITE_SITE_GOOGLE_VERIFICATION=
ARG SITE_SITEMAP_API_URL=
ARG SITE_SECURITY_CONTACT=
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL \
    VITE_SITE_ORIGIN=$VITE_SITE_ORIGIN \
    VITE_SITE_NOINDEX=$VITE_SITE_NOINDEX \
    VITE_SITE_GOOGLE_VERIFICATION=$VITE_SITE_GOOGLE_VERIFICATION \
    SITE_SITEMAP_API_URL=$SITE_SITEMAP_API_URL \
    SITE_SECURITY_CONTACT=$SITE_SECURITY_CONTACT \
    VITE_NESHAN_MAP_KEY=$VITE_NESHAN_MAP_KEY \
    VITE_BALAD_MAP_KEY=$VITE_BALAD_MAP_KEY \
    VITE_DEFAULT_MAP=$VITE_DEFAULT_MAP \
    VITE_PAYMENT_PROVIDER=$VITE_PAYMENT_PROVIDER \
    VITE_WEBPUSH_VAPID_PUBLIC_KEY=$VITE_WEBPUSH_VAPID_PUBLIC_KEY

# Build the chosen app into out/, scan the bundle for secrets (a production site build also for design
# sample data, KAN-128), then lay out its nginx files under rootfs/ (copied to / in the runtime image).
# The site (KAN-171) ships its config as a TEMPLATE: the nginx entrypoint sources 15-site-csp.envsh and renders
# the CSP hosts with envsubst at CONTAINER START (SITE_API_ORIGIN, SITE_IMG_HOSTS, SITE_MAP_HOSTS,
# SITE_PAYMENT_HOSTS). The build only records the origin of VITE_API_BASE_URL as SITE_API_ORIGIN's default,
# so image and bundle agree when no env is given. The admin image (KAN-207) uses the same CSP template mechanism. The output goes to /tmp (writable with --read-only --tmpfs /tmp).
RUN case "$APP" in       customer) cfg=vite.config.ts; conf=docker/nginx.conf ;;       panel) cfg=vite.panel.config.ts; conf=docker/nginx.panel.conf ;;       courier) cfg=vite.courier.config.ts; conf=docker/nginx.courier.conf ;;       site) cfg=vite.site.config.ts; conf=docker/nginx.site.conf ;;       admin) cfg=vite.admin.config.ts; conf=docker/nginx.admin.conf; export VITE_API_BASE_URL="${VITE_ADMIN_API_BASE_URL:-$VITE_API_BASE_URL}" ;;       *) echo "APP must be customer, panel, courier, site or admin, got '$APP'" >&2; exit 1 ;;     esac  && npx vite build --config "$cfg" --mode "$BUILD_MODE" --outDir out  && node scripts/secret-scan.mjs out  && if [ "$APP" = site ] && [ "$BUILD_MODE" = production ]; then node scripts/check-no-demo.mjs out; fi  && if [ "$APP" = admin ] && [ "$BUILD_MODE" = production ]; then node scripts/check-no-demo.mjs out --set=admin; fi  && mkdir -p rootfs/etc/nginx/conf.d  && if [ "$APP" = site ] || [ "$APP" = admin ]; then       mkdir -p rootfs/etc/nginx/templates rootfs/docker-entrypoint.d       && node scripts/site-nginx.mjs site-api-origin       && cp site-api-origin rootfs/etc/nginx/site-api-origin       && cp "$conf" rootfs/etc/nginx/templates/site.conf.template       && cp docker/15-site-csp.envsh rootfs/docker-entrypoint.d/15-site-csp.envsh       && chmod 0755 rootfs/docker-entrypoint.d/15-site-csp.envsh       && echo 'include /tmp/site.conf;' > rootfs/etc/nginx/conf.d/default.conf;     else cp "$conf" rootfs/etc/nginx/conf.d/default.conf; fi

FROM nginxinc/nginx-unprivileged:1.29-alpine AS runtime
# Used by the site image only (other images have no templates and no envsh): envsubst touches SITE_CSP_* only,
# so nginx's own $variables stay as they are, and renders /etc/nginx/templates/site.conf.template → /tmp/site.conf.
ENV NGINX_ENVSUBST_FILTER=^SITE_CSP_     NGINX_ENVSUBST_OUTPUT_DIR=/tmp     SITE_CSP_DEFAULTS=/etc/nginx/site-api-origin
COPY --from=build /app/rootfs/ /
COPY --from=build /app/out /usr/share/nginx/html
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --retries=3 CMD wget -qO- http://127.0.0.1:8080/healthz || exit 1
