FROM node:20-alpine
WORKDIR /app
COPY . .
EXPOSE 3010
CMD ["node", "server.js"]
