FROM node:20-alpine

# Install build dependencies for native modules
RUN apk add --no-cache python3 make g++

WORKDIR /app

# Copy package files
COPY package*.json ./

# Install dependencies
RUN npm ci

# Copy source code
COPY . .

# Build application
RUN npm run build

# Clean up dev dependencies
ENV NODE_ENV=production
ENV PORT=3000

EXPOSE 3000

# Initialize database and start server
CMD ["sh", "-c", "node --loader ts-node/esm scripts/setup-db.ts && node build"]
