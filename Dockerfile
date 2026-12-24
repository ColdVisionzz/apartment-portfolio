# The built site and its server. Run "npm run build" first: the build happens outside, so it never strains the server.
FROM node:24-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY server server
COPY dist dist
USER 10001:10001
# Node runs the TypeScript in server/ as it is.
CMD ["node", "server/index.ts"]
