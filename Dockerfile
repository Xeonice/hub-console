# Multi-stage Pure Static SPA build — ZERO Node.js runtime in production!
FROM node:22-slim AS builder
WORKDIR /app
COPY package.json ./
RUN npm install
COPY tsconfig.json vite.config.ts index.html ./
COPY public ./public
COPY src ./src
RUN npm run build

FROM nginx:1.27-alpine AS runtime
ENV HUB_UPSTREAM=http://agent-platform-hub:3100
ENV NGINX_ENVSUBST_FILTER=^HUB_UPSTREAM$
COPY nginx.conf /etc/nginx/templates/default.conf.template
COPY --from=builder /app/dist /usr/share/nginx/html
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
