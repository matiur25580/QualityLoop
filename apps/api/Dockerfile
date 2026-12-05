FROM node:22-alpine AS build
WORKDIR /workspace
COPY package*.json ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
RUN npm install
COPY . .
RUN npm run build --workspace @qualityloop/api
FROM node:22-alpine AS runtime
ENV NODE_ENV=production
WORKDIR /workspace
COPY package*.json ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
RUN npm install --omit=dev
COPY --from=build /workspace/apps/api/dist apps/api/dist
WORKDIR /workspace/apps/api
EXPOSE 4100
CMD ["npm", "start"]
