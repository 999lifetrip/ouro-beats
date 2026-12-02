FROM node:20-alpine
WORKDIR /app
COPY server.js package.json ./
COPY config/beats.json ./config/beats.json
COPY public/ ./public/
COPY assets/ ./assets/
COPY previews/ ./previews/
EXPOSE 3010
CMD ["node", "server.js"]
