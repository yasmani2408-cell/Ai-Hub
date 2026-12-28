FROM node:22-alpine

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=8080

COPY package.json server.mjs ./
COPY public ./public
COPY downloads ./downloads

EXPOSE 8080

CMD ["node", "server.mjs"]
