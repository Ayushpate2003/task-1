# Stage 1: Build
FROM node:20-alpine AS builder
RUN apk add --no-cache openssl libc6-compat
WORKDIR /app
COPY package*.json ./
COPY prisma ./prisma/
RUN npm ci
COPY . .
RUN npx prisma generate
RUN npm run build

# Stage 2: Runtime
FROM node:20-alpine AS runtime
RUN apk add --no-cache openssl libc6-compat
WORKDIR /app
ENV NODE_ENV=production

# Set ownership of directory to node user
RUN chown node:node /app

USER node

COPY --chown=node:node package*.json ./
RUN npm ci --only=production
COPY --chown=node:node --from=builder /app/dist ./dist
COPY --chown=node:node --from=builder /app/prisma ./prisma
# Regenerate Prisma Client under production runtime
RUN npx prisma generate

EXPOSE 3000

# Healthcheck checking if the server is listening on port 3000
HEALTHCHECK --interval=10s --timeout=3s --start-period=5s --retries=3 \
  CMD node -e "const req = require('http').get('http://localhost:3000', (res) => { process.exit(0); }); req.on('error', (err) => { process.exit(1); });" || exit 1

CMD ["sh", "-c", "npx prisma migrate deploy && node dist/index.js"]
