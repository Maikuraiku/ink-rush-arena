FROM node:24-alpine
WORKDIR /app
ENV HOST=0.0.0.0 PORT=4173
COPY --chown=node:node local-server.mjs ./
COPY --chown=node:node server/ ./server/
COPY --chown=node:node public/ ./public/
USER node
EXPOSE 4173
CMD ["node", "local-server.mjs"]
