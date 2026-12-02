#!/bin/sh
set -eu

mkdir -p /etc/nginx/certs
if [ -f /etc/nginx/certs/tls.crt ]; then
  exit 0
fi

cat > /tmp/localhost.cnf <<'EOF'
[req]
distinguished_name = req_distinguished_name
x509_extensions = v3_req
prompt = no
[req_distinguished_name]
CN = localhost
[v3_req]
subjectAltName = DNS:localhost,IP:127.0.0.1
basicConstraints = CA:FALSE
keyUsage = digitalSignature, keyEncipherment
extendedKeyUsage = serverAuth
EOF

openssl req -x509 -nodes -newkey rsa:2048 -days 825 \
  -keyout /etc/nginx/certs/tls.key \
  -out /etc/nginx/certs/tls.crt \
  -config /tmp/localhost.cnf
rm -f /tmp/localhost.cnf
