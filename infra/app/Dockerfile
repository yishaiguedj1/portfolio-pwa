# חדר האפליקציה (ת3 בתוכנית השרת המאוחד, 10/10/2026 — הכנה; טרם בשימוש): השרתון (ibkr-proxy) כשרת HTTP רגיל.
# אותן פונקציות שרצות היום ב־Vercel, דרך ibkr-proxy/server.js — המעבר הוא החלפת כתובת, ו־Vercel נשאר גיבוי.
#
# אבטחה (כמו קופסת העובד):
#   • בסיס נעול ב־digest (Node 22 LTS, Debian 13 slim). עדכון = שינוי מכוון כאן (Dependabot יציע); רצפה — tests/deps-floor.test.js.
#   • בלי npm install — לשרתון אין תלויות בכלל (package.json), כך שאין שרשרת אספקה מעבר ל־Node עצמו.
#   • משתמש רגיל (10001), מערכת קבצים לקריאה בלבד (compose), בלי הרשאות. הסודות רק ממשתני הסביבה בשרת.
#   • לא חשוף לאינטרנט: רק השער (Caddy / Cloudflare Tunnel) ברשת הפנימית מגיע אליו.
ARG NODE_IMAGE=node:22.24.0-trixie-slim@sha256:8aab0e10f343ab58893adc2250a47ec2bd1d3bf0d255e2d971a3045abbaea4e1
FROM ${NODE_IMAGE}

COPY --chown=root:root ibkr-proxy/api /app/api
COPY --chown=root:root ibkr-proxy/lib /app/lib
COPY --chown=root:root ibkr-proxy/server.js ibkr-proxy/vercel.json ibkr-proxy/crons.json ibkr-proxy/package.json /app/
RUN find /app -type d -exec chmod 755 {} + && find /app -type f -exec chmod 644 {} + \
 && node --check /app/server.js && for f in /app/api/*.js; do node --check "$f"; done

# 26/10/2026: ה־commit שממנו נבנתה התמונה — ב־/healthz?v=1 (app-image.yml מעביר אותו)
ARG SNB_GIT_SHA=
ENV NODE_ENV=production PORT=3000 SNB_GIT_SHA=${SNB_GIT_SHA}
# 5/11/2026: נקודת העגינה של מסד הנתונים (נפח appdb ב־compose.yaml). נפח חדש מקבל את הבעלות מכאן — השרתון כותב בו בלי הרשאות
RUN mkdir -p /data && chown 10001:10001 /data && chmod 700 /data
USER 10001:10001
WORKDIR /app
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s \
  CMD ["node", "-e", "require('http').get('http://127.0.0.1:3000/healthz', r => process.exit(r.statusCode === 200 ? 0 : 1)).on('error', () => process.exit(1))"]
CMD ["node", "/app/server.js"]
