const { defineConfig } = require('@playwright/test');

module.exports = defineConfig({
    use: {
        baseURL: 'http://127.0.0.1:5528',
        channel: process.env.PLAYWRIGHT_CHANNEL || undefined,
    },
    webServer: {
        command: 'node ../server.js',
        env: { HOST: '127.0.0.1', PORT: '5528' },
        url: 'http://127.0.0.1:5528',
    },
});
