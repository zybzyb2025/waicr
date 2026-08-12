// PM2 process manager configuration
// Usage:
//   pm2 start ecosystem.config.js
//   pm2 save && pm2 startup    ← auto-restart on server reboot

module.exports = {
  apps: [
    {
      name: 'aiig-survey',
      script: './server/server.js',
      cwd: '/home/ubuntu/survey',   // ← change to actual deploy path
      instances: 1,
      autorestart: true,
      watch: false,
      max_memory_restart: '256M',
      env: {
        NODE_ENV: 'production',
        PORT: 3001,
      },
      error_file: './logs/err.log',
      out_file: './logs/out.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss',
    },
  ],
};
