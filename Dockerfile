FROM mcr.microsoft.com/playwright:v1.53.0-jammy

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=8080
ARG CAPROVER_GIT_COMMIT_SHA=local
ENV APP_VERSION=${CAPROVER_GIT_COMMIT_SHA}

COPY package*.json ./
RUN npm ci --omit=dev

COPY energy-audit.js energy-audit.css services-catalog.js index.html styles.css app.js billing-admin.js charge-analysis.js charge-calculation.js itau-faq.js server.mjs ./
COPY analysis-segments.js ./
COPY idle-refresh.js manifest.webmanifest pwa-install.js pwa-sw.js ./
COPY certificate-selection.js ./
COPY judicial-processes.js ./
COPY process-online.js process-online.css ./
COPY advogados.html advogados.js advogados.css ./
COPY distribuicao/Audita-Peticoes-0.8.2.zip ./distribuicao/
COPY plans.html plans.css plans.js ./
COPY ir-exemption.css ir-exemption.js audita-chat-motion.js pis-pasep.js pis-pasep-panel.js ./
COPY bank-debt.css bank-debt.js ./
COPY judicial-report.js ./
COPY import-audit.js import-audit.css ./
COPY glosas.js glosas.css ./
COPY chat-subscription.js chat-subscription.css general-chat.js ./
COPY super-admin.html super-admin.css super-admin.js ./
COPY assets ./assets
COPY data ./data
COPY db ./db
COPY collectors ./collectors
COPY services ./services
COPY private-documents ./private-documents

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:8080/api/health >/dev/null || exit 1

CMD ["node", "server.mjs"]
