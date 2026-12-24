# Single-container production Dockerfile (serves React PWA + /api/* + /ws on one origin)
FROM node:22-alpine AS client-build
WORKDIR /app/client
COPY client/package.json client/package-lock.json* ./
RUN npm ci || npm install
COPY client ./
RUN npm run build

FROM node:22-alpine AS server
WORKDIR /app
COPY server/package.json server/package-lock.json* ./
RUN npm ci --omit=dev || npm install --omit=dev
COPY server/src ./src
COPY --from=client-build /app/client/dist ./public

ENV NODE_ENV=production
ENV PORT=4000
EXPOSE 4000

CMD ["node", "src/index.js"]
