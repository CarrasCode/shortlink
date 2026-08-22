FROM node:22-alpine AS build
WORKDIR /workspace
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts
COPY . .
RUN npm run build -- --configuration production

FROM nginxinc/nginx-unprivileged:1.27-alpine
ARG VCS_REF=unknown
ARG BUILD_TOOL_VERSION=unknown
LABEL org.opencontainers.image.revision="$VCS_REF" \
      org.opencontainers.image.build-tool="$BUILD_TOOL_VERSION"
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /workspace/dist/frontend/browser /usr/share/nginx/html
EXPOSE 8080
