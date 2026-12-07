FROM node:24-bookworm-slim AS build
WORKDIR /workspace/frontend
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
# Tránh build root trùng tên với thư mục app/app của Next 14; kiểm HTML trước khi phát hành.
# Chỉ tạo image FE khi toàn bộ test logic/hợp đồng FE và build đều đạt; không gọi BE/DB thật.
RUN npm run test:regression && npm run build && node -e "const fs=require('node:fs');const h=fs.readFileSync('.next/server/app/app/sign-in.html','utf8');if(!h.includes('<html')||!h.includes('stylesheet'))throw Error('Missing root HTML/CSS layout')"

FROM node:24-bookworm-slim AS runtime
WORKDIR /srv/frontend
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=3000
COPY --from=build --chown=node:node /workspace/frontend/.next/standalone ./
COPY --from=build --chown=node:node /workspace/frontend/.next/static ./.next/static
COPY --from=build --chown=node:node /workspace/frontend/public ./public
USER node
EXPOSE 3000
CMD ["node", "server.js"]
