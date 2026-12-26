# ── Build do app web ──
FROM node:22-bookworm-slim AS web
WORKDIR /web
COPY web/package.json web/package-lock.json* ./
RUN npm install
COPY web .
RUN npm run build

# ── Servidor (API + fila de cortes) ──
FROM node:22-bookworm-slim
RUN apt-get update \
 && apt-get install -y --no-install-recommends ffmpeg python3 python3-pip libegl1 libgles2 libgl1 libglib2.0-0 ca-certificates curl fonts-inter fontconfig \
 && mkdir -p /usr/share/clyps \
 && curl -fsSL https://raw.githubusercontent.com/richardpl/arnndn-models/master/std.rnnn -o /usr/share/clyps/std.rnnn \
 && pip3 install --no-cache-dir --break-system-packages mediapipe==1.3.0 opencv-python-headless numpy \
 && curl -fsSL https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite -o /usr/share/clyps/selfie_segmenter.tflite \
 && fc-cache -f \
 && rm -rf /var/lib/apt/lists/*

WORKDIR /app/server
COPY server/package.json server/package-lock.json* ./
RUN npm install --omit=dev
COPY server/src ./src
COPY server/assets ./assets
COPY --from=web /web/dist /app/web/dist

# Por último e com um valor que muda a cada deploy (scripts/update.sh): o YouTube muda sempre, e uma
# versão antiga do yt-dlp, presa no cache do Docker, para de baixar vídeos.
ARG YTDLP_REFRESH=
RUN echo "yt-dlp ${YTDLP_REFRESH}" \
 && curl -fsSL https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp -o /usr/local/bin/yt-dlp \
 && chmod +x /usr/local/bin/yt-dlp \
 && yt-dlp --version

ENV NODE_ENV=production PORT=3000 DATA_DIR=/data WEB_DIR=/app/web/dist RNNOISE_MODEL=/usr/share/clyps/std.rnnn SEGMENTER_MODEL=/usr/share/clyps/selfie_segmenter.tflite
VOLUME /data
EXPOSE 3000
CMD ["npx", "tsx", "src/index.ts"]
