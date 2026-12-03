# API + worker image (ffmpeg and fonts for rendering). One image, two commands:
#   docker run ... npm start          (API + bot; RUN_JOBS=false on the API box if the worker runs elsewhere)
#   docker run ... npm run worker     (jobs: transcribe, render, notify, crons)
FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg fonts-inter fontconfig ca-certificates \
    && rm -rf /var/lib/apt/lists/* && fc-cache -f
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY src ./src
COPY migrations ./migrations
COPY assets ./assets
ENV NODE_ENV=production
USER node
EXPOSE 8080
CMD ["npm", "start"]
