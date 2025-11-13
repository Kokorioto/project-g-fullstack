#!/bin/bash
set -e

echo "==> Haciendo git pull..."
git pull origin main

echo "==> Backend: instalando dependencias..."
cd backend
npm install --omit=dev || npm install

echo "==> Reiniciando backend con PM2..."
pm2 restart projectg-backend || pm2 start server.js --name projectg-backend
pm2 save

echo "==> Frontend: build..."
cd ../frontend
npm install
npm run build

echo "==> Copiando build a /var/www/projectg-frontend..."
sudo rm -rf /var/www/projectg-frontend/*
sudo cp -r dist/* /var/www/projectg-frontend/
sudo systemctl reload nginx

echo "✅ Deploy completado."
