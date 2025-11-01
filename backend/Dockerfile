FROM node:20-slim

# Install build tools for native deps (e.g., bcrypt)
RUN apt-get update \
  && apt-get install -y --no-install-recommends python3 build-essential \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Install dependencies first for better layer caching
COPY backend/package*.json ./
# Use npm install to allow lock refresh when dependencies change in dev
RUN npm install --omit=dev

# Copy source
COPY backend/ .

EXPOSE 3001
CMD ["node", "server.js"]

