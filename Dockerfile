# Rewind is static files; this just serves them. Handy on a LAN where Navidrome
# is plain http (an https page can't call an http server).
FROM nginx:1.27-alpine
COPY index.html config.js favicon.svg /usr/share/nginx/html/
COPY css /usr/share/nginx/html/css
COPY js /usr/share/nginx/html/js
COPY fonts /usr/share/nginx/html/fonts
EXPOSE 80
