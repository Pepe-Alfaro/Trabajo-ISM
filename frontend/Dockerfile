FROM node:24-trixie-slim AS build

WORKDIR /app
ENV CI=1 EXPO_NO_TELEMETRY=1 EXPO_OFFLINE=1

COPY package.json package-lock.json ./
RUN npm ci

COPY . .

ARG PUBLIC_URL
ARG PUBLIC_API_URL
RUN EXPO_PUBLIC_API_URL="${PUBLIC_API_URL:-$PUBLIC_URL/api/v1}" \
    npx expo export --platform ios --platform android --no-bytecode --max-workers 1 --output-dir dist \
    && npx expo config --json --type public > config.json \
    && node deploy/manifest.mjs dist config.json "$PUBLIC_URL"

FROM node:24-trixie-slim

WORKDIR /app
COPY --from=build /app/dist dist
COPY deploy/server.mjs .

USER node
EXPOSE 8081
CMD ["node", "server.mjs", "dist"]
