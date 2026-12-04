# SAS4ERP Production Container — Ready for Roar AI, Docker, & Cloud Hosting
FROM node:22-alpine AS builder

WORKDIR /app

# Install dependencies first for faster Docker layer caching
COPY package.json ./
RUN npm install --legacy-peer-deps --no-audit --no-fund

# Copy source code and build frontend + Node.js Express server bundle
COPY . .
ENV VITE_BASE_PATH="/"
RUN npm run build

# Lean production runtime image
FROM node:22-alpine AS runner

WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000

COPY --from=builder /app/package.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/public ./public

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget -qO- http://127.0.0.1:${PORT:-3000}/api/health || exit 1

CMD ["node", "dist/server.cjs"]
