const backendPort = process.env.E2E_BACKEND_PORT ?? '48080';

module.exports = {
  '/api': {
    target: `http://127.0.0.1:${backendPort}`,
    secure: false,
    changeOrigin: true,
  },
};
