FROM node:22-bookworm-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --include=dev && npm cache clean --force
COPY src ./src
COPY tsconfig.json ./
USER node
ENV CFORGE_GRADING_HOST=0.0.0.0
EXPOSE 8081
CMD ["node_modules/.bin/tsx", "src/server-main.ts"]
