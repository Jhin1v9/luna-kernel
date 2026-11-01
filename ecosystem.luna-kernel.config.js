const path = require('path');
const ROOT = __dirname;

module.exports = {
  apps: [{
    name: 'luna-kernel',
    script: path.join(ROOT, 'packages', 'kernel', 'luna-server.js'),
    cwd: path.join(ROOT, 'packages', 'kernel'),
    instances: 1,
    exec_mode: 'fork',
    autorestart: true,
    watch: false,
    shutdown_with_message: true,
    wait_ready: true,
    kill_timeout: 10000,
    listen_timeout: 30000,
    max_restarts: 10,
    min_uptime: '10s',
    restart_delay: 3000,
    max_memory_restart: '1G',
    vizion: false,
  }],
};
