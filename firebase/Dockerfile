FROM node:22-bookworm-slim
RUN npm install --global firebase-tools@15.37.0 && npm cache clean --force
RUN install -d -o node -g node /app
WORKDIR /app
COPY firebase.json ./
USER node
CMD ["firebase", "emulators:start", "--only", "auth", "--project", "demo-saas-bootstrap"]
