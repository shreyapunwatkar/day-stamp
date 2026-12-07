# Day Plan: one container that serves the built web app and the /api proxy to Google Maps.
# Build:  docker build --build-arg VITE_FIREBASE_API_KEY=... (and the other VITE_FIREBASE_* values) -t day-plan .
# Run:    docker run -p 8080:8080 -e GOOGLE_MAPS_API_KEY=... day-plan
# The Maps key is only ever a runtime variable (use Secret Manager on Cloud Run), never a build argument.

FROM node:22-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# Firebase web config is public by design (data is protected by firestore.rules), so it is baked into the build.
ARG VITE_FIREBASE_API_KEY
ARG VITE_FIREBASE_AUTH_DOMAIN
ARG VITE_FIREBASE_PROJECT_ID
ARG VITE_FIREBASE_APP_ID
RUN npm run build && npm prune --omit=dev

FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production PORT=8080
COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/server ./server
COPY --from=build /app/dist ./dist
USER node
EXPOSE 8080
CMD ["node", "server/index.mjs"]
