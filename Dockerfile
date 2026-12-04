# Stage 1: Build
FROM node:22-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
# Same-origin /api/v1 works behind ingress and the nginx proxy.
# Developer .env files are excluded so localhost URLs are not baked into the image.
ARG VITE_API_BASE_URL=/api/v1
ARG VITE_GOOGLE_CLIENT_ID=
ENV VITE_API_BASE_URL=${VITE_API_BASE_URL}
ENV VITE_GOOGLE_CLIENT_ID=${VITE_GOOGLE_CLIENT_ID}
RUN npm run build

# Stage 2: unprivileged nginx, uid 101, port 8080
FROM nginxinc/nginx-unprivileged:1.29-alpine
USER root
# Upgrade OS packages too: base images lag Alpine security fixes (OpenSSL, brotli).
RUN apk upgrade --no-cache && apk add --no-cache curl
COPY --from=builder /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 8080
USER 101
