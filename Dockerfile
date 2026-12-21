# SplitFair: one image with the API and the built website.
FROM node:22-slim
ENV NODE_ENV=production
WORKDIR /app/server
COPY server/package.json server/package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund
COPY server/ ./
COPY client/dist /app/client/dist
EXPOSE 5000
CMD ["node", "src/server.js"]
